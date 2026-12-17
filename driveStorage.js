/**
 * Render Studio — Google Drive storage adapter
 *
 * All exported functions accept a `driveApi` created by makeClient().
 * The driveApi wraps a googleapis Drive v3 instance with token-refresh handling.
 *
 * project.json shape (stored inside each project Drive folder):
 * {
 *   id: "<drive-folder-id>",
 *   name: "My Project",
 *   created: "ISO string",
 *   updated: "ISO string",
 *   color: null | "#hex",
 *   assets: [{ name: "README.md", type: "md" }],
 *   driveFileIds: { "README.md": "<file-id>", "project.json": "<file-id>", ... }
 * }
 */

import { google } from 'googleapis';
import { Readable } from 'stream';

const ROOT_FOLDER_NAME = 'Render Studio';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

// ── Client factory ─────────────────────────────────────────────────────────

/**
 * Create an authenticated Drive API client.
 * @param {object} tokens  - { access_token, refresh_token, expiry_date, ... }
 * @param {function} onRefresh - called with new tokens when auto-refreshed
 * @returns googleapis Drive v3 client (the `driveApi` used by all other fns)
 */
export function makeClient(tokens, onRefresh) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.OAUTH_REDIRECT_URI,
  );
  auth.setCredentials(tokens);
  if (onRefresh) {
    auth.on('tokens', (newTokens) => onRefresh(newTokens));
  }
  return google.drive({ version: 'v3', auth });
}

// ── Internal helpers ───────────────────────────────────────────────────────

/** Recursively list all non-folder files inside parentId, returning { path, id }[].
 *  path is relative to the project root, e.g. "sketches/drawing.excalidraw". */
async function scanSubfolders(driveApi, parentId, prefix = '') {
  const resp = await driveApi.files.list({
    q: `'${parentId}' in parents and trashed=false`,
    fields: 'files(id,name,mimeType)',
    spaces: 'drive',
    pageSize: 200,
  });
  const results = [];
  for (const file of resp.data.files || []) {
    if (file.name === 'project.json') continue;
    if (file.mimeType === FOLDER_MIME) {
      const sub = await scanSubfolders(driveApi, file.id, `${prefix}${file.name}/`);
      results.push(...sub);
    } else {
      results.push({ path: prefix + file.name, id: file.id });
    }
  }
  return results;
}

/** Find or create a subfolder by name inside parentId. Returns the folder Drive ID. */
async function findOrCreateSubfolder(driveApi, parentId, folderName) {
  const resp = await driveApi.files.list({
    q: `'${parentId}' in parents and name='${folderName}' and mimeType='${FOLDER_MIME}' and trashed=false`,
    fields: 'files(id)',
    spaces: 'drive',
  });
  if (resp.data.files?.length) return resp.data.files[0].id;
  const created = await driveApi.files.create({
    requestBody: { name: folderName, mimeType: FOLDER_MIME, parents: [parentId] },
    fields: 'id',
  });
  return created.data.id;
}

async function collectStream(readable) {
  const chunks = [];
  for await (const chunk of readable) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

async function downloadFileById(driveApi, fileId) {
  const resp = await driveApi.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' },
  );
  const buf = await collectStream(resp.data);
  return buf.toString('utf-8');
}

async function downloadFileByIdAsBuffer(driveApi, fileId) {
  const resp = await driveApi.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' },
  );
  return collectStream(resp.data);
}

async function uploadToDrive(driveApi, folderId, filename, content, mimeType = 'text/plain') {
  const body = typeof content === 'string' ? Readable.from([content]) : Readable.from(content);
  const resp = await driveApi.files.create({
    requestBody: { name: filename, parents: [folderId] },
    media: { mimeType, body },
    fields: 'id',
  });
  return resp.data.id;
}

async function updateInDrive(driveApi, fileId, content, mimeType = 'text/plain') {
  const body = typeof content === 'string' ? Readable.from([content]) : Readable.from(content);
  await driveApi.files.update({
    fileId,
    media: { mimeType, body },
  });
}

