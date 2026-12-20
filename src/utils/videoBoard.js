/**
 * .vidboard files: a shot list for AI video. Each shot gets a keyframe (Gemini
 * image models, "Nano Banana"), then a clip (image-to-video on Replicate).
 * Approved clips are stitched into one MP4.
 */

export const VIDEO_BOARD_VERSION = 1;

export function newShotId() {
  return Math.random().toString(36).slice(2, 10);
}

export function newShot(fields = {}) {
  return {
    id: newShotId(),
    title: '',
    keyframePrompt: '',
    motionPrompt: '',
    matchPrevious: true,
    keyframe: null,
    keyframes: [],
    clip: null,
    clips: [],
    job: null,
    approved: false,
    note: '',
    ...fields,
  };
}

export function defaultVideoBoard(filename = 'video.vidboard') {
  return {
    version: VIDEO_BOARD_VERSION,
    type: 'vidboard',
    title: filename.replace(/\.vidboard$/, '').split('/').pop(),
    brief: '',
    style: '',
    aspectRatio: '16:9',
    keyframeModel: 'gemini-3-pro-image-preview',
    videoModel: 'gemini/omni-1.2-flash',
    duration: 6,
    resolution: '720p',
    audio: false,
    negativePrompt: 'text, captions, watermark, logo, distorted faces',
    shots: [newShot({ title: 'Opening shot' })],
    cuts: [],
    log: [],
  };
}

function arr(v) { return Array.isArray(v) ? v : []; }

export function normalizeVideoBoard(raw = {}, filename) {
  const base = defaultVideoBoard(filename);
  const b = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  b.shots = arr(b.shots).map((s) => ({ ...newShot(), ...s, id: s?.id || newShotId(), keyframes: arr(s?.keyframes), clips: arr(s?.clips) }));
  b.cuts = arr(b.cuts);
  b.log = arr(b.log).slice(-500);
  return b;
}

export function parseVideoBoard(content, filename) {
  if (!content || !String(content).trim()) return defaultVideoBoard(filename);
  try { return normalizeVideoBoard(JSON.parse(content), filename); } catch { return defaultVideoBoard(filename); }
}

export function serializeVideoBoard(board) {
  return JSON.stringify(board, null, 2) + '\n';
}

/** Where a shot is in the pipeline. */
export function shotStage(shot) {
  if (shot.job && !['failed', 'canceled'].includes(shot.job.status)) return 'rendering';
  if (shot.clip && shot.approved) return 'approved';
  if (shot.clip) return 'clip';
  if (shot.job && ['failed', 'canceled'].includes(shot.job.status)) return 'failed';
  if (shot.keyframe) return 'keyframe';
  return 'draft';
}

export const STAGES = [
  { id: 'draft', label: 'Needs keyframe' },
  { id: 'keyframe', label: 'Keyframe ready' },
  { id: 'rendering', label: 'Rendering' },
  { id: 'failed', label: 'Failed' },
  { id: 'clip', label: 'Clip ready' },
  { id: 'approved', label: 'Approved' },
];

export function slug(s, fallback = 'shot') {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || fallback;
}
