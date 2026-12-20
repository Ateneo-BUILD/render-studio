/**
 * Story mode: a scene plan built from the Ateneo BUILD Database answers.
 *
 * Carries the essentials of the Katipunan explainer workflow:
 *  - scene plan with narration; each scene's time comes from its narration length
 *  - claim ledger: every on-screen number tied to its query, source and date
 *  - accuracy checks per scene, plus narration numbers checked against what is on screen
 *  - version log: what changed, and which comment or review asked for it
 *  - a closing scene that names the sources and discloses AI help
 */
import { checkSpec, numbersIn, unsupportedNumbers, summarize } from './postChecks.js';
import { STORY_TEMPLATES } from './templates.js';

export const STORY_FORMATS = {
  portrait: { label: 'Portrait 1080 × 1350 (feeds, carousels)' },
  square: { label: 'Square 1080 × 1080' },
  landscape: { label: 'Landscape 16:9 (YouTube, slides)' },
};

export const DEFAULT_DISCLOSURE =
  'Made with Render Studio. Numbers come from public data through the Ateneo BUILD Database, each one traced to its source and re-checked before posting. AI helped draft the script; a person reviewed every claim.';

const WPM = 150; // narration pace, words per minute (about 2.5 words a second)

export const newId = () => Math.random().toString(36).slice(2, 9);

export function emptyStory(title = 'New story') {
  return {
    type: 'story',
    version: 1,
    title,
    format: 'portrait',
    theme: 'paper',
    disclosure: DEFAULT_DISCLOSURE,
    scenes: [
      { id: newId(), kind: 'title', kicker: 'Ateneo BUILD Database', title, body: '', narration: '' },
      { id: newId(), kind: 'close', narration: '' },
    ],
    versions: [],
  };
}

export function storyFromTemplate(tpl, title = 'New story') {
  const base = emptyStory(title);
  return {
    ...base,
    format: tpl.format || base.format,
    theme: tpl.theme || base.theme,
    ...(tpl.style ? { style: tpl.style } : {}),
    disclosure: tpl.disclosure || base.disclosure,
    template: tpl.id || tpl.name,
    scenes: tpl.scenes.map(sc => ({ id: newId(), narration: '', ...JSON.parse(JSON.stringify(sc)) })),
  };
}

export function parseStory(text) {
  const j = JSON.parse(text || '{}');
  if (j.type !== 'story') throw new Error('Not a story file');
  j.scenes = (j.scenes || []).map(sc => ({ id: sc.id || newId(), ...sc }));
  j.versions = j.versions || [];
  return j;
}

export const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/** Seconds on screen: from narration length when there is narration, else a reading pause. */
export function sceneSeconds(scene) {
  if (scene.seconds) return +scene.seconds;
  const w = words(scene.narration);
  if (w) return Math.max(3, Math.round((w / (WPM / 60) + 1.2) * 10) / 10);
  return scene.kind === 'post' ? 6 : scene.kind === 'close' ? 5 : 4;
}

export function storyTiming(story) {
  let t = 0;
  return (story.scenes || []).map(sc => { const s = sceneSeconds(sc); const row = { id: sc.id, start: t, end: t + s, seconds: s }; t += s; return row; });
}

/** The spec a scene is drawn with: story format and style win over the scene's own. */
export function sceneSpec(scene, story) {
  const look = { format: story.format || 'portrait', theme: story.theme || 'paper', ...(story.style ? { style: story.style } : {}) };
  if (scene.kind === 'post') return { ...(scene.post || {}), type: 'post', ...look };
  const sourcesList = (story.credits || []).length ? story.credits.map(c => (typeof c === 'string' ? { name: c, url: '' } : c)) : storySources(story);
  return { ...scene, ...look, disclosure: story.disclosure, storyTitle: story.title, sourcesList, footer: scene.kind === 'close' ? '' : (story.footer || '') };
}

