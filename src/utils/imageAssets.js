export const IMAGE_ASSET_VERSION = 1;
export const DEFAULT_IMAGE_MODEL = 'gemini-3-pro-image-preview';

function fileStem(filename = '') {
  return filename.replace(/\.[^.]+$/, '') || 'image';
}

function sanitizeOutputBasename(value, filename = '') {
  const fallback = fileStem(filename)
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'image';

  const cleaned = String(value || '')
    .trim()
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

  return cleaned || fallback;
}

export function defaultImageAsset(filename = 'concept.image') {
  const stem = fileStem(filename);
  return {
    version: IMAGE_ASSET_VERSION,
    model: DEFAULT_IMAGE_MODEL,
    prompt: `Cinematic editorial illustration for "${stem}", soft natural lighting, highly detailed, clean composition`,
    negativePrompt: '',
    styleHint: '',
    aspectRatio: '1:1',
    outputBasename: sanitizeOutputBasename(stem, filename),
    generatedFiles: [],
    lastGeneratedAt: null,
  };
}

export function normalizeImageAsset(asset = {}, filename = 'concept.image') {
  const base = defaultImageAsset(filename);
  const generatedFiles = Array.isArray(asset.generatedFiles)
    ? asset.generatedFiles
        .filter((entry) => entry && typeof entry.name === 'string')
        .map((entry) => ({
          name: entry.name,
          mimeType: entry.mimeType || 'image/png',
          createdAt: entry.createdAt || null,
        }))
    : [];

  return {
    ...base,
    ...asset,
    prompt: typeof asset.prompt === 'string' ? asset.prompt : base.prompt,
    negativePrompt: typeof asset.negativePrompt === 'string' ? asset.negativePrompt : '',
    styleHint: typeof asset.styleHint === 'string' ? asset.styleHint : '',
    aspectRatio: typeof asset.aspectRatio === 'string' ? asset.aspectRatio : base.aspectRatio,
    outputBasename: sanitizeOutputBasename(asset.outputBasename, filename),
    generatedFiles,
    lastGeneratedAt: asset.lastGeneratedAt || null,
  };
}

export function parseImageAsset(content, filename = 'concept.image') {
  if (!content?.trim()) return defaultImageAsset(filename);
  try {
    return normalizeImageAsset(JSON.parse(content), filename);
  } catch {
    return defaultImageAsset(filename);
  }
}

export function serializeImageAsset(asset, filename = 'concept.image') {
  return JSON.stringify(normalizeImageAsset(asset, filename), null, 2) + '\n';
}

export function getLatestGeneratedImage(asset) {
  return Array.isArray(asset?.generatedFiles) && asset.generatedFiles.length > 0
    ? asset.generatedFiles[0]
    : null;
}
