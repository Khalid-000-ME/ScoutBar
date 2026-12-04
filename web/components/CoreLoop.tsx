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
 * It is drawn as a schematic rather than as three cards. Sharp boxes on a ruled
 * grid, mono labels, and the connectors set as literal runs of box-drawing
 * characters that colour and reverse with the money. A card with a soft corner
 * and a drop shadow says "interface"; this says "diagram", and a diagram is what
 * someone is trying to read when they stop at this part of the page.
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

  const replay = useCallback((next: Branch) => {
    setBranch(next);
    setStep(0);
    setPaused(false);
  }, []);

  const refunded = branch === "genuine";
  const outcome = step >= 4;

  return (
    <div ref={ref} className="loop">
      {/* ------------------------------------------------------- ticker -- */}
      {/*
        The five steps as ticks, the current one inverted. Same device as the
        rail down the side of the page, for the same reason: it says how long
        this is and how far through it you are, which matters most to someone
        who joined the recording halfway.
      */}
      <div className="loop__ticker">
        {STEPS.map((item, index) => (
          <button
            key={item.label}
            type="button"
            className={`loop__tick${index === step ? " loop__tick--active" : ""}${
              index < step ? " loop__tick--done" : ""
            }`}
            onClick={() => {
              setStep(index as Step);
              setPaused(true);
            }}
            aria-current={index === step ? "step" : undefined}
          >
            <span className="loop__tick-num">{String(index + 1).padStart(2, "0")}</span>
            <span className="loop__tick-label">{item.label}</span>
          </button>
        ))}
      </div>

      {/* -------------------------------------------------------- stage -- */}
      <div className="loop__stage">
        <Node
          title="Stranger"
          sub={step === 0 ? "muted" : outcome && refunded ? "cleared for good" : "staked"}
          tone={outcome ? (refunded ? "refund" : "neutral") : "neutral"}
          amount={
            step === 0
              ? null
              : outcome && refunded
                ? { value: "+0.50", tone: "refund" }
                : { value: "−0.50", tone: "accent" }
          }
        />

        {/* The deposit going in - and, on a refund, coming back. */}
        <Wire lit={step >= 1} tone={outcome && refunded ? "refund" : "accent"} reverse={outcome && refunded} />

        <div className="loop__middle">
          <MessageCard step={step} branch={branch} />
          <Judge reading={step === 3} decided={outcome} refunded={refunded} />
        </div>

        {/* What reaches the group: the post on a refund, the money on a forfeit. */}
        <Wire lit={outcome} tone={outcome && !refunded ? "forfeit" : "accent"} />

        <Node
          title="The group"
          sub={outcome ? (refunded ? "post appears" : "post never appears") : "waiting"}
          tone={outcome ? (refunded ? "refund" : "forfeit") : "neutral"}
          amount={outcome && !refunded ? { value: "+0.50", tone: "forfeit" } : null}
          alignEnd
        />
      </div>

      {/* ------------------------------------------------------ outcome -- */}
      {/*
        The resolved frame inverts the whole strip. It is the frame the pitch
        spends longest on and the one that has to survive a projector, so it is
        the single strongest statement the page's palette can make rather than
        a tinted badge.
      */}
      <div
        className={`loop__outcome${outcome ? " loop__outcome--settled" : ""}${
          outcome && !refunded ? " loop__outcome--forfeit" : ""
        }`}
        aria-live="polite"
      >
        {outcome ? (
          <>
            <span className="loop__verdict-word">
              {refunded ? "Refunded in full" : "Forfeited to the group"}
            </span>
            <p className="loop__outcome-note">
              {refunded
                ? "Every cent back, and they never pay to post here again."
                : "The group keeps the deposit. The agent that judged it cannot touch that money."}
            </p>
          </>
        ) : (
          <p className="loop__caption mono">{STEPS[step]?.caption}</p>
        )}
      </div>

      {/* ----------------------------------------------------- controls -- */}
      <div className="loop__controls">
        <div className="loop__branches">
          <span className="loop__controls-label mono">Branch</span>
          <button
            type="button"
            className={`loop__branch${refunded ? " loop__branch--on" : ""}`}
            onClick={() => replay("genuine")}
            aria-pressed={refunded}
          >
            They meant it
          </button>
          <button
            type="button"
            className={`loop__branch${!refunded ? " loop__branch--on" : ""}`}
            onClick={() => replay("spam")}
            aria-pressed={!refunded}
          >
            They were working a script
          </button>
        </div>

        <button
          type="button"
          className="loop__branch"
          onClick={() => setPaused((value) => !value)}
          aria-pressed={paused}
        >
          {paused ? "Resume" : "Hold"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ parts - */

/**
 * The line between two boxes, set as characters rather than drawn.
 *
 * It is not decoration: it is the direction the money is moving. Dim means
 * nothing has happened on this leg yet. The accent means the deposit is on its
 * way forward. Green and pointing back at the sender is the refund; red and
 * pointing on at the group is the forfeit. The arrowhead moves to the other end
 * of the run, so the frame the pitch spends longest on reads correctly with the
 * sound off and in a screenshot.
 */
function Wire({
  lit,
  tone,
  reverse = false,
}: {
  lit: boolean;
  tone: "accent" | "refund" | "forfeit";
  reverse?: boolean;
}) {
  const run = "────";
  return (
    <span
      aria-hidden="true"
      className={`loop__wire${lit ? " loop__wire--lit" : ""}`}
      style={{ color: lit ? `var(--${tone})` : "var(--line-strong)" }}
    >
      {reverse ? `◀${run}` : `${run}▶`}
    </span>
  );
}

function Node({
  title,
  sub,
  tone,
  amount,
  alignEnd = false,
}: {
  title: string;
  sub: string;
  tone: "neutral" | "refund" | "forfeit";
  amount: { value: string; tone: "accent" | "refund" | "forfeit" } | null;
  alignEnd?: boolean;
}) {
  return (
    <div
      className={`loop__node${alignEnd ? " loop__node--end" : ""}${
        tone !== "neutral" ? ` loop__node--${tone}` : ""
      }`}
    >
      <span className="loop__node-title">{title}</span>
      <span className="loop__node-sub mono">{sub}</span>
      <span
        className="loop__node-amount mono"
        style={{
          color: amount ? `var(--${amount.tone})` : undefined,
          opacity: amount ? 1 : 0,
        }}
      >
        {amount?.value ?? " 0.00"}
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
    <div className={`loop__msg${step === 3 ? " loop__msg--reading" : ""}`}>
      <span className="loop__msg-head mono">{written ? "message.txt" : "awaiting input"}</span>
      <p className="loop__msg-body">{written ? text : "…"}</p>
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
      ? "READING"
      : "IDLE";
  const tone = decided ? (refunded ? "refund" : "forfeit") : reading ? "accent" : null;

  return (
    <div
      className={`loop__judge${tone ? " loop__judge--on" : ""}${reading ? " loop__judge--reading" : ""}`}
      style={tone ? { color: `var(--${tone})`, borderColor: `var(--${tone})` } : undefined}
    >
      <span className="loop__judge-label mono">agent</span>
      <span className="loop__judge-value mono">{label}</span>
    </div>
  );
}
