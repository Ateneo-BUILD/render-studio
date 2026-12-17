/**
 * InfographicPropertiesPanel — right-side properties panel.
 * Shows type-specific fields for the selected element, or canvas settings.
 */

import { useCallback, useState } from 'react';
import { RefreshCw } from '../../icons.jsx';
import ColorPicker from '../common/ColorPicker.jsx';

const MAPS = ['world', 'asia', 'philippines', 'asean', 'europe'];

const SCALES = [
  { value: 'blues',   label: 'Blues' },
  { value: 'reds',    label: 'Reds' },
  { value: 'greens',  label: 'Greens' },
  { value: 'oranges', label: 'Oranges' },
  { value: 'purples', label: 'Purples' },
  { value: 'viridis', label: 'Viridis' },
  { value: 'plasma',  label: 'Plasma' },
  { value: 'custom',  label: 'Custom range' },
];

// ── World Bank indicator presets ─────────────────────────────────────────────
const WB_INDICATORS = [
  { label: 'GDP (current USD)',         code: 'NY.GDP.MKTP.CD',   unit: 'USD',   transform: 'billions' },
  { label: 'Population',                code: 'SP.POP.TOTL',      unit: '',      transform: 'millions' },
  { label: 'GDP per capita (USD)',       code: 'NY.GDP.PCAP.CD',   unit: 'USD',   transform: '' },
  { label: 'Military spending (% GDP)', code: 'MS.MIL.XPND.GD.ZS',unit: '% GDP', transform: '' },
  { label: 'Internet users (%)',         code: 'IT.NET.USER.ZS',   unit: '%',     transform: '' },
  { label: 'Life expectancy (years)',    code: 'SP.DYN.LE00.IN',   unit: 'yrs',   transform: '' },
  { label: 'CO₂ emissions (Mt)',         code: 'EN.ATM.CO2E.KT',   unit: 'Mt',    transform: 'thousands' },
  { label: 'Trade (% GDP)',              code: 'NE.TRD.GNFS.ZS',   unit: '%',     transform: '' },
  { label: 'Forest area (%)',            code: 'AG.LND.FRST.ZS',   unit: '%',     transform: '' },
  { label: 'Unemployment (%)',           code: 'SL.UEM.TOTL.ZS',   unit: '%',     transform: '' },
];

// ── Clarity API presets (Breathe Metro Manila) ───────────────────────────────
const CLARITY_METRICS = [
  { label: 'PM2.5 (µg/m³)',  metric: 'pm2.5ConcMassAQandMet' },
  { label: 'PM10 (µg/m³)',   metric: 'pm10ConcMassAQandMet' },
  { label: 'NO₂ (µg/m³)',    metric: 'no2Conc' },
  { label: 'O₃ (µg/m³)',     metric: 'o3Conc' },
  { label: 'AQI',            metric: 'aqiUS' },
];

function Field({ label, children }) {
  return (
    <div className="ig-prop-field">
      <label className="ig-prop-label">{label}</label>
      {children}
    </div>
  );
}

function TextInput({ value, onChange, type = 'text', min, max, step }) {
  return (
    <input
      className="ig-prop-input"
      type={type} value={value ?? ''}
      min={min} max={max} step={step}
      onChange={e => onChange(type === 'number' ? Number(e.target.value) : e.target.value)}
    />
  );
}

function ColorInput({ value, onChange }) {
  return <ColorPicker value={value} onChange={onChange} />;
}

