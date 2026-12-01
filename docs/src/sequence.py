"""Sequence: one streamed question, from the widget through the API and the model, and back."""
from scene import Sequence

s = Sequence("sequence", 1240, 650, "One streamed question, end to end", [
    ("Visitor's browser", "chat widget", "input"),
    ("API", "POST /api/chat", "action"),
    ("Passage index", "best matches", "data"),
    ("Claude", "streamed answer", "action"),
], margin=40, head_w=220)

s.message(0, 1, 170, "POST /api/chat with stream: true", 1, mono=True)
s.self_call(1, 200, "check rate limit, spend cap, length", 2)
s.message(1, 2, 262, "search(question)", 3)
s.message(2, 1, 302, "best passages, or none", 4, reply=True)
s.message(1, 3, 344, "passages and question, streamed", 5)
s.message(3, 1, 384, "text as it is written", 6, reply=True)
s.message(1, 0, 424, "event: token, for each piece", 7, reply=True, mono=True)
s.self_call(1, 454, "check every [n] marker against the passages", 8)
s.message(1, 0, 508, "event: done, the checked answer and sources", 9, mono=True)

s.note(20, 540, 1200, 80, [
    "Tokens appear while the model writes. The done event carries the checked answer; if the check fails,",
    "the widget replaces the draft with the refusal.",
], title="What the visitor sees")

s.finish("UML sequence for one streamed question. The widget posts the question to the API. The API checks the "
         "limits, asks the passage index for matches, and streams the passages and the question to Claude. Each "
         "piece of text is sent to the widget as a token event. When the model is done the API checks every "
         "marker and sends a done event with the checked answer and its sources.")
