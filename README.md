# Render Studio

Render Studio turns public data into posts and videos that check their own numbers. It is built by [Ateneo BUILD](https://www.ateneo.edu/) at Ateneo de Manila University, and it is the front end for the [Ateneo BUILD Database](https://jobenilagan.com/ph-data-commons), a query layer over public Philippine data. Internal names such as the `pdc` schema, `pdc-query` and `/api/pdc/*` keep the old prefix.

- **Data library.** Ask the Ateneo BUILD Database a question. You get the chart, the rows, the exact SQL and the original sources. The Ateneo BUILD Database is an Ateneo internal pilot for now, so its queries need a signed-in ateneo.edu account. Self-hosted copies can still make posts from data you paste or upload.
- **How to cite.** Every Ateneo BUILD Database answer, post and export carries a citation. Figures passed through unchanged cite the original publisher and its table, "accessed via Ateneo BUILD Database". Figures the Ateneo BUILD Database computed (corrected census tables, AI exposure rebuilds, merges) cite the Ateneo BUILD Database working paper (SSRN 7842400, posted as Ateneo BUILD Database) and the sources they were built from. Posts show the short form in the source line; SVG exports keep the full citation in `<desc>`; story carousels include HOW-TO-CITE.txt.
- **Corrections.** `/corrections` lists every fix or source restatement that changed an Ateneo BUILD Database figure (table `pdc.correction`), with the revision policy and an address to report errors. The "How to cite" and Accuracy panels show the corrections that touch a post's tables, and the Accuracy panel warns when one was logged after the post was made. Signed-out visitors see `pdc-corrections.json`, a copy of the log; refresh it when the log changes.
- **Posts.** One click turns an answer into a social card (square, portrait, landscape or video size).
- **Accuracy checks.** Every post reads its drawn chart back and compares it with the data. It also checks the numbers in the text and can re-run the saved query.
- **Stories.** Posts become scenes in a video. Scenes are timed from the narration, a claim ledger checks that every number said aloud is on screen, and a version log records each change. MP4 export checks every frame before saving.
- **Video boards.** A `.vidboard` file holds a shot list for AI video. Plan shots from a brief, make a keyframe per shot with Gemini image models (Nano Banana), animate each keyframe with Gemini Omni Flash through the Gemini API (or Veo, Kling and Wan on Replicate), approve the takes you like, and stitch them into one MP4. Every keyframe, clip and cut is saved into the project. Needs `GEMINI_API_KEY`; `REPLICATE_API_TOKEN` is optional.
- **Other editors.** Charts, maps (world and PSGC Philippine boundaries), bar races, mind maps, slides, diagrams and Manim animations.

## Run it

Requirements: Node.js 20+, Python 3.10+ with Manim for animation export, and ffmpeg for video export.

```sh
npm ci
cp .env.example .env    # fill in what you need
npm run dev:api         # API on :8540
npm run dev             # web app on :5173
```

Production build: `npm run build && node server.js`, or use the Dockerfile, which installs Manim, LaTeX, ffmpeg and fonts.

### Settings

All settings are environment variables. `.env.example` lists them. The app runs without any AI keys. Gemini and Anthropic keys only turn on the optional AI helpers.

There are two modes.

- **Self-host mode** (`RS_MODE=local`). No Google account needed. People sign in with a name, plus a shared server password if you set `RS_LOCAL_PASSWORD`. Projects are plain folders under `RS_DATA_DIR` (default `./data/projects`). Over plain http, also set `RS_COOKIE_SECURE=false`.
- **Google mode** (default). Sign-in with Google, projects in each user's own Google Drive. `GOOGLE_ALLOWED_DOMAIN` limits sign-in to one Workspace domain (the hosted copy uses `ateneo.edu`; `*` allows any account).

Quick self-host with Docker:

```sh
docker build -t render-studio .
docker run -p 8080:8080 -e PORT=8080 -e RS_MODE=local -e RS_LOCAL_PASSWORD=choose-one \
  -e SESSION_SECRET=$(openssl rand -hex 32) -e RS_COOKIE_SECURE=false \
  -v $PWD/data:/app/data render-studio
```

## Your data

- In Google mode, projects are stored in the signed-in user's own Google Drive folder named "Render Studio". In self-host mode they are folders on the server's disk.
- Any project can be downloaded as a .zip from the project menu (right-click a project).
- The server keeps a session cookie and nothing else about you. It does not run analytics or tracking.
- Share links copy the shared file to the server's share table until you delete the link.
- Questions sent to "Ask" go to the configured AI provider (Gemini by default) to draft SQL. Do not type personal data into them.
- Each server shows these terms at `/privacy`. Set `PRIVACY_CONTACT` to name who runs it.

## Licence

Copyright (C) 2026 Ateneo BUILD, Ateneo de Manila University.

Render Studio is free software under the GNU Affero General Public License v3.0 only ([LICENSE](LICENSE)). If you run a modified copy as a service, you must offer its source to your users. Ateneo BUILD also runs a hosted service.

Bundled third-party material is listed in [NOTICE.md](NOTICE.md).

## Contributing

Contributors follow the [Code of Conduct](CODE_OF_CONDUCT.md). The hosted service follows the [Content policy](CONTENT_POLICY.md).


Issues and pull requests are welcome. Please keep the accuracy checks passing. Charts carry `data-bar`, `data-vlabel` and `data-pt` attributes that the checks read back, so keep them when you change a chart.
