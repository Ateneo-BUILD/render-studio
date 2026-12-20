/**
 * Render Studio — Zustand store
 *
 * Persisted keys: theme, lastActiveProjectId
 * Runtime keys:   projects, files, openFiles, activeFileId, etc.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import * as api from '../api.js';
import { serializeImageAsset } from '../utils/imageAssets.js';
import { storyFromTemplate, STORY_TEMPLATES } from '../utils/story.js';
import { serializeVideoBoard, defaultVideoBoard } from '../utils/videoBoard.js';

function toPascalCase(str) {
  return (str || 'MyScene')
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^(.)/, c => c.toUpperCase()) || 'MyScene';
}

// Default file templates per extension
const FILE_TEMPLATES = {
  vidboard:  (name) => serializeVideoBoard(defaultVideoBoard(name)),
  md:        (name) => `# ${name.replace(/\.md$/, '')}\n\nStart writing here.\n`,
  tex:       ()     => `\\documentclass{article}\n\\begin{document}\n\n\\end{document}\n`,
  mermaid:   ()     => `graph TD\n    A[Start] --> B[End]\n`,
  mindmap:   ()     => `# Root\n## Branch 1\n### Leaf A\n## Branch 2\n`,
  reveal:    ()     => `## Slide 1\n\nContent\n\n---\n\n## Slide 2\n\nContent\n`,
  timeline:  ()     => `[\n  { "date": "2026-01-01", "title": "Event", "description": "" }\n]\n`,
  excalidraw:()     => `{"type":"excalidraw","version":2,"elements":[],"appState":{}}`,
  qr:        ()     => `https://example.com`,
  notebook:  (name) => JSON.stringify({
    version: 1,
    cells: [
      { id: 'c1', type: 'md',      source: `# ${name.replace(/\.notebook$/, '')}\n\nStart writing here.` },
      { id: 'c2', type: 'mermaid', source: 'graph LR\n  A[Start] --> B[End]' },
    ],
  }, null, 2) + '\n',
  drawio:    ()     => `<mxfile><diagram></diagram></mxfile>`,
  manim:     (name) => `from manim import *\n\n\nclass ${toPascalCase(name.replace(/\.manim$/, '')) || 'MyScene'}(Scene):\n    def construct(self):\n        circle = Circle(color=BLUE)\n        self.play(Create(circle))\n\n        square = Square(color=GREEN)\n        self.play(Transform(circle, square))\n\n        text = Text("Hello, Manim!")\n        self.play(Write(text))\n        self.wait(1)\n`,
  story:     (name) => JSON.stringify(storyFromTemplate(STORY_TEMPLATES[0], name.split('/').pop().replace(/\.story$/, '').replace(/[-_]+/g, ' ')), null, 2) + '\n',
  chart:     (name) => JSON.stringify({
    type: 'bar',
    title: name.replace(/\.chart$/, ''),
    data: [
      { label: 'Category A', value: 420 },
      { label: 'Category B', value: 380 },
      { label: 'Category C', value: 290 },
      { label: 'Category D', value: 510 },
      { label: 'Category E', value: 340 },
    ],
  }, null, 2) + '\n',
  image:     (name) => serializeImageAsset(undefined, name),
  rslides:   (name) => JSON.stringify({
    version: 1, width: 1920, height: 1080,
    slides: [{
      id: 's1',
      label: 'Title Slide',
      background: '#ffffff',
      fabricJSON: { version: '6.0.0', objects: [] },
      richObjects: [],
    }],
  }, null, 2) + '\n',
  infographic: (name) => JSON.stringify({
    version: 1,
    title: name.replace(/\.infographic$/, ''),
    width: 1200, height: 630,
    background: '#ffffff',
    elements: [],
  }, null, 2) + '\n',
  lottie:    () => JSON.stringify({
    "v": "5.12.1", "fr": 30, "ip": 0, "op": 90,
    "w": 200, "h": 200, "nm": "Bounce", "ddd": 0,
    "assets": [],
    "layers": [{
      "ddd": 0, "ind": 1, "ty": 4, "nm": "Ball",
      "sr": 1, "ao": 0, "ip": 0, "op": 90, "st": 0,
      "ks": {
        "o": {"a": 0, "k": 100}, "r": {"a": 0, "k": 0},
        "p": {
          "a": 1,
          "k": [
            {"i": {"x": 0.5, "y": 1}, "o": {"x": 0.5, "y": 0}, "t": 0,  "s": [100, 40, 0], "to": [0, 20, 0], "ti": [0, -20, 0]},
            {"i": {"x": 0.5, "y": 1}, "o": {"x": 0.5, "y": 0}, "t": 45, "s": [100, 160, 0], "to": [0, -20, 0], "ti": [0, 20, 0]},
            {"t": 90, "s": [100, 40, 0]}
          ]
        },
        "a": {"a": 0, "k": [0, 0, 0]},
        "s": {"a": 0, "k": [100, 100, 100]}
      },
      "shapes": [
        {"ty": "el", "d": 1, "s": {"a": 0, "k": [40, 40]}, "p": {"a": 0, "k": [0, 0]}},
        {"ty": "fl", "c": {"a": 0, "k": [0.196, 0.522, 0.933, 1]}, "o": {"a": 0, "k": 100}, "r": 1}
      ]
    }]
  }, null, 2) + '\n',
  mapvideo:  (name) => JSON.stringify({
    version: 1,
    title: name.replace(/\.mapvideo$/, ''),
    map: 'world',
    style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2) + '\n',
  theatre:   () => JSON.stringify({
    version: 1, width: 960, height: 540, duration: 5,
    backgroundColor: '#0f172a', objects: [], projectState: {},
  }, null, 2) + '\n',
};

const EDITOR_TYPES = new Set(['md', 'tex', 'mermaid', 'mindmap', 'reveal', 'timeline', 'qr', 'excalidraw', 'drawio', 'maxgraph', 'manim', 'chart', 'story', 'notebook', 'image', 'rslides', 'mapvideo', 'infographic', 'lottie', 'theatre', 'vidboard']);

function supportsEditor(filename) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return EDITOR_TYPES.has(ext);
}

const useStore = create(
  persist(
    (set, get) => ({
      // ── Auth ──────────────────────────────────────────────────────────
      // undefined = not yet checked; null = checked, not logged in; object = logged in
      user: undefined,

      async loadUser() {
        try {
          const user = await api.getAuthStatus();
          set({ user }); // null if 401, { email, name, picture } if authenticated
        } catch {
          set({ user: null });
        }
      },

      async logout() {
        await api.logout();
        set({
          user: null,
          projects: [],
          activeProjectId: null,
          lastActiveProjectId: null,
          projectFiles: [],
          openFiles: [],
          activeFileId: null,
        });
        window.location.href = '/';
      },

      // ── Theme ─────────────────────────────────────────────────────────
      theme: 'dark',
      setTheme: (theme) => set({ theme }),

      // ── Projects ──────────────────────────────────────────────────────
      projects: [],
      projectsStatus: 'idle', // 'idle' | 'loading' | 'error'

      async loadProjects() {
        set({ projectsStatus: 'loading' });
        try {
          const projects = await api.getProjects();
          set({ projects, projectsStatus: 'idle' });
          // Reopen last active project if still valid
          const { lastActiveProjectId } = get();
          if (lastActiveProjectId && projects.find(p => p.id === lastActiveProjectId)) {
            get().openProject(lastActiveProjectId, false);
          }
        } catch (e) {
          console.error('loadProjects:', e);
          set({ projectsStatus: 'error' });
        }
      },

      async createProject(name) {
        const project = await api.createProject(name);
        set(s => ({ projects: [project, ...s.projects] }));
        get().openProject(project.id, true);
        return project;
      },

      async renameProject(id, name) {
        const updated = await api.updateProject(id, { name });
        set(s => ({
          projects: s.projects.map(p => p.id === id ? { ...p, name: updated.name } : p),
        }));
      },

      async setBrand(id, brand) {
        const updated = await api.updateProject(id, { brand });
        set(s => ({
          projects: s.projects.map(p => p.id === id ? { ...p, brand: updated.brand } : p),
        }));
      },

      async deleteProject(id) {
        await api.deleteProject(id);
        set(s => {
          const wasActive = s.activeProjectId === id;
          return {
            projects: s.projects.filter(p => p.id !== id),
            activeProjectId: wasActive ? null : s.activeProjectId,
            lastActiveProjectId: wasActive ? null : s.lastActiveProjectId,
            projectFiles: wasActive ? [] : s.projectFiles,
            openFiles: s.openFiles.filter(f => f.projectId !== id),
            activeFileId: s.activeFileId?.startsWith(id + '/') ? null : s.activeFileId,
          };
        });
      },

      // ── Active project + file tree ─────────────────────────────────────
      activeProjectId: null,
      lastActiveProjectId: null, // persisted
      lastActiveFileId: null,    // persisted — restored on next openProject
      projectFiles: [],          // {name, type}[]

      async openProject(id, openReadme = false) {
        set({ activeProjectId: id, lastActiveProjectId: id, projectFiles: [] });
        // Load image assets in the background whenever a project opens
        get().loadProjectAssets(id);
        try {
          const files = await api.getProjectTree(id);
          set({ projectFiles: files });

          // Restore last active file for this project (on refresh)
          const { lastActiveFileId } = get();
          if (lastActiveFileId) {
            const slash = lastActiveFileId.indexOf('/');
            const fProjectId = lastActiveFileId.slice(0, slash);
            const fname      = lastActiveFileId.slice(slash + 1);
            if (fProjectId === id && files.find(f => f.name === fname)) {
              await get().openFile(id, fname);
              return;
            }
          }
          // Fallback: open README for new projects
          if (openReadme) {
            const readme = files.find(f => f.name === 'README.md');
            if (readme) await get().openFile(id, readme.name);
          }
        } catch (e) {
          console.error('openProject:', e);
        }
      },

      async refreshProjectFiles(id) {
        try {
          const files = await api.getProjectTree(id);
          set({ projectFiles: files });
        } catch (e) {
          console.error('refreshProjectFiles:', e);
        }
      },

      // ── Open files (editor tabs) ───────────────────────────────────────
      openFiles: [],   // {id, projectId, name, content, isDirty, savedAt}
      activeFileId: null,

      async openFile(projectId, name) {
        const id = `${projectId}/${name}`;
        const existing = get().openFiles.find(f => f.id === id);
        if (existing) {
          set({ activeFileId: id, activeTool: null });
          return;
        }
        if (!supportsEditor(name)) {
          // For unsupported types, just show them as selected with empty content
          set(s => ({
            openFiles: [...s.openFiles, { id, projectId, name, content: null, isDirty: false }],
            activeFileId: id,
            activeTool: null,
          }));
          return;
        }
        try {
          const { content } = await api.readFile(projectId, name);
          set(s => ({
            openFiles: [...s.openFiles, { id, projectId, name, content, isDirty: false }],
            activeFileId: id,
            activeTool: null,
          }));
        } catch (e) {
          console.error('openFile:', e);
        }
      },

      closeFile(id) {
        set(s => {
          const idx = s.openFiles.findIndex(f => f.id === id);
          const remaining = s.openFiles.filter(f => f.id !== id);
          let next = s.activeFileId;
          if (s.activeFileId === id) {
            next = remaining[Math.max(0, idx - 1)]?.id ?? null;
          }
          return { openFiles: remaining, activeFileId: next };
        });
      },

      updateFileContent(id, content) {
        set(s => ({
          openFiles: s.openFiles.map(f =>
            f.id === id ? { ...f, content, isDirty: true } : f
          ),
        }));
      },

      async saveFile(id) {
        const file = get().openFiles.find(f => f.id === id);
        if (!file || file.content === null || !file.isDirty) return;
        await api.writeFile(file.projectId, file.name, file.content);
        set(s => ({
          openFiles: s.openFiles.map(f =>
            f.id === id ? { ...f, isDirty: false, savedAt: new Date().toISOString() } : f
          ),
        }));
      },

      async createFile(projectId, filename, initialContent) {
        const ext = filename.split('.').pop()?.toLowerCase() || 'txt';
        const template = FILE_TEMPLATES[ext];
        const content = initialContent ?? (template ? template(filename) : '');
        await api.createFile(projectId, filename, content);
        set(s => ({
          projectFiles: [...s.projectFiles, { name: filename, type: ext }],
        }));
        await get().openFile(projectId, filename);
      },

      // ── Recent colors ─────────────────────────────────────────────────
      recentColors: [],   // persisted, max 12

      addRecentColor(hex) {
        set(s => {
          const list = [hex, ...s.recentColors.filter(c => c !== hex)].slice(0, 12);
          return { recentColors: list };
        });
      },

      // ── Asset Panel ───────────────────────────────────────────────────────
      rightPanelMode: 'preview',   // 'preview' | 'assets' — persisted
      setRightPanelMode: (mode) => set({ rightPanelMode: mode }),

      projectAssets: [],           // [{name, displayName, url}]
      projectAssetsStatus: 'idle', // 'idle' | 'loading' | 'error'

      async loadProjectAssets(projectId) {
        set({ projectAssetsStatus: 'loading', projectAssets: [] });
        try {
          const assets = await api.getProjectAssets(projectId);
          set({ projectAssets: assets, projectAssetsStatus: 'idle' });
        } catch {
          set({ projectAssetsStatus: 'error' });
        }
      },

      async insertImageAsset(projectId, imageName) {
        const { activeFileId, openFiles } = get();
        const file = openFiles.find(f => f.id === activeFileId);
        if (!file || !file.name.endsWith('.infographic')) return;

        let doc;
        try { doc = JSON.parse(file.content); } catch { return; }

        const x = Math.round(((doc.width  || 1200) / 2) - 200);
        const y = Math.round(((doc.height ||  630) / 2) - 150);
        const newEl = {
          id: Math.random().toString(36).slice(2, 9),
          type: 'image',
          x, y, w: 400, h: 300,
          data: {
            src: `/api/projects/${projectId}/files/${encodeURIComponent(imageName)}/raw`,
            fit: 'contain',
          },
        };
        doc.elements = [...(doc.elements || []), newEl];
        get().updateFileContent(activeFileId, JSON.stringify(doc, null, 2) + '\n');
        get().saveFile(activeFileId);
      },

      // ── Tools ─────────────────────────────────────────────────────────
      activeTool: null,   // 'image-processor' | 'air-quality' | null
      setActiveTool: (tool) => set({ activeTool: tool }),

      async deleteFile(projectId, filename) {
        const id = `${projectId}/${filename}`;
        await api.deleteFile(projectId, filename);
        set(s => ({
          projectFiles: s.projectFiles.filter(f => f.name !== filename),
          openFiles: s.openFiles.filter(f => f.id !== id),
          activeFileId: s.activeFileId === id
            ? (s.openFiles.filter(f => f.id !== id)[0]?.id ?? null)
            : s.activeFileId,
        }));
      },
    }),
    {
      name: 'render-studio.v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        theme: s.theme,
        lastActiveProjectId: s.lastActiveProjectId,
        lastActiveFileId: s.activeFileId,
        recentColors: s.recentColors,
        rightPanelMode: s.rightPanelMode,
      }),
    }
  )
);

export default useStore;