async function readProjectManifest(driveApi, folderId) {
  const resp = await driveApi.files.list({
    q: `'${folderId}' in parents and name='project.json' and trashed=false`,
    fields: 'files(id)',
    spaces: 'drive',
  });
  const files = resp.data.files || [];
  if (!files.length) return { manifest: null, manifestFileId: null };

  const manifestFileId = files[0].id;
  const raw = await downloadFileById(driveApi, manifestFileId);
  const manifest = JSON.parse(raw);
  if (!manifest.driveFileIds) manifest.driveFileIds = {};
  if (!Array.isArray(manifest.assets)) manifest.assets = [];
  return { manifest, manifestFileId };
}

async function saveProjectManifest(driveApi, folderId, manifest, manifestFileId) {
  manifest.updated = new Date().toISOString();
  const body = JSON.stringify(manifest, null, 2);
  if (manifestFileId) {
    await updateInDrive(driveApi, manifestFileId, body, 'application/json');
  } else {
    const newId = await uploadToDrive(driveApi, folderId, 'project.json', body, 'application/json');
    manifest.driveFileIds['project.json'] = newId;
  }
}

// ── Exported API ───────────────────────────────────────────────────────────

/**
 * Find or create the top-level "Render Studio" folder in the user's Drive.
 * Returns the Drive folder ID.
 */
export async function findOrCreateRoot(driveApi) {
  const resp = await driveApi.files.list({
    q: `name='${ROOT_FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and 'root' in parents and trashed=false`,
    fields: 'files(id,createdTime)',
    orderBy: 'createdTime',
    spaces: 'drive',
  });
  const files = resp.data.files || [];
  if (files.length) return files[0].id; // always use the oldest one

  const created = await driveApi.files.create({
    requestBody: { name: ROOT_FOLDER_NAME, mimeType: FOLDER_MIME },
    fields: 'id',
  });
  return created.data.id;
}

/**
 * List all projects (folders inside the "Render Studio" root).
 * Returns array of manifest objects sorted by updated desc.
 */
export async function listProjects(driveApi) {
  const rootId = await findOrCreateRoot(driveApi);
  const resp = await driveApi.files.list({
    q: `'${rootId}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`,
    fields: 'files(id,name,createdTime,modifiedTime)',
    orderBy: 'modifiedTime desc',
    spaces: 'drive',
  });
  const folders = resp.data.files || [];

  const projects = [];
  for (const folder of folders) {
    try {
      const { manifest } = await readProjectManifest(driveApi, folder.id);
      if (manifest) {
        manifest.id = folder.id; // Ensure id matches real Drive folder id
        projects.push(manifest);
      } else {
        // Synthesize minimal manifest if project.json is missing
        projects.push({
          id: folder.id,
          name: folder.name,
          created: folder.createdTime,
          updated: folder.modifiedTime,
          color: null,
          assets: [],
          driveFileIds: {},
        });
      }
    } catch { /* skip malformed */ }
  }

  return projects.sort((a, b) => new Date(b.updated) - new Date(a.updated));
}

/**
 * Create a new project folder with seed files (project.json + README.md).
 * Returns the new project manifest.
 */
export async function createProject(driveApi, name) {
  const rootId = await findOrCreateRoot(driveApi);

  const folderResp = await driveApi.files.create({
    requestBody: { name: name.trim(), mimeType: FOLDER_MIME, parents: [rootId] },
    fields: 'id',
  });
  const folderId = folderResp.data.id;
  const now = new Date().toISOString();

  // Upload README.md
  const readmeId = await uploadToDrive(
    driveApi, folderId, 'README.md',
    `# ${name.trim()}\n\nStart writing here.\n`,
    'text/plain',
  );

  // Build and upload project.json
  const manifest = {
    id: folderId,
    name: name.trim(),
    created: now,
    updated: now,
    color: null,
    assets: [{ name: 'README.md', type: 'md' }],
    driveFileIds: { 'README.md': readmeId },
  };
  const manifestId = await uploadToDrive(
    driveApi, folderId, 'project.json',
    JSON.stringify(manifest, null, 2),
    'application/json',
  );
  manifest.driveFileIds['project.json'] = manifestId;

  // Re-save manifest with its own driveFileId recorded
  await updateInDrive(driveApi, manifestId, JSON.stringify(manifest, null, 2), 'application/json');

  return manifest;
}

/**
 * Update project metadata (name, color, etc.).
 * Renames the Drive folder if `patch.name` is present.
 */
