#!/usr/bin/env python3
"""
Builds the complete Notion Press / Pothi / Amazon KDP Print-Ready Paperback Kit
from book/speak-like-a-ceo.md using headless Google Chrome:

  1. print-kit/Speak-Like-a-CEO-Interior-5.5x8.5.pdf  (5.5" x 8.5", B&W, mirrored gutter margins)
  2. print-kit/Speak-Like-a-CEO-Front-Cover-300DPI.png (1688 x 2625 px @ 300 DPI for Notion Press Cover Creator)
  3. print-kit/Speak-Like-a-CEO-Full-Cover-Wrap.pdf    (Back + exact Spine + Front + 0.125" bleed)

Usage:
  python3 scripts/build_print.py --author "Your Name" --paper cream
"""
import argparse
import html
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_MD = ROOT / "book" / "speak-like-a-ceo.md"
OUT_DIR = ROOT / "print-kit"

# Trim size: 5.5" x 8.5" (standard Indian business / self-help paperback)
TRIM_W_IN = 5.5
TRIM_H_IN = 8.5
BLEED_IN = 0.125

# Paper thickness per page (inches) — standard 80gsm Cream vs 80gsm White POD caliper
CALIPER_IN = {
    "cream": 0.0025,  # ~0.0635 mm per page (80gsm natural/cream)
    "white": 0.00225, # ~0.0572 mm per page (80gsm white)
}

EMOJI_MAP = {
    "❌": "[X]",
    "✅": "[OK]",
    "⚠️": "NOTE:",
    "⚠": "NOTE:",
    "🎥": "",
    "🎲": "",
    "✍️": "",
    "✍": "",
    "🔒": "",
    "⏱": "",
    "★": "*",
    "₹": "Rs. ",
    "→": "->",
    "←": "<-",
}


def sanitize_for_bw_print(text: str) -> str:
    """Replace color emojis with crisp B&W print symbols and point links to the live companion site."""
    s = re.sub(r"speaklikeaceo\.app(?:/ch\d+)?", "thehellologic-arch.github.io/speak-like-a-ceo", text)
    for k, v in EMOJI_MAP.items():
        s = s.replace(k, v)
    # Strip any remaining astral-plane emoji characters
    s = re.sub(r"[\U00010000-\U0010ffff]", "", s)
    return s


def inline_md(text: str) -> str:
    s = html.escape(sanitize_for_bw_print(text), quote=False)

    def code_repl(m):
        inner = m.group(1)
        if re.fullmatch(r"[_/\s0-9()]+", inner) and "____" in inner:
            return f'<span class="blank-inline">{inner}</span>'
        if re.fullmatch(r"\[\s*\]\s*Yes\s*\[\s*\]\s*No", inner):
            return "&#9744; Yes &nbsp;&nbsp; &#9744; No"
        if inner.startswith("[ ] "):
            return f"&#9744; {inner[4:]}"
        return f"<code>{inner}</code>"

    s = re.sub(r"`([^`]+)`", code_repl, s)
    s = re.sub(r"\*\*\*([^*]+)\*\*\*", r"<strong><em>\1</em></strong>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", s)
    return s


def md_to_html(md_text: str) -> str:
    lines = md_text.splitlines()
    out = []
    i = 0
    n = len(lines)

    while i < n:
        stripped = lines[i].strip()
        if not stripped:
            i += 1
            continue
        if stripped in ("---", "***"):
            out.append("<hr />")
            i += 1
            continue

        hm = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        if hm:
            lvl = len(hm.group(1))
            t = inline_md(hm.group(2))
            cls = ""
            if lvl == 2 and "Action Arena" in hm.group(2):
                cls = ' class="action-heading"'
            out.append(f"<h{lvl}{cls}>{t}</h{lvl}>")
            i += 1
            continue

        if stripped.startswith(">"):
            bq = []
            while i < n and lines[i].strip().startswith(">"):
                bq.append(re.sub(r"^>\s?", "", lines[i].strip()))
                i += 1
            is_caution = False
            if bq and bq[0].strip().startswith("[!CAUTION]"):
                is_caution = True
                bq = bq[1:]
            inner = md_to_html("\n".join(bq))
            if is_caution:
                out.append(f'<div class="gate-box">{inner}</div>')
            else:
                out.append(f"<blockquote>{inner}</blockquote>")
            continue

        if stripped.startswith("|") and i + 1 < n and re.match(r"^\|[\s:\-|]+\|$", lines[i + 1].strip()):
            headers = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            parts = ['<table><thead><tr>']
            for h in headers:
                parts.append(f"<th>{inline_md(h)}</th>")
            parts.append("</tr></thead><tbody>")
            for r in rows:
                parts.append("<tr>")
                for c in r:
                    parts.append(f"<td>{inline_md(c)}</td>")
                parts.append("</tr>")
            parts.append("</tbody></table>")
            out.append("".join(parts))
            continue

        if re.match(r"^[-*]\s+", stripped):
            items = []
            is_chk = False
            while i < n and re.match(r"^\s*[-*]\s+", lines[i]):
                raw_item = re.sub(r"^\s*[-*]\s+", "", lines[i])
                chk = re.match(r"^\[([ xX])\]\s+(.*)$", raw_item)
                if chk:
                    is_chk = True
                    box = "&#9745;" if chk.group(1).lower() == "x" else "&#9744;"
                    items.append(f'<li class="chk-item">{box} {inline_md(chk.group(2))}</li>')
                else:
                    items.append(f"<li>{inline_md(raw_item)}</li>")
                i += 1
            cls = ' class="checklist"' if is_chk else ""
            out.append(f"<ul{cls}>{''.join(items)}</ul>")
            continue

        om = re.match(r"^(\d+)\.\s+", stripped)
        if om:
            start_num = int(om.group(1))
            items = []
            while i < n and re.match(r"^\s*\d+\.\s+", lines[i]):
                raw_item = re.sub(r"^\s*\d+\.\s+", "", lines[i])
                i += 1
                subs = []
                while i < n and re.match(r"^\s{2,}[-*]\s+", lines[i]):
                    subs.append(inline_md(re.sub(r"^\s*[-*]\s+", "", lines[i])))
                    i += 1
                sub_html = ("<ul>" + "".join(f"<li>{s}</li>" for s in subs) + "</ul>") if subs else ""
                items.append(f"<li>{inline_md(raw_item)}{sub_html}</li>")
            start_attr = f' start="{start_num}"' if start_num != 1 else ""
            out.append(f"<ol{start_attr}>{''.join(items)}</ol>")
            continue

        if re.fullmatch(r"`_{10,}`", stripped):
            cnt = 0
            while i < n and re.fullmatch(r"`_{10,}`", lines[i].strip()):
                cnt += 1
                i += 1
            out.append('<div class="writing-box">' + ('<div class="write-line"></div>' * cnt) + "</div>")
            continue

        para = [stripped]
        i += 1
        while i < n:
            nxt = lines[i].strip()
            if (
                not nxt
                or nxt.startswith("#")
                or nxt.startswith(">")
                or nxt.startswith("|")
                or nxt in ("---", "***")
                or re.match(r"^[-*]\s+", nxt)
                or re.match(r"^\d+\.\s+", nxt)
                or re.fullmatch(r"`_{10,}`", nxt)
            ):
                break
            para.append(nxt)
            i += 1
        out.append("<p>" + "<br />".join(inline_md(p) for p in para) + "</p>")

    return "\n".join(out)


