/**
 * Video board: plan shots, make a keyframe per shot with Gemini image models
 * (Nano Banana), turn each keyframe into a clip with an image-to-video model on
 * Replicate, then stitch the clips into one MP4 with ffmpeg.
 *
 * Everything a board makes is saved into the project (Drive or local folder),
 * so Replicate's one-hour output links never matter.
 *
 * Settings: GEMINI_API_KEY (keyframes, shot planning, Omni Flash clips through
 * the Gemini API), REPLICATE_API_TOKEN (optional: Veo, Kling and Wan on Replicate).
 */

import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);

const REPLICATE_API = 'https://api.replicate.com/v1';
const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';

export const KEYFRAME_MODELS = [
  { id: 'gemini-3-pro-image-preview', name: 'Nano Banana Pro' },
  { id: 'gemini-2.5-flash-image', name: 'Nano Banana' },
];

/**
 * Gemini Omni Flash through the Gemini API (Interactions). Uses GEMINI_API_KEY,
 * so clips work without a Replicate token. Google shut down the Veo 3.1 preview
 * models on the Gemini API in October 2026; Omni Flash replaces them there.
 * Omni always makes sound and takes 3 to 15 seconds.
 */
const GEMINI_VIDEO_MODELS = [
  { id: 'gemini/omni-1.2-flash', model: 'gemini-omni-1.2-flash', name: 'Gemini Omni 1.2 Flash' },
  { id: 'gemini/omni-1.1-flash', model: 'gemini-omni-1.1-flash', name: 'Gemini Omni 1.1 Flash' },
].map((m) => ({ ...m, provider: 'gemini', durations: [4, 6, 8, 10, 15], audio: true, aspects: ['16:9', '9:16'] }));

/**
 * Image-to-video models on Replicate. `build` maps the board's shot settings to
 * each model's own input names.
 */
const REPLICATE_VIDEO_MODELS = [
  {
    id: 'google/veo-3.1-fast', name: 'Veo 3.1 Fast', durations: [4, 6, 8], audio: true,
    aspects: ['16:9', '9:16'],
    build: ({ prompt, image, duration, aspectRatio, negativePrompt, audio, resolution }) => ({
      prompt, image, duration, aspect_ratio: aspectRatio, resolution: resolution || '720p',
      generate_audio: Boolean(audio), ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
    }),
  },
  {
    id: 'google/veo-3.1', name: 'Veo 3.1', durations: [4, 6, 8], audio: true,
    aspects: ['16:9', '9:16'],
    build: ({ prompt, image, duration, aspectRatio, negativePrompt, audio, resolution }) => ({
      prompt, image, duration, aspect_ratio: aspectRatio, resolution: resolution || '720p',
      generate_audio: Boolean(audio), ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
    }),
  },
  {
    id: 'kwaivgi/kling-v2.5-turbo-pro', name: 'Kling 2.5 Turbo Pro', durations: [5, 10], audio: false,
    aspects: ['16:9', '9:16', '1:1'],
    build: ({ prompt, image, duration, negativePrompt }) => ({
      prompt, start_image: image, duration, ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
    }),
  },
  {
    id: 'wan-video/wan-2.5-i2v-fast', name: 'Wan 2.5 Fast', durations: [5, 10], audio: false,
    aspects: ['16:9', '9:16', '1:1'],
    build: ({ prompt, image, duration, negativePrompt, resolution }) => ({
      prompt, image, duration, resolution: resolution || '720p',
      ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
    }),
  },
].map((m) => ({ ...m, provider: 'replicate' }));

export const VIDEO_MODELS = [...GEMINI_VIDEO_MODELS, ...REPLICATE_VIDEO_MODELS];

function availableVideoModels() {
  return VIDEO_MODELS.filter((m) => (m.provider === 'gemini' ? process.env.GEMINI_API_KEY : process.env.REPLICATE_API_TOKEN));
}

