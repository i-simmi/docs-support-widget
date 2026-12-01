import { useEffect, useRef, useState } from "preact/hooks";
import type { ChatApi } from "./api.ts";
import { ApiError } from "./api.ts";
import { HandoffForm } from "./HandoffForm.tsx";
import { MessageView } from "./MessageView.tsx";
import { canListen, listenOnce } from "./speech.ts";
import { loadSession, saveSession } from "./session.ts";
import type { ChatMessage, SiteConfig } from "./types.ts";

export interface WidgetProps {
  readonly api: ChatApi;
  readonly apiBase: string;
  readonly titleOverride?: string;
}

const FALLBACK_SITE: SiteConfig = {
  title: "Help",
  greeting: "Ask a question about our shop.",
  suggestedQuestions: [],
  maxQuestionChars: 500,
};

function messageFor(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return "Something went wrong. Please try again.";
}

export function Widget({ api, apiBase, titleOverride }: WidgetProps) {
  const [initial] = useState(loadSession);
  const [messages, setMessages] = useState<ChatMessage[]>(initial.messages);
  const [site, setSite] = useState<SiteConfig>(FALLBACK_SITE);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"chat" | "handoff">("chat");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const counter = useRef(initial.messages.length);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const stopListening = useRef<(() => void) | null>(null);

  useEffect(() => {
    api
      .config()
      .then(setSite)
      .catch(() => {
        setSite(FALLBACK_SITE);
      });
  }, [api]);

  useEffect(() => {
    saveSession(initial.sessionId, messages);
  }, [initial.sessionId, messages]);

  useEffect(() => {
    if (open && view === "chat") field.current?.focus();
  }, [open, view]);

  const nextId = (): number => {
    counter.current += 1;
    return counter.current;
  };

  const patch = (id: number, change: Partial<ChatMessage>): void => {
    setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)));
  };

  const ask = async (raw: string): Promise<void> => {
    const question = raw.trim().slice(0, site.maxQuestionChars);
    if (question.length === 0 || busy) return;
    const answerId = nextId();
    setInput("");
    setBusy(true);
    setMessages((list) => [
      ...list,
      { id: nextId(), role: "visitor", text: question },
      { id: answerId, role: "assistant", text: "", pending: true },
    ]);
    try {
      const result = await api.ask(question, initial.sessionId, {
        onToken: (text) => {
          setMessages((list) => list.map((m) => (m.id === answerId ? { ...m, text: m.text + text } : m)));
        },
      });
      patch(answerId, {
        text: result.answer,
        citations: result.citations,
        handoff: result.handoff,
        pending: false,
      });
    } catch (err) {
      patch(answerId, { text: messageFor(err), pending: false, failed: true });
    } finally {
      setBusy(false);
    }
  };

  const toggleListening = (): void => {
    if (listening) {
      stopListening.current?.();
      return;
    }
    setListening(true);
    stopListening.current = listenOnce(
      (text) => {
        setInput(text);
      },
      () => {
        setListening(false);
        stopListening.current = null;
      },
    );
  };

  const close = (): void => {
    setOpen(false);
    launcher.current?.focus();
  };

  // Escape closes; Tab stays inside the panel so keyboard users do not reach the page behind it.
  const onPanelKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab" || !panel.current) return;
    const focusable = [
      ...panel.current.querySelectorAll<HTMLElement>("button, textarea, input, a[href]"),
    ].filter((el) => !el.hasAttribute("disabled"));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onFieldKey = (event: KeyboardEvent): void => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void ask(input);
    }
  };

  const lastVisitorQuestion = [...messages].reverse().find((m) => m.role === "visitor")?.text ?? "";
  const transcript = messages
    .filter((m) => !m.pending && !m.failed)
    .map((m) => ({ role: m.role, text: m.text }));

  return (
    <>
      <button
        ref={launcher}
        class="launcher"
        type="button"
        aria-expanded={open}
        aria-controls="dsw-panel"
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? "Close" : "Help"}
      </button>
      {open && (
        <div
          ref={panel}
          id="dsw-panel"
          class="panel"
          role="dialog"
          aria-modal="false"
          aria-label={titleOverride ?? site.title}
          onKeyDown={onPanelKey}
        >
          <header class="header">
            <h2>{titleOverride ?? site.title}</h2>
            <button type="button" class="icon" aria-label="Close help" onClick={close}>
              ×
            </button>
          </header>

          {view === "chat" ? (
            <>
              <div class="log" role="log" aria-live="polite" aria-relevant="additions">
                {messages.length === 0 && (
                  <div class="greeting">
                    <p>{site.greeting}</p>
                    {site.suggestedQuestions.length > 0 && (
                      <ul class="suggestions">
                        {site.suggestedQuestions.map((q) => (
                          <li key={q}>
                            <button type="button" class="suggestion" onClick={() => void ask(q)}>
                              {q}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {messages.map((m) => (
                  <MessageView key={m.id} message={m} apiBase={apiBase} />
                ))}
              </div>
              <form
                class="composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  void ask(input);
                }}
              >
                <label class="sr-only" for="dsw-input">
                  Your question
                </label>
                <textarea
                  ref={field}
                  id="dsw-input"
                  rows={2}
                  maxLength={site.maxQuestionChars}
                  value={input}
                  disabled={busy}
                  onInput={(event) => {
                    setInput((event.target as HTMLTextAreaElement).value);
                  }}
                  onKeyDown={onFieldKey}
                  placeholder="Ask a question"
                />
                {canListen() && (
                  <button type="button" class="icon" aria-pressed={listening} onClick={toggleListening}>
                    {listening ? "Stop" : "Speak"}
                  </button>
                )}
                <button type="submit" class="send" disabled={busy || input.trim().length === 0}>
                  Send
                </button>
              </form>
              <footer class="footer">
                <button
                  type="button"
                  class="link"
                  onClick={() => {
                    setView("handoff");
                  }}
                >
                  Talk to a person
                </button>
              </footer>
            </>
          ) : (
            <HandoffForm
              api={api}
              initialQuestion={lastVisitorQuestion}
              transcript={transcript}
              onBack={() => {
                setView("chat");
              }}
              onSent={() => {
                setView("chat");
                setMessages((list) => [
                  ...list,
                  {
                    id: nextId(),
                    role: "assistant",
                    text: "Thanks. A person will reply to the email address you gave.",
                  },
                ]);
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
