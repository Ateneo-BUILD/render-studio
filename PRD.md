# Render Studio — Product Requirements Document

**Last updated:** 2026-03-15
**Status:** Active development
**Access:** http://localhost:8541 · https://render-studio-new.ngrok.app

---

## 1. Overview

Render Studio is a local-first, multi-format creative studio for developers and technical writers. It provides a file-tree–based project manager with purpose-built editors for every major technical document type, live preview, AI-assisted generation via Ollama, and one-click export.

The app runs fully offline (except AI, which requires a local Ollama instance) and is served as a self-hosted Node.js + React SPA.

---

## 2. Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Zustand, Vite |
| Backend / API | Node.js + Express (`server.js`, port 8541 prod / 8540 dev API) |
| Render engines | Micro-servers proxied at `/apps/*` (see §6) |
| AI | Ollama local LLM (streaming chat via `/ollama` proxy) |
| Native image generation | Google Gemini image generation via server-side API key |
| Storage | Filesystem under `~/.render-studio/projects/` |
| Deploy | launchd (`com.jobenilagan.render-studio-prod`), ngrok tunnel |

### Frontend layout

```
src/
  App.jsx                  # Root layout: Sidebar | EditorArea | PreviewPanel
  store/index.js           # Zustand store — projects, files, open tabs, theme
  api.js                   # REST client for /api/* endpoints
  components/
    Sidebar/
      ProjectList.jsx      # Project CRUD list
      FileTree.jsx         # File tree with type icons + new-file dialog
      Sidebar.jsx          # Sidebar chrome
    Editor/
      EditorArea.jsx       # Tab bar + editor routing by file extension
      AIGeneratePanel.jsx  # Multi-turn Ollama chat panel (all editor types)
      NotebookEditor.jsx   # Multi-cell notebook editor
      ChartEditor.jsx      # JSON chart spec editor
      MarkdownEditor.jsx   # CodeMirror markdown editor
      MermaidEditor.jsx    # CodeMirror mermaid editor
      RevealEditor.jsx     # Reveal.js slide editor
      TimelineEditor.jsx   # JSON timeline editor
      QrEditor.jsx         # QR text/URL editor
      ManimEditor.jsx      # Python/Manim scene editor
      DrawioEditor.jsx     # Embedded diagrams.net
      ExcalidrawEditor.jsx # Embedded Excalidraw
    Preview/
      PreviewPanel.jsx     # Right-hand live preview panel
      ExportMenu.jsx       # Export dropdown (PDF / PNG / SVG / HTML / source)
      ChartPreview.jsx     # D3 bar / racing bar / voronoi charts
      MermaidPreview.jsx   # Mermaid diagram preview
      TimelinePreview.jsx  # D3 timeline
      QrPreview.jsx        # QR canvas preview
      RevealPreview.jsx    # Reveal.js iframe
      ManimPreview.jsx     # Manim animation iframe
  utils/
    ollama.js              # checkOllama, listModels, chatStream
    export.js              # downloadBlob/Text, domToPngBlob, printHtml, …
    revealHtml.js          # Reveal.js standalone HTML builder
```

---

## 3. File Types & Editors

| Extension | Editor | Preview | AI hints |
|-----------|--------|---------|----------|
| `.md` | CodeMirror (markdown) | Rendered HTML | Markdown-only output |
| `.mermaid` | CodeMirror | Mermaid diagram | Mermaid syntax only |
| `.mindmap` | CodeMirror | Mindmap via mindmap-render engine | Markdown mindmap syntax |
| `.reveal` | CodeMirror | Reveal.js iframe | Slide markdown |
| `.timeline` | CodeMirror (JSON) | D3 timeline | JSON array of events |
| `.chart` | CodeMirror (JSON) | D3 bar / racingbar / voronoi | JSON chart spec |
| `.qr` | Plain textarea | QR code canvas | URL / text only |
| `.excalidraw` | Embedded Excalidraw app | — | — |
| `.drawio` | Embedded diagrams.net | — | — |
| `.maxgraph` | maxGraph editor | — | — |
| `.manim` | CodeMirror (Python) | Manim animation iframe | Python/Manim scene |
| `.tex` | CodeMirror (LaTeX) | — | — |
| `.notebook` | Multi-cell notebook | Per-cell rendered output | Per cell type (see §5) |
| `.image` | Native image asset editor | Latest generated image preview | Prompt + generation metadata |

