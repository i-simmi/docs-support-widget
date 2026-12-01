import type { Embedder } from "@docs-support/rag";

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";

// The library is imported here, not at the top of the file, so the default offline path
// never loads the ONNX runtime. The model (about 23 MB) is downloaded on first use and cached.
export async function createLocalEmbedder(): Promise<Embedder> {
  const { pipeline } = await import("@huggingface/transformers");
  const extractor = await pipeline("feature-extraction", MODEL_ID);
  return {
    name: `local:${MODEL_ID}`,
    async embed(texts) {
      const output = await extractor([...texts], { pooling: "mean", normalize: true });
      return output.tolist() as number[][];
    },
  };
}
