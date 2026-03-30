/**
 * AIGeneratePanel — multi-turn AI chat panel (Gemini).
 *
 * Props:
 *   docType       {string}  file extension, e.g. "chart"
 *   systemHint    {string}  injected as a system message to guide output format
 *   currentContent{string}  current file content (sent as system context)
 *   extraContext  {Array<{label: string, content: string}>} extra context blocks
 *   onApply       {fn}      called with each assistant response; parent inserts into editor
 *   onClose       {fn}      called when the user dismisses the panel
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { checkOllama, listModels, chatStream } from '../../utils/ollama.js';

const HISTORY_KEY  = 'rs-ai-prompt-history';
const HISTORY_MAX  = 20;
const MAX_CONTENT_CHARS = 6000;

/**
 * Some models emit reasoning inline as <think>…</think> in the content
 * field rather than via the reasoning_content API field.
 * Split them apart so thinking goes to the collapsible block and only the
 * real response is applied to the editor.
 */
function splitThinkContent(text) {
  let thinking = '';
  let content = text;

  // Case 1: complete <think>…</think> block(s)
  content = content.replace(/<think>([\s\S]*?)<\/think>\s*/g, (_, t) => {
    thinking += t;
    return '';
  });

  // Case 2: unclosed <think> — model started reasoning but never closed the tag.
  // Find where actual content begins (JSON array/object or Markdown heading).
  const trimmed = content.trimStart();
  if (trimmed.startsWith('<think>')) {
    const afterOpen = trimmed.indexOf('<think>') + '<think>'.length;
    const rest = trimmed.slice(afterOpen);
    // Real content starts at a line beginning with [ { or #
    const realStart = rest.search(/\n\s*[\[{#\-*]/);
    if (realStart >= 0) {
      thinking += rest.slice(0, realStart);
      content = rest.slice(realStart).trimStart();
    } else {
      // Fallback: strip the whole thing up to the last newline pair
      const lastBreak = rest.lastIndexOf('\n\n');
      if (lastBreak >= 0) {
        thinking += rest.slice(0, lastBreak);
        content = rest.slice(lastBreak).trimStart();
      }
    }
  }

  return { thinking: thinking.trim(), content: content.trimStart() };
}

/**
 * Strip markdown code fences and surrounding prose that models add despite
 * system instructions. If the response contains a fenced block, extract only
 * its contents. If there are multiple fenced blocks, join them.
 */
function stripCodeFences(text) {
  // Match ```lang\n…\n``` blocks (greedy per block, non-greedy across blocks)
  const fenceRx = /```\w*\s*\n([\s\S]*?)```/g;
  const blocks = [];
  let m;
  while ((m = fenceRx.exec(text)) !== null) blocks.push(m[1].trim());
  if (blocks.length > 0) return blocks.join('\n\n');
  return text; // no fences found — return as-is
}

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); }
  catch { return []; }
}
function saveHistory(entries) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, HISTORY_MAX))); }
  catch { /* ignore */ }
}
function pushHistory(prompt) {
  const prev = loadHistory().filter(p => p !== prompt);
  saveHistory([prompt, ...prev]);
}

// ── Sub-components ──────────────────────────────────────────────────────────

