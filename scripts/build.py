#!/usr/bin/env python3
"""
Builds js/chapters-data.js (structured Course + Book data for the web app)
from book/speak-like-a-ceo.md.
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_MD = ROOT / "book" / "speak-like-a-ceo.md"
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

    # Split out the Normal-vs-Pro Practice Arena (own interactive step on the website)
    scenarios = []
    practice_split = re.split(r"(?=^##\s+\d+\.\s+Practice Arena)", lesson_md, maxsplit=1, flags=re.MULTILINE)
    if len(practice_split) > 1:
        lesson_md = practice_split[0].strip()
        practice_md = practice_split[1]
        for blk in re.split(r"(?=^###\s+Scenario\s+\d+)", practice_md, flags=re.MULTILINE)[1:]:
            title_m = re.match(r"###\s+Scenario\s+\d+:\s*(.+)", blk)

            def field(pattern):
                m = re.search(pattern + r"\s*(.+)", blk)
                return clean_plain(m.group(1)) if m else ""

            scenarios.append({
                "title": clean_plain(title_m.group(1)) if title_m else "",
                "situation": field(r"\*\*Situation:\*\*"),
                "normal": field(r"\*\*❌ Normal banda[^*]*:\*\*"),
                "pro": field(r"\*\*✅ Pro aise bolta hai[^*]*:\*\*"),
                "proLabel": (re.search(r"\*\*✅ (Pro aise bolta hai[^*]*):\*\*", blk) or [None, "Pro aise bolta hai"])[1],
                "why": field(r"\*\*Kyun kaam karta hai:\*\*"),
            })
        lesson_md = re.sub(r"(?:\n\s*---\s*)+$", "", lesson_md)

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
            "Speak Like a CEO ke 14 chapters aur daily drills complete karne ke baad main [Goal] banna chahta/chahti hoon."
        ]
    elif ch_id == "chapter-14":
        starter_lines = [
            "H.M.P. Hook (30s): [Surprising stat / question] — Aaj 3 points: [Map] — End tak aapko [Promise].",
            "Walkthrough + S.C.R.L. Story (3 min): Business Why -> 3-box Flow -> 1 real customer/team story -> Trade-offs.",
            "S.C.Q.A. Recommendation + D.O.D.R. Close (90s): Recommendation + Clear Ask + Owners & Deadlines.",
            "Live Q&A Prep: 3 tough questions buddy se (Known / Pushback / Honest 'I don't know + time')."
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
    elif ch_id == "chapter-14":
        video_task = "CEO Simulation Capstone: 5-min presentation (H.M.P. + B.F.T.W. + S.C.R.L. + S.C.Q.A.) + 3 live questions (P.V.A.C.)."

    m_yt = re.search(r"\*\*Title on YouTube:\*\*\s*`([^`]+)`", arena_md)
    if m_yt:
        yt_title = m_yt.group(1).strip()

    # Extract Objective 4/5-Point Video Scorecard rows
    scorecard = []
    m_sc = re.search(r"###\s+Objective \d+-Point Video Scorecard.*?\n(.*?)(?=\n\*\s+\*\*1 cheez|\n###\s+|\Z)", arena_md, re.S)
    if m_sc:
        for ln in m_sc.group(1).splitlines():
            if ln.strip().startswith("|") and re.match(r"^\|\s*\d+\s*\|", ln.strip()):
                cols = [c.strip() for c in ln.strip().strip("|").split("|")]
                if len(cols) >= 2:
                    scorecard.append(clean_plain(cols[1]))
    if not scorecard:
        if ch_id == "chapter-0":
            scorecard = [
                "Maine Reader's Commitment accept kiya aur ek Feedback Buddy chuna",
                "Maine 45-60 sec Baseline Video #0 record kiya (Max 3 takes)",
                "Maine video ke 4 baseline metrics (fillers, WPM, seconds-to-point, pauses) note kiye",
                "Maine video YouTube par upload kiya (Unlisted ya Public) aur link attach kiya",
            ]
        elif ch_id == "chapter-14":
            scorecard = [
                "Maine CEO Simulation Capstone (talk + 3 live questions) record aur upload kiya",
                "Maine Video #0 aur Capstone metrics side-by-side compare kiye",
                "Maine Feedback Buddy se rubric score aur feedback liya",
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
        "scenarios": scenarios,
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
            ch_num = 15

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
                **course_parts,
            }
        )
    return chapters


def main():
    raw_md = SRC_MD.read_text(encoding="utf-8")
    chapters = parse_manuscript(raw_md)

    js_content = (
        "// Auto-generated from book/speak-like-a-ceo.md via scripts/build.py\n"
        f"window.SLAC_CHAPTERS = {json.dumps(chapters, ensure_ascii=False)};\n"
    )
    OUT_JS.write_text(js_content, encoding="utf-8")
    print(f"Built {len(chapters)} chapters -> {OUT_JS.name} ({OUT_JS.stat().st_size} B)")


if __name__ == "__main__":
    main()
