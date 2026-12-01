/**
 * Shared types for the retrieval core.
 *
 * A SourceDocument is one file the site owner wrote (Markdown or plain text).
 * A Chunk is a passage cut from a document; its `id` is the stable citation key
 * (for example `returns-policy#refund-window`) that the API returns to clients.
 */

/** One document as loaded from disk, before it is cut into passages. */
export interface SourceDocument {
  /** Stable identifier, taken from the file name (`returns-policy.md` -> `returns-policy`). */
  readonly id: string;
  /** Human title: front matter `title`, else the first `# heading`, else the file name. */
  readonly title: string;
  /** Page the visitor is sent to when they follow a citation. */
  readonly url: string;
  /** Document body with front matter removed. */
  readonly text: string;
}

/** A passage of a document that can be retrieved and cited. */
export interface Chunk {
  /** Stable citation id: `<document id>#<section anchor>`. Unique across the corpus. */
  readonly id: string;
  readonly docId: string;
  readonly docTitle: string;
  /** Headings from the top of the document down to this section, e.g. `["Returns", "Refund window"]`. */
  readonly headingPath: readonly string[];
  /** Document URL plus the section anchor, e.g. `/docs/returns-policy#refund-window`. */
  readonly url: string;
  /** The passage text the model may quote. */
  readonly text: string;
}
