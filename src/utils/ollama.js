/**
 * AI utility — MiniMax via the /api/ai proxy in server.js.
 *
 * Exports the same interface the rest of the app expects
 * (checkOllama, listModels, generateStream, chatStream) so no
 * component changes are needed.
 *
 * MiniMax uses the OpenAI chat-completions format with SSE streaming.
 */

const AI_BASE = '/api/ai';
const DEFAULT_MODEL = 'MiniMax-M2.5';

// ── Connection check ────────────────────────────────────────────────────────

/**
 * Returns true if the MiniMax API key is configured on the server.
 */
export async function checkOllama() {
  try {
    const r = await fetch(`${AI_BASE}/status`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return false;
    const { configured } = await r.json();
    return Boolean(configured);
  } catch {
    return false;
  }
}

// ── Model list ──────────────────────────────────────────────────────────────

/**
 * Returns available model id strings.
 */
export async function listModels() {
  try {
    const r = await fetch(`${AI_BASE}/models`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return [DEFAULT_MODEL];
    const { models } = await r.json();
    return (models || []).map(m => m.id);
  } catch {
    return [DEFAULT_MODEL];
  }
}

// ── SSE streaming helper ────────────────────────────────────────────────────

/**
 * Reads an OpenAI-style SSE stream.
 * Yields objects: { response?: string, thinking?: string }
 */
async function* streamSSE(response) {
  const reader  = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    const lines = buf.split('\n');
    buf = lines.pop(); // keep incomplete last line

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed === 'data: [DONE]') continue;
      if (!trimmed.startsWith('data: ')) continue;

      try {
        const obj = JSON.parse(trimmed.slice(6));
        const delta = obj.choices?.[0]?.delta ?? {};
        const chunk = {};
        if (delta.content)            chunk.response = delta.content;
        if (delta.reasoning_content)  chunk.thinking = delta.reasoning_content;
        if (chunk.response || chunk.thinking) yield chunk;
      } catch { /* skip malformed */ }
    }
  }
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Single-turn streaming generation (maps to /v1/chat/completions).
 *
 * @param {string}      model
 * @param {string}      prompt
 * @param {AbortSignal} [signal]
 * @param {object}      [opts]
 * @param {boolean}     [opts.think=false] - use MiniMax-M2.5 chain-of-thought
 */
export async function* generateStream(model, prompt, signal, { think = false } = {}) {
  const useModel = think ? 'MiniMax-M2.5' : (model || DEFAULT_MODEL);

  const r = await fetch(`${AI_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({
      model: useModel,
      messages: [{ role: 'user', content: prompt }],
      stream: true,
    }),
    signal,
  });

  if (!r.ok) throw new Error(`AI responded with HTTP ${r.status}`);
  yield* streamSSE(r);
}

/**
 * Multi-turn streaming chat (maps to /v1/chat/completions).
 *
 * @param {string}      model
 * @param {Array}       messages - [{role, content}, ...]
 * @param {AbortSignal} [signal]
 * @param {object}      [opts]
 * @param {boolean}     [opts.think=false]
 */
export async function* chatStream(model, messages, signal, { think = false } = {}) {
  const useModel = think ? 'MiniMax-M2.5' : (model || DEFAULT_MODEL);

  const r = await fetch(`${AI_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({
      model: useModel,
      messages,
      stream: true,
    }),
    signal,
  });

  if (!r.ok) throw new Error(`AI responded with HTTP ${r.status}`);
  yield* streamSSE(r);
}
