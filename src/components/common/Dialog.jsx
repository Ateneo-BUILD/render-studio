import { useEffect, useRef } from 'react';

/**
 * Generic modal dialog.
 *
 * Props:
 *   title     {string}    – heading
 *   onClose   {function}  – called when overlay / Escape is clicked
 *   children  {ReactNode} – body content
 *   footer    {ReactNode} – action buttons row (optional)
 */
export default function Dialog({ title, onClose, children, footer }) {
  const ref = useRef(null);

  // Focus trap — focus first focusable element on mount
  useEffect(() => {
    const el = ref.current?.querySelector('input, button, textarea, select, [tabindex]');
    el?.focus();
  }, []);

  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="dialog-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog-box" ref={ref} role="dialog" aria-modal="true">
        <h2 className="dialog-title">{title}</h2>
        {children}
        {footer && <div className="dialog-footer">{footer}</div>}
      </div>
    </div>
  );
}
