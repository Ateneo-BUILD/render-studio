/**
 * Render Studio — Production Server
 *
 * Responsibilities:
 *  1. Serve the Vite-built frontend (./dist) for all non-API routes.
 *  2. REST API at /api/* — project & file operations (backed by Google Drive).
 *  3. Auth at /auth/* — Google OAuth 2.0 (Ateneo accounts only).
 *  4. Proxy /apps/* to the individual render-engine micro-servers.
 *
 * During development, only the API + proxy portions run (Vite HMR serves
 * the frontend). Set NODE_ENV=development to skip static file serving.
 *
 * Ports:
 *   DEV  (NODE_ENV=development): 8540  (reserved for render-studio dev)
 *   PROD (default):              8541
 */

import http from 'http';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import os from 'os';
import crypto, { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import express from 'express';
import cookieSession from 'cookie-session';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { google } from 'googleapis';
import * as driveStore from './driveStorage.js';
import * as localStore from './localStorage.js';
import { mountVideoBoard } from './videoboard.js';

// Self-host mode: RS_MODE=local keeps projects on this server's disk and signs people in
// with a name (and RS_LOCAL_PASSWORD, if set). No Google account is needed.
const LOCAL_MODE = process.env.RS_MODE === 'local';
const drive = LOCAL_MODE ? localStore : driveStore;
// Google sign-in: limit to one Workspace domain. Unset keeps the hosted default (ateneo.edu); '*' allows any account.
const GOOGLE_DOMAIN = process.env.GOOGLE_ALLOWED_DOMAIN === undefined ? 'ateneo.edu' : process.env.GOOGLE_ALLOWED_DOMAIN;
import { registerPdcRoutes } from './pdc.js';
import { registerStoryRoutes } from './story.js';
import { aqSeries } from './aqseries.js';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Python binary: prefer the Manim venv, fall back to user venv, then system python3
const PYTHON_BIN = [
  '/opt/manim/bin/python3',
  `${os.homedir()}/.manim-venv/bin/python3`,
  '/opt/homebrew/bin/python3',
  'python3',
].find(p => { try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; } }) || 'python3';
const isDev = process.env.NODE_ENV === 'development';
const PORT = isDev
  ? (process.env.API_PORT || 8540)
  : (process.env.PORT || 8541);

// ─── Render-engine proxy map ───────────────────────────────────────────────
const APP_PROXY = {
  mermaid:    { port: 8513, label: 'Mermaid Renderer' },
  markdown:   { port: 8521, label: 'Markdown Renderer' },
  math:       { port: 8527, label: 'Math Lab' },
  qr:         { port: 8523, label: 'QR Generator' },
  timeline:   { port: 8526, label: 'Timeline Builder' },
  mindmap:    { port: 8525, label: 'Mindmap Renderer' },
  excalidraw: { port: 8524, label: 'Excalidraw' },
  reveal:     { port: 8528, label: 'Reveal Builder' },
  impress:    { port: 8529, label: 'Impress Builder' },
  drawio:     { port: 8530, label: 'diagrams.net Builder' },
  maxgraph:   { port: 8531, label: 'maxGraph Builder' },
};

// ─── Local project root (kept for migration tool) ─────────────────────────
const PROJECTS_ROOT = path.join(os.homedir(), '.render-studio', 'projects');
await fsp.mkdir(PROJECTS_ROOT, { recursive: true });

// ─── Share store (in-memory; survives requests, lost on restart) ───────────
// shareId → { projectId, filename, fileType, title, content, createdAt }
const shareStore = new Map();

const GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3-pro-image-preview';

// ─── Image generation helpers ─────────────────────────────────────────────
function extensionFromMimeType(mimeType = '') {
  const n = String(mimeType).toLowerCase();
  if (n.includes('png')) return 'png';
  if (n.includes('jpeg') || n.includes('jpg')) return 'jpg';
  if (n.includes('webp')) return 'webp';
  if (n.includes('gif')) return 'gif';
  return 'png';
}

function sanitizeOutputBasename(value, fallback = 'image') {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return cleaned || fallback;
}

function normalizeImageAsset(asset = {}, assetName = 'concept.image') {
  const stem = assetName.replace(/\.[^.]+$/, '') || 'image';
  const fallbackBase = stem.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'image';

  const generatedFiles = Array.isArray(asset.generatedFiles)
    ? asset.generatedFiles
        .filter((e) => e && typeof e.name === 'string')
        .map((e) => ({ name: e.name, mimeType: e.mimeType || 'image/png', createdAt: e.createdAt || null }))
    : [];

  return {
    version: 1,
    model: typeof asset.model === 'string' && asset.model.trim() ? asset.model.trim() : GEMINI_IMAGE_MODEL,
    prompt: typeof asset.prompt === 'string'
      ? asset.prompt
      : `Cinematic editorial illustration for "${stem}", soft natural lighting, highly detailed, clean composition`,
    negativePrompt: typeof asset.negativePrompt === 'string' ? asset.negativePrompt : '',
    styleHint: typeof asset.styleHint === 'string' ? asset.styleHint : '',
    aspectRatio: typeof asset.aspectRatio === 'string' && asset.aspectRatio.trim() ? asset.aspectRatio.trim() : '1:1',
    outputBasename: sanitizeOutputBasename(asset.outputBasename, fallbackBase),
    generatedFiles,
    lastGeneratedAt: asset.lastGeneratedAt || null,
  };
}

function serializeImageAsset(asset, assetName) {
  return JSON.stringify(normalizeImageAsset(asset, assetName), null, 2) + '\n';
}

function buildImagePrompt(asset) {
  const lines = [asset.prompt.trim()];
  if (asset.styleHint.trim()) lines.push(`Style hint: ${asset.styleHint.trim()}`);
  if (asset.negativePrompt.trim()) lines.push(`Avoid: ${asset.negativePrompt.trim()}`);
  return lines.join('\n');
}

async function generateGeminiImage({ prompt, model = GEMINI_IMAGE_MODEL, aspectRatio = '1:1' }) {
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: { aspectRatio },
        },
      }),
    }
  );

  const payload = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    throw new Error(payload?.error?.message || 'Gemini image generation failed.');
  }

  const candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  const parts = candidates.flatMap((c) => c?.content?.parts || []);
  const imagePart = parts.find((p) => p?.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    const textPart = parts.find((p) => typeof p?.text === 'string');
    throw new Error(textPart?.text || 'Gemini returned no image data.');
  }

  return { mimeType: imagePart.inlineData.mimeType || 'image/png', data: imagePart.inlineData.data };
}

/**
 * Save a generated image to Google Drive and register it in project manifest.
 */
async function saveGeneratedProjectImage(driveApi, projectId, { base64Data, mimeType, outputBasename }) {
  const extension = extensionFromMimeType(mimeType);
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[:.]/g, '-');
  const outputName = `${sanitizeOutputBasename(outputBasename, 'image')}-${stamp}.${extension}`;

  await drive.writeFileBuffer(driveApi, projectId, outputName, Buffer.from(base64Data, 'base64'), mimeType);

  await drive.mutateManifest(driveApi, projectId, (manifest) => {
    if (!manifest.assets.find((e) => e.name === outputName)) {
      manifest.assets.push({ name: outputName, type: extension });
    }
  });

  return { createdAt, imageFile: { name: outputName, type: extension, mimeType } };
}

// ─── Startup checks ──────────────────────────────────────────────────────
if (!isDev && !process.env.SESSION_SECRET) {
  console.error('FATAL: SESSION_SECRET must be set in production. Exiting.');
  process.exit(1);
}

// ─── Token encryption helpers (AES-256-GCM) ─────────────────────────────
// cookie-session stores the session in the cookie (signed but NOT encrypted).
// Encrypt OAuth tokens so they aren't readable if the cookie is intercepted.
const TOKEN_ENC_KEY = crypto.createHash('sha256')
  .update(process.env.SESSION_SECRET || 'dev')
  .digest(); // 32 bytes for AES-256

function encryptTokens(tokens) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', TOKEN_ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return iv.toString('base64') + '.' + encrypted.toString('base64') + '.' + tag.toString('base64');
}

function decryptTokens(blob) {
  try {
    const [ivB64, encB64, tagB64] = blob.split('.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', TOKEN_ENC_KEY, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encB64, 'base64')), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch {
    return null;
  }
}

// ─── OAuth helpers ────────────────────────────────────────────────────────
function makeOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI,
  );
}

// ─── Express app ──────────────────────────────────────────────────────────
const app = express();
app.set('trust proxy', 1); // Required for Secure cookies behind ngrok/reverse proxy
// Story exports parse their own (larger) bodies after the auth check; see story.js.
const jsonParser = express.json({ limit: '10mb' });
app.use((req, res, next) => (req.path.startsWith('/api/story/') ? next() : jsonParser(req, res, next)));

// ── Session middleware ─────────────────────────────────────────────────────
// cookie-session stores the entire session in a signed browser cookie so
// sessions survive server restarts and redeploys with no database required.
app.use(cookieSession({
  name: 'rs_session',
  secret: process.env.SESSION_SECRET || 'render-studio-dev-secret-change-in-prod',
  httpOnly: true,
  secure: !isDev && process.env.RS_COOKIE_SECURE !== 'false', // set RS_COOKIE_SECURE=false to self-host over plain http
  sameSite: 'lax',
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
}));

// ── Security headers ─────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false,   // complex app with iframes/inline; set a real CSP later
  crossOriginEmbedderPolicy: false, // Draw.io iframe needs cross-origin
}));

// ── CORS for Vite dev server ──────────────────────────────────────────────
if (isDev) {
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}

// ── CSRF protection ──────────────────────────────────────────────────────
// Require X-Requested-With header on state-changing requests. Cross-origin
// requests cannot set custom headers without a CORS preflight, which we don't
// grant to foreign origins.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.headers['x-requested-with']) return next();
  return res.status(403).json({ error: 'Missing X-Requested-With header' });
});

// ── Rate limiting ────────────────────────────────────────────────────────
const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.session?.user?.email || req.ip,
  message: { error: 'Too many requests, slow down.' },
});
app.use('/api', apiLimiter);

const aiLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  keyGenerator: (req) => req.session?.user?.email || req.ip,
  message: { error: 'AI rate limit reached. Try again in a minute.' },
});
app.use('/api/ai', aiLimiter);

// ── Auth middleware helper ─────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session?.user) return res.status(401).json({ error: 'Not authenticated' });
  if (LOCAL_MODE) return req.session.user.local ? next() : res.status(401).json({ error: 'Not authenticated' });
  // Reject old sessions with unencrypted tokens — force re-login
  if (typeof req.session.tokens !== 'string') {
    req.session.user = null;
    req.session.tokens = null;
    return res.status(401).json({ error: 'Not authenticated' });
  }
  // Reject sessions with old drive.file scope — force re-login to get full drive scope
  if (!req.session.scopeVersion || req.session.scopeVersion < 2) {
    req.session.user = null;
    req.session.tokens = null;
    return res.status(401).json({ error: 'Not authenticated' });
  }
  next();
}

/** Get a Drive client from the current session, with auto token-refresh. */
function getDrive(req) {
  if (LOCAL_MODE) return localStore.makeClient(req.session.user.email);
  const encBlob = req.session.tokens;
  if (typeof encBlob !== 'string') {
    // Reject old unencrypted sessions — force re-login
    throw new Error('Session tokens missing or corrupted');
  }
  const tokens = decryptTokens(encBlob);
  if (!tokens) throw new Error('Session tokens missing or corrupted');
  return drive.makeClient(tokens, (newTokens) => {
    req.session.tokens = encryptTokens({ ...tokens, ...newTokens });
  });
}

// ─── Auth routes ──────────────────────────────────────────────────────────

// Redirect to Google OAuth consent screen
app.get('/auth/google', (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).send('Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  }
  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauthState = state;
  const oauth2 = makeOAuthClient();
  const url = oauth2.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent', // force refresh_token every login
    scope: [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/drive',
      'https://www.googleapis.com/auth/spreadsheets.readonly',
    ],
    ...(GOOGLE_DOMAIN && GOOGLE_DOMAIN !== '*' ? { hd: GOOGLE_DOMAIN } : {}), // restrict to one Workspace domain
    state,
  });
  res.redirect(url);
});

// Google redirects here after sign-in
app.get('/auth/google/callback', async (req, res) => {
  const { code, error, state } = req.query;
  if (error || !code) return res.redirect('/?auth_error=cancelled');

  // Verify OAuth state to prevent CSRF / session fixation
  if (!state || state !== req.session.oauthState) {
    return res.redirect('/?auth_error=state_mismatch');
  }
  delete req.session.oauthState;

  try {
    const oauth2 = makeOAuthClient();
    const { tokens } = await oauth2.getToken(code);
    oauth2.setCredentials(tokens);

    // Fetch user profile
    const oauth2Api = google.oauth2({ version: 'v2', auth: oauth2 });
    const { data: userInfo } = await oauth2Api.userinfo.get();

    // Belt-and-suspenders domain check (hd param also enforces this at Google)
    if (GOOGLE_DOMAIN && GOOGLE_DOMAIN !== '*' && userInfo.hd !== GOOGLE_DOMAIN) {
      return res.redirect('/?auth_error=domain');
    }

    req.session.user = {
      email: userInfo.email,
      name: userInfo.name,
      picture: userInfo.picture,
    };
    req.session.tokens = encryptTokens(tokens);
    req.session.scopeVersion = 2; // drive scope (was drive.file in v1)

    res.redirect('/');
  } catch (e) {
    console.error('OAuth callback error:', e);
    res.redirect('/?auth_error=failed');
  }
});

