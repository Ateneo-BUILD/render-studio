/**
 * API client — thin fetch wrappers for the /api/* endpoints.
 * All functions throw on HTTP errors so callers can catch them.
 */

const BASE = '/api';

async function req(method, url, body) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const opts = {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
  const r = await fetch(BASE + url, opts);
  if (r.status === 204) return null;
  const contentType = r.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson
    ? await r.json()
    : await r.text();

  if (!r.ok) {
    if (isJson && data?.error) throw new Error(data.error);
    const text = typeof data === 'string' ? data.trim() : '';
    if (text) {
      const compact = text.replace(/\s+/g, ' ').slice(0, 180);
      if (/<!doctype html>|<html/i.test(compact)) {
        throw new Error(`Request failed with HTTP ${r.status}. The server returned HTML instead of the expected API response.`);
      }
      throw new Error(compact);
    }
    throw new Error(`HTTP ${r.status}`);
  }

  if (!isJson) {
    throw new Error(`Expected JSON from ${url} but received ${contentType || 'an unknown content type'}.`);
  }

  return data;
}

// ─── Projects ──────────────────────────────────────────────────────────────
export const getProjects      = ()             => req('GET',    '/projects');
export const createProject    = (name)         => req('POST',   '/projects',    { name });
export const updateProject    = (id, patch)    => req('PATCH',  `/projects/${id}`, patch);
export const deleteProject    = (id)           => req('DELETE', `/projects/${id}`);

// ─── Files ────────────────────────────────────────────────────────────────
export const getProjectTree   = (id)           => req('GET',    `/projects/${id}/tree`);
export const readFile         = (id, name)     => req('GET',    `/projects/${id}/files/${encodeURIComponent(name)}`);
export const writeFile        = (id, name, content) =>
  req('PUT', `/projects/${id}/files/${encodeURIComponent(name)}`, { content });
export const createFile       = (id, name, content = '') =>
  req('POST', `/projects/${id}/files`, { name, content });
export const deleteFile       = (id, name)     =>
  req('DELETE', `/projects/${id}/files/${encodeURIComponent(name)}`);
export const getProjectFileUrl = (id, name) =>
  `${BASE}/projects/${id}/files/${encodeURIComponent(name)}/raw`;

export const getProjectAssets  = (id)           => req('GET', `/projects/${id}/assets`);

export const getImageGenStatus = () =>
  req('GET', '/imagegen/status');

export const generateImageAsset = (id, assetName, asset) =>
  req('POST', `/projects/${id}/image-assets/generate`, { assetName, asset });

export const generateNotebookImageCell = (id, prompt, outputBasename, aspectRatio = '1:1') =>
  req('POST', `/projects/${id}/notebook/image-cells/generate`, {
    prompt,
    outputBasename,
    aspectRatio,
  });

// ─── Video board ──────────────────────────────────────────────────────────
export const getVideoBoardStatus = () => req('GET', '/videoboard/status');
export const planVideoShots = (id, body) => req('POST', `/projects/${id}/videoboard/plan`, body);
export const makeVideoKeyframe = (id, body) => req('POST', `/projects/${id}/videoboard/keyframe`, body);
export const uploadVideoKeyframe = (id, dataUrl, basename) =>
  req('POST', `/projects/${id}/videoboard/upload`, { dataUrl, basename });
export const startVideoClip = (id, body) => req('POST', `/projects/${id}/videoboard/clip`, body);
export const getVideoClip = (id, predictionId, basename) =>
  req('GET', `/projects/${id}/videoboard/clip/${encodeURIComponent(predictionId)}?basename=${encodeURIComponent(basename || '')}`);
export const cancelVideoClip = (id, predictionId) =>
  req('POST', `/projects/${id}/videoboard/clip/${encodeURIComponent(predictionId)}/cancel`, {});
export const stitchVideoBoard = (id, body) => req('POST', `/projects/${id}/videoboard/stitch`, body);

export const migrateLocalProjects = () =>
  req('POST', '/migrate/upload-local');

// ─── Auth (under /auth/*, not /api/*) ─────────────────────────────────────
export async function getAuthStatus() {
  const r = await fetch('/auth/me', { credentials: 'include' });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function logout() {
  await fetch('/auth/logout', { method: 'POST', credentials: 'include' });
}
