# Render Studio

Render Studio turns public data into posts and videos that check their own numbers. It is built by [Ateneo BUILD](https://www.ateneo.edu/) at Ateneo de Manila University, and it is the front end for [PH Data Commons](https://jobenilagan.com/ph-data-commons), a query layer over public Philippine data.

- **Data library.** Ask PH Data Commons a question. You get the chart, the rows, the exact SQL and the original sources.
- **Posts.** One click turns an answer into a social card (square, portrait, landscape or video size).
- **Accuracy checks.** Every post reads its drawn chart back and compares it with the data. It also checks the numbers in the text and can re-run the saved query.
- **Stories.** Posts become scenes in a video. Scenes are timed from the narration, a claim ledger checks that every number said aloud is on screen, and a version log records each change. MP4 export checks every frame before saving.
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

Today, sign-in and project storage use Google (OAuth plus the signed-in user's own Google Drive). The hosted copy only accepts `ateneo.edu` accounts. A self-host mode with local accounts and local file storage is planned.

## Your data

- Projects are stored in the signed-in user's own Google Drive folder named "Render Studio". You can download or delete them there at any time.
- The server keeps a session cookie and nothing else about you. It does not run analytics or tracking.
- Share links copy the shared file to the server's share table until you delete the link.
- Questions sent to "Ask" go to the configured AI provider (Gemini by default) to draft SQL. Do not type personal data into them.

## Licence

Copyright (C) 2026 Ateneo BUILD, Ateneo de Manila University.

Render Studio is free software under the GNU Affero General Public License v3.0 only ([LICENSE](LICENSE)). If you run a modified copy as a service, you must offer its source to your users. Ateneo BUILD also runs a hosted service.

Bundled third-party material is listed in [NOTICE.md](NOTICE.md).

## Contributing

Issues and pull requests are welcome. Please keep the accuracy checks passing. Charts carry `data-bar`, `data-vlabel` and `data-pt` attributes that the checks read back, so keep them when you change a chart.