// Sign out — revoke tokens, clear session
app.post('/auth/logout', async (req, res) => {
  try {
    const encBlob = req.session?.tokens;
    const tokens = typeof encBlob === 'string' ? decryptTokens(encBlob) : encBlob;
    if (tokens?.access_token) {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${tokens.access_token}`, { method: 'POST' }).catch(() => {});
    }
  } catch { /* best effort */ }
  req.session = null;
  res.json({ ok: true });
});
// Keep GET as fallback for direct navigation
app.get('/auth/logout', (req, res) => {
  req.session = null;
  res.redirect('/');
});

// How this server signs people in, for the login page
app.get('/auth/mode', (req, res) => {
  res.json({ mode: LOCAL_MODE ? 'local' : 'google', password: Boolean(LOCAL_MODE && process.env.RS_LOCAL_PASSWORD), domain: LOCAL_MODE ? null : (GOOGLE_DOMAIN || '*') });
});

// Self-host sign-in: a display name, plus the server password when RS_LOCAL_PASSWORD is set
const localLoginLimiter = rateLimit({ windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many sign-in attempts. Wait a minute.' } });
app.post('/auth/local', localLoginLimiter, (req, res) => {
  if (!LOCAL_MODE) return res.status(404).json({ error: 'Local sign-in is off on this server.' });
  if (!req.headers['x-requested-with']) return res.status(403).json({ error: 'Missing X-Requested-With header' });
  const name = String(req.body?.name || '').trim().slice(0, 60);
  if (!name) return res.status(400).json({ error: 'Enter a name.' });
  const want = process.env.RS_LOCAL_PASSWORD || '';
  if (want) {
    const got = Buffer.from(String(req.body?.password || ''));
    const exp = Buffer.from(want);
    if (got.length !== exp.length || !crypto.timingSafeEqual(got, exp)) return res.status(401).json({ error: 'Wrong password.' });
  }
  const key = name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  req.session.user = { email: `${key}@local`, name, local: true };
  res.json(req.session.user);
});

// Privacy page (public). Kept short and true to what the code does.
app.get('/privacy', (req, res) => {
  const store = LOCAL_MODE ? 'in folders on this server\'s disk' : 'in a "Render Studio" folder in your own Google Drive';
  res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Render Studio privacy</title>
<style>body{font:16px/1.6 'Public Sans',system-ui,sans-serif;max-width:680px;margin:48px auto;padding:0 20px;color:#0e1a2b}h1{font-size:28px}h2{font-size:18px;margin-top:28px}a{color:#1f5aa6}</style>
<h1>Render Studio privacy</h1>
<p>Render Studio is open-source software (AGPL-3.0) from Ateneo BUILD, Ateneo de Manila University. This page describes this server.</p>
<h2>What is stored</h2>
<ul><li>Your projects are stored ${store}. You can download any project as a zip from the project menu, and delete it at any time.</li>
<li>A signed session cookie keeps you signed in for up to 30 days. ${LOCAL_MODE ? 'It holds the name you signed in with.' : 'It holds your name, email, picture and encrypted Google access tokens.'}</li>
<li>Share links copy the shared file to the server's share table until you delete the link.</li>
<li>The server keeps no analytics and no tracking cookies.</li></ul>
<h2>What is sent elsewhere</h2>
<ul><li>Questions you send to "Ask" and AI helpers go to the AI provider this server is set up with${process.env.GEMINI_API_KEY ? ' (Google Gemini)' : ' (none is set up)'}. Do not type personal data into them.</li>
<li>Data-library questions are run against the Ateneo BUILD Database, which holds public, aggregate data.</li>
<li>The editor loads some optional typefaces from fonts.bunny.net, a privacy-focused font service, which sees your IP address.</li></ul>
<h2>Reporting content</h2>
<p>Report illegal or harmful content on a share link to the contact below. The hosted service follows the <a href="https://github.com/Ateneo-BUILD/render-studio/blob/main/CONTENT_POLICY.md">content policy</a>.</p>
<h2>Contact</h2>
<p>${process.env.PRIVACY_CONTACT ? process.env.PRIVACY_CONTACT.replace(/[<>&]/g, '') : 'The person or group running this server.'}</p>
<p><a href="/">Back to Render Studio</a></p>`);
});

// Current authenticated user info
app.get('/auth/me', (req, res) => {
  if (!req.session?.user) return res.status(401).json({ error: 'Not authenticated' });
  if (LOCAL_MODE) return req.session.user.local ? res.json(req.session.user) : res.status(401).json({ error: 'Not authenticated' });
  // Reject old sessions with unencrypted tokens
  if (typeof req.session.tokens !== 'string') {
    req.session.user = null;
    req.session.tokens = null;
    return res.status(401).json({ error: 'Not authenticated' });
  }
  res.json(req.session.user);
});

// ─── Supabase sharing helpers ─────────────────────────────────────────────
// Uses the same Supabase project as the Nihongo Mentor suite.
// Required env vars: SUPABASE_URL, SUPABASE_SERVICE_KEY
// One-time setup — run this SQL once in the Supabase dashboard:
//
//   CREATE TABLE IF NOT EXISTS render_studio_shares (
//     id          TEXT PRIMARY KEY,
//     file_type   TEXT NOT NULL,
//     content     TEXT NOT NULL,
//     title       TEXT NOT NULL,
//     file_name   TEXT NOT NULL,
//     owner_email TEXT NOT NULL,
//     created_at  TIMESTAMPTZ DEFAULT NOW()
//   );
//
//   -- REQUIRED: enable RLS. The server uses the service-role key which
//   -- bypasses RLS, so all existing endpoints continue to work. Without
//   -- this line the table is wide open to anyone with the project URL.
//   -- (Supabase Advisor flagged this as `rls_disabled_in_public` on 2026-04-07.)
//   ALTER TABLE public.render_studio_shares ENABLE ROW LEVEL SECURITY;
//
//   -- No policies are needed: the server accesses the table via the
//   -- service-role key (sbHeaders below), which bypasses RLS by design.
//   -- The public /rs/:shareId endpoint goes through that same path, so
//   -- anonymous viewers reach share rows via the server, not directly.
//
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const SB_TABLE = 'render_studio_shares';

const sbHeaders = () => ({
  'apikey': SB_KEY,
  'Authorization': `Bearer ${SB_KEY}`,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation',
});

async function sbGet(id) {
  const r = await fetch(`${SB_URL}/rest/v1/${SB_TABLE}?id=eq.${encodeURIComponent(id)}&select=*`, {
    headers: sbHeaders(),
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows?.[0] ?? null;
}

async function sbUpsert(row) {
  const r = await fetch(`${SB_URL}/rest/v1/${SB_TABLE}`, {
    method: 'POST',
    headers: { ...sbHeaders(), 'Prefer': 'return=minimal,resolution=merge-duplicates' },
    body: JSON.stringify(row),
  });
  return r.ok;
}

async function sbDelete(id) {
  const r = await fetch(`${SB_URL}/rest/v1/${SB_TABLE}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: sbHeaders(),
  });
  return r.ok;
}

// ─── Public share endpoint — BEFORE requireAuth middleware ────────────────
// GET /rs/:shareId  — no auth required
app.get('/rs/:shareId', async (req, res) => {
  if (!SB_URL || !SB_KEY) return res.status(503).json({ error: 'Sharing not configured on this server.' });
  try {
    const row = await sbGet(req.params.shareId);
    if (!row) return res.status(404).json({ error: 'Share not found or has been revoked.' });
    res.json(row);
  } catch (e) {
    res.status(502).json({ error: 'Failed to load share.' });
  }
});

// ── Live AQI from BMM Worker (Clarity sensors) — PUBLIC, no auth ─────────────
// Proxies the existing BMM Cloudflare Worker which holds the Clarity API key.
// Builds a .mapvideo spec ready to load into the Mapvideo editor.
function aqiColor(v) {
  if (v <= 50)  return '#00e400';
  if (v <= 100) return '#ffff00';
  if (v <= 150) return '#ff7e00';
  if (v <= 200) return '#ff0000';
  if (v <= 300) return '#8f3f97';
  return '#7e0023';
}

app.get('/api/aqi/live', async (req, res) => {
  const lat    = parseFloat(req.query.lat    ?? '14.5995');
  const lon    = parseFloat(req.query.lon    ?? '120.9842');
  const nearby = parseInt(req.query.nearby   ?? '50', 10);
  const cityName = req.query.name || 'Metro Manila';

  try {
    const url = `https://bmm-api.jbilagan.workers.dev/aqi/nearest?lat=${lat}&lon=${lon}&nearby=${nearby}`;
    const r = await fetch(url);
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data?.error || `BMM API ${r.status}` });

    // Deduplicate sensors at the same location (round to 3 decimal places ≈ 100m grid).
    // Multiple Clarity devices at one site → average their AQI.
    const siteMap = new Map();
    for (const s of [data.nearest, ...(data.nearby ?? [])].filter(Boolean)) {
      const key = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
      if (!siteMap.has(key)) siteMap.set(key, { lat: s.lat, lon: s.lon, aqis: [] });
      siteMap.get(key).aqis.push(s.aqi);
    }
    const sensors = Array.from(siteMap.values()).map(site => ({
      lat: site.lat,
      lon: site.lon,
      aqi: Math.round(site.aqis.reduce((a, b) => a + b, 0) / site.aqis.length),
    }));
    if (sensors.length === 0) return res.status(404).json({ error: 'No sensors returned.' });

    const centerLat = sensors.reduce((s, x) => s + x.lat, 0) / sensors.length;
    const centerLon = sensors.reduce((s, x) => s + x.lon, 0) / sensors.length;

    // Compute zoom scale so the sensor cluster fills ~40% of the camera frame.
    // Philippines SVG: viewBox 776×1100 → fitW = 8.0*(776/1100) = 5.644, fitH = 8.0
    // Philippines bounds span: lngSpan=12.48°, latSpan=17.68°
    const PHI_LNG_SPAN = 12.48, PHI_LAT_SPAN = 17.68;
    const FIT_W = 5.644, FIT_H = 8.0;
    const lngs = sensors.map(s => s.lon);
    const lats_arr = sensors.map(s => s.lat);
    const lonSpanManim = (Math.max(...lngs) - Math.min(...lngs)) / PHI_LNG_SPAN * FIT_W;
    const latSpanManim = (Math.max(...lats_arr) - Math.min(...lats_arr)) / PHI_LAT_SPAN * FIT_H;
    const clusterSpan  = Math.max(lonSpanManim, latSpanManim, 0.01);
    const TARGET_FILL  = 0.40; // cluster occupies 40% of frame (more sensors = bigger area, better context)
    let zoomScale = clusterSpan / (TARGET_FILL * FIT_W);
    zoomScale = Math.max(0.012, Math.min(0.25, +zoomScale.toFixed(4)));

    // AQI → dot radius multiplier (larger = worse air quality, more visible)
    function aqiRadiusMult(v) {
      if (v <= 50)  return 0.7;  // Good
      if (v <= 100) return 1.0;  // Moderate
      if (v <= 150) return 1.5;  // Unhealthy for Sensitive Groups
      if (v <= 200) return 2.2;  // Unhealthy
      if (v <= 300) return 3.0;  // Very Unhealthy
      return 4.0;                // Hazardous
    }

    const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    const scenes = [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: centerLat, lng: centerLon }, scale: zoomScale, duration: 1.5 },
    ];
    for (const s of sensors) {
      scenes.push({
        type: 'marker',
        position: { lat: s.lat, lng: s.lon },
        icon: 'circle',
        color: aqiColor(s.aqi),
        radiusMultiplier: aqiRadiusMult(s.aqi),
        duration: 0.15,
      });
    }
    scenes.push({ type: 'pause', duration: 3 });

    const spec = {
      version: 1,
      title: `${cityName} AQI — Live Clarity (${stamp})`,
      map: 'philippines',
      style: { bgColor: '#0f172a', landColor: '#1e3a5f', borderColor: '#4a90d9', highlightColor: '#f6ad55', labelColor: '#ffffff' },
      scenes,
    };

    res.json({ spec, sensorCount: sensors.length, source: 'Clarity (via BMM Worker)', fetchedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[aqi/live] failed:', err);
    res.status(500).json({ error: String(err?.message || err) });
  }
});

// ── AQI PNG renderer — PUBLIC, no auth ────────────────────────────────────
// Fetches live Clarity sensors and renders a high-quality PNG using OSM tiles
// as background + Pillow dot overlay. No Manim involved — runs in ~3 seconds.
app.get('/api/aqi/render-png', async (req, res) => {
  const lat    = parseFloat(req.query.lat    ?? '14.5995');
  const lon    = parseFloat(req.query.lon    ?? '120.9842');
  const nearby = parseInt(req.query.nearby   ?? '50', 10);
  const cityName = req.query.name || 'Metro Manila';

  try {
    // 1. Fetch sensors
    const bmmUrl = `https://bmm-api.jbilagan.workers.dev/aqi/nearest?lat=${lat}&lon=${lon}&nearby=${nearby}`;
    const bmmRes = await fetch(bmmUrl);
    const bmmData = await bmmRes.json();
    if (!bmmRes.ok) return res.status(502).json({ error: bmmData?.error || 'BMM API error' });

    // Deduplicate co-located sensors (100m grid)
    const siteMap = new Map();
    for (const s of [bmmData.nearest, ...(bmmData.nearby ?? [])].filter(Boolean)) {
      const key = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
      if (!siteMap.has(key)) siteMap.set(key, { lat: s.lat, lon: s.lon, aqis: [] });
      siteMap.get(key).aqis.push(s.aqi);
    }
    const sensors = Array.from(siteMap.values()).map(site => ({
      lat: site.lat, lon: site.lon,
      aqi: Math.round(site.aqis.reduce((a, b) => a + b, 0) / site.aqis.length),
    }));
    if (sensors.length === 0) return res.status(404).json({ error: 'No sensors returned.' });

    const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

    // 2. Run Python renderer
    const pythonScript = `
import sys, json, math, io, os, urllib.request
from PIL import Image, ImageDraw, ImageFont

sensors = ${JSON.stringify(sensors)}
city = ${JSON.stringify(cityName)}
stamp = ${JSON.stringify(stamp)}

# ── Tile helpers (Web Mercator) ───────────────────────────────────────────
TILE_SIZE = 256

def lon_lat_to_tile(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    lat_r = math.radians(lat)
    y = int((1 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2 * n)
    return x, y

def lon_lat_to_px(lon, lat, tx0, ty0, z):
    n = 2 ** z
    px = (lon + 180) / 360 * n * TILE_SIZE - tx0 * TILE_SIZE
    lat_r = math.radians(lat)
    py = (1 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2 * n * TILE_SIZE - ty0 * TILE_SIZE
    return int(round(px)), int(round(py))

lats = [s['lat'] for s in sensors]
lons = [s['lon'] for s in sensors]
pad_deg = max((max(lats)-min(lats), max(lons)-min(lons))) * 0.4 + 0.005

# Choose zoom so cluster spans ~40% of a ~1200px image
lon_span = max(lons) - min(lons) + pad_deg * 2
zoom = max(10, min(15, int(math.log2(1200 * 0.4 * 360 / (256 * lon_span))) + 1))

tx0, ty0 = lon_lat_to_tile(min(lons) - pad_deg, max(lats) + pad_deg, zoom)
tx1, ty1 = lon_lat_to_tile(max(lons) + pad_deg, min(lats) - pad_deg, zoom)
tx0, tx1 = min(tx0, tx1), max(tx0, tx1)
ty0, ty1 = min(ty0, ty1), max(ty0, ty1)

iw = (tx1 - tx0 + 1) * TILE_SIZE
ih = (ty1 - ty0 + 1) * TILE_SIZE
canvas = Image.new('RGB', (iw, ih), (18, 18, 30))

# CARTO Dark Matter tiles — free, no API key, dark aesthetic
for tx in range(tx0, tx1 + 1):
    for ty in range(ty0, ty1 + 1):
        url = f"https://a.basemaps.cartocdn.com/dark_all/{zoom}/{tx}/{ty}.png"
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'RenderStudio-AQI/1.0'})
            with urllib.request.urlopen(req, timeout=6) as r:
                tile = Image.open(io.BytesIO(r.read())).convert('RGB')
            canvas.paste(tile, ((tx - tx0) * TILE_SIZE, (ty - ty0) * TILE_SIZE))
        except Exception as e:
            pass  # keep dark fallback

draw = ImageDraw.Draw(canvas, 'RGBA')

def aqi_color(v):
    if v <= 50:  return (0, 228, 0)
    if v <= 100: return (255, 255, 0)
    if v <= 150: return (255, 126, 0)
    if v <= 200: return (255, 0,   0)
    if v <= 300: return (143, 63, 151)
    return (126, 0, 35)

def aqi_radius(v):
    if v <= 50:  return 3
    if v <= 100: return 4
    if v <= 150: return 5
    if v <= 200: return 6
    if v <= 300: return 8
    return 10

for s in sensors:
    px, py = lon_lat_to_px(s['lon'], s['lat'], tx0, ty0, zoom)
    r = aqi_radius(s['aqi'])
    c = aqi_color(s['aqi'])
    # outer glow
    draw.ellipse([px - r, py - r, px + r, py + r], fill=(*c, 230))

# Legend
legend = [
    ((0, 228, 0),    '0-50   Good'),
    ((255, 255, 0),  '51-100 Moderate'),
    ((255, 126, 0),  '101-150 Sensitive'),
    ((255, 0, 0),    '151-200 Unhealthy'),
    ((143, 63, 151), '201-300 Very Unhealthy'),
    ((126, 0, 35),   '301+   Hazardous'),
]
lx, ly = 14, 14
box_r = 7
row_h = 22
pad_inner = 8
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)
    font_sm = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
except:
    font = ImageFont.load_default()
    font_sm = font

legend_h = len(legend) * row_h + pad_inner * 2
legend_w = 200
draw.rectangle([lx - 4, ly - 4, lx + legend_w, ly + legend_h], fill=(0, 0, 0, 160))
for i, (c, label) in enumerate(legend):
    cy = ly + pad_inner + i * row_h + box_r
    draw.ellipse([lx + pad_inner - box_r, cy - box_r, lx + pad_inner + box_r, cy + box_r], fill=(*c, 220))
    draw.text((lx + pad_inner + box_r + 8, cy - 8), label, fill=(240, 240, 240), font=font_sm)

# Title bar
draw.rectangle([0, ih - 32, iw, ih], fill=(0, 0, 0, 180))
draw.text((10, ih - 24), f"{city} Air Quality Index — {stamp}", fill=(220, 220, 220), font=font)
draw.text((iw - 10 - 80, ih - 24), "Clarity via BMM", fill=(140, 140, 140), font=font_sm)

buf = io.BytesIO()
canvas.save(buf, format='PNG', optimize=True)
sys.stdout.buffer.write(buf.getvalue())
`;

    const { execFile } = await import('child_process');
    const pngBuf = await new Promise((resolve, reject) => {
      const chunks = [];
      const py = execFile(PYTHON_BIN, ['-c', pythonScript], {
        maxBuffer: 20 * 1024 * 1024,
        timeout: 30_000,
        encoding: 'buffer',
      }, (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr?.toString?.() || String(err)));
        resolve(stdout);
      });
    });

    res.set({
      'Content-Type': 'image/png',
      'Content-Disposition': `inline; filename="aqi-${cityName.replace(/\s+/g, '-')}.png"`,
      'Cache-Control': 'no-cache',
    });
    res.send(pngBuf);
  } catch (err) {
    console.error('[aqi/render-png] failed:', err);
    res.status(500).json({ error: String(err?.message || err) });
  }
});