export async function updateProject(driveApi, folderId, patch) {
  const { manifest, manifestFileId } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project.json not found');

  // Block overrides of immutable fields
  const { id: _id, created: _created, driveFileIds: _dfids, assets: _assets, ...safePatch } = patch;
  Object.assign(manifest, safePatch);

  if (safePatch.name) {
    await driveApi.files.update({
      fileId: folderId,
      requestBody: { name: safePatch.name.trim() },
    });
    manifest.name = safePatch.name.trim();
  }

  await saveProjectManifest(driveApi, folderId, manifest, manifestFileId);
  return manifest;
}

/**
 * Move a project to Drive trash.
 */
export async function deleteProject(driveApi, folderId) {
  await driveApi.files.update({
    fileId: folderId,
    requestBody: { trashed: true },
  });
}

/**
 * List files in a project.
 * Scans Drive subfolders to auto-discover files not yet in the manifest
 * (e.g. Excalidraw files imported directly into Drive subfolders).
 * Newly discovered files are registered in project.json automatically.
 * Returns manifest.assets array, which may include paths like "folder/file.excalidraw".
 */
export async function listFiles(driveApi, folderId) {
  let { manifest, manifestFileId } = await readProjectManifest(driveApi, folderId);

  // If no project.json exists (folder created directly in Drive), bootstrap a minimal one
  if (!manifest) {
    manifest = {
      id: folderId,
      assets: [],
      driveFileIds: {},
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
      color: null,
    };
    manifestFileId = null;
  }

  // Scan all files in Drive (root + subfolders) and register any not yet in manifest
  let driveFiles = [];
  try {
    driveFiles = await scanSubfolders(driveApi, folderId);
  } catch (err) {
    console.error('[listFiles] Drive scan failed:', err.message);
    return manifest.assets; // return what we have rather than throwing
  }

  let dirty = false;
  for (const { path, id } of driveFiles) {
    if (!manifest.driveFileIds[path]) {
      manifest.driveFileIds[path] = id;
      const ext = path.split('.').pop() || 'txt';
      if (!manifest.assets.find(a => a.name === path)) {
        manifest.assets.push({ name: path, type: ext });
        dirty = true;
      }
    }
  }
  console.log(`[listFiles] scanned ${driveFiles.length} Drive files, ${manifest.assets.length} total assets${dirty ? ' (manifest updated)' : ''}`);
  if (dirty) {
    try {
      await saveProjectManifest(driveApi, folderId, manifest, manifestFileId);
    } catch (err) {
      console.error('[listFiles] manifest save failed:', err.message);
      // Still return the discovered files even if save fails
    }
  }

  return manifest.assets;
}

/**
 * Read a file's text content from Drive.
 */
export async function readFile(driveApi, folderId, filename) {
  const { manifest } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project not found');
  const fileId = manifest.driveFileIds[filename];
  if (!fileId) throw new Error(`file not found: ${filename}`);
  return downloadFileById(driveApi, fileId);
}

/** Read a file's raw bytes from Drive (used by project export). */
export async function readFileBuffer(driveApi, folderId, filename) {
  const { manifest } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project not found');
  const fileId = manifest.driveFileIds[filename];
  if (!fileId) throw new Error(`file not found: ${filename}`);
  return downloadFileByIdAsBuffer(driveApi, fileId);
}

/**
 * Create or update a text file in Drive. Registers the file in the manifest.
 * filename may include a subfolder path, e.g. "sketches/drawing.excalidraw".
 * The subfolder is created in Drive if it doesn't exist yet.
 */
export async function writeFile(driveApi, folderId, filename, content, mimeType = 'text/plain') {
  const { manifest, manifestFileId } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project not found');

  const existingId = manifest.driveFileIds[filename];
  if (existingId) {
    await updateInDrive(driveApi, existingId, content, mimeType);
  } else {
    // Resolve the Drive folder for the file (creating subfolders as needed)
    const parts = filename.split('/');
    let targetFolderId = folderId;
    for (const part of parts.slice(0, -1)) {
      targetFolderId = await findOrCreateSubfolder(driveApi, targetFolderId, part);
    }
    const baseName = parts[parts.length - 1];
    const newId = await uploadToDrive(driveApi, targetFolderId, baseName, content, mimeType);
    manifest.driveFileIds[filename] = newId;
    const ext = filename.split('.').pop() || 'txt';
    if (!manifest.assets.find((a) => a.name === filename)) {
      manifest.assets.push({ name: filename, type: ext });
    }
  }

  await saveProjectManifest(driveApi, folderId, manifest, manifestFileId);
}

