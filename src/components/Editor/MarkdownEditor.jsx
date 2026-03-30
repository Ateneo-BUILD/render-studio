import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { shallow } from 'zustand/shallow';
import { Layers } from 'lucide-react';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import {
  markdownKeymap,
  markdownLiveStyle,
  markdownShortcutLabel,
  markdownToolbarActions,
} from './markdownEditing.js';

const AI_SYSTEM_HINT = `You are generating Markdown content for a document editor.
Output ONLY valid Markdown — no extra explanation, no code fences wrapping the whole response.
Use headings, bullets, tables, bold/italic, and code blocks where appropriate.`;

export default function MarkdownEditor({ fileId }) {
  const fileSelector = useCallback((s) => {
    const file = s.openFiles.find(f => f.id === fileId);
    return {
      content: file?.content ?? '',
      isDirty: file?.isDirty ?? false,
      name: file?.name ?? '',
    };
  }, [fileId]);
  const { content, isDirty, name } = useStore(fileSelector, shallow);
  const updateContent  = useStore(s => s.updateFileContent);
  const saveFile       = useStore(s => s.saveFile);
  const appTheme       = useStore(s => s.theme);
  const projectFiles   = useStore(s => s.projectFiles);

  const infographicFiles = projectFiles.filter(f => f.name.endsWith('.infographic'));

  const [aiOpen, setAiOpen]         = useState(false);
  const [igPickerOpen, setIgPickerOpen] = useState(false);
  const igPickerRef = useRef(null);
  const editorRef   = useRef(null);

  // Close picker on outside click
  useEffect(() => {
    if (!igPickerOpen) return;
    const handler = (e) => {
      if (igPickerRef.current && !igPickerRef.current.contains(e.target)) {
        setIgPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [igPickerOpen]);

  const insertInfographic = useCallback((filename) => {
    const view = editorRef.current;
    if (!view) return;
    const from = view.state.selection.main.from;
    const line = view.state.doc.lineAt(from);
    const prefix = from === line.from ? '' : '\n';
    const block = `${prefix}\`\`\`infographic\n${filename}\n\`\`\`\n`;
    view.dispatch({ changes: { from, insert: block } });
    view.focus();
    setIgPickerOpen(false);
  }, []);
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

  const handleAiApply = (generated) => {
    updateContent(fileId, generated);
    saveFile(fileId);
    setAiOpen(false);
  };

  const runEditorCommand = useCallback((command) => {
    const view = editorRef.current;
    if (!view) return;
    command(view);
    view.focus();
  }, []);

  const toolbarShortcuts = useMemo(() => ({
    heading1: markdownShortcutLabel('Mod-Alt-1'),
    heading2: markdownShortcutLabel('Mod-Alt-2'),
    heading3: markdownShortcutLabel('Mod-Alt-3'),
    bold: markdownShortcutLabel('Mod-b'),
    italic: markdownShortcutLabel('Mod-i'),
    inlineCode: markdownShortcutLabel('Mod-`'),
    quote: markdownShortcutLabel('Mod-Shift-9'),
    link: markdownShortcutLabel('Mod-k'),
    bulletList: markdownShortcutLabel('Mod-Shift-8'),
    numberedList: markdownShortcutLabel('Mod-Shift-7'),
    taskList: markdownShortcutLabel('Mod-Shift-t'),
  }), []);

  const editorExtensions = useMemo(() => ([
    markdown({ base: markdownLanguage, codeLanguages: languages }),
    markdownKeymap,
    ...markdownLiveStyle,
    studioTheme,
    baseKeymap,
    lineWrap,
  ]), []);

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-dim)', fontFamily: 'var(--font-mono)' }}>
          .md
        </span>
        <span className="md-toolbar-sep" />

        {/* AI generate */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate Markdown with AI (Gemini)"
        >
          ✨ AI
        </button>

        <span className="md-toolbar-sep" />

        {/* Insert Infographic */}
        <div className="md-ig-picker-wrap" ref={igPickerRef}>
          <button
            className={`editor-template-btn${igPickerOpen ? ' active' : ''}`}
            onClick={() => setIgPickerOpen(v => !v)}
            title="Insert infographic block"
          >
            <Layers size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
            Infographic
          </button>
          {igPickerOpen && (
            <div className="md-ig-picker">
              {infographicFiles.length === 0 ? (
                <div className="md-ig-picker-empty">No infographics in project</div>
              ) : (
                infographicFiles.map(f => (
                  <button
                    key={f.id}
                    className="md-ig-picker-item"
                    onClick={() => insertInfographic(f.name)}
                  >
                    <Layers size={11} style={{ flexShrink: 0, opacity: 0.6 }} />
                    {f.name}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <span className="md-toolbar-sep" />
        <div className="md-toolbar-group" aria-label="Markdown formatting">
          {markdownToolbarActions.map((action) => {
            const shortcut = toolbarShortcuts[action.id];

            return (
              <button
                key={action.id}
                type="button"
                className="md-toolbar-btn"
                onClick={() => runEditorCommand(action.command)}
                title={shortcut ? `${action.title} (${shortcut})` : action.title}
              >
                {action.label}
              </button>
            );
          })}
        </div>

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <span style={{ fontSize: '11px', color: 'var(--color-dim)' }}>
          {name}
        </span>
      </div>

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="md"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* Editor */}
      <div className="md-codemirror">
        <CodeMirror
          value={content}
          height="100%"
          extensions={editorExtensions}
          theme={appTheme === 'light' ? 'light' : dracula}
          onChange={onChange}
          onCreateEditor={(view) => {
            editorRef.current = view;
          }}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            foldGutter: false,
            dropCursor: true,
            allowMultipleSelections: false,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: false,
            rectangularSelection: false,
            crosshairCursor: false,
            highlightActiveLine: true,
            highlightSelectionMatches: true,
            closeBracketsKeymap: true,
            defaultKeymap: true,
            searchKeymap: true,
            historyKeymap: true,
            tabSize: 2,
          }}
        />
      </div>
    </div>
  );
}
