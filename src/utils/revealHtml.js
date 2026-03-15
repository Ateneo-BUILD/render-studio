/**
 * Shared Reveal.js HTML builder used by both RevealPreview and ExportMenu.
 */
const CDN = 'https://cdn.jsdelivr.net/npm/reveal.js@5';

export function buildRevealHtml(markdownContent, { forPrint = false } = {}) {
  // Escape sequences that would break the template literal inside <textarea>
  const safe = markdownContent
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <link rel="stylesheet" href="${CDN}/dist/reset.css"/>
  <link rel="stylesheet" href="${CDN}/dist/reveal.css"/>
  <link rel="stylesheet" href="${CDN}/dist/theme/black.css"/>
  <link rel="stylesheet" href="${CDN}/plugin/highlight/monokai.css"/>
  ${forPrint ? `<link rel="stylesheet" href="${CDN}/dist/print/pdf.css" media="print"/>` : ''}
  <style>
    :root { --r-background-color: #1a1a2e; }
    .reveal { font-size: 32px; }
    .reveal pre { font-size: 0.55em; }
    .reveal table { font-size: 0.75em; }
    .reveal blockquote { font-size: 0.9em; border-left: 3px solid #6d28d9; padding-left: 1em; }
  </style>
</head>
<body${forPrint ? ' class="print-pdf"' : ''}>
  <div class="reveal">
    <div class="slides">
      <section data-markdown data-separator="^---$" data-separator-vertical="^--$"
               data-separator-notes="^Note:">
        <textarea data-template>${safe}</textarea>
      </section>
    </div>
  </div>
  <script src="${CDN}/dist/reveal.js"></script>
  <script src="${CDN}/plugin/markdown/markdown.js"></script>
  <script src="${CDN}/plugin/highlight/highlight.js"></script>
  <script src="${CDN}/plugin/notes/notes.js"></script>
  <script>
    Reveal.initialize({
      hash: false,
      controls: true,
      progress: true,
      slideNumber: true,
      transition: 'slide',
      transitionSpeed: 'fast',
      plugins: [RevealMarkdown, RevealHighlight, RevealNotes],
    });
  </script>
</body>
</html>`;
}
