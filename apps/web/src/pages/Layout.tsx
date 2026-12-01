import type { ReactNode } from "react";

export function Layout({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <a className="brand" href="/">
          Kestrel Cycle Works
        </a>
        <nav aria-label="Main">
          <a href="/faq">FAQ</a>
          <a href="/docs/returns">Returns</a>
          <a href="/admin">Admin</a>
        </nav>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
