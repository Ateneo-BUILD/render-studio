# Render Studio Handoff for Claude Code

## Current state
- Workspace: `/Users/jobenilagan/src/render-studio`
- Access:
  - local: `http://localhost:8541`
  - public: `https://render-studio-new.ngrok.app`
- Primary doc: [PRD.md](/Users/jobenilagan/src/render-studio/PRD.md)
- Current date context: `2026-03-15` Asia/Manila

## What was completed
- Markdown editor authoring upgrade:
  - toolbar, shortcuts, shared markdown command utilities
  - richer live styling in CodeMirror
- Notebook fixes:
  - inner-cell scrolling fixed
  - outer notebook scrolling fixed
- AI context improvements:
  - notebook cells can send sibling-cell context
  - standalone documents can send sibling project-file context
- Native Gemini image generation:
  - first-class `.image` asset editor
  - server image-generation endpoints
  - project image preview support
- Notebook image cells:
  - `image` cell source is now treated as a generation prompt on **Run**
  - generated file is saved into the project and rendered inline in output mode
  - output mode and notebook PDF export can also resolve project images, direct URLs, Markdown image syntax, and `.image` assets
- Model default switched to `gemini-3-pro-image-preview`

## Important runtime/config details
- Prod launchd service: `com.jobenilagan.render-studio-prod`
- LaunchAgent plist: `/Users/jobenilagan/Library/LaunchAgents/com.jobenilagan.render-studio-prod.plist`
- Prod startup wrapper: `/Users/jobenilagan/src/render-studio/scripts/start-render-studio.sh`
- The wrapper reads `GEMINI_API_KEY` from macOS Keychain:
  - service: `com.jobenilagan.render-studio.gemini-api-key`
  - account: `render-studio-prod`
- Current live status endpoint should report:
  - `GET /api/imagegen/status` -> `{"configured":true,"provider":"gemini","model":"gemini-3-pro-image-preview"}`
- ngrok forwards to port `8541`, so server-side env/config changes matter for the public app

## Files most recently touched
- `/Users/jobenilagan/src/render-studio/server.js`
- `/Users/jobenilagan/src/render-studio/src/api.js`
- `/Users/jobenilagan/src/render-studio/src/utils/imageAssets.js`
- `/Users/jobenilagan/src/render-studio/src/components/Layout/Topbar.jsx`
- `/Users/jobenilagan/src/render-studio/src/components/Editor/ImageAssetEditor.jsx`
- `/Users/jobenilagan/src/render-studio/src/components/Editor/NotebookEditor.jsx`
- `/Users/jobenilagan/src/render-studio/src/components/Preview/PreviewPanel.jsx`
- `/Users/jobenilagan/src/render-studio/src/components/Preview/ExportMenu.jsx`
- `/Users/jobenilagan/src/render-studio/src/components/Sidebar/FileTree.jsx`
- `/Users/jobenilagan/src/render-studio/src/components/Editor/EditorArea.jsx`
- `/Users/jobenilagan/src/render-studio/src/store/index.js`
- `/Users/jobenilagan/src/render-studio/src/styles/global.css`
- `/Users/jobenilagan/src/render-studio/PRD.md`

## Known caveats / context
- After editing `server.js`, the prod service must be restarted:
  - `launchctl kickstart -k gui/$(id -u)/com.jobenilagan.render-studio-prod`
- The prod service had a `server.js` syntax regression during this session; it has been fixed and restarted
- The notebook image-cell flow was the most recently changed area, so if anything else feels unstable, start there first
- `npm run build` passes, but the app still emits existing Vite chunk warnings
- There is a smoke-test image in the `Market Research` project created while verifying the notebook image-cell API:
  - `notebook-smoke-test-2026-03-14T10-21-15-791Z.png`

## Recommended next steps
1. Add a visible model badge in `.image` assets and notebook image cells so users can see the active backend without opening the topbar dialog.
2. Add notebook image-cell controls for `Regenerate`, `Variation`, and maybe aspect ratio selection.
3. Improve notebook image-cell UX so generation errors are more contextual and the transition from source mode to output mode feels more deliberate.
4. Consider allowing `.image` assets and notebook image cells to share more metadata, such as style hints / negative prompts / aspect ratio.
5. Decide whether the smoke-test image should be deleted from the `Market Research` project.

## Quick verification checklist
- `npm run build`
- `curl -s http://127.0.0.1:8541/api/imagegen/status`
- Open `Market Research.notebook`
- Create/select an `image` cell
- Enter a short prompt
- Click `Run`
- Confirm:
  - image renders inline
  - a generated image file appears in the project tree

## Suggested first read for Claude Code
1. [PRD.md](/Users/jobenilagan/src/render-studio/PRD.md)
2. [NotebookEditor.jsx](/Users/jobenilagan/src/render-studio/src/components/Editor/NotebookEditor.jsx)
3. [server.js](/Users/jobenilagan/src/render-studio/server.js)
4. [ImageAssetEditor.jsx](/Users/jobenilagan/src/render-studio/src/components/Editor/ImageAssetEditor.jsx)
