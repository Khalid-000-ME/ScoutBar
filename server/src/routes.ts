import { formatAmount, noteSubname, type LedgerRow, type Note, type Placement } from "@scout/shared";

/**
 * The public surface.
 *
 * Four things anybody can read without asking - the register, a note, the
 * inventory, the ledger - and one thing nobody can do, which is apply.
 *
 * `POST /notes/request` returning 403 is not a stub. Sourcing being outbound
 * only is the single rule the portfolio depends on most: the moment there is a
 * way in, the pool fills with people who already know they are not going to
 * grow, and adverse selection destroys a book like this faster than any other
 * failure. The endpoint exists precisely so that the refusal is visible and
 * testable rather than being a sentence in a document.
 */

export interface Store {
  notes(): Promise<Note[]>;
  note(handleHash: string): Promise<Note | null>;
  inventory(): Promise<Placement[]>;
  ledger(): Promise<LedgerRow[]>;
  /** Logged, and declined. We want to know how often it is asked. */
  recordInboundRequest(body: unknown): Promise<void>;
}

export interface Reply {
  status: number;
  body: unknown;
}

const ok = (body: unknown): Reply => ({ status: 200, body });
const notFound = (what: string): Reply => ({ status: 404, body: { error: `No such ${what}.` } });

export async function handle(store: Store, method: string, path: string, body: unknown): Promise<Reply> {
  if (method === "POST" && path === "/notes/request") {
    await store.recordInboundRequest(body);
    return {
      status: 403,
      body: {
        error: "DECLINE_INBOUND",
        message:
          "Scout approaches; it does not take applications. This is not a capacity limit and there is no waiting list.",
      },
    };
  }

  if (method === "GET" && path === "/register") {
    const notes = await store.notes();
    return ok({
      count: notes.length,
      // Most recent first: the dates are the product, so the thing a reader
      // scans is a column of them.
      notes: notes
        .slice()
        .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt))
        .map(summarise),
    });
  }

  if (method === "GET" && path.startsWith("/register/")) {
    const handleHash = path.slice("/register/".length);
    const note = await store.note(handleHash);
    if (!note) return notFound("note");
    return ok({ ...summarise(note), subname: note.subname ?? noteSubname(note.handleHash) });
  }

  if (method === "GET" && path === "/inventory") {
    const placements = await store.inventory();
    return ok({
      available: placements
        .filter((p) => p.state === "held" || p.state === "listed")
        .map((p) => ({
          id: p.id,
          handleHash: p.handleHash,
          price: formatAmount(p.priceMinor),
          priceMinor: p.priceMinor,
          creatorPayoutMinor: p.creatorPayoutMinor,
        })),
    });
  }

  if (method === "GET" && path === "/ledger") {
    const rows = await store.ledger();
    const net = rows.at(-1)?.balanceMinor ?? "0";
    return ok({
      net,
      netFormatted: formatAmount(net),
      rows: rows.slice().reverse(),
    });
  }

  return notFound("route");
}

/**
 * What a note looks like in public.
 *
 * No handle, and nothing that could be turned back into one. The register is
 * permanent and public, and a list of the people somebody is betting on - or
 * worse, has declined - is not ours to publish.
 */
function summarise(note: Note) {
  return {
    handleHash: note.handleHash,
    openedAt: note.openedAt,
    state: note.state,
    periodsPaid: note.periodsPaid,
    streamMinor: note.streamMinor,
    paidTotalMinor: note.paidTotalMinor,
    earnedTotalMinor: note.earnedTotalMinor,
    buyoutMinor: note.buyoutMinor,
    capMultiple: note.capMultiple,
    placementUrl: note.placementUrl,
    subname: note.subname,
  };
}
