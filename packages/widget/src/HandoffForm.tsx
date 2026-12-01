import { useState } from "preact/hooks";
import type { ChatApi } from "./api.ts";
import { ApiError } from "./api.ts";
import type { HandoffInput } from "./types.ts";

export interface HandoffFormProps {
  readonly api: ChatApi;
  readonly initialQuestion: string;
  readonly transcript: HandoffInput["transcript"];
  readonly onBack: () => void;
  readonly onSent: () => void;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function HandoffForm({ api, initialQuestion, transcript, onBack, onSent }: HandoffFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [question, setQuestion] = useState(initialQuestion);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (event: Event): Promise<void> => {
    event.preventDefault();
    if (!EMAIL.test(email)) {
      setError("Please enter an email address we can reply to.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api.handoff({ name: name.trim(), email: email.trim(), question: question.trim(), transcript });
      onSent();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The message could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <form class="handoff" onSubmit={(event) => void submit(event)} aria-label="Talk to a person">
      <p>Leave your details and a person will reply by email.</p>
      <label>
        Name
        <input
          value={name}
          required
          maxLength={100}
          onInput={(e) => {
            setName(e.currentTarget.value);
          }}
          autoComplete="name"
        />
      </label>
      <label>
        Email
        <input
          type="email"
          value={email}
          required
          maxLength={254}
          onInput={(e) => {
            setEmail(e.currentTarget.value);
          }}
          autoComplete="email"
        />
      </label>
      <label>
        Your question
        <textarea
          value={question}
          required
          maxLength={2000}
          rows={3}
          onInput={(e) => {
            setQuestion(e.currentTarget.value);
          }}
        />
      </label>
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      <div class="row">
        <button type="button" class="link" onClick={onBack}>
          Back
        </button>
        <button type="submit" class="send" disabled={sending}>
          {sending ? "Sending..." : "Send"}
        </button>
      </div>
    </form>
  );
}