// Fetch Breathe Metro Manila data (Clarity sensors via bmm-api)
// Returns { sensorName: pm25Value } — keyed by sensor name for chart use
// or chart rows: [{ label, value, color }]
async function fetchBreathe(metric) {
  const BMM_API = 'https://api.breathemetromanila.org';
  // Hit /aqi/all endpoint (returns all current sensor readings)
  // Falls back to individual nearest readings if /all not available
  const endpoints = [
    `${BMM_API}/aqi/all`,
    `${BMM_API}/v1/aqi/all`,
  ];
  let data = null;
  for (const url of endpoints) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (r.ok) { data = await r.json(); break; }
    } catch {}
  }
  if (!data) throw new Error('Breathe API unavailable. Check https://api.breathemetromanila.org');

  // Normalize response: expect array of { sensor_name, pm25, aqi, lat, lon }
  const sensors = Array.isArray(data) ? data : (data.sensors || data.data || []);
  const field = metric === 'aqi' ? 'aqi' : 'pm25';
  return sensors
    .filter(s => s[field] != null)
    .map(s => ({ label: s.sensor_name || s.name || s.ds_id, value: Math.round(s[field] * 10) / 10 }));
}

// Fetch Panahon weather data (Manila Observatory)
async function fetchPanahon(metric) {
  const PANAHON_BASE = 'https://panahon.observatory.ph';
  const endpoints = [
    `${PANAHON_BASE}/data/api/v1/observations/latest`,
    `${PANAHON_BASE}/api/observations/latest`,
    `${PANAHON_BASE}/observations/latest`,
  ];
  let data = null;
  for (const url of endpoints) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (r.ok) { data = await r.json(); break; }
    } catch {}
  }
  if (!data) throw new Error('Panahon API unavailable');
  const stations = Array.isArray(data) ? data : (data.stations || data.data || []);
  const fieldMap = {
    temp: s => s.obs?.temp ?? s.temperature,
    rain: s => s.obs?.rain_accum ?? s.rainfall ?? s.rain_24h_mm,
    wind: s => s.obs?.wspd ?? s.wind_speed,
  };
  const field = fieldMap[metric] || fieldMap.temp;
  return stations
    .filter(s => field(s) != null)
    .map(s => ({ label: s.name || s.id, value: Math.round(field(s) * 10) / 10 }));
}

