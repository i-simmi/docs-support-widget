# Docs Support Widget

[![CI](https://github.com/i-simmi/docs-support-widget/actions/workflows/ci.yml/badge.svg)](https://github.com/i-simmi/docs-support-widget/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

A chat box for a small website. The owner loads their documentation or FAQ, and visitors ask questions in the
box. Each answer is taken from those documents and links to the section it came from. If the documents do not
answer the question, the box says so and offers to pass the question to a person.

It is meant for small sites whose owners answer the same questions by email. The owner adds one script tag to
the site, and nothing else on the page changes.

![From a question to a cited answer](docs/workflow-answer.svg)

## Quick start

You need Node 24 and pnpm 12 (`corepack enable` gives you pnpm).

Without a key, the answers come from an offline stand-in (see Limits):

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173 for the demo bike shop. The API runs on port 8787.

With a Claude key:

```sh
cp .env.example .env     # set ANTHROPIC_API_KEY
pnpm dev
```

The default model is `claude-haiku-5-5`, the cheapest. For better answers set `ANTHROPIC_MODEL` to
`claude-sonnet-5-5` (about 20 times the price) or `claude-opus-5-5` (about 40 times).

With Docker:

```sh
cp .env.example .env     # optional
docker compose up --build
```

The container serves the API, the widget script and the demo site on port 8787.

## What it does

- Answers only from the owner's documents. The model is given numbered passages and must mark each claim with
  `[n]`. The server then checks every marker against the passages it actually sent. A marker that points at
  nothing drops the whole answer, and the visitor is offered a person instead.
- Refuses without calling the model when no passage matches the question well enough.
- Rewrites a follow-up such as "and for wheels?" into a standalone search, using the previous turn.
- Streams the answer as it is written, then shows the checked answer with its sources as links.
- Takes a "talk to a person" request (name, email, question and transcript) and stores it in a queue. The admin
  page lists the queue and rebuilds the index.
- Has suggested questions, voice input and read-aloud where the browser supports the Web Speech API, Escape to
  close, focus kept inside the panel, a light and dark theme that follows the system, and a session kept in
  `sessionStorage`.
- Limits each visitor's requests per minute, caps the daily spend, and caps the length of questions and bodies.

## Use it with your own documents

1. Replace the Markdown files in `knowledge/` with yours, and edit `knowledge/site.json` for the title, greeting
   and suggested questions. Each file's first `# heading` is its title; add `url:` in the front matter to point
   citations at the real page.
2. Restart the API, or call `POST /api/admin/reindex` with your admin token, so the passages are rebuilt.
3. Add the widget to your site with one tag:

```html
<script
  src="https://your-api.example/widget.js"
  data-api="https://your-api.example"
  data-title="Help"
  defer
></script>
```

## How it works

![Parts and where the key lives](docs/architecture.svg)

The owner's page loads `widget.js`, a single file built from `packages/widget`. It draws its button and panel
inside a Shadow DOM, so the page's CSS cannot reach it and it cannot restyle the page. The widget talks only to
the API.

The API (`apps/api`, Hono on Node) holds the rest. It reads the knowledge folder at start-up and builds two
indexes: a BM25 word index, and, when `EMBEDDINGS=local` is set, a vector index. The answer flow lives in
`src/answer.ts`. The model provider is one interface with two implementations: Claude through the official SDK,
and the offline stand-in. The key is read from the environment once at start-up and is never sent to the
browser.

The retrieval core (`packages/rag`) has no framework and no file access. The loader and the chunker are
separate from BM25, the vectors and the fusion, so each part can be tested alone.

![One streamed question, end to end](docs/sequence.svg)

The widget posts the question with `stream: true`. The API checks the limits, searches, and streams the passages
and the question to the model. Each piece of text becomes a `token` event. When the model finishes, the API
checks the markers and sends one `done` event with the same object the JSON endpoint returns.

![Indexing your documents](docs/indexing.svg)

A chunk's id is its document and section, for example `returns-policy#refund-window`. Citations and evaluations
use that id, so a change to the text does not change what the id refers to.

## Configuration

Every variable is in `.env.example`. Blank values count as unset.

| Variable                | Default                          | What it does                                                                             |
| ----------------------- | -------------------------------- | ---------------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`     | unset                            | Turns on the Claude provider. Unset means the offline stand-in.                          |
| `ANTHROPIC_MODEL`       | `claude-haiku-5-5`               | `claude-haiku-5-5`, `claude-sonnet-5-5` or `claude-opus-5-5`.                            |
| `MODEL_TIMEOUT_MS`      | `30000`                          | Time allowed for one model call before the visitor gets an error.                        |
| `MAX_OUTPUT_TOKENS`     | `600`                            | Upper limit on the length of one answer.                                                 |
| `PORT`                  | `8787`                           | API port.                                                                                |
| `LOG_LEVEL`             | `info`                           | pino level. Questions are not logged.                                                    |
| `CORS_ORIGINS`          | `http://localhost:5173`          | Comma-separated origins allowed to call the API from a browser.                          |
| `TRUST_PROXY`           | `false`                          | Use the first `X-Forwarded-For` address as the visitor. Only behind a proxy you control. |
| `ADMIN_TOKEN`           | unset                            | Enables `/api/admin/*`. At least 16 characters. Unset means the admin routes are off.    |
| `KNOWLEDGE_DIR`         | `knowledge/`                     | Folder of Markdown files and `site.json`.                                                |
| `HANDOFF_FILE`          | `data/handoffs.jsonl`            | Where handoff requests are appended.                                                     |
| `WIDGET_FILE`           | `packages/widget/dist/widget.js` | Widget script served at `/widget.js`.                                                    |
| `WEB_DIST`              | unset                            | Built demo site to serve. The Docker image sets it.                                      |
| `EMBEDDINGS`            | `off`                            | `local` loads `all-MiniLM-L6-v2` on first use and adds the vector index.                 |
| `TOP_K`                 | `4`                              | Passages sent to the model per question.                                                 |
| `MIN_LEXICAL_SCORE`     | `0.5`                            | Best BM25 score needed to answer. Below it the visitor is referred to a person.          |
| `MIN_SIMILARITY`        | `0.5`                            | Best cosine similarity needed when embeddings are on.                                    |
| `MEMORY_TURNS`          | `3`                              | Previous turns kept per session for follow-up questions.                                 |
| `MAX_QUESTION_CHARS`    | `500`                            | Longest accepted question.                                                               |
| `MAX_BODY_BYTES`        | `8192`                           | Largest accepted request body.                                                           |
| `RATE_LIMIT_PER_MINUTE` | `20`                             | Requests per visitor address per minute.                                                 |
| `DAILY_SPEND_CAP_USD`   | `1`                              | After this much spend in a UTC day, `/api/chat` answers 429.                             |

`GET /api/config` returns the widget's title, greeting and suggestions. `GET /api/health` reports the provider and
the size of the index.

## Safety and cost

- The model never sees a passage it was not given, and its markers are checked against those passages. The
  check runs on the server. The prompt says that document text is data, and the passages sit in tagged blocks
  whose angle brackets are escaped.
- Requests are limited per address (in memory), questions and bodies have size caps, and the admin routes need
  the token in `x-admin-token`, compared with `timingSafeEqual`.
- Cost is computed per call from the token counts the API returns, using the table in `apps/api/src/prices.ts`,
  and added to the day's total.

Measured with `claude-haiku-5-5` on the demo site, four calls to the model:

| Request                                                 | Input tokens | Output tokens | Cost      |
| ------------------------------------------------------- | ------------ | ------------- | --------- |
| Refund time (JSON)                                      | 501          | 53            | $0.000077 |
| Warranty on frames (stream)                             | 850          | 49            | $0.000110 |
| Follow-up "and for wheels?" (includes the rewrite call) | 864          | 130           | $0.000151 |

Calculated for 1,000 answers at about 850 input and 80 output tokens each: about $0.13 with Haiku 5.5, about
$2.50 with Sonnet 5.5 and about $5.00 with Opus 5.5. At $1 a day, the Haiku cap allows roughly 8,000 answers
before it stops.

## Testing

```sh
pnpm test         # 110 tests in four packages
pnpm lint         # ESLint and Prettier
pnpm typecheck
pnpm build        # the widget and the demo site
pnpm diagrams:check
```

The tests need no key and no network. The answer flow is tested with a scripted model that counts its calls, so
a test can assert that the model was not called. Retrieval is tested with a fake embedder that links synonyms.
The routes are tested through `app.request`: the response shape, input and body limits, rate limit, spend cap,
the SSE framing, the CORS allowlist, admin authentication, and the handoff queue on disk. The widget is tested
with jsdom: the greeting, a streamed answer with its sources, a refusal that leads to the handoff form, Escape
and focus, and the session kept across a remount.

The widget bundle measures 26.87 kB raw and 10.70 kB gzipped (`vite build`).

I also ran these by hand: the Claude path with the live requests above; the local embedding model (it loaded,
returned 384-dimension vectors, and an API run with `EMBEDDINGS=local` found the returns passage for a question
with no word in common with it); and the Docker image, which I built, ran as uid 1000, passed its health check,
answered a question offline, wrote a handoff to the volume, and ran under `docker compose`.

I have written the CI workflow in `.github/workflows/ci.yml`. Its steps are the commands above, but I have not
seen it run on GitHub.

## Project layout

```
apps/api          Hono API: chat, handoff, admin, health, config, the answer flow
apps/web          demo bike shop: landing page, FAQ, documents, admin page
packages/rag      retrieval core: loader, chunker, BM25, embeddings interface, fusion, threshold
packages/widget   the embeddable widget (one widget.js)
knowledge/        sample documents and site.json: replace these
docs/             diagram sources (docs/src) and their SVGs, decisions.md
tools/diagrams    the diagram renderer
```

## Limits and next steps

- Limits, the daily spend total and session memory live in one process. Two instances would each keep their own,
  so the spend cap would not hold. A shared store would fix that.
- While the model is writing, the visitor sees the draft. If the citation check then fails, the widget replaces
  the draft with the refusal. I chose this over holding the whole answer back; the trade-off is in
  `docs/decisions.md`.
- The offline stand-in is not a language model. It picks the sentences with the most shared words, and it often
  picks the wrong ones. It exists so the flow runs without a key.
- BM25 here is English-only, with a plain tokenizer and no stemmer. The local embedding model is also English.
  On the demo, the embeddings found the right passage for a question with no shared word, but they also ranked a
  payment passage above it. I have not measured retrieval quality on real questions, so the thresholds (0.5) are
  a guess that fits the sample documents.
- The voice input and read-aloud buttons use the Web Speech API. I could not test them in a browser; jsdom does
  not have that API.
- The handoff queue is a plain file with personal data in it, and it has no retention rule. The admin access is
  one shared token. Real users would need a login and a retention policy.
- The demo's citation links go to `/docs/<name>` pages that the demo site renders. On a real site, set `url:` in
  each document's front matter.
- Next, I would measure answers on fifty real questions before changing any threshold, and add a store for the
  limits if the site ever runs on two instances.

## What I learned

- The model's citations are a claim, not a fact. A model will cite `[4]` when only three passages were sent. The
  check that catches it is short, and its failure is quiet, so I wrote a test for it before trusting the prompt.
- BM25 alone could not find "reimburse" in a passage about refunds. Embeddings found it. But with both signals the
  payment passage came first. A retrieval result has to be read as a ranking, not only as "found or not".
- I checked the BM25 code against a score worked out by hand (0.9304 for a two-passage example). Without that,
  I would not have known whether the length penalty or the saturation was wrong.
- Showing every token as it arrives and checking the whole answer before showing it pull in opposite directions.
  The draft-then-replace design is a compromise, and the README says so.
- In the widget, the script tag is no longer `document.currentScript` when it has `defer`, so the code finds it by
  its file name. `sessionStorage` can also throw in private windows, so every access is wrapped.

## Decisions

The reasons for each choice, and what I rejected, are in [`docs/decisions.md`](docs/decisions.md).

## Licence

MIT. See [LICENSE](LICENSE).
