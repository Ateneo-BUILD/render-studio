/**
 * StoryPreview — the right-hand panel for a .story file.
 * Scene: the selected scene as it will post. Play: the whole story with timed captions.
 * Ledger: every claim with its query and source, and a re-check against the Ateneo BUILD Database.
 * Export: carousel (zip of PNGs + captions + ledger), MP4 (with optional narration audio), SRT, ledger.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import useStore from '../../store/index.js';
import SceneCard, { sceneSize } from './SceneCard.jsx';
import { preparePostSvg, svgToString, downloadBlob, downloadText } from '../../utils/export.js';
import { recheckAgainstSource, summarize, checkRendered } from '../../utils/postChecks.js';
import { racePeriods } from './PostCard.jsx';
import {
  parseStory, sceneSpec, storyTiming, captionCues, toSrt, buildLedger, ledgerMarkdown, checkStory,
} from '../../utils/story.js';
import { useStoryScene } from '../Editor/StoryEditor.jsx';
import { Play, Pause, Download, Film, Images, Loader2, RefreshCw, CheckCircle, AlertTriangle, AlertCircle, Volume2 } from '../../icons.jsx';

const ICON = { pass: CheckCircle, warn: AlertTriangle, fail: AlertCircle };
const slug = (s) => String(s || 'story').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'story';

// ── Rasterise a scene (and an optional burned-in caption) ──────────────────

function wrapCanvas(ctx, text, maxW) {
  const out = []; let line = '';
  for (const w of String(text).split(/\s+/)) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= maxW || !line) line = next; else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}

/**
 * One frame. With band = true (video with captions) the scene is scaled into the
 * top of the frame and captions sit in a strip below it, so they never cover the
 * chart, its numbers or its source line.
 */
async function sceneImage(svgEl, W, H, caption, type = 'image/png', band = false) {
  const { clone } = await preparePostSvg(svgEl);
  const bandH = band ? Math.round(H * 0.13) : 0;
  const k = (H - bandH) / H;
  const sw = Math.round(W * k), sh = H - bandH;
  clone.setAttribute('width', sw);
  clone.setAttribute('height', sh);
  clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const bg = clone.querySelector('rect')?.getAttribute('fill') || '#ffffff';
  const url = URL.createObjectURL(new Blob([svgToString(clone)], { type: 'image/svg+xml' }));
  try {
    const img = await new Promise((res, rej) => { const i = new Image(sw, sh); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = cv.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, (W - sw) / 2, 0, sw, sh);
    if (band) {
      ctx.fillStyle = 'rgba(12,13,15,0.92)';
      ctx.fillRect(0, H - bandH, W, bandH);
    }
    if (caption) {
      const fs = Math.round(Math.min(W, H) * 0.034);
      ctx.font = `600 ${fs}px 'Public Sans', Arial, sans-serif`;
      const lines = wrapCanvas(ctx, caption, W * 0.86).slice(0, 2);
      const lh = fs * 1.3;
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const mid = band ? H - bandH / 2 : H - H * 0.08;
      lines.forEach((l, j) => ctx.fillText(l, W / 2, mid + (j - (lines.length - 1) / 2) * lh));
    }
    return cv.toDataURL(type, 0.85);
  } finally { URL.revokeObjectURL(url); }
}

async function postJson(url, body) {
  const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) { let m = `${r.status}`; try { m = (await r.json()).error || m; } catch {} throw new Error(m); }
  return r.blob();
}

// ── Panel ──────────────────────────────────────────────────────────────────

