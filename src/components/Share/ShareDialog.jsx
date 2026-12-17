/**
 * ShareDialog — share/revoke a file's public link.
 * Used inside editor toolbars.
 */

import { useEffect, useState } from 'react';
import { Link, Copy, Trash2, ExternalLink, Loader } from '../../icons.jsx';
import useStore from '../../store/index.js';

export default function ShareDialog({ fileId, onClose }) {
  const openFiles       = useStore(s => s.openFiles);
  const activeProjectId = useStore(s => s.activeProjectId);
  const projects        = useStore(s => s.projects);

  const file = openFiles.find(f => f.id === fileId);
  const filename = file?.name ?? '';

  const [status,  setStatus]  = useState('idle');   // idle | loading | shared | error
  const [shareUrl, setShareUrl] = useState('');
  const [copied,  setCopied]  = useState(false);
  const [error,   setError]   = useState('');

  // Check if already shared (look in project manifest)
  // We piggyback off projectFiles store — but manifest shares aren't cached there.
  // Simpler: just call POST which is idempotent (reuses existing shareId).
  // Show "Share" if no URL yet, "Already shared" once URL is known.

  const handleShare = async () => {
    setStatus('loading');
    setError('');
    try {
      const r = await fetch(`/api/projects/${activeProjectId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ filename }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'Failed to create share');
      setShareUrl(data.url);
      setStatus('shared');
    } catch (e) {
      setError(e.message);
      setStatus('error');
    }
  };

  const handleRevoke = async () => {
    setStatus('loading');
    setError('');
    try {
      const r = await fetch(
        `/api/projects/${activeProjectId}/share/${encodeURIComponent(filename)}`,
        { method: 'DELETE', credentials: 'include' }
      );
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'Failed to revoke share');
      setShareUrl('');
      setStatus('idle');
    } catch (e) {
      setError(e.message);
      setStatus('error');
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="share-dialog-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="share-dialog">
        <div className="share-dialog-header">
          <Link size={14} />
          <span>Share</span>
          <span className="share-dialog-filename">{filename}</span>
          <button className="share-dialog-close" onClick={onClose}>✕</button>
        </div>

        <div className="share-dialog-body">
          {status === 'idle' && (
            <>
              <p className="share-dialog-desc">
                Create a read-only public link anyone can open — no login required.
              </p>
              <button className="share-create-btn" onClick={handleShare}>
                <Link size={12} /> Create share link
              </button>
            </>
          )}

          {status === 'loading' && (
            <div className="share-loading">
              <Loader size={16} className="spin" /> Working…
            </div>
          )}

          {status === 'shared' && (
            <>
              <div className="share-link-row">
                <input
                  className="share-link-input"
                  value={shareUrl}
                  readOnly
                  onClick={e => e.target.select()}
                />
                <button className="share-icon-btn" onClick={handleCopy} title="Copy link">
                  <Copy size={13} />
                </button>
                <a
                  className="share-icon-btn"
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open in new tab"
                >
                  <ExternalLink size={13} />
                </a>
              </div>
              {copied && <span className="share-copied-badge">Copied!</span>}
              <p className="share-note">
                This is a snapshot — visitors see the file as it was when you last shared it.
                Re-share to update.
              </p>
              <div className="share-footer-row">
                <button className="share-refresh-btn" onClick={handleShare}>
                  Update snapshot
                </button>
                <button className="share-revoke-btn" onClick={handleRevoke}>
                  <Trash2 size={11} /> Revoke link
                </button>
              </div>
            </>
          )}

          {status === 'error' && (
            <>
              <p className="share-error">{error}</p>
              <button className="share-create-btn" onClick={() => setStatus('idle')}>
                Try again
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
