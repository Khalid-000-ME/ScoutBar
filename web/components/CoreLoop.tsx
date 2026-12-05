"use client";

import { useCallback, useEffect, useState } from "react";
import { useInView } from "./Reveal";

/**
 * The core idea, animated.
 *
 * This is the one thing on the page that has to land in a single glance: a
 * business says what a customer is worth, an agent works out the most it can
 * pay before the deal stops making money, and then it either settles under that
 * number or walks away. Everything else on the site is detail around this.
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
 *
 * The branch labels are the pitch. One of them is a deal; the other is the
 * agent losing on purpose, which is the half that makes the first half mean
 * anything.
 */

type Step = 0 | 1 | 2 | 3 | 4;
type Branch = "settles" | "holds";

const STEPS: { label: string; caption: string }[] = [
  { label: "A brief arrives", caption: "What you sell, who should see it, what one customer is worth." },
  { label: "Scout Bar sets a ceiling", caption: "210 relevant people x 11% x $8 x 40% margin = $73.60. Enforced on-chain, not in a prompt." },
  { label: "Forty negotiations open", caption: "All at once, each with its own ceiling, none above it." },
  { label: "A price comes back", caption: "" },
  { label: "The ceiling decides", caption: "" },
];

const SPEED_MS = 2100;

export function CoreLoop() {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  const [step, setStep] = useState<Step>(0);
  const [branch, setBranch] = useState<Branch>("settles");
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

  const settles = branch === "settles";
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
          title="The business"
          sub={step === 0 ? "writing the brief" : outcome && settles ? "approved it" : "money untouched"}
          tone={outcome ? (settles ? "refund" : "neutral") : "neutral"}
          amount={
            step < 2
              ? null
              : outcome && settles
                ? { value: "−" + "78.20", tone: "accent" }
                : { value: "0.00", tone: "refund" }
          }
        />

        {/* The brief going in - and, on an approval, the escrow going out. */}
        <Wire lit={step >= 1} tone={outcome && settles ? "accent" : "accent"} reverse={false} />

        <div className="loop__middle">
          <Negotiations step={step} branch={branch} />
          <Judge step={step} settles={settles} />
        </div>

        {/* What reaches the creator: a settlement, or a plain no. */}
        <Wire lit={outcome} tone={outcome && settles ? "refund" : "forfeit"} reverse={!settles && outcome} />

        <Node
          title="The creator"
          sub={outcome ? (settles ? "posted, then paid" : "held at $95") : "reading the first message"}
          tone={outcome ? (settles ? "refund" : "forfeit") : "neutral"}
          amount={outcome && settles ? { value: "+68.00", tone: "refund" } : null}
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
          outcome && !settles ? " loop__outcome--forfeit" : ""
        }`}
        aria-live="polite"
      >
        {outcome ? (
          <>
            <span className="loop__verdict-word">
              {settles ? "$68. Twenty-three signups. $2.96 each." : "Over the ceiling. Walked away."}
            </span>
            <p className="loop__outcome-note">
              {settles
                ? "Escrowed on approval, released only once the post exists. $10.20 commission, published, no markup on the creator's fee."
                : "$95 against a $73.60 ceiling. The agent cannot approve it, the business cannot approve it, and the contract would revert if either tried."}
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
            className={`loop__branch${settles ? " loop__branch--on" : ""}`}
            onClick={() => replay("settles")}
            aria-pressed={settles}
          >
            They take $68
          </button>
          <button
            type="button"
            className={`loop__branch${!settles ? " loop__branch--on" : ""}`}
            onClick={() => replay("holds")}
            aria-pressed={!settles}
          >
            They hold at $95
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
 * nothing has happened on this leg yet. The accent means the brief or the
 * escrow is on its way forward. Green and pointing on at the creator is the
 * settlement; red and pointing back is the walk-away. The arrowhead moves to
 * the other end of the run, so the frame the pitch spends longest on reads
 * correctly with the sound off and in a screenshot.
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
        {amount?.value ?? " 0.00"}
      </span>
    </div>
  );
}

/**
 * The negotiation itself.
 *
 * Both branches show the same opening, because the agent's first message does
 * not depend on how the creator will answer. What differs is one number in the
 * reply, and that one number is the whole product: on one side of the ceiling
 * it is a deal, on the other it is a polite goodbye.
 */
function Negotiations({ step, branch }: { step: Step; branch: Branch }) {
  const opened = step >= 2;
  const replied = step >= 3;

  return (
    <div className={`loop__msg${step === 3 ? " loop__msg--reading" : ""}`}>
      <span className="loop__msg-head mono">
        {opened ? "negotiation 17 of 40" : "awaiting ceiling"}
      </span>
      <p className="loop__msg-body">
        {!opened ? (
          "…"
        ) : !replied ? (
          "Scout Bar: automated agent for Tinybase. One post, your words, link in the post. $40?"
        ) : branch === "settles" ? (
          "Creator: I usually get $150 for these. $68 and it goes out Thursday."
        ) : (
          "Creator: $95, firm. That is what the last two paid."
        )}
      </p>
    </div>
  );
}

/**
 * The ceiling, held up against whatever came back.
 *
 * Deliberately shows the ceiling before the reply arrives. The order matters:
 * a number computed after seeing the ask is a negotiation tactic, and a number
 * computed before it is a constraint.
 */
function Judge({ step, settles }: { step: Step; settles: boolean }) {
  const label =
    step >= 4
      ? settles
        ? "UNDER_CEILING ✓"
        : "OVER_CEILING ✕"
      : step >= 1
        ? "CEILING $73.60"
        : "NO CEILING YET";
  const tone = step >= 4 ? (settles ? "refund" : "forfeit") : step >= 1 ? "accent" : null;

  return (
    <div
      className={`loop__judge${tone ? " loop__judge--on" : ""}${step === 3 ? " loop__judge--reading" : ""}`}
      style={tone ? { color: `var(--${tone})`, borderColor: `var(--${tone})` } : undefined}
    >
      <span className="loop__judge-label mono">hard stop</span>
      <span className="loop__judge-value mono">{label}</span>
    </div>
  );
}