// ── Panahon wind history helper ───────────────────────────────────────────
// Proxied through the BMM Cloudflare Worker so Railway servers don't need
// direct egress to panahon.observatory.ph (Philippine IP, often unreachable).
async function fetchWindHistory(centerLat, centerLon, hours) {
  try {
    const url = `https://bmm-api.jbilagan.workers.dev/panahon/wind-history?lat=${centerLat}&lon=${centerLon}&hours=${hours}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return {};
    const data = await res.json();
    if (!data.windByHour || Object.keys(data.windByHour).length === 0) return {};
    return { windByHour: data.windByHour, stationName: data.stationName || '' };
  } catch {
    return {};
  }
}

// ── AQI animated GIF — PUBLIC, no auth ───────────────────────────────────
// Fetches 24h hourly history for all nearby Clarity sensors, renders each
// hour as a CARTO-tile frame, stitches into an animated GIF with PIL.
app.get('/api/aqi/render-gif', async (req, res) => {
  const lat     = parseFloat(req.query.lat    ?? '14.5995');
  const lon     = parseFloat(req.query.lon    ?? '120.9842');
  const nearby  = parseInt(req.query.nearby   ?? '50', 10);
  const hours   = Math.min(Math.max(parseInt(req.query.hours ?? '72', 10), 1), 72);
  const cityName = req.query.name || 'Metro Manila';

  try {
    // 1. Fetch current sensors (gives us ds_id + position for each)
    const bmmRes  = await fetch(`https://bmm-api.jbilagan.workers.dev/aqi/nearest?lat=${lat}&lon=${lon}&nearby=${nearby}`);
    const bmmData = await bmmRes.json();
    if (!bmmRes.ok) return res.status(502).json({ error: bmmData?.error || 'BMM API error' });

    const rawSensors = [bmmData.nearest, ...(bmmData.nearby ?? [])].filter(Boolean);
    if (rawSensors.length === 0) return res.status(404).json({ error: 'No sensors.' });

    // Deduplicate co-located sensors (keep first, ignore duplicates within 100m)
    const seen = new Set();
    const sensors = rawSensors.filter(s => {
      const k = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });

    // 2. Fetch full history for ALL sensors in one Clarity call
    const days = Math.ceil(hours / 24);
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    const histRes = await fetch(`https://bmm-api.jbilagan.workers.dev/aqi/history-range-all?days=${days}`);
    const histAll = histRes.ok ? await histRes.json() : {};

    // 3. Build timeline: { isoHour → [ {lat, lon, aqi, name} ] }
    const timeline = new Map();
    sensors.forEach(s => {
      const hist = (histAll[s.ds_id] ?? []).filter(e => e.hour >= cutoff);
      hist.forEach(entry => {
        if (!entry?.hour || entry.aqi == null) return;
        const h = entry.hour;
        if (!timeline.has(h)) timeline.set(h, []);
        timeline.get(h).push({ lat: s.lat, lon: s.lon, aqi: entry.aqi, name: s.sensor_name || '' });
      });
    });

    if (timeline.size === 0) return res.status(404).json({ error: 'No historical data found.' });

    const frames = Array.from(timeline.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([hour, pts]) => ({ hour, pts }));

    // 4. Fetch Panahon wind history (best-effort; GIF renders fine without it)
    const { windByHour = {}, stationName: windStation = '' } =
      await fetchWindHistory(lat, lon, hours);

    // 5. Run Python GIF renderer
    const pythonScript = `
import sys, json, math, io, urllib.request
from PIL import Image, ImageDraw, ImageFont

frames_data = ${JSON.stringify(frames)}
city = ${JSON.stringify(cityName)}
wind_by_hour = ${JSON.stringify(windByHour)}
wind_station = ${JSON.stringify(windStation)}

TILE_SIZE = 256

def lon_lat_to_tile(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    lat_r = math.radians(lat)
    y = int((1 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2 * n)
    return x, y

def lon_lat_to_px(lon, lat, tx0, ty0, z):
    n = 2 ** z
    px = (lon + 180) / 360 * n * TILE_SIZE - tx0 * TILE_SIZE
    lat_r = math.radians(lat)
    py = (1 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2 * n * TILE_SIZE - ty0 * TILE_SIZE
    return int(round(px)), int(round(py))

def aqi_color(v):
    if v <= 50:  return (0, 228, 0)
    if v <= 100: return (255, 255, 0)
    if v <= 150: return (255, 126, 0)
    if v <= 200: return (255, 0,   0)
    if v <= 300: return (143, 63, 151)
    return (126, 0, 35)

def aqi_radius(v):
    if v <= 50:  return 3
    if v <= 100: return 4
    if v <= 150: return 5
    if v <= 200: return 6
    if v <= 300: return 8
    return 10

def deg_to_compass(deg):
    dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW']
    return dirs[round((deg % 360) / 22.5) % 16]

def get_wind_for_hour(hour_iso):
    if hour_iso in wind_by_hour:
        return wind_by_hour[hour_iso]
    # Nearest available reading within 3 hours
    from datetime import datetime, timezone
    best, best_delta = None, float('inf')
    try:
        frame_dt = datetime.fromisoformat(hour_iso.replace('Z', '+00:00'))
        for h, w in wind_by_hour.items():
            delta = abs((frame_dt - datetime.fromisoformat(h.replace('Z', '+00:00'))).total_seconds())
            if delta < best_delta and delta <= 3 * 3600:
                best_delta, best = delta, w
    except Exception:
        pass
    return best

def draw_wind_badge(img, draw, wind, font, font_sm, iw):
    if not wind:
        return
    wdir = wind['wdir_deg']
    wspd = wind['wspd_mps']
    compass = deg_to_compass(wdir)
    badge_w, badge_h = 120, 46
    bx, by = iw - badge_w - 10, 10
    badge = Image.new('RGBA', (badge_w, badge_h), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(badge)
    bdraw.rectangle([0, 0, badge_w - 1, badge_h - 1], fill=(0, 0, 0, 160))
    # Arrow: direction wind blows TOWARD = (wdir + 180) % 360
    ar = 14
    ax, ay = 22, badge_h // 2
    angle_rad = math.radians((wdir + 180) % 360)
    tip_x = ax + ar * math.sin(angle_rad)
    tip_y = ay - ar * math.cos(angle_rad)
    tail_x = ax - (ar - 5) * math.sin(angle_rad)
    tail_y = ay + (ar - 5) * math.cos(angle_rad)
    bdraw.line([(tail_x, tail_y), (tip_x, tip_y)], fill=(255, 255, 255, 230), width=2)
    hs = 5
    perp = math.radians((wdir + 90) % 360)
    h1 = (tip_x - hs * math.sin(angle_rad) + hs * 0.6 * math.sin(perp),
          tip_y + hs * math.cos(angle_rad) - hs * 0.6 * math.cos(perp))
    h2 = (tip_x - hs * math.sin(angle_rad) - hs * 0.6 * math.sin(perp),
          tip_y + hs * math.cos(angle_rad) + hs * 0.6 * math.cos(perp))
    bdraw.polygon([(tip_x, tip_y), h1, h2], fill=(255, 255, 255, 230))
    bdraw.text((ax + ar + 8, 5), compass, fill=(255, 255, 255), font=font)
    bdraw.text((ax + ar + 8, 25), f"{wspd:.1f} m/s", fill=(190, 190, 190), font=font_sm)
    img.paste(badge, (bx, by), badge)

# Compute bounding box across ALL frames
all_lats = [p['lat'] for f in frames_data for p in f['pts']]
all_lons = [p['lon'] for f in frames_data for p in f['pts']]
pad = max(max(all_lats)-min(all_lats), max(all_lons)-min(all_lons)) * 0.4 + 0.005

lon_span = max(all_lons) - min(all_lons) + pad * 2
zoom = max(10, min(14, int(math.log2(900 * 0.4 * 360 / (256 * lon_span))) + 1))

tx0, ty0 = lon_lat_to_tile(min(all_lons) - pad, max(all_lats) + pad, zoom)
tx1, ty1 = lon_lat_to_tile(max(all_lons) + pad, min(all_lats) - pad, zoom)
tx0, tx1 = min(tx0, tx1), max(tx0, tx1)
ty0, ty1 = min(ty0, ty1), max(ty0, ty1)

iw = (tx1 - tx0 + 1) * TILE_SIZE
ih = (ty1 - ty0 + 1) * TILE_SIZE

# Download basemap tiles once
basemap = Image.new('RGB', (iw, ih), (18, 18, 30))
for tx in range(tx0, tx1 + 1):
    for ty in range(ty0, ty1 + 1):
        url = f"https://a.basemaps.cartocdn.com/dark_all/{zoom}/{tx}/{ty}.png"
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'RenderStudio-AQI/1.0'})
            with urllib.request.urlopen(req, timeout=6) as r:
                tile = Image.open(io.BytesIO(r.read())).convert('RGB')
            basemap.paste(tile, ((tx - tx0) * TILE_SIZE, (ty - ty0) * TILE_SIZE))
        except:
            pass

try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
    font_sm = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
except:
    font = ImageFont.load_default()
    font_sm = font

# Legend (draw once, paste on each frame)
legend = [
    ((0, 228, 0),    '0-50 Good'),
    ((255, 255, 0),  '51-100 Moderate'),
    ((255, 126, 0),  '101-150 Sensitive'),
    ((255, 0, 0),    '151-200 Unhealthy'),
    ((143, 63, 151), '201-300 Very Unhealthy'),
    ((126, 0, 35),   '301+  Hazardous'),
]
box_r, row_h, px, py = 6, 20, 10, 10
leg_w, leg_h = 175, len(legend) * row_h + 16
leg_img = Image.new('RGBA', (leg_w, leg_h), (0, 0, 0, 0))
leg_draw = ImageDraw.Draw(leg_img)
leg_draw.rectangle([0, 0, leg_w - 1, leg_h - 1], fill=(0, 0, 0, 160))
for i, (c, label) in enumerate(legend):
    cy = 8 + i * row_h + box_r
    leg_draw.ellipse([8 - box_r, cy - box_r, 8 + box_r, cy + box_r], fill=(*c, 220))
    leg_draw.text((8 + box_r + 6, cy - 8), label, fill=(240, 240, 240), font=font_sm)

gif_frames = []
for frame in frames_data:
    img = basemap.copy().convert('RGBA')
    draw = ImageDraw.Draw(img, 'RGBA')

    for p in frame['pts']:
        px_x, px_y = lon_lat_to_px(p['lon'], p['lat'], tx0, ty0, zoom)
        r = aqi_radius(p['aqi'])
        c = aqi_color(p['aqi'])
        draw.ellipse([px_x-r, px_y-r, px_x+r, px_y+r], fill=(*c, 230))

    # Time bar
    draw.rectangle([0, ih - 36, iw, ih], fill=(0, 0, 0, 200))
    from datetime import datetime, timezone, timedelta
    PHT = timezone(timedelta(hours=8))
    dt_utc = datetime.fromisoformat(frame['hour'].replace('Z', '+00:00'))
    dt_pht = dt_utc.astimezone(PHT)
    hour_label = dt_pht.strftime('%Y-%m-%d  %H:%M PHT')
    draw.text((10, ih - 28), f"{city}  {hour_label}", fill=(220, 220, 220), font=font)

    # Legend overlay
    img.paste(leg_img, (8, 8), leg_img)

    # Wind badge (top-right)
    draw_wind_badge(img, draw, get_wind_for_hour(frame['hour']), font, font_sm, iw)

    gif_frames.append(img.convert('P', palette=Image.ADAPTIVE, colors=256))

buf = io.BytesIO()
gif_frames[0].save(
    buf, format='GIF', save_all=True,
    append_images=gif_frames[1:],
    loop=0, duration=600, optimize=False
)
sys.stdout.buffer.write(buf.getvalue())
`;

    const { execFile } = await import('child_process');
    const tmpScript = path.join(os.tmpdir(), `aqi_gif_${Date.now()}_${Math.random().toString(36).slice(2)}.py`);
    await fsp.writeFile(tmpScript, pythonScript, 'utf-8');
    const gifBuf = await new Promise((resolve, reject) => {
      execFile(PYTHON_BIN, [tmpScript], {
        maxBuffer: 50 * 1024 * 1024,
        timeout: 120_000,
        encoding: 'buffer',
      }, (err, stdout, stderr) => {
        fsp.unlink(tmpScript).catch(() => {});
        if (err) return reject(new Error(stderr?.toString?.() || String(err)));
        resolve(stdout);
      });
    });

    res.set({
      'Content-Type': 'image/gif',
      'Content-Disposition': `inline; filename="aqi-${cityName.replace(/\s+/g, '-')}-${hours}h.gif"`,
      'Cache-Control': 'no-cache',
    });
    res.send(gifBuf);
  } catch (err) {
    console.error('[aqi/render-gif] failed:', err);
    res.status(500).json({ error: String(err?.message || err) });
  }
});

