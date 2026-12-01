import { render } from "preact";
import { createApi } from "./api.ts";
import { Widget } from "./Widget.tsx";
import { STYLES } from "./styles.ts";

export interface MountOptions {
  readonly apiBase: string;
  readonly titleOverride?: string;
}

const HOST_ID = "docs-support-widget";

/** Mounts the widget into its own shadow root. Calling it twice mounts it once. */
export function mountWidget(options: MountOptions): void {
  if (document.getElementById(HOST_ID)) return;
  const host = document.createElement("div");
  host.id = HOST_ID;
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  const root = document.createElement("div");
  shadow.append(style, root);
  render(
    <Widget
      api={createApi(options.apiBase)}
      apiBase={options.apiBase}
      titleOverride={options.titleOverride}
    />,
    root,
  );
}
