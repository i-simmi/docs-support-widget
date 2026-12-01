// Styles live in the Shadow DOM, so the host page's CSS cannot reach them and they cannot leak out.
export const STYLES = `
:host {
  --bg: #ffffff;
  --text: #1f2933;
  --muted: #5b6573;
  --line: #d8dee6;
  --accent: #1d4ed8;
  --accent-text: #ffffff;
  --visitor: #e8eefc;
  --assistant: #f3f5f8;
  --danger: #b42318;
  all: initial;
  font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: var(--text);
}
@media (prefers-color-scheme: dark) {
  :host {
    --bg: #161b22;
    --text: #e6edf3;
    --muted: #9aa4b2;
    --line: #30363d;
    --accent: #6ea8fe;
    --accent-text: #0b1220;
    --visitor: #1f2a3d;
    --assistant: #21262d;
    --danger: #ff8a80;
  }
}
* { box-sizing: border-box; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.launcher {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483000;
  padding: 10px 18px; border: 0; border-radius: 999px;
  background: var(--accent); color: var(--accent-text); font: inherit; font-weight: 600; cursor: pointer;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.2);
}
.panel {
  position: fixed; right: 16px; bottom: 72px; z-index: 2147483000;
  width: min(380px, calc(100vw - 32px)); max-height: min(560px, 70vh);
  display: flex; flex-direction: column;
  background: var(--bg); border: 1px solid var(--line); border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25); overflow: hidden;
}
.header { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid var(--line); }
.header h2 { margin: 0; font-size: 16px; }
.icon, .link, .suggestion {
  background: none; border: 0; color: var(--accent); font: inherit; cursor: pointer; padding: 4px 6px;
}
.icon { font-size: 18px; line-height: 1; color: var(--muted); }
.icon[aria-pressed="true"] { color: var(--danger); }
.link.small { font-size: 12px; padding: 2px 0; }
.log { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; min-height: 160px; }
.greeting p { margin: 0 0 8px; color: var(--muted); }
.suggestions { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
.suggestion { text-align: left; border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; color: var(--text); }
.message { padding: 8px 10px; border-radius: 10px; max-width: 92%; }
.message.visitor { align-self: flex-end; background: var(--visitor); }
.message.assistant { align-self: flex-start; background: var(--assistant); }
.message.failed .text { color: var(--danger); }
.message .text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.sources { list-style: none; padding: 0; margin: 8px 0 0; display: flex; flex-wrap: wrap; gap: 6px; }
.sources a {
  display: inline-block; font-size: 12px; padding: 3px 8px; border-radius: 999px;
  border: 1px solid var(--line); color: var(--accent); text-decoration: none;
}
.composer { display: flex; gap: 6px; align-items: flex-end; padding: 10px; border-top: 1px solid var(--line); }
.composer textarea, .handoff input, .handoff textarea {
  flex: 1; font: inherit; color: var(--text); background: var(--bg);
  border: 1px solid var(--line); border-radius: 8px; padding: 8px; resize: none; width: 100%;
}
.send {
  border: 0; border-radius: 8px; padding: 8px 14px; background: var(--accent); color: var(--accent-text);
  font: inherit; font-weight: 600; cursor: pointer;
}
.send:disabled { opacity: 0.5; cursor: default; }
.footer { padding: 0 10px 10px; text-align: right; }
.handoff { display: flex; flex-direction: column; gap: 10px; padding: 12px; overflow-y: auto; }
.handoff p { margin: 0; color: var(--muted); }
.handoff label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.handoff .row { display: flex; justify-content: space-between; align-items: center; }
.error { color: var(--danger); margin: 0; }
button:focus-visible, a:focus-visible, textarea:focus-visible, input:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
@media (prefers-reduced-motion: no-preference) {
  .panel { transition: opacity 120ms ease; }
}
`;
