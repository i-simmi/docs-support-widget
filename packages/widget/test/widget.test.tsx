import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import type { ChatApi } from "../src/api.ts";
import { Widget } from "../src/Widget.tsx";
import type { ChatAnswer, HandoffInput } from "../src/types.ts";

const site = {
  title: "Bike shop help",
  greeting: "Ask about returns or shipping.",
  suggestedQuestions: ["How long do refunds take?"],
  maxQuestionChars: 500,
};

const answered: ChatAnswer = {
  answer: "Refunds take five working days. [1]",
  citations: [
    {
      id: "returns#refund-window",
      title: "Returns: Refund window",
      url: "/docs/returns#refund-window",
      snippet: "",
    },
  ],
  refused: false,
  handoff: false,
};

const refused: ChatAnswer = { answer: "I could not find that.", citations: [], refused: true, handoff: true };

function fakeApi(ask: ChatApi["ask"]): ChatApi & { handoff: ReturnType<typeof vi.fn> } {
  const handoff = vi.fn<(input: HandoffInput) => Promise<void>>(() => Promise.resolve());
  return {
    config: () => Promise.resolve(site),
    ask,
    handoff,
  };
}

const submitComposer = (): void => {
  fireEvent.submit(screen.getByRole("button", { name: "Send" }).closest("form") as HTMLFormElement);
};

const openPanel = async (): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name: "Help" }));
  await screen.findByRole("dialog");
};

describe("Widget", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the greeting and a suggested question when the panel opens", async () => {
    render(<Widget api={fakeApi(() => Promise.resolve(answered))} apiBase="" />);
    await openPanel();
    expect(await screen.findByText("Ask about returns or shipping.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "How long do refunds take?" })).toBeTruthy();
  });

  it("streams an answer into the log and shows its sources as links", async () => {
    const ask: ChatApi["ask"] = (_q, _s, handlers) => {
      handlers.onToken("Refunds take five working days. ");
      return Promise.resolve(answered);
    };
    render(<Widget api={fakeApi(ask)} apiBase="https://shop.example" />);
    await openPanel();
    fireEvent.input(screen.getByLabelText("Your question"), {
      target: { value: "How long do refunds take?" },
    });
    submitComposer();

    const log = await screen.findByRole("log");
    await waitFor(() => {
      expect(log.textContent).toContain("Refunds take five working days. [1]");
    });
    const source = screen.getByRole("link", { name: "Returns: Refund window" });
    expect(source.getAttribute("href")).toBe("https://shop.example/docs/returns#refund-window");
  });

  it("offers a handoff after a refusal and sends the form with the transcript", async () => {
    const api = fakeApi(() => Promise.resolve(refused));
    render(<Widget api={api} apiBase="" />);
    await openPanel();
    fireEvent.input(screen.getByLabelText("Your question"), {
      target: { value: "Do you sell helicopters?" },
    });
    submitComposer();
    await screen.findByText("I could not find that.");

    fireEvent.click(screen.getByRole("button", { name: "Talk to a person" }));
    fireEvent.input(screen.getByLabelText("Name"), { target: { value: "Sam" } });
    fireEvent.input(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Talk to a person" }));

    await waitFor(() => {
      expect(api.handoff).toHaveBeenCalledTimes(1);
    });
    expect(api.handoff).toHaveBeenCalledWith({
      name: "Sam",
      email: "sam@example.com",
      question: "Do you sell helicopters?",
      transcript: [
        { role: "visitor", text: "Do you sell helicopters?" },
        { role: "assistant", text: "I could not find that." },
      ],
    });
    expect(await screen.findByText(/A person will reply/)).toBeTruthy();
  });

  it("does not send the handoff form with an address that cannot receive a reply", async () => {
    const api = fakeApi(() => Promise.resolve(refused));
    render(<Widget api={api} apiBase="" />);
    await openPanel();
    fireEvent.click(screen.getByRole("button", { name: "Talk to a person" }));
    fireEvent.input(screen.getByLabelText("Email"), { target: { value: "not-an-address" } });
    fireEvent.submit(screen.getByRole("form", { name: "Talk to a person" }));
    expect((await screen.findByRole("alert")).textContent).toContain("email address");
    expect(api.handoff).not.toHaveBeenCalled();
  });

  it("closes on Escape and gives focus back to the launcher", async () => {
    render(<Widget api={fakeApi(() => Promise.resolve(answered))} apiBase="" />);
    await openPanel();
    await act(() => {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Help" }));
  });

  it("keeps the conversation after the widget remounts in the same tab", async () => {
    const ask: ChatApi["ask"] = () => Promise.resolve(answered);
    const first = render(<Widget api={fakeApi(ask)} apiBase="" />);
    await openPanel();
    fireEvent.input(screen.getByLabelText("Your question"), { target: { value: "refunds" } });
    submitComposer();
    await screen.findByRole("link", { name: "Returns: Refund window" });
    first.unmount();

    render(<Widget api={fakeApi(ask)} apiBase="" />);
    await openPanel();
    expect(await screen.findByText("refunds")).toBeTruthy();
  });
});
