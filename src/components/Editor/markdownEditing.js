import { EditorSelection } from '@codemirror/state';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { keymap } from '@codemirror/view';

function isWrapped(text, marker) {
  return text.startsWith(marker) && text.endsWith(marker) && text.length >= marker.length * 2;
}

function selectedLines(state, range) {
  const fromLine = state.doc.lineAt(range.from);
  const toLine = state.doc.lineAt(range.to);
  const lines = [];
  for (let n = fromLine.number; n <= toLine.number; n += 1) {
    lines.push(state.doc.line(n));
  }
  return lines;
}

function replaceLineRange(view, range, mapLines, selectFromLineStart = false) {
  const lines = selectedLines(view.state, range);
  const from = lines[0].from;
  const to = lines[lines.length - 1].to;
  const nextText = lines.map((line, index) => mapLines(line.text, index)).join('\n');
  const anchor = selectFromLineStart ? from : range.from;
  const head = anchor + nextText.length;

  view.dispatch({
    changes: { from, to, insert: nextText },
    selection: EditorSelection.range(anchor, head),
    scrollIntoView: true,
  });
  return true;
}

function wrapSelection(view, open, close = open, emptyText = '') {
  const { state } = view;
  const range = state.selection.main;
  const text = state.sliceDoc(range.from, range.to);

  if (range.empty) {
    const insert = `${open}${emptyText}${close}`;
    const cursor = range.from + open.length;
    view.dispatch({
      changes: { from: range.from, to: range.to, insert },
      selection: EditorSelection.range(cursor, cursor + emptyText.length),
      scrollIntoView: true,
    });
    return true;
  }

  if (isWrapped(text, open) && text.endsWith(close)) {
    const nextText = text.slice(open.length, text.length - close.length);
    view.dispatch({
      changes: { from: range.from, to: range.to, insert: nextText },
      selection: EditorSelection.range(range.from, range.from + nextText.length),
      scrollIntoView: true,
    });
    return true;
  }

  const nextText = `${open}${text}${close}`;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert: nextText },
    selection: EditorSelection.range(range.from + open.length, range.from + open.length + text.length),
    scrollIntoView: true,
  });
  return true;
}

function toggleFixedPrefix(view, prefix) {
  const range = view.state.selection.main;
  const lines = selectedLines(view.state, range);
  const prefixRe = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  const nonEmpty = lines.filter(line => line.text.trim().length > 0);
  const shouldRemove = nonEmpty.length > 0 && nonEmpty.every(line => prefixRe.test(line.text));

  return replaceLineRange(view, range, (text) => {
    if (!text.trim()) return text;
    return shouldRemove ? text.replace(prefixRe, '') : `${prefix}${text}`;
  });
}

function toggleNumberedList(view) {
  const range = view.state.selection.main;
  const lines = selectedLines(view.state, range);
  const numberedRe = /^(\d+)\.\s+/;
  const nonEmpty = lines.filter(line => line.text.trim().length > 0);
  const shouldRemove = nonEmpty.length > 0 && nonEmpty.every(line => numberedRe.test(line.text));

  return replaceLineRange(view, range, (text, index) => {
    if (!text.trim()) return text;
    if (shouldRemove) return text.replace(numberedRe, '');
    return `${index + 1}. ${text}`;
  });
}

function toggleHeading(view, level = 1) {
  const prefix = `${'#'.repeat(level)} `;
  const range = view.state.selection.main;
  const headingRe = /^(#{1,6})\s+/;

  return replaceLineRange(view, range, (text) => {
    if (!text.trim()) return prefix;
    const match = text.match(headingRe);
    if (match && match[1].length === level) {
      return text.replace(headingRe, '');
    }
    if (match) {
      return text.replace(headingRe, prefix);
    }
    return `${prefix}${text}`;
  });
}

function insertHorizontalRule(view) {
  const { state } = view;
  const range = state.selection.main;
  const before = state.sliceDoc(0, range.from);
  const after = state.sliceDoc(range.to);
  const needsLeadingBreak = before.length > 0 && !before.endsWith('\n\n');
  const needsTrailingBreak = after.length > 0 && !after.startsWith('\n\n');
  const insert = `${needsLeadingBreak ? '\n\n' : ''}---${needsTrailingBreak ? '\n\n' : ''}`;
  const cursor = range.from + insert.length;

  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: EditorSelection.cursor(cursor),
    scrollIntoView: true,
  });
  return true;
}

function insertLink(view) {
  const { state } = view;
  const range = state.selection.main;
  const text = state.sliceDoc(range.from, range.to);
  const label = text || 'text';
  const insert = `[${label}](url)`;
  const urlFrom = range.from + insert.indexOf('url');
  const urlTo = urlFrom + 3;

  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: text
      ? EditorSelection.range(urlFrom, urlTo)
      : EditorSelection.range(range.from + 1, range.from + 1 + label.length),
    scrollIntoView: true,
  });
  return true;
}