// Gemini Omni calls run while the server waits for the video, so the board
// gets a job id at once and polls it like a Replicate prediction.
const geminiJobs = new Map(); // id -> { status, buffer?, error?, at }
function newGeminiJobId() { return `o_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; }

function findVideoPart(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8) return null;
  if (node.type === 'video' && (node.data || node.uri)) return node;
  for (const v of Array.isArray(node) ? node : Object.values(node)) {
    const hit = findVideoPart(v, depth + 1);
    if (hit) return hit;
  }
  return null;
}

async function geminiOmniVideo({ model, prompt, jpeg, duration, aspectRatio, resolution }) {
  const headers = { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' };
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      input: [
        { type: 'image', data: jpeg.toString('base64'), mime_type: 'image/jpeg' },
        { type: 'text', text: prompt },
      ],
      response_format: { type: 'video', duration: `${duration}s`, aspect_ratio: aspectRatio, resolution: resolution === '1080p' ? '1080p' : '720p' },
    }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out?.error?.message || `Gemini refused the video request (HTTP ${r.status}).`);
  const part = findVideoPart(out);
  if (!part) throw new Error('Gemini finished without a video. It may have blocked the prompt or keyframe.');
  if (part.data) return Buffer.from(part.data, 'base64');
  const uri = String(part.uri);
  const url = /:download\b/.test(uri) ? uri : `${uri}${uri.includes('?') ? '&' : '?'}alt=media`.replace(/(\/files\/[^/?:]+)(\?)/, '$1:download$2');
  for (let i = 0; i < 60; i++) {
    const v = await fetch(url, { headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY } });
    if (v.ok) return Buffer.from(await v.arrayBuffer());
    if (v.status !== 404 && v.status !== 409) throw new Error(`Could not download the clip (HTTP ${v.status}).`);
    await new Promise((res) => setTimeout(res, 5000));
  }
  throw new Error('Gemini never made the clip available for download.');
}

const FRAME_SIZES = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1080, 1080] };

function safeBase(value, fallback = 'shot') {
  const s = String(value || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return s.slice(0, 60) || fallback;
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function mimeFor(name) {
  const ext = name.split('.').pop().toLowerCase();
  return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4' }[ext] || 'application/octet-stream';
}

function replicateHeaders(extra = {}) {
  return { Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`, ...extra };
}

