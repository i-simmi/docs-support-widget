/**
 * Public surface of the retrieval core. Everything the API needs is exported here;
 * internal helpers stay in their modules.
 */
export type { Chunk, SourceDocument } from "./types.ts";
export { slugify } from "./slug.ts";
export { parseDocument } from "./document.ts";
export { chunkDocument, chunkDocuments, type ChunkOptions } from "./chunker.ts";
export { loadDocuments } from "./loader.ts";
