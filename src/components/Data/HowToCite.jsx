/**
 * "How to cite" for an Ateneo BUILD Database answer, post or export.
 * cite = { kind: 'source'|'computed'|'internal', rule, text, short, tables, date }
 * from the server (pdc.js citationFor). Pass-through figures cite the publisher;
 * figures the Ateneo BUILD Database computed cite the working paper (SSRN 7842400) and their sources.
 * Also lists the logged corrections that touch the tables (cite.corrections, or a live
 * `corrections` prop), the revision policy and where to report an error.
 */
import React, { useState } from 'react';
import { Copy, Check } from '../../icons.jsx';

export default function HowToCite({ cite, compact = false, corrections }) {
  const [copied, setCopied] = useState(false);
  if (!cite?.text) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(cite.text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ }
  };
  const tag = cite.kind === 'computed' ? 'Computed by the Ateneo BUILD Database' : cite.kind === 'internal' ? 'Ateneo internal' : 'Original publisher';
  return (
    <div className={`htc${compact ? ' htc-compact' : ''}`} data-cite-kind={cite.kind}>
      <div className="htc-head">
        <span className="htc-title">How to cite</span>
        <span className={`htc-tag htc-${cite.kind}`}>{tag}</span>
        <button className="dl-btn htc-copy" onClick={copy} title="Copy the citation">
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {!compact && cite.rule && <p className="htc-rule">{cite.rule}</p>}
      <p className="htc-text">{cite.text}</p>
      {cite.kind !== 'internal' && <Corrections list={corrections ?? cite.corrections} policy={cite.policy} report={cite.report} compact={compact} />}
    </div>
  );
}

const DEFAULT_POLICY = 'Figures can change when a source restates its data or when we find an error. Every change that moves a number is logged with its date.';
const DEFAULT_REPORT = 'joben.ilagan@gmail.com';

/** Corrections touching this answer's tables, then the revision policy and the error contact. */
export function Corrections({ list, policy, report, compact }) {
  const items = Array.isArray(list) ? list : [];
  const mail = report || DEFAULT_REPORT;
  return (
    <div className="htc-corr">
      {items.length > 0 && (
        <>
          <p className="htc-corr-head">{items.length} correction{items.length > 1 ? 's' : ''} logged for these tables</p>
          <ul className="htc-corr-list">
            {items.slice(0, compact ? 2 : 6).map(c => (
              <li key={c.id}>
                <span className="htc-corr-date">{c.found_on}</span>{' '}
                <span>{c.rows_affected}: {c.old_value} → {c.new_value}.</span>{' '}
                <span className="htc-corr-why">{c.origin === 'source' ? 'Source restated or erred. ' : 'Our error. '}{c.status === 'flagged' ? 'Row flagged.' : 'Fixed.'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!compact && <p className="htc-rule">{policy || DEFAULT_POLICY}</p>}
      <p className="htc-rule">
        <a href="/corrections" target="_blank" rel="noreferrer">All corrections</a>
        {' · '}Found an error? <a href={`mailto:${mail}?subject=PH%20Data%20Commons%20error`}>{mail}</a>
      </p>
    </div>
  );
}
