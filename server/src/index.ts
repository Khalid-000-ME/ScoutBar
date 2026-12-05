import { createServer } from "node:http";
import { handle, type Store } from "./routes.js";

/**
 * The HTTP wrapper.
 *
 * Deliberately thin: every decision lives in `handle`, which is a pure function
 * over a store, so the rules that matter - above all that nothing is
 * approved without the business naming it - are tested without standing a
 * server up.
 */

const PORT = Number(process.env.PORT ?? 8080);

/** Replaced by the SQLite-backed store; kept honest by the same interface. */
const emptyStore: Store = {
  brief: async () => null,
  createBrief: async () => {
    throw new Error("No store is configured; this server cannot accept briefs.");
  },
  assessments: async () => [],
  slate: async () => [],
  negotiations: async () => [],
  decide: async () => ({ approved: [], rejected: [], unknown: [] }),
  verify: async () => null,
  roster: async () => null,
  index: async () => [],
  ledger: async () => [],
};

export function serve(store: Store = emptyStore, port = PORT) {
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const raw = Buffer.concat(chunks).toString("utf8");

      let body: unknown = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }

      const reply = await handle(store, req.method ?? "GET", url.pathname, body);
      res.writeHead(reply.status, { "content-type": "application/json" });
      res.end(JSON.stringify(reply.body));
    })().catch((error) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String(error) }));
    });
  });

  server.listen(port, () => console.log(`scout listening on :${port}`));
  return server;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")) {
  serve();
}
