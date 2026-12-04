"use client";

import { useCallback, useEffect, useState } from "react";
import { useInView } from "./Reveal";

/**
 * The core idea, animated.
 *
 * This is the one thing on the page that has to land in a single glance: a
 * stranger puts money down, an agent reads what they actually wrote, and the
 * money either comes back in full or goes to the group. Everything else on the
 * site is detail around this.
 *
 * Two deliberate choices for narrating it on camera:
 *
 *   - It advances on a timer only while it is on screen, so it starts at step
 *     one when it is scrolled to rather than being mid-cycle already.
 *   - The branch is selectable and the whole thing is pausable. Standing on a
 *     frame while talking over it is the normal case here, not an edge case, so
 *     it is a control rather than something to wait out.
 */

type Step = 0 | 1 | 2 | 3 | 4;
type Branch = "genuine" | "spam";

const STEPS: { label: string; caption: string }[] = [
  { label: "A stranger arrives", caption: "They join the group and cannot post yet." },
  { label: "They put up a deposit", caption: "0.50 USDC, held in escrow on Hedera. Refundable." },
  { label: "They write something", caption: "The deposit buys one message, not a reputation." },
  { label: "An agent reads it", caption: "Not a keyword filter. A judgment about what they wrote." },
  { label: "The money decides", caption: "" },
];

const SPEED_MS = 2100;

export function CoreLoop() {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  const [step, setStep] = useState<Step>(0);
  const [branch, setBranch] = useState<Branch>("genuine");
  const [paused, setPaused] = useState(false);

  // Advance only while visible and not held, and stop at the outcome so the
  // final frame is the one that stays on screen.
  useEffect(() => {
    if (!inView || paused) return;
    if (step >= 4) return;
    const timer = setTimeout(() => setStep((current) => Math.min(4, current + 1) as Step), SPEED_MS);
    return () => clearTimeout(timer);
  }, [inView, paused, step]);

  // Reset when it scrolls away, so it reads from the top next time.
  useEffect(() => {
    if (!inView) setStep(0);
  }, [inView]);

  const replay = useCallback(
    (next: Branch) => {
      setBranch(next);
      setStep(0);
      setPaused(false);
    },
    [],
  );

  const refunded = branch === "genuine";
  const outcome = step >= 4;

  return (
    <div ref={ref} style={{ display: "grid", gap: "var(--s-6)" }}>
      {/* --------------------------------------------------------- stage -- */}
      <div
        style={{
          position: "relative",
          border: "1px solid var(--line)",
          borderRadius: "var(--r-lg)",
          background: "var(--ink-850)",
          padding: "clamp(16px, 4vw, 36px)",
          overflow: "hidden",
        }}
      >
        <Track step={step} branch={branch} />

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 0.85fr) auto minmax(0, 1.5fr) auto minmax(0, 0.85fr)",
            alignItems: "center",
            gap: "clamp(6px, 1.4vw, 16px)",
          }}
          className="loop-stage"
        >
          {/* the sender */}
          <Node
            title="Stranger"
            sub={step === 0 ? "muted" : step >= 4 && refunded ? "cleared for good" : "staked"}
            active={step <= 2}
            tone={step >= 4 ? (refunded ? "refund" : "neutral") : "neutral"}
          >
            <Coin
              state={
                step === 0
                  ? "hidden"
                  : step >= 4 && refunded
                    ? "returned"
                    : step >= 1
                      ? "spent"
                      : "hidden"
              }
            />
          </Node>

          {/* the deposit going in - and, on a refund, coming back */}
          <Connector
            lit={step >= 1}
            tone={outcome && refunded ? "refund" : "accent"}
            reverse={outcome && refunded}
          />

          {/* the message, and the agent reading it */}
          <div style={{ display: "grid", gap: "var(--s-3)", justifyItems: "center", minWidth: 0, alignContent: "center" }}>
            <MessageCard step={step} branch={branch} />
            <Judge reading={step === 3} decided={outcome} refunded={refunded} />
          </div>

          {/* what reaches the group: the post on a refund, the money on a forfeit */}
          <Connector
            lit={outcome}
            tone={outcome && !refunded ? "forfeit" : "accent"}
          />

          {/* the group, and its treasury */}
          <Node
            title="The group"
            sub={outcome ? (refunded ? "post appears" : "post never appears") : "waiting"}
            active={outcome}
            tone={outcome ? (refunded ? "refund" : "forfeit") : "neutral"}
            alignEnd
          >
            <Coin state={outcome && !refunded ? "collected" : "hidden"} tone="forfeit" />
          </Node>
        </div>

        {/* ------------------------------------------------------ outcome -- */}
        <div
          style={{
            marginTop: "var(--s-5)",
            paddingTop: "var(--s-4)",
            borderTop: "1px solid var(--line)",
            minHeight: 68,
            display: "flex",
            alignItems: "center",
            gap: "var(--s-4)",
            opacity: outcome ? 1 : 0.35,
            transition: "opacity 0.4s var(--ease)",
          }}
        >
          {outcome ? (
            <>
              <span className={refunded ? "pill pill--refund" : "pill pill--forfeit"}>
                {refunded ? "Refunded in full" : "Forfeited to the group"}
              </span>
              <p style={{ fontSize: "var(--t-sm)", color: "var(--text-dim)", margin: 0 }}>
                {refunded
                  ? "Every cent back, and they never pay to post here again."
                  : "The group keeps the deposit. The agent that judged it cannot touch that money."}
              </p>
            </>
          ) : (
            <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", margin: 0 }}>
              {STEPS[step]?.caption}
            </p>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------- controls -- */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "var(--s-3)",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", gap: "var(--s-2)", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${refunded ? "" : "btn--ghost"}`}
            onClick={() => replay("genuine")}
            style={{ fontSize: "var(--t-xs)", padding: "0.55rem 0.95rem" }}
          >
            They meant it
          </button>
          <button
            type="button"
            className={`btn ${!refunded ? "" : "btn--ghost"}`}
            onClick={() => replay("spam")}
            style={{ fontSize: "var(--t-xs)", padding: "0.55rem 0.95rem" }}
          >
            They were working a script
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "var(--s-3)" }}>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setPaused((value) => !value)}
            style={{ fontSize: "var(--t-xs)", padding: "0.55rem 0.95rem" }}
            aria-pressed={paused}
          >
            {paused ? "Resume" : "Hold"}
          </button>
          <span className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
            {Math.min(step + 1, 5)}/5 {STEPS[step]?.label}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ parts - */

