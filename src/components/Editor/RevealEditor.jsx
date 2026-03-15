/**
 * RevealEditor — inline Markdown editor for .reveal presentation files.
 *
 * Slide format:
 *   Horizontal slides are separated by  ---  on its own line.
 *   Vertical (nested) slides use  --  on its own line.
 *
 * The preview is rendered live in RevealPreview via a blob-URL iframe.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { dracula } from '@uiw/codemirror-theme-dracula';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';

// ── Slide templates ───────────────────────────────────────────────────────────

const REVEAL_TEMPLATES = {
  'Minimal Deck': `# My Presentation

A compelling subtitle here

---

## Agenda

- Topic one
- Topic two
- Topic three
- Q & A

---

## Main Point

Use this slide to elaborate on your most important idea.

> "A great quote goes here."

---

## Thank You

Questions welcome!`,

  'Tech Talk': `# Tech Talk

### Topic · Speaker · Date

---

## The Problem

Current state of things:

- Pain point A
- Pain point B
- Why existing solutions fall short

---

## The Solution

How we solve it:

\`\`\`js
function solve(problem) {
  return betterApproach(problem);
}
\`\`\`

---

## Architecture

Key components:

1. **Layer 1** — Data ingestion
2. **Layer 2** — Processing pipeline
3. **Layer 3** — API & UI

---

## Demo

*Live demo or screenshot here*

---

## Results

| Metric | Before | After |
|--------|--------|-------|
| Latency | 800ms | 80ms |
| Errors  | 5%    | 0.1% |

---

## Next Steps

- Ship v1.0 🚀
- Gather feedback
- Iterate

---

## Thank You

github.com/your-handle  ·  @yourhandle`,

  'Product Pitch': `# Product Name

### Tagline — one sentence value prop

---

## The Problem

**[Target user]** struggles with **[pain]**
because **[root cause]**.

---

## Our Solution

A **[product category]** that **[key benefit]**.

*Screenshot / demo GIF here*

---

## How It Works

1. User does X
2. Product does Y
3. User gets Z

---

## Market Opportunity

- **TAM:** $__B
- **SAM:** $__B
- **SOM:** $__M

---

## Traction

- **__** paying customers
- **__** MRR (growing __% MoM)
- Key design partners: __, __

---

## Business Model

- **Freemium** — free tier up to N users
- **Pro:** $X/month per seat
- **Enterprise:** custom pricing

---

## Team

| Name | Role |
|------|------|
| Alice | CEO / Product |
| Bob | CTO / Engineering |
| Carol | Growth / Marketing |

---

## The Ask

**Raising $__M Seed**

Use of funds:
- Engineering (50%)
- Sales & marketing (30%)
- Operations (20%)

---

## Thank You

name@company.com  ·  company.com`,

  'Workshop / Training': `# Workshop Title

Facilitator · Date · Location

---

## Welcome & Introductions

- Name, role, one fun fact
- Workshop goals
- Ground rules

---

## Agenda

| Time | Activity |
|------|----------|
| 09:00 | Introduction |
| 09:30 | Module 1 |
| 10:30 | Break |
| 10:45 | Module 2 |
| 12:00 | Wrap-up |

---

## Module 1: Foundations

Key concept here.

---

### Exercise 1

*15 minutes*

In pairs, discuss:
1. Question one
2. Question two

Share back in 3 minutes.

---

## Module 2: Application

Applying what we learned.

---

### Exercise 2

*20 minutes*

In groups of 3:
- Scenario: ___
- Your task: ___

---

## Key Takeaways

1. Takeaway one
2. Takeaway two
3. Takeaway three

---

## Resources

- Link 1: ___
- Link 2: ___
- Reading: ___

---

## Thank You

*Feedback form: bit.ly/___*`,

  'Quarterly Review': `# Q__ Review

### Company / Team · Month Year

---

## Executive Summary

- ✅ Goal 1 — achieved
- ✅ Goal 2 — achieved
- ⚠️ Goal 3 — partially achieved
- ❌ Goal 4 — missed

---

## Key Metrics

| Metric | Target | Actual | ∆ |
|--------|--------|--------|---|
| Revenue | $__  | $__ | +_% |
| Users   | __K  | __K | +_% |
| NPS     | __   | __  | +__ |

---

## Highlights

**Wins:**
- Win 1
- Win 2

**Challenges:**
- Challenge 1
- Challenge 2

---

## Deep Dive: Revenue

*Chart or breakdown here*

---

## Deep Dive: Product

Shipped this quarter:
- Feature A
- Feature B
- Feature C

---

## What We Learned

1. Insight one
2. Insight two
3. Insight three

---

## Next Quarter Priorities

| Priority | Owner | ETA |
|----------|-------|-----|
| Initiative 1 | Alice | M1 |
| Initiative 2 | Bob | M2 |
| Initiative 3 | Carol | M3 |

---

## Q&A

*Discussion*`,
};

const TEMPLATE_KEYS = Object.keys(REVEAL_TEMPLATES);

const AI_SYSTEM_HINT = `You are generating a Reveal.js presentation in Markdown format.
Output ONLY the Markdown slide content. Do NOT wrap it in HTML, code fences, or add any explanation.
Separate horizontal slides with  ---  on its own line.
Separate vertical (nested) slides with  --  on its own line.
Use standard Markdown: headings (#, ##), bullets, bold, tables, code blocks.`;

// ── Slide counter ─────────────────────────────────────────────────────────────

function countSlides(text) {
  if (!text?.trim()) return { h: 0, total: 0 };
  const hSlides = text.split(/^---$/m).length;
  const total   = text.split(/^(?:---|--)$/m).length;
  return { h: hSlides, total };
}

// ── Component ────────────────────────────────────────────────────────────────

export default function RevealEditor({ fileId }) {
  const openFiles     = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);
  const appTheme      = useStore(s => s.theme);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [aiOpen,       setAiOpen]       = useState(false);
  const dropdownRef = useRef(null);
  const extraContext = useProjectAiContext(fileId, aiOpen);

  const { h: hCount, total: slideCount } = countSlides(content);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  const applyTemplate = (key) => {
    updateContent(fileId, REVEAL_TEMPLATES[key]);
    saveFile(fileId);
    setDropdownOpen(false);
  };

  const handleAiApply = (generated) => {
    updateContent(fileId, generated);
    saveFile(fileId);
    setAiOpen(false);
  };

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#a78bfa' }} />
          .reveal
        </span>

        <span className="md-toolbar-sep" />

        {/* Templates dropdown */}
        <div className="editor-template-picker" ref={dropdownRef}>
          <button
            className="editor-template-btn"
            onClick={() => setDropdownOpen(v => !v)}
            title="Load a presentation template"
          >
            Templates ▾
          </button>
          {dropdownOpen && (
            <div className="editor-template-dropdown">
              {TEMPLATE_KEYS.map(key => (
                <button
                  key={key}
                  className="editor-template-item"
                  onClick={() => applyTemplate(key)}
                >
                  {key}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="md-toolbar-sep" />

        {/* AI generate */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate presentation with local AI (Ollama)"
        >
          ✨ AI
        </button>

        <span className="md-toolbar-sep" />

        {/* Slide count */}
        {slideCount > 0 && (
          <span style={{ fontSize: '11px', color: 'var(--color-dim)', fontFamily: 'var(--font-mono)' }}>
            {hCount} slide{hCount !== 1 ? 's' : ''}
            {slideCount > hCount ? ` · ${slideCount} total` : ''}
          </span>
        )}

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <span style={{ fontSize: '11px', color: 'var(--color-dim)' }}>{file.name}</span>
      </div>

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="reveal"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* CodeMirror */}
      <div className="md-codemirror">
        <CodeMirror
          value={content}
          onChange={onChange}
          theme={appTheme === 'light' ? 'light' : dracula}
          extensions={[
            markdown({ base: markdownLanguage, codeLanguages: languages }),
            studioTheme,
            baseKeymap,
            lineWrap,
          ]}
          basicSetup={{ tabSize: 2, lineNumbers: true }}
        />
      </div>
    </div>
  );
}