// ── PHAQI animated GIF — PUBLIC, no auth ─────────────────────────────────
// Same as /api/aqi/render-gif but uses Philippine Air Quality Index (PHAQI)
// computed from raw PM2.5 values using DENR breakpoints (DAO 2000-81).
app.get('/api/aqi/render-gif-phaqi', async (req, res) => {
  const lat      = parseFloat(req.query.lat    ?? '14.5995');
  const lon      = parseFloat(req.query.lon    ?? '120.9842');
  const nearby   = parseInt(req.query.nearby   ?? '50', 10);
  const hours    = Math.min(Math.max(parseInt(req.query.hours ?? '72', 10), 1), 72);
  const cityName = req.query.name || 'Metro Manila';

  try {
    const bmmRes  = await fetch(`https://bmm-api.jbilagan.workers.dev/aqi/nearest?lat=${lat}&lon=${lon}&nearby=${nearby}`);
    const bmmData = await bmmRes.json();
    if (!bmmRes.ok) return res.status(502).json({ error: bmmData?.error || 'BMM API error' });

    const seen = new Set();
    const sensors = [bmmData.nearest, ...(bmmData.nearby ?? [])].filter(Boolean).filter(s => {
      const k = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
      if (seen.has(k)) return false; seen.add(k); return true;
    });
    if (sensors.length === 0) return res.status(404).json({ error: 'No sensors.' });

    const days = Math.ceil(hours / 24);
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    const histRes = await fetch(`https://bmm-api.jbilagan.workers.dev/aqi/history-range-all?days=${days}`);
    const histAll = histRes.ok ? await histRes.json() : {};

    const timeline = new Map();
    sensors.forEach(s => {
      const hist = (histAll[s.ds_id] ?? []).filter(e => e.hour >= cutoff);
      hist.forEach(entry => {
        if (!entry?.hour || entry.pm25 == null) return;
        const h = entry.hour;
        if (!timeline.has(h)) timeline.set(h, []);
        timeline.get(h).push({ lat: s.lat, lon: s.lon, pm25: entry.pm25 });
      });
    });

    if (timeline.size === 0) return res.status(404).json({ error: 'No PM2.5 history found.' });

    const frames = Array.from(timeline.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([hour, pts]) => ({ hour, pts }));

    const { windByHour: windByHourPhaqi = {}, stationName: windStationPhaqi = '' } =
      await fetchWindHistory(lat, lon, hours);

    const pythonScript = `
import sys, json, math, io, urllib.request
from datetime import datetime, timezone, timedelta
from PIL import Image, ImageDraw, ImageFont

frames_data = ${JSON.stringify(frames)}
city = ${JSON.stringify(cityName)}
wind_by_hour = ${JSON.stringify(windByHourPhaqi)}
wind_station = ${JSON.stringify(windStationPhaqi)}

TILE_SIZE = 256
PHT = timezone(timedelta(hours=8))

# ── PHAQI from PM2.5 — DENR DAO 2000-81 breakpoints ─────────────────────
PHAQI_BP = [
    (0.0,  25.0,   0,  50),   # Good
    (25.1, 35.0,  51, 100),   # Fair
    (35.1, 45.0, 101, 150),   # Unhealthy
    (45.1, 55.0, 151, 200),   # Very Unhealthy
    (55.1, 90.0, 201, 300),   # Acutely Unhealthy
    (90.1, 500.0,301, 500),   # Emergency
]

def pm25_to_phaqi(pm25):
    for c_lo, c_hi, i_lo, i_hi in PHAQI_BP:
        if pm25 <= c_hi:
            return round(((i_hi - i_lo) / (c_hi - c_lo)) * (pm25 - c_lo) + i_lo)
    return 500

def phaqi_color(v):
    if v <= 50:  return (0, 176, 80)
    if v <= 100: return (255, 255, 0)
    if v <= 150: return (255, 126, 0)
    if v <= 200: return (255, 0,   0)
    if v <= 300: return (143, 63, 151)
    return (126, 0, 35)

def phaqi_radius(v):
    if v <= 50:  return 3
    if v <= 100: return 4
    if v <= 150: return 5
    if v <= 200: return 6
    if v <= 300: return 8
    return 10

def deg_to_compass(deg):
    dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW']
    return dirs[round((deg % 360) / 22.5) % 16]

def get_wind_for_hour(hour_iso):
    if hour_iso in wind_by_hour:
        return wind_by_hour[hour_iso]
    best, best_delta = None, float('inf')
    try:
        frame_dt = datetime.fromisoformat(hour_iso.replace('Z', '+00:00'))
        for h, w in wind_by_hour.items():
            delta = abs((frame_dt - datetime.fromisoformat(h.replace('Z', '+00:00'))).total_seconds())
            if delta < best_delta and delta <= 3 * 3600:
                best_delta, best = delta, w
    except Exception:
        pass
    return best

def draw_wind_badge(img, draw, wind, font, font_sm, iw):
    if not wind:
        return
    wdir = wind['wdir_deg']
    wspd = wind['wspd_mps']
    compass = deg_to_compass(wdir)
    badge_w, badge_h = 120, 46
    bx, by = iw - badge_w - 10, 10
    badge = Image.new('RGBA', (badge_w, badge_h), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(badge)
    bdraw.rectangle([0, 0, badge_w - 1, badge_h - 1], fill=(0, 0, 0, 160))
    ar = 14
    ax, ay = 22, badge_h // 2
    angle_rad = math.radians((wdir + 180) % 360)
    tip_x = ax + ar * math.sin(angle_rad)
    tip_y = ay - ar * math.cos(angle_rad)
    tail_x = ax - (ar - 5) * math.sin(angle_rad)
    tail_y = ay + (ar - 5) * math.cos(angle_rad)
    bdraw.line([(tail_x, tail_y), (tip_x, tip_y)], fill=(255, 255, 255, 230), width=2)
    hs = 5
    perp = math.radians((wdir + 90) % 360)
    h1 = (tip_x - hs * math.sin(angle_rad) + hs * 0.6 * math.sin(perp),
          tip_y + hs * math.cos(angle_rad) - hs * 0.6 * math.cos(perp))
    h2 = (tip_x - hs * math.sin(angle_rad) - hs * 0.6 * math.sin(perp),
          tip_y + hs * math.cos(angle_rad) + hs * 0.6 * math.cos(perp))
    bdraw.polygon([(tip_x, tip_y), h1, h2], fill=(255, 255, 255, 230))
    bdraw.text((ax + ar + 8, 5), compass, fill=(255, 255, 255), font=font)
    bdraw.text((ax + ar + 8, 25), f"{wspd:.1f} m/s", fill=(190, 190, 190), font=font_sm)
    img.paste(badge, (bx, by), badge)

def lon_lat_to_tile(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    lat_r = math.radians(lat)
    y = int((1 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2 * n)
    return x, y

def lon_lat_to_px(lon, lat, tx0, ty0, z):
    n = 2 ** z
    px = (lon + 180) / 360 * n * TILE_SIZE - tx0 * TILE_SIZE
    lat_r = math.radians(lat)
    py = (1 - math.log(math.tan(lat_r) + 1 / math.cos(lat_r)) / math.pi) / 2 * n * TILE_SIZE - ty0 * TILE_SIZE
    return int(round(px)), int(round(py))

all_lats = [p['lat'] for f in frames_data for p in f['pts']]
all_lons = [p['lon'] for f in frames_data for p in f['pts']]
pad = max(max(all_lats)-min(all_lats), max(all_lons)-min(all_lons)) * 0.4 + 0.005

lon_span = max(all_lons) - min(all_lons) + pad * 2
zoom = max(10, min(14, int(math.log2(900 * 0.4 * 360 / (256 * lon_span))) + 1))

tx0, ty0 = lon_lat_to_tile(min(all_lons) - pad, max(all_lats) + pad, zoom)
tx1, ty1 = lon_lat_to_tile(max(all_lons) + pad, min(all_lats) - pad, zoom)
tx0, tx1 = min(tx0, tx1), max(tx0, tx1)
ty0, ty1 = min(ty0, ty1), max(ty0, ty1)
iw = (tx1 - tx0 + 1) * TILE_SIZE
ih = (ty1 - ty0 + 1) * TILE_SIZE

basemap = Image.new('RGB', (iw, ih), (18, 18, 30))
for tx in range(tx0, tx1 + 1):
    for ty in range(ty0, ty1 + 1):
        url = f"https://a.basemaps.cartocdn.com/dark_all/{zoom}/{tx}/{ty}.png"
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'RenderStudio-AQI/1.0'})
            with urllib.request.urlopen(req, timeout=6) as r:
                tile = Image.open(io.BytesIO(r.read())).convert('RGB')
            basemap.paste(tile, ((tx - tx0) * TILE_SIZE, (ty - ty0) * TILE_SIZE))
        except:
            pass

try:
    font    = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
    font_sm = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
except:
    font = font_sm = ImageFont.load_default()

legend = [
    ((0, 176, 80),   '0-50   Good'),
    ((255, 255, 0),  '51-100 Fair'),
    ((255, 126, 0),  '101-150 Unhealthy'),
    ((255, 0, 0),    '151-200 Very Unhealthy'),
    ((143, 63, 151), '201-300 Acutely Unhealthy'),
    ((126, 0, 35),   '301+   Emergency'),
]
box_r, row_h = 6, 20
leg_w, leg_h = 205, len(legend) * row_h + 16
leg_img = Image.new('RGBA', (leg_w, leg_h), (0, 0, 0, 0))
leg_draw = ImageDraw.Draw(leg_img)
leg_draw.rectangle([0, 0, leg_w - 1, leg_h - 1], fill=(0, 0, 0, 160))
for i, (c, label) in enumerate(legend):
    cy = 8 + i * row_h + box_r
    leg_draw.ellipse([8-box_r, cy-box_r, 8+box_r, cy+box_r], fill=(*c, 220))
    leg_draw.text((8 + box_r + 6, cy - 8), label, fill=(240, 240, 240), font=font_sm)

gif_frames = []
for frame in frames_data:
    img = basemap.copy().convert('RGBA')
    draw = ImageDraw.Draw(img, 'RGBA')

    for p in frame['pts']:
        phaqi = pm25_to_phaqi(p['pm25'])
        px_x, px_y = lon_lat_to_px(p['lon'], p['lat'], tx0, ty0, zoom)
        r = phaqi_radius(phaqi)
        c = phaqi_color(phaqi)
        draw.ellipse([px_x-r, px_y-r, px_x+r, px_y+r], fill=(*c, 230))

    draw.rectangle([0, ih - 36, iw, ih], fill=(0, 0, 0, 200))
    dt_pht = datetime.fromisoformat(frame['hour'].replace('Z', '+00:00')).astimezone(PHT)
    draw.text((10, ih - 28), f"{city}  {dt_pht.strftime('%Y-%m-%d  %H:%M PHT')}  |  PHAQI (DENR)", fill=(220, 220, 220), font=font)

    img.paste(leg_img, (8, 8), leg_img)

    # Wind badge (top-right)
    draw_wind_badge(img, draw, get_wind_for_hour(frame['hour']), font, font_sm, iw)

    gif_frames.append(img.convert('P', palette=Image.ADAPTIVE, colors=256))

buf = io.BytesIO()
gif_frames[0].save(buf, format='GIF', save_all=True, append_images=gif_frames[1:],
                   loop=0, duration=600, optimize=False)
sys.stdout.buffer.write(buf.getvalue())
`;

    const { execFile } = await import('child_process');
    const tmpScript = path.join(os.tmpdir(), `phaqi_gif_${Date.now()}_${Math.random().toString(36).slice(2)}.py`);
    await fsp.writeFile(tmpScript, pythonScript, 'utf-8');
    const gifBuf = await new Promise((resolve, reject) => {
      execFile(PYTHON_BIN, [tmpScript], {
        maxBuffer: 50 * 1024 * 1024, timeout: 120_000, encoding: 'buffer',
      }, (err, stdout, stderr) => {
        fsp.unlink(tmpScript).catch(() => {});
        if (err) return reject(new Error(stderr?.toString?.() || String(err)));
        resolve(stdout);
      });
    });

    res.set({
      'Content-Type': 'image/gif',
      'Content-Disposition': `inline; filename="phaqi-${cityName.replace(/\s+/g, '-')}-${hours}h.gif"`,
      'Cache-Control': 'no-cache',
    });
    res.send(gifBuf);
  } catch (err) {
    console.error('[aqi/render-gif-phaqi] failed:', err);
    res.status(500).json({ error: String(err?.message || err) });
  }
});

// ─── Require auth for all /api/* routes ───────────────────────────────────
app.use('/api', requireAuth);

// ─── Ateneo BUILD Database lookup (read-only, via the public pdc-query function) ─
registerPdcRoutes(app, {
  // The signed-in user's Google access token (refreshed when expired), for the
  // Ateneo-only private tier. Never sent to the browser.
  accessToken: async (req) => {
    const tokens = typeof req.session.tokens === 'string' ? decryptTokens(req.session.tokens) : null;
    if (!tokens) throw new Error('Sign in again to use Ateneo-only data.');
    const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.OAUTH_REDIRECT_URI);
    auth.setCredentials(tokens);
    auth.on('tokens', (t) => { req.session.tokens = encryptTokens({ ...tokens, ...t }); });
    const { token } = await auth.getAccessToken();
    if (!token) throw new Error('Sign in again to use Ateneo-only data.');
    return token;
  },
});

// ─── Story exports (carousel zip, MP4) ───────────────────────────────────
registerStoryRoutes(app);

// Air-sensor summaries for posts and stories (Clarity via BMM; display only, no raw rows)
app.get('/api/aqi/series', async (req, res) => {
  try {
    const days = Math.min(30, Math.max(1, parseInt(req.query.days || '3', 10)));
    const [near, hist] = await Promise.all([
      fetch('https://bmm-api.jbilagan.workers.dev/aqi/nearest?lat=14.5995&lon=121.0244&nearby=120', { signal: AbortSignal.timeout(20000) }).then(r => r.json()),
      fetch(`https://bmm-api.jbilagan.workers.dev/aqi/history-range-all?days=${days}`, { signal: AbortSignal.timeout(30000) }).then(r => r.json()),
    ]);
    const nearby = [near.nearest, ...(near.nearby || [])].filter(Boolean);
    res.json(aqSeries(nearby, hist));
  } catch (e) { res.status(502).json({ error: `Air sensors are not reachable: ${e.message}` }); }
});

// ─── API: Projects ────────────────────────────────────────────────────────

// GET /api/projects
app.get('/api/projects', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    res.json(await drive.listProjects(driveApi));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/projects
app.post('/api/projects', async (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'name required' });
  try {
    const driveApi = getDrive(req);
    const manifest = await drive.createProject(driveApi, name.trim());
    res.status(201).json(manifest);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH /api/projects/:id
app.patch('/api/projects/:id', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    const manifest = await drive.updateProject(driveApi, req.params.id, req.body);
    res.json(manifest);
  } catch (e) { res.status(404).json({ error: e.message }); }
});

// DELETE /api/projects/:id
app.delete('/api/projects/:id', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    await drive.deleteProject(driveApi, req.params.id);
    res.sendStatus(204);
  } catch (e) { res.status(404).json({ error: e.message }); }
});

// ─── API: Files ──────────────────────────────────────────────────────────

// GET /api/projects/:id/tree
app.get('/api/projects/:id/tree', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    const files = await drive.listFiles(driveApi, req.params.id);
    res.json(files);
  } catch (e) { res.status(404).json({ error: e.message }); }
});

// GET /api/projects/:id/export.zip — every file in the project plus project.json, for backup or moving servers
app.get('/api/projects/:id/export.zip', async (req, res) => {
  try {
    const client = getDrive(req);
    const manifest = await drive.getProjectManifest(client, req.params.id);
    if (!manifest) return res.status(404).json({ error: 'project not found' });
    const files = await drive.listFiles(client, req.params.id);
    const archiver = (await import('archiver')).default;
    const safe = String(manifest.name || 'project').replace(/[^\w.-]+/g, '-').slice(0, 60);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safe}.zip"`);
    const zip = archiver('zip', { zlib: { level: 6 } });
    zip.on('error', (e) => { console.error('[export]', e.message); res.end(); });
    zip.pipe(res);
    const { driveFileIds: _ids, ...meta } = manifest;
    zip.append(JSON.stringify(meta, null, 2), { name: 'project.json' });
    for (const f of files) {
      try { zip.append(await drive.readFileBuffer(client, req.params.id, f.name), { name: f.name }); }
      catch (e) { zip.append(`Could not export ${f.name}: ${e.message}\n`, { name: `_export-errors/${f.name}.txt` }); }
    }
    await zip.finalize();
  } catch (e) { if (!res.headersSent) res.status(500).json({ error: e.message }); }
});

// GET /api/projects/:id/scan-debug — raw Drive listing for diagnosing missing files
app.get('/api/projects/:id/scan-debug', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    async function rawScan(parentId, prefix = '') {
      const r = await driveApi.files.list({
        q: `'${parentId}' in parents and trashed=false`,
        fields: 'files(id,name,mimeType)',
        spaces: 'drive',
        pageSize: 200,
      });
      const results = [];
      for (const f of r.data.files || []) {
        if (f.mimeType === 'application/vnd.google-apps.folder') {
          results.push({ type: 'folder', path: prefix + f.name, id: f.id });
          results.push(...await rawScan(f.id, prefix + f.name + '/'));
        } else {
          results.push({ type: 'file', path: prefix + f.name, mimeType: f.mimeType, id: f.id });
        }
      }
      return results;
    }
    const items = await rawScan(req.params.id);
    res.json({ folderId: req.params.id, count: items.length, items });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/projects/:id/assets  — image files only, for the Asset Panel
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']);
app.get('/api/projects/:id/assets', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    const files = await drive.listFiles(driveApi, req.params.id);
    const images = files
      .filter(f => IMAGE_EXTS.has((f.name || '').split('.').pop()?.toLowerCase()))
      .map(f => ({
        name: f.name,
        displayName: f.name.replace(/\.[^.]+$/, ''),
        url: `/api/projects/${req.params.id}/files/${encodeURIComponent(f.name)}/raw`,
      }));
    res.json(images);
  } catch (e) { res.status(404).json({ error: e.message }); }
});

// GET /api/projects/:id/files/:filename
app.get('/api/projects/:id/files/:filename', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    const content = await drive.readFile(driveApi, req.params.id, req.params.filename);
    res.json({ content });
  } catch (e) { res.status(404).json({ error: e.message }); }
});

// GET /api/projects/:id/files/:filename/raw
app.get('/api/projects/:id/files/:filename/raw', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    await drive.streamFile(driveApi, req.params.id, req.params.filename, res);
  } catch (e) {
    if (!res.headersSent) res.status(404).json({ error: e.message });
  }
});

