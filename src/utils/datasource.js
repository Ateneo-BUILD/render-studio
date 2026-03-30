/**
 * Datasource utilities — CSV parsing and column-mapping helpers.
 *
 * Datasource file format (.datasource):
 * {
 *   version: 1,
 *   name: string,
 *   sourceType: 'csv' | 'sheets' | 'api',
 *   sourceRef: string,   // original filename, sheet URL, or API URL
 *   columns: string[],
 *   rows: (string|number)[][],
 *   updatedAt: ISO string,
 * }
 */

// ── CSV parser ──────────────────────────────────────────────────────────────

/**
 * Parse CSV text → { columns, rows }
 * Handles quoted fields, commas inside quotes, and TSV (auto-detects delimiter).
 */
export function parseCSV(text) {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return { columns: [], rows: [] };

  // Auto-detect delimiter: tab vs comma
  const firstLine = normalized.split('\n')[0];
  const delim = firstLine.includes('\t') ? '\t' : ',';

  const parseRow = (line) => {
    const fields = [];
    let i = 0;
    while (i <= line.length) {
      if (i === line.length) { fields.push(''); break; }
      if (line[i] === '"') {
        let field = '';
        i++;
        while (i < line.length) {
          if (line[i] === '"' && line[i + 1] === '"') { field += '"'; i += 2; }
          else if (line[i] === '"') { i++; break; }
          else { field += line[i++]; }
        }
        fields.push(field.trim());
        if (line[i] === delim) i++;
      } else {
        const end = line.indexOf(delim, i);
        if (end === -1) { fields.push(line.slice(i).trim()); break; }
        fields.push(line.slice(i, end).trim());
        i = end + 1;
      }
    }
    return fields;
  };

  const lines = normalized.split('\n').filter(l => l.trim());
  const columns = parseRow(lines[0]);

  const rows = lines.slice(1).map(line => {
    const fields = parseRow(line);
    return columns.map((_, ci) => {
      const val = fields[ci] ?? '';
      const num = Number(val.replace(/,/g, '')); // strip thousands separators
      return val !== '' && !isNaN(num) ? num : val;
    });
  }).filter(row => row.some(v => v !== ''));

  return { columns, rows };
}

// ── Datasource creation ─────────────────────────────────────────────────────

export function createDatasource(name, sourceType, sourceRef, columns, rows) {
  return {
    version: 1,
    name,
    sourceType,
    sourceRef,
    columns,
    rows,
    updatedAt: new Date().toISOString(),
  };
}

export function parseDatasource(json) {
  try {
    const d = JSON.parse(json);
    if (d?.version && Array.isArray(d?.columns) && Array.isArray(d?.rows)) return d;
  } catch {}
  return null;
}

// ── Column accessors ────────────────────────────────────────────────────────

export function getColumnValues(ds, colName) {
  const idx = ds.columns.indexOf(colName);
  if (idx === -1) return [];
  return ds.rows.map(r => r[idx]);
}

// ── Chart conversion ────────────────────────────────────────────────────────

export function datasourceToBarChart(ds, { labelCol, valueCol, title = '' }) {
  const li = ds.columns.indexOf(labelCol);
  const vi = ds.columns.indexOf(valueCol);
  if (li === -1 || vi === -1) return null;
  const data = ds.rows.map(row => ({
    label: String(row[li] ?? ''),
    value: Number(row[vi]) || 0,
  }));
  return { type: 'bar', title, data };
}

// ── Timeline conversion ─────────────────────────────────────────────────────

export function datasourceToTimeline(ds, { dateCol, titleCol, descCol }) {
  const di = ds.columns.indexOf(dateCol);
  const ti = ds.columns.indexOf(titleCol);
  const xi = descCol ? ds.columns.indexOf(descCol) : -1;
  if (di === -1 || ti === -1) return null;
  return ds.rows.map(row => ({
    date:        String(row[di] ?? ''),
    title:       String(row[ti] ?? ''),
    description: xi >= 0 ? String(row[xi] ?? '') : '',
  }));
}
