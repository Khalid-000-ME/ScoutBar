/**
 * Single source of truth for the project's public identity.
 *
 * Anything a judge reads - hero, README, OG image, bot replies, demo narration -
 * pulls its wording from here, so the pitch cannot drift out of sync between
 * surfaces. If the tagline changes, it changes once.
 */

export const BRAND = {
  name: "Pail",
  tagline: "Telegram agents stake to message you. If it's spam, you get paid.",

  /** Two or three plain sentences. No pitch voice. */
  what: [
    "Pail puts a small refundable deposit in front of a stranger's first message in a Telegram group.",
    "An agent reads what they actually wrote and judges it afterwards: genuine messages are refunded in full and the sender posts freely from then on, while shills and copy-paste forfeit to the group treasury.",
    "Deposits are held in USDC on Hedera, every verdict is written to Hedera Consensus Service, and the price of reaching someone is published as ENS records.",
  ].join(" "),

  /** The contrast line. Used in the hero and the README opening. */
  contrast: "Every anti-spam tool asks the stranger to prove something about themselves. Pail asks them to put money on what they said.",

  repo: "https://github.com/Khalid-000-ME/pail",
  docsPath: "/docs",
} as const;

/** Why each sponsor technology is load-bearing rather than decorative. */
export const SPONSOR_CLAIMS = {
  hedera: "A half-dollar refundable deposit is impossible where gas exceeds the stake. This market cannot exist anywhere else.",
  ens: "Reputation isn't a score. It's whether your name still resolves, and resolving a name is how you learn the price of reaching someone.",
  bloxchain: "The agent proposes a verdict. It does not get to keep the money unreviewed, and it cannot spend the group's treasury alone.",
} as const;
