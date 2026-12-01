export interface Citation {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
}

/** The final object of an answer. It is the same as the JSON response of POST /api/chat. */
export interface ChatAnswer {
  readonly answer: string;
  readonly citations: readonly Citation[];
  readonly refused: boolean;
  readonly handoff: boolean;
}

export interface SiteConfig {
  readonly title: string;
  readonly greeting: string;
  readonly suggestedQuestions: readonly string[];
  readonly maxQuestionChars: number;
}

export interface HandoffInput {
  readonly name: string;
  readonly email: string;
  readonly question: string;
  readonly transcript: ReadonlyArray<{ readonly role: "visitor" | "assistant"; readonly text: string }>;
}

export type Role = "visitor" | "assistant";

export interface ChatMessage {
  readonly id: number;
  readonly role: Role;
  readonly text: string;
  readonly citations?: readonly Citation[];
  readonly handoff?: boolean;
  readonly pending?: boolean;
  readonly failed?: boolean;
}