New files get a default template pre-filled per extension. All editors support **⌘S / Ctrl+S** to save and show a dirty-state indicator in the tab bar.

---

## 4. AI Generation (AIGeneratePanel)

### Availability
Every editor has a **✦ AI** button in its toolbar that opens an inline AI panel. Requires a running Ollama instance (`ollama serve`).

### Features
- **Multi-turn chat** — full conversation history preserved per session; each message shows a user/assistant bubble
- **Streaming responses** — output streams token-by-token with a live cursor (`▌`)
- **Thinking mode** — toggle 🧠 / ⚡ to enable extended reasoning (for models that support `/think`)
- **Thinking block** — collapsible `▸ Thinking` section shows chain-of-thought content with character count
- **Re-apply** — every assistant message has a `↺ Re-apply` button to re-insert that response into the editor
- **Prompt history** — last 20 prompts persisted to `localStorage`; accessible via `↻` dropdown
- **Elapsed timer** — shows seconds / minutes while generating
- **Stop** — abort button cancels the in-flight request
- **Auto-apply** — completed responses are automatically applied to the file content
- **Model picker** — dropdown populated from Ollama's model list
- **Context injection** — current file content (up to 6000 chars) sent as system context
- **Project context injection** — standalone documents can include sibling project files as additional AI reference context; notebook cells can include sibling cells

### System hints per type

Each file type injects a system prompt that constrains the model's output format (e.g. "Output ONLY valid Mermaid syntax — no fences").

---

## 5. Notebook Editor (`.notebook`)

### File format
```json
{
  "version": 1,
  "cells": [
    { "id": "abc123", "type": "md", "source": "# Title\n\nContent" },
    { "id": "def456", "type": "mermaid", "source": "graph LR\n  A --> B" }
  ]
}
```

### Cell types

| Type | Badge colour | Source | Rendered output |
|------|-------------|--------|----------------|
| `md` | Green | Markdown text | `marked` + `DOMPurify` HTML |
| `mermaid` | Blue | Mermaid syntax | Mermaid SVG |
| `chart` | Amber | JSON chart spec | D3 via `ChartPreview` |
| `timeline` | Purple | JSON event array | D3 via `TimelinePreview` |
| `qr` | Pink | URL / text | `qrcode` canvas |
| `image` | Teal | Prompt text in source mode; generated image filename in cached output | Gemini-generated project image rendered inline |
| `code` | Indigo | Any code | Preformatted `<pre>` |

### Cell interactions
- **▶ Run** — switches cell from source textarea to rendered output
- **Image-cell Run** — for `image` cells, treats the source text as a prompt, generates an image through Gemini, saves the output file into the project, and renders that image inline
- **✏ Edit** — switches back to source textarea
- **Type selector** — dropdown to change cell type (clears output)
- **↑ / ↓** — reorder cells
- **✕** — delete cell
- **✦ AI** — opens inline `AIGeneratePanel` with cell-type–specific system hint; auto-applies response and switches to output view
- **+ [type]** buttons at the bottom add new cells of any type

### Persistence
Auto-saves with 1.5 s debounce after any edit. ⌘S / Ctrl+S triggers immediate save. Dirty state shown in toolbar (`● unsaved` / `✓ saved`).

### Image cell behavior
- `image` notebook cells are prompt-driven by default: type a prompt in source mode, then click **Run**
- Running an `image` cell calls the notebook image-generation API and saves the generated file into the current project
- The cell's `output` field stores the generated project image filename so output mode and notebook PDF export can render the actual generated image
- Output mode can also resolve existing project image files, direct URLs, Markdown image syntax, and `.image` assets to their latest generated output

### Notebook AI backlog
- **Per-cell context toggle** — allow each cell to opt in/out of being sent as reference context to other cells' AI generations
- **Smarter context selection** — support limiting AI context to nearby cells, same-type cells, or a manually chosen subset for better relevance and token efficiency
- **Context preview UI** — show which sibling cells are being attached to the current AI request before generation starts

