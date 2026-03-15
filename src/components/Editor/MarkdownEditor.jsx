import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { shallow } from 'zustand/shallow';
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
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);
  const appTheme      = useStore(s => s.theme);

  const [aiOpen, setAiOpen] = useState(false);
  const editorRef = useRef(null);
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
          title="Generate Markdown with local AI (Ollama)"
        >
          ✨ AI
        </button>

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
