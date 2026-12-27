#!/usr/bin/env python3
"""
Builds Speak Like a CEO deliverables from book/speak-like-a-ceo.md:
  1. book/Speak-Like-a-CEO.epub  (strictly valid EPUB3)
  2. js/chapters-data.js         (structured Course + Book data for the web app)
"""
import html
import json
import os
import re
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_MD = ROOT / "book" / "speak-like-a-ceo.md"
OUT_EPUB = ROOT / "book" / "Speak-Like-a-CEO.epub"
OUT_JS = ROOT / "js" / "chapters-data.js"


def inline_md(text: str, is_epub: bool = False) -> str:
    s = html.escape(text, quote=False)

    def code_repl(m):
        inner = m.group(1)
        if re.fullmatch(r"[_/\s0-9()]+", inner) and "____" in inner:
            return f'<span class="blank-line">{inner}</span>'
        if re.fullmatch(r"\[\s*\]\s*Yes\s*\[\s*\]\s*No", inner):
            return "&#9744; Yes &#160;&#160; &#9744; No"
        if inner.startswith("[ ] "):
            return f"&#9744; {inner[4:]}"
        return f"<code>{inner}</code>"

    s = re.sub(r"`([^`]+)`", code_repl, s)
    s = re.sub(r"\*\*\*([^*]+)\*\*\*", r"<strong><em>\1</em></strong>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", s)
    return s


def md_to_html(md_text: str, is_epub: bool = False) -> str:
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
            t = inline_md(hm.group(2), is_epub)
            out.append(f"<h{lvl}>{t}</h{lvl}>")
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
            inner = md_to_html("\n".join(bq), is_epub)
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
            parts = ['<div class="table-wrap"><table><thead><tr>']
            for h in headers:
                parts.append(f"<th>{inline_md(h, is_epub)}</th>")
            parts.append("</tr></thead><tbody>")
            for r in rows:
                parts.append("<tr>")
                for c in r:
                    parts.append(f"<td>{inline_md(c, is_epub)}</td>")
                parts.append("</tr>")
            parts.append("</tbody></table></div>")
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
                    items.append(f'<li class="chk-item">{box} {inline_md(chk.group(2), is_epub)}</li>')
                else:
                    items.append(f"<li>{inline_md(raw_item, is_epub)}</li>")
                i += 1
            cls = ' class="checklist"' if is_chk else ""
            out.append(f"<ul{cls}>{''.join(items)}</ul>")
            continue

        if re.match(r"^\d+\.\s+", stripped):
            items = []
            while i < n and re.match(r"^\s*\d+\.\s+", lines[i]):
                raw_item = re.sub(r"^\s*\d+\.\s+", "", lines[i])
                i += 1
                subs = []
                while i < n and re.match(r"^\s{2,}[-*]\s+", lines[i]):
                    subs.append(inline_md(re.sub(r"^\s*[-*]\s+", "", lines[i]), is_epub))
                    i += 1
                sub_html = ("<ul>" + "".join(f"<li>{s}</li>" for s in subs) + "</ul>") if subs else ""
                items.append(f"<li>{inline_md(raw_item, is_epub)}{sub_html}</li>")
            out.append(f"<ol>{''.join(items)}</ol>")
            continue

        if re.fullmatch(r"`_{10,}`", stripped):
            cnt = 0
            while i < n and re.fullmatch(r"`_{10,}`", lines[i].strip()):
                cnt += 1
                i += 1
            out.append('<div class="writing-box">' + ('<p class="write-line">&#160;</p>' * cnt) + "</div>")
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
        out.append("<p>" + "<br />".join(inline_md(p, is_epub) for p in para) + "</p>")

    return "\n".join(out)


def clean_plain(text: str) -> str:
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    s = re.sub(r"`([^`]+)`", lambda m: "[____]" if "____" in m.group(1) else m.group(1), s)
    return s.strip()


