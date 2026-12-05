import { BRAND, SPONSOR_CLAIMS } from "@scout/shared";
import { Nav } from "@/components/Nav";
import { SectionRail } from "@/components/SectionRail";
import { AsciiField } from "@/components/AsciiField";
import { Reveal } from "@/components/Reveal";
import { CoreLoop } from "@/components/CoreLoop";
import { BigNumber, PainInbox } from "@/components/PainInbox";
import { Scale } from "@/components/Scale";
import { PriorArt } from "@/components/PriorArt";
import { SponsorRow } from "@/components/SponsorRow";
import { ProofTable } from "@/components/ProofTable";
import { Footer } from "@/components/Footer";

/**
 * The landing page, built to be narrated.
 *
 * Each section is one screen and one point, in the order the pitch is made:
 *
 *   1  hero          what it is, in one line
 *   2  the pain      a group filling with strangers who want something
 *   3  the removal   what every existing tool checks, and why that fails
 *   4  the core      the animation: deposit, judgment, refund or forfeit
 *   5  the numbers   what it costs to run, and what a real member pays
 *   6  how it works  three steps, with the actual technology named
 *   7  proof         addresses, topics, the ledger - all clickable
 *   8  the dare      the open group
 *
 * Scrolling advances exactly one beat, so the page can be talked over without
 * anything half-visible on screen.
 */
/** The beats, in order, for the right-edge index. */
const RAIL = [
  { id: "top", label: "PAIL" },
  { id: "scale", label: "THE COST" },
  { id: "pain", label: "THE ROOM" },
  { id: "removal", label: "REMOVED" },
  { id: "core", label: "MECHANISM" },
  { id: "priorart", label: "PRIOR ART" },
  { id: "limits", label: "LIMITS" },
  { id: "numbers", label: "ECONOMICS" },
  { id: "how", label: "BUILT WITH" },
  { id: "proof", label: "PROOF" },
  { id: "try", label: "TRY IT" },
];