def parse_chapters(raw_md: str):
    pattern = re.compile(r"(?=^# (?:CHAPTER \d+|BONUS APPENDIX):)", re.MULTILINE)
    parts = pattern.split(raw_md)
    chapters = []
    for idx, part in enumerate(parts):
        part = part.strip()
        if not part or idx == 0:
            continue
        lines = part.splitlines()
        first_line = lines[0].lstrip("#").strip()
        subtitle = ""
        body_lines = lines[1:]
        if body_lines and body_lines[0].strip().startswith("### "):
            subtitle = body_lines[0].strip().lstrip("#").strip().strip("*")
            body_lines = body_lines[1:]
        body_md = "\n".join(body_lines).strip()
        body_md = re.sub(r"^(?:---\s*\n)+", "", body_md)
        body_md = re.sub(r"(?:\n\s*---)+$", "", body_md)

        m = re.match(r"^(CHAPTER (\d+)):\s*(.*)$", first_line)
        if m:
            badge = f"CHAPTER {m.group(2)}"
            title = m.group(3).strip()
            num = int(m.group(2))
        else:
            badge = "BONUS APPENDIX"
            title = first_line.replace("BONUS APPENDIX:", "").strip()
            num = 15
        chapters.append({"num": num, "badge": badge, "title": title, "subtitle": subtitle, "body_md": body_md})
    return chapters


def build_interior_html(chapters, author_name: str, add_trailing_blank: bool = False) -> str:
    toc_rows = "\n".join(
        f'<tr><td class="toc-num">{html.escape(c["badge"])}</td><td class="toc-title">{html.escape(sanitize_for_bw_print(c["title"]))}</td></tr>'
        for c in chapters
    )

    ch_blocks = []
    for c in chapters:
        body_html = md_to_html(c["body_md"])
        ch_blocks.append(f"""
        <section class="chapter">
          <div class="chapter-opener">
            <div class="ch-kicker">{html.escape(c["badge"])}</div>
            <h1 class="ch-title">{html.escape(sanitize_for_bw_print(c["title"]))}</h1>
            {f'<p class="ch-sub">{html.escape(sanitize_for_bw_print(c["subtitle"]))}</p>' if c["subtitle"] else ""}
            <div class="ch-rule"></div>
          </div>
          <div class="ch-body">
            {body_html}
          </div>
        </section>
        """)

    author_esc = html.escape(author_name)
    trailing = '<section class="front-page"><p class="notes-head">NOTES</p>' + ('<div class="write-line" style="height:26pt;"></div>' * 16) + '</section>' if add_trailing_blank else ""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Speak Like a CEO — Print Interior</title>
