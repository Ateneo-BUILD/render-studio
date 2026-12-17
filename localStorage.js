/**
 * Render Studio — local filesystem storage adapter (self-host mode).
 *
 * Same functions and shapes as driveStorage.js, so server.js can use either.
 * Each user gets a folder under RS_DATA_DIR (default ./data/projects):
 *   <root>/<user>/<projectId>/project.json  plus the project's files.
 * A "client" here is { root } for the signed-in user.
 * Projects are plain folders: back them up, copy or delete them with any file tool.
 */

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { guessMimeType as driveGuessMime } from './driveStorage.js';

const BASE = path.resolve(process.env.RS_DATA_DIR || './data/projects');

const safeId = (s) => String(s || '').replace(/[^a-zA-Z0-9_.@-]/g, '_').slice(0, 120) || 'user';

export function makeClient(userKey) {
  const root = path.join(BASE, safeId(userKey));
  fs.mkdirSync(root, { recursive: true });
  return { root };
}

function projectDir(client, id) {
  const clean = safeId(id);
  if (!clean || clean !== id) throw new Error('bad project id');
  return path.join(client.root, clean);
}

/** Resolve a file inside a project, refusing paths that leave it. */
function fileIn(dir, filename) {
  const p = path.resolve(dir, filename);
  if (!p.startsWith(dir + path.sep) || path.basename(p) === 'project.json') throw new Error('bad file name');
  return p;
}

async function readManifest(dir) {
  try { return JSON.parse(await fsp.readFile(path.join(dir, 'project.json'), 'utf8')); } catch { return null; }
}
async function saveManifest(dir, m) {
  m.updated = new Date().toISOString();
  await fsp.writeFile(path.join(dir, 'project.json'), JSON.stringify(m, null, 2));
}

async function walk(dir, rel = '') {
  const out = [];
  for (const e of await fsp.readdir(path.join(dir, rel), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await walk(dir, r));
    else if (r !== 'project.json') out.push(r);
  }
  return out;
}

export async function listProjects(client) {
  const out = [];
  for (const e of await fsp.readdir(client.root, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const m = await readManifest(path.join(client.root, e.name));
    if (m) out.push({ ...m, id: e.name });
  }
  return out.sort((a, b) => new Date(b.updated) - new Date(a.updated));
}

export async function createProject(client, name) {
  const id = crypto.randomBytes(8).toString('hex');
  const dir = path.join(client.root, id);
  await fsp.mkdir(dir, { recursive: true });
  const now = new Date().toISOString();
  await fsp.writeFile(path.join(dir, 'README.md'), `# ${name.trim()}\n\nStart writing here.\n`);
  const m = { id, name: name.trim(), created: now, updated: now, color: null, assets: [{ name: 'README.md', type: 'md' }], driveFileIds: {} };
  await saveManifest(dir, m);
  return m;
}

export async function updateProject(client, id, patch) {
  const dir = projectDir(client, id);
  const m = await readManifest(dir);
  if (!m) throw new Error('project.json not found');
  const { id: _i, created: _c, driveFileIds: _d, assets: _a, ...safe } = patch;
  Object.assign(m, safe);
  if (safe.name) m.name = safe.name.trim();
  await saveManifest(dir, m);
  return m;
}

/** Moves the project to <root>/.trash so it can be recovered by hand. */
export async function deleteProject(client, id) {
  const dir = projectDir(client, id);
  const trash = path.join(client.root, '.trash');
  await fsp.mkdir(trash, { recursive: true });
  await fsp.rename(dir, path.join(trash, `${id}-${Date.now()}`));
}

export async function listFiles(client, id) {
  const dir = projectDir(client, id);
  const m = (await readManifest(dir)) || { id, assets: [], driveFileIds: {}, created: new Date().toISOString(), color: null };
  const files = await walk(dir);
  const have = new Set(files);
  let dirty = false;
  for (const f of files) if (!m.assets.find(a => a.name === f)) { m.assets.push({ name: f, type: f.split('.').pop() || 'txt' }); dirty = true; }
  const kept = m.assets.filter(a => have.has(a.name));
  if (kept.length !== m.assets.length) { m.assets = kept; dirty = true; }
  if (dirty) await saveManifest(dir, m);
  return m.assets;
}

export async function readFile(client, id, filename) {
  return fsp.readFile(fileIn(projectDir(client, id), filename), 'utf8');
}

export async function readFileBuffer(client, id, filename) {
  return fsp.readFile(fileIn(projectDir(client, id), filename));
}

async function register(dir, filename, ext) {
  const m = await readManifest(dir);
  if (!m) throw new Error('project not found');
  if (!m.assets.find(a => a.name === filename)) m.assets.push({ name: filename, type: ext });
  await saveManifest(dir, m);
}

export async function writeFile(client, id, filename, content) {
  const dir = projectDir(client, id);
  const p = fileIn(dir, filename);
  await fsp.mkdir(path.dirname(p), { recursive: true });
  await fsp.writeFile(p, content);
  await register(dir, filename, filename.split('.').pop() || 'txt');
}

export async function writeFileBuffer(client, id, filename, buffer) {
  const dir = projectDir(client, id);
  const p = fileIn(dir, filename);
  await fsp.mkdir(path.dirname(p), { recursive: true });
  await fsp.writeFile(p, buffer);
  await register(dir, filename, filename.split('.').pop() || 'bin');
}

export async function deleteFile(client, id, filename) {
  const dir = projectDir(client, id);
  await fsp.unlink(fileIn(dir, filename));
  const m = await readManifest(dir);
  if (m) { m.assets = m.assets.filter(a => a.name !== filename); await saveManifest(dir, m); }
}

export async function streamFile(client, id, filename, res) {
  let p;
  try { p = fileIn(projectDir(client, id), filename); } catch { res.status(400).json({ error: 'bad file name' }); return; }
  if (!fs.existsSync(p)) { res.status(404).json({ error: 'file not found' }); return; }
  res.setHeader('Content-Type', driveGuessMime(filename));
  fs.createReadStream(p).pipe(res);
}

export async function getProjectManifest(client, id) {
  return readManifest(projectDir(client, id));
}

export async function mutateManifest(client, id, fn) {
  const dir = projectDir(client, id);
  const m = await readManifest(dir);
  if (!m) throw new Error('project not found');
  if (!Array.isArray(m.assets)) m.assets = [];
  fn(m);
  await saveManifest(dir, m);
}

export const guessMimeType = driveGuessMime;