export default function Home() {
  return (
    <>
      <Nav />
      <SectionRail sections={RAIL} />
      <main>
        {/* ---------------------------------------------------- 1. hero -- */}
        {/*
          The ASCII field sits behind the hero, not over it. It is the snow
          country gradient rendered as glyphs from the ramp, so the page opens
          on the texture the whole palette is cut from - and then the texture
          fades out downward, handing the screen to the words.
        */}
        <section className="beat beat--textured" id="top">
          <AsciiField opacity={0.62} cell={13} turbulence={0.26} scrim />

          {/*
            Title block over a ruled bottom bar, rather than one centred column.
            The bar is three columns on a shared baseline - what it is, what to
            do, what it is built on - so the fold carries the whole pitch and
            the eye has somewhere to travel instead of reading straight down.
          */}
          <div className="bleed" style={{ position: "relative", zIndex: 1, width: "100%" }}>
            <Reveal>
              <h1 className="hero-face" style={{ fontSize: "var(--t-hero)", lineHeight: 0.9, marginBottom: "var(--s-5)" }}>
                Pail
              </h1>
            </Reveal>

            <Reveal delay={1}>
              <p className="display" style={{ fontSize: "var(--t-xl)", maxWidth: "22ch", marginBottom: "var(--s-8)" }}>
                {BRAND.tagline}
              </p>
            </Reveal>

            <Reveal delay={2}>
              <div className="hero-bottom">
                <p className="body" style={{ color: "var(--text-dim)", margin: 0 }}>
                  A refundable deposit in front of a stranger&rsquo;s first message. An agent reads
                  what they actually wrote and judges it afterwards, so real members pay nothing and
                  spammers fund the group.
                </p>

                <div style={{ display: "flex", gap: "var(--s-3)", flexWrap: "wrap" }}>
                  <a className="btn btn--lg" href="#core">
                    See how it works
                  </a>
                  <a className="btn btn--lg btn--ghost" href={BRAND.repo} target="_blank" rel="noreferrer">
                    Read the code
                  </a>
                </div>

                <SponsorRow />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ---------------------------------------------------- 2. scale -- */}
        <section className="beat beat--textured" id="scale">
          <AsciiField opacity={0.22} cell={11} turbulence={0.2} scrim />
          <div className="shell" style={{ position: "relative", zIndex: 1 }}>
            <Reveal>
              <p className="eyebrow--path">
                The cost today<span>/</span>three numbers
              </p>
            </Reveal>
            <Reveal delay={1}>
              <h2 className="plate plate--xl" style={{ marginBottom: "var(--s-7)", maxWidth: "18ch" }}>
                Spam has never paid better.
              </h2>
            </Reveal>

            <Reveal delay={2}>
              <Scale />
            </Reveal>

            <Reveal delay={3}>
              <p
                className="body"
                style={{ marginTop: "var(--s-7)", color: "var(--text)", maxWidth: "58ch" }}
              >
                Those figures cover crypto scams everywhere, not Telegram groups specifically. We
                could not find a credible number for how much of this starts in a group chat, so we
                are not going to invent one. What we can show you is what it looks like.
              </p>
            </Reveal>
          </div>
        </section>

        <section className="beat" id="pain">
          <div className="shell">
            <div className="grid grid--2" style={{ alignItems: "center", gap: "var(--s-7)" }}>
              <div>
                <Reveal>
                  <p className="eyebrow">The problem</p>
                </Reveal>
                <Reveal delay={1}>
                  <h2 style={{ marginBottom: "var(--s-5)", maxWidth: "20ch" }}>
                    Open Telegram. Count the strangers who want something.
                  </h2>
                </Reveal>
                <Reveal delay={2}>
                  <p className="body" style={{ marginBottom: "var(--s-4)" }}>
                    Every one of them got past the CAPTCHA, because they are people, or because a person was
                    paid two cents to tap it. They got past the keyword filter, because they know the words.
                    They got past the token gate, because they bought in.
                  </p>
                </Reveal>
                <Reveal delay={3}>
                  <p className="body" style={{ color: "var(--text)" }}>
                    Nothing in that list ever asked the only question that matters: did you write this for us?
                  </p>
                </Reveal>
              </div>

              <Reveal delay={2}>
                <PainInbox />
              </Reveal>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------- 3. removal -- */}
        <section className="beat" id="removal">
          <div className="bleed">
            {/* Heading and its qualifier share a baseline instead of stacking,
                and the four removals become ruled records rather than bullets.
                Same words, read as a register. */}
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-7)" }}>
                <h2 className="plate plate--lg" style={{ maxWidth: "20ch" }}>
                  We don&rsquo;t check if you&rsquo;re human.
                </h2>
                <p className="body" style={{ color: "var(--text-dim)" }}>
                  Every tool below asks the stranger to prove something about themselves. Pail asks
                  them to put money on what they said.
                </p>
              </div>
            </Reveal>

            <Reveal delay={1}>
              <div className="rows">
                {[
                  ["01", "The CAPTCHA", "tests whether you are a person", "A person was paid two cents to tap it."],
                  ["02", "The allowlist", "tests whether someone already knows you", "The legitimate stranger is exactly who it blocks."],
                  ["03", "The keyword filter", "tests whether you used a banned word", "They know the words. They wrote the list too."],
                  ["04", "The token gate", "tests whether you bought in", "A funded scammer passes it before you do."],
                ].map(([index, thing, test, why]) => (
                  <div className="row row--index" key={thing}>
                    <span className="row__index">{index}</span>
                    <span
                      style={{
                        fontSize: "var(--t-lg)",
                        fontWeight: 500,
                        letterSpacing: "-0.014em",
                        textDecoration: "line-through",
                        textDecorationColor: "var(--forfeit)",
                        textDecorationThickness: "2px",
                        color: "var(--text-faint)",
                      }}
                    >
                      {thing}
                    </span>
                    <span className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)" }}>
                      {test}
                    </span>
                    <span style={{ fontSize: "var(--t-sm)", color: "var(--text-dim)", lineHeight: 1.5 }}>
                      {why}
                    </span>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delay={2}>
              <p
                className="display"
                style={{ fontSize: "var(--t-xl)", maxWidth: "24ch", marginTop: "var(--s-7)" }}
              >
                We check whether you meant it.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ----------------------------------------------------- 4. core -- */}
        <section className="beat" id="core">
          <div className="shell">
            <Reveal>
              <p className="eyebrow">The mechanism</p>
            </Reveal>
            <Reveal delay={1}>
              <h2 style={{ marginBottom: "var(--s-3)", maxWidth: "24ch" }}>
                A deposit, judged after the fact, on what you wrote.
              </h2>
            </Reveal>
            <Reveal delay={2}>
              <p className="body" style={{ marginBottom: "var(--s-6)", maxWidth: "58ch" }}>
                A toll charges everyone, which blocks the legitimate stranger too. A deposit judged afterwards
                charges only the people who earned it.
              </p>
            </Reveal>
            <Reveal delay={2}>
              <CoreLoop />
            </Reveal>

            {/*
              The same mechanism as a spec strip. The loop above shows how it
              moves; this says what the numbers actually are, in the form someone
              reads once and can repeat afterwards. Every value here is short on
              purpose - a strip stops being a strip the moment one of them wraps.
            */}
            <Reveal delay={3}>
              <div className="stats" style={{ marginTop: "var(--s-6)" }}>
                {[
                  { label: "Charged on", value: "First message", note: "Once, not per message." },
                  { label: "Deposit", value: "$0.50 USDC", note: "Set by the group, not by us." },
                  { label: "Judged on", value: "What you wrote", note: "Afterwards, not on the way in." },
                  { label: "Refund", value: "Automatic", note: "No appeal to file to get it." },
                  { label: "If nobody judges", value: "Returned", note: "Anyone can trigger the expiry." },
                ].map((item) => (
                  <div key={item.label} className="stat">
                    <span className="stat__label">{item.label}</span>
                    <span className="stat__value">{item.value}</span>
                    <span className="stat__note">{item.note}</span>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------ 5. prior art -- */}
        <section className="beat" id="priorart">
          <div className="shell">
            <Reveal>
              <p className="eyebrow">Has nobody done this?</p>
            </Reveal>
            <Reveal delay={1}>
              <h2 style={{ marginBottom: "var(--s-6)", maxWidth: "24ch" }}>
                Most of it exists. One part does not.
              </h2>
            </Reveal>
            <Reveal delay={2}>
              <PriorArt />
            </Reveal>

          </div>
        </section>

        {/* --------------------------------------------------- 6. limits -- */}
        <section className="beat" id="limits">
          <div className="bleed">
            {/*
              The limits, on the page rather than in the Q&A.
              A judge finds these in two minutes anyway. Finding them listed by
              us reads as rigour; finding them after a slide that implied the
              problem was solved reads as a pitch that was hiding something.

              Three cells rather than a bulleted column: an admission set in the
              same frame as every other claim on the page reads as part of the
              argument, which it is. Indented under a rule it reads as a
              footnote someone hoped would be skipped.
            */}
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-6)" }}>
                <div>
                  <p className="eyebrow eyebrow--path">
                    <span>[07]</span> What it does not do
                  </p>
                  <h2 className="plate plate--lg">We don&rsquo;t claim three things.</h2>
                </div>
                <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.7 }}>
                  Each of these is a real edge, stated here rather than found later.
                </p>
              </div>
            </Reveal>

            <Reveal delay={1}>
              <div className="cells cells--3">
                {[
                  [
                    "Direct messages",
                    "It does not stop them.",
                    "Someone can join, read, and DM your members privately without ever posting. Pail gates the room, not the inbox - and the fake-admin DM is the single most common Telegram scam there is.",
                  ],
                  [
                    "The agent",
                    "It is not infallible.",
                    "It is accountable instead. Every verdict is published, the refund rate is published, a forfeit can be appealed, and a judgment the agent will not make returns the deposit rather than keeping it.",
                  ],
                  [
                    "A funded attacker",
                    "It does not stop one alone.",
                    "At $0.50 a message, a well-capitalised operation can pay to post - and then keep paying, because a cleared account is still read. What it ends is cost-free spam, which is most of it.",
                  ],
                ].map(([label, title, body]) => (
                  <div key={label} className="limit">
                    <span className="limit__label mono">{label}</span>
                    <h3 className="limit__title">{title}</h3>
                    <p className="limit__body">{body}</p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* -------------------------------------------------- 7. numbers -- */}
        {/* The one light section. Every surface and text colour on the page is
            a variable, so inverting five of them turns the whole beat and every
            component in it, and the page stops reading as one long slab. */}
        <section className="beat invert" id="numbers">
          <div className="bleed">
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-7)" }}>
                <h2 className="plate plate--lg" style={{ maxWidth: "22ch" }}>
                  It pays for itself out of the people it turns away.
                </h2>
                <p className="body" style={{ color: "var(--text-dim)" }}>
                  An agent that cannot cover its own inference is a demo. These are the four numbers
                  that decide whether it is a business.
                </p>
              </div>
            </Reveal>

            <div className="cells cells--4" style={{ marginBottom: "var(--s-6)" }}>
              <BigNumber
                value={0.0097}
                prefix="$"
                decimals={4}
                label="to judge one message"
                note="Claude Opus 5.5, about 1,480 tokens in and 190 out, plus consensus and gas."
              />
              <BigNumber
                value={2.2}
                suffix="%"
                decimals={1}
                label="break-even forfeit rate"
                note="Above this, the gate is profitable. A farmed group runs far above it."
              />
              <BigNumber
                value={0}
                prefix="$"
                decimals={2}
                label="what a real member pays"
                tone="refund"
                note="Refunded in full on the first message, and not charged again for as long as they keep posting in good faith."
              />
              <BigNumber
                value={1}
                label="deposits a good member pays"
                tone="refund"
                note="The deposit is an onboarding cost, not a per-message tax. It comes back only once, because it is only ever charged once."
              />
            </div>

            <Reveal delay={2}>
              <p className="body" style={{ color: "var(--text)", maxWidth: "56ch" }}>
                A half-dollar refundable deposit is impossible on a chain where the fee costs more than the
                stake. That is not a detail about which chain we picked. It is the reason this market can
                exist at all.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------- 6. mechanics -- */}
        <section className="beat" id="how">
          <div className="bleed">
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-6)" }}>
                <h2 className="plate plate--lg" style={{ maxWidth: "20ch" }}>
                  Three parts. None decorative.
                </h2>
                <p className="mono" style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.6 }}>
                  Each one is load-bearing: remove it and a specific guarantee on this page stops
                  being true.
                </p>
              </div>
            </Reveal>

            {/* Ruled cells rather than three floating cards. The frame is what
                makes them read as one mechanism in three parts. */}
            <div className="panels">
              {[
                {
                  title: "Hedera holds the deposit",
                  body: SPONSOR_CLAIMS.hedera,
                  icon: <IconVault />,
                },
                {
                  title: "ENS publishes the price",
                  body: SPONSOR_CLAIMS.ens,
                  icon: <IconName />,
                },
                {
                  title: "Bloxchain reviews the agent",
                  body: SPONSOR_CLAIMS.bloxchain,
                  icon: <IconGavel />,
                },
              ].map((item, index) => (
                <div key={item.title} className="reveal" data-shown="true" data-delay={Math.min(index + 1, 4)}>
                  <span className="panel__num">{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="panel__title">{item.title}</h3>
                  <p className="panel__body">{item.body}</p>
                </div>
              ))}
            </div>

            <Reveal delay={3}>
              <p
                className="mono"
                style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", marginTop: "var(--s-5)", maxWidth: "70ch" }}
              >
                The verdict is an LLM call, deliberately. Two reasonable moderators can disagree about whether
                a message was written in good faith, which is the definition of a judgment call.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ---------------------------------------------------- 7. proof -- */}
        <section className="beat beat--loose" id="proof">
          <div className="shell">
            <Reveal>
              <p className="eyebrow">Verify it yourself</p>
            </Reveal>
            <Reveal delay={1}>
              <h2 style={{ marginBottom: "var(--s-6)", maxWidth: "24ch" }}>
                Every claim on this page has a transaction behind it.
              </h2>
            </Reveal>
            <Reveal delay={2}>
              <ProofTable />
            </Reveal>
          </div>
        </section>

        {/* ----------------------------------------------------- 8. dare -- */}
        {/*
          The close, inverted and full bleed. The page has argued in the dark
          for ten beats; the last thing on it is the one place a reader is being
          asked to do something, so it changes material entirely. There is no
          third option to weigh here, which is why it is a band and not a column.
        */}
        <section className="beat invert beat--close" id="try">
          <div className="bleed">
            <Reveal>
              <div className="close">
                <div className="close__lead">
                  <p className="eyebrow eyebrow--path">
                    <span>[11]</span> Try it
                  </p>
                  <h2 className="plate plate--xl">
                    Your first message costs 50&nbsp;cents.
                    <br />
                    Come try to lose it.
                  </h2>
                </div>

                <div className="close__side">
                  <p className="close__note">
                    Join the demo group, write whatever you like, and find out whether an agent thought
                    you meant it. Testnet USDC, and there is a faucet.
                  </p>
                  <div className="close__actions">
                    <a className="btn" href="/g/demo.pail.eth">
                      Open the demo group
                    </a>
                    <a className="btn btn--ghost" href="/ledger">
                      See the ledger
                    </a>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* The terms of the thing being clicked, on the same screen as the
                button. A reader deciding here should not have to scroll back. */}
            <Reveal delay={1}>
              <div className="stats close__stats">
                {[
                  { label: "Costs you", value: "$0.50", note: "Testnet USDC, refundable." },
                  { label: "You get it back if", value: "You meant it", note: "Judged on the message." },
                  { label: "Time to a verdict", value: "Under a minute", note: "Or it returns itself." },
                  { label: "Wallet", value: "Your own", note: "Approval is for exactly $0.50." },
                ].map((item) => (
                  <div key={item.label} className="stat">
                    <span className="stat__label">{item.label}</span>
                    <span className="stat__value">{item.value}</span>
                    <span className="stat__note">{item.note}</span>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

/* Lucide-style line icons: one set, one weight, one size. Never an emoji. */

function IconVault() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 8v1M12 15v1M8 12h1M15 12h1" />
    </svg>
  );
}

function IconName() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 7h16M4 12h10M4 17h7" />
      <circle cx="18.5" cy="15.5" r="3" />
    </svg>
  );
}

function IconGavel() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M3 21h10M5 17l6-6M8 4l6 6-3 3-6-6z" />
      <path d="M14 10l6 6-2 2-6-6" />
    </svg>
  );
}