---

## 6. Export

### Supported formats per type

| Type | PDF | PNG | SVG | HTML | Source |
|------|-----|-----|-----|------|--------|
| `.md` | ✓ | ✓ | — | ✓ | ✓ |
| `.mermaid` | ✓ | ✓ | ✓ | — | ✓ |
| `.chart` | ✓ | ✓ | ✓ | — | ✓ |
| `.timeline` | ✓ | ✓ | — | — | ✓ |
| `.qr` | — | ✓ | ✓ | — | ✓ |
| `.reveal` | ✓ | — | — | ✓ | ✓ |
| `.notebook` | ✓ | — | — | — | ✓ |
| `.excalidraw` | — | — | — | — | ✓ (editor has own UI) |
| `.drawio` | — | — | — | — | ✓ (editor has own UI) |

### Notebook PDF export
Renders all cells to a print-ready HTML document and opens the browser's print-to-PDF dialog. Rendering per cell type:
- `md` — HTML via `marked` + `DOMPurify` (uses cached output when available)
- `mermaid` — always re-rendered fresh with Mermaid library at `theme: 'default'` (light); cached dark-theme SVGs are intentionally ignored for PDF
- `chart` — inline SVG horizontal bar chart generated from the JSON spec; no canvas/D3 dependency
- `timeline` — styled date/event table
- `qr` — inline SVG QR code via `qrcode` library with URL caption below
- `image` — inline `<img>` using the generated project image file (or a resolved `.image` asset output)
- `code` — formatted `<pre>` code block

---

## 7. Render Engine Micro-services

Proxied at `/apps/:engine/*` by `server.js`.

| Key | Port | Engine |
|-----|------|--------|
| `mermaid` | 8513 | Mermaid Renderer |
| `markdown` | 8521 | Markdown Renderer |
| `qr` | 8523 | QR Generator |
| `excalidraw` | 8524 | Excalidraw |
| `mindmap` | 8525 | Mindmap Renderer |
| `timeline` | 8526 | Timeline Builder |
| `math` | 8527 | Math Lab |
| `reveal` | 8528 | Reveal Builder |
| `impress` | 8529 | Impress Builder |
| `drawio` | 8530 | diagrams.net Builder |
| `maxgraph` | 8531 | maxGraph Builder |

---

## 8. Infrastructure

| Service | launchd label | Port |
|---------|--------------|------|
| Render Studio (prod) | `com.jobenilagan.render-studio-prod` | 8541 |
| Render Studio (dev API) | `com.jobenilagan.render-studio-api` | 8540 |
| Render Hub (legacy) | `com.jobenilagan.render-hub` | 8522 |
| ngrok → Render Studio | `com.jobenilagan.ngrok-render-studio` | → render-studio-new.ngrok.app |
| ngrok → Render Hub | `com.jobenilagan.ngrok-render-hub` | → render-hub.ngrok.app |

Build: `npm run build` → `dist/`. The prod launchd service serves `dist/` statically; no restart needed after a build since Express reads from disk on each request. Restart with `launchctl kickstart -k gui/$(id -u)/com.jobenilagan.render-studio-prod`.

### Native image tooling
- Render Studio supports a first-class `.image` asset type for prompt-driven image generation
- The server uses `GEMINI_API_KEY` and calls Google's image generation API with a configurable model (`GEMINI_IMAGE_MODEL`, default `gemini-3-pro-image-preview`)
- Generated outputs are saved into the current project as normal image files (`.png`, `.jpg`, `.webp`, or `.gif`) and can be opened in the preview panel
- The topbar **Images** button now reports whether native image generation is configured and explains the `.image` workflow
- Notebook `image` cells use the same Gemini backend and save generated files directly into the current project
- The prod launchd service now starts via `scripts/start-render-studio.sh`, which reads `GEMINI_API_KEY` from macOS Keychain service `com.jobenilagan.render-studio.gemini-api-key` (account `render-studio-prod`) before launching `server.js`

---

## 9. Changelog