/**
 * The line between two nodes.
 *
 * It is not decoration: it is the direction the money is moving. Dim grey means
 * nothing has happened on this leg yet. Lit in the accent means the deposit is
 * on its way forward. Lit green and pointing back at the sender means the
 * refund. Lit red and pointing on at the group means the forfeit. The arrowhead
 * flips, so the one frame the pitch spends longest on reads correctly even with
 * the sound off.
 */
function Connector({
  lit,
  tone,
  reverse = false,
}: {
  lit: boolean;
  tone: "accent" | "refund" | "forfeit";
  reverse?: boolean;
}) {
  const colour = lit ? `var(--${tone})` : "var(--line)";
  return (
    <div
      aria-hidden="true"
      className="loop-link"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "clamp(16px, 3.2vw, 46px)",
        color: colour,
        transition: "color 0.4s var(--ease)",
        transform: reverse ? "scaleX(-1)" : "none",
      }}
    >
      <div
        style={{
          flex: 1,
          height: 1,
          background: "currentColor",
          opacity: lit ? 1 : 0.55,
          transition: "opacity 0.4s var(--ease)",
        }}
      />
      <svg width="7" height="10" viewBox="0 0 7 10" fill="none" style={{ flexShrink: 0 }}>
        <path d="M1 1l4.5 4-4.5 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function Track({ step, branch }: { step: Step; branch: Branch }) {
  const pct = (step / 4) * 100;
  const done = step >= 4;
  const colour = done ? (branch === "genuine" ? "var(--refund)" : "var(--forfeit)") : "var(--accent)";
  return (
    <div
      style={{
        position: "absolute",
        inset: "0 0 auto 0",
        height: 2,
        background: "var(--line)",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${pct}%`,
          background: colour,
          transition: "width 0.6s var(--ease), background 0.4s var(--ease)",
        }}
      />
    </div>
  );
}

function Node({
  title,
  sub,
  active,
  tone,
  children,
  alignEnd = false,
}: {
  title: string;
  sub: string;
  active: boolean;
  tone: "neutral" | "refund" | "forfeit";
  children?: React.ReactNode;
  alignEnd?: boolean;
}) {
  const border =
    tone === "refund" ? "var(--refund)" : tone === "forfeit" ? "var(--forfeit)" : "var(--line)";
  return (
    <div
      style={{
        display: "grid",
        gap: "var(--s-2)",
        justifyItems: alignEnd ? "end" : "start",
        textAlign: alignEnd ? "right" : "left",
        minWidth: 0,
      }}
    >
      <div
        style={{
          border: `1px solid ${border}`,
          borderRadius: "var(--r-md)",
          padding: "12px 14px",
          background: active ? "var(--ink-700)" : "var(--ink-800)",
          transition: "all 0.4s var(--ease)",
          width: "100%",
          minHeight: 104,
          display: "grid",
          alignContent: "center",
          gap: 3,
        }}
      >
        <div style={{ fontSize: "var(--t-sm)", fontWeight: 600, lineHeight: 1.2 }}>{title}</div>
        <div
          className="mono"
          style={{
            fontSize: "0.6875rem",
            color: "var(--text-faint)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {sub}
        </div>
        <div style={{ marginTop: 6, minHeight: 20 }}>{children}</div>
      </div>
    </div>
  );
}

function Coin({
  state,
  tone = "accent",
}: {
  state: "hidden" | "spent" | "returned" | "collected";
  tone?: "accent" | "forfeit";
}) {
  const visible = state !== "hidden";
  const colour =
    state === "returned" ? "var(--refund)" : tone === "forfeit" ? "var(--forfeit)" : "var(--accent)";
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        opacity: visible ? 1 : 0,
        transform: visible ? "none" : "scale(0.6)",
        transition: "all 0.45s var(--ease)",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 12,
          height: 12,
          borderRadius: "50%",
          border: `2px solid ${colour}`,
          background: state === "returned" || state === "collected" ? colour : "transparent",
          transition: "all 0.45s var(--ease)",
        }}
      />
      <span className="mono" style={{ fontSize: "var(--t-xs)", color: colour }}>
        {state === "returned" ? "+0.50" : state === "collected" ? "+0.50" : "-0.50"}
      </span>
    </div>
  );
}

/**
 * The message itself.
 *
 * Both branches show a message that would pass any filter in use today: on
 * topic, grammatical, no banned word. The difference is whether it was written
 * for this group, which is the thing a keyword list cannot see and the reason
 * there is an agent here at all.
 */
function MessageCard({ step, branch }: { step: Step; branch: Branch }) {
  const written = step >= 2;
  const text =
    branch === "genuine"
      ? "transferFrom reverts on an HTS token even though the account is associated. Does the spender need associating too?"
      : "Great project! Really bullish on what you're building here. Our agency has grown 200+ communities - happy to share our deck.";

  return (
    <div
      style={{
        width: "100%",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-md)",
        background: "var(--ink-800)",
        padding: "12px 14px",
        minHeight: 78,
        position: "relative",
        overflow: "hidden",
        opacity: written ? 1 : 0.3,
        transition: "opacity 0.4s var(--ease)",
      }}
    >
      <p style={{ fontSize: "var(--t-xs)", lineHeight: 1.55, color: "var(--text)", margin: 0 }}>
        {written ? text : "…"}
      </p>

      {/* the read: a single pass over the text, not a loading spinner */}
      {step === 3 && (
        <>
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(90deg, transparent 0%, rgba(138,180,255,0.16) 50%, transparent 100%)",
              animation: "pail-scan 1.5s var(--ease) infinite",
            }}
          />
          <style>{`
            @keyframes pail-scan {
              0% { transform: translateX(-100%); }
              100% { transform: translateX(100%); }
            }
          `}</style>
        </>
      )}
    </div>
  );
}

function Judge({
  reading,
  decided,
  refunded,
}: {
  reading: boolean;
  decided: boolean;
  refunded: boolean;
}) {
  const label = decided
    ? refunded
      ? "ON_TOPIC_GENUINE"
      : "MASS_TEMPLATED"
    : reading
      ? "reading…"
      : "idle";
  const colour = decided
    ? refunded
      ? "var(--refund)"
      : "var(--forfeit)"
    : reading
      ? "var(--accent)"
      : "var(--text-faint)";

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        border: `1px solid ${decided || reading ? colour : "var(--line)"}`,
        borderRadius: 999,
        padding: "5px 12px",
        background: "var(--ink-800)",
        transition: "all 0.4s var(--ease)",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: colour,
          transition: "background 0.4s var(--ease)",
          animation: reading ? "pail-pulse 1.1s ease-in-out infinite" : "none",
        }}
      />
      <span className="mono" style={{ fontSize: "var(--t-xs)", color: colour }}>
        {label}
      </span>
      <style>{`
        @keyframes pail-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.25; }
        }
      `}</style>
    </div>
  );
}
