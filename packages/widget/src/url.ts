// Citation links come from the server. Only http and https are allowed, so a bad URL cannot run script.
export function resolveSourceUrl(url: string, apiBase: string): string {
  try {
    const resolved = new URL(url, apiBase || window.location.href);
    return resolved.protocol === "http:" || resolved.protocol === "https:" ? resolved.href : "#";
  } catch {
    return "#";
  }
}
