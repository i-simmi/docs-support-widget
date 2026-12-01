import { documents } from "../knowledge.ts";
import { Layout } from "./Layout.tsx";

export function Landing() {
  return (
    <Layout>
      <section className="hero">
        <h1>Bikes, parts and workshop, in one place.</h1>
        <p>
          Ask the help button in the corner about returns, shipping or sizing. Each answer links to the page
          it came from, and if our documents do not cover your question, you can leave details for a person to
          reply.
        </p>
        <a className="button" href="/faq">
          Browse the FAQ
        </a>
      </section>
      <section>
        <h2>Our policies</h2>
        <ul className="doc-list">
          {documents
            .filter((doc) => doc.url.startsWith("/docs/"))
            .map((doc) => (
              <li key={doc.id}>
                <a href={doc.url}>{doc.title}</a>
              </li>
            ))}
        </ul>
      </section>
    </Layout>
  );
}
