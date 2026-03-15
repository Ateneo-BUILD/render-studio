/**
 * Shared CodeMirror theme and utilities for all Render Studio editors.
 * Import from here instead of defining studioTheme inline in each editor.
 */

import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { useCallback, useRef } from 'react';

/** Custom theme that maps Render Studio design tokens into CodeMirror. */
export const studioTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '14px',
    fontFamily: 'var(--font-mono)',
    background: 'var(--color-editor) !important',
    color: 'var(--color-text)',
  },
  '.cm-scroller': { overflow: 'auto', lineHeight: '1.65' },
  '.cm-content': { padding: '16px 20px', caretColor: 'var(--cyan)', color: 'var(--color-text)' },
  '.cm-line': { padding: '0 2px' },
  '.cm-cursor': { borderLeftColor: 'var(--cyan)', borderLeftWidth: '2px' },
  '.cm-selectionBackground': { background: 'rgba(37,99,235,0.22) !important' },
  '&.cm-focused .cm-selectionBackground': { background: 'rgba(37,99,235,0.30) !important' },
  '.cm-gutters': {
    background: 'var(--color-editor)',
    borderRight: '1px solid var(--color-border)',
    color: 'var(--color-dim)',
  },
  '.cm-activeLine': { background: 'var(--color-hover)' },
  '.cm-activeLineGutter': { background: 'var(--color-hover)' },
});

/** Tab / Shift-Tab indentation keymap extension. */
export const baseKeymap = keymap.of([indentWithTab]);

/** Soft word-wrap extension. */
export const lineWrap = EditorView.lineWrapping;

/**
 * Debounce hook for auto-save.
 * Returns a stable callback that delays `fn` by `delay` ms after each call.
 */
export function useDebounce(fn, delay) {
  const timer = useRef(null);
  return useCallback((...args) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => fn(...args), delay);
  }, [fn, delay]);
}
