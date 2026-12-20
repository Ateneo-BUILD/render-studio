/**
 * PostChecks — shows whether a post is correct before it is published.
 * Runs content checks and read-back checks on the drawn SVG automatically;
 * the source re-check runs on demand (it queries the Ateneo BUILD Database).
 */
import { useEffect, useState } from 'react';
import { CheckCircle, AlertTriangle, AlertCircle, RefreshCw, Loader2 } from '../../icons.jsx';
import { checkSpec, checkRendered, recheckAgainstSource, summarize } from '../../utils/postChecks.js';
import HowToCite from '../Data/HowToCite.jsx';

const ICON = { pass: CheckCircle, warn: AlertTriangle, fail: AlertCircle };

export default function PostChecks({ spec, svgSelector, allowSource = true }) {
  const [local, setLocal] = useState([]);
  const [source, setSource] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!alive) return;
      const svg = document.querySelector(svgSelector);
      setLocal([...checkSpec(spec), ...checkRendered(svg, spec)]);
    };
    const t = setTimeout(run, 450);    // after the card has laid out with its fonts
    const t2 = setTimeout(run, 1600);  // again once a map has loaded its shapes
    return () => { alive = false; clearTimeout(t); clearTimeout(t2); };
  }, [spec, svgSelector]);
  useEffect(() => { setSource(null); }, [spec.sql, JSON.stringify(spec.data)]);

  // Live corrections for the post's tables: a post made before a fix may show an old figure.
  const [corr, setCorr] = useState(null);
  const tables = (spec.cite?.tables || []).join(',');
  useEffect(() => {
    if (!allowSource || !tables) { setCorr(null); return; }
    let alive = true;
    fetch(`/api/pdc/corrections?tables=${encodeURIComponent(tables)}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : null).then(d => { if (alive && d) setCorr(d.corrections || []); }).catch(() => {});
    return () => { alive = false; };
  }, [tables, allowSource]);
  const madeOn = spec.cite?.date ? Date.parse(spec.cite.date) : NaN;
  const after = (corr || []).filter(c => !isNaN(madeOn) && Date.parse(c.fixed_on || c.found_on) > madeOn);
  const corrChecks = after.length
    ? [{ level: 'warn', text: `${after.length} correction${after.length > 1 ? 's were' : ' was'} logged for ${tables.split(',').map(t => `pdc.${t}`).join(', ')} after this post was made. Re-check the source and remake the post if a number moved.` }]
    : [];

  const recheck = async () => {
    setBusy(true);
    try { setSource(await recheckAgainstSource(spec)); }
    catch (e) { setSource([{ level: 'warn', text: `Could not reach the Ateneo BUILD Database: ${e.message}` }]); }
    finally { setBusy(false); }
  };

  const all = [...local, ...corrChecks, ...(source || [])];
  const n = summarize(all);
  const status = n.fail ? 'fail' : n.warn ? 'warn' : 'pass';
  const headline = n.fail ? `${n.fail} problem${n.fail > 1 ? 's' : ''} to fix before posting`
    : n.warn ? `${n.warn} thing${n.warn > 1 ? 's' : ''} to look at`
    : source ? 'Checked against the source. Safe to post.' : 'Drawn correctly. Re-check the source before posting.';
  const Head = ICON[status];
  const shown = open ? all : all.filter(c => c.level !== 'pass');

  return (
    <div className={`post-checks ${status}`}>
      <div className="post-checks-head">
        <Head size={18} weight="fill" />
        <div className="post-checks-title">
          <strong>Accuracy</strong> <span>{headline}</span>
        </div>
        {allowSource && spec.sql && (
          <button className="dl-btn" onClick={recheck} disabled={busy}>
            {busy ? <Loader2 className="spin" /> : <RefreshCw />} Re-check source
          </button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="post-checks-list">
          {shown.map((c, i) => {
            const I = ICON[c.level];
            return <li key={i} className={c.level}><I size={15} weight="fill" /> <span>{c.text}</span></li>;
          })}
        </ul>
      )}
      <button className="post-checks-toggle" onClick={() => setOpen(o => !o)}>
        {open ? 'Hide passed checks' : `Show all ${all.length} checks (${n.pass} passed)`}
      </button>
      {allowSource && spec.cite && <HowToCite cite={spec.cite} corrections={corr ?? undefined} />}
      {allowSource && spec.sql && !spec.cite && (
        <p className="htc-rule">No citation stored with this post. Make it again from the Data library to get a "How to cite" line.</p>
      )}
    </div>
  );
}
