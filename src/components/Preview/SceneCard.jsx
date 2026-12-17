/**
 * SceneCard — one story scene as an SVG card the same size and look as a post.
 * Data scenes are PostCards; title, text and close scenes are drawn here.
 */
import { useMemo } from 'react';
import PostCard, { POST_FORMATS, resolveTheme, wrap, useFontsReady } from './PostCard.jsx';

export const STORY_SIZES = {
  portrait: { w: 1080, h: 1350 },
  square: { w: 1080, h: 1080 },
  landscape: { w: 1920, h: 1080 },
};

/** Post scenes in a landscape story draw at the post's landscape layout, scaled up to 1920. */
export function sceneSize(format) { return STORY_SIZES[format] || STORY_SIZES.portrait; }

function TextCard({ spec }) {
  const fontsReady = useFontsReady();
  const t = resolveTheme(spec);
  const { w: W, h: H } = sceneSize(spec.format);
  const wide = spec.format === 'landscape';
  const P = wide ? 120 : 84;
  const kind = spec.kind;

  const L = useMemo(() => {
    if (!fontsReady) return null;
    const big = kind === 'title' ? (wide ? 96 : 84) : kind === 'close' ? 54 : (wide ? 72 : 64);
    const textW = W - P * 2;
    const titleText = kind === 'close' ? (spec.title || 'Sources') : (spec.title || '');
    const title = wrap(titleText, `600 ${big}px ${t.serif}`, textW, kind === 'title' ? 4 : 5);
    const body = wrap(spec.body || '', `400 ${wide ? 34 : 32}px ${t.sans}`, textW * 0.92, 5);
    const disc = kind === 'close' ? wrap(spec.disclosure || '', `400 24px ${t.sans}`, textW, 6) : [];
    // Every credit is drawn. Shrink the type, then split into two columns, until the list fits above the disclosure.
    let srcs = [], sfs = 26, cols = 1;
    if (kind === 'close') {
      const list = spec.sourcesList || [];
      const avail = (H - P - 60 - disc.length * 34 - 40) - (P + 110 + (title.length - 1) * Math.round(big * 1.12) + 80) + 26;
      const fit = (fs, c) => {
        const colW = c === 1 ? textW - 28 : (textW - 60) / 2 - 28;
        const items = list.map(x => wrap(x.name, `400 ${fs}px ${t.sans}`, colW, 3));
        const hOf = (arr) => arr.reduce((a, ls) => a + ls.length * fs * 1.3 + fs * 0.7, 0);
        const per = Math.ceil(items.length / c);
        const hMax = Math.max(...Array.from({ length: c }, (_, k) => hOf(items.slice(k * per, (k + 1) * per))), 0);
        return { items, ok: hMax <= avail };
      };
      outer: for (const c of [1, 2]) for (let fs = 26; fs >= 15; fs -= 1) { const r = fit(fs, c); srcs = r.items; sfs = fs; cols = c; if (r.ok) break outer; }
    }
    return { big, title, body, srcs, disc, sfs, cols };
  }, [fontsReady, kind, spec.title, spec.body, spec.disclosure, JSON.stringify(spec.sourcesList), W, P, wide, t.serif]);

  if (!L) return <div className="post-card-loading" style={{ aspectRatio: `${W} / ${H}` }} />;
  const lh = Math.round(L.big * 1.12);
  const kicker = (spec.kicker || (kind === 'close' ? 'Where the numbers come from' : '')).toUpperCase();
  const credit = spec.credit || t.credit || 'Ateneo BUILD · Ateneo de Manila University';

  let body;
  if (kind === 'close') {
    const y0 = P + 110 + (L.title.length - 1) * lh + 80;
    const fs = L.sfs, per = Math.ceil(L.srcs.length / L.cols), colW = L.cols === 1 ? W - P * 2 : (W - P * 2 - 60) / 2;
    let y = y0;
    body = (
      <>
        {L.title.map((ln, i) => <text key={`t${i}`} x={P} y={P + 110 + i * lh} fontFamily={t.serif} fontSize={L.big} fontWeight={600} fill={t.ink}>{ln}</text>)}
        {L.srcs.map((lines, i) => {
          if (i % per === 0) y = y0;
          const x = P + Math.floor(i / per) * (colW + 60);
          const g = (
            <g key={`s${i}`} data-credit={i}>
              <rect x={x} y={y - fs * 0.62} width={fs * 0.38} height={fs * 0.38} fill={t.accent} />
              {lines.map((ln, j) => <text key={j} x={x + 28} y={y + j * fs * 1.3} fontFamily={t.sans} fontSize={fs} fill={t.ink}>{ln}</text>)}
            </g>
          );
          y += lines.length * fs * 1.3 + fs * 0.7;
          return g;
        })}
        <line x1={P} x2={W - P} y1={H - P - 60 - L.disc.length * 34 - 6} y2={H - P - 60 - L.disc.length * 34 - 6} stroke={t.rule} strokeWidth={1.5} />
        {L.disc.map((ln, i) => <text key={`d${i}`} x={P} y={H - P - 60 - (L.disc.length - 1 - i) * 34} fontFamily={t.sans} fontSize={24} fill={t.muted}>{ln}</text>)}
      </>
    );
  } else {
    const blockH = L.title.length * lh + (L.body.length ? 40 + L.body.length * 46 : 0);
    const top = kind === 'title' ? Math.max(P + 120, (H - blockH) / 2) : Math.max(P + 120, (H - blockH) / 2 - 40);
    body = (
      <>
        {kind === 'text' && <rect x={P} y={top - L.big * 0.9} width={8} height={L.title.length * lh} fill={t.accent} />}
        {L.title.map((ln, i) => (
          <text key={`t${i}`} x={kind === 'text' ? P + 40 : P} y={top + i * lh} fontFamily={t.serif} fontSize={L.big} fontWeight={600} fill={t.ink} letterSpacing="-0.8">{ln}</text>
        ))}
        {L.body.map((ln, i) => (
          <text key={`b${i}`} x={kind === 'text' ? P + 40 : P} y={top + (L.title.length - 1) * lh + 70 + i * 46} fontFamily={t.sans} fontSize={wide ? 34 : 32} fill={t.muted}>{ln}</text>
        ))}
      </>
    );
  }

  return (
    <svg className="rs-post rs-scene" viewBox={`0 0 ${W} ${H}`} width="100%" data-export-width={W} data-export-height={H}
      xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
      <rect width={W} height={H} fill={t.bg} />
      <rect x={0} y={0} width={W} height={kind === 'title' ? 18 : 10} fill={t.accent} />
      {kicker && <text x={P} y={P + 24} fontFamily={t.sans} fontSize={24} fontWeight={700} letterSpacing="2.6" fill={t.accent}>{kicker}</text>}
      {body}
      {spec.footer && <text x={P} y={H - P - 34} fontFamily={t.sans} fontSize={19} fill={t.muted}>{spec.footer}</text>}
      <text x={W - P} y={H - P + 10} textAnchor="end" fontFamily={t.sans} fontSize={21} fontWeight={700} fill={t.ink}>{credit.split('·')[0].trim()}</text>
      {credit.includes('·') && <text x={P} y={H - P + 10} fontFamily={t.sans} fontSize={19} fill={t.faint}>{credit.split('·').slice(1).join('·').trim()}</text>}
    </svg>
  );
}

export default function SceneCard({ scene, spec }) {
  if (scene.kind === 'post') {
    // landscape stories use the post's landscape layout
    // landscape stories: races draw on the full 1920 × 1080 video card, other posts on the landscape layout
    const s = spec.format === 'landscape' ? { ...spec, format: spec.chart === 'race' ? 'video' : 'landscape' } : spec;
    return <PostCard spec={s} />;
  }
  return <TextCard spec={spec} />;
}

export { POST_FORMATS };
