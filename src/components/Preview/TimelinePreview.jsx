import { useMemo } from 'react';

/**
 * Parse the raw string content of a .timeline file.
 * Accepts a JSON array of  { date, title, description? }  objects.
 * Returns the sorted array, or null on parse failure.
 */
function parseTimeline(raw) {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return [...parsed].sort((a, b) => {
      const da = a.date ? new Date(a.date) : 0;
      const db = b.date ? new Date(b.date) : 0;
      return da - db;
    });
  } catch {
    return null;
  }
}

/** Format an ISO-ish date string into a human-readable label */
function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    // Force UTC to avoid timezone-shift display issues
    const d = new Date(`${dateStr}T00:00:00Z`);
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return dateStr;
  }
}

export default function TimelinePreview({ content }) {
  const events = useMemo(() => parseTimeline(content), [content]);

  if (events === null) {
    return (
      <div className="timeline-preview-empty">
        <span>Invalid JSON — fix the source to see the timeline.</span>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="timeline-preview-empty">
        <span>No events yet — add some in the editor.</span>
      </div>
    );
  }

  return (
    <div className="timeline-preview">
      {events.map((ev, i) => (
        <div key={i} className="timeline-item">
          {/* Spine: dot + vertical connector */}
          <div className="timeline-spine">
            <div className="timeline-dot" />
            {i < events.length - 1 && <div className="timeline-connector" />}
          </div>

          {/* Content */}
          <div className="timeline-content">
            <span className="timeline-date">{formatDate(ev.date)}</span>
            <span className="timeline-title">{ev.title || '(untitled)'}</span>
            {ev.description && (
              <span className="timeline-desc">{ev.description}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
