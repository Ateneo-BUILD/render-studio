# Render Studio

## Production URL
https://render-studio-production.up.railway.app/

## Deploy Workflow
- Railway auto-deploys on `git push` to `main`
- Deploy takes ~2 minutes to go live
- **Always verify changes on the production URL above, NOT the local dev server**

## Key Architecture
- React + Vite frontend, Express + Manim backend
- Railway hosting (backend + frontend served together)
- `.mapvideo` JSON spec → compiled to Manim Python → rendered as GIF/MP4

## PPTX Extractor (`pptx_extractor.py`)

### python-pptx 1.0.x breaking changes
- **`RGBColor` is a tuple** — no `.red/.green/.blue` attrs. Use `str(rgb)` which gives `'RRGGBB'` (no `#`), or unpack as `r, g, b = rgb`. Fix: `f'#{str(rgb).lower()}'`.
- **`CT_SolidColorFillProperties` removed** from `pptx.dml.color`. If imported, throws `ImportError` which gets silently caught, making all fill colors return `None`. Replaced with `MSO_FILL.BACKGROUND` guard.
- **`fill.type == MSO_FILL.BACKGROUND` (5)** means shape inherits slide background — `fore_color` raises on this type, don't call it.

### Google Slides PPTX export quirks
- Footer shapes often have `top > slide_height` (placed off-canvas). Skip with `if shape.top >= slide_h_emu: continue`.
- Nearly all shapes use `anchor='ctr'` (vertical text centering) and `fill.type=BACKGROUND` (transparent, inherits slide bg).
- Slide bg color is on `slide.background.fill` — same `get_fill_color` path as shapes.

### Fabric.js Textbox positioning — DO NOT estimate font metrics in Python
- **Shrink-to-fit and vertical centering happen in SlideCanvas.jsx**, not in Python. The extractor passes `_shapeHeight`, `_shapeTop`, `_anchor` as data on each Textbox. After `loadFromJSON`, SlideCanvas iterates Textboxes and calls `obj.calcTextHeight()` (real browser font metrics) to shrink `fontSize` until the text fits, then centers for `anchor='ctr'`.
- **DO NOT add Python-side char-width heuristics** — these overfit to one font/presentation and cannot generalize. Fabric.js `calcTextHeight()` uses actual loaded fonts and is always correct.
- **DO NOT use `clipPath` on Textbox** — Fabric.js v6 `absolutePositioned` clipPath does not reliably clip Textbox overflow.
- **Insets**: read `lIns`/`tIns` from `<a:bodyPr>`. Defaults (ECMA-376): `lIns=91440`, `rIns=91440`, `tIns=45720`, `bIns=45720` EMU. Applied in Python to `left`/`width`/`top`.
- **Font size formula**: `font_px = round(font_size_emu * sy)` where `sy = target_h / slide_h_emu`. Correct for 1920×1080 canvas (192 DPI equivalent).

## Maps
- SVG map files live in `/maps/*.svg`
- Each `<path>` must have `id="XX"` (ISO 3166-1 alpha-2 country code)
- A transparent `<rect>` is injected as `submobjects[0]` for bounding-box scaling
- Source: Natural Earth 1:10m Admin 0 Countries (https://naturalearthdata.com)
- Regenerate with mapshaper:
  mapshaper ne_10m_admin_0_countries.shp \
    -each 'if (ISO_A2=="-99" && ADM0_A3=="KOS") ISO_A2="XK"' \
    -filter 'ISO_A2 != "-99"' \
    -simplify 70% keep-shapes \
    -o format=svg id-field=ISO_A2 width=W height=H output.svg
