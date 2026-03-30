import { useCallback, useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { Share2 } from 'lucide-react';
import useStore from '../../store/index.js';
import ShareDialog from '../Share/ShareDialog.jsx';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';

const AI_SYSTEM_HINT = `You are generating a Mermaid diagram.
Output ONLY valid Mermaid syntax. Do NOT wrap it in markdown code fences. Do NOT add any explanation.
Supported diagram types: flowchart, sequenceDiagram, gantt, classDiagram, stateDiagram-v2, erDiagram,
journey, gitGraph, pie, mindmap, timeline.`;

// ── Mermaid diagram templates ─────────────────────────────────────────────────
const TEMPLATES = {
  'Flowchart (LR)': `flowchart LR
    A([Start]) --> B{Decision?}
    B -->|Yes| C[Process A]
    B -->|No| D[Process B]
    C --> E([End])
    D --> E`,

  'Flowchart (TD)': `flowchart TD
    A([Start]) --> B[Step 1]
    B --> C[Step 2]
    C --> D{Done?}
    D -->|Yes| E([End])
    D -->|No| B`,

  'Sequence Diagram': `sequenceDiagram
    autonumber
    participant A as Alice
    participant B as Bob
    participant S as Server
    A->>S: Request
    S-->>A: Ack
    A->>B: Hello Bob
    B-->>A: Hi Alice
    B->>S: Query
    S-->>B: Response`,

  'Gantt Chart': `gantt
    title Project Timeline
    dateFormat YYYY-MM-DD
    section Planning
        Requirements   :a1, 2026-01-01, 7d
        Design         :a2, after a1, 7d
    section Development
        Backend        :b1, after a2, 14d
        Frontend       :b2, after a2, 14d
    section Launch
        Testing        :c1, after b1, 7d
        Deploy         :milestone, after c1, 1d`,

  'Class Diagram': `classDiagram
    class Animal {
        +String name
        +int age
        +speak() String
    }
    class Dog {
        +String breed
        +fetch() void
    }
    class Cat {
        +bool indoor
        +purr() void
    }
    Animal <|-- Dog
    Animal <|-- Cat`,

  'State Diagram': `stateDiagram-v2
    [*] --> Idle
    Idle --> Loading : trigger
    Loading --> Success : ok
    Loading --> Error : fail
    Success --> Idle : reset
    Error --> Idle : retry
    Success --> [*]`,

  'Entity Relationship': `erDiagram
    USER {
        int id PK
        string name
        string email
    }
    ORDER {
        int id PK
        date placed_at
        float total
    }
    PRODUCT {
        int id PK
        string title
        float price
    }
    USER ||--o{ ORDER : places
    ORDER }o--|{ PRODUCT : contains`,

  'User Journey': `journey
    title User Onboarding Flow
    section Sign Up
        Visit landing page: 5: User
        Click sign up: 4: User
        Fill form: 3: User
        Verify email: 2: User, System
    section First Use
        Log in: 4: User
        Complete tutorial: 3: User
        Create first project: 5: User`,

  'Git Graph': `gitGraph
    commit id: "init"
    branch feature/auth
    checkout feature/auth
    commit id: "add login"
    commit id: "add signup"
    checkout main
    merge feature/auth id: "merge auth"
    branch hotfix
    commit id: "fix typo"
    checkout main
    merge hotfix`,

  'Pie Chart': `pie title Browser Market Share
    "Chrome" : 65.3
    "Safari" : 18.7
    "Firefox" : 4.2
    "Edge" : 4.1
    "Other" : 7.7`,

  'Mindmap': `mindmap
  root((Render Studio))
    Editors
      Markdown
      Mermaid
      Excalidraw
      Draw.io
      Manim
    Preview
      Live render
      Split pane
    Files
      Projects
      File tree`,

  'Timeline': `timeline
    title History of Social Media
    2003 : LinkedIn
    2004 : Facebook
    2005 : YouTube
    2006 : Twitter
    2010 : Instagram
    2011 : Snapchat
    2016 : TikTok`,
};

// Build a Mermaid %%{init}%% block from brand tokens
function brandToMermaidInit(brand) {
  return `%%{init: {'theme': 'base', 'themeVariables': {
  'primaryColor': '${brand.primary}',
  'primaryTextColor': '${brand.text}',
  'primaryBorderColor': '${brand.border}',
  'lineColor': '${brand.secondary}',
  'secondaryColor': '${brand.secondary}',
  'tertiaryColor': '${brand.background}',
  'background': '${brand.background}',
  'mainBkg': '${brand.surface}',
  'nodeBorder': '${brand.border}',
  'clusterBkg': '${brand.surface}',
  'titleColor': '${brand.text}',
  'edgeLabelBackground': '${brand.background}',
  'fontFamily': '${brand.font}'
}}}%%`;
}

export default function MermaidEditor({ fileId }) {
  const openFiles       = useStore(s => s.openFiles);
  const updateContent   = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);
  const appTheme        = useStore(s => s.theme);
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;
  const ext     = file?.name?.split('.').pop()?.toLowerCase() ?? 'mermaid';

  const [aiOpen,    setAiOpen]    = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const extraContext = useProjectAiContext(fileId, aiOpen);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((value) => {
    updateContent(fileId, value);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const handleAiApply = (generated) => {
    updateContent(fileId, generated);
    saveFile(fileId);
    setAiOpen(false);
  };

  const handleApplyBrand = useCallback(() => {
    if (!projectBrand) return;
    const initBlock = brandToMermaidInit(projectBrand);
    // Remove any existing %%{init}%% block, then prepend the new one
    const stripped = content.replace(/^%%\{init:[\s\S]*?%%\n?/m, '').trimStart();
    const newContent = `${initBlock}\n${stripped}`;
    updateContent(fileId, newContent);
    saveFile(fileId);
  }, [projectBrand, content, fileId, updateContent, saveFile]);

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-dim)', fontFamily: 'var(--font-mono)' }}>
          .{ext}
        </span>
        <span className="md-toolbar-sep" />

        {/* Template picker */}
        <TemplateDropdown
          templates={TEMPLATES}
          onApply={(content) => { updateContent(fileId, content); saveFile(fileId); }}
        />

        <span className="md-toolbar-sep" />

        {/* AI generate */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate Mermaid diagram with AI (Gemini)"
        >
          ✨ AI
        </button>

        {projectBrand && (
          <>
            <span className="md-toolbar-sep" />
            <button
              className="editor-template-btn brand-apply-btn"
              onClick={handleApplyBrand}
              title="Apply project brand theme to this diagram"
            >
              <span className="brand-apply-dot" style={{ background: projectBrand.primary }} />
              Brand
            </button>
          </>
        )}

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <button
          className="editor-template-btn"
          onClick={() => setShareOpen(true)}
          title="Share this file"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <Share2 size={11} /> Share
        </button>
        <span style={{ fontSize: '11px', color: 'var(--color-dim)', marginLeft: 6 }}>{file?.name}</span>
      </div>

      {shareOpen && <ShareDialog fileId={fileId} onClose={() => setShareOpen(false)} />}

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="mermaid"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* CodeMirror — plain text mode, Dracula + studio overrides */}
      <div className="md-codemirror">
        <CodeMirror
          value={content}
          height="100%"
          extensions={[studioTheme, baseKeymap, lineWrap]}
          theme={appTheme === 'light' ? 'light' : dracula}
          onChange={onChange}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            foldGutter: false,
            dropCursor: true,
            allowMultipleSelections: false,
            indentOnInput: false,
            bracketMatching: false,
            closeBrackets: false,
            autocompletion: false,
            rectangularSelection: false,
            crosshairCursor: false,
            highlightActiveLine: true,
            highlightSelectionMatches: false,
            defaultKeymap: true,
            searchKeymap: true,
            historyKeymap: true,
            tabSize: 4,
          }}
        />
      </div>
    </div>
  );
}
