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
