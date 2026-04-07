/**
 * EditorToolbar — shared toolbar shell for every editor in Render Studio.
 *
 * Replaces the four pre-existing toolbar implementations (.editor-toolbar,
 * .md-editor-toolbar, .manim-toolbar, .slides-toolbar) that each had
 * different heights, paddings, and background tokens. Tab-switching used
 * to cause visible chrome jumps. With this component, every editor speaks
 * the same visual language.
 *
 * Authored 2026-04-07 in response to Lena Vasquez (visual designer) and
 * James Park (UX director) cross-suite reviews.
 *
 * Props:
 *   ext         — short file-type tag rendered as a colored badge ("md", "qr"…)
 *   badgeColor  — accent color for the badge dot (defaults to cyan)
 *   filename    — string shown after the badge
 *   isDirty     — bool, drives the ●/✓ save indicator
 *   children    — middle slot: insert/template/format buttons
 *   right       — right slot: export/share/preview/save buttons
 *
 * Layout: 36px fixed height, 0 12px padding, var(--color-topbar) bg.
 * Same dimensions as TheatreEditor's existing toolbar so the visual
 * language matches edge to edge.
 */
export default function EditorToolbar({
  ext, badgeColor = 'var(--cyan)', filename, isDirty = false,
  children, right,
}) {
  return (
    <div className="editor-toolbar shared">
      {ext && (
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: badgeColor }} />
          .{ext}
        </span>
      )}
      {filename && (
        <span className="editor-filename" title={filename}>{filename}</span>
      )}
      {children && <div className="editor-toolbar-mid">{children}</div>}
      <div className="editor-toolbar-right">
        {right}
        <span className={`save-indicator ${isDirty ? 'dirty' : 'clean'}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
      </div>
    </div>
  );
}
