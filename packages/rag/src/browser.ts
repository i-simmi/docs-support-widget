// The parts of the core that do not touch the file system, for the demo site's bundle.
export type { Chunk, SourceDocument } from "./types.ts";
export { slugify } from "./slug.ts";
export { parseDocument } from "./document.ts";