<style>
  @page {{
    size: {TRIM_W_IN}in {TRIM_H_IN}in;
    margin: 0.65in 0.55in 0.68in 0.75in;
    @top-center {{
      content: "SPEAK LIKE A CEO";
      font-family: "Liberation Sans", sans-serif;
      font-size: 7.2pt;
      letter-spacing: 0.14em;
      color: #555;
      vertical-align: bottom;
      padding-bottom: 8pt;
    }}
    @bottom-center {{
      content: counter(page);
      font-family: "Liberation Serif", Georgia, serif;
      font-size: 9pt;
      color: #222;
      vertical-align: top;
      padding-top: 6pt;
    }}
  }}
  @page :left {{
    margin: 0.65in 0.75in 0.68in 0.55in;
  }}
  @page :right {{
    margin: 0.65in 0.55in 0.68in 0.75in;
  }}
  @page front {{
    margin: 0.75in 0.65in 0.75in 0.75in;
    @top-center {{ content: none; }}
    @bottom-center {{ content: none; }}
  }}

  * {{ box-sizing: border-box; }}
  body {{
    font-family: "Liberation Serif", "DejaVu Serif", Georgia, serif;
    font-size: 10pt;
    line-height: 1.48;
    color: #111;
    margin: 0;
    padding: 0;
    overflow-wrap: break-word;
    word-wrap: break-word;
  }}

  /* Front Matter Pages */
  .front-page {{
    page: front;
    break-after: page;
    position: relative;
  }}
  .half-title {{
    padding-top: 2.3in;
    text-align: center;
  }}
  .half-title h1 {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 20pt;
    letter-spacing: 0.1em;
    font-weight: 700;
    margin: 0 0 8pt;
  }}
  .half-title p {{
    font-style: italic;
    font-size: 10.5pt;
    color: #444;
    margin: 0;
  }}

  .full-title {{
    padding-top: 1.65in;
    text-align: center;
  }}
  .full-title .kicker {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 8.5pt;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #444;
    margin-bottom: 14pt;
  }}
  .full-title h1 {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 27pt;
    line-height: 1.12;
    letter-spacing: 0.04em;
    margin: 0 0 12pt;
    font-weight: 700;
  }}
  .full-title .sub {{
    font-size: 12pt;
    font-style: italic;
    color: #333;
    margin: 0 0 18pt;
  }}
  .full-title .rule {{
    width: 0.9in;
    height: 1.5pt;
    background: #111;
    margin: 0 auto 24pt;
  }}
  .full-title .meta-line {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 8.5pt;
    letter-spacing: 0.08em;
    color: #333;
    margin: 0 0 1.5in;
  }}
  .full-title .author {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 13pt;
    font-weight: 700;
    letter-spacing: 0.06em;
    margin: 0;
  }}

  .copyright-page {{
    padding-top: 2.8in;
    font-size: 8.5pt;
    line-height: 1.55;
    color: #333;
  }}
  .copyright-page p {{ margin: 0 0 8pt; }}
  .copyright-page .cr-title {{
    font-family: "Liberation Sans", sans-serif;
    font-weight: 700;
    font-size: 9.5pt;
    color: #111;
    margin-bottom: 10pt;
  }}

  .dedication {{
    padding-top: 2.5in;
    text-align: center;
    font-style: italic;
    font-size: 11pt;
    line-height: 1.7;
    color: #222;
  }}

  .toc-page h2 {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 15pt;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-align: center;
    margin: 0 0 16pt;
    padding-bottom: 8pt;
    border-bottom: 1pt solid #222;
  }}
  table.toc-table {{
    width: 100%;
    border-collapse: collapse;
    margin: 0;
  }}
  table.toc-table td {{
    border: none;
    border-bottom: 0.5pt dotted #aaa;
    padding: 5.5pt 4pt;
    font-size: 9pt;
    vertical-align: top;
  }}
  table.toc-table td.toc-num {{
    width: 1.15in;
    font-family: "Liberation Sans", sans-serif;
    font-weight: 700;
    font-size: 8pt;
    color: #333;
    white-space: nowrap;
  }}

  /* Chapters */
  .chapter {{
    break-before: page;
  }}
  .chapter-opener {{
    margin-bottom: 14pt;
    padding-top: 8pt;
  }}
  .ch-kicker {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #444;
    margin-bottom: 4pt;
  }}
  .ch-title {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 16pt;
    line-height: 1.2;
    font-weight: 700;
    margin: 0 0 6pt;
    color: #000;
  }}
  .ch-sub {{
    font-size: 9.8pt;
    font-style: italic;
    color: #444;
    margin: 0 0 10pt;
  }}
  .ch-rule {{
    height: 1.2pt;
    width: 100%;
    background: #111;
    margin-bottom: 10pt;
  }}

  /* Body Typography */
  h2 {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 11.5pt;
    font-weight: 700;
    margin: 14pt 0 6pt;
    color: #000;
    break-after: avoid;
  }}
  h2.action-heading {{
    border-top: 1.2pt solid #111;
    border-bottom: 0.6pt solid #555;
    padding: 5pt 0;
    margin-top: 16pt;
    letter-spacing: 0.03em;
  }}
  h3 {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 10pt;
    font-weight: 700;
    margin: 11pt 0 4pt;
    color: #111;
    break-after: avoid;
  }}
  h4 {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 9.5pt;
    font-weight: 700;
    margin: 8pt 0 3pt;
    break-after: avoid;
  }}
  p {{
    margin: 0 0 6.5pt;
    text-align: left;
    orphans: 2;
    widows: 2;
  }}
  .half-title p, .full-title p, .dedication p, .center-page p {{
    text-align: center;
  }}
  ul, ol {{
    margin: 4pt 0 8pt;
    padding-left: 16pt;
  }}
  li {{
    margin-bottom: 3.5pt;
  }}
  ul.checklist {{
    list-style: none;
    padding-left: 2pt;
  }}
  ul.checklist li {{
    margin-bottom: 4.5pt;
  }}

  hr {{
    border: none;
    border-top: 0.5pt solid #ccc;
    margin: 10pt 0;
  }}

  blockquote {{
    margin: 8pt 0;
    padding: 6pt 10pt;
    border-left: 2.2pt solid #222;
    background: #f5f5f5;
    font-size: 9.4pt;
    break-inside: avoid;
  }}
  blockquote p:last-child {{ margin-bottom: 0; }}

  .gate-box {{
    margin: 8pt 0 12pt;
    padding: 8pt 10pt;
    border: 1.2pt solid #111;
    background: #f7f7f7;
    font-size: 9.2pt;
    break-inside: avoid;
  }}
  .gate-box h3 {{
    margin-top: 0;
    font-size: 9.5pt;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }}
  .gate-box p:last-child, .gate-box ul:last-child {{ margin-bottom: 0; }}

  table {{
    width: 100%;
    border-collapse: collapse;
    margin: 8pt 0 10pt;
    font-size: 8.6pt;
    line-height: 1.38;
  }}
  th, td {{
    border: 0.5pt solid #888;
    padding: 4.5pt 5.5pt;
    text-align: left;
    vertical-align: top;
  }}
  thead th {{
    font-family: "Liberation Sans", sans-serif;
    font-weight: 700;
    background: #eaeaea;
    color: #000;
  }}
  tr {{ break-inside: avoid; }}

  code {{
    font-family: "Liberation Mono", monospace;
    font-size: 8.4pt;
    background: #f0f0f0;
    padding: 0.5pt 3pt;
    border-radius: 2pt;
  }}
  .blank-inline {{
    display: inline-block;
    border-bottom: 0.7pt solid #444;
    min-width: 1.1in;
    color: transparent;
    line-height: 1;
  }}
  .writing-box {{
    margin: 6pt 0 10pt;
    break-inside: avoid;
  }}
  .write-line {{
    height: 20pt;
    border-bottom: 0.6pt solid #888;
    width: 100%;
  }}
  .notes-head {{
    font-family: "Liberation Sans", sans-serif;
    font-size: 11pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-align: center;
    margin: 0 0 12pt;
  }}

  /* End Matter */
  .end-box {{
    padding-top: 1.1in;
  }}
  .end-box h2 {{
    font-size: 13pt;
    border-bottom: 1pt solid #222;
    padding-bottom: 6pt;
    margin-bottom: 12pt;
  }}
  .web-card {{
    border: 1pt solid #222;
    padding: 10pt 12pt;
    margin-top: 14pt;
    background: #f6f6f6;
  }}