def extract_course_parts(body_md: str, ch_id: str):
    """Split a chapter cleanly into Gate, Lesson, Script Workshop, and Video Exercise metadata."""
    gate_md = ""
    rest = body_md

    # Extract leading [!CAUTION] gate blockquote if present
    gate_match = re.match(r"^((?:>.*\n?)+)", rest.strip())
    if gate_match and "[!CAUTION]" in gate_match.group(1):
        gate_md = gate_match.group(1).strip()
        rest = rest.strip()[len(gate_md):].lstrip("\n -")

    # Split lesson vs Action Arena
    arena_split = re.split(r"(?=^#{2,3}\s+Action Arena)", rest, maxsplit=1, flags=re.MULTILINE)
    lesson_md = arena_split[0].strip()
    arena_md = arena_split[1].strip() if len(arena_split) > 1 else ""

    # Extract Demo Script
    demo_md = ""
    m_demo = re.search(r"###\s+Part B:[^\n]*\n(.*?)(?=\n###\s+|\n##\s+|\Z)", arena_md, re.S)
    if m_demo:
        demo_md = m_demo.group(1).strip()

    # Extract Fill-in-the-blanks Starter Template as clean plain text for the Script Editor
    starter_lines = []
    m_start = re.search(r"###\s+Part C:[^\n]*\n(.*?)(?=\n###\s+|\n##\s+|\Z)", arena_md, re.S)
    if m_start:
        for ln in m_start.group(1).splitlines():
            st = ln.strip()
            if not st:
                continue
            st = re.sub(r"^[>*\-]+\s*", "", st)
            starter_lines.append(clean_plain(st))
    elif ch_id == "chapter-0":
        starter_lines = [
            "Hi, mera naam [Apna Naam] hai aur main abhi [Role / Kaam] karta/karti hoon.",
            "Communication mein meri sabse badi challenge abhi ye hai: [Challenge].",
            "Speak Like a CEO ke 10 chapters complete karne ke baad main [Goal] banna chahta/chahti hoon."
        ]
    elif ch_id == "chapter-10":
        starter_lines = [
            "10 chapters pehle meri sabse badi communication problem thi: [Before].",
            "10 videos aur real-world practice ke baad sabse bada shift jo aaya: [After].",
            "Agle 30 days mein mera next CEO-level communication goal hai: [Next Goal]."
        ]

    # Extract Reflection Prompts
    reflections = []
    m_ref = re.search(r"###\s+Part A:[^\n]*\n(.*?)(?=\n###\s+|\n##\s+|\Z)", arena_md, re.S)
    if m_ref:
        for ln in m_ref.group(1).splitlines():
            rm = re.match(r"^\d+\.\s+(.*)$", ln.strip())
            if rm:
                reflections.append(clean_plain(rm.group(1)))

    # Extract Video Challenge task + YouTube title
    video_task = ""
    yt_title = f"SLAC - {ch_id.replace('-', ' ').title()}"
    m_task = re.search(r"\*\*Task:\*\*\s*(.+)", arena_md)
    if m_task:
        video_task = clean_plain(m_task.group(1))
    elif ch_id == "chapter-0":
        video_task = "60-second Baseline Video #0: Apna naam, current communication challenge, aur is course ke end tak ka goal bolo."
    elif ch_id == "chapter-10":
        video_task = "60-second Graduation Video #10: Video #0 vs Video #9 comparison ke baad apna real transformation share karo."

    m_yt = re.search(r"\*\*Title on YouTube:\*\*\s*`([^`]+)`", arena_md)
    if m_yt:
        yt_title = m_yt.group(1).strip()

    # Extract Objective 4-Point Video Scorecard rows
    scorecard = []
    m_sc = re.search(r"###\s+Objective 4-Point Video Scorecard.*?\n(.*?)(?=\n\*\s+\*\*1 cheez|\n###\s+|\Z)", arena_md, re.S)
    if m_sc:
        for ln in m_sc.group(1).splitlines():
            if ln.strip().startswith("|") and re.match(r"^\|\s*\d+\s*\|", ln.strip()):
                cols = [c.strip() for c in ln.strip().strip("|").split("|")]
                if len(cols) >= 2:
                    scorecard.append(clean_plain(cols[1]))
    if not scorecard:
        if ch_id == "chapter-0":
            scorecard = [
                "Maine Reader's Commitment accept kiya",
                "Maine 45-60 sec Baseline Video #0 record kiya (Max 3 takes)",
                "Maine video YouTube par upload kiya (Unlisted ya Public) aur link attach kiya",
            ]
        elif ch_id == "chapter-10":
            scorecard = [
                "Maine Video #0 aur Video #9 side-by-side compare kiya",
                "Maine Capstone Video #10 record aur upload kiya",
                "Maine agle 30 days ka weekly video habit lock kiya",
            ]

    # Extract 48-Hour Real-World Micro-Mission
    micro_mission = ""
    m_mm = re.search(r"###\s+48-Hour Real-World Micro-Mission\s*\n(.*?)(?=\n>|\n---|\Z)", arena_md, re.S)
    if m_mm:
        micro_mission = clean_plain(re.sub(r"^\*\s*\[\s*\]\s*", "", m_mm.group(1).strip()))

    return {
        "gateHtml": md_to_html(gate_md) if gate_md else "",
        "lessonHtml": md_to_html(lesson_md),
        "demoScriptHtml": md_to_html(demo_md) if demo_md else "",
        "starterTemplate": "\n\n".join(starter_lines),
        "reflections": reflections,
        "videoTask": video_task,
        "ytTitle": yt_title,
        "scorecard": scorecard,
        "microMission": micro_mission,
        "hasExercise": ch_id != "appendix",
    }


