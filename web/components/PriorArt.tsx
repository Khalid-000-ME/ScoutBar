"use client";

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
 *
 * It is a lettered board rather than a table because of how this page gets used.
 * A table of four rows by three columns asks a viewer to read twelve cells in no
 * particular order; a board asks them to look at four names and then at one
 * answer. Presenting it, you step A to D and talk over each one. Read alone, it
 * opens on A and the first thing anyone sees is already a complete argument.
 *
 * The semantics are tabs, which is what a master-detail board actually is: one
 * selected thing out of a set, with its panel beside it. That buys arrow-key
 * movement and the right announcement from a screen reader without inventing a
 * keyboard convention of our own.
 */

import { useRef, useState } from "react";
import { AsciiRule } from "./AsciiRule";

interface Entry {
  what: string;
  covers: string;
  gap: string;
  /** What it already was before anyone here thought about it. */
  since: string;
}

const ENTRIES: Entry[] = [
  {
    what: "CAPTCHAs and AI moderation bots",
    covers: "Join checks, and AI screening of what gets posted",
    gap: "Spamming still costs the spammer nothing. A blocked message is a message they did not pay for either, so the only limit on how many they send is how fast they can send them.",
    since: "In every large group already",
  },
  {
    what: "Telegram Star Messages",
    covers: "A native fee to message someone, refundable in private chats",
    gap: "The fee is a toll, not a judgment. Nothing reads what you wrote, so an expensive scam and an expensive good-faith question cost exactly the same.",
    since: "Telegram, native",
  },
  {
    what: "Pay-to-message apps",
    covers: "A payment to deter the cost-free blast",
    gap: "No refund that depends on the content of the message. Paying is the whole interaction, which prices out the stranger with a real question along with the spammer.",
    since: "Coin Chat and others",
  },
  {
    what: "Microsoft's contingent stamp",
    covers: "An unknown sender loses a deposit if the recipient disapproves",
    gap: "Email, and a human has to do the judging. The mechanism was right and the labour made it unshippable: someone has to read every message for the stamp to mean anything.",
    since: "Research, 2004",
  },
];

const LETTERS = ["A", "B", "C", "D"];

export function PriorArt() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  // Arrow keys move the selection and the focus together, which is what the
  // tabs pattern specifies and what anyone who has used one expects.
  const onKeyDown = (event: React.KeyboardEvent) => {
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1
      : event.key === "Home" ? -active
      : event.key === "End" ? ENTRIES.length - 1 - active
      : 0;
    if (delta === 0) return;
    event.preventDefault();
    const next = (active + delta + ENTRIES.length) % ENTRIES.length;
    setActive(next);
    tabs.current[next]?.focus();
  };

  const entry = ENTRIES[active] as Entry;

  return (
    <div>
      <div className="board">
        <div
          className="board__grid"
          role="tablist"
          aria-label="What already exists"
          aria-orientation="vertical"
          onKeyDown={onKeyDown}
        >
          {ENTRIES.map((item, index) => (
            <button
              key={item.what}
              ref={(node) => {
                tabs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`priorart-tab-${index}`}
              aria-selected={index === active}
              aria-controls="priorart-panel"
              // Only the selected tab is in the tab order; the arrow keys reach
              // the rest. Four stops in a row would be four things to tab past
              // for anyone trying to get to the next section.
              tabIndex={index === active ? 0 : -1}
              className={`board__cell${index === active ? " board__cell--active" : ""}`}
              onClick={() => setActive(index)}
            >
              <span className="board__letter">[{LETTERS[index]}]</span>
              <span className="board__name">{item.what}</span>
              <span className="board__since">{item.since}</span>
            </button>
          ))}
        </div>

        <div
          className="board__detail"
          role="tabpanel"
          id="priorart-panel"
          aria-labelledby={`priorart-tab-${active}`}
          tabIndex={0}
        >
          <p className="eyebrow eyebrow--path">
            <span>[{LETTERS[active]}]</span> What it covers
          </p>
          <p className="board__covers">{entry.covers}</p>

          <p className="eyebrow eyebrow--path" style={{ marginTop: "var(--s-5)" }}>
            <span>[{LETTERS[active]}]</span> What it leaves open
          </p>
          <p className="board__gap">{entry.gap}</p>
        </div>
      </div>

      <div style={{ margin: "var(--s-5) 0" }}>
        <AsciiRule />
      </div>

      {/* The one claim, stated once, in the narrowest form that is true. */}
      <div className="claim">
        <p className="eyebrow claim__label">What is new here</p>
        <p className="claim__body">
          A deposit that is <strong>judged on what you wrote</strong>, refunded{" "}
          <strong>automatically</strong>, by an agent whose every verdict and whose own running
          costs are <strong>published where you can audit them</strong>.
        </p>
        <p className="claim__foot">
          Not paid messaging, which exists. Not AI moderation, which exists.
        </p>
      </div>
    </div>
  );
}
