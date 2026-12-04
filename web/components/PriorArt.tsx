/**
 * What already exists, and what it does not do.
 *
 * A judge's second question, after they understand the mechanism, is "surely
 * someone has built this". The honest answer is that most of it exists: paid
 * messaging exists, AI moderation exists, and the idea of a deposit an unknown
 * sender forfeits only if the recipient disapproves is twenty years old. None of
 * that is being claimed here.
 *
 * Saying so out loud is the point of this section. A landing page that pretends
 * to have invented paid messaging loses the room the moment one person in it
 * knows about Telegram Stars. Naming the prior art first makes the one new claim
 * - automatic, content-judged, refundable, with the verdict public - land as a
 * specific thing rather than a boast.
 */

import { AsciiRule } from "./AsciiRule";

interface Row {
  what: string;
  covers: string;
  gap: string;
}

const ROWS: Row[] = [
  {
    what: "CAPTCHAs and AI moderation bots",
    covers: "Join checks, and AI screening of what gets posted",
    gap: "Spamming still costs the spammer nothing",
  },
  {
    what: "Telegram Star Messages",
    covers: "A native fee to message someone, refundable in private chats",
    gap: "The fee is a toll, not a judgment. Nothing reads what you wrote",
  },
  {
    what: "Pay-to-message apps",
    covers: "A payment to deter the cost-free blast",
    gap: "No refund that depends on the content of the message",
  },
  {
    what: "Microsoft's 2004 contingent stamp",
    covers: "An unknown sender loses a deposit if the recipient disapproves",
    gap: "Email, and a human has to do the judging",
  },
];

export function PriorArt() {
  return (
    <div>
      <div
        style={{
          border: "1px solid var(--line)",
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
          background: "var(--ink-850)",
        }}
      >
        <div
          className="mono pa-head"
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.2fr)",
            gap: "var(--s-4)",
            padding: "var(--s-3) var(--s-5)",
            fontSize: "0.6875rem",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--text-faint)",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <div>What exists</div>
          <div>What it covers</div>
          <div>What it leaves open</div>
        </div>

        {ROWS.map((row, index) => (
          <div
            key={row.what}
            className="pa-row"
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.2fr)",
              gap: "var(--s-4)",
              padding: "var(--s-3) var(--s-5)",
              borderTop: index === 0 ? "none" : "1px solid var(--line)",
              fontSize: "var(--t-xs)",
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 600 }}>{row.what}</div>
            <div style={{ color: "var(--text-dim)" }}>{row.covers}</div>
            <div style={{ color: "var(--text-dim)" }}>{row.gap}</div>
          </div>
        ))}
      </div>

      <div style={{ margin: "var(--s-4) 0" }}>
        <AsciiRule />
      </div>

      {/* The one claim, stated once, in the narrowest form that is true. */}
      <div
        style={{
          marginTop: 0,
          border: "1px solid var(--accent)",
          borderRadius: "var(--r-lg)",
          padding: "var(--s-5) var(--s-5) var(--s-4)",
          background: "rgba(233, 196, 156, 0.05)",
        }}
      >
        <p
          className="mono"
          style={{
            fontSize: "0.6875rem",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--accent)",
            marginBottom: "var(--s-3)",
          }}
        >
          What is new here
        </p>
        <p style={{ fontSize: "var(--t-md)", lineHeight: 1.5, maxWidth: "54ch" }}>
          A deposit that is <strong>judged on what you wrote</strong>, refunded{" "}
          <strong>automatically</strong>, by an agent whose every verdict and whose own running
          costs are <strong>published where you can audit them</strong>.
        </p>
        <p
          style={{
            marginTop: "var(--s-3)",
            fontSize: "var(--t-xs)",
            color: "var(--text-faint)",
            maxWidth: "56ch",
            lineHeight: 1.6,
          }}
        >
          Not paid messaging, which exists. Not AI moderation, which exists.
        </p>
      </div>
    </div>
  );
}