def parse_manuscript(raw_md: str):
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
            badge = f"Chapter {m.group(2)}"
            short_title = m.group(3).strip()
            ch_id = f"chapter-{m.group(2)}"
            ch_num = int(m.group(2))
        else:
            badge = "Cheat Sheet"
            short_title = first_line.replace("BONUS APPENDIX:", "").strip()
            ch_id = "appendix"
            ch_num = 11

        words = len(re.findall(r"\w+", body_md))
        read_min = max(2, round(words / 180))
        course_parts = extract_course_parts(body_md, ch_id)

        chapters.append(
            {
                "id": ch_id,
                "num": ch_num,
                "badge": badge,
                "title": short_title,
                "subtitle": subtitle,
                "words": words,
                "readMin": read_min,
                "fullBookHtml": md_to_html(body_md),
                "epubHtml": md_to_html(body_md, is_epub=True),
                **course_parts,
            }
        )
    return chapters


def build_epub(chapters, out_path: Path):
    book_uuid = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    css = """
body { font-family: Georgia, serif; line-height: 1.75; margin: 1.2em; color: #171717; }
h1 { font-size: 1.65em; line-height: 1.25; margin-bottom: 0.25em; }
h2 { font-size: 1.2em; margin-top: 1.5em; border-bottom: 1px solid #e5e5e5; padding-bottom: 0.25em; }
h3 { font-size: 1.05em; margin-top: 1.2em; }
p { margin: 0.7em 0; }
.badge { font-family: sans-serif; font-size: 0.75em; text-transform: uppercase; letter-spacing: 0.1em; color: #9a4408; font-weight: bold; }
.subtitle { font-style: italic; color: #525252; margin-top: 0; margin-bottom: 1.4em; }
.gate-box { border: 2px solid #b45309; background: #fffbeb; padding: 1em; border-radius: 8px; margin: 1.2em 0; }
blockquote { border-left: 3px solid #9a4408; background: #fafaf9; padding: 0.7em 1em; margin: 1em 0; }
table { width: 100%; border-collapse: collapse; margin: 1em 0; font-size: 0.9em; }
th, td { border: 1px solid #d4d4d4; padding: 0.55em; text-align: left; vertical-align: top; }
th { background: #f5f5f5; font-weight: bold; }
ul.checklist { list-style: none; padding-left: 0; }
.writing-box { border: 1px dashed #a3a3a3; padding: 0.5em 0.8em; margin: 0.8em 0; }
.write-line { border-bottom: 1px solid #d4d4d4; margin: 0.9em 0; }
.cover { text-align: center; padding-top: 24%; }
.cover h1 { font-size: 2.3em; }
.cover .tagline { font-style: italic; font-size: 1.15em; color: #9a4408; }
"""

    def xhtml(title: str, body: str) -> str:
        body = re.sub(r"<br\s*/?>", "<br />", body)
        body = re.sub(r"<hr([^>]*)/?>", lambda m: f"<hr{m.group(1).rstrip('/')} />", body)
        return (
            '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n'
            '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">\n'
            f'<head><meta charset="UTF-8" /><title>{html.escape(title)}</title>'
            '<link rel="stylesheet" type="text/css" href="styles.css" /></head>\n'
            f'<body>{body}</body>\n</html>'
        )

    cover_body = (
        '<div class="cover">'
        '<p class="badge">Action-First Leadership Playbook</p>'
        '<h1>SPEAK LIKE A CEO</h1>'
        '<p class="tagline">Padhne Wali Nahi, Bolne Wali Book</p>'
        '<p>No Gyaan. Only Action.<br />10 Chapters to Sound, Think, and Lead Like a CEO.</p>'
        '</div>'
    )

    nav_items = ['<li><a href="cover.xhtml">Cover</a></li>']
    manifest = [
        '<item id="css" href="styles.css" media-type="text/css"/>',
        '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
        '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>',
    ]
    spine = ['<itemref idref="cover"/>']
    files = []

    for i, ch in enumerate(chapters):
        fn = f"ch{i:02d}.xhtml"
        nav_items.append(f'<li><a href="{fn}">{html.escape(ch["badge"] + ": " + ch["title"])}</a></li>')
        manifest.append(f'<item id="ch{i:02d}" href="{fn}" media-type="application/xhtml+xml"/>')
        spine.append(f'<itemref idref="ch{i:02d}"/>')
        sub = f'<p class="subtitle">{html.escape(ch["subtitle"])}</p>' if ch["subtitle"] else ""
        body = f'<p class="badge">{html.escape(ch["badge"])}</p><h1>{html.escape(ch["title"])}</h1>{sub}{ch["epubHtml"]}'
        files.append((fn, xhtml(f'{ch["badge"]}: {ch["title"]}', body)))

    nav_xhtml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">\n'
        '<head><meta charset="UTF-8" /><title>Contents</title><link rel="stylesheet" type="text/css" href="styles.css" /></head>\n'
        f'<body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>{"".join(nav_items)}</ol></nav></body></html>'
    )
    opf = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">\n'
        '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n'
        f'    <dc:identifier id="pub-id">urn:uuid:{book_uuid}</dc:identifier>\n'
        '    <dc:title>Speak Like a CEO: Padhne Wali Nahi, Bolne Wali Book</dc:title>\n'
        '    <dc:language>en</dc:language>\n'
        '    <dc:creator>Speak Like a CEO</dc:creator>\n'
        f'    <meta property="dcterms:modified">{now_iso}</meta>\n'
        '  </metadata>\n'
        f'  <manifest>\n    {chr(10).join("    " + m for m in manifest)}\n  </manifest>\n'
        f'  <spine>\n    {chr(10).join("    " + s for s in spine)}\n  </spine>\n'
        '</package>'
    )
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n'
        '  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n'
        '</container>'
    )

    with zipfile.ZipFile(out_path, "w") as zf:
        zf.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        zf.writestr("META-INF/container.xml", container, compress_type=zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/styles.css", css, compress_type=zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/content.opf", opf, compress_type=zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/nav.xhtml", nav_xhtml, compress_type=zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/cover.xhtml", xhtml("Speak Like a CEO", cover_body), compress_type=zipfile.ZIP_DEFLATED)
        for fn, content in files:
            zf.writestr(f"OEBPS/{fn}", content, compress_type=zipfile.ZIP_DEFLATED)


def main():
    raw_md = SRC_MD.read_text(encoding="utf-8")
    chapters = parse_manuscript(raw_md)
    build_epub(chapters, OUT_EPUB)

    web_data = [{k: v for k, v in ch.items() if k != "epubHtml"} for ch in chapters]
    js_content = (
        "// Auto-generated from book/speak-like-a-ceo.md via scripts/build.py\n"
        f"window.SLAC_CHAPTERS = {json.dumps(web_data, ensure_ascii=False)};\n"
    )
    OUT_JS.write_text(js_content, encoding="utf-8")
    print(f"Built {len(chapters)} chapters -> {OUT_EPUB.name} ({OUT_EPUB.stat().st_size} B) & {OUT_JS.name} ({OUT_JS.stat().st_size} B)")


if __name__ == "__main__":
    main()
