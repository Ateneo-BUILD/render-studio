/**
 * AirQuality — standalone Metro Manila AQI tool.
 *
 * Shows a live PNG snapshot and lets users download animated GIFs
 * (EPA AQI and PHAQI/DENR) for any history window up to 72 hours.
 *
 * Server endpoints used (all public, no auth):
 *   GET /api/aqi/render-png?lat&lon&nearby  → PNG image
 *   GET /api/aqi/render-gif?...&hours=N     → animated GIF (EPA)
 *   GET /api/aqi/render-gif-phaqi?...&hours → animated GIF (PHAQI)
 */

import { useState, useEffect, useCallback } from 'react';
import { Wind, Download, RefreshCw, AlertTriangle } from '../../icons.jsx';

const LAT    = 14.5995;
const LON    = 120.9842;
const NEARBY = 50;
const CITY   = 'Metro Manila';

const HOUR_PRESETS = [6, 12, 24, 48, 72];

function PngPreview({ key: _k, url, loading, error }) {
  if (loading) {
    return (
      <div className="aq-preview-placeholder">
        <RefreshCw size={22} style={{ animation: 'spin 1.2s linear infinite', opacity: 0.5 }} />
        <span style={{ fontSize: 12, color: 'var(--color-dim)', marginTop: 8 }}>Rendering snapshot…</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className="aq-preview-placeholder">
        <AlertTriangle size={20} style={{ opacity: 0.5, color: '#f59e0b' }} />
        <span style={{ fontSize: 12, color: 'var(--color-dim)', marginTop: 8 }}>{error}</span>
      </div>
    );
  }
  if (!url) return null;
  return <img src={url} alt="Live AQI snapshot" className="aq-preview-img" />;
}

function GifButton({ label, gifUrl, filename, hours }) {
  const [state, setState] = useState('idle'); // idle | fetching | rendering

  const handleClick = useCallback(async () => {
    setState('fetching');
    try {
      const r = await fetch(gifUrl);
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
        throw new Error(err.error || `HTTP ${r.status}`);
      }
      setState('rendering');
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(`GIF render failed: ${e.message}`);
    } finally {
      setState('idle');
    }
  }, [gifUrl, filename]);

  const busy = state !== 'idle';
  const stateLabel = state === 'fetching' ? 'Fetching data…' : state === 'rendering' ? 'Rendering GIF…' : null;

  return (
    <button
      className="aq-gif-btn"
      onClick={handleClick}
      disabled={busy}
      title={`Download ${hours}h animated GIF — ${label}`}
    >
      {busy
        ? <RefreshCw size={13} style={{ animation: 'spin 1.2s linear infinite' }} />
        : <Download size={13} />
      }
      <span>{busy ? stateLabel : label}</span>
    </button>
  );
}

export default function AirQuality() {
  const [hours, setHours]         = useState(24);
  const [pngUrl, setPngUrl]       = useState(null);
  const [pngLoading, setPngLoading] = useState(true);
  const [pngError, setPngError]   = useState(null);
  const [pngKey, setPngKey]       = useState(0);

  const fetchPng = useCallback(async () => {
    setPngLoading(true);
    setPngError(null);
    try {
      const r = await fetch(`/api/aqi/render-png?lat=${LAT}&lon=${LON}&nearby=${NEARBY}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob();
      if (pngUrl) URL.revokeObjectURL(pngUrl);
      setPngUrl(URL.createObjectURL(blob));
      setPngKey(k => k + 1);
    } catch (e) {
      setPngError(`Snapshot failed: ${e.message}`);
    } finally {
      setPngLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { fetchPng(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const today = new Date().toISOString().slice(0, 10);
  const aqiGifUrl   = `/api/aqi/render-gif?lat=${LAT}&lon=${LON}&nearby=${NEARBY}&hours=${hours}`;
  const phaqiGifUrl = `/api/aqi/render-gif-phaqi?lat=${LAT}&lon=${LON}&nearby=${NEARBY}&hours=${hours}`;

  return (
    <div className="aq-wrap">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="aq-header">
        <Wind size={18} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
        <div>
          <h2 className="aq-title">Air Quality — {CITY}</h2>
          <p className="aq-subtitle">
            Clarity PM2.5 sensors · Breathe Metro Manila · Panahon wind data
          </p>
        </div>
        <button
          className="aq-refresh-btn"
          onClick={fetchPng}
          disabled={pngLoading}
          title="Refresh live snapshot"
        >
          <RefreshCw size={13} style={pngLoading ? { animation: 'spin 1.2s linear infinite' } : undefined} />
          Refresh
        </button>
      </div>

      {/* ── Live snapshot ──────────────────────────────────────────────── */}
      <div className="aq-preview-wrap">
        <PngPreview key={pngKey} url={pngUrl} loading={pngLoading} error={pngError} />
      </div>

      {/* ── GIF export controls ────────────────────────────────────────── */}
      <div className="aq-controls">
        <div className="aq-controls-row">
          <span className="aq-controls-label">History window</span>
          <div className="aq-hour-presets">
            {HOUR_PRESETS.map(h => (
              <button
                key={h}
                className={`aq-hour-chip${hours === h ? ' active' : ''}`}
                onClick={() => setHours(h)}
              >
                {h}h
              </button>
            ))}
            <input
              type="number"
              className="aq-hour-input"
              min={1}
              max={72}
              value={hours}
              onChange={e => setHours(Math.min(72, Math.max(1, parseInt(e.target.value) || 24)))}
              title="Custom hours (1–72)"
            />
          </div>
        </div>

        <div className="aq-gif-row">
          <GifButton
            label={`EPA AQI  ·  ${hours}h`}
            gifUrl={aqiGifUrl}
            filename={`aqi-metro-manila-${hours}h-${today}.gif`}
            hours={hours}
          />
          <GifButton
            label={`PHAQI (DENR)  ·  ${hours}h`}
            gifUrl={phaqiGifUrl}
            filename={`phaqi-metro-manila-${hours}h-${today}.gif`}
            hours={hours}
          />
        </div>

        <p className="aq-legend">
          <strong>EPA AQI</strong> — US standard (0–500). Uses Clarity PM2.5 readings.<br />
          <strong>PHAQI</strong> — Philippine standard per DENR DAO 2000-81. Same PM2.5 data, local breakpoints.<br />
          Wind direction badge sourced from the nearest Panahon Observatory station.
        </p>
      </div>
    </div>
  );
}
