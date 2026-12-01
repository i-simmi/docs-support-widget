export interface SourceDocument {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly text: string;
}

/**
 * `id` is the citation key, `<document id>#<section anchor>`, e.g. `returns-policy#refund-window`.
 * It must stay stable across reindexes, because stored answers and evaluations refer to it.
 */
export interface Chunk {
  readonly id: string;
  readonly docId: string;
  readonly docTitle: string;
  readonly headingPath: readonly string[];
  readonly url: string;
  readonly text: string;
}