</style>
</head>
<body>

  <!-- Page 1: Half Title -->
  <section class="front-page half-title">
    <h1>SPEAK LIKE A CEO</h1>
    <p>Padhne Wali Nahi, Bolne Wali Book</p>
  </section>

  <!-- Page 2: Free Interactive Companion Web App -->
  <section class="front-page center-page" style="padding-top: 2.2in; text-align: center;">
    <p style="font-family: 'Liberation Sans', sans-serif; font-size: 8.5pt; letter-spacing: 0.14em; text-transform: uppercase; color: #444;">FREE INTERACTIVE COMPANION WEB APP</p>
    <p style="font-size: 10.5pt; margin: 10pt 0 14pt;">Is book ke saare <strong>65 Normal-vs-Pro Scenarios</strong>, <strong>Daily 5-Minute Drill Gym</strong>, <strong>Built-In Camera Studio</strong>, aur <strong>Progress Charts</strong> free mein online practice karein:</p>
    <p style="font-family: 'Liberation Mono', monospace; font-size: 9pt; border: 0.8pt solid #222; display: inline-block; padding: 6pt 10pt;">https://thehellologic-arch.github.io/speak-like-a-ceo/</p>
  </section>

  <!-- Page 3: Full Title Page -->
  <section class="front-page full-title">
    <div class="kicker">NO GYAAN. ONLY ACTION.</div>
    <h1>SPEAK LIKE<br />A CEO</h1>
    <p class="sub">Padhne Wali Nahi, Bolne Wali Book</p>
    <p style="font-family: 'Liberation Sans', sans-serif; font-size: 8.5pt; font-weight: 700; letter-spacing: 0.14em; display: inline-block; border: 1pt solid #111; padding: 4pt 10pt; margin: 0 0 14pt;">HINGLISH EDITION (HINDI + ENGLISH)</p>
    <div class="rule"></div>
    <p class="meta-line">13 FRAMEWORKS &middot; 65 REAL SCENARIOS &middot; 8-WEEK ACTION PLAN</p>
    <p class="author">{author_esc}</p>
  </section>

  <!-- Page 4: Copyright & ISBN Page -->
  <section class="front-page copyright-page">
    <p class="cr-title">SPEAK LIKE A CEO: Padhne Wali Nahi, Bolne Wali Book</p>
    <p>Copyright &copy; 2026 by {author_esc}. All rights reserved.</p>
    <p>No part of this publication may be reproduced, stored in a retrieval system, or transmitted in any form or by any means—electronic, mechanical, photocopying, recording, or otherwise—without prior written permission of the author, except for brief quotations in reviews and educational discussions.</p>
    <p><strong>First Paperback Edition:</strong> 2026<br />
    <strong>ISBN:</strong> <em>[Assigned automatically by Notion Press upon publishing]</em><br />
    <strong>Language:</strong> Hinglish (Roman Hindi + English)</p>
    <p><strong>Disclaimer:</strong> All workplace scenarios, dialogues, and character names used in this book are fictionalized for practical communication training. Any resemblance to actual persons or organizations is purely coincidental.</p>
    <p><strong>Free Companion Web App:</strong><br />
    <code>https://thehellologic-arch.github.io/speak-like-a-ceo/</code></p>
  </section>

  <!-- Page 5: Dedication -->
  <section class="front-page dedication">
    <p>Un sabhi smart engineers, managers, founders,<br />
    aur professionals ke naam —<br />
    jinke dimaag mein zabardast ideas hote hain,<br />
    par meeting mein bolte waqt aawaz ruk jaati thi.</p>
    <p style="margin-top: 18pt; font-style: normal; font-weight: 700;">Ab aapki baari hai. Camera on karo.</p>
  </section>

  <!-- Page 6: Table of Contents -->
  <section class="front-page toc-page">
    <h2>Table of Contents</h2>
    <table class="toc-table">
      <tbody>
        {toc_rows}
      </tbody>
    </table>
  </section>

  <!-- Chapters 0 to 14 + Bonus Appendix -->
  {"".join(ch_blocks)}

  <!-- End Matter: About the Author + Companion App -->
  <section class="front-page end-box">
    <h2>About the Author</h2>
    <p><strong>{author_esc}</strong> is a Software Engineer by passion with real-world industry experience working across engineering and business teams. Over the years, he saw countless talented engineers and new joiners hold back in meetings—not because they lacked technical skill, but because nobody ever taught them how to communicate clearly in standups, KT sessions, design reviews, and leadership calls.</p>
    <p><em>Speak Like a CEO</em> is a collection of his practical industry learnings, mistakes observed on the job, and tested communication frameworks—built as an 8-week action system so every professional can stop just reading theory and start speaking with clarity and confidence.</p>
    <div class="web-card">
      <h3 style="margin-top:0;">Continue Your Practice Online (Free)</h3>
      <p style="margin-bottom:4pt;">Use the interactive Course, 65 Normal-vs-Pro Scenarios, Blind-Recall Trainer, Daily Drill Camera Studio, and Progress Charts at:</p>
      <p style="margin:0;"><code>https://thehellologic-arch.github.io/speak-like-a-ceo/</code></p>
    </div>
  </section>

  {trailing}
