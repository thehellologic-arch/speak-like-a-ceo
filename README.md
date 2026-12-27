# Speak Like a CEO

### *Padhne Wali Nahi, Bolne Wali Book*

> **No Gyaan. Only Action.**
> Minimal Interactive Course + Paper-Feel eBook + Community Practice Hub — built in Hinglish for aspiring leaders, managers, and founders.

---

## Live Links

- **Open Website (Course + Book + Community):** [https://thehellologic-arch.github.io/speak-like-a-ceo/](https://thehellologic-arch.github.io/speak-like-a-ceo/)
- **Download EPUB3 eBook:** [`book/Speak-Like-a-CEO.epub`](book/Speak-Like-a-CEO.epub)
- **Read Full Markdown Manuscript:** [`book/speak-like-a-ceo.md`](book/speak-like-a-ceo.md)

---

## What's Inside (V1 — Zero-Friction GitHub Pages MVP)

1. **Interactive Course (`Course` tab):**
   - **Step 1 — Read:** Focused lesson + blunt Accountability Gate + *Mat Bolo vs. Aise Bolo* dialogues.
   - **Step 2 — Script Editor:** Built-in auto-saving editor with collapsible Worked Demo Script and 1-click Fill-in-the-Blanks Starter Template.
   - **Step 3 — Camera Studio & YouTube Short Embed:** Built-in WebRTC camera recorder (60s timer, Max-3-Takes rule, floating Script Cue Card, 1-click download) + paste any Unlisted/Public YouTube Short link to embed it natively inside the lesson.
   - **Accountability Lock:** Next chapter unlocks after completing your script + video + 4-point scorecard (with an honest *Emergency Skip* option).
2. **Paper-Feel eBook (`Book` tab):**
   - Clean Light / Paper (Sepia) / Dark reading modes, adjustable serif typography, and 1-click EPUB3 download.
3. **Practice Community (`Community` tab):**
   - View attached chapter videos with embedded YouTube players and give structured 3-point feedback (**Clarity / Confidence / Hook**).
   - Built on a clean `js/storage.js` adapter (`localStorage` in V1) so upgrading to **Firebase Auth + Firestore** in V2 requires zero UI rewrite.

---

## Project Structure

```text
speak-like-a-ceo/
├── index.html                  # Semantic HTML shell
├── styles.css                  # Minimal editorial Vanilla CSS design system
├── js/
│   ├── storage.js              # Data adapter (localStorage now -> Firestore in V2)
│   ├── chapters-data.js        # Auto-generated from book/speak-like-a-ceo.md
│   ├── recorder.js             # In-browser WebRTC camera studio
│   └── app.js                  # Course, Book & Community UI logic
├── book/
│   ├── speak-like-a-ceo.md     # Complete Hinglish manuscript
│   └── Speak-Like-a-CEO.epub   # Validated EPUB3 eBook
└── scripts/
    └── build.py                # Rebuilds EPUB3 + js/chapters-data.js from manuscript
```

### Rebuilding After Editing the Book
```bash
python3 scripts/build.py
```