/** Every source credited by any post scene, once. */
export function storySources(story) {
  const seen = new Map();
  for (const sc of story.scenes || []) {
    if (sc.kind !== 'post') continue;
    const p = sc.post || {};
    const names = (p.sources || []).length ? p.sources.map(s => s.title || s.id).filter(Boolean) : [p.source].filter(Boolean);
    for (const n of names) if (!seen.has(n)) seen.set(n, p.sources?.find(s => (s.title || s.id) === n)?.url || '');
  }
  return [...seen].map(([name, url]) => ({ name, url }));
}

// ── Captions ────────────────────────────────────────────────────────────────

/** Narration split into caption lines, each timed by its share of the scene's words. */
export function captionCues(story) {
  const timing = storyTiming(story);
  const cues = [];
  (story.scenes || []).forEach((sc, i) => {
    const text = String(sc.narration || '').trim();
    if (!text) return;
    const parts = text.match(/[^.!?]+[.!?]+["”’)]*|[^.!?]+$/g)?.map(x => x.trim()).filter(Boolean) || [text];
    // long sentences break at commas so a caption stays short
    const lines = parts.flatMap(p => words(p) > 16 ? p.split(/(?<=,)\s+/) : [p]);
    const total = lines.reduce((a, l) => a + words(l), 0) || 1;
    let t = timing[i].start;
    for (const l of lines) {
      const d = timing[i].seconds * words(l) / total;
      cues.push({ scene: i, start: t, end: t + d, text: l });
      t += d;
    }
  });
  return cues;
}

const srtTime = (s) => {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60, r = ms % 1000;
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(h)}:${p(m)}:${p(sec)},${p(r, 3)}`;
};

export function toSrt(story) {
  return captionCues(story).map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
}

// ── Claim ledger ────────────────────────────────────────────────────────────

/**
 * One row per claim. Post scenes give their answer (computed from the saved query);
 * narration numbers are checked against what is on screen in the same scene;
 * text and title scenes list their own claims, which a person marks as cited or opinion.
 */
export function buildLedger(story) {
  const rows = [];
  (story.scenes || []).forEach((sc, i) => {
    const n = i + 1;
    if (sc.kind === 'post') {
      const p = sc.post || {};
      const checks = checkSpec(p);
      const s = summarize(checks);
      rows.push({
        scene: n, where: 'On screen', claim: p.answer || p.title || '(no answer yet)',
        values: numbersIn(p.answer).map(c => c.raw).join(', '),
        source: p.source || '', sql: p.sql || '', date: p.queriedAt || '',
        kind: p.sql ? 'computed' : 'cited',
        status: s.fail ? 'fail' : s.warn ? 'warn' : 'pass',
        notes: checks.filter(c => c.level !== 'pass').map(c => c.text),
      });
      if (String(sc.narration || '').trim()) {
        const onScreen = [...(p.data || []), ...numbersIn(`${p.answer || ''} ${p.title || ''}`).map(c => ({ value: c.value }))];
        const { claims, unmatched } = unsupportedNumbers(sc.narration, onScreen);
        if (claims.length) rows.push({
          scene: n, where: 'Narration', claim: sc.narration, values: claims.map(c => c.raw).join(', '),
          source: p.source || '', sql: p.sql || '', date: p.queriedAt || '', kind: 'computed',
          status: unmatched.length ? 'fail' : 'pass',
          notes: unmatched.length ? [`Narration says ${unmatched.map(c => `“${c.raw}”`).join(', ')}, which is not on screen in this scene.`] : [],
        });
      }
    } else {
      for (const c of sc.claims || []) rows.push({
        scene: n, where: 'On screen', claim: c.text, values: numbersIn(c.text).map(x => x.raw).join(', '),
        source: c.source || '', sql: '', date: c.date || '', kind: c.kind || 'cited',
        status: c.kind === 'opinion' ? 'pass' : c.source ? 'pass' : 'warn',
        notes: c.kind !== 'opinion' && !c.source ? ['A cited claim needs a source.'] : [],
      });
      const nums = numbersIn(`${sc.title || ''} ${sc.body || ''} ${sc.narration || ''}`)
        .filter(c => !(c.scale === 1 && !c.pct && Number.isInteger(c.value) && c.value < 10));
      const covered = (sc.claims || []).flatMap(c => numbersIn(c.text));
      const loose = nums.filter(c => !covered.some(k => Math.abs(k.value - c.value) < 1e-9));
      if (loose.length) rows.push({
        scene: n, where: sc.kind === 'close' ? 'Close' : 'Text', claim: [sc.title, sc.body, sc.narration].filter(Boolean).join(' / '),
        values: loose.map(c => c.raw).join(', '), source: '', sql: '', date: '', kind: 'unsourced', status: 'fail',
        notes: [`${loose.map(c => `“${c.raw}”`).join(', ')} has no claim entry. Add a claim with its source, or move the number to a data scene.`],
      });
    }
  });
  return rows;
}

/** Story-level checks, on top of each scene's own. */
export function checkStory(story) {
  const out = [];
  const scenes = story.scenes || [];
  const posts = scenes.filter(s => s.kind === 'post');
  const empty = posts.filter(s => !(s.post?.data || []).length);
  if (!posts.length) out.push({ level: 'warn', text: 'No data scenes yet. Add one from the Ateneo BUILD Database.' });
  if (empty.length) out.push({ level: 'fail', text: `${empty.length} data scene(s) have no data yet.` });
  const ledger = buildLedger(story);
  const bad = ledger.filter(r => r.status === 'fail');
  const meh = ledger.filter(r => r.status === 'warn');
  if (bad.length) out.push({ level: 'fail', text: `${bad.length} claim(s) fail: scene ${[...new Set(bad.map(r => r.scene))].join(', ')}.` });
  if (meh.length) out.push({ level: 'warn', text: `${meh.length} claim(s) to look at: scene ${[...new Set(meh.map(r => r.scene))].join(', ')}.` });
  if (!bad.length && !meh.length && posts.length && !empty.length) out.push({ level: 'pass', text: `All ${ledger.length} claims check out against their scene data.` });
  const close = scenes[scenes.length - 1];
  if (!close || close.kind !== 'close') out.push({ level: 'warn', text: 'The story should end on a close scene with sources and the AI disclosure.' });
  else if (!String(story.disclosure || '').trim()) out.push({ level: 'warn', text: 'The close scene has no disclosure line.' });
  else out.push({ level: 'pass', text: 'Ends with sources and the disclosure.' });
  const noSql = posts.filter(s => !s.post?.sql && !s.post?.displayOnly && (s.post?.data || []).length);
  if (noSql.length) out.push({ level: 'warn', text: `${noSql.length} data scene(s) have no saved query, so they can't be re-checked.` });
  const total = storyTiming(story).reduce((a, r) => a + r.seconds, 0);
  out.push({ level: 'pass', text: `Runs ${Math.round(total)} s across ${scenes.length} scenes.` });
  return out;
}

export function ledgerMarkdown(story) {
  const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const rows = buildLedger(story);
  const lines = [
    `# Claim ledger: ${story.title}`,
    '',
    `Generated ${new Date().toISOString().slice(0, 10)} by Render Studio. One row per claim.`,
    '',
    '| Scene | Where | Claim | Values | Kind | Source | Data date | Check |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.scene} | ${r.where} | ${esc(r.claim)} | ${esc(r.values)} | ${r.kind} | ${esc(r.source)} | ${r.date} | ${r.status}${r.notes.length ? `: ${esc(r.notes.join(' '))}` : ''} |`),
    '',
    '## Queries',
    '',
    ...rows.filter(r => r.sql && r.where === 'On screen').flatMap(r => [`Scene ${r.scene}:`, '', '```sql', r.sql, '```', '']),
    '## Versions',
    '',
    '| Version | Date | Change | Trigger |',
    '|---|---|---|---|',
    ...(story.versions || []).map(v => `| ${esc(v.v)} | ${v.date} | ${esc(v.change)} | ${esc(v.trigger)} |`),
  ];
  return lines.join('\n');
}

export { STORY_TEMPLATES };
