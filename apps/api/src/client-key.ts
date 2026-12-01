import type { Context } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";

// Behind a proxy the first X-Forwarded-For entry is the visitor. Otherwise only the socket
// address counts: a forwarded header sent by anyone could otherwise dodge the limit.
export function clientKey(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = c.req.header("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return getConnInfo(c).remote.address ?? "unknown";
}
