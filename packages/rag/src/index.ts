/**
 * Public surface of the retrieval core. Everything the API needs is exported here;
 * internal helpers stay in their modules.
 */
export type { Chunk, SourceDocument } from "./types.ts";
export { slugify } from "./slug.ts";
export { parseDocument } from "./document.ts";
export { chunkDocument, chunkDocuments, type ChunkOptions } from "./chunker.ts";
export { loadDocuments } from "./loader.ts";
export { Bm25Index, type Bm25Hit, type Bm25Options, type IndexedText } from "./bm25.ts";
export { tokenize } from "./tokenize.ts";
export { cosine, VectorIndex, type Embedder } from "./embedding.ts";
export { reciprocalRankFusion, RRF_K } from "./fusion.ts";
export { Retriever, type Passage, type Retrieval, type RetrieverOptions } from "./retriever.ts";
