/**
 * Story exports: the browser renders each scene to an image; this module packs
 * them as a carousel zip (PNGs, captions, claim ledger) or joins them into an MP4
 * with ffmpeg, with optional narration audio.
 */
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import express from 'express';
import archiver from 'archiver';

const MAX_FRAMES = 2400;

/** Story uploads may be larger than the app's 10 MB default. Parsed only after the auth check. */
const storyBodyParser = express.json({ limit: '320mb' });

function run(cmd, args, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', d => { err = (err + d).slice(-4000); });
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('ffmpeg timed out')); }, timeoutMs);
    p.on('error', e => { clearTimeout(timer); reject(e); });
    p.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`ffmpeg failed: ${err.split('\n').slice(-4).join(' ')}`)); });
  });
}

const safeName = (s, fallback) => String(s || fallback).replace(/[^a-z0-9._-]+/gi, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 80) || fallback;

function decodeImage(dataUrl) {
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Each frame must be a PNG or JPEG data URL');
  return { ext: m[1] === 'jpeg' ? 'jpg' : 'png', buf: Buffer.from(m[2], 'base64') };
}

export function registerStoryRoutes(app) {
  // Carousel: one PNG per scene, plus captions and the claim ledger
  app.post('/api/story/carousel', storyBodyParser, async (req, res) => {
    try {
      const { name, frames = [], srt = '', ledger = '' } = req.body || {};
      if (!Array.isArray(frames) || !frames.length || frames.length > MAX_FRAMES) return res.status(400).json({ error: 'Send 1 to 2400 frames' });
      const base = safeName(name, 'story');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${base}-carousel.zip"`);
      const zip = archiver('zip', { zlib: { level: 6 } });
      zip.on('error', e => { if (!res.headersSent) res.status(500); res.end(String(e.message)); });
      zip.pipe(res);
      frames.forEach((f, i) => {
        const { ext, buf } = decodeImage(f.image);
        zip.append(buf, { name: `${String(i + 1).padStart(2, '0')}-${safeName(f.name, 'scene')}.${ext}` });
      });
      if (srt) zip.append(String(srt), { name: `${base}.srt` });
      if (ledger) zip.append(String(ledger), { name: `${base}-claim-ledger.md` });
      if (req.body.citation) zip.append(String(req.body.citation), { name: 'HOW-TO-CITE.txt' });
      await zip.finalize();
    } catch (e) {
      if (!res.headersSent) res.status(400).json({ error: e.message });
    }
  });

  // Video: frames with durations joined by ffmpeg; optional narration audio
  app.post('/api/story/mp4', storyBodyParser, async (req, res) => {
    let dir;
    try {
      const { name, frames = [], audio, width, height } = req.body || {};
      if (!Array.isArray(frames) || !frames.length || frames.length > MAX_FRAMES) return res.status(400).json({ error: 'Send 1 to 2400 frames' });
      const W = Math.min(1920, Math.max(320, Math.round(+width || 1080))) & ~1;
      const H = Math.min(1920, Math.max(320, Math.round(+height || 1350))) & ~1;
      dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'story-'));
      const list = [];
      let total = 0;
      for (let i = 0; i < frames.length; i++) {
        const { ext, buf } = decodeImage(frames[i].image);
        const secs = Math.min(60, Math.max(1 / 30, +frames[i].seconds || 4));
        const f = path.join(dir, `f${String(i).padStart(3, '0')}.${ext}`);
        await fsp.writeFile(f, buf);
        list.push(`file '${f}'\nduration ${secs.toFixed(3)}`);
        total += secs;
      }
      // concat demuxer needs the last file repeated to honour its duration
      list.push(`file '${path.join(dir, fs.readdirSync(dir).filter(x => x.startsWith('f')).sort().pop())}'`);
      await fsp.writeFile(path.join(dir, 'list.txt'), list.join('\n'));
      const out = path.join(dir, 'out.mp4');
      const fadeOut = Math.max(0, total - 0.6).toFixed(2);
      const vf = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=${fadeOut}:d=0.6`;
      const args = ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt')];
      if (audio) {
        const m = /^data:audio\/([a-z0-9.+-]+);base64,(.+)$/i.exec(String(audio));
        if (!m) throw new Error('Narration audio must be an audio data URL');
        const a = path.join(dir, 'narration.audio');
        await fsp.writeFile(a, Buffer.from(m[2], 'base64'));
        args.push('-i', a, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '160k', '-af', `apad,atrim=0:${total.toFixed(2)}`);
      }
      args.push('-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', '-t', total.toFixed(2), out);
      await run('ffmpeg', args);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName(name, 'story')}.mp4"`);
      fs.createReadStream(out).pipe(res).on('close', () => fsp.rm(dir, { recursive: true, force: true }).catch(() => {}));
    } catch (e) {
      if (dir) fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
      if (!res.headersSent) res.status(500).json({ error: e.message });
    }
  });
}
