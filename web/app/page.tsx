import { BRAND, SPONSOR_CLAIMS } from "@pail/shared";
import { Nav } from "@/components/Nav";
import { Reveal } from "@/components/Reveal";
import { CoreLoop } from "@/components/CoreLoop";
import { BigNumber, PainInbox } from "@/components/PainInbox";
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
export default function Home() {
  return (
    <>
      <Nav />
      <main>
        {/* ---------------------------------------------------- 1. hero -- */}
        <section className="beat" id="top">
          <div className="shell">
            <Reveal>
              <h1
                className="hero-face"
                style={{ fontSize: "var(--t-hero)", maxWidth: "15ch", marginBottom: "var(--s-5)" }}
              >
                Pail
              </h1>
            </Reveal>

            <Reveal delay={1}>
              <p
                style={{
                  fontSize: "var(--t-xl)",
                  lineHeight: 1.18,
                  letterSpacing: "-0.025em",
                  fontWeight: 700,
                  maxWidth: "26ch",
                  marginBottom: "var(--s-5)",
                }}
              >
                {BRAND.tagline}
              </p>
            </Reveal>

            <Reveal delay={2}>
              <p className="body" style={{ maxWidth: "52ch", marginBottom: "var(--s-6)" }}>
                A refundable deposit in front of a stranger&rsquo;s first message. An agent reads what they
                actually wrote and judges it afterwards, so real members pay nothing and spammers fund the
                group.
              </p>
            </Reveal>

            <Reveal delay={3}>
              <div style={{ display: "flex", gap: "var(--s-3)", flexWrap: "wrap", marginBottom: "var(--s-8)" }}>
                <a className="btn" href="#core">
                  See how it works
                </a>
                <a className="btn btn--ghost" href={BRAND.repo} target="_blank" rel="noreferrer">
                  Read the code
                </a>
              </div>
            </Reveal>

            <Reveal delay={4}>
              <SponsorRow />
            </Reveal>
          </div>
        </section>

        {/* ----------------------------------------------------- 2. pain -- */}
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
          <div className="shell">
            <Reveal>
              <p className="eyebrow">What Pail removes</p>
            </Reveal>

            <Reveal delay={1}>
              <ul
                style={{
                  listStyle: "none",
                  margin: "0 0 var(--s-7)",
                  padding: 0,
                  display: "grid",
                  gap: "var(--s-2)",
                }}
              >
                {[
                  ["The CAPTCHA", "tests whether you are a person"],
                  ["The allowlist", "tests whether someone already knows you"],
                  ["The keyword filter", "tests whether you used a banned word"],
                  ["The token gate", "tests whether you bought in"],
                ].map(([thing, test], index) => (
                  <li
                    key={thing}
                    className="reveal"
                    data-shown="true"
                    data-delay={Math.min(index + 1, 4)}
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "baseline",
                      gap: "var(--s-3)",
                      paddingBlock: "var(--s-3)",
                      borderBottom: "1px solid var(--line)",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "var(--t-lg)",
                        fontWeight: 700,
                        letterSpacing: "-0.02em",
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
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={2}>
              <p
                style={{
                  fontSize: "var(--t-xl)",
                  fontWeight: 700,
                  letterSpacing: "-0.025em",
                  lineHeight: 1.2,
                  maxWidth: "30ch",
                }}
              >
                We don&rsquo;t check whether you&rsquo;re human. We check whether you meant it.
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
          </div>
        </section>

        {/* -------------------------------------------------- 5. numbers -- */}
        <section className="beat" id="numbers">
          <div className="shell">
            <Reveal>
              <p className="eyebrow">Why it works as a business</p>
            </Reveal>
            <Reveal delay={1}>
              <h2 style={{ marginBottom: "var(--s-7)", maxWidth: "26ch" }}>
                The gate pays for itself out of the people it turns away.
              </h2>
            </Reveal>

            <div className="grid grid--4" style={{ gap: "var(--s-6)", marginBottom: "var(--s-7)" }}>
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
                note="Refunded in full on the first message, and never charged again."
              />
              <BigNumber
                value={1}
                label="times you ever stake"
                tone="refund"
                note="The deposit is an onboarding cost, not a per-message tax."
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
          <div className="shell">
            <Reveal>
              <p className="eyebrow">How it is built</p>
            </Reveal>
            <Reveal delay={1}>
              <h2 style={{ marginBottom: "var(--s-6)", maxWidth: "22ch" }}>
                Three parts, none of them decorative.
              </h2>
            </Reveal>

            <div className="grid grid--3">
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
                <Reveal key={item.title} delay={Math.min(index + 1, 4) as 1 | 2 | 3}>
                  <article className="card" style={{ height: "100%" }}>
                    <span className="card__icon">{item.icon}</span>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </article>
                </Reveal>
              ))}
            </div>

            <Reveal delay={3}>
              <p
                className="mono"
                style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", marginTop: "var(--s-6)" }}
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
        <section className="beat" id="try">
          <div className="shell" style={{ textAlign: "center" }}>
            <Reveal>
              <h2
                style={{
                  fontSize: "var(--t-xl)",
                  marginBottom: "var(--s-5)",
                  marginInline: "auto",
                  maxWidth: "26ch",
                }}
              >
                Your first message costs 50 cents. Come try to lose it.
              </h2>
            </Reveal>
            <Reveal delay={1}>
              <p className="body" style={{ marginInline: "auto", marginBottom: "var(--s-6)", maxWidth: "46ch" }}>
                Join the demo group, write whatever you like, and find out whether an agent thought you meant
                it. Testnet USDC, and there is a faucet.
              </p>
            </Reveal>
            <Reveal delay={2}>
              <div style={{ display: "flex", gap: "var(--s-3)", justifyContent: "center", flexWrap: "wrap" }}>
                <a className="btn" href="/g/demo.pail.eth">
                  Open the demo group
                </a>
                <a className="btn btn--ghost" href="/ledger">
                  See the ledger
                </a>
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