export default function StoryPreview({ content }) {
  const fileId = useStore(s => s.activeFileId);
  const [idx, setIdx] = useStoryScene(fileId);
  const [tab, setTab] = useState('scene');
  const parsed = useMemo(() => { try { return { story: parseStory(content) }; } catch (e) { return { error: e.message }; } }, [content]);
  const story = parsed.story;

  // play state
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [voice, setVoice] = useState(false);
  const raf = useRef(null);
  const spoken = useRef(-1);

  // export state
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [burn, setBurn] = useState(true);
  const [audio, setAudio] = useState(null);
  const [sourceChecks, setSourceChecks] = useState({});
  const [anim, setAnim] = useState(null); // { j, p } while rendering animated frames

  const timing = useMemo(() => (story ? storyTiming(story) : []), [story]);
  const total = timing.length ? timing[timing.length - 1].end : 0;
  const cues = useMemo(() => (story ? captionCues(story) : []), [story]);
  const ledger = useMemo(() => (story ? buildLedger(story) : []), [story]);
  const storyChecks = useMemo(() => (story ? checkStory(story) : []), [story]);

  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    const step = (now) => {
      setT(x => { const n = x + (now - last) / 1000; if (n >= total) { setPlaying(false); return total; } return n; });
      last = now;
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, total]);

  const playIdx = Math.max(0, timing.findIndex(r => t >= r.start && t < r.end));
  const cue = cues.find(c => t >= c.start && t < c.end);

  useEffect(() => {
    if (!playing || !voice || !window.speechSynthesis || !story) return;
    if (spoken.current === playIdx) return;
    spoken.current = playIdx;
    window.speechSynthesis.cancel();
    const text = story.scenes[playIdx]?.narration;
    if (text) { const u = new SpeechSynthesisUtterance(text); u.lang = 'en-PH'; u.rate = 1; window.speechSynthesis.speak(u); }
  }, [playing, voice, playIdx, story]);
  useEffect(() => { if (!playing && window.speechSynthesis) { window.speechSynthesis.cancel(); spoken.current = -1; } }, [playing]);

  if (!story) return <div className="story-error">Can't read this story: {parsed.error}</div>;
  const scenes = story.scenes || [];
  const i = Math.min(idx, scenes.length - 1);
  const { w: W, h: H } = sceneSize(story.format);
  const name = slug(story.title);

  const stageSvg = (j) => document.querySelector(`.story-stage [data-scene="${j}"] svg.rs-post`);

  const recheckAll = async () => {
    setBusy('recheck'); setMsg('');
    const out = {};
    for (let j = 0; j < scenes.length; j++) {
      const sc = scenes[j];
      if (sc.kind !== 'post' || !sc.post?.sql) continue;
      try { out[j] = await recheckAgainstSource(sc.post); }
      catch (e) { out[j] = [{ level: 'warn', text: `Could not reach the Ateneo BUILD Database: ${e.message}` }]; }
      setSourceChecks({ ...out });
    }
    setBusy('');
  };

  const exportCarousel = async () => {
    setBusy('carousel'); setMsg('');
    try {
      const frames = [];
      for (let j = 0; j < scenes.length; j++) frames.push({ name: scenes[j].kind === 'post' ? scenes[j].post?.title || 'data' : scenes[j].title || scenes[j].kind, image: await sceneImage(stageSvg(j), W, H) });
      downloadBlob(await postJson('/api/story/carousel', { name, frames, srt: toSrt(story), ledger: ledgerMarkdown(story), citation: citationText(story) }), `${name}-carousel.zip`);
      setMsg(`Carousel saved: ${frames.length} images, captions and the claim ledger.`);
    } catch (e) { setMsg(`Carousel failed: ${e.message}`); }
    finally { setBusy(''); }
  };

  const exportMp4 = async () => {
    setBusy('mp4'); setMsg('');
    try {
      const frames = [];
      const frameChecks = [];
      const t0 = performance.now();
      const FPS = 15;
      const bandOn = burn && cues.length > 0;
      const captionAt = (tt) => (burn ? cues.find(c => tt >= c.start && tt < c.end)?.text || null : null);
      const nextFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
      for (let j = 0; j < scenes.length; j++) {
        const sc = scenes[j];
        let at = timing[j].start;
        // race scenes: hold each period, then slide to the next; every held frame is checked
        if (sc.kind === 'post' && sc.post?.chart === 'race' && (sc.post?.data || []).length) {
          const periods = racePeriods(sc.post);
          // races run at 30 fps: a short exact hold on each year, then values glide to the next year
          const RFPS = 30;
          const hold = Math.min(1.2, timing[j].seconds / periods.length / 2.5);
          const TR = Math.max(0.6, (timing[j].seconds - periods.length * hold) / Math.max(1, periods.length - 1));
          const trN = Math.round(TR * RFPS);
          for (let pi = 0; pi < periods.length; pi++) {
            setAnim({ j, frame: periods[pi] });
            await nextFrame();
            const el = document.querySelector('.story-anim-stage svg.rs-post');
            for (const c of checkRendered(el, sc.post)) frameChecks.push({ scene: j + 1, period: periods[pi], ...c });
            const end = at + hold;
            const cuts = [at, ...cues.filter(c => c.scene === j).flatMap(c => [c.start, c.end]).filter(x => x > at + 0.05 && x < end - 0.05), end]
              .sort((a, b) => a - b).filter((x, i, arr) => i === 0 || x - arr[i - 1] > 0.05);
            const img = {};
            for (let k = 0; k < cuts.length - 1; k++) {
              const cap = captionAt((cuts[k] + cuts[k + 1]) / 2);
              img[cap] ??= await sceneImage(el, W, H, cap, 'image/jpeg', bandOn);
              frames.push({ image: img[cap], seconds: cuts[k + 1] - cuts[k] });
            }
            at = end;
            if (pi === periods.length - 1) break;
            for (let f = 1; f < trN; f++) {
              setAnim({ j, race: { from: periods[pi], to: periods[pi + 1], t: f / trN } });
              await nextFrame();
              const tr = document.querySelector('.story-anim-stage svg.rs-post');
              frames.push({ image: await sceneImage(tr, W, H, captionAt(at), 'image/jpeg', bandOn), seconds: TR / trN });
              if (frames.length % 15 === 0) setMsg(`Drawing frame ${frames.length} (${Math.round((performance.now() - t0) / 1000)} s)…`);
              at += TR / trN;
            }
            frames.push({ image: frames[frames.length - 1].image, seconds: TR / trN });
            at = timing[j].start + (pi + 1) * (hold + TR);
          }
          setAnim(null);
          continue;
        }
        // data scenes animate in: bars grow, lines draw, map areas fill, numbers appear once final
        if (sc.kind === 'post' && sc.animate !== false && (sc.post?.data || []).length) {
          const animSecs = Math.min(1.8, timing[j].seconds * 0.5);
          const n = Math.max(2, Math.round(animSecs * FPS));
          for (let f = 0; f < n; f++) {
            setAnim({ j, p: f / (n - 1) });
            await nextFrame();
            const el = document.querySelector('.story-anim-stage svg.rs-post');
            frames.push({ image: await sceneImage(el, W, H, captionAt(at), 'image/jpeg', bandOn), seconds: 1 / FPS });
            at += 1 / FPS;
          }
          setAnim(null);
        }
        // the rest of the scene: one frame per caption change
        const svg = stageSvg(j);
        const cuts = [at, ...cues.filter(c => c.scene === j).flatMap(c => [c.start, c.end]).filter(x => x > at + 0.05 && x < timing[j].end - 0.05), timing[j].end]
          .sort((a, b) => a - b).filter((x, i, arr) => i === 0 || x - arr[i - 1] > 0.05);
        for (let k = 0; k < cuts.length - 1; k++) {
          frames.push({ image: await sceneImage(svg, W, H, captionAt((cuts[k] + cuts[k + 1]) / 2), 'image/jpeg', bandOn), seconds: cuts[k + 1] - cuts[k] });
        }
      }
      window.__rsVideoChecks = frameChecks;
      const bad = frameChecks.filter(c => c.level === 'fail');
      if (bad.length) throw new Error(`accuracy check failed on ${bad.length} frame check(s): ${bad.map(c => `${c.period}: ${c.text}`).slice(0, 3).join(' ')}`);
      downloadBlob(await postJson('/api/story/mp4', { name, frames, width: W, height: H, audio: audio?.data }), `${name}.mp4`);
      if (frameChecks.length) downloadText(frameChecks.map(c => `${c.level.toUpperCase()}\tscene ${c.scene}\t${c.period}\t${c.text}`).join('\n') + '\n', `${name}-frame-checks.txt`);
      setMsg(`Video saved: ${Math.round(total)} s${audio ? ' with your narration' : ''}${burn ? ', captions burned in' : ''}.${frameChecks.length ? ` ${frameChecks.filter(c => c.level === 'pass').length} of ${frameChecks.length} frame checks passed, none failed.` : ''}`);
    } catch (e) { setAnim(null); setMsg(`Video failed: ${e.message}`); }
    finally { setBusy(''); }
  };

  const pickAudio = (f) => {
    if (!f) { setAudio(null); return; }
    const r = new FileReader();
    r.onload = () => setAudio({ name: f.name, data: r.result });
    r.readAsDataURL(f);
  };

  const ledgerN = summarize(ledger.map(r => ({ level: r.status })));
  const storyN = summarize(storyChecks);
  const status = storyN.fail ? 'fail' : storyN.warn ? 'warn' : 'pass';
  const SIcon = ICON[status];

  return (
    <div className="story-preview">
      <div className="preview-tabs story-ptabs">
        {[['scene', 'Scene'], ['play', 'Play'], ['ledger', `Claims (${ledger.length})`], ['export', 'Export']].map(([k, l]) => (
          <button key={k} className={`preview-tab-btn${tab === k ? ' active' : ''}`} onClick={() => { setTab(k); setPlaying(false); }}>{l}</button>
        ))}
      </div>

      <div className={`story-status story-status-${status}`}>
        <SIcon size={15} />
        <span>{status === 'pass' ? 'Story checks pass' : `${storyN.fail ? `${storyN.fail} problem(s)` : ''}${storyN.fail && storyN.warn ? ', ' : ''}${storyN.warn ? `${storyN.warn} to look at` : ''}`}</span>
        <button className="btn btn-ghost btn-sm" onClick={() => setTab('ledger')}>Details</button>
      </div>

      {tab === 'scene' && scenes[i] && (
        <div className="story-current">
          <div className="story-nav">
            <button className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => setIdx(i - 1)}>Previous</button>
            <span>Scene {i + 1} of {scenes.length} · {Math.round(timing[i].seconds * 10) / 10} s</span>
            <button className="btn btn-ghost btn-sm" disabled={i === scenes.length - 1} onClick={() => setIdx(i + 1)}>Next</button>
          </div>
          <div className="story-frame"><SceneCard scene={scenes[i]} spec={sceneSpec(scenes[i], story)} /></div>
          {scenes[i].narration && <p className="story-narration">“{scenes[i].narration}”</p>}
        </div>
      )}

      {tab === 'play' && (
        <div className="story-player">
          <div className="story-frame story-frame-play">
            <SceneCard scene={scenes[playIdx]} spec={sceneSpec(scenes[playIdx], story)} />
            {cue && <div className="story-caption">{cue.text}</div>}
          </div>
          <div className="story-controls">
            <button className="btn btn-primary btn-sm" onClick={() => { if (t >= total) setT(0); setPlaying(p => !p); }}>
              {playing ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Play</>}
            </button>
            <input type="range" min={0} max={total} step={0.1} value={t} onChange={e => { setT(+e.target.value); spoken.current = -1; }} />
            <span className="story-time">{Math.floor(t)} / {Math.round(total)} s</span>
            <label className="story-check"><input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} /> <Volume2 size={13} /> Read aloud</label>
          </div>
          <div className="story-timeline">
            {timing.map((r, j) => (
              <button key={r.id} className={`story-tl-seg${j === playIdx ? ' active' : ''}`} style={{ flexGrow: r.seconds }}
                title={`Scene ${j + 1}: ${Math.round(r.seconds)} s`} onClick={() => { setT(r.start); spoken.current = -1; }}>{j + 1}</button>
            ))}
          </div>
          <p className="cve-hint">Read aloud uses this browser's voice, for timing only. For the final cut, attach a recorded or ElevenLabs narration under Export.</p>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="story-ledger">
          <ul className="post-checks-list">
            {storyChecks.map((c, k) => { const I = ICON[c.level]; return <li key={k} className={c.level}><I size={15} weight="fill" /> <span>{c.text}</span></li>; })}
          </ul>
          <div className="story-ledger-bar">
            <span>{ledger.length} claims · {ledgerN.pass} pass{ledgerN.warn ? ` · ${ledgerN.warn} to look at` : ''}{ledgerN.fail ? ` · ${ledgerN.fail} fail` : ''}</span>
            <button className="btn btn-ghost btn-sm" onClick={recheckAll} disabled={!!busy}>
              {busy === 'recheck' ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Re-check every number at the source
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => downloadText(ledgerMarkdown(story), `${name}-claim-ledger.md`, 'text/markdown')}><Download size={13} /> Ledger</button>
          </div>
          <table className="story-ltable">
            <thead><tr><th>#</th><th>Claim</th><th>Source</th><th>Check</th></tr></thead>
            <tbody>
              {ledger.map((r, k) => {
                const I = ICON[r.status];
                const src = r.where === 'On screen' ? sourceChecks[r.scene - 1] : null;
                const sn = src ? summarize(src) : null;
                return (
                  <tr key={k} className={`lr-${r.status}`} onClick={() => setIdx(r.scene - 1)}>
                    <td>{r.scene}<div className="lt-where">{r.where}</div><div className="lt-where">{r.kind}</div></td>
                    <td>{r.claim}{r.values && <div className="lt-vals">{r.values}</div>}{r.notes.map((n, x) => <div key={x} className="lt-note">{n}</div>)}
                      {src && src.filter(c => c.level !== 'pass').map((c, x) => <div key={`s${x}`} className="lt-note">{c.text}</div>)}</td>
                    <td>{r.source}{r.date && <div className="lt-where">as of {r.date}</div>}{r.sql && <div className="lt-where">query saved</div>}</td>
                    <td><I size={15} className={`pc-${r.status}`} />{sn && <div className={`lt-where pc-${sn.fail ? 'fail' : 'pass'}`}>{sn.fail ? 'source differs' : 'matches source'}</div>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'export' && (
        <div className="story-export">
          <div className="story-export-row">
            <div>
              <b>Carousel</b>
              <p>{scenes.length} images at {W} × {H}, plus captions (.srt) and the claim ledger, in one zip.</p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={exportCarousel} disabled={!!busy}>{busy === 'carousel' ? <Loader2 size={13} className="spin" /> : <Images size={13} />} Save carousel</button>
          </div>
          <div className="story-export-row">
            <div>
              <b>Video (MP4)</b>
              <p>{Math.round(total)} s at {W} × {H}, timed from the narration.</p>
              <label className="story-check"><input type="checkbox" checked={burn} onChange={e => setBurn(e.target.checked)} /> Burn in captions</label>
              <label className="story-check story-file">
                <input type="file" accept="audio/*" onChange={e => pickAudio(e.target.files?.[0])} />
                {audio ? `Narration: ${audio.name}` : 'Add narration audio (optional)'}
              </label>
            </div>
            <button className="btn btn-primary btn-sm" onClick={exportMp4} disabled={!!busy}>{busy === 'mp4' ? <Loader2 size={13} className="spin" /> : <Film size={13} />} Save video</button>
          </div>
          <div className="story-export-row">
            <div><b>Captions and ledger</b><p>Captions follow the script, line by line.</p></div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => downloadText(toSrt(story), `${name}.srt`)}><Download size={13} /> .srt</button>
              <button className="btn btn-ghost btn-sm" onClick={() => downloadText(ledgerMarkdown(story), `${name}-claim-ledger.md`, 'text/markdown')}><Download size={13} /> Ledger</button>
            </div>
          </div>
          {storyN.fail > 0 && <div className="dl-error">The story has {storyN.fail} failing check(s). You can still export, but fix them before posting.</div>}
          {busy && busy !== 'recheck' && <div className="cve-hint"><Loader2 size={12} className="spin" /> Rendering scenes…</div>}
        </div>
      )}
      {msg && <div className="story-msg">{msg}</div>}

      {/* The scene being animated, drawn off screen, one frame at a time */}
      {anim && scenes[anim.j] && (
        <div className="story-stage story-anim-stage" aria-hidden="true">
          <SceneCard scene={scenes[anim.j]} spec={{ ...sceneSpec(scenes[anim.j], story), ...(anim.p != null ? { _progress: anim.p } : {}), ...(anim.frame ? { frame: anim.frame } : {}), ...(anim.race ? { _race: anim.race } : {}) }} />
        </div>
      )}
      {/* Every scene, drawn off screen, for export */}
      <div className="story-stage" aria-hidden="true">
        {scenes.map((sc, j) => <div key={sc.id} data-scene={j}><SceneCard scene={sc} spec={sceneSpec(sc, story)} /></div>)}
      </div>
    </div>
  );
}

/** How to cite every Ateneo BUILD Database post in a story, one block per distinct citation. */
function citationText(story) {
  const seen = new Set(); const out = [];
  for (const sc of story?.scenes || []) {
    const c = sc?.post?.cite;
    if (!c?.text || seen.has(c.text)) continue;
    seen.add(c.text);
    out.push(`${sc.post.title || sc.id}\n${c.rule || ''}\n${c.text}`);
  }
  return out.length ? `How to cite\n\n${out.join('\n\n')}\n` : '';
}
