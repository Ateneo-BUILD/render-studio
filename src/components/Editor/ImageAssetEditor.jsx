import { useCallback, useEffect, useMemo, useState } from 'react';
import { shallow } from 'zustand/shallow';
import { Image as ImageIcon, RefreshCcw, Sparkles } from '../../icons.jsx';
import useStore from '../../store/index.js';
import { generateImageAsset, getImageGenStatus, getProjectFileUrl } from '../../api.js';
import {
  getLatestGeneratedImage,
  parseImageAsset,
  serializeImageAsset,
} from '../../utils/imageAssets.js';
import { useDebounce } from './editorTheme.js';

const ASPECT_RATIO_OPTIONS = ['1:1', '16:9', '9:16', '4:3', '3:4'];

export default function ImageAssetEditor({ fileId }) {
  const fileSelector = useCallback((s) => {
    const file = s.openFiles.find((entry) => entry.id === fileId);
    return {
      content: file?.content ?? '',
      isDirty: file?.isDirty ?? false,
      name: file?.name ?? '',
      projectId: file?.projectId ?? '',
    };
  }, [fileId]);
  const { content, isDirty, name, projectId } = useStore(fileSelector, shallow);
  const updateContent = useStore((s) => s.updateFileContent);
  const saveFile = useStore((s) => s.saveFile);
  const openProject = useStore((s) => s.openProject);
  const openFile = useStore((s) => s.openFile);

  const parsedAsset = useMemo(() => parseImageAsset(content, name), [content, name]);
  const latestImage = getLatestGeneratedImage(parsedAsset);

  const [draft, setDraft] = useState(parsedAsset);
  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [imageStatus, setImageStatus] = useState({
    configured: false,
    provider: 'gemini',
    model: '',
    checked: false,
  });

  useEffect(() => {
    setDraft(parsedAsset);
  }, [parsedAsset]);

  useEffect(() => {
    let cancelled = false;

    async function loadStatus() {
      try {
        const next = await getImageGenStatus();
        if (!cancelled) setImageStatus({ ...next, checked: true });
      } catch {
        if (!cancelled) {
          setImageStatus({
            configured: false,
            provider: 'gemini',
            model: '',
            checked: true,
          });
        }
      }
    }

    loadStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const debouncedSave = useDebounce(() => saveFile(fileId), 700);

  const updateDraft = useCallback((patch) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      updateContent(fileId, serializeImageAsset(next, name));
      debouncedSave();
      return next;
    });
  }, [debouncedSave, fileId, name, updateContent]);

  const handleGenerate = useCallback(async () => {
    if (!imageStatus.configured) {
      setError('Image generation is not configured on this Render Studio server. Set GEMINI_API_KEY on the server process, then refresh and try again.');
      setStatus('');
      return;
    }

    const asset = parseImageAsset(serializeImageAsset(draft, name), name);
    setGenerating(true);
    setError('');
    setStatus('Generating image…');

    updateContent(fileId, serializeImageAsset(asset, name));
    await saveFile(fileId);

    try {
      const result = await generateImageAsset(projectId, name, asset);
      updateContent(fileId, result.assetContent);
      await saveFile(fileId);
      await openProject(projectId, false);
      setStatus(`Generated ${result.imageFile.name}`);
    } catch (err) {
      setError(err.message || 'Image generation failed');
      setStatus('');
    } finally {
      setGenerating(false);
    }
  }, [draft, fileId, imageStatus.configured, name, openProject, projectId, saveFile, updateContent]);

  const latestPreviewUrl = latestImage
    ? getProjectFileUrl(projectId, latestImage.name)
    : null;

  const generateDisabled = generating || !draft.prompt.trim() || !imageStatus.configured;
  const generateTitle = !imageStatus.configured
    ? 'Set GEMINI_API_KEY on the Render Studio server to enable generation'
    : 'Generate with Gemini image generation';

  return (
    <div className="image-asset-wrap">
      <div className="image-asset-toolbar">
        <span className="image-asset-badge">.image</span>
        <button
          type="button"
          className="editor-template-btn"
          onClick={handleGenerate}
          disabled={generateDisabled}
          title={generateTitle}
        >
          <Sparkles size={14} />
          {generating ? 'Generating…' : 'Generate'}
        </button>
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        {imageStatus.checked && imageStatus.configured && imageStatus.model && (
          <span className="image-model-badge" title={`Image generation provider: ${imageStatus.provider}`}>
            {imageStatus.model}
          </span>
        )}
        <span className="md-toolbar-spacer" />
        <span className="image-asset-filename">{name}</span>
      </div>

      <div className="image-asset-layout">
        <section className="image-asset-form">
          <label className="image-asset-field">
            <span>Prompt</span>
            <textarea
              className="image-asset-textarea"
              value={draft.prompt}
              onChange={(e) => updateDraft({ prompt: e.target.value })}
              placeholder="Describe the image you want to generate"
            />
          </label>

          <label className="image-asset-field">
            <span>Negative Prompt</span>
            <textarea
              className="image-asset-textarea image-asset-textarea-small"
              value={draft.negativePrompt}
              onChange={(e) => updateDraft({ negativePrompt: e.target.value })}
              placeholder="Optional: things to avoid"
            />
          </label>

          <label className="image-asset-field">
            <span>Style Hint</span>
            <input
              className="dialog-input"
              value={draft.styleHint}
              onChange={(e) => updateDraft({ styleHint: e.target.value })}
              placeholder="Optional: editorial, watercolor, product photography..."
            />
          </label>

          <div className="image-asset-row">
            <label className="image-asset-field">
              <span>Aspect Ratio</span>
              <select
                className="dialog-input"
                value={draft.aspectRatio}
                onChange={(e) => updateDraft({ aspectRatio: e.target.value })}
              >
                {ASPECT_RATIO_OPTIONS.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>

            <label className="image-asset-field">
              <span>Output Basename</span>
              <input
                className="dialog-input"
                value={draft.outputBasename}
                onChange={(e) => updateDraft({ outputBasename: e.target.value })}
                placeholder="cover-image"
              />
            </label>
          </div>

          <div className="image-asset-help">
            Render Studio saves generated images into the current project and keeps this
            <code>.image</code> file as the reusable prompt source.
          </div>

          {imageStatus.checked && !imageStatus.configured && (
            <div className="image-asset-error">
              This Render Studio server is missing <code>GEMINI_API_KEY</code>. Because you are accessing the app through ngrok, the key must be set on the server process behind that ngrok URL, not just in your current shell.
            </div>
          )}

          {status && <div className="image-asset-status">{status}</div>}
          {error && <div className="image-asset-error">{error}</div>}
        </section>

        <section className="image-asset-preview">
          {latestPreviewUrl ? (
            <>
              <div className="image-asset-preview-card">
                <img
                  src={latestPreviewUrl}
                  alt={latestImage.name}
                  className="image-asset-preview-img"
                />
              </div>
              <div className="image-asset-preview-actions">
                <button
                  type="button"
                  className="topbar-btn"
                  onClick={handleGenerate}
                  disabled={generateDisabled}
                >
                  <RefreshCcw size={14} />
                  Regenerate
                </button>
                <button
                  type="button"
                  className="topbar-btn"
                  onClick={() => openFile(projectId, latestImage.name)}
                >
                  <ImageIcon size={14} />
                  Open Output
                </button>
              </div>
            </>
          ) : (
            <div className="image-asset-empty">
              <ImageIcon size={34} />
              <h3>No generated image yet</h3>
              <p>Write a prompt on the left, then generate your first project image.</p>
            </div>
          )}

          {draft.generatedFiles.length > 0 && (
            <div className="image-asset-history">
              <div className="image-asset-history-title">Recent Outputs</div>
              {draft.generatedFiles.map((entry) => (
                <button
                  key={entry.name}
                  type="button"
                  className="image-asset-history-item"
                  onClick={() => openFile(projectId, entry.name)}
                >
                  <span>{entry.name}</span>
                  <span>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ''}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
