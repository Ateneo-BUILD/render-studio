import { useEffect, useRef } from 'react';

/**
 * Context menu — positioned absolutely near the trigger coords.
 *
 * Props:
 *   x        {number}     – client X from mouseEvent
 *   y        {number}     – client Y from mouseEvent
 *   items    {Array}      – [{ label, icon?, onClick, danger?, separator? }]
 *   onClose  {function}
 */
export default function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null);

  // Close on outside click or Escape
  useEffect(() => {
    const downHandler = (e) => {
      if (!ref.current?.contains(e.target)) onClose();
    };
    const keyHandler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', downHandler);
    document.addEventListener('keydown', keyHandler);
    return () => {
      document.removeEventListener('mousedown', downHandler);
      document.removeEventListener('keydown', keyHandler);
    };
  }, [onClose]);

  // Nudge into viewport
  const style = { top: y, left: x };

  return (
    <div className="ctx-menu" style={style} ref={ref}>
      {items.map((item, i) => {
        if (item.separator) return <div key={i} className="ctx-sep" />;
        return (
          <div
            key={i}
            className={`ctx-item${item.danger ? ' danger' : ''}`}
            onClick={() => { item.onClick(); onClose(); }}
          >
            {item.icon}
            {item.label}
          </div>
        );
      })}
    </div>
  );
}
