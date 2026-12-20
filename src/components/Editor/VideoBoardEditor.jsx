import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronUp, Film, Loader2, Plus, RefreshCcw, Sparkles, Trash2, Upload, Check, X, Play,
} from '../../icons.jsx';
import useStore from '../../store/index.js';
import * as api from '../../api.js';
import {
  STAGES, newShot, parseVideoBoard, serializeVideoBoard, shotStage, slug,
} from '../../utils/videoBoard.js';

const POLL_MS = 8000;
const ASPECTS = ['16:9', '9:16', '1:1'];

function fileUrl(projectId, name) {
  return name ? api.getProjectFileUrl(projectId, name) : null;
}

function since(iso) {
  if (!iso) return '';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export default function VideoBoardEditor({ fileId }) {
  const file = useStore((s) => s.openFiles.find((f) => f.id === fileId));
  const updateContent = useStore((s) => s.updateFileContent);
  const openFile = useStore((s) => s.openFile);
  const refreshProjectFiles = useStore((s) => s.refreshProjectFiles);

  const projectId = file?.projectId || '';
  const name = file?.name || '';
  const board = useMemo(() => parseVideoBoard(file?.content, name), [file?.content, name]);

  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState({});          // shotId → 'keyframe' | 'clip' | 'upload'
  const [boardBusy, setBoardBusy] = useState(''); // 'plan' | 'keyframes' | 'clips' | 'stitch'
  const [errors, setErrors] = useState({});      // shotId | 'board' → message
  const [planCount, setPlanCount] = useState(5);
  const [, setTick] = useState(0);
  const saveTimer = useRef(null);
  const polling = useRef(false);

  useEffect(() => {
    api.getVideoBoardStatus().then(setStatus).catch(() => setStatus({ keyframes: false, clips: false, keyframeModels: [], videoModels: [] }));
  }, []);

  // ── Editing: always apply changes to the newest content ──────────────────
  const latest = useCallback(() => useStore.getState().openFiles.find((f) => f.id === fileId), [fileId]);

  const persist = useCallback(async () => {
    const f = latest();
    if (!f || f.content == null) return;
    const content = f.content;
    await api.writeFile(f.projectId, f.name, content);
    if (latest()?.content === content) {
      useStore.setState((s) => ({ openFiles: s.openFiles.map((o) => (o.id === fileId ? { ...o, isDirty: false } : o)) }));
    }
  }, [fileId, latest]);

  const mutate = useCallback((fn, now = false) => {
    const f = latest();
    if (!f) return;
    const b = parseVideoBoard(f.content, f.name);
    fn(b);
    updateContent(fileId, serializeVideoBoard(b));
    clearTimeout(saveTimer.current);
    if (now) persist().catch(() => {});
    else saveTimer.current = setTimeout(() => persist().catch(() => {}), 700);
  }, [fileId, latest, persist, updateContent]);

  const setShot = useCallback((id, patch, now = false) => {
    mutate((b) => {
      const s = b.shots.find((x) => x.id === id);
      if (s) Object.assign(s, typeof patch === 'function' ? patch(s) : patch);
    }, now);
  }, [mutate]);

  const setErr = (key, msg) => setErrors((e) => ({ ...e, [key]: msg || '' }));
  const setBusyFor = (id, v) => setBusy((b) => { const n = { ...b }; if (v) n[id] = v; else delete n[id]; return n; });

  // ── Models ───────────────────────────────────────────────────────────────
  const videoModels = status?.videoModels || [];
  const keyframeModels = status?.keyframeModels || [];
  const model = videoModels.find((m) => m.id === board.videoModel) || videoModels[0];
  const durations = model?.durations || [5];

  // ── Keyframes ────────────────────────────────────────────────────────────
  const makeKeyframe = useCallback(async (shotId) => {
    const b = parseVideoBoard(latest()?.content, name);
    const idx = b.shots.findIndex((s) => s.id === shotId);
    const shot = b.shots[idx];
    if (!shot) return;
    const refs = [];
    if (shot.matchPrevious) {
      const prev = b.shots.slice(0, idx).reverse().find((s) => s.keyframe);
      const first = b.shots.find((s) => s.keyframe && s.id !== shotId);
      if (prev) refs.push(prev.keyframe);
      if (first && first.keyframe !== prev?.keyframe) refs.push(first.keyframe);
    }
    setBusyFor(shotId, 'keyframe'); setErr(shotId, '');
    try {
      const r = await api.makeVideoKeyframe(projectId, {
        prompt: shot.keyframePrompt || shot.title,
        style: b.style,
        aspectRatio: b.aspectRatio,
        model: b.keyframeModel,
        basename: `${slug(b.title, 'board')}-${idx + 1}-${slug(shot.title)}`,
        references: refs,
      });
      mutate((nb) => {
        const s = nb.shots.find((x) => x.id === shotId);
        if (s) {
          s.keyframe = r.name;
          s.keyframes = [r.name, ...s.keyframes.filter((k) => k !== r.name)].slice(0, 12);
          s.clip = null; s.approved = false; s.job = null;
        }
        nb.log.push({ at: new Date().toISOString(), kind: 'keyframe', model: r.model, shot: shotId });
      }, true);
    } catch (e) {
      setErr(shotId, e.message);
    } finally {
      setBusyFor(shotId, null);
    }
  }, [latest, mutate, name, projectId]);

  const uploadKeyframe = useCallback((shotId, fileObj) => {
    if (!fileObj) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setBusyFor(shotId, 'upload'); setErr(shotId, '');
      try {
        const b = parseVideoBoard(latest()?.content, name);
        const idx = b.shots.findIndex((s) => s.id === shotId);
        const r = await api.uploadVideoKeyframe(projectId, reader.result, `${slug(b.title, 'board')}-${idx + 1}`);
        setShot(shotId, (s) => ({ keyframe: r.name, keyframes: [r.name, ...s.keyframes].slice(0, 12), clip: null, approved: false, job: null }), true);
      } catch (e) {
        setErr(shotId, e.message);
      } finally {
        setBusyFor(shotId, null);
      }
    };
    reader.readAsDataURL(fileObj);
  }, [latest, name, projectId, setShot]);

  // ── Clips ────────────────────────────────────────────────────────────────
  const startClip = useCallback(async (shotId) => {
    const b = parseVideoBoard(latest()?.content, name);
    const shot = b.shots.find((s) => s.id === shotId);
    if (!shot?.keyframe) return;
    setBusyFor(shotId, 'clip'); setErr(shotId, '');
    try {
      const r = await api.startVideoClip(projectId, {
        keyframe: shot.keyframe,
        prompt: shot.motionPrompt || shot.keyframePrompt || shot.title,
        negativePrompt: b.negativePrompt,
        model: b.videoModel,
        duration: shot.duration || b.duration,
        aspectRatio: b.aspectRatio,
        audio: b.audio,
        resolution: b.resolution,
      });
      setShot(shotId, { job: { id: r.predictionId, model: r.model, duration: r.duration, status: r.status || 'starting', startedAt: new Date().toISOString() }, approved: false }, true);
    } catch (e) {
      setErr(shotId, e.message);
    } finally {
      setBusyFor(shotId, null);
    }
  }, [latest, name, projectId, setShot]);

  const cancelClip = useCallback(async (shot) => {
    if (!shot.job?.id) return;
    try { await api.cancelVideoClip(projectId, shot.job.id); } catch { /* ignore */ }
    setShot(shot.id, { job: { ...shot.job, status: 'canceled' } }, true);
  }, [projectId, setShot]);

  // Poll running clips. The server saves each finished clip into the project.
  useEffect(() => {
    if (!projectId) return undefined;
    const t = setInterval(async () => {
      setTick((n) => n + 1);
      if (polling.current) return;
      const b = parseVideoBoard(latest()?.content, name);
      const running = b.shots.filter((s) => s.job?.id && !['failed', 'canceled', 'succeeded'].includes(s.job.status));
      if (!running.length) return;
      polling.current = true;
      try {
        for (const s of running) {
          const idx = b.shots.indexOf(s);
          let r;
          try {
            r = await api.getVideoClip(projectId, s.job.id, `${slug(b.title, 'board')}-${idx + 1}-${slug(s.title)}`);
          } catch (e) {
            setErr(s.id, e.message);
            continue;
          }
          if (r.status === 'succeeded' && r.clip) {
            mutate((nb) => {
              const x = nb.shots.find((y) => y.id === s.id);
              if (!x || x.job?.id !== s.job.id) return;
              x.clip = r.clip;
              x.clips = [r.clip, ...x.clips.filter((c) => c !== r.clip)].slice(0, 12);
              nb.log.push({ at: new Date().toISOString(), kind: 'clip', model: x.job.model, seconds: x.job.duration, shot: x.id });
              x.job = null;
            }, true);
            setErr(s.id, '');
            refreshProjectFiles?.(projectId);
          } else if (r.status === 'failed' || r.status === 'canceled') {
            setShot(s.id, (x) => ({ job: x.job ? { ...x.job, status: r.status } : null }), true);
            setErr(s.id, r.error || `Clip ${r.status}.`);
          } else if (r.status && r.status !== s.job.status) {
            setShot(s.id, (x) => ({ job: x.job ? { ...x.job, status: r.status } : null }));
          }
        }
      } finally {
        polling.current = false;
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [latest, mutate, name, projectId, refreshProjectFiles, setShot]);

  // ── Board actions ────────────────────────────────────────────────────────
  const planShots = async () => {
    setBoardBusy('plan'); setErr('board', '');
    try {
      const r = await api.planVideoShots(projectId, { brief: board.brief, count: planCount, seconds: board.duration, style: board.style });
      mutate((b) => {
        const empty = b.shots.length === 1 && !b.shots[0].keyframe && !b.shots[0].keyframePrompt;
        const planned = r.shots.map((s) => newShot(s));
        b.shots = empty ? planned : [...b.shots, ...planned];
      }, true);
    } catch (e) { setErr('board', e.message); } finally { setBoardBusy(''); }
  };

  const makeAllKeyframes = async () => {
    setBoardBusy('keyframes');
    try {
      const ids = parseVideoBoard(latest()?.content, name).shots.filter((s) => !s.keyframe).map((s) => s.id);
      for (const id of ids) await makeKeyframe(id); // in order, so each can match the one before
    } finally { setBoardBusy(''); }
  };

  const renderAllClips = async () => {
    setBoardBusy('clips');
    try {
      const ids = parseVideoBoard(latest()?.content, name).shots
        .filter((s) => s.keyframe && !s.clip && shotStage(s) !== 'rendering').map((s) => s.id);
      await Promise.all(ids.map((id) => startClip(id)));
    } finally { setBoardBusy(''); }
  };

  const approvedClips = board.shots.filter((s) => s.clip && s.approved).map((s) => s.clip);
  const allClips = board.shots.filter((s) => s.clip).map((s) => s.clip);
  const stitchList = approvedClips.length ? approvedClips : allClips;

  const stitch = async () => {
    setBoardBusy('stitch'); setErr('board', '');
    try {
      const r = await api.stitchVideoBoard(projectId, { clips: stitchList, aspectRatio: board.aspectRatio, basename: slug(board.title, 'board') });
      mutate((b) => {
        b.cuts = [{ name: r.name, createdAt: new Date().toISOString(), seconds: r.seconds, clips: stitchList.length }, ...b.cuts].slice(0, 20);
      }, true);
      refreshProjectFiles?.(projectId);
    } catch (e) { setErr('board', e.message); } finally { setBoardBusy(''); }
  };

  const moveShot = (id, dir) => mutate((b) => {
    const i = b.shots.findIndex((s) => s.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= b.shots.length) return;
    [b.shots[i], b.shots[j]] = [b.shots[j], b.shots[i]];
  }, true);

  const removeShot = (id) => mutate((b) => { b.shots = b.shots.filter((s) => s.id !== id); }, true);

  // ── Summary ──────────────────────────────────────────────────────────────
  const counts = {};
  board.shots.forEach((s) => { const st = shotStage(s); counts[st] = (counts[st] || 0) + 1; });
  const keyframesMade = board.log.filter((l) => l.kind === 'keyframe').length;
  const clipLog = board.log.filter((l) => l.kind === 'clip');
  const clipSeconds = clipLog.reduce((n, l) => n + (Number(l.seconds) || 0), 0);
  const needKeyframes = board.shots.filter((s) => !s.keyframe).length;
  const needClips = board.shots.filter((s) => s.keyframe && !s.clip && shotStage(s) !== 'rendering').length;
  const latestCut = board.cuts[0];

  if (!file || file.content == null) return <div className="vb-empty">Loading…</div>;

  return (
    <div className="vb-wrap">
      <div className="vb-toolbar">
        <Film size={15} />
        <input
          className="vb-title"
          value={board.title}
          onChange={(e) => mutate((b) => { b.title = e.target.value; })}
          aria-label="Board title"
        />
        <div className="vb-counts">
          {STAGES.filter((st) => counts[st.id]).map((st) => (
            <span key={st.id} className={`vb-pill vb-${st.id}`}>{counts[st.id]} {st.label.toLowerCase()}</span>
          ))}
        </div>
        <span className="md-toolbar-spacer" />
        <button type="button" className="topbar-btn" disabled={!!boardBusy || !needKeyframes || !status?.keyframes} onClick={makeAllKeyframes}>
          {boardBusy === 'keyframes' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
          Make {needKeyframes || ''} keyframe{needKeyframes === 1 ? '' : 's'}
        </button>
        <button type="button" className="topbar-btn" disabled={!!boardBusy || !needClips || !status?.clips} onClick={renderAllClips}>
          {boardBusy === 'clips' ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
          Render {needClips || ''} clip{needClips === 1 ? '' : 's'}
        </button>
        <button type="button" className="editor-template-btn" disabled={!!boardBusy || !stitchList.length} onClick={stitch}>
          {boardBusy === 'stitch' ? <Loader2 size={14} className="spin" /> : <Film size={14} />}
          {boardBusy === 'stitch' ? 'Stitching…' : `Stitch ${stitchList.length} ${approvedClips.length ? 'approved ' : ''}clip${stitchList.length === 1 ? '' : 's'}`}
        </button>
        <span className={`md-save-indicator${file.isDirty ? ' dirty' : ''}`}>{file.isDirty ? '● unsaved' : '✓ saved'}</span>
      </div>

      <div className="vb-layout">
        <aside className="vb-side">
          {status && (!status.keyframes || !status.clips) && (
            <div className="vb-warn">
              {!status.keyframes && <div>Keyframes need <code>GEMINI_API_KEY</code> on the server.</div>}
              {!status.clips && <div>Clips need <code>GEMINI_API_KEY</code> or <code>REPLICATE_API_TOKEN</code> on the server.</div>}
            </div>
          )}

          <label className="vb-field">
            <span>Brief</span>
            <textarea rows={4} value={board.brief} placeholder="What the video is about, who it is for, the mood."
              onChange={(e) => mutate((b) => { b.brief = e.target.value; })} />
          </label>
          <div className="vb-row">
            <select value={planCount} onChange={(e) => setPlanCount(Number(e.target.value))} aria-label="Number of shots">
              {[3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n} shots</option>)}
            </select>
            <button type="button" className="topbar-btn" disabled={!!boardBusy || !board.brief.trim() || !status?.keyframes} onClick={planShots}>
              {boardBusy === 'plan' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Plan shots
            </button>
          </div>

          <label className="vb-field">
            <span>Look (added to every keyframe)</span>
            <textarea rows={3} value={board.style} placeholder="e.g. soft documentary photo, Manila streets at dusk, warm light"
              onChange={(e) => mutate((b) => { b.style = e.target.value; })} />
          </label>
          <label className="vb-field">
            <span>Avoid</span>
            <input value={board.negativePrompt} onChange={(e) => mutate((b) => { b.negativePrompt = e.target.value; })} />
          </label>

          <div className="vb-grid2">
            <label className="vb-field">
              <span>Frame</span>
              <select value={board.aspectRatio} onChange={(e) => mutate((b) => { b.aspectRatio = e.target.value; }, true)}>
                {ASPECTS.map((a) => <option key={a} value={a} disabled={model && !model.aspects?.includes(a)}>{a}</option>)}
              </select>
            </label>
            <label className="vb-field">
              <span>Keyframes</span>
              <select value={board.keyframeModel} onChange={(e) => mutate((b) => { b.keyframeModel = e.target.value; }, true)}>
                {keyframeModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <label className="vb-field">
              <span>Video model</span>
              <select value={board.videoModel} onChange={(e) => mutate((b) => {
                b.videoModel = e.target.value;
                const m = videoModels.find((x) => x.id === e.target.value);
                if (m && !m.durations.includes(Number(b.duration))) b.duration = m.durations[0];
                if (m && !m.aspects.includes(b.aspectRatio)) b.aspectRatio = m.aspects[0];
              }, true)}>
                {videoModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <label className="vb-field">
              <span>Seconds per clip</span>
              <select value={board.duration} onChange={(e) => mutate((b) => { b.duration = Number(e.target.value); }, true)}>
                {durations.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="vb-field">
              <span>Resolution</span>
              <select value={board.resolution} onChange={(e) => mutate((b) => { b.resolution = e.target.value; }, true)}>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
            </label>
            {model?.audio && (
              <label className="vb-check">
                <input type="checkbox" checked={!!board.audio} onChange={(e) => mutate((b) => { b.audio = e.target.checked; }, true)} />
                Sound
              </label>
            )}
          </div>

          {errors.board && <div className="vb-error">{errors.board}</div>}

          <div className="vb-section-title">Cuts</div>
          {latestCut ? (
            <>
              <video className="vb-cut-video" src={fileUrl(projectId, latestCut.name)} controls preload="metadata" />
              {board.cuts.map((c) => (
                <button key={c.name} type="button" className="vb-cut-item" onClick={() => openFile(projectId, c.name)}>
                  <span>{new Date(c.createdAt).toLocaleString()}</span>
                  <span>{c.clips} clips · {c.seconds}s</span>
                </button>
              ))}
            </>
          ) : (
            <div className="vb-muted">Stitch clips to make a cut. Approved clips go in when any are approved; otherwise every finished clip goes in, top to bottom.</div>
          )}

          <div className="vb-section-title">Made so far</div>
          <div className="vb-muted">
            {keyframesMade} keyframe{keyframesMade === 1 ? '' : 's'} · {clipLog.length} clip{clipLog.length === 1 ? '' : 's'} ({clipSeconds}s of video)
          </div>
        </aside>

        <main className="vb-shots">
          {board.shots.map((shot, i) => {
            const stage = shotStage(shot);
            const b = busy[shot.id];
            const kfUrl = fileUrl(projectId, shot.keyframe);
            const clipUrl = fileUrl(projectId, shot.clip);
            return (
              <section key={shot.id} className={`vb-shot vb-stage-${stage}`}>
                <div className="vb-shot-head">
                  <span className="vb-num">{i + 1}</span>
                  <input className="vb-shot-title" value={shot.title} placeholder="Shot title"
                    onChange={(e) => setShot(shot.id, { title: e.target.value })} />
                  <span className={`vb-pill vb-${stage}`}>
                    {STAGES.find((s) => s.id === stage)?.label}
                    {stage === 'rendering' && shot.job?.startedAt ? ` · ${since(shot.job.startedAt)}` : ''}
                  </span>
                  <span className="md-toolbar-spacer" />
                  <button type="button" className="sidebar-icon-btn" title="Move up" disabled={i === 0} onClick={() => moveShot(shot.id, -1)}><ChevronUp size={13} /></button>
                  <button type="button" className="sidebar-icon-btn" title="Move down" disabled={i === board.shots.length - 1} onClick={() => moveShot(shot.id, 1)}><ChevronDown size={13} /></button>
                  <button type="button" className="sidebar-icon-btn" title="Delete shot" onClick={() => removeShot(shot.id)}><Trash2 size={13} /></button>
                </div>

                <div className="vb-shot-body">
                  <div className="vb-col">
                    <label className="vb-field">
                      <span>Keyframe: what the still shows</span>
                      <textarea rows={3} value={shot.keyframePrompt} onChange={(e) => setShot(shot.id, { keyframePrompt: e.target.value })} />
                    </label>
                    <label className="vb-check">
                      <input type="checkbox" checked={!!shot.matchPrevious} onChange={(e) => setShot(shot.id, { matchPrevious: e.target.checked })} />
                      Match the look of earlier keyframes
                    </label>
                    <label className="vb-field">
                      <span>Motion: what moves, how the camera moves</span>
                      <textarea rows={3} value={shot.motionPrompt} onChange={(e) => setShot(shot.id, { motionPrompt: e.target.value })} />
                    </label>
                    {errors[shot.id] && <div className="vb-error">{errors[shot.id]}</div>}
                  </div>

                  <div className="vb-media">
                    <div className={`vb-frame vb-ar-${board.aspectRatio.replace(':', 'x')}`}>
                      {kfUrl ? <img src={kfUrl} alt={`Keyframe for shot ${i + 1}`} /> : <span className="vb-muted">No keyframe</span>}
                      {(b === 'keyframe' || b === 'upload') && <div className="vb-overlay"><Loader2 size={18} className="spin" /></div>}
                    </div>
                    <div className="vb-actions">
                      <button type="button" className="topbar-btn" disabled={!!b || !status?.keyframes || !(shot.keyframePrompt || shot.title).trim()} onClick={() => makeKeyframe(shot.id)}>
                        {shot.keyframe ? <RefreshCcw size={13} /> : <Sparkles size={13} />} {shot.keyframe ? 'Redo' : 'Keyframe'}
                      </button>
                      <label className={`topbar-btn${b ? ' disabled' : ''}`}>
                        <Upload size={13} /> Upload
                        <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={!!b}
                          onChange={(e) => { uploadKeyframe(shot.id, e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                      {shot.keyframes.length > 1 && (
                        <select value={shot.keyframe || ''} title="Earlier keyframes"
                          onChange={(e) => setShot(shot.id, { keyframe: e.target.value, clip: null, approved: false }, true)}>
                          {shot.keyframes.map((k, n) => <option key={k} value={k}>Take {shot.keyframes.length - n}</option>)}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="vb-media">
                    <div className={`vb-frame vb-ar-${board.aspectRatio.replace(':', 'x')}`}>
                      {clipUrl ? <video src={clipUrl} controls loop preload="metadata" /> : (
                        <span className="vb-muted">{stage === 'rendering' ? `Rendering on ${shot.job?.model?.split('/')[1] || 'Veo'}…` : 'No clip'}</span>
                      )}
                      {stage === 'rendering' && <div className="vb-overlay"><Loader2 size={18} className="spin" /></div>}
                    </div>
                    <div className="vb-actions">
                      {stage === 'rendering' ? (
                        <button type="button" className="topbar-btn" onClick={() => cancelClip(shot)}><X size={13} /> Cancel</button>
                      ) : (
                        <button type="button" className="topbar-btn" disabled={!!b || !shot.keyframe || !status?.clips} onClick={() => startClip(shot.id)}>
                          {b === 'clip' ? <Loader2 size={13} className="spin" /> : shot.clip ? <RefreshCcw size={13} /> : <Play size={13} />} {shot.clip ? 'Redo' : 'Clip'}
                        </button>
                      )}
                      {shot.clip && (
                        <button type="button" className={`topbar-btn${shot.approved ? ' vb-approved-btn' : ''}`}
                          onClick={() => setShot(shot.id, { approved: !shot.approved }, true)}>
                          <Check size={13} /> {shot.approved ? 'Approved' : 'Approve'}
                        </button>
                      )}
                      {shot.clips.length > 1 && (
                        <select value={shot.clip || ''} title="Earlier clips"
                          onChange={(e) => setShot(shot.id, { clip: e.target.value }, true)}>
                          {shot.clips.map((c, n) => <option key={c} value={c}>Take {shot.clips.length - n}</option>)}
                        </select>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}

          <button type="button" className="vb-add" onClick={() => mutate((b) => { b.shots.push(newShot({ title: `Shot ${b.shots.length + 1}` })); }, true)}>
            <Plus size={14} /> Add shot
          </button>
        </main>
      </div>
    </div>
  );
}
