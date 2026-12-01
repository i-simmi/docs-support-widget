"""Architecture: the owner's site, the widget, the API, the index, the model and the handoff queue."""
from scene import Scene

c = Scene("architecture", 1240, 600, "The parts and where the key lives")

W, H = 245, 128
X = [20, 338, 656, 974]
TOP, LOW = 80, 290

c.node(X[0], TOP, W, H, "Owner's website", ["One script tag in the page", "Widget styles stay apart"], "browser")
c.node(X[1], TOP, W, H, "Chat widget", ["Preact, one widget.js file", "Streams answers and sources"], "module", "action")
c.node(X[2], TOP, W, H, "API server", ["Hono on Node, port 8787", "Validates, limits, checks"], "process", "action")
c.node(X[3], TOP, W, H, "Claude model", ["Answers from passages only", "Used when a key is set"], "cloud", "action")

c.node(X[0], LOW, W, H, "Knowledge folder", ["Markdown and site.json", "The owner replaces this folder"], "file", "data")
c.store(X[1] + 40, LOW + 10, W - 80, 110, "Passage index", ["Built in memory", "at start-up"])
c.store(X[2] + 40, LOW + 10, W - 80, 110, "Handoff queue", ["JSON lines file", "One line per request"])

c.link([(X[0] + W, TOP + H / 2), (X[1], TOP + H / 2)], "loads", (X[0] + W + 36, TOP + H / 2 - 12), None)
c.link([(X[1] + W, TOP + H / 2), (X[2], TOP + H / 2)], "chat", (X[1] + W + 36, TOP + H / 2 - 12), None)
c.link([(X[2] + W, TOP + H / 2), (X[3], TOP + H / 2)], "passages", (X[2] + W + 36, TOP + H / 2 - 12), None)
c.link([(X[0] + W, LOW + H / 2), (X[1] + 40, LOW + H / 2)], "read at start-up", (X[0] + W + 36, LOW + H / 2 - 12), None)
c.link([(X[2] + 40, TOP + H), (X[2] + 40, 252), (X[1] + W / 2, 252), (X[1] + W / 2, LOW + 10)],
       "search", (X[1] + W / 2 + 44, 262), None)
c.link([(X[2] + W / 2, TOP + H), (X[2] + W / 2, LOW + 10)], "handoff", (X[2] + W / 2 + 44, 252), None)

c.note(20, 440, 1200, 120, [
    "The key is read by the API server at start-up, from its environment or .env. It is never sent to the browser.",
    "The widget only knows the API address. Without a key the API uses the offline provider, and nothing leaves the machine.",
    "Limits, the spend total and the conversation memory are kept in the API process, so one instance is assumed.",
], title="Where the key lives")

c.finish("The owner's page loads the widget with one script tag. The widget talks only to the API. The API "
         "searches a passage index built from the knowledge folder, asks the Claude model when the key is set, and "
         "writes handoff requests to a JSON lines queue. The key stays on the server.")
