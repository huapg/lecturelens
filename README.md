# LectureLens

**Your blackboard photos, finally useful.**

You photograph the blackboard in every lecture — then never look at those photos again. LectureLens imports the whole pile, tags it by date, subject and topic, turns it into clean searchable notes, and builds flashcards from it.

Free. Open source (MIT). No account, no install, nothing leaves your browser.

## The problem

Students photograph the blackboard in every lecture. Those photos pile up in the camera roll: unorganized, unsearchable, never reviewed. The knowledge is trapped in images. When exam season comes, nobody can find "that formula from Tuesday's lecture."

Galleries index photos by date, location and face — none of which map to the content on a board. Two hundred near-identical white rectangles as thumbnails, and manual retrieval collapses.

Meanwhile the popular AI note tools (TurboLearn, Otter, Notion AI) are all **audio-first** and **paid** — around $30/month. Nobody built the photo-first tool, and nobody built it free.

## What LectureLens does

1. **Import** — select a batch of blackboard photos from your phone or computer, as you already take them in every lecture.
2. **Tag** — each photo gets a timestamp (auto from file date), a subject tag and knowledge tags. Tag the whole batch at once, or let the AI suggest tags.
3. **Read** — a vision model reads the handwriting and takes notes the way a top student would: it distils only the core ideas in its own words, explains *why* things work, and skips routine details. It also extracts the knowledge structure (a concept map) and the procedure (a step-by-step flowchart), rendered as diagrams. Handwriting is also OCR'd locally in the browser (Tesseract.js) so the raw text is searchable too.
4. **Study** — search anything (notes, tags, formulas, OCR text, concepts), review flashcards, export to Markdown. Or open the handwritten-notes view: the same note rewritten like a real notebook page, in a handwriting font on lined paper, exportable as a PNG to save or share. Exam season stops being a scroll through 400 camera-roll photos.

## Features

- 📷 Batch photo import (multi-select from album or folder)
- 🏷️ Tagging: timestamp, subject, knowledge tags — batch-apply in one click
- 📅 Timeline: Today / This week / Earlier
- 🔍 Full-text search across notes, tags, formulas and OCR text
- 📝 Structured notes: key points, KaTeX-rendered formulas, summary, common mistakes, exam focus
- 🧠 Knowledge diagrams: concept map and step-by-step flowchart, rendered from the AI's structured output (Mermaid.js)
- ✍️ Handwritten notes: the same note rewritten like a real notebook page — handwriting font on lined paper, exportable as PNG
- 🎨 My note style (v5): upload 3–5 of your old handwritten notes and let the AI learn your style — density, neatness, ink, paper, bullet style — or tune it by hand with sliders. The style profile is stored only in your browser and drives both the handwritten rendering and how many points the AI writes.
- 🔍 OCR: handwriting recognised locally in your browser, searchable
- 🃏 Flashcards with a review queue ("Got it" / "Again")
- ⬇️ Export: single note or all notes as Markdown
- 📱 Works on any phone or computer — no install, no account

## Try it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Click a sample blackboard photo — it works instantly with pre-computed results, no setup needed.

## Use your own AI key (optional)

Sample photos work with no setup. To read your own uploads with real AI, connect an OpenAI-compatible vision endpoint in the "AI settings" section on the page (for example Alibaba Bailian Qwen-VL, or any OpenAI-compatible vision model). Your key is stored only in your browser (localStorage) and sent only to the endpoint you enter.

## How it works

A static single-page web app: plain HTML + CSS + JavaScript, no build step, no backend.

- **Vision**: OpenAI-compatible vision API (user-supplied key) reads the photo and returns structured JSON.
- **OCR**: [Tesseract.js](https://github.com/naptha/tesseract.js) runs locally in the browser — the raw handwriting text is searchable even before the AI writes the note.
- **Formulas**: [KaTeX](https://katex.org/) renders maths beautifully.
- **Storage**: localStorage only. No accounts, no database, no server of ours.

## Project structure

```
app/
├── index.html        # the app
├── styles.css        # premium navy + amber design
├── app.js            # all logic (import, tags, search, flashcards, export)
└── samples/          # 3 sample blackboard photos
    ├── board1.jpg    # calculus — derivatives
    ├── board2.jpg    # physics — Newton's laws
    └── board3.jpg    # english — essay structure
```

## Limitations, honestly

- Handwriting recognition depends on photo quality. Blurry, dark, or crowded boards will be misread — check the note against the photo before trusting it.
- The AI transcribes what is visible. It does not invent missing steps.
- Photos are stored in the browser's local storage (~5 MB limit). Import in batches and export regularly if you capture a lot.
- Sample photos use pre-computed results; your own uploads need an AI key.

## Contributing

Pull requests welcome. This project exists to make things convenient for students — if it helps you, it has done its job.

## License

MIT. See [LICENSE](LICENSE).
