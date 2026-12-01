import type { ChatMessage } from "./types.ts";

// sessionStorage can throw (private mode, blocked storage). The widget then works for one page view.
const KEY = "docs-support-widget";
const MAX_STORED = 40;

interface Stored {
  readonly sessionId: string;
  readonly messages: ChatMessage[];
}

function read(): Stored | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function write(value: Stored): void {
  try {
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({ ...value, messages: value.messages.slice(-MAX_STORED) }),
    );
  } catch {
    // Keeping the chat is a convenience; losing it is acceptable.
  }
}

export function loadSession(): { sessionId: string; messages: ChatMessage[] } {
  const stored = read();
  if (stored && /^[A-Za-z0-9_-]{1,64}$/.test(stored.sessionId)) {
    return { sessionId: stored.sessionId, messages: stored.messages.filter((m) => !m.pending) };
  }
  return { sessionId: crypto.randomUUID(), messages: [] };
}

export function saveSession(sessionId: string, messages: ChatMessage[]): void {
  write({ sessionId, messages: messages.filter((m) => !m.pending) });
}
