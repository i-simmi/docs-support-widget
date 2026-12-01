import { mountWidget, type MountOptions } from "./mount.tsx";

// The script tag is the only configuration: data-api and data-title. With `defer` the tag is no
// longer document.currentScript, so the script is found by its file name.
function optionsFromScriptTag(): MountOptions {
  const script =
    (document.currentScript as HTMLScriptElement | null) ??
    [...document.querySelectorAll<HTMLScriptElement>("script[src]")].find((s) =>
      /widget(\.min)?\.js/.test(s.src),
    );
  return {
    apiBase: script?.dataset["api"] ?? "",
    titleOverride: script?.dataset["title"],
  };
}

mountWidget(optionsFromScriptTag());