// Fetch World Bank data for a set of ISO codes
async function fetchWorldBank(indicator, isoList, year) {
  const codes = isoList.join(';');
  const url = `https://api.worldbank.org/v2/country/${codes}/indicator/${indicator}?format=json&per_page=100&date=${year}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('World Bank API error');
  const [, data] = await res.json();
  const result = {};
  (data || []).forEach(row => {
    if (row.value != null) result[row.countryiso3code?.slice(0,2) || row.country?.id] = row.value;
  });
  return result;
}

// ── Data Source Panel ─────────────────────────────────────────────────────────
function DataSourcePanel({ el, onUpdateData }) {
  const [loading, setLoading] = useState(false);
  const [status,  setStatus]  = useState('');
  const ds = el.data.dataSource || {};

  const patch = (key, val) => onUpdateData({ dataSource: { ...ds, [key]: val } });

  const handleFetch = async () => {
    setLoading(true);
    setStatus('');
    try {
      if (ds.type === 'breathe') {
        const rows = await fetchBreathe(ds.metric || 'pm25');
        if (!rows.length) throw new Error('No sensor data returned');
        // For chart elements: set data.data rows
        // For map elements: skip (per-sensor data doesn't map to ISO codes)
        onUpdateData({ data: rows.map((r, i) => ({
          ...r, color: ['#ef4444','#f97316','#fbbf24','#4ade80','#60a5fa','#818cf8'][i % 6],
        })) });
        setStatus(`✓ Loaded ${rows.length} Breathe MMa sensors (${ds.metric || 'PM2.5'})`);
      } else if (ds.type === 'panahon') {
        const rows = await fetchPanahon(ds.metric || 'temp');
        if (!rows.length) throw new Error('No station data returned');
        onUpdateData({ data: rows.map((r, i) => ({
          ...r, color: ['#2563eb','#06b6d4','#0891b2','#0ea5e9','#22c55e','#f59e0b'][i % 6],
        })) });
        setStatus(`✓ Loaded ${rows.length} weather stations (${ds.metric || 'temp'})`);
      } else if (ds.type === 'worldbank') {
        const year = ds.year || new Date().getFullYear() - 2;
        // Collect ISO codes from current values or use a broad default
        const isoList = Object.keys(el.data.values || {});
        if (isoList.length === 0) throw new Error('Add ISO codes to the values table first, then refresh.');
        const raw = await fetchWorldBank(ds.indicator, isoList, year);
        const transform = WB_INDICATORS.find(i => i.code === ds.indicator)?.transform;
        const values = {};
        Object.entries(raw).forEach(([k, v]) => {
          values[k] = transform === 'billions'   ? Math.round(v / 1e9 * 10) / 10
                    : transform === 'millions'   ? Math.round(v / 1e6 * 10) / 10
                    : transform === 'thousands'  ? Math.round(v / 1e3 * 10) / 10
                    : typeof v === 'number'      ? Math.round(v * 100) / 100
                    : v;
        });
        onUpdateData({ values });
        setStatus(`✓ Loaded ${Object.keys(values).length} countries from World Bank (${year})`);
      } else if (ds.type === 'custom') {
        const res = await fetch(ds.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        // Expect { "ISO": value } or [{"code":"ISO","value":N}]
        const values = Array.isArray(json)
          ? Object.fromEntries(json.map(r => [r.code || r.iso || r.id, r.value || r.val]))
          : json;
        onUpdateData({ values });
        setStatus(`✓ Loaded ${Object.keys(values).length} entries`);
      }
    } catch (e) {
      setStatus(`✗ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const indicator = WB_INDICATORS.find(i => i.code === ds.indicator);

  return (
    <div className="ig-prop-section">
      <div className="ig-prop-section-title">Data Source</div>

      <Field label="Source type">
        <select className="ig-prop-input"
                value={ds.type || 'manual'}
                onChange={e => patch('type', e.target.value)}>
          <option value="manual">Manual (edit values below)</option>
          <option value="worldbank">World Bank</option>
          <option value="breathe">Breathe Metro Manila (Clarity)</option>
          <option value="panahon">Manila Observatory Panahon</option>
          <option value="custom">Custom URL (JSON)</option>
        </select>
      </Field>

      {ds.type === 'worldbank' && (
        <>
          <Field label="Indicator">
            <select className="ig-prop-input"
                    value={ds.indicator || ''}
                    onChange={e => {
                      const found = WB_INDICATORS.find(i => i.code === e.target.value);
                      patch('indicator', e.target.value);
                      if (found) onUpdateData({ unit: found.unit, dataSource: { ...ds, indicator: e.target.value } });
                    }}>
              <option value="">— select —</option>
              {WB_INDICATORS.map(i => <option key={i.code} value={i.code}>{i.label}</option>)}
            </select>
          </Field>
          <Field label="Year">
            <TextInput type="number" value={ds.year || new Date().getFullYear() - 2}
                       min={1960} max={new Date().getFullYear()}
                       onChange={v => patch('year', v)} />
          </Field>
        </>
      )}

      {ds.type === 'breathe' && (
        <Field label="Metric">
          <select className="ig-prop-input"
                  value={ds.metric || 'pm25'}
                  onChange={e => patch('metric', e.target.value)}>
            <option value="pm25">PM2.5 (µg/m³)</option>
            <option value="aqi">AQI (US EPA)</option>
          </select>
        </Field>
      )}

      {ds.type === 'panahon' && (
        <Field label="Measurement">
          <select className="ig-prop-input"
                  value={ds.metric || 'temp'}
                  onChange={e => patch('metric', e.target.value)}>
            <option value="temp">Temperature (°C)</option>
            <option value="rain">24h Rainfall (mm)</option>
            <option value="wind">Wind Speed (m/s)</option>
          </select>
        </Field>
      )}

      {ds.type === 'custom' && (
        <Field label="URL (returns JSON)">
          <input className="ig-prop-input" type="url" value={ds.url || ''}
                 placeholder="https://…"
                 onChange={e => patch('url', e.target.value)} />
        </Field>
      )}

      {ds.type && ds.type !== 'manual' && (
        <>
          <button className="ig-fetch-btn" onClick={handleFetch} disabled={loading}>
            <RefreshCw size={10} />
            {loading ? 'Fetching…' : 'Refresh data'}
          </button>
          {status && <div className="ig-fetch-status">{status}</div>}
        </>
      )}
    </div>
  );
}