// PUT /api/projects/:id/files/:filename  (upsert content)
app.put('/api/projects/:id/files/:filename', async (req, res) => {
  const { content = '' } = req.body;
  try {
    const driveApi = getDrive(req);
    await drive.writeFile(driveApi, req.params.id, req.params.filename, content);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/projects/:id/files  (create new file)
app.post('/api/projects/:id/files', async (req, res) => {
  const { name, content = '' } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'name required' });
  try {
    const driveApi = getDrive(req);
    const filename = name.trim();
    await drive.writeFile(driveApi, req.params.id, filename, content);
    const ext = filename.split('.').pop() || 'txt';
    res.status(201).json({ name: filename, type: ext });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/projects/:id/files/:filename
app.delete('/api/projects/:id/files/:filename', async (req, res) => {
  try {
    const driveApi = getDrive(req);
    await drive.deleteFile(driveApi, req.params.id, req.params.filename);
    res.sendStatus(204);
  } catch (e) { res.status(404).json({ error: e.message }); }
});

// ─── Share API ────────────────────────────────────────────────────────────

// POST /api/projects/:id/share  — create or refresh a public snapshot link

/** Posts and stories built from Ateneo-only data must not get a public link. */
function isInternalContent(content) {
  try {
    const j = typeof content === 'string' ? JSON.parse(content) : content;
    if (j?.internal) return true;
    if (j?.type === 'story') return (j.scenes || []).some(sc => sc?.post?.internal);
  } catch { /* not JSON: not a post */ }
  return false;
}
app.post('/api/projects/:id/share', requireAuth, async (req, res) => {
  try {
    const { filename } = req.body;
    if (!filename) return res.status(400).json({ error: 'filename required' });
    const driveApi = getDrive(req);
    const content  = await drive.readFile(driveApi, req.params.id, filename);
    if (isInternalContent(content?.content ?? content)) return res.status(403).json({ error: 'This uses Ateneo-only data, so it cannot get a public link.' });
    const fileType = filename.split('.').pop().toLowerCase();
    const title    = filename.replace(/\.[^.]+$/, '');

    // Reuse existing shareId for this project+file if present, so the link is stable
    let shareId;
    for (const [id, s] of shareStore) {
      if (s.projectId === req.params.id && s.filename === filename) { shareId = id; break; }
    }
    if (!shareId) shareId = crypto.randomBytes(10).toString('base64url');

    shareStore.set(shareId, {
      projectId: req.params.id, filename, fileType, title,
      content: typeof content === 'string' ? content : JSON.stringify(content),
      createdAt: new Date().toISOString(),
    });

    const host = `${req.protocol}://${req.get('host')}`;
    res.json({ shareId, url: `${host}/s/${shareId}` });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// DELETE /api/projects/:id/share/:filename  — revoke share
app.delete('/api/projects/:id/share/:filename', requireAuth, (req, res) => {
  const target = decodeURIComponent(req.params.filename);
  for (const [shareId, s] of shareStore) {
    if (s.projectId === req.params.id && s.filename === target) {
      shareStore.delete(shareId);
      return res.json({ ok: true });
    }
  }
  res.status(404).json({ error: 'Share not found.' });
});

// GET /rs/:shareId  — public: serve share data (no auth required)
app.get('/rs/:shareId', (req, res) => {
  const share = shareStore.get(req.params.shareId);
  if (!share) return res.status(404).json({ error: 'Share not found or has been revoked.' });
  res.json(share);
});

// ─── Gemini image generation API ──────────────────────────────────────────

app.get('/api/imagegen/status', (req, res) => {
  res.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    provider: 'gemini',
    model: GEMINI_IMAGE_MODEL,
  });
});

app.post('/api/projects/:id/image-assets/generate', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(400).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
  }

  const { assetName, asset } = req.body || {};
  if (!assetName?.trim()) return res.status(400).json({ error: 'assetName required' });

  const normalizedAsset = normalizeImageAsset(asset, assetName.trim());
  if (!normalizedAsset.prompt.trim()) return res.status(400).json({ error: 'Prompt is required.' });

  let generated;
  try {
    generated = await generateGeminiImage({
      prompt: buildImagePrompt(normalizedAsset),
      model: normalizedAsset.model,
      aspectRatio: normalizedAsset.aspectRatio,
    });
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Gemini image generation failed.' });
  }

  try {
    const driveApi = getDrive(req);
    const saved = await saveGeneratedProjectImage(driveApi, req.params.id, {
      base64Data: generated.data,
      mimeType: generated.mimeType,
      outputBasename: normalizedAsset.outputBasename,
    });

    const nextAsset = {
      ...normalizedAsset,
      lastGeneratedAt: saved.createdAt,
      generatedFiles: [
        { name: saved.imageFile.name, mimeType: saved.imageFile.mimeType, createdAt: saved.createdAt },
        ...normalizedAsset.generatedFiles,
      ].slice(0, 12),
    };
    const assetContent = serializeImageAsset(nextAsset, assetName.trim());

    // Save the updated .image asset file to Drive
    await drive.writeFile(driveApi, req.params.id, assetName.trim(), assetContent);

    await drive.mutateManifest(driveApi, req.params.id, (manifest) => {
      const ensureAsset = (name, type) => {
        if (!manifest.assets.find((e) => e.name === name)) manifest.assets.push({ name, type });
      };
      ensureAsset(assetName.trim(), 'image');
      ensureAsset(saved.imageFile.name, saved.imageFile.type);
    });

    res.json({ ok: true, assetContent, imageFile: saved.imageFile });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not save generated image.' });
  }
});

app.post('/api/projects/:id/notebook/image-cells/generate', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(400).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
  }

  const { prompt = '', outputBasename = 'notebook-image', aspectRatio = '1:1' } = req.body || {};
  if (!String(prompt).trim()) return res.status(400).json({ error: 'prompt required' });

  let generated;
  try {
    generated = await generateGeminiImage({ prompt: String(prompt).trim(), aspectRatio });
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Gemini image generation failed.' });
  }

  try {
    const driveApi = getDrive(req);
    const saved = await saveGeneratedProjectImage(driveApi, req.params.id, {
      base64Data: generated.data,
      mimeType: generated.mimeType,
      outputBasename,
    });
    res.json({ ok: true, imageFile: saved.imageFile });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Could not save generated image.' });
  }
});

// ─── Video board (keyframes → Replicate clips → stitched MP4) ────────────
mountVideoBoard(app, { drive, getDrive, rateLimit });

// ─── Migration: upload local projects to Drive ────────────────────────────

app.post('/api/migrate/upload-local', async (req, res) => {
  const driveApi = getDrive(req);
  const results = [];

  let entries;
  try {
    entries = await fsp.readdir(PROJECTS_ROOT, { withFileTypes: true });
  } catch {
    return res.json({ migrated: [], total: 0 });
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const localDir = path.join(PROJECTS_ROOT, entry.name);
    let projectName = entry.name;

    try {
      // Read manifest for project name
      const manifestPath = path.join(localDir, 'project.json');
      try {
        const m = JSON.parse(await fsp.readFile(manifestPath, 'utf-8'));
        if (m.name) projectName = m.name;
      } catch { /* use directory name */ }

      // Skip if a project with this name already exists in Drive (idempotent)
      const existingProjects = await drive.listProjects(driveApi);
      const alreadyExists = existingProjects.find(
        (p) => p.name.trim().toLowerCase() === projectName.trim().toLowerCase(),
      );
      if (alreadyExists) {
        results.push({ localId: entry.name, driveId: alreadyExists.id, name: projectName, ok: true, skipped: true });
        continue;
      }

      // Create project in Drive
      const driveProject = await drive.createProject(driveApi, projectName);

      // Upload all files in the local project directory
      const files = await fsp.readdir(localDir);
      for (const filename of files) {
        if (filename === 'project.json') continue;
        const filePath = path.join(localDir, filename);
        let stat;
        try { stat = await fsp.stat(filePath); } catch { continue; }
        if (!stat.isFile()) continue;

        const isText = /\.(md|json|mermaid|mindmap|reveal|timeline|qr|excalidraw|drawio|manim|chart|notebook|image|txt|tex|lottie)$/i.test(filename);
        const mimeType = drive.guessMimeType(filename);

        if (isText) {
          const content = await fsp.readFile(filePath, 'utf-8');
          await drive.writeFile(driveApi, driveProject.id, filename, content, mimeType);
        } else {
          const buffer = await fsp.readFile(filePath);
          await drive.writeFileBuffer(driveApi, driveProject.id, filename, buffer, mimeType);
        }
      }

      results.push({ localId: entry.name, driveId: driveProject.id, name: projectName, ok: true });
    } catch (e) {
      results.push({ localId: entry.name, name: projectName, ok: false, error: e.message });
    }
  }

  res.json({ migrated: results, total: results.length });
});

// ─── Google Sheets datasource API ────────────────────────────────────────────

/** Extract spreadsheet ID from any Sheets URL. */
function parseSheetUrl(url) {
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

/** Build a Sheets v4 client using the session's OAuth tokens. */
function getSheets(req) {
  const encBlob = req.session.tokens;
  if (typeof encBlob !== 'string') throw new Error('Session tokens missing');
  const tokens = decryptTokens(encBlob);
  if (!tokens) throw new Error('Session tokens missing');
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI,
  );
  auth.setCredentials(tokens);
  auth.on('tokens', (newTokens) => {
    req.session.tokens = encryptTokens({ ...tokens, ...newTokens });
  });
  return google.sheets({ version: 'v4', auth });
}

/**
 * POST /api/projects/:id/datasources/sheets
 * Body: { url: string, sheetName?: string }
 * Fetches a Google Sheet and returns { title, columns, rows }.
 */
app.post('/api/projects/:id/datasources/sheets', requireAuth, async (req, res) => {
  const { url, sheetName } = req.body ?? {};
  if (!url) return res.status(400).json({ error: 'url required' });

  const spreadsheetId = parseSheetUrl(url);
  if (!spreadsheetId) return res.status(400).json({ error: 'Could not parse spreadsheet ID from URL' });

  try {
    const sheets = getSheets(req);

    // Get spreadsheet metadata for title + sheet names
    const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: 'properties,sheets.properties' });
    const spreadsheetTitle = meta.data.properties?.title ?? 'Sheet';
    const sheetsList = meta.data.sheets?.map(s => s.properties?.title) ?? [];
    const targetSheet = sheetName ?? sheetsList[0] ?? 'Sheet1';

    // Fetch all values from the target sheet
    const resp = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: targetSheet,
    });

    const values = resp.data.values ?? [];
    if (values.length === 0) return res.status(422).json({ error: 'Sheet is empty' });

    const columns = values[0].map(h => String(h).trim());
    const rows = values.slice(1)
      .filter(row => row.some(v => v !== '' && v != null))
      .map(row =>
        columns.map((_, ci) => {
          const val = String(row[ci] ?? '').trim();
          const num = Number(val.replace(/,/g, ''));
          return val !== '' && !isNaN(num) ? num : val;
        })
      );

    res.json({
      title: spreadsheetTitle,
      sheetName: targetSheet,
      sheets: sheetsList,
      columns,
      rows,
    });
  } catch (e) {
    const status = e.code === 403 ? 403 : e.code === 404 ? 404 : 502;
    res.status(status).json({ error: e.message ?? 'Failed to fetch sheet' });
  }
});

// ─── Share endpoints ─────────────────────────────────────────────────────────

const PUBLIC_BASE = process.env.PUBLIC_URL?.replace(/\/$/, '')
  || (isDev ? 'http://localhost:5173' : 'https://render-studio-production.up.railway.app');

/**
 * POST /api/projects/:id/share
 * Body: { filename }
 * Creates a public share link for a file. Idempotent — re-sharing replaces the existing record.
 */
