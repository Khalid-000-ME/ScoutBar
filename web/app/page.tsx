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
 *   2  the quote     what every other tool tells you, and why none of it helps
 *   3  the working   the three numbers of one real deal, with the arithmetic
 *   4  the ceiling   the animation: brief, ceiling, settle or walk away
 *   5  the floor     forty negotiations at once, three of them ending in nothing
 *   6  prior art     what already exists, named, and the one part that does not
 *   7  limits        what it does not claim
 *   8  economics     what a campaign costs and what it earns
 *   9  built with    the three technologies, and what each one is load-bearing for
 *  10  proof         addresses, topics, the ledger - all clickable
 *  11  the offer     what it costs to point it at your own product
 *
 * Scrolling advances exactly one beat, so the page can be talked over without
 * anything half-visible on screen.
 */
/** The beats, in order, for the right-edge index. */
const RAIL = [
  { id: "top", label: "SCOUT" },
  { id: "quote", label: "THE QUOTE" },
  { id: "working", label: "THE WORKING" },
  { id: "core", label: "THE CEILING" },
  { id: "floor", label: "THE FLOOR" },
  { id: "priorart", label: "PRIOR ART" },
  { id: "limits", label: "LIMITS" },
  { id: "numbers", label: "ECONOMICS" },
  { id: "how", label: "BUILT WITH" },
  { id: "proof", label: "PROOF" },
  { id: "try", label: "THE OFFER" },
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
              <h1
                className="hero-face"
                style={{ fontSize: "var(--t-hero)", lineHeight: 0.9, marginBottom: "var(--s-5)" }}
              >
                Scout
              </h1>
            </Reveal>

            <Reveal delay={1}>
              <p
                className="display"
                style={{ fontSize: "var(--t-xl)", maxWidth: "26ch", marginBottom: "var(--s-8)" }}
              >
                It doesn&rsquo;t tell you how many followers they have. It tells you what a customer
                will cost.
              </p>
            </Reveal>

            <Reveal delay={2}>
              <div className="hero-bottom">
                <p className="body" style={{ color: "var(--text-dim)", margin: 0 }}>
                  Tell it what you sell and what one customer is worth. It finds small creators in
                  your niche, works out the most it can pay before the deal stops making money, and
                  negotiates with forty of them at once. You approve what you like. Nothing is paid
                  until the post exists.
                </p>

                <div style={{ display: "flex", gap: "var(--s-3)", flexWrap: "wrap" }}>
                  <a className="btn btn--lg" href="/slate">
                    See a real slate
                  </a>
                  <a
                    className="btn btn--lg btn--ghost"
                    href={BRAND.repo}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Read the code
                  </a>
                </div>

                <SponsorRow />
              </div>
            </Reveal>
          </div>
        </section>

        {/* --------------------------------------------------- 2. quote -- */}
        {/*
          The contrast, as two quotes side by side. This is the single beat the
          whole pitch is organised around, so it comes before any mechanism: a
          reader who gets only this far has still got the argument.
        */}
        <section className="beat beat--textured" id="quote">
          <AsciiField opacity={0.22} cell={11} turbulence={0.2} scrim />
          <div className="bleed" style={{ position: "relative", zIndex: 1 }}>
            <Reveal>
              <p className="eyebrow--path">
                The quote<span>/</span>what you get told
              </p>
            </Reveal>
            <Reveal delay={1}>
              <h2 className="plate plate--xl" style={{ marginBottom: "var(--s-7)", maxWidth: "20ch" }}>
                Nobody quotes you a customer.
              </h2>
            </Reveal>

            <Reveal delay={2}>
              <div className="rows">
                {[
                  [
                    "01",
                    "Every marketplace",
                    "47,000 followers · $400 · CPM $8.50",
                    "Three numbers about the creator. None of them about your business, because nobody asked what a customer is worth to you.",
                  ],
                  [
                    "02",
                    "Every agency",
                    "“We'll get you a good rate”",
                    "Good against what? A rate is only good relative to what the post is worth, and that figure was never computed.",
                  ],
                  [
                    "03",
                    "Every media kit",
                    "Engagement rate 4.2% · Reach 12k",
                    "A rate, not a quantity, and not of people who want your product. 4.2% of the wrong audience is zero.",
                  ],
                  [
                    "04",
                    "Scout",
                    "$70 · 24 signups · $2.92 each",
                    "And the working for the 24, timestamped before the campaign ran, so it can be checked rather than argued about afterwards.",
                  ],
                ].map(([index, who, says, why], i) => (
                  <div className="row row--index" key={who}>
                    <span className="row__index">{index}</span>
                    <span
                      style={{
                        fontSize: "var(--t-lg)",
                        fontWeight: 500,
                        letterSpacing: "-0.014em",
                        color: i === 3 ? "var(--text)" : "var(--text-faint)",
                      }}
                    >
                      {who}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: "var(--t-xs)",
                        color: i === 3 ? "var(--refund)" : "var(--text-faint)",
                        // The three quotes nobody can act on are struck through;
                        // the fourth is the only line on the strip that is a
                        // price for a thing the reader actually buys.
                        textDecoration: i === 3 ? "none" : "line-through",
                        textDecorationColor: "var(--forfeit)",
                        textDecorationThickness: "2px",
                      }}
                    >
                      {says}
                    </span>
                    <span style={{ fontSize: "var(--t-sm)", color: "var(--text-dim)", lineHeight: 1.5 }}>
                      {why}
                    </span>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delay={3}>
              <p
                className="display"
                style={{ fontSize: "var(--t-xl)", maxWidth: "26ch", marginTop: "var(--s-7)" }}
              >
                A cost per customer is the only number you already know how to act on.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------- 3. working -- */}
        <section className="beat" id="working">
          <div className="shell">
            <Reveal>
              <p className="eyebrow">One deal, worked through</p>
            </Reveal>
            <Reveal delay={1}>
              <h2 style={{ marginBottom: "var(--s-7)", maxWidth: "22ch" }}>
                Six thousand followers. Two hundred and ten buyers.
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
                Five days cannot prove a conversion rate, and we are not going to pretend otherwise.
                What the consensus timestamp proves is that the projection was written before the
                campaign ran - so it can be checked against what actually happened, instead of being
                argued about afterwards.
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
                A ceiling computed before the first message, enforced outside the model.
              </h2>
            </Reveal>
            <Reveal delay={2}>
              <p className="body" style={{ marginBottom: "var(--s-6)", maxWidth: "58ch" }}>
                An agent that negotiates can be talked into a higher number. This one cannot: the
                ceiling comes out of your brief&rsquo;s own arithmetic, and the escrow contract
                reverts on any approval above it - including one you make yourself.
              </p>
            </Reveal>
            <Reveal delay={2}>
              <CoreLoop />
            </Reveal>

            {/*
              The same mechanism as a spec strip. The loop above shows how it
              moves; this says what the rules actually are, in the form someone
              reads once and can repeat afterwards. Every value here is short on
              purpose - a strip stops being a strip the moment one of them wraps.
            */}
            <Reveal delay={3}>
              <div className="stats" style={{ marginTop: "var(--s-6)" }}>
                {[
                  { label: "Priced from", value: "Your economics", note: "Not the creator's rate card." },
                  { label: "Commission", value: "15% flat", note: "Published. No markup on their fee." },
                  { label: "Approval", value: "Always yours", note: "At any size. No threshold." },
                  { label: "Paid when", value: "The post exists", note: "Never before. No advances." },
                  { label: "If nobody delivers", value: "Refunded", note: "Price and fee. Anyone can trigger it." },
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

        {/* ---------------------------------------------------- 5. floor -- */}
        <section className="beat" id="floor">
          <div className="shell">
            <div className="grid grid--2" style={{ alignItems: "center", gap: "var(--s-7)" }}>
              <div>
                <Reveal>
                  <p className="eyebrow">The floor</p>
                </Reveal>
                <Reveal delay={1}>
                  <h2 style={{ marginBottom: "var(--s-5)", maxWidth: "20ch" }}>
                    Forty negotiations, running at once.
                  </h2>
                </Reveal>
                <Reveal delay={2}>
                  <p className="body" style={{ marginBottom: "var(--s-4)" }}>
                    A person does three of these a day. The arithmetic only works at forty, because
                    the deals are $20 to $200 and the commission on one of them does not pay for an
                    afternoon of anybody&rsquo;s time.
                  </p>
                </Reveal>
                <Reveal delay={3}>
                  <p className="body" style={{ color: "var(--text)" }}>
                    Six turns each, hard. A no is permanent, on this campaign and every later one.
                    And when somebody holds above the ceiling, the agent says so and stops.
                  </p>
                </Reveal>
              </div>

              <Reveal delay={2}>
                <PainInbox />
              </Reveal>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ 6. prior art -- */}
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

        {/* --------------------------------------------------- 7. limits -- */}
        <section className="beat" id="limits">
          <div className="bleed">
            {/*
              The limits, on the page rather than in the Q&A.
              A judge finds these in two minutes anyway. Finding them listed by
              us reads as rigour; finding them after a slide that implied the
              problem was solved reads as a pitch that was hiding something.
            */}
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-6)" }}>
                <div>
                  <p className="eyebrow eyebrow--path">
                    <span>[07]</span> What it does not do
                  </p>
                  <h2 className="plate plate--lg">We don&rsquo;t claim three things.</h2>
                </div>
                <p
                  className="mono"
                  style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.7 }}
                >
                  Each of these is a real edge, stated here rather than found later.
                </p>
              </div>
            </Reveal>

            <Reveal delay={1}>
              <div className="cells cells--3">
                {[
                  [
                    "The conversion rate",
                    "It is a projection, not a measurement.",
                    "Nobody can prove a conversion rate in five days. What is provable is that the agent wrote the projection before the campaign ran, and the consensus timestamp is there so you can hold it to that rather than take our word for it.",
                  ],
                  [
                    "Posting",
                    "It never posts for anyone.",
                    "Scout negotiates, escrows and verifies. The creator writes their own post in their own words and publishes it themselves, and the deliverable is hashed as fetched so a later edit is visible.",
                  ],
                  [
                    "The deal after this one",
                    "There isn't one.",
                    "One post, one price, one settlement. No retainer, no forward rights, no claim on anything the creator does later. A creator who deals with Scout once owes it nothing afterwards.",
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

        {/* -------------------------------------------------- 8. numbers -- */}
        {/* The one light section. Every surface and text colour on the page is
            a variable, so inverting five of them turns the whole beat and every
            component in it, and the page stops reading as one long slab. */}
        <section className="beat invert" id="numbers">
          <div className="bleed">
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-7)" }}>
                <h2 className="plate plate--lg" style={{ maxWidth: "22ch" }}>
                  It earns on the first campaign, with no capital at risk.
                </h2>
                <p className="body" style={{ color: "var(--text-dim)" }}>
                  An agent that cannot cover its own inference is a demo. These are the four numbers
                  that decide whether it is a business.
                </p>
              </div>
            </Reveal>

            <div className="cells cells--4" style={{ marginBottom: "var(--s-6)" }}>
              <BigNumber
                value={43}
                prefix="$"
                decimals={0}
                label="to run one campaign"
                note="4,000 candidates on the cheap model with the rubric cached, 60 on Opus 5.5, and 40 negotiations. Hedera fees under fifty cents of it."
              />
              <BigNumber
                value={15}
                suffix="%"
                decimals={0}
                label="commission, flat"
                note="Of approved deal value, published to both sides, and capped as a constant in the contract so it cannot quietly rise."
              />
              <BigNumber
                value={167}
                prefix="$"
                decimals={0}
                label="net on a $1,400 campaign"
                tone="refund"
                note="Twenty creators at about $70 each. Positive on every campaign, because the business's money funds the deals and sits in escrow until a post is verified."
              />
              <BigNumber
                value={24}
                prefix="$"
                decimals={0}
                label="to run the second campaign"
                tone="refund"
                note="In the same niche. Discovery and assessment are the fixed cost and they are reusable, so only the negotiations are left - which is also how the floor book compounds."
              />
            </div>

            <Reveal delay={2}>
              <p className="body" style={{ color: "var(--text)", maxWidth: "56ch" }}>
                A $70 deal and a $10.50 commission are destroyed by a thirty-cent settlement fee.
                That is not a detail about which chain we picked. It is the reason this business can
                exist at all.
              </p>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------ 9. mechanics -- */}
        <section className="beat" id="how">
          <div className="bleed">
            <Reveal>
              <div className="split" style={{ marginBottom: "var(--s-6)" }}>
                <h2 className="plate plate--lg" style={{ maxWidth: "20ch" }}>
                  Three parts. None decorative.
                </h2>
                <p
                  className="mono"
                  style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.6 }}
                >
                  Each one is load-bearing: remove it and a specific guarantee on this page stops
                  being true.
                </p>
              </div>
            </Reveal>

            {/* Ruled cells rather than three floating cards. The frame is what
                makes them read as one mechanism in three parts. Bloxchain comes
                first because review-before-settle is the product flow, not a
                safety feature bolted on the side of it. */}
            <div className="panels">
              {[
                {
                  title: "Bloxchain holds the approval",
                  body: SPONSOR_CLAIMS.bloxchain,
                  icon: <IconGavel />,
                },
                {
                  title: "Hedera makes the arithmetic possible",
                  body: SPONSOR_CLAIMS.hedera,
                  icon: <IconVault />,
                },
                {
                  title: "ENS publishes the rate card",
                  body: SPONSOR_CLAIMS.ens,
                  icon: <IconName />,
                },
              ].map((item, index) => (
                <div
                  key={item.title}
                  className="reveal"
                  data-shown="true"
                  data-delay={Math.min(index + 1, 4)}
                >
                  <span className="panel__num">{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="panel__title">{item.title}</h3>
                  <p className="panel__body">{item.body}</p>
                </div>
              ))}
            </div>

            <Reveal delay={3}>
              <p
                className="mono"
                style={{
                  fontSize: "var(--t-xs)",
                  color: "var(--text-faint)",
                  marginTop: "var(--s-5)",
                  maxWidth: "70ch",
                }}
              >
                {SPONSOR_CLAIMS.hcs}
              </p>
            </Reveal>
          </div>
        </section>

        {/* --------------------------------------------------- 10. proof -- */}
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

        {/* ---------------------------------------------------- 11. offer -- */}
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
                    <span>[11]</span> The offer
                  </p>
                  <h2 className="plate plate--xl">
                    Tell it what you built.
                    <br />
                    It&rsquo;ll tell you what a customer costs.
                  </h2>
                </div>

                <div className="close__side">
                  <p className="close__note">
                    One campaign, $150 flat. It finds small creators in your niche, negotiates with
                    forty of them, and comes back with prices and a projected cost per signup. You
                    approve what you like, and nothing is paid until the post exists.
                  </p>
                  <div className="close__actions">
                    <a className="btn" href="/slate">
                      See a real slate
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
                  { label: "Costs you", value: "$150", note: "One campaign, flat." },
                  { label: "Plus", value: "15% of deals", note: "Only on the ones you approve." },
                  { label: "You decide", value: "Every deal", note: "Line by line, on the slate." },
                  { label: "You pay a creator", value: "After the post", note: "Escrowed until it exists." },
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