</body>
</html>"""


def build_front_cover_html(author_name: str) -> str:
    """Renders 300 DPI Front Cover (5.5" + 0.125" bleed = 5.625" W, 8.5" + 0.25" bleed = 8.75" H)."""
    w_px = round((TRIM_W_IN + BLEED_IN) * 300)   # 1688 px
    h_px = round((TRIM_H_IN + 2 * BLEED_IN) * 300)  # 2625 px
    author_esc = html.escape(author_name.upper())
    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{ width: {w_px}px; height: {h_px}px; overflow: hidden; background: #10131A; }}
  .cover {{
    width: {w_px}px; height: {h_px}px;
    background: radial-gradient(circle at 82% 16%, #232B3D 0%, #10131A 56%, #090B10 100%);
    color: #F8F7F4;
    font-family: "Liberation Sans", sans-serif;
    padding: 185px 150px 175px 150px;
    display: flex; flex-direction: column; justify-content: space-between;
    position: relative;
  }}
  .top-bar {{
    display: flex; align-items: center; justify-content: space-between; gap: 22px;
  }}
  .top-left {{ display: flex; align-items: center; gap: 20px; }}
  .top-left .line {{ width: 70px; height: 6px; background: #D8A94B; }}
  .top-left span {{
    font-size: 32px; font-weight: 700; letter-spacing: 0.18em; color: #D8A94B;
  }}
  .hinglish-pill {{
    display: inline-block; align-self: flex-start;
    background: #D8A94B; color: #10131A;
    font-size: 36px; font-weight: 700; letter-spacing: 0.12em;
    padding: 16px 34px; border-radius: 8px;
    margin-top: 44px;
  }}
  .title-block {{ margin-top: 72px; }}
  .title-main {{
    font-size: 192px; line-height: 0.96; font-weight: 700; letter-spacing: -0.02em; color: #FFFFFF;
  }}
  .title-ceo {{
    font-size: 256px; line-height: 0.95; font-weight: 700; letter-spacing: 0.02em; color: #D8A94B;
    margin-top: 16px;
  }}
  .subtitle {{
    font-family: "Liberation Serif", Georgia, serif;
    font-style: italic;
    font-size: 58px;
    line-height: 1.3;
    color: #E2E5EC;
    margin-top: 46px;
  }}
  .divider {{
    width: 100%; height: 3px; background: linear-gradient(90deg, #D8A94B 0%, rgba(216,169,75,0.12) 100%);
    margin: 56px 0 48px;
  }}
  .pillars {{
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px;
  }}
  .pillar {{
    border-left: 5px solid #D8A94B; padding-left: 22px;
  }}
  .pillar .num {{ font-size: 54px; font-weight: 700; color: #FFFFFF; line-height: 1.05; }}
  .pillar .lbl {{ font-size: 28px; color: #B5BCCB; margin-top: 8px; line-height: 1.25; }}
  .footer {{
    margin-top: auto; padding-top: 70px;
    display: flex; flex-direction: column; gap: 22px;
  }}
  .badge {{
    display: inline-block; align-self: flex-start;
    border: 3px solid rgba(216,169,75,0.65);
    color: #E8C77B;
    font-size: 29px; font-weight: 700; letter-spacing: 0.14em;
    padding: 14px 28px; border-radius: 6px;
  }}
  .author {{
    font-size: 56px; font-weight: 700; letter-spacing: 0.14em; color: #FFFFFF;
    margin-top: 14px;
  }}
</style></head>
<body>
  <div class="cover">
    <div>
      <div class="top-bar"><div class="top-left"><div class="line"></div><span>NO GYAAN. ONLY ACTION.</span></div></div>
      <div class="title-block">
        <div class="title-main">SPEAK<br />LIKE A</div>
        <div class="title-ceo">CEO</div>
        <div class="subtitle">Padhne Wali Nahi, Bolne Wali Book</div>
        <div class="hinglish-pill">IN HINGLISH &middot; HINDI + ENGLISH</div>
      </div>
      <div class="divider"></div>
      <div class="pillars">
        <div class="pillar"><div class="num">13</div><div class="lbl">Executive<br />Frameworks</div></div>
        <div class="pillar"><div class="num">65</div><div class="lbl">Normal vs Pro<br />Scenarios</div></div>
        <div class="pillar"><div class="num">8 Wks</div><div class="lbl">Measurable<br />Action Plan</div></div>
      </div>
    </div>
    <div class="footer">
      <div class="badge">FREE INTERACTIVE PRACTICE WEB APP INSIDE</div>
      <div class="author">{author_esc}</div>
    </div>
  </div>
</body></html>""", w_px, h_px


