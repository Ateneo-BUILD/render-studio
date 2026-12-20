/**
 * StoryEditor — build a short data story from the Ateneo BUILD Database answers.
 * Left: story settings, scene plan, the selected scene, and the version log.
 * The preview panel shows the selected scene, play mode, the claim ledger and exports.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import useStore from '../../store/index.js';
import * as api from '../../api.js';
import EditorToolbar from './EditorToolbar.jsx';
import StylePicker, { loadLibrary, updateLibrary } from './StylePicker.jsx';
import { PostFields } from './ChartVisualEditor.jsx';
import { PDC_STARTERS } from '../../utils/pdcStarters.js';
import { pdcAsk, pdcQuery, guessShape, buildPostSpec, codeColumn, withCoverage } from '../../utils/pdc.js';
import {
  parseStory, newId, sceneSeconds, sceneSpec, words, storyFromTemplate, storyTiming,
  STORY_FORMATS, STORY_TEMPLATES, DEFAULT_DISCLOSURE,
} from '../../utils/story.js';
import { storyPlanOf } from '../../utils/templates.js';
import { aqSeries, aqPostSpec, AQ_VIEWS } from '../../utils/aq.js';
import { ChevronUp, ChevronDown, Trash2, Plus, Loader2, Search, Type, BarChart2, FileText, Flag, Copy } from '../../icons.jsx';

const KIND = {
  title: { label: 'Title', icon: Type },
  post: { label: 'Data', icon: BarChart2 },
  text: { label: 'Text', icon: FileText },
  close: { label: 'Close', icon: Flag },
};

const fmtSecs = (s) => `${Math.round(s * 10) / 10} s`;

export function useStoryScene(fileId) {
  const idx = useStore(s => s.storySceneIdx?.[fileId] ?? 0);
  const setIdx = useCallback((i) => useStore.setState(s => ({ storySceneIdx: { ...(s.storySceneIdx || {}), [fileId]: i } })), [fileId]);
  return [idx, setIdx];
}

function Field({ label, children, hint }) {
  return (
    <div className="cve-field">
      <span className="cve-label">{label}</span>
      {children}
      {hint && <span className="cve-hint">{hint}</span>}
    </div>
  );
}

// ── Fill a data scene from the Ateneo BUILD Database ──────────────────────────────────

function FillFromData({ onPost, projectPosts, want }) {
  const projectId = useStore(s => s.activeProjectId);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const run = async (question, fn, hint, kicker) => {
    setBusy(question); setErr('');
    try {
      const result = await fn();
      let h = hint || result.plan || {};
      // a template's map slot draws a map when the answer has place codes
      if (want === 'map' && codeColumn(result)) h = { ...h, chart: 'map' };
      const shape = guessShape(result, h);
      onPost(await withCoverage(buildPostSpec({ question, result, shape, unit: h.unit || '', kicker: kicker || '', caveat: h.caveat })));
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); }
  };
  const fromFile = async (name) => {
    if (!name) return;
    setBusy(name); setErr('');
    try {
      const r = await api.readFile(projectId, name);
      const spec = JSON.parse(r.content);
      if (spec.type !== 'post') throw new Error('That chart is not a post card.');
      onPost(spec);
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); }
  };
  return (
    <div className="story-fill">
      <div className="story-fill-ask">
        <Search size={14} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Ask the Ateneo BUILD Database a question"
          onKeyDown={e => e.key === 'Enter' && q.trim() && run(q.trim(), () => pdcAsk(q.trim()))} />
        <button className="btn btn-primary btn-sm" disabled={!q.trim() || !!busy} onClick={() => run(q.trim(), () => pdcAsk(q.trim()))}>Ask</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
        <select className="cve-input" value="" disabled={!!busy}
          onChange={e => { const s = PDC_STARTERS.find(x => x.id === e.target.value); if (s) run(s.question, () => pdcQuery(s.sql), s, s.topic); }}>
          <option value="">Or pick a tested question…</option>
          {[...new Set(PDC_STARTERS.map(s => s.topic))].map(t => (
            <optgroup key={t} label={t}>{PDC_STARTERS.filter(s => s.topic === t).map(s => <option key={s.id} value={s.id}>{s.question}</option>)}</optgroup>
          ))}
        </select>
        <select className="cve-input" value="" disabled={!!busy}
          onChange={async e => { const v = e.target.value; if (!v) return; setBusy('air sensors'); setErr(''); try { onPost(aqPostSpec(await aqSeries(3), v)); } catch (x) { setErr(x.message); } finally { setBusy(''); } }}>
          <option value="">Or live air sensors (last 3 days)…</option>
          {AQ_VIEWS.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
        {projectPosts.length > 0 && (
          <select className="cve-input" value="" disabled={!!busy} onChange={e => fromFile(e.target.value)}>
            <option value="">Or use a post in this project…</option>
            {projectPosts.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        )}
      </div>
      {busy && <div className="cve-hint"><Loader2 size={12} className="spin" /> Looking up “{busy}”…</div>}
      {err && <div className="dl-error">{err}</div>}
    </div>
  );
}

// ── Claims on text and title scenes ─────────────────────────────────────────

function ClaimsEditor({ claims = [], onChange }) {
  const set = (i, k, v) => onChange(claims.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  return (
    <div className="story-claims">
      {claims.map((c, i) => (
        <div key={i} className="story-claim">
          <input className="cve-input" value={c.text || ''} placeholder="The claim, as said on screen" onChange={e => set(i, 'text', e.target.value)} />
          <div style={{ display: 'flex', gap: 6 }}>
            <select className="cve-input" value={c.kind || 'cited'} onChange={e => set(i, 'kind', e.target.value)} style={{ maxWidth: 130 }}>
              <option value="cited">Cited</option>
              <option value="computed">Computed</option>
              <option value="opinion">Our reading</option>
            </select>
            <input className="cve-input" value={c.source || ''} placeholder="Source (title or link)" onChange={e => set(i, 'source', e.target.value)} />
            <button className="btn-icon" title="Remove claim" onClick={() => onChange(claims.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      <button className="btn btn-ghost btn-sm" onClick={() => onChange([...claims, { text: '', kind: 'cited', source: '' }])}><Plus size={13} /> Add claim</button>
    </div>
  );
}

// ── Version log ─────────────────────────────────────────────────────────────

function VersionLog({ versions = [], onAdd, onRemove }) {
  const [change, setChange] = useState('');
  const [trigger, setTrigger] = useState('');
  const next = `v${versions.length + 1}`;
  return (
    <div className="story-versions">
      {versions.length > 0 && (
        <table className="story-vtable">
          <thead><tr><th>Version</th><th>Date</th><th>Change</th><th>Trigger</th><th /></tr></thead>
          <tbody>
            {versions.map((v, i) => (
              <tr key={i}><td>{v.v}</td><td>{v.date}</td><td>{v.change}</td><td>{v.trigger}</td>
                <td><button className="btn-icon" title="Remove" onClick={() => onRemove(i)}><Trash2 size={13} /></button></td></tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="story-vform">
        <input className="cve-input" value={change} placeholder={`${next}: what changed`} onChange={e => setChange(e.target.value)} />
        <input className="cve-input" value={trigger} placeholder="Trigger: comment, reviewer or reason" onChange={e => setTrigger(e.target.value)} />
        <button className="btn btn-primary btn-sm" disabled={!change.trim()}
          onClick={() => { onAdd({ v: next, date: new Date().toISOString().slice(0, 10), change: change.trim(), trigger: trigger.trim() }); setChange(''); setTrigger(''); }}>
          Log {next}
        </button>
      </div>
    </div>
  );
}

// ── Editor ──────────────────────────────────────────────────────────────────

export default function StoryEditor({ fileId }) {
  const content = useStore(s => s.openFiles.find(f => f.id === fileId)?.content ?? '');
  const file = useStore(s => s.openFiles.find(f => f.id === fileId));
  const updateFile = useStore(s => s.updateFileContent);
  const saveFile = useStore(s => s.saveFile);
  const projectId = useStore(s => s.activeProjectId);
  const projectFiles = useStore(s => s.projectFiles);
  const [idx, setIdx] = useStoryScene(fileId);
  const [section, setSection] = useState('scene');
  const [savedTpl, setSavedTpl] = useState([]);
  const [tplMsg, setTplMsg] = useState('');

  const parsed = useMemo(() => { try { return { story: parseStory(content) }; } catch (e) { return { error: e.message }; } }, [content]);
  const story = parsed.story;

  useEffect(() => { let a = true; loadLibrary(projectId).then(l => a && setSavedTpl(l.templates.filter(t => t.kind === 'story'))); return () => { a = false; }; }, [projectId]);

  const commit = useCallback((next) => {
    updateFile(fileId, JSON.stringify(next, null, 2));
    clearTimeout(commit._t);
    commit._t = setTimeout(() => saveFile(fileId), 900);
  }, [fileId, updateFile, saveFile]);

  if (!story) {
    return (
      <div className="editor-inner">
        <EditorToolbar ext="story" filename={file?.name || ''} isDirty={file?.isDirty} />
        <div className="story-error">This story file can't be read: {parsed.error}.
          <button className="btn btn-primary btn-sm" onClick={() => commit(storyFromTemplate(STORY_TEMPLATES[0], 'New story'))}>Start a new explainer</button>
        </div>
      </div>
    );
  }

  const scenes = story.scenes || [];
  const i = Math.min(idx, scenes.length - 1);
  const scene = scenes[i];
  const timing = storyTiming(story);
  const total = timing.reduce((a, r) => a + r.seconds, 0);
  const setStory = (patch) => commit({ ...story, ...patch });
  const setScene = (patch) => commit({ ...story, scenes: scenes.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const move = (j, d) => {
    const k = j + d;
    if (k < 0 || k >= scenes.length) return;
    const next = [...scenes]; [next[j], next[k]] = [next[k], next[j]];
    commit({ ...story, scenes: next }); setIdx(k);
  };
  const remove = (j) => { commit({ ...story, scenes: scenes.filter((_, x) => x !== j) }); setIdx(Math.max(0, j - 1)); };
  const add = (kind) => {
    const sc = kind === 'post'
      ? { id: newId(), kind, narration: '', post: { type: 'post', chart: 'bar', title: '', answer: '', data: [] } }
      : { id: newId(), kind, kicker: '', title: kind === 'close' ? 'Sources' : '', body: '', narration: '', claims: [] };
    const at = scenes[scenes.length - 1]?.kind === 'close' && kind !== 'close' ? scenes.length - 1 : scenes.length;
    const next = [...scenes]; next.splice(at, 0, sc);
    commit({ ...story, scenes: next }); setIdx(at); setSection('scene');
  };
  const projectPosts = projectFiles.filter(f => f.name.endsWith('.chart')).map(f => f.name);

  const applyTemplate = (id) => {
    const tpl = [...STORY_TEMPLATES, ...savedTpl].find(t => t.id === id);
    if (!tpl) return;
    const keep = scenes.filter(s => s.kind === 'post' && (s.post?.data || []).length);
    const fresh = storyFromTemplate(tpl.plan ? { ...tpl.plan, id: tpl.id } : tpl, story.title);
    // keep data scenes already filled: they take the template's empty data slots in order
    let k = 0;
    fresh.scenes = fresh.scenes.map(s => (s.kind === 'post' && k < keep.length ? { ...keep[k++], id: s.id } : s));
    commit({ ...story, ...fresh, title: story.title, versions: story.versions });
    setIdx(0);
  };
  const saveAsTemplate = async () => {
    const name = `${story.title || 'Story'} plan`;
    const lib = await updateLibrary(projectId, cur => ({ ...cur, templates: [...cur.templates, { id: `story-${Date.now().toString(36)}`, kind: 'story', name, plan: storyPlanOf(story) }] }));
    setSavedTpl(lib.templates.filter(t => t.kind === 'story'));
    setTplMsg(`Saved “${name}”. It keeps the scene plan and look, never the data.`);
    setTimeout(() => setTplMsg(''), 3500);
  };

  const spec = scene ? sceneSpec(scene, story) : null;

  return (
    <div className="editor-inner story-editor">
      <EditorToolbar ext="story" filename={file?.name || ''} isDirty={file?.isDirty} />
      <div className="story-body">
        <div className="story-head">
          <input className="story-title-input" value={story.title || ''} placeholder="Story title" onChange={e => setStory({ title: e.target.value })} />
          <div className="story-meta">{scenes.length} scenes · {fmtSecs(total)} · {(story.versions || []).length ? story.versions[story.versions.length - 1].v : 'draft'}</div>
        </div>

        <div className="story-strip">
          {scenes.map((s, j) => {
            const K = KIND[s.kind] || KIND.text;
            const empty = s.kind === 'post' && !(s.post?.data || []).length;
            return (
              <button key={s.id} className={`story-chip${j === i ? ' active' : ''}${empty ? ' empty' : ''}`} onClick={() => { setIdx(j); setSection('scene'); }}>
                <span className="story-chip-n">{j + 1}</span>
                <K.icon size={13} />
                <span className="story-chip-t">{s.kind === 'post' ? (s.post?.title || 'Empty data scene') : (s.title || K.label)}</span>
                <span className="story-chip-s">{fmtSecs(timing[j].seconds)}</span>
              </button>
            );
          })}
          <div className="story-add">
            <span className="cve-label">Add</span>
            {['post', 'title', 'text', 'close'].map(k => (
              <button key={k} className="btn btn-ghost btn-sm" onClick={() => add(k)}><Plus size={12} /> {KIND[k].label}</button>
            ))}
          </div>
        </div>

        <div className="story-tabs preview-tabs">
          {[['scene', `Scene ${i + 1}`], ['look', 'Look and template'], ['versions', `Versions (${(story.versions || []).length})`]].map(([k, l]) => (
            <button key={k} className={`preview-tab-btn${section === k ? ' active' : ''}`} onClick={() => setSection(k)}>{l}</button>
          ))}
        </div>

        {section === 'scene' && scene && (
          <div className="story-scene">
            <div className="story-scene-bar">
              <span className="story-kind">{(KIND[scene.kind] || KIND.text).label} scene</span>
              <button className="btn-icon" title="Move earlier" onClick={() => move(i, -1)} disabled={i === 0}><ChevronUp size={15} /></button>
              <button className="btn-icon" title="Move later" onClick={() => move(i, 1)} disabled={i === scenes.length - 1}><ChevronDown size={15} /></button>
              <button className="btn-icon" title="Duplicate" onClick={() => { const next = [...scenes]; next.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(scene)), id: newId() }); commit({ ...story, scenes: next }); setIdx(i + 1); }}><Copy size={14} /></button>
              <button className="btn-icon" title="Delete scene" onClick={() => remove(i)} disabled={scenes.length <= 1}><Trash2 size={14} /></button>
            </div>

            <Field label="Narration" hint={`${words(scene.narration)} words · ${fmtSecs(sceneSeconds(scene))} on screen${scene.seconds ? ' (set by hand)' : words(scene.narration) ? ' at 150 words a minute' : ''}. Numbers you say are checked against this scene.`}>
              <textarea className="cve-input cve-textarea" rows={3} value={scene.narration || ''} placeholder="What the voice says while this scene is on screen"
                onChange={e => setScene({ narration: e.target.value })} />
            </Field>
            <Field label="Seconds on screen (blank = from narration)">
              <input className="cve-input" type="number" min="1" max="60" step="0.5" value={scene.seconds || ''} style={{ maxWidth: 120 }}
                onChange={e => setScene({ seconds: e.target.value ? +e.target.value : undefined })} />
            </Field>

            {scene.kind === 'post' && (
              <>
                <label className="story-check"><input type="checkbox" checked={scene.animate !== false} onChange={e => setScene({ animate: e.target.checked })} /> Animate in the video (bars grow, lines draw, map fills; numbers appear only at their final value)</label>
                {scene.hint && !(scene.post?.data || []).length && <div className="story-hint">Template slot: {scene.hint}</div>}
                <Field label={(scene.post?.data || []).length ? 'Replace the data' : 'Fill this scene with data'}>
                  <FillFromData projectPosts={projectPosts} want={(scene.post?.data || []).length ? null : scene.post?.chart}
                    onPost={(p) => setScene({ post: p })} />
                </Field>
                {(scene.post?.data || []).length > 0 && (
                  <PostFields inStory spec={scene.post} checkAs={spec} svgSelector=".story-current svg.rs-post"
                    onChange={(p) => setScene({ post: p })} />
                )}
              </>
            )}

            {scene.kind !== 'post' && (
              <>
                <Field label="Kicker"><input className="cve-input" value={scene.kicker || ''} onChange={e => setScene({ kicker: e.target.value })} /></Field>
                <Field label={scene.kind === 'close' ? 'Heading' : 'Headline'}>
                  <textarea className="cve-input cve-textarea" rows={2} value={scene.title || ''} onChange={e => setScene({ title: e.target.value })} />
                </Field>
                {scene.kind !== 'close' && (
                  <Field label="Body"><textarea className="cve-input cve-textarea" rows={2} value={scene.body || ''} onChange={e => setScene({ body: e.target.value })} /></Field>
                )}
                {scene.kind === 'close' ? (
                  <Field label="Disclosure (shown on the close)" hint="The sources list fills itself from the data scenes.">
                    <textarea className="cve-input cve-textarea" rows={3} value={story.disclosure ?? ''} onChange={e => setStory({ disclosure: e.target.value })} />
                    {story.disclosure !== DEFAULT_DISCLOSURE && <button className="btn btn-ghost btn-sm" onClick={() => setStory({ disclosure: DEFAULT_DISCLOSURE })}>Use the standard wording</button>}
                  </Field>
                ) : (
                  <Field label="Claims on this scene" hint="Any number or fact on a text scene needs a claim with its source, or it fails the ledger.">
                    <ClaimsEditor claims={scene.claims || []} onChange={(c) => setScene({ claims: c })} />
                  </Field>
                )}
              </>
            )}
          </div>
        )}

        {section === 'look' && (
          <div className="story-scene">
            <Field label="Size">
              <select className="cve-input" value={story.format || 'portrait'} onChange={e => setStory({ format: e.target.value })}>
                {Object.entries(STORY_FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
              </select>
            </Field>
            <Field label="Style (applies to every scene)">
              <StylePicker spec={{ theme: story.theme, style: story.style }} onChange={(s) => setStory({ theme: s.theme, style: s.style })} />
            </Field>
            <Field label="Template" hint="Applying a template changes the scene plan and look. Data scenes you already filled are kept, in order.">
              <div style={{ display: 'flex', gap: 8 }}>
                <select className="cve-input" value="" onChange={e => applyTemplate(e.target.value)}>
                  <option value="">Apply a scene plan…</option>
                  <optgroup label="Built in">{STORY_TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
                  {savedTpl.length > 0 && <optgroup label="Saved in this project">{savedTpl.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
                </select>
                <button className="btn btn-ghost btn-sm" onClick={saveAsTemplate} disabled={!projectId} style={{ whiteSpace: 'nowrap' }}>Save as template</button>
              </div>
              {tplMsg && <span className="cve-hint">{tplMsg}</span>}
              <ul className="story-tpl-list">
                {STORY_TEMPLATES.map(t => <li key={t.id}><b>{t.name}.</b> {t.about}</li>)}
              </ul>
            </Field>
          </div>
        )}

        {section === 'versions' && (
          <div className="story-scene">
            <p className="cve-hint">Log each revision with what triggered it (a comment, a reviewer, a data refresh). The log goes into the claim ledger export, so each change can be traced back for the paper.</p>
            <VersionLog versions={story.versions || []}
              onAdd={(v) => setStory({ versions: [...(story.versions || []), v] })}
              onRemove={(j) => setStory({ versions: story.versions.filter((_, x) => x !== j) })} />
          </div>
        )}
      </div>
    </div>
  );
}
