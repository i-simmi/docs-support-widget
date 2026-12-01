import type { ChatMessage } from "./types.ts";
import { canSpeak, speak } from "./speech.ts";
import { resolveSourceUrl } from "./url.ts";

export interface MessageViewProps {
  readonly message: ChatMessage;
  readonly apiBase: string;
}

export function MessageView({ message, apiBase }: MessageViewProps) {
  const isVisitor = message.role === "visitor";
  return (
    <article class={`message ${message.role}${message.failed ? " failed" : ""}`}>
      <p class="text">{message.text || (message.pending ? "..." : "")}</p>
      {message.citations && message.citations.length > 0 && (
        <ul class="sources" aria-label="Sources">
          {message.citations.map((source) => (
            <li key={source.id}>
              <a
                href={resolveSourceUrl(source.url, apiBase)}
                target="_blank"
                rel="noopener noreferrer"
                title={source.snippet}
              >
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {!isVisitor && !message.pending && message.text && canSpeak() && (
        <button
          type="button"
          class="link small"
          onClick={() => {
            speak(message.text);
          }}
        >
          Read aloud
        </button>
      )}
    </article>
  );
}