app.post('/api/projects/:id/share', async (req, res) => {
  if (!SB_URL || !SB_KEY) return res.status(503).json({ error: 'Sharing not configured on this server.' });
  const { filename } = req.body ?? {};
  if (!filename) return res.status(400).json({ error: 'filename required' });
  try {
    const driveApi = getDrive(req);
    const { content } = await drive.readFile(driveApi, req.params.id, filename);
    if (isInternalContent(content)) return res.status(403).json({ error: 'This uses Ateneo-only data, so it cannot get a public link.' });
    const fileType = filename.split('.').pop() ?? 'txt';
    const title    = filename.replace(/\.[^.]+$/, '');

    // Check for existing share (idempotent — reuse or replace)
    const manifest = await drive.getProjectManifest(driveApi, req.params.id);
    const existing = manifest?.shares?.[filename];

    const shareId = existing?.shareId ?? randomUUID().replace(/-/g, '').slice(0, 16);

    const ok = await sbUpsert({
      id:          shareId,
      file_type:   fileType,
      content,
      title,
      file_name:   filename,
      owner_email: req.session.user.email,
    });
    if (!ok) return res.status(502).json({ error: 'Failed to create share record.' });

    await drive.mutateManifest(driveApi, req.params.id, (m) => {
      if (!m.shares) m.shares = {};
      m.shares[filename] = { shareId, createdAt: existing?.createdAt ?? new Date().toISOString() };
    });

    res.json({ shareId, url: `${PUBLIC_BASE}/s/${shareId}` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * DELETE /api/projects/:id/share/:filename
 * Revokes the share link for a file.
 */
app.delete('/api/projects/:id/share/:filename', async (req, res) => {
  if (!SB_URL || !SB_KEY) return res.status(503).json({ error: 'Sharing not configured.' });
  try {
    const driveApi = getDrive(req);
    const manifest = await drive.getProjectManifest(driveApi, req.params.id);
    const shareInfo = manifest?.shares?.[req.params.filename];
    if (!shareInfo) return res.status(404).json({ error: 'No active share for this file.' });

    await sbDelete(shareInfo.shareId);

    await drive.mutateManifest(driveApi, req.params.id, (m) => {
      if (m.shares) delete m.shares[req.params.filename];
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── API Connector Registry ──────────────────────────────────────────────────
//
// MCP-inspired connector architecture: each connector declares its identity,
// parameter schema, and a transform function (raw API response → {columns, rows}).
// Connectors marked envVar: null are open/keyless — always available.
//
const BMM_API = 'https://bmm-api.jbilagan.workers.dev';

const API_CONNECTORS = [
  {
    id: 'breathe-metro-manila-aqi',
    name: 'Breathe Metro Manila — AQI',
    description: 'Real-time PM2.5 air quality from Clarity sensors across Metro Manila.',
    category: 'Environment',
    envVar: null, // proxied through bmm-api — no key needed here
    params: [
      {
        id: 'lat',
        label: 'Latitude',
        type: 'text',
        default: '14.5995',
        hint: 'Center point latitude (default: Manila City Hall)',
      },
      {
        id: 'lon',
        label: 'Longitude',
        type: 'text',
        default: '120.9842',
        hint: 'Center point longitude',
      },
      {
        id: 'nearby',
        label: 'Nearby stations',
        type: 'select',
        options: [
          { value: '0',  label: 'Nearest only' },
          { value: '3',  label: 'Nearest + 3 nearby' },
          { value: '5',  label: 'Nearest + 5 nearby' },
          { value: '10', label: 'Nearest + 10 nearby' },
        ],
        default: '5',
      },
    ],
    async fetch(params) {
      const lat    = encodeURIComponent(params.lat    || '14.5995');
      const lon    = encodeURIComponent(params.lon    || '120.9842');
      const nearby = encodeURIComponent(params.nearby || '5');
      const r = await fetch(`${BMM_API}/aqi/nearest?lat=${lat}&lon=${lon}&nearby=${nearby}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'BMM API error');

      const cols = ['sensor_name', 'aqi', 'category', 'pm25', 'trend', 'distance_km', 'lat', 'lon', 'timestamp'];
      const allSensors = [data.nearest, ...(data.nearby ?? [])].filter(Boolean);
      const rows = allSensors.map(s => [
        s.sensor_name ?? '',
        s.aqi ?? '',
        s.category ?? '',
        s.pm25 ?? '',
        s.trend ?? '',
        s.distance_km ?? '',
        s.lat ?? '',
        s.lon ?? '',
        s.timestamp ?? '',
      ]);
      return { columns: cols, rows };
    },
  },

  {
    id: 'breathe-metro-manila-traffic',
    name: 'Breathe Metro Manila — Traffic',
    description: 'Real-time TomTom traffic flow for any Metro Manila road segment.',
    category: 'Traffic',
    envVar: null, // proxied through bmm-api — no key needed here
    params: [
      {
        id: 'lat',
        label: 'Latitude',
        type: 'text',
        default: '14.5547',
        hint: 'Latitude of the road segment (default: EDSA–Makati)',
      },
      {
        id: 'lon',
        label: 'Longitude',
        type: 'text',
        default: '121.0244',
        hint: 'Longitude of the road segment',
      },
    ],
    async fetch(params) {
      const lat = encodeURIComponent(params.lat || '14.5547');
      const lon = encodeURIComponent(params.lon || '121.0244');
      const r = await fetch(`${BMM_API}/traffic?lat=${lat}&lon=${lon}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'BMM Traffic API error');

      const cols = ['jam_factor', 'label', 'current_speed_kmh', 'free_flow_speed_kmh', 'confidence'];
      const rows = [[
        data.jam_factor ?? '',
        data.label ?? '',
        data.current_speed_kmh ?? '',
        data.free_flow_speed_kmh ?? '',
        data.confidence ?? '',
      ]];
      return { columns: cols, rows };
    },
  },
];

/** GET /api/connectors — list available connectors with param schemas */
app.get('/api/connectors', requireAuth, (req, res) => {
  const list = API_CONNECTORS.map(c => ({
    id: c.id,
    name: c.name,
    description: c.description,
    category: c.category,
    available: c.envVar === null || !!process.env[c.envVar],
    params: c.params,
  }));
  res.json(list);
});

/** POST /api/connectors/:id/fetch — run a connector, returns {columns, rows} */
app.post('/api/connectors/:id/fetch', requireAuth, async (req, res) => {
  const connector = API_CONNECTORS.find(c => c.id === req.params.id);
  if (!connector) return res.status(404).json({ error: 'Unknown connector' });
  if (connector.envVar !== null && !process.env[connector.envVar]) {
    return res.status(503).json({ error: `${connector.name} requires ${connector.envVar} to be set` });
  }
  try {
    const params = req.body ?? {};
    const result = await connector.fetch(params);
    res.json(result);
  } catch (e) {
    res.status(502).json({ error: e.message || 'Connector fetch failed' });
  }
});

// ─── Manim AI repair helper ───────────────────────────────────────────────────
async function repairManimWithAI(code, errorText) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const prompt = `You are a Manim Community Edition (v0.18+) expert.
The following Python script failed to render with this error:

ERROR:
${String(errorText).slice(0, 2000)}

SCRIPT:
${String(code).slice(0, 8000)}

Fix the script so it renders correctly on Manim CE ≥0.18.
Available fonts on this server: "Open Sans", "Roboto", "Lato", "Liberation Sans", "Liberation Serif",
"Liberation Mono", "DejaVu Sans", "DejaVu Serif", "DejaVu Sans Mono", "FreeSans", "FreeSerif",
"FreeMono", "Noto Sans", "Noto Serif", "Noto Mono". Replace any other font= argument with one of these.
Common issues to check:
  - Code() class: use code_string= (not code=), remove font= and line_spacing= kwargs, rename style="..." to formatter_style="..."
  - Replace TransformMatchingTex / TransformMatchingShapes with ReplacementTransform
  - ShowCreation is removed → replace with Create()
  - FadeInFromDown/Up/Left/Right are removed → replace with FadeIn(mob, shift=DOWN/UP/LEFT/RIGHT)
  - TextMobject is removed → replace with Text(). TexMobject is removed → replace with Text() + Unicode.
  - get_graph_label() internally calls Tex — replace with Text("label", color=X).next_to(axes.i2gp(x, curve), UP)
  - Remove any unsupported kwargs mentioned in the error

LATEX RULES — CRITICAL:
  - NEVER use MathTex or Tex. LaTeX is NOT available in this render environment.
  - Replace every MathTex(...) and Tex(...) call with Text(...) using Unicode characters.
    Examples: MathTex(r"2\sigma") → Text("2σ"), MathTex(r"\mu") → Text("μ"), MathTex(r"x^2") → Text("x²")

AXIS LABELS — CRITICAL:
  - NEVER use axes.get_axis_labels() — it is unreliable across Manim versions.
  - NEVER pass Text() objects to get_axis_labels(), get_x_axis_label(), or get_y_axis_label().
  - Instead, position labels manually:
      x_label = Text("x", font_size=28).next_to(axes.get_x_axis().get_end(), UR, buff=0.2)
      y_label = Text("y", font_size=28).next_to(axes.get_y_axis().get_end(), UR, buff=0.2)
      self.add(x_label, y_label)
  - This works on all Manim versions. Use it every time.

Return ONLY the corrected Python source code. No explanation. No markdown code fences.`;
  try {
    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.05, maxOutputTokens: 8192 },
        }),
      }
    );
    const data = await r.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return text.replace(/^```(?:python)?\s*\n?/, '').replace(/\n?```\s*$/, '').trim() || null;
  } catch {
    return null;
  }
}

// ─── Manim render API ────────────────────────────────────────────────────────
const MANIM_BIN = (() => {
  const candidates = [
    '/opt/manim/bin/manim',                                                // Docker / Railway
    path.join(os.homedir(), 'Library', 'Python', '3.14', 'bin', 'manim'),  // macOS local
    path.join(os.homedir(), 'Library', 'Python', '3.13', 'bin', 'manim'),
    path.join(os.homedir(), 'Library', 'Python', '3.12', 'bin', 'manim'),
    '/opt/homebrew/bin/manim',
    '/usr/local/bin/manim',
    'manim',
  ];
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch { /* skip */ }
  }
  return 'manim';
})();

const MANIM_OUTPUT_DIR = path.join(os.tmpdir(), 'rs-manim-output');
await fsp.mkdir(MANIM_OUTPUT_DIR, { recursive: true });

// Sandboxed environment for Manim subprocess — no secrets leak
const MANIM_SAFE_ENV = {
  PATH: '/opt/manim/bin:/usr/local/bin:/usr/bin:/bin',
  HOME: os.tmpdir(),
  TMPDIR: os.tmpdir(),
  PYTHONDONTWRITEBYTECODE: '1',
};

const manimLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  keyGenerator: (req) => req.session?.user?.email || req.ip,
  message: { error: 'Render rate limit reached. Try again in a minute.' },
});

app.post('/api/manim/render', manimLimiter, async (req, res) => {
  const { content = '', className } = req.body;
  if (!className?.trim()) return res.status(400).json({ error: 'className required' });

  try {
    await execFileAsync(MANIM_BIN, ['--version'], { env: MANIM_SAFE_ENV });
  } catch {
    return res.json({ ok: false, missing: true });
  }

  const id = randomUUID();
  const tmpDir = path.join(os.tmpdir(), `rs-manim-${id}`);
  await fsp.mkdir(tmpDir, { recursive: true });
  const sceneFile = path.join(tmpDir, 'scene.py');

  // Patch generated code for known Manim API issues.
  // 1. Strip lines with unsupported Table kwargs.
  const UNSUPPORTED_ARGS = /\b(col_widths|row_heights)\s*=/;
  // 2. TransformMatchingTex only works on Tex/MathTex — use ReplacementTransform.
  // 3. Manim CE ≥ 0.18 rewrote Code(): removed `font`, removed `line_spacing`,
  //    renamed `code` → `code_string`, renamed `style` → `formatter_style`.
  // 4. LaTeX is NOT available — rewrite MathTex/Tex calls to Text() with unicode.
  //    Handles single-string calls. The regex matches one backslash (\\) before Greek names.
  const LATEX_ESCAPES = [
    [/\\alpha/g,   'α'], [/\\beta/g,    'β'], [/\\gamma/g,   'γ'], [/\\delta/g,   'δ'],
    [/\\epsilon/g, 'ε'], [/\\theta/g,   'θ'], [/\\lambda/g,  'λ'], [/\\mu/g,      'μ'],
    [/\\nu/g,      'ν'], [/\\pi/g,      'π'], [/\\sigma/g,   'σ'], [/\\tau/g,     'τ'],
    [/\\phi/g,     'φ'], [/\\chi/g,     'χ'], [/\\psi/g,     'ψ'], [/\\omega/g,   'ω'],
    [/\\Sigma/g,   'Σ'], [/\\Delta/g,   'Δ'], [/\\Omega/g,   'Ω'], [/\\Pi/g,      'Π'],
    [/\\Gamma/g,   'Γ'], [/\\Lambda/g,  'Λ'], [/\\Theta/g,   'Θ'],
    [/\\infty/g,   '∞'], [/\\pm/g,      '±'], [/\\times/g,   '×'], [/\\div/g,     '÷'],
    [/\\leq/g,     '≤'], [/\\geq/g,     '≥'], [/\\neq/g,     '≠'], [/\\approx/g,  '≈'],
    [/\\sum/g,     '∑'], [/\\int/g,     '∫'], [/\\sqrt/g,    '√'], [/\\cdot/g,    '·'],
    [/\^2/g,       '²'], [/\^3/g,       '³'], [/\^n/g,       'ⁿ'],
    [/_0/g,        '₀'], [/_1/g,        '₁'], [/_2/g,        '₂'], [/_3/g,        '₃'],
    [/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2'],
    [/[{}\\]/g,    ''],  // strip remaining braces and backslashes
  ];
  function mathTexToText(str) {
    let s = str;
    for (const [re, rep] of LATEX_ESCAPES) s = s.replace(re, rep);
    return s.trim();
  }
  // Replace MathTex/Tex calls with Text(). Handles single and multi-arg calls.
  // Matches the full MathTex(...) call (no nested parens in args — the common case).
  // Falls through for edge cases; AI repair handles those.
  const rewriteLatex = (src) => src.replace(
    /\b(?:MathTex|Tex)\s*\(([^)\n]*)\)/g,
    (fullMatch, argsStr) => {
      // Extract all positional string args (r"..." or "..." or '...')
      const strings = [];
      const strRe = /r?(['"])(.*?)\1/g;
      let m;
      while ((m = strRe.exec(argsStr)) !== null) strings.push(mathTexToText(m[2]));
      if (strings.length === 0) return fullMatch; // nothing to convert
      const combined = strings.join(' ').replace(/\s+/g, ' ').trim();
      // Preserve kwargs like font_size=36, color=RED, etc.
      const kwargs = argsStr.replace(/r?(['"])(.*?)\1\s*,?\s*/g, '').replace(/^[,\s]+/, '').trim();
      return kwargs ? `Text("${combined}", ${kwargs})` : `Text("${combined}")`;
    },
  );

  // Fonts actually installed on the render server
  const SAFE_FONTS = new Set([
    'open sans', 'roboto', 'lato', 'liberation sans', 'liberation serif', 'liberation mono',
    'dejavu sans', 'dejavu serif', 'dejavu sans mono',
    'freesans', 'freeserif', 'freemono',
    'noto sans', 'noto serif', 'noto mono',
  ]);

  const sanitizedPass1 = rewriteLatex(content
    .split('\n')
    .filter(line => !UNSUPPORTED_ARGS.test(line))
    .map(line => {
      // Replace unknown font="..." arguments in Text() calls with "DejaVu Sans"
      line = line.replace(/\bfont\s*=\s*(["'])([^"']+)\1/g, (match, q, name) =>
        SAFE_FONTS.has(name.toLowerCase()) ? match : `font="DejaVu Sans"`
      );
      // style="monokai" → formatter_style="monokai" (string-valued only; BOLD/ITALIC are unaffected)
      line = line.replace(/^(\s+)style\s*=\s*(?=["'])/, '$1formatter_style=');
      return line;
    })
    .join('\n'))
    .replace(/\bTransformMatchingTex\s*\(/g, 'ReplacementTransform(')
    .replace(/\bTransformMatchingShapes\s*\(/g, 'ReplacementTransform(')
    // code= → code_string= (multi-line Code( call spanning a newline)
    .replace(/\bCode\s*\(\s*code\s*=/g, 'Code(code_string=')
    // Remove `font="..."` kwarg lines (removed from Code in ≥0.18; note: font_size= is unaffected)
    .replace(/\n[ \t]+font\s*=\s*["'][^"'\n]*["'],?[ \t]*/g, '\n')
    // Remove `line_spacing=` kwarg lines inside Code() (also removed in ≥0.18)
    // Only when it appears as an indented-only-arg line (heuristic: value is a number)
    .replace(/\n[ \t]+line_spacing\s*=\s*[\d.]+,?[ \t]*/g, '\n')
    // self.next_section(...) — only meaningful with --save_sections; not used here and can
    // cause unexpected behavior in some render environments. Strip it entirely.
    .replace(/^[ \t]*self\s*\.\s*next_section\s*\([^)]*\)[ \t]*\n?/gm, '')
    // get_axis_labels(x_label=..., y_label=...) — internally creates Tex in old versions.
    // Match any variable name (not just axes/ax).
    .replace(/\b\w+\s*\.\s*get_axis_labels\s*\([^)]*\)\s*/g, 'VGroup() ')
    // get_x_axis_label / get_y_axis_label — same issue
    .replace(/\b\w+\s*\.\s*get_[xy]_axis_label\s*\([^)]*\)\s*/g, 'Text("") ')
    // get_graph_label — internally creates Tex from the label string; replace with empty Text
    .replace(/\b\w+\s*\.\s*get_graph_label\s*\([^)]*\)/g, 'Text("")')
    // ShowCreation removed in Manim CE ≥0.18 → Create
    .replace(/\bShowCreation\s*\(/g, 'Create(')
    // Old API class names
    .replace(/\bTextMobject\s*\(/g, 'Text(')
    .replace(/\bTexMobject\s*\(/g, 'Tex(')
    // Deprecated FadeIn directional variants → FadeIn(shift=...)
    .replace(/\bFadeInFromDown\s*\(([^)]+)\)/g, 'FadeIn($1, shift=DOWN)')
    .replace(/\bFadeInFromUp\s*\(([^)]+)\)/g, 'FadeIn($1, shift=UP)')
    .replace(/\bFadeInFromLeft\s*\(([^)]+)\)/g, 'FadeIn($1, shift=LEFT)')
    .replace(/\bFadeInFromRight\s*\(([^)]+)\)/g, 'FadeIn($1, shift=RIGHT)');

  // Second pass: catch any Tex() calls created by the TexMobject substitution above
  // (rewriteLatex ran before those replacements, so we need to run it again)
  const sanitized = rewriteLatex(sanitizedPass1);

  await fsp.writeFile(sceneFile, sanitized, 'utf-8');

  const MANIM_ARGS = [
    'render', '-ql', '--format', 'gif',
    '--disable_caching',
    '--media_dir', tmpDir,
    sceneFile, className.trim(),
  ];
  const MANIM_OPTS = { timeout: 120_000, env: { ...MANIM_SAFE_ENV, TMPDIR: tmpDir }, cwd: tmpDir };

  const walkForGif = async (dir) => {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { const r = await walkForGif(full); if (r) return r; }
      else if (e.name.endsWith('.gif')) return full;
    }
    return null;
  };

  let gifPath = null;
  let renderError = null;
  let autoFixed = false;
  let fixedCode = null;

  // First attempt
  try {
    await execFileAsync(MANIM_BIN, MANIM_ARGS, MANIM_OPTS);
    gifPath = await walkForGif(tmpDir);
  } catch (e) {
    renderError = e.stderr || e.message || 'Render failed';
  }

  // AI auto-repair: if first attempt failed and Gemini is configured, fix and retry once
  if (renderError && process.env.GEMINI_API_KEY) {
    try {
      fixedCode = await repairManimWithAI(sanitized, renderError);
      if (fixedCode) {
        await fsp.writeFile(sceneFile, fixedCode, 'utf-8');
        try {
          await execFileAsync(MANIM_BIN, MANIM_ARGS, MANIM_OPTS);
          gifPath = await walkForGif(tmpDir);
          if (gifPath) { renderError = null; autoFixed = true; }
        } catch (e2) {
          renderError = e2.stderr || e2.message || 'AI repair also failed';
        }
      }
    } catch { /* ignore AI errors, fall through to original error */ }
  }

  await fsp.rm(tmpDir, { recursive: true }).catch(() => {});

  if (!gifPath) {
    return res.json({ ok: false, error: renderError || 'No output file found after render.' });
  }

  const outFile = `${id}.gif`;
  await fsp.copyFile(gifPath, path.join(MANIM_OUTPUT_DIR, outFile));
  res.json({ ok: true, url: `/api/manim/output/${outFile}`, ...(autoFixed ? { autoFixed: true, fixedCode } : {}) });
});

app.get('/api/manim/output/:filename', (req, res) => {
  const name = path.basename(req.params.filename);
  const fp = path.join(MANIM_OUTPUT_DIR, name);
  res.sendFile(fp, { dotfiles: 'allow' }, (err) => {
    if (err) res.status(404).json({ error: 'File not found' });
  });
});

// ─── Tools — Image Processor ─────────────────────────────────────────────
{
  const multer  = (await import('multer')).default;
  const sharp   = (await import('sharp')).default;
  const archiver = (await import('archiver')).default;

  const upload = multer({
    storage: multer.memoryStorage(),
    limits:  { fileSize: 50 * 1024 * 1024, files: 100 },
    fileFilter: (_req, file, cb) => {
      cb(null, /^image\/(jpeg|png|webp|gif|tiff|avif|heic)$/i.test(file.mimetype));
    },
  });

  app.post('/api/tools/resize', upload.array('images', 100), async (req, res) => {
    const files = req.files;
    if (!files?.length) return res.status(400).json({ error: 'No images uploaded' });

    const preset  = req.body.preset  || 'web';       // web | thumb | custom
    const format  = req.body.format  || 'jpeg';       // jpeg | webp | png | original
    const quality = Math.min(100, Math.max(10, parseInt(req.body.quality) || 82));
    const stripExif = req.body.stripExif !== 'false';
    const customW = parseInt(req.body.width)  || 0;
    const customH = parseInt(req.body.height) || 0;
    const fit     = req.body.fit || 'inside';         // inside | cover | contain

    const PRESETS = {
      web:   { maxW: 1920, maxH: 1920, fit: 'inside' },
      thumb: { maxW: 400,  maxH: 400,  fit: 'cover'  },
      og:    { maxW: 1200, maxH: 630,  fit: 'cover'  },
    };

    const archive = archiver('zip', { zlib: { level: 6 } });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="processed.zip"');
    archive.pipe(res);

    for (const file of files) {
      try {
        let img = sharp(file.buffer);
        if (stripExif) img = img.rotate(); // auto-orient via EXIF then strip

        const meta = await img.metadata();

        if (preset === 'custom' && (customW || customH)) {
          img = img.resize(customW || null, customH || null, { fit, withoutEnlargement: true });
        } else {
          const p = PRESETS[preset] || PRESETS.web;
          img = img.resize(p.maxW, p.maxH, { fit: p.fit, withoutEnlargement: true });
        }

        const ext = format === 'original'
          ? (meta.format === 'png' ? 'png' : meta.format === 'webp' ? 'webp' : 'jpg')
          : format === 'png' ? 'png' : format === 'webp' ? 'webp' : 'jpg';

        if (ext === 'png')  img = img.png({ compressionLevel: 8, quality });
        else if (ext === 'webp') img = img.webp({ quality });
        else                img = img.jpeg({ quality, mozjpeg: true });

        const buf = await img.toBuffer();
        const base = file.originalname.replace(/\.[^.]+$/, '');
        const suffix = preset === 'thumb' ? '_thumb' : preset === 'og' ? '_og' : '_web';
        archive.append(buf, { name: `${base}${suffix}.${ext}` });
      } catch (e) {
        console.error('sharp error:', file.originalname, e.message);
        // Skip failed file, continue with rest
      }
    }

    archive.finalize();
  });

  // Probe endpoint — returns dimensions + file size for a batch of images
  app.post('/api/tools/probe', upload.array('images', 100), async (req, res) => {
    const sharp = (await import('sharp')).default;
    const files = req.files || [];
    const results = await Promise.all(files.map(async (f) => {
      try {
        const meta = await sharp(f.buffer).metadata();
        return { name: f.originalname, size: f.size, width: meta.width, height: meta.height, format: meta.format };
      } catch {
        return { name: f.originalname, size: f.size, error: true };
      }
    }));
    res.json(results);
  });
}

// ─── PPTX Import — convert uploaded .pptx to .rslides JSON ──────────────
{
  const multer = (await import('multer')).default;
  const pptxUpload = multer({
    storage: multer.memoryStorage(),
    limits:  { fileSize: 50 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ok = /pptx/i.test(file.originalname)
        || file.mimetype === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        || file.mimetype === 'application/octet-stream';
      cb(null, ok);
    },
  });

  const PPTX_BIN   = PYTHON_BIN;
  const PPTX_SCRIPT = path.join(__dirname, 'pptx_extractor.py');

  app.post('/api/import/pptx', pptxUpload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No .pptx file uploaded' });

    const tmpFile = path.join(os.tmpdir(), `rs-pptx-${randomUUID()}.pptx`);
    try {
      await fsp.writeFile(tmpFile, req.file.buffer);

      const result = await new Promise((resolve, reject) => {
        const child = execFile(
          PPTX_BIN, [PPTX_SCRIPT, tmpFile],
          { maxBuffer: 100 * 1024 * 1024, timeout: 30_000 },
          (err, stdout, stderr) => {
            if (err) return reject(new Error(stderr || err.message));
            try {
              resolve(JSON.parse(stdout));
            } catch {
              reject(new Error('Extractor returned invalid JSON'));
            }
          }
        );
      });

      if (result.error) return res.status(422).json({ error: result.error });
      res.json(result);
    } catch (e) {
      res.status(500).json({ error: e.message });
    } finally {
      fsp.unlink(tmpFile).catch(() => {});
    }
  });
}

// ─── Map Video — serve SVG map files to frontend ─────────────────────────
app.get('/api/mapvideo/map/:name', (req, res) => {
  const name = req.params.name.replace(/[^a-z0-9_-]/gi, '');
  const svgPath = path.join(__dirname, 'maps', `${name}.svg`);
  res.sendFile(svgPath, (err) => {
    if (err) res.status(404).json({ error: 'Map not found' });
  });
});

// ─── Map Video (.mapvideo) — JSON-to-Manim compiler + render ─────────────

/**
 * Parse an SVG file and build a {id: index} mapping of path elements.
 * Used to let the generated Manim script target specific countries by ISO code.
 */
function buildSvgIndexMap(svgContent) {
  const map = {};
  const re = /<path\b[^>]*\bid="([^"]+)"[^>]*/gi;
  // Start at index 1 (not 0) because the render endpoint injects a transparent
  // <rect> as the very first SVG element, pushing all <path> submobjects up by 1.
  let idx = 1;
  let match;
  while ((match = re.exec(svgContent)) !== null) {
    map[match[1]] = idx++;
  }
  return map;
}

// Map bounds matching SVG generation (2% padding each side) — must stay in sync with client
const MAP_BOUNDS_SERVER = {
  world:       { minLng: -187.20, minLat: -93.47, maxLng: 187.20, maxLat: 87.12 },
  philippines: { minLng: 115.76,  minLat: 3.66,   maxLng: 128.24, maxLat: 21.34 },
  asean:       { minLng: 88.90,   minLat: -15.90, maxLng: 146.10, maxLat: 30.90 },
  asia:        { minLng: 21.90,   minLat: -16.80, maxLng: 183.10, maxLat: 76.80 },
  europe:      { minLng: -26.40,  minLat: 33.24,  maxLng: 46.40,  maxLat: 72.76 },
};

/**
 * Compile a .mapvideo JSON spec into a Manim Python script string.
 */
function compileMapvideoToManim(spec, regionIndex, svgContent) {
  const style = spec.style || {};
  const bgColor   = style.bgColor || '#1a1a2e';
  const landColor  = style.landColor || '#5b8a72';
  const borderColor = style.borderColor || '#8fbca7';
  const hlColor    = style.highlightColor || '#e94560';
  const lblColor   = style.labelColor || '#ffffff';
  const fontName   = style.font || 'sans-serif';
  const mapName    = (spec.map || 'world').replace(/[^a-z0-9_-]/gi, '');
  const mapFile    = mapName + '.svg';

  // Extract SVG dimensions from the actual SVG file
  const vbMatch = svgContent?.match(/viewBox="[^"]*\s+[^"]*\s+([0-9.]+)\s+([0-9.]+)"/);
  const svgW = vbMatch ? parseFloat(vbMatch[1]) : 800;
  const svgH = vbMatch ? parseFloat(vbMatch[2]) : 600;

  // Use map-specific bounds so ll() coordinates match the SVG content
  const bounds = MAP_BOUNDS_SERVER[mapName] || MAP_BOUNDS_SERVER.world;
  const { minLng, maxLng, minLat, maxLat } = bounds;

  // Fit the viewBox into the default 16:9 Manim camera frame (14.2 × 8 units).
  // Maps wider than 16:9 fill the frame width; taller maps fill the frame height
  // with letterboxing on the sides. This keeps the video output at 16:9 without
  // distortion while showing the full intended map region.
  const CAMERA_W = 14.2;
  const CAMERA_H = 8.0;
  const vbAspect = svgW / svgH;
  const fitW = vbAspect >= (CAMERA_W / CAMERA_H) ? CAMERA_W : +(CAMERA_H * vbAspect).toFixed(4);

  const lines = [];
  lines.push('from manim import *');
  lines.push('import numpy as np');
  lines.push('');
  lines.push(`REGION_INDEX = ${JSON.stringify(regionIndex)}`);
  lines.push('');
  lines.push('class MapVideoScene(MovingCameraScene):');
  lines.push('    def construct(self):');
  lines.push(`        self.camera.background_color = "${bgColor}"`);
  lines.push(`        m = SVGMobject("${mapFile}")`);
  lines.push(`        # submobjects[0] is the injected transparent viewBox rect.`);
  lines.push(`        # Use it — not m.get_*() — so extra-SVG countries outside the viewBox`);
  lines.push(`        # don't skew the coordinate system or zoom level.`);
  lines.push(`        _vb = m.submobjects[0]`);
  lines.push(`        _vb_w = _vb.get_right()[0] - _vb.get_left()[0]`);
  lines.push(`        # Scale so the viewBox fills ${fitW} units wide (fits within 16:9 camera)`);
  lines.push(`        m.scale(${fitW} / _vb_w)`);
  lines.push(`        m.shift(ORIGIN - _vb.get_center())`);
  lines.push(`        for i, s in enumerate(m.submobjects):`);
  lines.push(`            if i == 0: continue  # skip viewBox rect`);
  lines.push(`            s.set_fill("${landColor}", opacity=1)`);
  lines.push(`            s.set_stroke("${borderColor}", width=0.5)`);
  lines.push(`        m.submobjects[0].set_fill(opacity=0).set_stroke(opacity=0)`);
  lines.push('');
  // ll() uses the viewBox rect bounds — exact match to the editor's latLngToPercent()
  lines.push(`        _ml = _vb.get_left()[0]`);
  lines.push(`        _mr = _vb.get_right()[0]`);
  lines.push(`        _mb = _vb.get_bottom()[1]`);
  lines.push(`        _mt = _vb.get_top()[1]`);
  lines.push(`        def ll(lat, lng):`);
  lines.push(`            x = _ml + ((lng - ${minLng}) / ${(maxLng - minLng).toFixed(6)}) * (_mr - _ml)`);
  lines.push(`            y = _mb + ((lat - ${minLat}) / ${(maxLat - minLat).toFixed(6)}) * (_mt - _mb)`);
  lines.push(`            return np.array([x, y, 0])`);
  lines.push('');
  lines.push('');

  // Dot radius scales with the deepest zoom in the spec so dots never overwhelm
  // dense geographic clusters. Formula: radius = zoomFrameWidth / 300, where
  // zoomFrameWidth = scale * fitW (the Manim camera width at the closest zoom).
  // Target ≈ 4-6px on a 1920-wide render at any zoom level.
  const deepestScale = (spec.scenes || [])
    .filter(s => s.type === 'zoom' && s.scale)
    .reduce((min, s) => Math.min(min, s.scale), 1.0);
  const dotRadius = +(deepestScale * fitW / 400).toFixed(4);
  lines.push(`        _dot_r = ${dotRadius}  # radius scales with deepest zoom (${deepestScale} * ${fitW} / 500)`);
  lines.push('');

  // Track created objects for fade_out
  let varIdx = 0;
  const nextVar = (prefix) => `${prefix}_${varIdx++}`;

  for (const scene of (spec.scenes || [])) {
    const dur = scene.duration || 1;
    switch (scene.type) {
      case 'show_map':
        lines.push(`        self.play(FadeIn(m), run_time=${dur})`);
        break;

      case 'zoom': {
        const t = scene.target || { lat: 0, lng: 0 };
        const s = scene.scale || 0.5;
        // frameW is relative to fitW (the viewBox width in Manim units), so
        // scale=1.0 always shows the full intended map region, not the camera edge.
        const frameW = (s * fitW).toFixed(2);
        lines.push(`        self.play(self.camera.frame.animate.set_width(${frameW}).move_to(ll(${t.lat}, ${t.lng})), run_time=${dur})`);
        break;
      }

      case 'highlight': {
        const regions = scene.regions || [];
        const color = scene.color || hlColor;
        if (regions.length === 1) {
          lines.push(`        _ri = REGION_INDEX.get("${regions[0]}")`);
          lines.push(`        if _ri is not None and _ri < len(m.submobjects):`);
          lines.push(`            self.play(m.submobjects[_ri].animate.set_fill("${color}", opacity=1), run_time=${dur})`);
        } else if (regions.length > 1) {
          const codes = regions.map(r => `"${r}"`).join(', ');
          lines.push(`        _anims = []`);
          lines.push(`        for _code in [${codes}]:`);
          lines.push(`            _ri = REGION_INDEX.get(_code)`);
          lines.push(`            if _ri is not None and _ri < len(m.submobjects):`);
          lines.push(`                _anims.append(m.submobjects[_ri].animate.set_fill("${color}", opacity=1))`);
          lines.push(`        if _anims:`);
          lines.push(`            self.play(*_anims, run_time=${dur})`);
        }
        break;
      }

      case 'label': {
        const p = scene.position || { lat: 0, lng: 0 };
        const text = (scene.text || '').replace(/"/g, '\\"');
        const color = scene.color || lblColor;
        const fontSize = scene.fontSize || 18;
        // Scale down: editor renders at (fontSize * 0.6) CSS px in a ~500px canvas;
        // Manim font_size=48 ≈ 1 Manim unit, so matching factor ≈ 0.5.
        const manimFontSize = Math.max(4, Math.round(fontSize * 0.5));
        const v = nextVar('lbl');
        lines.push(`        ${v} = Text("${text}", font_size=${manimFontSize}, font="${fontName}", color="${color}")`);
        // Position text so bottom-center is at the coordinate (matches editor CSS translate(-50%, -100%))
        lines.push(`        ${v}.next_to(ll(${p.lat}, ${p.lng}), UP, buff=0.02)`);
        lines.push(`        self.play(Write(${v}), run_time=${dur})`);
        break;
      }

      case 'arrow': {
        const from = scene.from || { lat: 0, lng: 0 };
        const to   = scene.to   || { lat: 0, lng: 0 };
        const color = scene.color || hlColor;
        const transport  = scene.transport  || 'arrow';
        const dashStyle  = scene.dashStyle  || 'solid';
        const isDashed   = dashStyle === 'dashed';
        const isDotted   = dashStyle === 'dotted';
        const needsDash  = isDashed || isDotted;
        const dashLen    = isDotted ? 0.07 : 0.18;
        const dashRatio  = isDotted ? 0.25 : 0.5;
        const numDashes  = isDotted ? 35 : 18;
        const tipLen     = 0.12;   // smaller than the old 0.2
        const v = nextVar('arr');

        const startPt = `ll(${from.lat}, ${from.lng})`;
        const endPt   = `ll(${to.lat}, ${to.lng})`;

        // ── Build the path ───────────────────────────────────────────────────
        if (scene.curved) {
          if (needsDash) {
            lines.push(`        _arc_${v} = ArcBetweenPoints(${startPt}, ${endPt}, angle=TAU/4, color="${color}", stroke_width=3)`);
            if (transport === 'arrow') lines.push(`        _arc_${v}.add_tip(tip_length=${tipLen})`);
            lines.push(`        ${v} = DashedVMobject(_arc_${v}, num_dashes=${numDashes}, dashed_ratio=${dashRatio})`);
          } else {
            lines.push(`        ${v} = ArcBetweenPoints(${startPt}, ${endPt}, angle=TAU/4, color="${color}", stroke_width=3)`);
            if (transport === 'arrow') lines.push(`        ${v}.add_tip(tip_length=${tipLen})`);
          }
        } else {
          if (transport === 'arrow') {
            if (needsDash) {
              lines.push(`        ${v} = DashedLine(${startPt}, ${endPt}, color="${color}", buff=0, stroke_width=3, dash_length=${dashLen}, dashed_ratio=${dashRatio})`);
              lines.push(`        ${v}.add_tip(tip_length=${tipLen})`);
            } else {
              lines.push(`        ${v} = Arrow(${startPt}, ${endPt}, color="${color}", buff=0, stroke_width=3, max_tip_length_to_length_ratio=0.12)`);
            }
          } else {
            if (needsDash) {
              lines.push(`        ${v} = DashedLine(${startPt}, ${endPt}, color="${color}", stroke_width=3, dash_length=${dashLen}, dashed_ratio=${dashRatio})`);
            } else {
              lines.push(`        ${v} = Line(${startPt}, ${endPt}, color="${color}", stroke_width=3)`);
            }
          }
        }

        // ── Animate ──────────────────────────────────────────────────────────
        if (transport === 'arrow') {
          lines.push(`        self.play(Create(${v}), run_time=${dur})`);
        } else {
          // Transport: faint path, then icon moves along it
          lines.push(`        ${v}.set_stroke(opacity=0.3)`);
          lines.push(`        self.add(${v})`);
          const iconVar = nextVar('trn');
          if (transport === 'airplane') {
            lines.push(`        ${iconVar} = Triangle(color="${color}", fill_color="${color}", fill_opacity=1).scale(0.12).rotate(-PI/2)`);
          } else if (transport === 'car') {
            lines.push(`        ${iconVar} = Square(color="${color}", fill_color="${color}", fill_opacity=1, side_length=0.18)`);
          } else if (transport === 'boat') {
            lines.push(`        ${iconVar} = Triangle(color="${color}", fill_color="${color}", fill_opacity=1).scale(0.12)`);
          } else if (transport === 'rocket') {
            lines.push(`        ${iconVar} = Triangle(color="${color}", fill_color="${color}", fill_opacity=1).scale(0.14).rotate(-PI/2)`);
          } else {
            lines.push(`        ${iconVar} = Dot(point=ORIGIN, color="${color}", radius=0.08)`);
          }
          lines.push(`        ${iconVar}.move_to(${startPt})`);
          lines.push(`        self.play(MoveAlongPath(${iconVar}, ${v}), run_time=${dur})`);
        }
        break;
      }

      case 'marker': {
        const p = scene.position || { lat: 0, lng: 0 };
        const color = scene.color || hlColor;
        const icon = scene.icon || 'circle';
        const rm = +(scene.radiusMultiplier ?? 1.0).toFixed(3);
        const v = nextVar('mk');

        if (icon === 'star') {
          lines.push(`        ${v} = Star(n=5, outer_radius=_dot_r*${rm}*2, inner_radius=_dot_r*${rm}, color="${color}", fill_color="${color}", fill_opacity=1).move_to(ll(${p.lat}, ${p.lng}))`);
        } else if (icon === 'pin') {
          lines.push(`        _pc = Dot(point=ORIGIN, color="${color}", radius=_dot_r*${rm}*1.2)`);
          lines.push(`        _pt = Triangle(color="${color}", fill_color="${color}", fill_opacity=1).scale(_dot_r*${rm}*0.5).next_to(_pc, DOWN, buff=0)`);
          lines.push(`        ${v} = VGroup(_pc, _pt).move_to(ll(${p.lat}, ${p.lng}))`);
        } else if (icon === 'flag') {
          lines.push(`        _pole = Line(ORIGIN, UP*_dot_r*${rm}*4, color="${color}", stroke_width=2)`);
          lines.push(`        _fg = Polygon(UP*_dot_r*${rm}*4, UP*_dot_r*${rm}*4+RIGHT*_dot_r*${rm}*3, UP*_dot_r*${rm}*2+RIGHT*_dot_r*${rm}*3, UP*_dot_r*${rm}*2, color="${color}", fill_color="${color}", fill_opacity=1)`);
          lines.push(`        ${v} = VGroup(_pole, _fg).move_to(ll(${p.lat}, ${p.lng}))`);
        } else if (icon === 'diamond') {
          lines.push(`        ${v} = Square(side_length=_dot_r*${rm}*2.5, color="${color}", fill_color="${color}", fill_opacity=1).rotate(PI/4).move_to(ll(${p.lat}, ${p.lng}))`);
        } else {
          // Default circle — radius scales with zoom and AQI severity
          lines.push(`        ${v} = Dot(point=ll(${p.lat}, ${p.lng}), color="${color}", radius=_dot_r*${rm})`);
        }
        lines.push(`        self.play(FadeIn(${v}, scale=0.5), run_time=${dur})`);

        // Optional label
        if (scene.label) {
          const lblVar = nextVar('mlbl');
          const escapedLabel = scene.label.replace(/"/g, '\\"');
          lines.push(`        ${lblVar} = Text("${escapedLabel}", font_size=8, font="${fontName}", color="${color}")`);
          lines.push(`        ${lblVar}.next_to(${v}, DOWN, buff=0.05)`);
          lines.push(`        self.play(FadeIn(${lblVar}), run_time=0.3)`);
        }
        break;
      }

      case 'pause':
        lines.push(`        self.wait(${dur})`);
        break;

      case 'fade_out':
        lines.push(`        self.play(*[FadeOut(mob) for mob in self.mobjects], run_time=${dur})`);
        break;
    }
  }

  // Ensure at least one statement in construct
  if ((spec.scenes || []).length === 0) {
    lines.push('        self.wait(1)');
  }

  return lines.join('\n') + '\n';
}

// Quality flag map: preset name → manim -q flag
const QUALITY_FLAGS = { draft: 'l', standard: 'm', presentation: 'h', hd: 'k' };

// Parse common Manim errors into plain English
function friendlyManimError(raw, mapName) {
  if (!raw) return 'Render failed with no output.';
  const keyMatch = raw.match(/KeyError:\s*'([^']+)'/);
  if (keyMatch) return `Region code "${keyMatch[1]}" was not found in the "${mapName}" map. Check your highlight or marker scenes.`;
  if (raw.includes('AttributeError')) return 'A scene has an invalid property. Check all scene parameters.';
  if (raw.includes('TypeError')) return 'A scene parameter has an unexpected type — check that numbers and strings are correct.';
  if (raw.includes('IndentationError') || raw.includes('SyntaxError')) return 'An internal code generation error occurred. Please report this.';
  if (raw.includes('timed out') || raw.includes('SIGTERM')) return 'Render timed out (3 min limit). Try reducing scene count or duration, or use Draft quality.';
  if (raw.includes('FileNotFoundError')) return 'A required file was missing during render.';
  // Return last non-empty line as fallback
  const lastLine = raw.split('\n').map(l => l.trim()).filter(Boolean).pop() || raw.slice(-200);
  return lastLine;
}

app.post('/api/mapvideo/render', manimLimiter, async (req, res) => {
  const { spec, format: reqFormat, quality: reqQuality } = req.body;
  const outputFormat = reqFormat === 'mp4' ? 'mp4' : 'gif';
  const qualityFlag  = QUALITY_FLAGS[reqQuality] ?? 'l';

  // ── Set up SSE stream ─────────────────────────────────────────────────────
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no'); // prevent nginx from buffering SSE
  res.flushHeaders();

  const send = (event) => {
    try { res.write(`data: ${JSON.stringify(event)}\n\n`); } catch { /* client disconnected */ }
  };

  // ── Validate spec ─────────────────────────────────────────────────────────
  let parsed;
  try {
    parsed = JSON.parse(spec || '{}');
  } catch {
    send({ type: 'error', message: 'Invalid JSON spec.' });
    return res.end();
  }
  if (!parsed.scenes?.length) {
    send({ type: 'error', message: 'No scenes defined in the spec. Add at least one scene.' });
    return res.end();
  }

  // ── Check Manim ───────────────────────────────────────────────────────────
  try {
    await execFileAsync(MANIM_BIN, ['--version'], { env: MANIM_SAFE_ENV });
  } catch {
    send({ type: 'missing' });
    return res.end();
  }

  send({ type: 'status', message: 'Setting up render environment…' });

  const mapName = (parsed.map || 'world').replace(/[^a-z0-9_-]/gi, '');
  const svgSrc  = path.join(__dirname, 'maps', `${mapName}.svg`);

  let regionIndex = {};
  let svgContent  = '';
  try {
    svgContent  = await fsp.readFile(svgSrc, 'utf-8');
    regionIndex = buildSvgIndexMap(svgContent);
  } catch {
    send({ type: 'error', message: `Map "${mapName}" not found on server.` });
    return res.end();
  }

  const pythonCode = compileMapvideoToManim(parsed, regionIndex, svgContent);
  const id     = randomUUID();
  const tmpDir = path.join(os.tmpdir(), `rs-mapvideo-${id}`);
  await fsp.mkdir(tmpDir, { recursive: true });

  // Inject transparent viewBox rect so Manim bounding box matches the editor's
  try {
    let modifiedSvg = svgContent;
    const vbFull = svgContent.match(/viewBox="([^"]*)"/);
    if (vbFull) {
      const [vbMinX, vbMinY, vbW, vbH] = vbFull[1].split(/[\s,]+/).map(Number);
      const rect = `<rect x="${vbMinX}" y="${vbMinY}" width="${vbW}" height="${vbH}" fill="none" stroke="none" opacity="0"/>`;
      modifiedSvg = modifiedSvg.replace(/(<svg[^>]*>)/, `$1\n${rect}`);
    }
    await fsp.writeFile(path.join(tmpDir, `${mapName}.svg`), modifiedSvg);
  } catch {
    await fsp.rm(tmpDir, { recursive: true }).catch(() => {});
    send({ type: 'error', message: `Could not prepare map "${mapName}".` });
    return res.end();
  }

  const sceneFile = path.join(tmpDir, 'scene.py');
  await fsp.writeFile(sceneFile, pythonCode, 'utf-8');

  // Count self.play() calls so the client can show a continuous overall progress bar
  const totalAnimations = Math.max(1, (pythonCode.match(/self\.play\(/g) || []).length);

  send({ type: 'status', message: `Rendering ${parsed.scenes.length} scene${parsed.scenes.length !== 1 ? 's' : ''}…` });
  send({ type: 'total', count: totalAnimations });

  // ── Spawn Manim and stream progress ──────────────────────────────────────
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(MANIM_BIN, [
        'render', `-q${qualityFlag}`, '--format', outputFormat,
        '--disable_caching',
        '--media_dir', tmpDir,
        sceneFile, 'MapVideoScene',
      ], {
        env: { ...MANIM_SAFE_ENV, TMPDIR: tmpDir },
        cwd: tmpDir,
      });

      let stderrBuf = '';

      // Manim emits progress to stderr
      child.stderr.on('data', (chunk) => {
        const text = chunk.toString();
        stderrBuf += text;

        for (const line of text.split('\n')) {
          const t = line.trim();
          if (!t) continue;

          // "Animation 2 :  45%|████..." — extract animation index + percent
          const progMatch = t.match(/Animation\s+(\d+)\s*:\s*(\d+)%/);
          if (progMatch) {
            const animIdx = parseInt(progMatch[1], 10);
            const pct     = parseInt(progMatch[2], 10);
            // Compute a continuous 0-100 overall percent across all animations
            const overall = Math.min(99, Math.round((animIdx * 100 + pct) / (totalAnimations * 100) * 100));
            send({ type: 'progress', animation: animIdx, percent: pct, overall });
            continue;
          }
          // Status lines: strip log-level prefix (e.g. "INFO     Rendering …")
          if (/Rendering|Rendered|Animation|Writing/.test(t)) {
            const clean = t.replace(/^[A-Z]+\s+/, '');
            send({ type: 'log', text: clean });
          }
        }
      });

      child.stdout.on('data', (chunk) => {
        const t = chunk.toString().trim();
        if (t) send({ type: 'log', text: t });
      });

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Render timed out (5 min limit). Try reducing scene count or duration, or use Draft quality.'));
      }, 300_000);

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(stderrBuf);
        else reject(new Error(stderrBuf || `Manim exited with code ${code}`));
      });

      child.on('error', (err) => { clearTimeout(timer); reject(err); });
    });

    // ── Find output file ──────────────────────────────────────────────────
    const walk = async (dir) => {
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { const r = await walk(full); if (r) return r; }
        else if (e.name.endsWith(`.${outputFormat}`)) return full;
      }
      return null;
    };
    const outputPath = await walk(tmpDir);

    if (!outputPath) {
      await fsp.rm(tmpDir, { recursive: true }).catch(() => {});
      send({ type: 'error', message: 'No output file found after render.' });
      return res.end();
    }

    const outFile = `${id}.${outputFormat}`;
    await fsp.copyFile(outputPath, path.join(MANIM_OUTPUT_DIR, outFile));
    await fsp.rm(tmpDir, { recursive: true }).catch(() => {});
    send({ type: 'done', url: `/api/manim/output/${outFile}` });
    res.end();

  } catch (e) {
    await fsp.rm(tmpDir, { recursive: true }).catch(() => {});
    const raw = e.message || '';
    send({ type: 'error', message: friendlyManimError(raw, mapName), raw: raw.slice(-3000) });
    res.end();
  }
});

