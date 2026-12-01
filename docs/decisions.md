# Decisions

Short entries, newest last. Each one says what I chose, what I rejected, and why.

## 2026-12-01: keep the original repository and move its app

The project started as a small React FAQ accordion. I moved those files into `apps/web` with `git mv`, so their
history follows them, instead of starting a new repository. The FAQ component became the "Browse the FAQ" page,
converted to TypeScript. Rejected: a fresh repo, which would have lost the history and implied the FAQ was
unrelated.

## 2026-12-01: TypeScript 6 instead of 7

TypeScript 7.0 was the newest release, but typescript-eslint 8.74 refuses to run with it, and the lint gate has
to run. Going back one major is a small cost. I will move to 7 when typescript-eslint supports it.

## 2026-12-01: write BM25 by hand, without a search library

The brief asked for a lexical index I could explain. A library such as MiniSearch would have been quicker, but
then the ranking would be a dependency rather than code I can walk through. The formula is in `bm25.ts` with
the reasons for each term. Rejected: a TF-IDF dot product, which does not saturate repeated words and so ranks
a long, repetitive passage too high.

## 2026-12-01: fuse BM25 and embeddings by rank, not by score

BM25 scores are unbounded and cosine similarities lie between -1 and 1. A weighted sum would need a
normalisation that changes with every corpus. Reciprocal rank fusion uses only positions, so the two signals
need no shared scale. The cost is that a very high cosine score counts no more than a slightly lower one in the
same position.

## 2026-12-01: the relevance threshold decides "found", not the model

A question with no content word in common is refused before any model call. The threshold is on the best BM25
score (0.5) or the best cosine (0.5 with embeddings on). I chose a low lexical threshold on purpose: one shared
content word is enough, and the citation check catches the answers that go wrong after that. Rejected: asking
the model whether the passages are relevant, which costs a call on every question.

## 2026-12-01: check citations on the server and renumber them

The model is asked to cite `[n]`, and the server does not trust it. Every marker must point at a passage that was
actually supplied, or the answer is dropped and the visitor is offered a person. Markers are then renumbered in
order of first use, so the citation list reads 1, 2, 3 whatever the model did. Rejected: trusting the prompt, and
structured output with citation ids, which would still need the same check.

## 2026-12-01: stream drafts, and let the final event replace them

A streamed answer is shown as it is written, but a bad citation is only known at the end. I considered buffering
the whole answer before sending anything. That removes the streaming effect, which is the reason to stream at
all. So the widget shows the draft and replaces it with the checked answer in the `done` event. The visitor can
see a draft that is then withdrawn. This is a known limit and is written in the README.

## 2026-12-01: Preact and Shadow DOM for the widget

The widget runs on other people's pages, with their CSS and their framework. Shadow DOM keeps both sides out of
each other's way. Preact gives the same component model as React in a far smaller runtime. I did not build the
React version, so I cannot give a size comparison; the measured size is in the README.

## 2026-12-01: in-memory limits and session memory

Rate limits, the daily spend total and conversation memory live in the API process. A shared store would be
needed to run two instances. I accepted one instance, because the demo and the likely first use are one small
site. The README says so.

## 2026-12-01: a JSON lines file for the handoff queue

Each handoff is appended as one line and never rewritten. A crash can lose at most the line being written. I
considered `node:sqlite`, which would give queries and indexes. A queue read by one admin page does not need
them, and a text file can be read with any tool.

## 2026-12-01: the offline provider is an extractive stand-in

Without a key the API picks the sentences that share the most words with the question and cites each one. It is
not a language model and gives awkward answers to some questions. It exists so that the whole flow, including the
citation check, runs in tests, in CI and in a demo with no key and no network.

## 2026-12-01: local embeddings are loaded only when asked for

The `@huggingface/transformers` import is dynamic, so the default path never loads the ONNX runtime. The tests use
a fake embedder, so no test downloads a model. See the README for what was run against the real model.
