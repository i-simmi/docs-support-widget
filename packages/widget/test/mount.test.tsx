import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/preact";
import { mountWidget } from "../src/mount.tsx";

describe("mountWidget", () => {
  afterEach(() => {
    cleanup();
    document.getElementById("docs-support-widget")?.remove();
  });

  it("renders inside a shadow root so the host page's styles cannot reach it", () => {
    mountWidget({ apiBase: "" });
    const host = document.getElementById("docs-support-widget");
    expect(host?.shadowRoot).not.toBeNull();
    expect(host?.shadowRoot?.querySelector("button.launcher")).not.toBeNull();
    expect(host?.shadowRoot?.querySelector("style")?.textContent).toContain(".launcher");
  });

  it("mounts only once even if the script runs twice", () => {
    mountWidget({ apiBase: "" });
    mountWidget({ apiBase: "" });
    expect(document.querySelectorAll("#docs-support-widget")).toHaveLength(1);
  });
});