// ─── AI proxy (Gemini + Claude) ───────────────────────────────────────────
// Routes claude-* models to Anthropic, everything else to Gemini.
// Both use OpenAI-compatible SSE streaming so no frontend changes needed.
const GEMINI_CHAT_BASE    = 'https://generativelanguage.googleapis.com/v1beta/openai';
const ANTHROPIC_CHAT_BASE = 'https://api.anthropic.com/v1';

app.get('/api/ai/status', (req, res) => {
  res.json({ configured: Boolean(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY) });
});

app.get('/api/ai/models', (req, res) => {
  const models = [];
  if (process.env.ANTHROPIC_API_KEY) {
    models.push({ id: 'claude-opus-4-6',   name: 'Claude Opus 4.6'   });
    models.push({ id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' });
  }
  if (process.env.GEMINI_API_KEY) {
    models.push({ id: 'gemini-2.5-pro',   name: 'Gemini 2.5 Pro'   });
    models.push({ id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' });
  }
  res.json({ models });
});

app.all('/api/ai/*', async (req, res) => {
  const subpath = req.path.replace(/^\/api\/ai/, '');
  if (subpath !== '/chat/completions') {
    return res.status(403).json({ error: 'Only /chat/completions is allowed' });
  }

  const model = req.body?.model || '';
  const isClaudeModel = model.startsWith('claude-');

  let url, authHeader;
  if (isClaudeModel) {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return res.status(503).json({ error: 'ANTHROPIC_API_KEY not configured' });
    url = `${ANTHROPIC_CHAT_BASE}${subpath}`;
    authHeader = `Bearer ${key}`;
  } else {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(503).json({ error: 'GEMINI_API_KEY not configured' });
    url = `${GEMINI_CHAT_BASE}${subpath}`;
    authHeader = `Bearer ${key}`;
  }

  const upstream = await fetch(url, {
    method: req.method,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': authHeader,
      ...(isClaudeModel ? { 'anthropic-version': '2023-06-01' } : {}),
    },
    body: (req.method !== 'GET' && req.method !== 'HEAD') ? JSON.stringify(req.body) : undefined,
  });

  res.status(upstream.status);
  const ct = upstream.headers.get('content-type');
  if (ct) res.setHeader('Content-Type', ct);

  upstream.body.pipeTo(new WritableStream({
    write(chunk) { res.write(chunk); },
    close()      { res.end(); },
    abort(err)   { if (!res.headersSent) res.status(502).end(); },
  }));
});

// ─── ComfyUI API proxy ────────────────────────────────────────────────────
app.use('/comfyui', requireAuth, (req, res) => {
  const rest = req.originalUrl.replace(/^\/comfyui/, '') || '/';
  const body = (req.method !== 'GET' && req.method !== 'HEAD' && req.body)
    ? JSON.stringify(req.body) : null;

  const options = {
    hostname: '127.0.0.1', port: 8188, method: req.method, path: rest,
    headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {},
  };

  const upstream = http.request(options, (ur) => {
    res.writeHead(ur.statusCode || 502, ur.headers);
    ur.pipe(res);
  });
  upstream.on('error', () => { if (!res.headersSent) res.status(502).send('ComfyUI is not reachable'); });
  if (body) upstream.write(body);
  upstream.end();
});

// ─── Proxy helpers ────────────────────────────────────────────────────────
function proxyTo(req, res, targetPort, upstreamPath) {
  const options = {
    hostname: '127.0.0.1', port: targetPort, method: req.method, path: upstreamPath,
    headers: { ...req.headers, host: `127.0.0.1:${targetPort}` },
  };
  const upstream = http.request(options, (ur) => {
    const headers = { ...ur.headers };
    delete headers['content-security-policy'];
    delete headers['content-security-policy-report-only'];
    res.writeHead(ur.statusCode || 502, headers);
    ur.pipe(res);
  });
  upstream.on('error', () => res.status(502).send(`Service on :${targetPort} is not reachable`));
  req.pipe(upstream);
}

app.get('/service-worker.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, max-age=0');
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send('');
});

// Vite HMR proxy — dev only
if (isDev) {
  app.use((req, res, next) => {
    const p = req.path;
    if (
      p.startsWith('/@vite/') || p.startsWith('/src/') ||
      p.startsWith('/node_modules/') || p.startsWith('/@fs/') ||
      p === '/__vite_ping'
    ) {
      return proxyTo(req, res, APP_PROXY.excalidraw.port, req.url);
    }
    next();
  });
}

app.use('/apps/:appKey', requireAuth, (req, res) => {
  const { appKey } = req.params;
  const target = APP_PROXY[appKey];
  if (!target) return res.status(404).send('Unknown app');
  const rest = req.originalUrl.replace(`/apps/${appKey}`, '') || '/';
  proxyTo(req, res, target.port, rest);
});

// ─── Static serving (production only) ────────────────────────────────────
if (!isDev) {
  const distDir = path.join(__dirname, 'dist');

  // Hashed assets (JS/CSS chunks) → cache forever
  app.use('/assets', express.static(path.join(distDir, 'assets'), {
    maxAge: '1y',
    immutable: true,
  }));

  // SVG maps for choropleth charts
  app.use('/maps', express.static(path.join(__dirname, 'maps'), { maxAge: '1y', immutable: true }));

  // Everything else → no caching so index.html is always fresh after a deploy
  app.use(express.static(distDir, { maxAge: 0, etag: false }));

  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// ─── Start ────────────────────────────────────────────────────────────────
http.createServer(app).listen(PORT, () => {
  const mode = isDev ? 'DEV API' : 'PRODUCTION';
  console.log(`Render Studio [${mode}] → http://localhost:${PORT}`);
  if (isDev) console.log('  Frontend (Vite HMR): http://localhost:5173');
  if (!process.env.GOOGLE_CLIENT_ID) {
    console.warn('  ⚠ GOOGLE_CLIENT_ID not set — OAuth login will not work');
  }
  if (!process.env.SESSION_SECRET) {
    console.warn('  ⚠ SESSION_SECRET not set — using insecure dev default');
  }
});