/**
 * Create or update a binary file in Drive. Registers the file in the manifest.
 * filename may include a subfolder path (e.g. "images/photo.png").
 */
export async function writeFileBuffer(driveApi, folderId, filename, buffer, mimeType = 'application/octet-stream') {
  const { manifest, manifestFileId } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project not found');

  const existingId = manifest.driveFileIds[filename];
  if (existingId) {
    await driveApi.files.update({
      fileId: existingId,
      media: { mimeType, body: Readable.from(buffer) },
    });
  } else {
    const parts = filename.split('/');
    let targetFolderId = folderId;
    for (const part of parts.slice(0, -1)) {
      targetFolderId = await findOrCreateSubfolder(driveApi, targetFolderId, part);
    }
    const baseName = parts[parts.length - 1];
    const resp = await driveApi.files.create({
      requestBody: { name: baseName, parents: [targetFolderId] },
      media: { mimeType, body: Readable.from(buffer) },
      fields: 'id',
    });
    manifest.driveFileIds[filename] = resp.data.id;
    const ext = filename.split('.').pop() || 'bin';
    if (!manifest.assets.find((a) => a.name === filename)) {
      manifest.assets.push({ name: filename, type: ext });
    }
  }

  await saveProjectManifest(driveApi, folderId, manifest, manifestFileId);
}

/**
 * Delete a file from Drive and remove it from the manifest.
 */
export async function deleteFile(driveApi, folderId, filename) {
  const { manifest, manifestFileId } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project not found');

  const fileId = manifest.driveFileIds[filename];
  if (!fileId) throw new Error(`file not found: ${filename}`);

  await driveApi.files.update({ fileId, requestBody: { trashed: true } });

  delete manifest.driveFileIds[filename];
  manifest.assets = manifest.assets.filter((a) => a.name !== filename);

  await saveProjectManifest(driveApi, folderId, manifest, manifestFileId);
}

/**
 * Stream a file from Drive directly to an Express response.
 * Sets Content-Type from filename extension.
 */
export async function streamFile(driveApi, folderId, filename, res) {
  const { manifest } = await readProjectManifest(driveApi, folderId);
  if (!manifest) { res.status(404).json({ error: 'project not found' }); return; }

  const fileId = manifest.driveFileIds[filename];
  if (!fileId) { res.status(404).json({ error: 'file not found' }); return; }

  const ext = (filename.split('.').pop() || '').toLowerCase();
  const MIME_MAP = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
    pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm',
    md: 'text/plain', txt: 'text/plain', json: 'application/json',
  };
  res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');

  const driveResp = await driveApi.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' },
  );
  driveResp.data.pipe(res);
}

/**
 * Read project.json, apply a mutation function, and write it back.
 * Used by image generation routes to register generated image files.
 */
export async function getProjectManifest(driveApi, folderId) {
  const { manifest } = await readProjectManifest(driveApi, folderId);
  return manifest;
}

export async function mutateManifest(driveApi, folderId, mutateFn) {
  const { manifest, manifestFileId } = await readProjectManifest(driveApi, folderId);
  if (!manifest) throw new Error('project not found');
  if (!Array.isArray(manifest.assets)) manifest.assets = [];
  mutateFn(manifest);
  await saveProjectManifest(driveApi, folderId, manifest, manifestFileId);
}

/**
 * Guess MIME type from filename extension (used in migration).
 */
export function guessMimeType(filename) {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  const map = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
    pdf: 'application/pdf', mp4: 'video/mp4',
    md: 'text/plain', txt: 'text/plain',
    json: 'application/json', notebook: 'application/json',
    mermaid: 'text/plain', mindmap: 'text/plain', reveal: 'text/plain',
    timeline: 'application/json', chart: 'application/json', story: 'application/json',
    qr: 'text/plain', excalidraw: 'application/json', drawio: 'application/xml',
    manim: 'text/x-python', image: 'application/json',
  };
  return map[ext] || 'application/octet-stream';
}