def build_full_wrap_cover_html(author_name: str, page_count: int, paper: str) -> tuple[str, float, float, float]:
    """Full-wrap Paperback Cover PDF: Bleed + Back + Spine + Front + Bleed."""
    spine_in = round(page_count * CALIPER_IN[paper], 3)
    total_w = round(BLEED_IN + TRIM_W_IN + spine_in + TRIM_W_IN + BLEED_IN, 3)
    total_h = round(BLEED_IN + TRIM_H_IN + BLEED_IN, 3)
    author_esc = html.escape(author_name.upper())
    author_reg = html.escape(author_name)

    spine_text_ok = page_count >= 80
    spine_font_pt = 10.5 if spine_in >= 0.45 else (8.5 if spine_in >= 0.32 else 7.0)

    doc = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><style>
  @page {{ size: {total_w}in {total_h}in; margin: 0; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: {total_w}in; height: {total_h}in; overflow: hidden;
    background: #10131A; color: #F8F7F4;
    font-family: "Liberation Sans", sans-serif;
  }}
  .wrap {{
    display: flex; width: {total_w}in; height: {total_h}in;
    background: linear-gradient(135deg, #161B26 0%, #10131A 52%, #0B0E14 100%);
  }}
  /* Back Cover (includes left bleed + top/bottom bleed) */
  .back {{
    width: {BLEED_IN + TRIM_W_IN}in;
    height: {total_h}in;
    padding: {BLEED_IN + 0.55}in 0.48in {BLEED_IN + 0.42}in {BLEED_IN + 0.48}in;
    display: flex; flex-direction: column; justify-content: space-between;
    position: relative;
  }}
  .back-hook {{
    font-size: 13.5pt; font-weight: 700; line-height: 1.32; color: #D8A94B;
    margin-bottom: 10pt;
  }}
  .back-p {{
    font-family: "Liberation Serif", Georgia, serif;
    font-size: 9.4pt; line-height: 1.48; color: #E2E5EC; margin-bottom: 9pt;
  }}
  .back-list {{
    list-style: none; margin: 4pt 0 10pt; padding: 0;
  }}
  .back-list li {{
    font-size: 8.8pt; line-height: 1.42; color: #F2F4F8;
    margin-bottom: 5.5pt; padding-left: 12pt; position: relative;
  }}
  .back-list li::before {{
    content: "\\25A0"; color: #D8A94B; position: absolute; left: 0; top: 0; font-size: 7pt;
  }}
  .back-bottom {{
    display: flex; justify-content: space-between; align-items: flex-end; gap: 0.22in;
  }}
  .back-author {{
    flex: 1;
    border-top: 0.8pt solid rgba(216,169,75,0.45);
    padding-top: 7pt;
    font-size: 7.8pt; line-height: 1.42; color: #C2C8D6;
  }}
  /* Barcode safe zone: bottom-right of back cover (2.4" x 1.4") — completely empty so Notion Press stamps its own barcode with zero preflight warnings */
  .barcode-box {{
    width: 2.4in; height: 1.4in; flex-shrink: 0;
    background: transparent;
  }}

  /* Spine */
  .spine {{
    width: {spine_in}in;
    height: {total_h}in;
    background: #0B0D12;
    border-left: 0.4pt solid rgba(216,169,75,0.22);
    border-right: 0.4pt solid rgba(216,169,75,0.22);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }}
  .spine-inner {{
    writing-mode: vertical-rl;
    transform: rotate(0deg);
    display: flex; align-items: center; justify-content: space-between;
    height: {TRIM_H_IN - 1.1}in;
    font-size: {spine_font_pt}pt; font-weight: 700; letter-spacing: 0.12em;
    white-space: nowrap;
  }}
  .spine-title {{ color: #D8A94B; }}
  .spine-author {{ color: #E2E5EC; font-weight: 400; font-size: {max(6.5, spine_font_pt - 1.5)}pt; }}

  /* Front Cover (includes right bleed + top/bottom bleed) */
  .front {{
    width: {TRIM_W_IN + BLEED_IN}in;
    height: {total_h}in;
    padding: {BLEED_IN + 0.55}in {BLEED_IN + 0.48}in {BLEED_IN + 0.52}in 0.48in;
    display: flex; flex-direction: column; justify-content: space-between;
    background: radial-gradient(circle at 82% 16%, #232B3D 0%, #10131A 56%, #090B10 100%);
  }}
  .f-top {{ display: flex; align-items: center; gap: 8pt; }}
  .f-line {{ width: 28pt; height: 2pt; background: #D8A94B; }}
  .f-top span {{ font-size: 8.5pt; font-weight: 700; letter-spacing: 0.2em; color: #D8A94B; }}
  .f-title {{ margin-top: 26pt; font-size: 46pt; line-height: 0.96; font-weight: 700; color: #FFF; }}
  .f-ceo {{ font-size: 62pt; line-height: 0.95; font-weight: 700; color: #D8A94B; margin-top: 4pt; }}
  .f-sub {{
    font-family: "Liberation Serif", Georgia, serif; font-style: italic;
    font-size: 14pt; color: #E2E5EC; margin-top: 11pt;
  }}
  .f-hinglish {{
    display: inline-block;
    background: #D8A94B; color: #10131A;
    font-size: 8.8pt; font-weight: 700; letter-spacing: 0.12em;
    padding: 4pt 10pt; border-radius: 2.5pt;
    margin-top: 11pt;
  }}
  .f-div {{ width: 100%; height: 1pt; background: linear-gradient(90deg, #D8A94B 0%, rgba(216,169,75,0.12) 100%); margin: 14pt 0 12pt; }}
  .f-pillars {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 8pt; }}
  .f-pil {{ border-left: 1.5pt solid #D8A94B; padding-left: 6pt; }}
  .f-pil .n {{ font-size: 13pt; font-weight: 700; color: #FFF; }}
  .f-pil .l {{ font-size: 7pt; color: #B5BCCB; margin-top: 2pt; line-height: 1.25; }}
  .f-foot {{ display: flex; flex-direction: column; gap: 8pt; }}
  .f-badge {{
    display: inline-block; align-self: flex-start;
    border: 0.8pt solid rgba(216,169,75,0.65); color: #E8C77B;
    font-size: 7pt; font-weight: 700; letter-spacing: 0.12em;
    padding: 4pt 8pt; border-radius: 2pt;
  }}
  .f-author {{ font-size: 13.5pt; font-weight: 700; letter-spacing: 0.14em; color: #FFF; margin-top: 4pt; }}
</style></head>
<body>
  <div class="wrap">
    <div class="back">
      <div>
        <div class="back-hook">Meeting mein dimaag mein best idea hota hai — par bolte waqt aawaz ruk jaati hai?</div>
        <p class="back-p">YouTube videos dekhkar aur communication books padhkar koi leader nahi banta — <strong>bolne se banta hai.</strong> <em>Speak Like a CEO</em> ek theory book nahi, ek <strong>8-Week Action Gym</strong> hai jo Indian engineers, managers, aur founders ke liye Hinglish mein likhi gayi hai.</p>
        <ul class="back-list">
          <li><strong>13 Executive Frameworks:</strong> P.A.C.E. (voice), BLUF &amp; PREP, C.A.O. (meetings), A.C.P. (disagreement), D.O.D.R., S.B.I.N. (hard feedback), D.W.E.N., H.M.P., B.F.T.W. (KT sessions), P.V.A.C. (Q&amp;A), C.Q.F., S.C.R.L. (storytelling) &amp; S.C.Q.A. (2-min VP updates).</li>
          <li><strong>65 "Normal vs Pro" Real Scenarios:</strong> Standups, client calls, KT walkthroughs, skip-level reviews, interviews — dekho normal insaan kya bolta hai aur CEO-level speaker kya bolta hai.</li>
          <li><strong>Action Arenas &amp; 8-Week Measurable Plan:</strong> Har chapter mein script templates, video exercises, 5-point scorecards, aur free interactive web app access.</li>
        </ul>
      </div>
      <div class="back-bottom">
        <div class="back-author">
          <strong style="color:#FFF;">{author_reg}</strong><br />
          Free Companion Web App:<br />
          <span style="color:#D8A94B;">thehellologic-arch.github.io/speak-like-a-ceo</span><br />
          Category: Business &amp; Communication
        </div>
        <div class="barcode-box" aria-label="ISBN Barcode Safe Area"></div>
      </div>
    </div>

    <div class="spine">
      {f'<div class="spine-inner"><span class="spine-title">SPEAK LIKE A CEO</span><span class="spine-author">{author_esc}</span></div>' if spine_text_ok else ""}
    </div>

    <div class="front">
      <div>
        <div class="f-top"><div class="f-line"></div><span>NO GYAAN. ONLY ACTION.</span></div>
        <div class="f-title">SPEAK<br />LIKE A</div>
        <div class="f-ceo">CEO</div>
        <div class="f-sub">Padhne Wali Nahi, Bolne Wali Book</div>
        <div class="f-hinglish">IN HINGLISH &middot; HINDI + ENGLISH</div>
        <div class="f-div"></div>
        <div class="f-pillars">
          <div class="f-pil"><div class="n">13</div><div class="l">Executive<br />Frameworks</div></div>
          <div class="f-pil"><div class="n">65</div><div class="l">Normal vs Pro<br />Scenarios</div></div>
          <div class="f-pil"><div class="n">8 Wks</div><div class="l">Measurable<br />Action Plan</div></div>
        </div>
      </div>
      <div class="f-foot">
        <div class="f-badge">FREE INTERACTIVE PRACTICE WEB APP INSIDE</div>
        <div class="f-author">{author_esc}</div>
      </div>
    </div>
  </div>
</body></html>"""
    return doc, total_w, total_h, spine_in


def chrome_pdf(html_str: str, out_pdf: Path):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(html_str)
        tmp = Path(f.name)
    try:
        subprocess.run(
            [
                "google-chrome", "--headless", "--disable-gpu", "--no-sandbox",
                "--no-pdf-header-footer", f"--print-to-pdf={out_pdf}", tmp.as_uri()
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        tmp.unlink(missing_ok=True)


def chrome_png(html_str: str, out_png: Path, w: int, h: int):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(html_str)
        tmp = Path(f.name)
    try:
        subprocess.run(
            [
                "google-chrome", "--headless", "--disable-gpu", "--no-sandbox",
                f"--window-size={w},{h}", "--hide-scrollbars", "--force-device-scale-factor=1",
                f"--screenshot={out_png}", tmp.as_uri()
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        tmp.unlink(missing_ok=True)


def count_pdf_pages(pdf_path: Path) -> int:
    data = pdf_path.read_bytes()
    return len(re.findall(rb"/Type\s*/Page\b", data))


def build_standalone_cover_pdf_html(side: str, author_name: str) -> str:
    """Standalone 1-page 5.5x8.5 full-bleed Front or Back Cover PDF (zero shrink-to-fit)."""
    author_esc = html.escape(author_name.upper())
    author_reg = html.escape(author_name)
    if side == "front":
        body = f"""
  <div class="pdf-cover-front">
    <div>
      <div class="cf-top"><div class="cf-line"></div><span>NO GYAAN. ONLY ACTION.</span></div>
      <div class="cf-title">SPEAK<br />LIKE A</div>
      <div class="cf-ceo">CEO</div>
      <div class="cf-sub">Padhne Wali Nahi, Bolne Wali Book</div>
      <div class="cf-hinglish">IN HINGLISH &middot; HINDI + ENGLISH</div>
      <div class="cf-div"></div>
      <div class="cf-pillars">
        <div class="cf-pil"><div class="n">13</div><div class="l">Executive<br />Frameworks</div></div>
        <div class="cf-pil"><div class="n">65</div><div class="l">Normal vs Pro<br />Scenarios</div></div>
        <div class="cf-pil"><div class="n">8 Wks</div><div class="l">Measurable<br />Action Plan</div></div>
      </div>
    </div>
    <div class="cf-foot">
      <div class="cf-badge">FREE INTERACTIVE PRACTICE WEB APP INSIDE</div>
      <div class="cf-author">{author_esc}</div>
    </div>
  </div>"""
    else:
        body = f"""
  <div class="pdf-cover-back">
    <div>
      <div class="cb-hook">Meeting mein dimaag mein best idea hota hai — par bolte waqt aawaz ruk jaati hai?</div>
      <p class="cb-p">YouTube videos dekhkar aur communication books padhkar koi leader nahi banta — <strong>bolne se banta hai.</strong> <em>Speak Like a CEO</em> ek theory book nahi, ek <strong>8-Week Action Gym</strong> hai jo Indian engineers, managers, aur founders ke liye Hinglish mein likhi gayi hai.</p>
      <ul class="cb-list">
        <li><strong>13 Executive Frameworks:</strong> P.A.C.E. (voice), BLUF &amp; PREP, C.A.O. (meetings), A.C.P. (disagreement), D.O.D.R., S.B.I.N. (hard feedback), D.W.E.N., H.M.P., B.F.T.W. (KT sessions), P.V.A.C. (Q&amp;A), C.Q.F., S.C.R.L. (storytelling) &amp; S.C.Q.A. (2-min VP updates).</li>
        <li><strong>65 "Normal vs Pro" Real Scenarios:</strong> Standups, client calls, KT walkthroughs, skip-level reviews, interviews — dekho normal insaan kya bolta hai aur CEO-level speaker kya bolta hai.</li>
        <li><strong>Action Arenas &amp; 8-Week Measurable Plan:</strong> Har chapter mein script templates, video exercises, 5-point scorecards, aur free interactive web app access.</li>
      </ul>
    </div>
    <div class="cb-foot">
      <strong style="color:#FFF;">{author_reg}</strong><br />
      Free Interactive Practice Web App:<br />
      <a href="https://thehellologic-arch.github.io/speak-like-a-ceo/">https://thehellologic-arch.github.io/speak-like-a-ceo/</a><br />
      Hinglish Edition &middot; Business &amp; Leadership Communication
    </div>
  </div>"""

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><style>
  @page {{ size: {TRIM_W_IN}in {TRIM_H_IN}in; margin: 0; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{ width: {TRIM_W_IN}in; height: {TRIM_H_IN}in; overflow: hidden; background: #10131A; }}
  .pdf-cover-front, .pdf-cover-back {{
    width: {TRIM_W_IN}in; height: {TRIM_H_IN}in; overflow: hidden;
    color: #F8F7F4; font-family: "Liberation Sans", sans-serif;
    display: flex; flex-direction: column; justify-content: space-between;
  }}
  .pdf-cover-front {{
    background: radial-gradient(circle at 82% 16%, #232B3D 0%, #10131A 56%, #090B10 100%);
    padding: 0.58in 0.5in 0.55in 0.5in;
  }}
  .pdf-cover-back {{
    background: linear-gradient(135deg, #161B26 0%, #10131A 52%, #0B0E14 100%);
    padding: 0.62in 0.52in 0.55in 0.52in;
  }}
  .cf-top {{ display: flex; align-items: center; gap: 8pt; }}
  .cf-line {{ width: 28pt; height: 2pt; background: #D8A94B; }}
  .cf-top span {{ font-size: 8.5pt; font-weight: 700; letter-spacing: 0.2em; color: #D8A94B; }}
  .cf-title {{ margin-top: 26pt; font-size: 46pt; line-height: 0.96; font-weight: 700; color: #FFF; }}
  .cf-ceo {{ font-size: 62pt; line-height: 0.95; font-weight: 700; color: #D8A94B; margin-top: 4pt; }}
  .cf-sub {{
    font-family: "Liberation Serif", Georgia, serif; font-style: italic;
    font-size: 14pt; color: #E2E5EC; margin-top: 11pt;
  }}
  .cf-hinglish {{
    display: inline-block; background: #D8A94B; color: #10131A;
    font-size: 8.8pt; font-weight: 700; letter-spacing: 0.12em;
    padding: 4pt 10pt; border-radius: 2.5pt; margin-top: 11pt;
  }}
  .cf-div {{ width: 100%; height: 1pt; background: linear-gradient(90deg, #D8A94B 0%, rgba(216,169,75,0.12) 100%); margin: 14pt 0 12pt; }}
  .cf-pillars {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 8pt; }}
  .cf-pil {{ border-left: 1.5pt solid #D8A94B; padding-left: 6pt; }}
  .cf-pil .n {{ font-size: 13pt; font-weight: 700; color: #FFF; }}
  .cf-pil .l {{ font-size: 7pt; color: #B5BCCB; margin-top: 2pt; line-height: 1.25; }}
  .cf-foot {{ display: flex; flex-direction: column; gap: 8pt; }}
  .cf-badge {{
    display: inline-block; align-self: flex-start;
    border: 0.8pt solid rgba(216,169,75,0.65); color: #E8C77B;
    font-size: 7pt; font-weight: 700; letter-spacing: 0.12em;
    padding: 4pt 8pt; border-radius: 2pt;
  }}
  .cf-author {{ font-size: 13.5pt; font-weight: 700; letter-spacing: 0.14em; color: #FFF; margin-top: 4pt; }}
  .cb-hook {{ font-size: 14pt; font-weight: 700; line-height: 1.32; color: #D8A94B; margin-bottom: 12pt; }}
  .cb-p {{ font-family: "Liberation Serif", Georgia, serif; font-size: 9.8pt; line-height: 1.52; color: #E2E5EC; margin-bottom: 10pt; }}
  .cb-list {{ list-style: none; margin: 4pt 0 12pt; padding: 0; }}
  .cb-list li {{ font-size: 9pt; line-height: 1.46; color: #F2F4F8; margin-bottom: 6.5pt; padding-left: 12pt; position: relative; }}
  .cb-list li::before {{ content: "\\25A0"; color: #D8A94B; position: absolute; left: 0; top: 0; font-size: 7pt; }}
  .cb-foot {{
    border-top: 0.8pt solid rgba(216,169,75,0.45);
    padding-top: 9pt; font-size: 8.5pt; line-height: 1.5; color: #C2C8D6;
  }}
  .cb-foot a {{ color: #D8A94B; text-decoration: none; }}
</style></head><body>{body}</body></html>"""


def merge_pdfs(pdf_paths: list[Path], out_pdf: Path):
    from pypdf import PdfWriter
    writer = PdfWriter()
    for p in pdf_paths:
        writer.append(str(p))
    with out_pdf.open("wb") as f:
        writer.write(f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--author", default="Gaurav Saini", help="Author name printed on title, copyright, and cover")
    ap.add_argument("--paper", choices=["cream", "white"], default="cream", help="Paper type for spine calculation")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw_md = SRC_MD.read_text(encoding="utf-8")
    chapters = parse_chapters(raw_md)

    # 1. Build Print-Only Interior PDF (no cover, even page count for Notion Press / Pothi)
    interior_pdf = OUT_DIR / "Speak-Like-a-CEO-Interior-5.5x8.5.pdf"
    html_doc = build_interior_html(chapters, args.author, add_trailing_blank=False)
    chrome_pdf(html_doc, interior_pdf)
    pages = count_pdf_pages(interior_pdf)
    if pages % 2 == 1:
        html_doc = build_interior_html(chapters, args.author, add_trailing_blank=True)
        chrome_pdf(html_doc, interior_pdf)
        pages = count_pdf_pages(interior_pdf)

    # 2. Build 300 DPI Front Cover PNG (for Notion Press Cover Creator)
    front_html, fw, fh = build_front_cover_html(args.author)
    front_png = OUT_DIR / "Speak-Like-a-CEO-Front-Cover-300DPI.png"
    chrome_png(front_html, front_png, fw, fh)

    # 3. Build Full-Wrap Cover PDF (exact spine for final page count)
    wrap_html, wrap_w, wrap_h, spine_in = build_full_wrap_cover_html(args.author, pages, args.paper)
    wrap_pdf = OUT_DIR / "Speak-Like-a-CEO-Full-Cover-Wrap.pdf"
    chrome_pdf(wrap_html, wrap_pdf)

    # 4. Build Shareable Full Book PDF by merging standalone edge-to-edge Front + Interior + Back PDFs
    share_pdf = OUT_DIR / "Speak-Like-a-CEO-Full-Book-Shareable.pdf"
    with tempfile.TemporaryDirectory() as td:
        f_pdf = Path(td) / "front.pdf"
        b_pdf = Path(td) / "back.pdf"
        chrome_pdf(build_standalone_cover_pdf_html("front", args.author), f_pdf)
        chrome_pdf(build_standalone_cover_pdf_html("back", args.author), b_pdf)
        merge_pdfs([f_pdf, interior_pdf, b_pdf], share_pdf)
    share_pages = count_pdf_pages(share_pdf)

    specs = {
        "author": args.author,
        "trimSizeInches": f"{TRIM_W_IN} x {TRIM_H_IN}",
        "interiorPages": pages,
        "shareableFullBookPages": share_pages,
        "paper": args.paper,
        "spineWidthInches": spine_in,
        "fullWrapCoverInches": f"{wrap_w} x {wrap_h}",
        "frontCover300DpiPx": f"{fw} x {fh}",
        "interiorPdfBytes": interior_pdf.stat().st_size,
        "shareablePdfBytes": share_pdf.stat().st_size,
        "wrapPdfBytes": wrap_pdf.stat().st_size,
        "frontPngBytes": front_png.stat().st_size,
    }
    (OUT_DIR / "print-specs.json").write_text(json.dumps(specs, indent=2), encoding="utf-8")
    print(json.dumps(specs, indent=2))


if __name__ == "__main__":
    main()
