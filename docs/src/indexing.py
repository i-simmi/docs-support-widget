"""Indexing your documents: Markdown files become cited passages and two searchable indexes."""
from scene import Scene

c = Scene("indexing", 1240, 500, "Indexing your documents")

W, H = 245, 128
X = [20, 338, 656, 974]
TOP, LOW = 80, 290

c.node(X[0], TOP, W, H, "Your Markdown", ["Any .md or .txt in knowledge/", "Front matter: title and url"], "file", "data")
c.node(X[1], TOP, W, H, "Split by heading", ["Each section keeps its path", "Long sections are cut again"], "process", "action")
c.node(X[2], TOP, W, H, "Passages", ["Id: document#section", "Each has the URL of its section"], "module", "action")

c.store(X[1] + 20, LOW + 10, W - 40, 110, "Word index", ["BM25 over the text", "Always built"])
c.store(X[2] + 20, LOW + 10, W - 40, 110, "Meaning index", ["Only with EMBEDDINGS=local", "Optional"])

c.link([(X[0] + W, TOP + H / 2), (X[1], TOP + H / 2)], "read", (X[0] + W + 36, TOP + H / 2 - 12), None)
c.link([(X[1] + W, TOP + H / 2), (X[2], TOP + H / 2)], "cut", (X[1] + W + 36, TOP + H / 2 - 12), None)
c.link([(X[2] + W / 2, TOP + H), (X[2] + W / 2, LOW + 10)], "embed", (X[2] + W / 2 + 44, 252), None)
c.link([(X[2] + 40, TOP + H), (X[2] + 40, 252), (X[1] + W / 2, 252), (X[1] + W / 2, LOW + 10)],
       "index", (X[1] + W / 2 + 44, 262), None)

c.note(20, 430, 1200, 72, [
    "Runs at start-up and on POST /api/admin/reindex. Until the new index is ready, questions use the old one.",
], title="When it runs")

c.finish("Markdown files in the knowledge folder are read and split by heading, then cut into passages of about "
         "900 characters. Each passage has an id made from its document and section. The passages go into a "
         "word index, and into a meaning index when local embeddings are switched on.")
