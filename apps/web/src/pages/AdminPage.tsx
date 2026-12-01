import { useEffect, useState } from "react";
import { Layout } from "./Layout.tsx";

interface StoredHandoff {
  readonly id: string;
  readonly createdAt: string;
  readonly name: string;
  readonly email: string;
  readonly question: string;
}

const TOKEN_KEY = "kestrel-admin-token";

function readToken(): string {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Without storage the token is asked for again after a reload.
  }
}

async function adminFetch(path: string, token: string, method = "GET"): Promise<Response> {
  return fetch(path, { method, headers: { "x-admin-token": token } });
}

export function AdminPage() {
  const [token, setToken] = useState(readToken);
  const [draft, setDraft] = useState("");
  const [handoffs, setHandoffs] = useState<StoredHandoff[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!token) return;
    adminFetch("/api/admin/handoffs", token)
      .then(async (res) => {
        if (res.status === 401) {
          setStatus("That token was not accepted.");
          return;
        }
        if (!res.ok) {
          setStatus("The handoff queue could not be loaded.");
          return;
        }
        const body = (await res.json()) as { handoffs: StoredHandoff[] };
        setHandoffs(body.handoffs.reverse());
        setStatus("");
      })
      .catch(() => {
        setStatus("The API is not reachable.");
      });
  }, [token]);

  const reindex = async (): Promise<void> => {
    const res = await adminFetch("/api/admin/reindex", token, "POST");
    if (!res.ok) {
      setStatus("Reindex failed.");
      return;
    }
    const body = (await res.json()) as { documents: number; chunks: number };
    setStatus(`Reindexed ${body.documents} documents into ${body.chunks} passages.`);
  };

  if (!token) {
    return (
      <Layout>
        <h1>Admin</h1>
        <form
          className="admin-token"
          onSubmit={(event) => {
            event.preventDefault();
            saveToken(draft.trim());
            setToken(draft.trim());
          }}
        >
          <label>
            Admin token
            <input
              type="password"
              value={draft}
              onInput={(e) => {
                setDraft(e.currentTarget.value);
              }}
              autoComplete="off"
            />
          </label>
          <button type="submit">Continue</button>
        </form>
      </Layout>
    );
  }

  return (
    <Layout>
      <h1>Admin</h1>
      <div className="admin-actions">
        <button type="button" onClick={() => void reindex()}>
          Reindex documents
        </button>
        <button
          type="button"
          onClick={() => {
            saveToken("");
            setToken("");
            setHandoffs([]);
          }}
        >
          Sign out
        </button>
      </div>
      {status && <p role="status">{status}</p>}
      <h2>Talk-to-a-person queue</h2>
      {handoffs.length === 0 ? (
        <p>No requests waiting.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Name</th>
              <th>Email</th>
              <th>Question</th>
            </tr>
          </thead>
          <tbody>
            {handoffs.map((h) => (
              <tr key={h.id}>
                <td>{new Date(h.createdAt).toLocaleString("en-GB")}</td>
                <td>{h.name}</td>
                <td>
                  <a href={`mailto:${h.email}`}>{h.email}</a>
                </td>
                <td>{h.question}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Layout>
  );
}