### 2026-03-15
- **Gemini 3 Pro default**: switched native image generation from `gemini-2.5-flash-image` to `gemini-3-pro-image-preview` in the server default and `.image` asset defaults
- **Notebook image generation**: `image` notebook cells now treat source text as a generation prompt on **Run**, call the notebook image-generation API, save the generated file into the project, and render it inline in output mode
- **Notebook image resolution**: output mode and notebook PDF export can resolve existing project image files, direct URLs, Markdown image syntax, and `.image` assets to their latest generated output
- **Prod service secret handling**: moved `GEMINI_API_KEY` out of the LaunchAgent plist and into a Keychain-backed startup wrapper script (`scripts/start-render-studio.sh`)
- **Prod service recovery**: fixed a `server.js` syntax error in the notebook image-cell route and restarted `com.jobenilagan.render-studio-prod` so the new API endpoints are active behind ngrok

### 2026-03-14
- **Native image assets**: added a first-class `.image` editor with prompt, negative prompt, style hint, aspect ratio, in-editor preview, regenerate/open-output actions, and saved generation history
- **Gemini image backend**: added `/api/imagegen/status`, `/api/projects/:id/image-assets/generate`, and raw project file serving for generated image previews; outputs are saved directly into the active project and registered in `project.json`
- **Image preview support**: preview panel now renders `.image` assets and generated image files (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`)
- **Notebook PDF — mermaid light theme**: `notebookToPrintHtml` now always re-renders mermaid cells fresh with `theme: 'default'`; cached dark-theme SVGs (`fill:#1f2020` backgrounds, `fill:#ccc` text) were invisible on white PDF pages
- **Notebook PDF — chart SVG**: chart cells now render an inline SVG horizontal bar chart instead of a raw JSON code block; color palette matches D3 Tableau10; title and value labels included
- **Notebook PDF — QR SVG**: QR cells now render a proper inline SVG QR code (via `qrcode` library) with the encoded URL as a caption, instead of showing only the plain text URL
- **Chart preview scroll fix**: removed `height: 100%` and `overflow: auto` from `.chart-preview-wrap`; content now grows naturally and is scrolled by the parent `.preview-body` (`overflow-y: auto`); previously the fixed-height inner container trapped overflow without a usable scrollbar
- **Editor scroll fix**: added `.md-codemirror > div { height: 100%; }` to close a broken CSS height chain; `@uiw/react-codemirror` inserts a wrapper `<div>` with no height, causing `cm-editor`'s `height: 100%` to resolve to `auto`, making content overflow the `overflow: hidden` container without any scrollbar; fix applies to all CodeMirror-based editors (chart, mermaid, markdown, timeline, etc.)

### 2026-03-13
- **Notebook file type** (`.notebook`): multi-cell editor with `md`, `mermaid`, `chart`, `timeline`, `qr`, `code` cell types; per-cell AI generation; auto-save; ▶ Run / ✏ Edit toggle
- **Notebook PDF export**: print-ready HTML with Mermaid CDN rendering, timeline table, syntax-highlighted code blocks
- **Multi-turn AI chat**: `AIGeneratePanel` rewritten with full conversation history, streaming, thinking mode, thinking-block collapsible, re-apply per message, prompt history
- **AI panel scroll fix**: bounded panel height with scrollable thread interior (`.chat-thread { flex: 1; min-height: 0; overflow-y: auto }`)
- **Notebook layout fix**: `notebook-editor-wrap` changed from `height: 100%` to `flex: 1; min-height: 0` to match other editor wrap patterns
- **Notebook inline AI fix**: `.notebook-cell .ai-panel` override — auto height, `chat-thread` capped at `max-height: 160px` so prompt textarea is always visible
- **Notebook output caching**: cell `output` (HTML/SVG string) and `executionCount` persisted in `.notebook` JSON; cells with a prior run load directly in output mode; source edits clear the stale cache
- **Notebook PDF uses cached outputs**: `notebookToPrintHtml` now inlines cached HTML/SVG per cell — no CDN needed for pre-rendered mermaid, Mermaid CDN only injected when uncached cells exist; cell header shows `[N]` execution badge
- **Notebook execution gutter**: Jupyter-style `In [N]:` / `[ ]` / `[*]` gutter on left of every cell; `[*]` blinks blue while cell is running; AI-apply triggers a full run so AI-generated cells also get cached output and a count
