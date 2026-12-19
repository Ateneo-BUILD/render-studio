/**
 * "How to cite" for a PH Data Commons answer, post or export.
 * cite = { kind: 'source'|'computed'|'internal', rule, text, short, tables, date }
 * from the server (pdc.js citationFor). Pass-through figures cite the publisher;
 * figures PH Data Commons computed cite PH Data Commons (SSRN 7842400) and their sources.
 */
import React, { useState } from 'react';
import { Copy, Check } from '../../icons.jsx';

export default function HowToCite({ cite, compact = false }) {
  const [copied, setCopied] = useState(false);
  if (!cite?.text) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(cite.text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ }
  };
  const tag = cite.kind === 'computed' ? 'Computed by PH Data Commons' : cite.kind === 'internal' ? 'Ateneo internal' : 'Original publisher';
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
    </div>
  );
}
