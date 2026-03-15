/**
 * Ollama API utility — wraps the local Ollama REST API.
 *
 * Uses a relative base path (/ollama) so the Express proxy in server.js
 * forwards requests server-side, avoiding mixed-content blocks when the app
 * is served over HTTPS (e.g. ngrok).
 */

const OLLAMA_BASE = '/ollama';

/**
 * Returns true if the local Ollama server is reachable.
 */
export async function checkOllama() {
  try {
    const r = await fetch(`${OLLAMA_BASE}/api/tags`, {
      signal: AbortSignal.timeout(2500),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Returns an array of installed model name strings, e.g. ["llama3.2", "mistral"].
 */
export async function listModels() {
  try {
    const r = await fetch(`${OLLAMA_BASE}/api/tags`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return [];
    const data = await r.json();
    return (data.models || []).map(m => m.name);
  } catch {
    return [];
  }
}

/**
 * Shared streaming helper — reads NDJSON from a response body.
 * Yields parsed objects; stops on done=true.
 */
async function* streamNdjson(response) {
  const reader  = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const obj = JSON.parse(trimmed);
        yield obj;
        if (obj.done) return;
      } catch { /* skip malformed */ }
    }
  }
}

/**
 * Async generator that streams response tokens from /api/generate.
 *
 * Yields objects: { response?: string, thinking?: string }
 *   - response  — actual output tokens (always stream these to the editor)
 *   - thinking  — chain-of-thought tokens from thinking models (qwen3, etc.)
 *                 display separately; do NOT insert into the document
 *
 * @param {string}      model   - model name, e.g. "qwen3.5:latest"
 * @param {string}      prompt  - full prompt text
 * @param {AbortSignal} [signal] - optional AbortController signal
 * @param {object}      [opts]
 * @param {boolean}     [opts.think=false] - enable chain-of-thought reasoning
 *                       (only honoured by thinking-capable models like qwen3).
 *                       Defaults to false for faster responses.
 */
export async function* generateStream(model, prompt, signal, { think = false } = {}) {
  const r = await fetch(`${OLLAMA_BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, stream: true, think }),
    signal,
  });

  if (!r.ok) {
    throw new Error(`Ollama responded with HTTP ${r.status}`);
  }

  for await (const obj of streamNdjson(r)) {
    const chunk = {};
    if (obj.response) chunk.response = obj.response;
    if (obj.thinking) chunk.thinking = obj.thinking;
    if (chunk.response || chunk.thinking) yield chunk;
  }
}

/**
 * Async generator that streams tokens from /api/chat (multi-turn).
 *
 * @param {string}      model    - model name
 * @param {Array}       messages - [{role, content}, ...] conversation history
 * @param {AbortSignal} [signal]
 * @param {object}      [opts]
 * @param {boolean}     [opts.think=false] - enable chain-of-thought reasoning
 */
export async function* chatStream(model, messages, signal, { think = false } = {}) {
  const r = await fetch(`${OLLAMA_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true, think }),
    signal,
  });

  if (!r.ok) throw new Error(`Ollama responded with HTTP ${r.status}`);

  for await (const obj of streamNdjson(r)) {
    const chunk = {};
    // /api/chat nests tokens in obj.message.content / obj.message.thinking
    if (obj.message?.content)  chunk.response = obj.message.content;
    if (obj.message?.thinking) chunk.thinking = obj.message.thinking;
    if (chunk.response || chunk.thinking) yield chunk;
  }
}