/** Renders one message bubble in the thread. */
function MessageBubble({ msg, onReapply }) {
  const [thinkOpen, setThinkOpen] = useState(false);
  const isUser = msg.role === 'user';

  return (
    <div className={`chat-msg chat-msg-${isUser ? 'user' : 'assistant'}${msg.error ? ' chat-msg-error' : ''}`}>
      <span className="chat-msg-role">{isUser ? '👤' : '🤖'}</span>
      <div className="chat-msg-body">
        {/* Thinking block (assistant only) */}
        {msg.thinking && (
          <div className="chat-thinking">
            <button className="chat-thinking-toggle" onClick={() => setThinkOpen(o => !o)}>
              {thinkOpen ? '▾' : '▸'} Thinking
              <span className="ai-thinking-chars"> · {msg.thinking.length.toLocaleString()} chars</span>
            </button>
            {thinkOpen && (
              <pre className="chat-thinking-content">{msg.thinking}</pre>
            )}
          </div>
        )}

        {/* Content */}
        <pre className="chat-msg-content">{msg.content || (msg.streaming ? '' : '—')}</pre>

        {/* Streaming cursor */}
        {msg.streaming && <span className="chat-cursor">▌</span>}

        {/* Actions (after stream completes) */}
        {!msg.streaming && !isUser && msg.content && !msg.error && (
          <div className="chat-msg-actions">
            {msg.applied && <span className="chat-applied-badge">✓ Applied</span>}
            <button className="chat-reapply-btn" onClick={() => onReapply(msg.content)}>
              ↺ Re-apply
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main component ──────────────────────────────────────────────────────────

export default function AIGeneratePanel({
  docType,
  systemHint,
  currentContent,
  extraContext = [],
  onApply,
  onClose,
}) {
  const [status,        setStatus]        = useState('checking');
  const [models,        setModels]        = useState([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [prompt,        setPrompt]        = useState('');
  const [messages,      setMessages]      = useState([]); // {role, content, thinking, streaming, applied, error}
  const [generating,    setGenerating]    = useState(false);
  const [elapsed,       setElapsed]       = useState(0);
  const [historyOpen,   setHistoryOpen]   = useState(false);
  const [history,       setHistory]       = useState(() => loadHistory());
  const [thinkMode,     setThinkMode]     = useState(false);

  const abortRef    = useRef(null);
  const timerRef    = useRef(null);
  const threadRef   = useRef(null);
  const historyRef  = useRef(null);
  const messagesRef = useRef(messages); // stable ref to latest messages for closures
  messagesRef.current = messages;
  const hasContext = Boolean(
    currentContent?.trim() || extraContext.some(block => block?.content?.trim())
  );

  // ── Ollama availability ──────────────────────────────────────────────────
  const connectToAI = useCallback(async () => {
    setStatus('checking');
    const ok = await checkOllama();
    if (!ok) { setStatus('offline'); return; }
    setStatus('connected');
    const mods = await listModels();
    setModels(mods);
    if (mods.length > 0) setSelectedModel(mods[0].id);
  }, []);

  useEffect(() => { connectToAI(); }, [connectToAI]);

  // ── Close history dropdown on outside click ──────────────────────────────
  useEffect(() => {
    const h = (e) => {
      if (historyRef.current && !historyRef.current.contains(e.target))
        setHistoryOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // ── Auto-scroll thread ───────────────────────────────────────────────────
  useEffect(() => {
    if (threadRef.current)
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [messages]);

  // ── Elapsed timer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (generating) {
      setElapsed(0);
      timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [generating]);

  // ── Send ────────────────────────────────────────────────────────────────
  const handleSend = useCallback(async () => {
    if (!selectedModel || generating || !prompt.trim()) return;
    const userText = prompt.trim();
    setPrompt('');
    pushHistory(userText);
    setHistory(loadHistory());

    const userMsg      = { role: 'user', content: userText };
    const streamingMsg = { role: 'assistant', content: '', thinking: '', streaming: true };

    // Snapshot history *before* the state update so we don't send the
    // in-progress messages to the API.
    const history = messagesRef.current;
    setMessages(prev => [...prev, userMsg, streamingMsg]);
    setGenerating(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    // Build system messages
    const sysMsgs = [];
    if (systemHint) sysMsgs.push({ role: 'system', content: systemHint });
    const contextBlocks = [];
    if (currentContent?.trim()) {
      contextBlocks.push({
        label: 'Current file content',
        content: currentContent.trim(),
      });
    }
    for (const block of extraContext) {
      if (block?.content?.trim()) contextBlocks.push({
        label: block.label || 'Additional context',
        content: block.content.trim(),
      });
    }

    if (contextBlocks.length > 0) {
      const mergedContext = contextBlocks
        .map(block => `${block.label}:\n\`\`\`\n${block.content}\n\`\`\``)
        .join('\n\n');
      const snippet = mergedContext.slice(0, MAX_CONTENT_CHARS);
      const truncated = mergedContext.length > MAX_CONTENT_CHARS;
      sysMsgs.push({
        role: 'system',
        content: `${snippet}${truncated ? '\n\n… [truncated]' : ''}`,
      });
    }

    // Full message list for API: system + prior conversation + new user turn
    const apiMessages = [
      ...sysMsgs,
      ...history.map(m => ({ role: m.role, content: m.content })),
      userMsg,
    ];

    try {
      let accContent  = '';
      let accThinking = '';

      for await (const chunk of chatStream(selectedModel, apiMessages, ctrl.signal)) {
        if (chunk.thinking) {
          accThinking += chunk.thinking;
        }
        if (chunk.response) {
          accContent += chunk.response;
          // Strip any inline <think>…</think> tags the model may emit in content
          const { thinking: inlineThink, content: cleanContent } = splitThinkContent(accContent);
          if (inlineThink) accThinking = inlineThink;
          setMessages(prev => {
            const msgs = [...prev];
            msgs[msgs.length - 1] = {
              ...msgs[msgs.length - 1],
              thinking: accThinking,
              content: cleanContent,
            };
            return msgs;
          });
        }
      }

      const { thinking: finalThink, content: rawContent } = splitThinkContent(accContent.trim());
      if (finalThink) accThinking = finalThink;
      // Strip markdown code fences and prose that models add despite instructions
      const finalContent = stripCodeFences(rawContent);
      setMessages(prev => {
        const msgs = [...prev];
        msgs[msgs.length - 1] = {
          role: 'assistant', content: finalContent,
          thinking: accThinking || undefined, streaming: false, applied: !!finalContent,
        };
        return msgs;
      });
      if (finalContent) onApply(finalContent);

    } catch (e) {
      setMessages(prev => {
        const msgs = [...prev];
        if (e.name === 'AbortError') {
          msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], streaming: false };
        } else {
          msgs[msgs.length - 1] = {
            role: 'assistant', content: `Error: ${e.message}`,
            streaming: false, error: true,
          };
        }
        return msgs;
      });
    } finally {
      setGenerating(false);
      abortRef.current = null;
    }
  }, [selectedModel, generating, prompt, systemHint, currentContent, extraContext, thinkMode, onApply]);

  const handleStop = () => { abortRef.current?.abort(); };
  const fmtElapsed = (s) => s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
  const streamingMsg = messages.find(m => m.streaming);

  return (
    <div className="ai-panel">
      {/* Header */}
      <div className="ai-panel-header">
        <span className="ai-panel-title">✨ AI Chat</span>
        <div className="ai-panel-status">
          <span className={`ai-status-dot ai-status-${status}`} />
          <span className="ai-status-text">
            {status === 'checking'  && 'Checking…'}
            {status === 'connected' && 'AI connected'}
            {status === 'offline'   && 'AI offline'}
          </span>
        </div>
        <button className="ai-panel-close" onClick={onClose} title="Close">✕</button>
      </div>

      {status === 'offline' ? (
        <div className="ai-panel-offline">
          <p>Gemini AI is not configured.</p>
          <p>Contact the administrator to enable AI.</p>
          <button className="ai-btn ai-btn-generate" style={{ marginTop: 8 }} onClick={connectToAI}>
            ↺ Refresh
          </button>
        </div>
      ) : (
        <>
          {/* Model picker */}
          <div className="ai-panel-row">
            <label className="ai-label">Model</label>
            <select
              className="ai-select"
              value={selectedModel}
              onChange={e => setSelectedModel(e.target.value)}
              disabled={models.length === 0 || status !== 'connected'}
            >
              {models.length === 0
                ? <option>Loading…</option>
                : models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          {/* Message thread */}
          <div className="chat-thread" ref={threadRef}>
            {messages.length === 0 ? (
              <div className="chat-empty">
                Start a conversation — describe what to generate for this .{docType} file.
              </div>
            ) : (
              messages.map((msg, i) => (
                <MessageBubble key={i} msg={msg} onReapply={onApply} />
              ))
            )}
          </div>

          {/* Input area */}
          <div className="chat-input-area">
            <div className="ai-prompt-row" ref={historyRef} style={{ position: 'relative' }}>
              <textarea
                className="ai-prompt"
                placeholder={`Message… (⌘↩ to send)`}
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                disabled={generating}
                rows={3}
              />
              {history.length > 0 && (
                <button
                  className="ai-history-btn"
                  title="Recent prompts"
                  onClick={() => setHistoryOpen(o => !o)}
                >↻</button>
              )}
              {historyOpen && history.length > 0 && (
                <div className="ai-history-dropdown">
                  {history.map((entry, i) => (
                    <button
                      key={i}
                      className="ai-history-item"
                      onClick={() => { setPrompt(entry); setHistoryOpen(false); }}
                      title={entry}
                    >{entry}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="chat-input-footer">
              <span className="chat-hint">
                {hasContext
                  ? `📎 context attached`
                  : '⌘↩ to send'}
              </span>
              <div className="chat-input-actions">
                {generating ? (
                  <>
                    <button className="ai-btn ai-btn-stop" onClick={handleStop}>⏹ Stop</button>
                    <span className="ai-elapsed">
                      {streamingMsg?.thinking && !streamingMsg?.content ? '💭' : '✍️'} {fmtElapsed(elapsed)}
                    </span>
                  </>
                ) : (
                  <>
                    <button
                      className="ai-btn ai-btn-generate"
                      onClick={handleSend}
                      disabled={!selectedModel || !prompt.trim() || status !== 'connected'}
                    >▶ Send</button>
                    <button
                      className={`ai-btn ai-btn-think-toggle${thinkMode ? ' active' : ''}`}
                      onClick={() => setThinkMode(m => !m)}
                      title={thinkMode ? 'Reasoning ON — click for fast mode' : 'Fast mode — click for reasoning'}
                    >{thinkMode ? '🧠' : '⚡'}</button>
                    {messages.length > 0 && (
                      <button
                        className="ai-btn ai-btn-clear"
                        onClick={() => setMessages([])}
                        title="Clear conversation"
                      >Clear</button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