// ── Values Table ──────────────────────────────────────────────────────────────
function ValuesTable({ values, onChange }) {
  const entries = Object.entries(values || {});

  const setCode  = (old, newCode) => {
    const next = { ...values };
    const val  = next[old];
    delete next[old];
    next[newCode] = val;
    onChange(next);
  };

  const setVal = (code, val) => onChange({ ...values, [code]: Number(val) });
  const remove = (code)      => { const n = { ...values }; delete n[code]; onChange(n); };
  const add    = ()          => onChange({ ...values, '': 0 });

  return (
    <div>
      <div style={{ maxHeight: 160, overflowY: 'auto' }}>
        {entries.map(([code, val]) => (
          <div key={code} style={{ display: 'flex', gap: 4, marginBottom: 3 }}>
            <input className="ig-prop-input" value={code} style={{ width: 50 }}
                   onChange={e => setCode(code, e.target.value)} />
            <input className="ig-prop-input" type="number" value={val} style={{ flex: 1 }}
                   onChange={e => setVal(code, e.target.value)} />
            <button className="ig-icon-btn" onClick={() => remove(code)}>✕</button>
          </div>
        ))}
      </div>
      <button className="ig-add-row-btn" onClick={add}>+ Add row</button>
    </div>
  );
}

// ── Chart data table ──────────────────────────────────────────────────────────
function ChartDataTable({ rows, onChange }) {
  const setLabel = (i, v) => { const n=[...rows]; n[i]={...n[i],label:v}; onChange(n); };
  const setValue = (i, v) => { const n=[...rows]; n[i]={...n[i],value:Number(v)}; onChange(n); };
  const setColor = (i, v) => { const n=[...rows]; n[i]={...n[i],color:v}; onChange(n); };
  const remove   = (i)    => onChange(rows.filter((_,j)=>j!==i));
  const add      = ()     => onChange([...rows, { label: 'Label', value: 0, color: '#38bdf8' }]);

  return (
    <div>
      <div style={{ maxHeight: 180, overflowY: 'auto' }}>
        {rows.map((row, i) => (
          <div key={i} style={{ display: 'flex', gap: 3, marginBottom: 3, alignItems: 'center' }}>
            <input className="ig-prop-input" value={row.label}
                   style={{ flex: 2 }} onChange={e => setLabel(i, e.target.value)} />
            <input className="ig-prop-input" type="number" value={row.value}
                   style={{ flex: 1 }} onChange={e => setValue(i, e.target.value)} />
            <input type="color" value={row.color || '#38bdf8'}
                   className="ig-prop-color-swatch"
                   onChange={e => setColor(i, e.target.value)} />
            <button className="ig-icon-btn" onClick={() => remove(i)}>✕</button>
          </div>
        ))}
      </div>
      <button className="ig-add-row-btn" onClick={add}>+ Add row</button>
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export default function InfographicPropertiesPanel({ doc, selectedElement, onUpdateElement, onUpdateCanvas }) {
  const updateData = useCallback((patch) => {
    if (!selectedElement) return;
    onUpdateElement(selectedElement.id, { data: { ...selectedElement.data, ...patch } });
  }, [selectedElement, onUpdateElement]);

  const el = selectedElement;

  return (
    <div className="ig-props-panel">
      {!el ? (
        // Canvas properties
        <>
          <div className="ig-prop-section-title" style={{ padding: '10px 12px 4px' }}>Canvas</div>
          <div className="ig-prop-section">
            <Field label="Title">
              <TextInput value={doc.title} onChange={v => onUpdateCanvas({ title: v })} />
            </Field>
            <Field label="Platform preset">
              <select className="ig-prop-input"
                      value={`${doc.width}x${doc.height}`}
                      onChange={e => {
                        const [w, h] = e.target.value.split('x').map(Number);
                        onUpdateCanvas({ width: w, height: h });
                      }}>
                <option value="1200x630">LinkedIn / Facebook Post (1200×630)</option>
                <option value="1200x675">Twitter / X Card (1200×675)</option>
                <option value="1080x1080">Square Post (1080×1080)</option>
                <option value="1080x1920">Facebook / IG Story (1080×1920)</option>
                <option value="1200x628">Open Graph (1200×628)</option>
                <option value="custom">Custom…</option>
              </select>
            </Field>
            <Field label="Background">
              <ColorInput value={doc.background} onChange={v => onUpdateCanvas({ background: v })} />
            </Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <Field label="Width (px)">
                <TextInput type="number" value={doc.width} min={400} max={3840}
                           onChange={v => onUpdateCanvas({ width: v })} />
              </Field>
              <Field label="Height (px)">
                <TextInput type="number" value={doc.height} min={300} max={2160}
                           onChange={v => onUpdateCanvas({ height: v })} />
              </Field>
            </div>
          </div>
        </>
      ) : el.type === 'map' ? (
        <>
          <div className="ig-prop-section-title" style={{ padding: '10px 12px 4px' }}>Map</div>
          <div className="ig-prop-section">
            <Field label="Map">
              <select className="ig-prop-input" value={el.data.map || 'world'}
                      onChange={e => updateData({ map: e.target.value })}>
                {MAPS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Color scale">
              <select className="ig-prop-input" value={el.data.colorScale || 'blues'}
                      onChange={e => updateData({ colorScale: e.target.value })}>
                {SCALES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            {el.data.colorScale === 'custom' && (
              <>
                <Field label="Min color">
                  <ColorInput value={el.data.colorRange?.[0] || '#c6e8ff'}
                              onChange={v => updateData({ colorRange: [v, el.data.colorRange?.[1] || '#08306b'] })} />
                </Field>
                <Field label="Max color">
                  <ColorInput value={el.data.colorRange?.[1] || '#08306b'}
                              onChange={v => updateData({ colorRange: [el.data.colorRange?.[0] || '#c6e8ff', v] })} />
                </Field>
              </>
            )}
            <Field label="Null color">
              <ColorInput value={el.data.nullColor || '#334155'}
                          onChange={v => updateData({ nullColor: v })} />
            </Field>
            <Field label="Unit label">
              <TextInput value={el.data.unit || ''} onChange={v => updateData({ unit: v })} />
            </Field>
          </div>

          <DataSourcePanel el={el} onUpdateData={updateData} />

          <div className="ig-prop-section">
            <div className="ig-prop-section-title">Values (ISO → number)</div>
            <ValuesTable values={el.data.values || {}}
                         onChange={v => updateData({ values: v })} />
          </div>
        </>
      ) : el.type === 'chart' ? (
        <>
          <div className="ig-prop-section-title" style={{ padding: '10px 12px 4px' }}>Bar Chart</div>
          <div className="ig-prop-section">
            <Field label="Title">
              <TextInput value={el.data.title || ''} onChange={v => updateData({ title: v })} />
            </Field>
            <Field label="Bar color (default)">
              <ColorInput value={el.data.barColor || '#38bdf8'}
                          onChange={v => updateData({ barColor: v })} />
            </Field>
            <Field label="Label color">
              <ColorInput value={el.data.labelColor || '#94a3b8'}
                          onChange={v => updateData({ labelColor: v })} />
            </Field>
          </div>
          <div className="ig-prop-section">
            <div className="ig-prop-section-title">Data rows</div>
            <ChartDataTable rows={el.data.data || []}
                            onChange={rows => updateData({ data: rows })} />
          </div>
        </>
      ) : el.type === 'text' ? (
        <>
          <div className="ig-prop-section-title" style={{ padding: '10px 12px 4px' }}>Text</div>
          <div className="ig-prop-section">
            <Field label="Content">
              <textarea className="ig-prop-input ig-prop-textarea"
                        value={el.data.content || ''}
                        onChange={e => updateData({ content: e.target.value })} />
            </Field>
            <Field label="Font">
              <select className="ig-prop-input" value={el.data.fontFamily || 'DM Sans'}
                      onChange={e => updateData({ fontFamily: e.target.value })}>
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
            </Field>
            <Field label="Font size">
              <TextInput type="number" value={el.data.fontSize || 24} min={8} max={120}
                         onChange={v => updateData({ fontSize: v })} />
            </Field>
            <Field label="Font weight">
              <select className="ig-prop-input" value={el.data.fontWeight || '700'}
                      onChange={e => updateData({ fontWeight: e.target.value })}>
                <option value="400">Regular</option>
                <option value="500">Medium</option>
                <option value="600">Semibold</option>
                <option value="700">Bold</option>
                <option value="800">Extrabold</option>
              </select>
            </Field>
            <Field label="Color">
              <ColorInput value={el.data.color || '#f8fafc'}
                          onChange={v => updateData({ color: v })} />
            </Field>
            <Field label="Align">
              <select className="ig-prop-input" value={el.data.align || 'left'}
                      onChange={e => updateData({ align: e.target.value })}>
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </Field>
            <Field label="Vertical">
              <select className="ig-prop-input" value={el.data.verticalAlign || 'top'}
                      onChange={e => updateData({ verticalAlign: e.target.value })}>
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
            </Field>
          </div>
        </>
      ) : el.type === 'legend' ? (
        <>
          <div className="ig-prop-section-title" style={{ padding: '10px 12px 4px' }}>Legend</div>
          <div className="ig-prop-section">
            <Field label="Style">
              <select className="ig-prop-input" value={el.data.style || 'gradient'}
                      onChange={e => updateData({ style: e.target.value })}>
                <option value="gradient">Gradient bar</option>
                <option value="swatches">Color swatches</option>
              </select>
            </Field>
            <Field label="Title">
              <TextInput value={el.data.title || ''} onChange={v => updateData({ title: v })} />
            </Field>
            {el.data.style !== 'swatches' && (
              <>
                <Field label="Min color">
                  <ColorInput value={el.data.colorRange?.[0] || '#c6e8ff'}
                              onChange={v => updateData({ colorRange: [v, el.data.colorRange?.[1] || '#08306b'] })} />
                </Field>
                <Field label="Max color">
                  <ColorInput value={el.data.colorRange?.[1] || '#08306b'}
                              onChange={v => updateData({ colorRange: [el.data.colorRange?.[0] || '#c6e8ff', v] })} />
                </Field>
                <Field label="Min label">
                  <TextInput value={el.data.minLabel || ''} onChange={v => updateData({ minLabel: v })} />
                </Field>
                <Field label="Max label">
                  <TextInput value={el.data.maxLabel || ''} onChange={v => updateData({ maxLabel: v })} />
                </Field>
              </>
            )}
            <Field label="Label color">
              <ColorInput value={el.data.labelColor || '#94a3b8'}
                          onChange={v => updateData({ labelColor: v })} />
            </Field>
          </div>
        </>
      ) : null}

      {/* Position/size for all selected elements */}
      {el && (
        <div className="ig-prop-section">
          <div className="ig-prop-section-title">Position & Size</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {['x','y','w','h'].map(k => (
              <Field key={k} label={k.toUpperCase()}>
                <TextInput type="number" value={el[k]} min={0}
                           onChange={v => onUpdateElement(el.id, { [k]: v })} />
              </Field>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
