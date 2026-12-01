import { findDocument } from "../knowledge.ts";
import { parseBlocks, type Block } from "../markdown.ts";
import { Layout } from "./Layout.tsx";

function renderBlock(block: Block, index: number) {
  switch (block.kind) {
    case "heading": {
      const Tag = block.level <= 2 ? "h1" : "h2";
      return (
        <Tag key={index} id={block.id}>
          {block.text}
        </Tag>
      );
    }
    case "paragraph":
      return <p key={index}>{block.text}</p>;
    case "list":
      return (
        <ul key={index}>
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "code":
      return (
        <pre key={index}>
          <code>{block.text}</code>
        </pre>
      );
  }
}

// Citation links from the chat point at `/docs/<document>#<section>`, so each section heading has the
// same id the API uses.
export function DocPage({ slug }: { readonly slug: string }) {
  const doc = findDocument(slug);
  if (!doc) {
    return (
      <Layout>
        <h1>Page not found</h1>
        <p>There is no document called {slug}.</p>
      </Layout>
    );
  }
  return (
    <Layout>
      <article className="doc">{parseBlocks(doc.text).map(renderBlock)}</article>
    </Layout>
  );
}
