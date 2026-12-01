"""Workflow: from a visitor's question to a cited answer, with the three places it can stop."""
from scene import Scene

c = Scene("workflow-answer", 1240, 590, "From a question to an answer you can check")

W, H = 245, 128
X = [20, 338, 656, 974]
TOP, LOW = 80, 290

c.node(X[0], TOP, W, H, "A visitor asks", ["A question in plain words", "Follow-ups use the last turn"], "person")
c.node(X[1], TOP, W, H, "Check the request", ["Rate limit per visitor", "Daily spend cap and length cap"], "shield", "action")
c.node(X[2], TOP, W, H, "Find the passages", ["Best matches from the documents", "No match: stop here"], "module", "action")
c.node(X[3], TOP, W, H, "Ask the model", ["Only the numbered passages", "Each claim gets a [n] marker"], "cloud", "action")

c.node(X[3], LOW, W, H, "Check the markers", ["Each [n] must match a passage", "A bad marker: stop here"], "shield", "action")
c.node(X[2], LOW, W, H, "Remember the turn", ["Kept for follow-up questions", "Cost added to today's total"], "file", "data")
c.node(X[1], LOW, W, H, "Send the answer", ["Text and its sources", "Markers renumbered from 1"], "module", "action")
c.node(X[0], LOW, W, H, "Show sources", ["Each source: title and link", "Visitor can read the passage"], "person", "data")

mid_top, mid_low = TOP + H / 2, LOW + H / 2
for i, label in enumerate(["question", "allowed", "passages"]):
    c.link([(X[i] + W, mid_top), (X[i + 1], mid_top)], label, (X[i] + W + 36, mid_top - 12), None)
    c.step(X[i] + W + 36, mid_top + 24, i + 1)
c.link([(X[3] + W / 2, TOP + H), (X[3] + W / 2, LOW)], "reply", (X[3] + W / 2 + 44, 252), None)
c.step(X[3] + W / 2 - 24, 248, 4)
for n, (i, label) in enumerate([(3, "checked"), (2, "stored"), (1, "answer")], start=5):
    c.link([(X[i], mid_low), (X[i - 1] + W, mid_low)], label, (X[i] - 36, mid_low - 12), None)
    c.step(X[i] - 36, mid_low + 24, n)

c.note(20, 458, 1200, 112, [
    "Limit or spend cap reached: the visitor gets a 429 and nothing else runs.",
    "No passage clears the threshold: the assistant says so and the model is not called.",
    "A marker that points at no supplied passage: the answer is dropped and the visitor is offered a person.",
], title="Three places the flow stops, by design")

c.finish("A visitor asks a question. The request is checked for rate limit and spend cap. The best passages "
         "are found in the owner's documents. If none is good enough, the flow stops and no model is called. "
         "Otherwise the model answers from the numbered passages, each claim carries a marker, and every marker "
         "is checked against the passages. The answer is saved, its cost is added to today's total, and it is "
         "sent with its sources. A limit, a missing passage or a bad marker each stop the flow.")
