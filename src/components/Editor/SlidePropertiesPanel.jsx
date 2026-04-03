/**
 * SlidePropertiesPanel — edit selected object properties + slide background.
 */

import { useState, useEffect, useCallback, useReducer } from 'react';

const SLIDE_W = 1920;
const SLIDE_H = 1080;

function PropRow({ label, children }) {
  return (
    <div className="slides-prop-row">
      <span className="slides-prop-label-inline">{label}</span>
      {children}
    </div>
  );
}

export default function SlidePropertiesPanel({ selectedObj, canvasRef, background, onBackgroundChange, onCanvasChange, onEditRichObject }) {
  const [props, setProps] = useState({
    left: 0, top: 0, width: 0, height: 0, angle: 0,
    fill: '', stroke: '', strokeWidth: 0, opacity: 100,
    fontSize: 0, fontFamily: '', fontWeight: 'normal', textAlign: 'left',
  });
  const [animType, setAnimType] = useState('none');
  const [animDelay, setAnimDelay] = useState(0);
  const [animDuration, setAnimDuration] = useState(0.4);
  // force re-render when animation settings change
  const [, forceUpdate] = useReducer(x => x + 1, 0);

  // Sync props when selection changes
  useEffect(() => {
    if (!selectedObj) { setProps({}); setAnimType('none'); return; }
    setProps({
      left: Math.round(selectedObj.left || 0),
      top: Math.round(selectedObj.top || 0),
      width: Math.round((selectedObj.width || 0) * (selectedObj.scaleX || 1)),
      height: Math.round((selectedObj.height || 0) * (selectedObj.scaleY || 1)),
      angle: Math.round(selectedObj.angle || 0),
      fill: selectedObj.fill || '',
      stroke: selectedObj.stroke || '',
      strokeWidth: selectedObj.strokeWidth || 0,
      opacity: Math.round((selectedObj.opacity ?? 1) * 100),
      // Text props
      fontSize: selectedObj.fontSize || 0,
      fontFamily: selectedObj.fontFamily || '',
      fontWeight: selectedObj.fontWeight || 'normal',
      textAlign: selectedObj.textAlign || 'left',
    });
    setAnimType(selectedObj.enterAnimation?.type || 'none');
    setAnimDelay(selectedObj.enterAnimation?.delay ?? 0);
    setAnimDuration(selectedObj.enterAnimation?.duration ?? 0.4);
  }, [selectedObj]);

  const updateProp = useCallback((key, raw) => {
    if (!selectedObj) return;
    let value = raw;

    // Parse numbers
    if (['left', 'top', 'angle', 'strokeWidth', 'fontSize'].includes(key)) {
      value = parseFloat(raw) || 0;
    } else if (key === 'opacity') {
      value = Math.max(0, Math.min(100, parseInt(raw, 10) || 0));
    } else if (key === 'width' || key === 'height') {
      const num = parseFloat(raw) || 1;
      if (key === 'width') {
        selectedObj.set('scaleX', num / (selectedObj.width || 1));
      } else {
        selectedObj.set('scaleY', num / (selectedObj.height || 1));
      }
      setProps(p => ({ ...p, [key]: Math.round(num) }));
      canvasRef.current?.renderAll();
      onCanvasChange?.();
      return;
    }

    if (key === 'opacity') {
      selectedObj.set('opacity', value / 100);
    } else {
      selectedObj.set(key, value);
    }
    setProps(p => ({ ...p, [key]: key === 'opacity' ? value : raw }));
    canvasRef.current?.renderAll();
    onCanvasChange?.();
  }, [selectedObj, canvasRef, onCanvasChange]);

  const setAnimProp = useCallback((key, value) => {
    if (!selectedObj) return;
    selectedObj.enterAnimation = { ...(selectedObj.enterAnimation || {}), [key]: value };
    if (key === 'type') setAnimType(value);
    if (key === 'delay') setAnimDelay(value);
    if (key === 'duration') setAnimDuration(value);
    onCanvasChange?.();
    forceUpdate();
  }, [selectedObj, onCanvasChange]);

  const isText = selectedObj && (selectedObj.type === 'Textbox' || selectedObj.type === 'textbox');

  // ── Align / Distribute ────────────────────────────────────────────────────
  const alignObjects = useCallback(async (direction) => {
    const c = canvasRef.current?.getCanvas();
    if (!c) return;
    const objs = c.getActiveObjects();
    if (!objs?.length) return;

    // Release from ActiveSelection so obj.left/top are canvas-absolute
    c.discardActiveObject();

    objs.forEach(obj => {
      const w = obj.getScaledWidth();
      const h = obj.getScaledHeight();
      switch (direction) {
        case 'left':    obj.set({ left: 0 }); break;
        case 'centerH': obj.set({ left: (SLIDE_W - w) / 2 }); break;
        case 'right':   obj.set({ left: SLIDE_W - w }); break;
        case 'top':     obj.set({ top: 0 }); break;
        case 'centerV': obj.set({ top: (SLIDE_H - h) / 2 }); break;
        case 'bottom':  obj.set({ top: SLIDE_H - h }); break;
      }
      obj.setCoords();
    });

    // Restore selection
    if (objs.length === 1) {
      c.setActiveObject(objs[0]);
    } else {
      const { ActiveSelection } = await import('fabric');
      const sel = new ActiveSelection(objs, { canvas: c });
      c.setActiveObject(sel);
    }
    c.renderAll();
    onCanvasChange?.();
  }, [canvasRef, onCanvasChange]);

  const distributeObjects = useCallback(async (axis) => {
    const c = canvasRef.current?.getCanvas();
    if (!c) return;
    const objs = c.getActiveObjects();
    if (objs?.length < 3) return; // need 3+ to make distribute meaningful

    c.discardActiveObject();

    if (axis === 'h') {
      // Sort by left edge (canvas-absolute after discardActiveObject)
      const sorted = [...objs].sort((a, b) => a.left - b.left);
      const first = sorted[0];
      const last  = sorted[sorted.length - 1];
      const totalObjW = sorted.reduce((s, o) => s + o.getScaledWidth(), 0);
      const span = (last.left + last.getScaledWidth()) - first.left;
      const gap  = (span - totalObjW) / (sorted.length - 1);
      let cursor = first.left + first.getScaledWidth() + gap;
      sorted.slice(1, -1).forEach(obj => {
        obj.set({ left: cursor });
        obj.setCoords();
        cursor += obj.getScaledWidth() + gap;
      });
    } else {
      const sorted = [...objs].sort((a, b) => a.top - b.top);
      const first = sorted[0];
      const last  = sorted[sorted.length - 1];
      const totalObjH = sorted.reduce((s, o) => s + o.getScaledHeight(), 0);
      const span = (last.top + last.getScaledHeight()) - first.top;
      const gap  = (span - totalObjH) / (sorted.length - 1);
      let cursor = first.top + first.getScaledHeight() + gap;
      sorted.slice(1, -1).forEach(obj => {
        obj.set({ top: cursor });
        obj.setCoords();
        cursor += obj.getScaledHeight() + gap;
      });
    }

    const { ActiveSelection } = await import('fabric');
    const sel = new ActiveSelection(objs, { canvas: c });
    c.setActiveObject(sel);
    c.renderAll();
    onCanvasChange?.();
  }, [canvasRef, onCanvasChange]);

  const multiSelected = selectedObj?.type === 'activeSelection' || selectedObj?.type === 'ActiveSelection';
  const objCount = multiSelected
    ? (canvasRef.current?.getActiveObjects()?.length ?? 0)
    : (selectedObj ? 1 : 0);

  return (
    <div className="slides-props-panel">
      {/* Slide background — always shown */}
      <div className="slides-prop-group">
        <div className="slides-prop-label">Slide</div>
        <PropRow label="BG">
          <input
            type="color"
            className="slides-color-input"
            value={background || '#ffffff'}
            onChange={(e) => onBackgroundChange(e.target.value)}
          />
          <input
            type="text"
            className="slides-prop-input"
            value={background || '#ffffff'}
            onChange={(e) => onBackgroundChange(e.target.value)}
          />
        </PropRow>
      </div>

      {selectedObj && (
        <>
          {/* Position & Size */}
          <div className="slides-prop-group">
            <div className="slides-prop-label">Position & Size</div>
            <PropRow label="X">
              <input type="number" className="slides-prop-input" value={props.left} onChange={e => updateProp('left', e.target.value)} />
            </PropRow>
            <PropRow label="Y">
              <input type="number" className="slides-prop-input" value={props.top} onChange={e => updateProp('top', e.target.value)} />
            </PropRow>
            <PropRow label="W">
              <input type="number" className="slides-prop-input" value={props.width} onChange={e => updateProp('width', e.target.value)} />
            </PropRow>
            <PropRow label="H">
              <input type="number" className="slides-prop-input" value={props.height} onChange={e => updateProp('height', e.target.value)} />
            </PropRow>
            <PropRow label="Rot">
              <input type="number" className="slides-prop-input" value={props.angle} onChange={e => updateProp('angle', e.target.value)} />
            </PropRow>
          </div>

          {/* Align & Distribute */}
          <div className="slides-prop-group">
            <div className="slides-prop-label">Align to Slide</div>
            <div className="slides-align-row">
              <button className="slides-align-btn" title="Align left"    onClick={() => alignObjects('left')}>⬤←</button>
              <button className="slides-align-btn" title="Center horiz." onClick={() => alignObjects('centerH')}>↔</button>
              <button className="slides-align-btn" title="Align right"   onClick={() => alignObjects('right')}>→⬤</button>
              <button className="slides-align-btn" title="Align top"     onClick={() => alignObjects('top')}>⬤↑</button>
              <button className="slides-align-btn" title="Center vert."  onClick={() => alignObjects('centerV')}>↕</button>
              <button className="slides-align-btn" title="Align bottom"  onClick={() => alignObjects('bottom')}>↓⬤</button>
            </div>
            {objCount >= 3 && (
              <>
                <div className="slides-prop-label" style={{ marginTop: 6 }}>Distribute</div>
                <div className="slides-align-row">
                  <button className="slides-align-btn" style={{ flex: 1 }} title="Distribute horizontally" onClick={() => distributeObjects('h')}>
                    ⇐ ⇒
                  </button>
                  <button className="slides-align-btn" style={{ flex: 1 }} title="Distribute vertically" onClick={() => distributeObjects('v')}>
                    ⇑ ⇓
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Appearance */}
          <div className="slides-prop-group">
            <div className="slides-prop-label">Appearance</div>
            <PropRow label="Fill">
              <input type="color" className="slides-color-input" value={props.fill || '#000000'} onChange={e => updateProp('fill', e.target.value)} />
              <input type="text" className="slides-prop-input" value={props.fill} onChange={e => updateProp('fill', e.target.value)} />
            </PropRow>
            <PropRow label="Stroke">
              <input type="color" className="slides-color-input" value={props.stroke || '#000000'} onChange={e => updateProp('stroke', e.target.value)} />
              <input type="text" className="slides-prop-input" value={props.stroke} onChange={e => updateProp('stroke', e.target.value)} />
            </PropRow>
            <PropRow label="S.W.">
              <input type="number" className="slides-prop-input" value={props.strokeWidth} min={0} onChange={e => updateProp('strokeWidth', e.target.value)} />
            </PropRow>
            <PropRow label="Opacity">
              <input type="number" className="slides-prop-input" value={props.opacity} min={0} max={100} onChange={e => updateProp('opacity', e.target.value)} />
            </PropRow>
          </div>

          {/* Text-specific */}
          {isText && (
            <div className="slides-prop-group">
              <div className="slides-prop-label">Text</div>
              <PropRow label="Font">
                <select className="slides-prop-input" value={props.fontFamily} onChange={e => updateProp('fontFamily', e.target.value)}>
                  <optgroup label="Sans-serif">
                    <option value="DM Sans">DM Sans</option>
                    <option value="Inter">Inter</option>
                    <option value="Outfit">Outfit</option>
                    <option value="Montserrat">Montserrat</option>
                    <option value="Space Grotesk">Space Grotesk</option>
                    <option value="Poppins">Poppins</option>
                    <option value="Nunito">Nunito</option>
                    <option value="Raleway">Raleway</option>
                    <option value="Oswald">Oswald</option>
                  </optgroup>
                  <optgroup label="Serif">
                    <option value="Playfair Display">Playfair Display</option>
                    <option value="Lora">Lora</option>
                    <option value="Merriweather">Merriweather</option>
                  </optgroup>
                  <optgroup label="Monospace">
                    <option value="JetBrains Mono">JetBrains Mono</option>
                  </optgroup>
                </select>
              </PropRow>
              <PropRow label="Size">
                <input type="number" className="slides-prop-input" value={props.fontSize} min={8} max={200} onChange={e => updateProp('fontSize', e.target.value)} />
              </PropRow>
              <PropRow label="Weight">
                <select className="slides-prop-input" value={props.fontWeight} onChange={e => updateProp('fontWeight', e.target.value)}>
                  <option value="normal">Normal</option>
                  <option value="bold">Bold</option>
                </select>
              </PropRow>
              <PropRow label="Align">
                <select className="slides-prop-input" value={props.textAlign} onChange={e => updateProp('textAlign', e.target.value)}>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </PropRow>
            </div>
          )}

          {/* Entrance Animation */}
          <div className="slides-prop-group">
            <div className="slides-prop-label">Entrance Animation</div>
            <PropRow label="Type">
              <select
                className="slides-prop-input"
                value={animType}
                onChange={e => setAnimProp('type', e.target.value)}
              >
                <option value="none">None</option>
                <option value="fadeIn">Fade In</option>
                <option value="slideLeft">Slide from Left</option>
                <option value="slideRight">Slide from Right</option>
                <option value="slideUp">Slide from Bottom</option>
                <option value="scaleIn">Scale In</option>
                <option value="zoomIn">Zoom In</option>
              </select>
            </PropRow>
            {animType !== 'none' && (
              <>
                <PropRow label="Delay">
                  <input type="number" className="slides-prop-input"
                    value={animDelay} min={0} max={5} step={0.1}
                    onChange={e => setAnimProp('delay', parseFloat(e.target.value) || 0)} />
                </PropRow>
                <PropRow label="Duration">
                  <input type="number" className="slides-prop-input"
                    value={animDuration} min={0.1} max={3} step={0.1}
                    onChange={e => setAnimProp('duration', parseFloat(e.target.value) || 0.4)} />
                </PropRow>
              </>
            )}
          </div>

          {/* Rich object indicator */}
          {selectedObj.richObjectId && (
            <div className="slides-prop-group">
              <div className="slides-prop-label">Rich Object</div>
              <button
                className="slides-insert-btn"
                style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
                onClick={() => onEditRichObject?.(selectedObj)}
              >
                Edit Source
              </button>
              <div style={{ fontSize: 10, color: 'var(--color-dim)', marginTop: 4 }}>
                or double-click the object
              </div>
            </div>
          )}
        </>
      )}

      {!selectedObj && (
        <div className="slides-anim-guide">
          <div className="slides-prop-label" style={{ marginBottom: 10 }}>Animation Guide</div>

          <div className="slides-guide-section">
            <div className="slides-guide-title">How it works</div>
            <p>Objects with an entrance animation start <strong>hidden</strong> when you present. Each click or <kbd>Space</kbd> reveals the next one — lowest delay value first.</p>
            <p>Objects <em>without</em> an animation are always visible — use them for backgrounds, dividers, and static content.</p>
          </div>

          <div className="slides-guide-section">
            <div className="slides-guide-title">Animation types</div>
            {[
              ['fadeIn',     'Fades from invisible to full opacity'],
              ['slideLeft',  'Enters from left (+300px off-screen)'],
              ['slideRight', 'Enters from right (−300px off-screen)'],
              ['slideUp',    'Rises from below (+200px down)'],
              ['scaleIn',    'Grows from a point — great for badges'],
              ['zoomIn',     'Zooms in from 30% size — great for cards'],
            ].map(([name, desc]) => (
              <div key={name} className="slides-guide-anim-row">
                <code>{name}</code>
                <span>{desc}</span>
              </div>
            ))}
          </div>

          <div className="slides-guide-section">
            <div className="slides-guide-title">Timing</div>
            <p><strong>Delay</strong> — seconds before this object starts. Use 0.0, 0.2, 0.4 … to stagger a sequence.</p>
            <p><strong>Duration</strong> — length of the tween. 0.4s = snappy, 0.8–1.0s = cinematic.</p>
            <p>Objects at the <strong>same delay</strong> animate together on one click.</p>
          </div>

          <div className="slides-guide-section">
            <div className="slides-guide-title">Presenter controls</div>
            <div className="slides-guide-keys">
              <div><kbd>Space</kbd> / <kbd>→</kbd> Reveal next · advance slide</div>
              <div><kbd>←</kbd> Previous slide (shows all at once)</div>
              <div><kbd>Esc</kbd> Exit presentation</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
