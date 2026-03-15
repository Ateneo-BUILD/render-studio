const COMFYUI_BASE = '/comfyui';

export async function checkComfyUI() {
  try {
    const r = await fetch(`${COMFYUI_BASE}/system_stats`, {
      signal: AbortSignal.timeout(2500),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function getComfyUISystemStats() {
  const r = await fetch(`${COMFYUI_BASE}/system_stats`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error(`ComfyUI responded with HTTP ${r.status}`);
  return r.json();
}