async function geminiImage({ prompt, model, aspectRatio, references = [] }) {
  const parts = [{ text: prompt }];
  for (const ref of references) parts.push({ inlineData: { mimeType: ref.mimeType, data: ref.data } });
  const r = await fetch(`${GEMINI_API}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio } },
    }),
  });
  const payload = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(payload?.error?.message || `Gemini image request failed (HTTP ${r.status}).`);
  const all = (payload.candidates || []).flatMap((c) => c?.content?.parts || []);
  const img = all.find((p) => p?.inlineData?.data);
  if (!img) throw new Error(all.find((p) => typeof p?.text === 'string')?.text || 'Gemini returned no image.');
  return { mimeType: img.inlineData.mimeType || 'image/png', data: img.inlineData.data };
}

/** Make a JPEG small enough to send to a video model. */
async function frameJpeg(buffer, aspectRatio) {
  const [w, h] = FRAME_SIZES[aspectRatio] || FRAME_SIZES['16:9'];
  return sharp(buffer).resize(w, h, { fit: 'cover' }).jpeg({ quality: 85 }).toBuffer();
}

/** Upload to Replicate's file store; fall back to a data URL. */
async function replicateImageInput(jpeg) {
  try {
    const form = new FormData();
    form.append('content', new Blob([jpeg], { type: 'image/jpeg' }), 'keyframe.jpg');
    const r = await fetch(`${REPLICATE_API}/files`, { method: 'POST', headers: replicateHeaders(), body: form });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j?.urls?.get) return j.urls.get;
  } catch { /* fall back below */ }
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
}

function outputUrl(output) {
  if (typeof output === 'string') return output;
  if (Array.isArray(output)) return output.find((o) => typeof o === 'string') || null;
  if (output && typeof output === 'object') return output.video || output.url || null;
  return null;
}

async function hasAudio(file) {
  try {
    const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]);
    return stdout.trim().length > 0;
  } catch { return false; }
}

async function durationOf(file) {
  const { stdout } = await execFileAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  return Math.max(0.1, parseFloat(stdout) || 1);
}

/**
 * Mount the video board routes. Call after the /api auth middleware.
 */
export function mountVideoBoard(app, { drive, getDrive, rateLimit }) {
  // finished predictions → saved clip name, so repeated polls save once
  const savedClips = new Map();
  const saving = new Map();

  const paidLimiter = rateLimit({
    windowMs: 60 * 60_000,
    max: 60,
    keyGenerator: (req) => req.session?.user?.email || req.ip,
    message: { error: 'Video board limit reached (60 renders an hour). Try again later.' },
  });

  app.get('/api/videoboard/status', (req, res) => {
    res.json({
      keyframes: Boolean(process.env.GEMINI_API_KEY),
      clips: availableVideoModels().length > 0,
      keyframeModels: KEYFRAME_MODELS,
      videoModels: availableVideoModels().map(({ build, model, ...m }) => m),
    });
  });

  // Draft a shot list from a brief.
  app.post('/api/projects/:id/videoboard/plan', paidLimiter, async (req, res) => {
    if (!process.env.GEMINI_API_KEY) return res.status(400).json({ error: 'GEMINI_API_KEY is not set on the server.' });
    const { brief = '', count = 5, seconds = 6, style = '' } = req.body || {};
    if (!String(brief).trim()) return res.status(400).json({ error: 'Write a brief first.' });
    const n = Math.min(12, Math.max(1, Number(count) || 5));
    const prompt = [
      `Plan a short video as ${n} shots of about ${seconds} seconds each.`,
      `Brief: ${String(brief).trim()}`,
      style ? `Visual style for every shot: ${style}` : '',
      'Each shot is made by first drawing one still keyframe, then animating it with an image-to-video model.',
      'Return JSON: {"shots":[{"title":"2-5 words","keyframePrompt":"what the still frame shows: subject, setting, framing, light","motionPrompt":"what moves and how the camera moves during the clip"}]}',
      'Keep subjects and setting consistent across shots. Do not put any text, numbers or logos in the frames.',
    ].filter(Boolean).join('\n');
    try {
      const r = await fetch(`${GEMINI_API}/gemini-2.5-flash:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      const payload = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(payload?.error?.message || `Gemini request failed (HTTP ${r.status}).`);
      const text = (payload.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      const parsed = JSON.parse(text);
      const shots = (parsed.shots || []).slice(0, n).map((s) => ({
        title: String(s.title || '').slice(0, 80),
        keyframePrompt: String(s.keyframePrompt || ''),
        motionPrompt: String(s.motionPrompt || ''),
      }));
      res.json({ shots });
    } catch (e) {
      res.status(502).json({ error: e.message || 'Could not plan shots.' });
    }
  });

  // Keyframe: one still per shot, optionally matched to earlier frames.
  app.post('/api/projects/:id/videoboard/keyframe', paidLimiter, async (req, res) => {
    if (!process.env.GEMINI_API_KEY) return res.status(400).json({ error: 'GEMINI_API_KEY is not set on the server.' });
    const { prompt = '', style = '', aspectRatio = '16:9', model, basename, references = [] } = req.body || {};
    if (!String(prompt).trim()) return res.status(400).json({ error: 'The shot needs a keyframe prompt.' });
    const useModel = KEYFRAME_MODELS.some((m) => m.id === model) ? model : KEYFRAME_MODELS[0].id;
    try {
      const driveApi = getDrive(req);
      const refs = [];
      for (const name of (Array.isArray(references) ? references : []).slice(0, 3)) {
        try {
          const buf = await drive.readFileBuffer(driveApi, req.params.id, String(name));
          const small = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
          refs.push({ mimeType: 'image/jpeg', data: small.toString('base64') });
        } catch { /* a missing reference is skipped */ }
      }
      const fullPrompt = [
        String(prompt).trim(),
        style ? `Style: ${style}` : '',
        refs.length ? 'Keep the same characters, objects, palette and setting as the attached reference frames.' : '',
        'One cinematic still frame. No text, captions, watermarks or logos.',
      ].filter(Boolean).join('\n');
      const img = await geminiImage({ prompt: fullPrompt, model: useModel, aspectRatio, references: refs });
      const ext = img.mimeType.includes('jpeg') ? 'jpg' : 'png';
      const name = `video-board/${safeBase(basename, 'shot')}-key-${stamp()}.${ext}`;
      await drive.writeFileBuffer(driveApi, req.params.id, name, Buffer.from(img.data, 'base64'), img.mimeType);
      res.json({ ok: true, name, model: useModel });
    } catch (e) {
      res.status(502).json({ error: e.message || 'Keyframe failed.' });
    }
  });

  // Upload your own keyframe (data URL from the browser).
  app.post('/api/projects/:id/videoboard/upload', async (req, res) => {
    const { dataUrl = '', basename } = req.body || {};
    const m = /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(String(dataUrl));
    if (!m) return res.status(400).json({ error: 'Upload a PNG, JPEG or WebP image.' });
    try {
      const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
      const name = `video-board/${safeBase(basename, 'shot')}-upload-${stamp()}.${ext}`;
      await drive.writeFileBuffer(getDrive(req), req.params.id, name, Buffer.from(m[3], 'base64'), m[1]);
      res.json({ ok: true, name });
    } catch (e) {
      res.status(500).json({ error: e.message || 'Upload failed.' });
    }
  });

  // Clip: start an image-to-video job on the Gemini API (Veo) or Replicate.
  app.post('/api/projects/:id/videoboard/clip', paidLimiter, async (req, res) => {
    const { keyframe, prompt = '', negativePrompt = '', model, duration, aspectRatio = '16:9', audio = false, resolution = '720p' } = req.body || {};
    const models = availableVideoModels();
    if (!models.length) return res.status(400).json({ error: 'Clips need GEMINI_API_KEY or REPLICATE_API_TOKEN on the server.' });
    const spec = models.find((m) => m.id === model)
      || models.find((m) => m.provider === 'gemini' && String(model || '').endsWith(m.id.split('/')[1]))
      || models[0];
    if (!keyframe) return res.status(400).json({ error: 'Make a keyframe first.' });
    if (!String(prompt).trim()) return res.status(400).json({ error: 'The shot needs a motion prompt.' });
    const dur = spec.durations.includes(Number(duration)) ? Number(duration)
      : spec.durations.reduce((a, b) => (Math.abs(b - Number(duration)) < Math.abs(a - Number(duration)) ? b : a));
    try {
      const buf = await drive.readFileBuffer(getDrive(req), req.params.id, String(keyframe));
      const aspect = spec.aspects.includes(aspectRatio) ? aspectRatio : spec.aspects[0];
      const jpeg = await frameJpeg(buf, aspect);

      if (spec.provider === 'gemini') {
        const jobId = newGeminiJobId();
        const job = { status: 'processing', at: Date.now() };
        geminiJobs.set(jobId, job);
        geminiOmniVideo({ model: spec.model, prompt: String(prompt).trim(), jpeg, duration: dur, aspectRatio: aspect, resolution })
          .then((buffer) => { job.status = 'succeeded'; job.buffer = buffer; })
          .catch((e) => { job.status = 'failed'; job.error = e.message || 'Gemini could not make this clip.'; });
        for (const [k, j] of geminiJobs) if (Date.now() - j.at > 6 * 3600e3) geminiJobs.delete(k);
        return res.json({ ok: true, predictionId: jobId, status: 'processing', model: spec.id, duration: dur });
      }

      const image = await replicateImageInput(jpeg);
      const input = spec.build({ prompt: String(prompt).trim(), image, duration: dur, aspectRatio: aspect, negativePrompt, audio, resolution });
      const [owner, name] = spec.id.split('/');
      const r = await fetch(`${REPLICATE_API}/models/${owner}/${name}/predictions`, {
        method: 'POST',
        headers: replicateHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ input }),
      });
      const p = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(p?.detail || p?.title || p?.error || `Replicate refused the request (HTTP ${r.status}).`);
      res.json({ ok: true, predictionId: p.id, status: p.status, model: spec.id, duration: dur });
    } catch (e) {
      res.status(502).json({ error: e.message || 'Could not start the clip.' });
    }
  });

  // Save a finished clip into the project once, however many polls ask for it.
  function saveClip(req, key, shortId, download) {
    if (!saving.has(key)) {
      saving.set(key, (async () => {
        const buf = await download();
        const base = safeBase(req.query.basename, 'shot');
        const name = `video-board/${base}-clip-${shortId}.mp4`;
        await drive.writeFileBuffer(getDrive(req), req.params.id, name, buf, 'video/mp4');
        savedClips.set(key, name);
        return name;
      })().finally(() => saving.delete(key)));
    }
    return saving.get(key);
  }

  // Poll a clip; on success, save the video into the project once.
  app.get('/api/projects/:id/videoboard/clip/:pid', async (req, res) => {
    const raw = String(req.params.pid);

    if (raw.startsWith('o_')) {
      const key = `${req.params.id}:${raw}`;
      if (savedClips.has(key)) return res.json({ status: 'succeeded', clip: savedClips.get(key) });
      const job = geminiJobs.get(raw);
      if (!job) return res.json({ status: 'failed', error: 'The server restarted before this clip finished. Make it again.' });
      if (job.status === 'processing') return res.json({ status: 'processing' });
      if (job.status === 'failed') return res.json({ status: 'failed', error: job.error });
      try {
        const clip = await saveClip(req, key, raw.slice(-8), async () => job.buffer);
        job.buffer = null;
        return res.json({ status: 'succeeded', clip });
      } catch (e) {
        return res.status(502).json({ error: e.message || 'Could not save the clip.' });
      }
    }

    if (!process.env.REPLICATE_API_TOKEN) return res.status(400).json({ error: 'REPLICATE_API_TOKEN is not set on the server.' });
    const pid = raw.replace(/[^a-z0-9]/gi, '');
    const key = `${req.params.id}:${pid}`;
    if (savedClips.has(key)) return res.json({ status: 'succeeded', clip: savedClips.get(key) });
    try {
      const r = await fetch(`${REPLICATE_API}/predictions/${pid}`, { headers: replicateHeaders() });
      const p = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(p?.detail || `Replicate status check failed (HTTP ${r.status}).`);
      if (p.status !== 'succeeded') {
        return res.json({ status: p.status, error: p.error ? String(p.error) : null });
      }
      const url = outputUrl(p.output);
      if (!url) return res.json({ status: 'failed', error: 'Replicate finished without a video (outputs expire after an hour).' });
      const clip = await saveClip(req, key, pid.slice(0, 8), async () => {
        const v = await fetch(url, { headers: replicateHeaders() });
        if (!v.ok) throw new Error(`Could not download the clip (HTTP ${v.status}).`);
        return Buffer.from(await v.arrayBuffer());
      });
      res.json({ status: 'succeeded', clip, seconds: p.metrics?.predict_time || null });
    } catch (e) {
      res.status(502).json({ error: e.message || 'Status check failed.' });
    }
  });

  app.post('/api/projects/:id/videoboard/clip/:pid/cancel', async (req, res) => {
    // Gemini video calls can't be stopped; the board just stops waiting for them.
    if (String(req.params.pid).startsWith('o_')) return res.json({ ok: true });
    const pid = String(req.params.pid).replace(/[^a-z0-9]/gi, '');
    try {
      await fetch(`${REPLICATE_API}/predictions/${pid}/cancel`, { method: 'POST', headers: replicateHeaders() });
      res.json({ ok: true });
    } catch (e) {
      res.status(502).json({ error: e.message });
    }
  });

  // Stitch clips in order into one MP4.
  app.post('/api/projects/:id/videoboard/stitch', paidLimiter, async (req, res) => {
    const { clips = [], aspectRatio = '16:9', basename } = req.body || {};
    const list = (Array.isArray(clips) ? clips : []).map(String).slice(0, 40);
    if (!list.length) return res.status(400).json({ error: 'No clips to stitch.' });
    const [W, H] = FRAME_SIZES[aspectRatio] || FRAME_SIZES['16:9'];
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'rs-board-'));
    try {
      const driveApi = getDrive(req);
      const files = [];
      for (let i = 0; i < list.length; i++) {
        const f = path.join(dir, `in${i}.mp4`);
        await fsp.writeFile(f, await drive.readFileBuffer(driveApi, req.params.id, list[i]));
        files.push({ f, audio: await hasAudio(f), dur: await durationOf(f) });
      }
      const args = ['-y'];
      files.forEach(({ f }) => args.push('-i', f));
      // silent tracks for clips without sound, so concat always has audio
      let extra = files.length;
      const silentIndex = files.map(({ audio, dur }) => {
        if (audio) return null;
        args.push('-f', 'lavfi', '-t', dur.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo');
        return extra++;
      });
      const filters = [];
      let concatIns = '';
      files.forEach((x, i) => {
        filters.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,format=yuv420p[v${i}]`);
        const a = x.audio ? `${i}:a` : `${silentIndex[i]}:a`;
        filters.push(`[${a}]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${x.dur.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`);
        concatIns += `[v${i}][a${i}]`;
      });
      filters.push(`${concatIns}concat=n=${files.length}:v=1:a=1[v][a]`);
      const out = path.join(dir, 'out.mp4');
      args.push('-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k',
        '-movflags', '+faststart', out);
      await execFileAsync('ffmpeg', args, { maxBuffer: 1 << 24, timeout: 10 * 60_000 });
      const name = `video-board/${safeBase(basename, 'board')}-cut-${stamp()}.mp4`;
      await drive.writeFileBuffer(driveApi, req.params.id, name, await fsp.readFile(out), 'video/mp4');
      const seconds = files.reduce((s, x) => s + x.dur, 0);
      res.json({ ok: true, name, seconds: Math.round(seconds * 10) / 10 });
    } catch (e) {
      res.status(500).json({ error: (e.stderr ? String(e.stderr).split('\n').slice(-4).join(' ') : e.message) || 'Stitch failed.' });
    } finally {
      fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

export { mimeFor };
