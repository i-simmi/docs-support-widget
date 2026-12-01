import { AdminPage } from "./pages/AdminPage.tsx";
import { DocPage } from "./pages/DocPage.tsx";
import { FaqPage } from "./pages/FaqPage.tsx";
import { Landing } from "./pages/Landing.tsx";

// Four routes and plain links are enough for a demo, so there is no router library. A full page load
// per link keeps the widget script simple too: it is re-read on each page.
export function App({ path }: { readonly path: string }) {
  if (path === "/faq") return <FaqPage />;
  if (path === "/admin") return <AdminPage />;
  const doc = /^\/docs\/([a-z0-9-]+)\/?$/.exec(path);
  if (doc?.[1]) return <DocPage slug={doc[1]} />;
  return <Landing />;
}
