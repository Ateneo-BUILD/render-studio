/**
 * SlideEditorToolbar — object insertion, undo/redo, present button.
 */

import { useCallback, useState } from 'react';
import {
  Type, Square, Circle, Triangle, Minus,
  GitBranch, BarChart2, QrCode, ImageIcon,
  Undo2, Redo2, Play, Grid3x3,
} from '../../icons.jsx';
import RichObjectEditor from './RichObjectEditor.jsx';
import useStore from '../../store/index.js';
import * as api from '../../api.js';

function nanoid() {
  return Math.random().toString(36).slice(2, 10);
}

export default function SlideEditorToolbar({
  canvasRef, activeSlide, isDirty,
  onUndo, onRedo, onPresent, onCanvasChange,
  doc, activeIdx, commitDoc,
  snapToGrid, onSnapToggle, gridSize, onGridSizeChange,
}) {
  const [insertType, setInsertType] = useState(null); // 'mermaid' | 'chart' | 'qr' | null

  const projectFiles    = useStore(s => s.projectFiles);
  const activeProjectId = useStore(s => s.activeProjectId);

  const chartFiles = projectFiles
    .filter(f => f.name.endsWith('.chart'))
    .map(f => f.name);

  const loadChartFile = useCallback(async (filename) => {
    const result = await api.readFile(activeProjectId, filename);
    return typeof result === 'string' ? result : JSON.stringify(result, null, 2);
  }, [activeProjectId]);

  const addObject = useCallback((type) => {
    const c = canvasRef.current;
    if (!c) return;

    // Dynamic import of fabric for object creation
    import('fabric').then((fabric) => {
      let obj;
      switch (type) {
        case 'text':
          obj = new fabric.Textbox('Double-click to edit', {
            left: 200, top: 200, width: 600,
            fontSize: 48, fill: '#0f172a', fontFamily: 'DM Sans',
          });
          break;
        case 'rect':
          obj = new fabric.Rect({
            left: 300, top: 300, width: 400, height: 250,
            fill: '#2563eb', rx: 8, ry: 8,
          });
          break;
        case 'circle':
          obj = new fabric.Circle({
            left: 500, top: 300, radius: 120, fill: '#06b6d4',
          });
          break;
        case 'triangle':
          obj = new fabric.Triangle({
            left: 500, top: 300, width: 250, height: 220, fill: '#f59e0b',
          });
          break;
        case 'line':
          obj = new fabric.Line([200, 500, 800, 500], {
            stroke: '#e2e8f0', strokeWidth: 4,
          });
          break;
        default:
          return;
      }
      c.add(obj);
    });
  }, [canvasRef]);

  const addImage = useCallback(() => {
    const url = prompt('Image URL:');
    if (!url) return;
    import('fabric').then((fabric) => {
      fabric.FabricImage.fromURL(url, { crossOrigin: 'anonymous' }).then((img) => {
        // Scale to fit within slide
        const maxW = 800, maxH = 600;
        if (img.width > maxW || img.height > maxH) {
          const scale = Math.min(maxW / img.width, maxH / img.height);
          img.scale(scale);
        }
        img.set({ left: 200, top: 200 });
        canvasRef.current?.add(img);
      }).catch(() => alert('Failed to load image'));
    });
  }, [canvasRef]);

  // Rich object insertion (Mermaid, Chart, QR) — opens modal
  const handleRichInsert = useCallback((source, svgDataUrl, type) => {
    if (!svgDataUrl) return;
    import('fabric').then((fabric) => {
      fabric.FabricImage.fromURL(svgDataUrl).then((img) => {
        const id = nanoid();
        // Scale to reasonable size
        const maxW = 800, maxH = 600;
        if (img.width > maxW || img.height > maxH) {
          const scale = Math.min(maxW / img.width, maxH / img.height);
          img.scale(scale);
        }
        img.set({ left: 200, top: 200, richObjectId: id });
        canvasRef.current?.add(img);

        // Store rich object source
        const newDoc = { ...doc };
        const slides = [...newDoc.slides];
        const slide = { ...slides[activeIdx] };
        slide.richObjects = [...(slide.richObjects || []), {
          fabricObjectId: id, type, source,
        }];
        slides[activeIdx] = slide;
        newDoc.slides = slides;
        commitDoc(newDoc);
      });
    });
    setInsertType(null);
  }, [canvasRef, doc, activeIdx, commitDoc]);

  return (
    <>
      <div className="slides-toolbar">
        <div className="slides-toolbar-left">
          <span className="editor-type-badge slides">SLIDES</span>
          <span className={`editor-save-indicator ${isDirty ? 'dirty' : 'clean'}`}>
            {isDirty ? '● unsaved' : '✓ saved'}
          </span>
        </div>

        <div className="slides-insert-group">
          <button className="slides-insert-btn" onClick={() => addObject('text')} title="Add text">
            <Type size={13} /> Text
          </button>
          <button className="slides-insert-btn" onClick={() => addObject('rect')} title="Add rectangle">
            <Square size={13} />
          </button>
          <button className="slides-insert-btn" onClick={() => addObject('circle')} title="Add circle">
            <Circle size={13} />
          </button>
          <button className="slides-insert-btn" onClick={() => addObject('triangle')} title="Add triangle">
            <Triangle size={13} />
          </button>
          <button className="slides-insert-btn" onClick={() => addObject('line')} title="Add line">
            <Minus size={13} />
          </button>

          <span className="slides-toolbar-sep" />

          <button className="slides-insert-btn" onClick={() => setInsertType('mermaid')} title="Add Mermaid diagram">
            <GitBranch size={13} /> Mermaid
          </button>
          <button className="slides-insert-btn" onClick={() => setInsertType('chart')} title="Add chart">
            <BarChart2 size={13} /> Chart
          </button>
          <button className="slides-insert-btn" onClick={() => setInsertType('qr')} title="Add QR code">
            <QrCode size={13} /> QR
          </button>
          <button className="slides-insert-btn" onClick={addImage} title="Add image from URL">
            <ImageIcon size={13} /> Image
          </button>

          <span className="slides-toolbar-sep" />

          <button
            className={`slides-insert-btn${snapToGrid ? ' active' : ''}`}
            onClick={onSnapToggle}
            title="Toggle snap-to-grid"
          >
            <Grid3x3 size={13} /> Snap
          </button>
          {snapToGrid && (
            <select
              className="slides-prop-input"
              style={{ height: 24, padding: '0 4px', fontSize: 11 }}
              value={gridSize}
              onChange={e => onGridSizeChange(Number(e.target.value))}
              title="Grid size (px)"
            >
              <option value={20}>20px</option>
              <option value={40}>40px</option>
              <option value={80}>80px</option>
              <option value={120}>120px</option>
              <option value={240}>240px</option>
            </select>
          )}
        </div>

        <div className="slides-toolbar-right">
          <button className="slides-insert-btn" onClick={onUndo} title="Undo (⌘Z)">
            <Undo2 size={13} />
          </button>
          <button className="slides-insert-btn" onClick={onRedo} title="Redo (⌘⇧Z)">
            <Redo2 size={13} />
          </button>
          <span className="slides-toolbar-sep" />
          <button className="slides-insert-btn present" onClick={onPresent} title="Present (fullscreen)">
            <Play size={13} /> Present
          </button>
        </div>
      </div>

      {insertType && (
        <RichObjectEditor
          type={insertType}
          source=""
          isInsert
          chartFiles={insertType === 'chart' ? chartFiles : undefined}
          onLoadFile={insertType === 'chart' ? loadChartFile : undefined}
          onApply={(source, svgDataUrl) => handleRichInsert(source, svgDataUrl, insertType)}
          onClose={() => setInsertType(null)}
        />
      )}
    </>
  );
}
