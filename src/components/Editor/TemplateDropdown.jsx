/**
 * TemplateDropdown — a "Templates ▾" button whose dropdown renders into
 * document.body via a portal so it is never clipped by ancestor overflow:hidden.
 *
 * Props:
 *   templates  — object: { label: content, ... }
 *   onApply(content) — called when the user picks a template
 *   defaultOpen — if true, opens the dropdown automatically on mount.
 *                 Used by editors as an empty-state activation lever:
 *                 a fresh file shows "Templates ▾" already open so the
 *                 user doesn't land on a blank canvas with no guidance.
 */
import { useState, useRef, useEffect, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

export default function TemplateDropdown({ templates, onApply, defaultOpen = false }) {
  const [open, setOpen] = useState(false);
  const [pos,  setPos]  = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);

  // Compute position whenever dropdown opens
  const handleToggle = useCallback(() => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ top: r.bottom + 4, left: r.left });
    }
    setOpen(v => !v);
  }, [open]);

  // Auto-open on mount when consumer says the file is empty
  useLayoutEffect(() => {
    if (!defaultOpen) return;
    // Wait one frame so the button is laid out before we measure
    const id = requestAnimationFrame(() => {
      if (btnRef.current) {
        const r = btnRef.current.getBoundingClientRect();
        setPos({ top: r.bottom + 4, left: r.left });
        setOpen(true);
      }
    });
    return () => cancelAnimationFrame(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // mount only — never reopen on prop change

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (btnRef.current && !btnRef.current.contains(e.target)) {
        // check if click is inside the portal dropdown itself
        const portal = document.getElementById('template-dropdown-portal');
        if (portal && portal.contains(e.target)) return;
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Close on outside scroll / resize (but not when scrolling inside the dropdown)
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      const portal = document.getElementById('template-dropdown-portal');
      if (portal && (portal === e.target || portal.contains(e.target))) return;
      setOpen(false);
    };
    const closeResize = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', closeResize);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', closeResize);
    };
  }, [open]);

  const keys = Object.keys(templates);

  return (
    <>
      <button
        ref={btnRef}
        className="editor-template-btn"
        onClick={handleToggle}
        title="Load a template"
      >
        Templates ▾
      </button>

      {open && createPortal(
        <div
          id="template-dropdown-portal"
          className="editor-template-dropdown"
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            zIndex: 9999,
          }}
        >
          {keys.map(key => (
            <button
              key={key}
              className="editor-template-item"
              onMouseDown={(e) => {
                e.preventDefault(); // prevent triggering outside-click handler
                onApply(templates[key]);
                setOpen(false);
              }}
            >
              {key}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
