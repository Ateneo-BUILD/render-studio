/**
 * Templates: reusable layouts for posts and scene plans for stories.
 * A template carries layout and look only. Numbers always come from a query,
 * so applying a template never changes data, SQL or sources.
 */

/** Post fields a template may set. Data, SQL, sources, answer and title are never touched. */
export const POST_LAYOUT_KEYS = ['format', 'chart', 'theme', 'style', 'kicker', 'credit', 'keepOrder'];

export const POST_TEMPLATES = [
  { id: 'ranking', name: 'Ranking, square', fields: { format: 'square', chart: 'bar', keepOrder: undefined } },
  { id: 'trend', name: 'Trend, portrait', fields: { format: 'portrait', chart: 'line', keepOrder: true } },
  { id: 'big-number', name: 'Big number, square', fields: { format: 'square', chart: 'kpi', keepOrder: true } },
  { id: 'tiles', name: 'Headline numbers, slide 16:9', fields: { format: 'video', chart: 'tiles', keepOrder: true } },
  { id: 'map', name: 'Map, portrait', fields: { format: 'portrait', chart: 'map', keepOrder: true } },
  { id: 'wide', name: 'Ranking, wide (link preview)', fields: { format: 'landscape', chart: 'bar', keepOrder: undefined } },
];

export function applyPostTemplate(spec, fields) {
  const next = { ...spec };
  for (const k of POST_LAYOUT_KEYS) if (k in fields) {
    if (fields[k] === undefined) delete next[k]; else next[k] = fields[k];
  }
  // a map needs place codes; keep the old chart if the data has none
  if (next.chart === 'map' && !(spec.data || []).some(d => d.code)) next.chart = spec.chart || 'bar';
  return next;
}

export function postLayoutOf(spec) {
  const f = {};
  for (const k of POST_LAYOUT_KEYS) if (spec[k] !== undefined) f[k] = spec[k];
  return f;
}

// ── Story templates (scene plans) ───────────────────────────────────────────

const post = (chart, hint) => ({ kind: 'post', hint, post: { type: 'post', chart, title: '', answer: '', data: [] } });

export const STORY_TEMPLATES = [
  {
    id: 'explainer',
    name: 'Explainer (about 60 s)',
    about: 'Hook, three data scenes, a map, what it means, close. The Katipunan explainer shape.',
    format: 'portrait',
    scenes: [
      { kind: 'title', kicker: 'Explainer', title: 'The question in one line', body: 'Why it matters to the viewer.', narration: 'Open with the question people already ask.' },
      post('bar', 'The biggest numbers: who or where leads'),
      post('line', 'How it changed over time'),
      post('map', 'Where it happens'),
      { kind: 'text', kicker: 'What it means', title: 'One plain sentence that follows from the numbers.', body: '', narration: '' },
      { kind: 'close' },
    ],
  },
  {
    id: 'carousel',
    name: 'Carousel (5 slides)',
    about: 'Cover, three posts, sources. For Facebook, Instagram and LinkedIn.',
    format: 'portrait',
    scenes: [
      { kind: 'title', kicker: 'Ateneo BUILD Database', title: 'Cover question', body: 'Swipe for the numbers.' },
      post('bar', 'First answer'),
      post('kpi', 'One number to remember'),
      post('line', 'The trend'),
      { kind: 'close' },
    ],
  },
  {
    id: 'compare',
    name: 'Two places compared',
    about: 'Title, the same measure for two places over time, then a map for context.',
    format: 'square',
    scenes: [
      { kind: 'title', kicker: 'Compare', title: 'How do these two places differ?', body: '' },
      post('line', 'Place A over time'),
      post('line', 'Place B over time'),
      post('map', 'Every province for context'),
      { kind: 'close' },
    ],
  },
];

/** A story stripped down to its plan: scenes keep kind, layout and hints, never data or claims. */
export function storyPlanOf(story) {
  return {
    format: story.format, theme: story.theme, style: story.style, disclosure: story.disclosure,
    scenes: (story.scenes || []).map(sc => sc.kind === 'post'
      ? { kind: 'post', hint: sc.post?.title || sc.hint || '', post: { type: 'post', chart: sc.post?.chart || 'bar', kicker: sc.post?.kicker || '', title: '', answer: '', data: [] } }
      : { kind: sc.kind, kicker: sc.kicker || '', title: sc.kind === 'close' ? '' : (sc.title || ''), body: '' }),
  };
}
