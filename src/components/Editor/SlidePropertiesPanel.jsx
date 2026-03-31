/**
 * SlidePropertiesPanel — edit selected object properties + slide background.
 */

import { useState, useEffect, useCallback, useReducer } from 'react';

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
                  <option value="Helvetica">Helvetica</option>
                  <option value="Arial">Arial</option>
                  <option value="Georgia">Georgia</option>
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Courier New">Courier New</option>
                  <option value="Verdana">Verdana</option>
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
        <div style={{ fontSize: 11, color: 'var(--color-dim)', marginTop: 12 }}>
          Select an object to edit its properties
        </div>
      )}
    </div>
  );
}