export const markdownCommands = {
  heading1: (view) => toggleHeading(view, 1),
  heading2: (view) => toggleHeading(view, 2),
  heading3: (view) => toggleHeading(view, 3),
  bold: (view) => wrapSelection(view, '**', '**', 'bold'),
  italic: (view) => wrapSelection(view, '*', '*', 'italic'),
  inlineCode: (view) => wrapSelection(view, '`', '`', 'code'),
  quote: (view) => toggleFixedPrefix(view, '> '),
  link: insertLink,
  bulletList: (view) => toggleFixedPrefix(view, '- '),
  numberedList: toggleNumberedList,
  taskList: (view) => toggleFixedPrefix(view, '- [ ] '),
  horizontalRule: insertHorizontalRule,
};

export const markdownToolbarActions = [
  { id: 'heading1', label: 'H1', title: 'Heading 1', command: markdownCommands.heading1 },
  { id: 'heading2', label: 'H2', title: 'Heading 2', command: markdownCommands.heading2 },
  { id: 'heading3', label: 'H3', title: 'Heading 3', command: markdownCommands.heading3 },
  { id: 'bold', label: 'B', title: 'Bold', command: markdownCommands.bold },
  { id: 'italic', label: 'I', title: 'Italic', command: markdownCommands.italic },
  { id: 'inlineCode', label: '</>', title: 'Inline code', command: markdownCommands.inlineCode },
  { id: 'quote', label: '"', title: 'Blockquote', command: markdownCommands.quote },
  { id: 'link', label: 'Link', title: 'Link', command: markdownCommands.link },
  { id: 'bulletList', label: '• List', title: 'Bulleted list', command: markdownCommands.bulletList },
  { id: 'numberedList', label: '1. List', title: 'Numbered list', command: markdownCommands.numberedList },
  { id: 'taskList', label: 'Task', title: 'Task list', command: markdownCommands.taskList },
  { id: 'horizontalRule', label: 'HR', title: 'Horizontal rule', command: markdownCommands.horizontalRule },
];

export function markdownShortcutLabel(key) {
  if (typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform)) {
    return key
      .replace(/^Mod-/, 'Cmd+')
      .replace(/Alt-/g, 'Opt+')
      .replace(/Shift-/g, 'Shift+');
  }
  return key.replace(/^Mod-/, 'Ctrl+');
}

export const markdownKeymap = keymap.of([
  { key: 'Mod-b', run: markdownCommands.bold },
  { key: 'Mod-i', run: markdownCommands.italic },
  { key: 'Mod-k', run: markdownCommands.link },
  { key: 'Mod-`', run: markdownCommands.inlineCode },
  { key: 'Mod-Alt-1', run: markdownCommands.heading1 },
  { key: 'Mod-Alt-2', run: markdownCommands.heading2 },
  { key: 'Mod-Alt-3', run: markdownCommands.heading3 },
  { key: 'Mod-Shift-7', run: markdownCommands.numberedList },
  { key: 'Mod-Shift-8', run: markdownCommands.bulletList },
  { key: 'Mod-Shift-9', run: markdownCommands.quote },
  { key: 'Mod-Shift-t', run: markdownCommands.taskList },
]);

export const markdownLiveStyle = syntaxHighlighting(HighlightStyle.define([
    { tag: tags.heading1, fontSize: '1.55em', fontWeight: '800', color: 'var(--cyan)' },
    { tag: tags.heading2, fontSize: '1.3em', fontWeight: '750', color: 'var(--blue)' },
    { tag: tags.heading3, fontSize: '1.12em', fontWeight: '700', color: 'var(--green)' },
    { tag: tags.heading4, fontWeight: '700', color: 'var(--color-text)' },
    { tag: tags.heading5, fontWeight: '700', color: 'var(--color-text)' },
    { tag: tags.heading6, fontWeight: '700', color: 'var(--color-text)' },
    { tag: tags.quote, fontStyle: 'italic', color: 'var(--color-muted)' },
    { tag: tags.emphasis, fontStyle: 'italic', color: 'var(--color-text)' },
    { tag: tags.strong, fontWeight: '800', color: 'var(--color-text)' },
    { tag: tags.monospace, fontFamily: 'var(--font-mono)', color: 'var(--amber)', backgroundColor: 'var(--color-surface)' },
    { tag: tags.link, color: 'var(--cyan)', textDecoration: 'underline' },
    { tag: tags.list, color: 'var(--color-dim)' },
    { tag: tags.url, color: 'var(--blue)' },
    { tag: tags.processingInstruction, color: 'var(--color-dim)' },
    { tag: tags.contentSeparator, color: 'var(--color-dim)' },
  ]));
