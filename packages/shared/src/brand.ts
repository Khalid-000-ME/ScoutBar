/**
 * Single source of truth for the project's public identity.
 *
 * Anything a reader sees - hero, README, OG image, the outbound offer, the demo
 * narration - pulls its wording from here, so the pitch cannot drift out of sync
 * between surfaces. If the line changes, it changes once.
 */

export const BRAND = {
  name: "Scout",
  tagline: "An agent that buys options on obscurity. Hedera + ENS.",

  /** The line the whole product is organised around. */
  thesis: "It pays people who are nobody. It gets paid by the ones who become somebody.",

  /** Two or three plain sentences. No pitch voice. */
  what: [
    "Scout screens thousands of very small creators and works out which ones will still be doing this in a year.",
    "Where it believes someone will keep going, it opens a Backer Note: a few dollars a month, paid for as long as they stay active, in exchange for a permanent credit delivered immediately and the right to match any future sponsorship offer.",
    "It funds itself by reselling placements to advertisers today, so the long bet costs nothing to hold.",
  ].join(" "),

  /** The contrast line. Used in the hero and the README opening. */
  contrast:
    "Every tool that looks at creators ranks them by how big they already are. Scout only asks whether they will still be here next year.",

  repo: "https://github.com/Khalid-000-ME/pail",
  docsPath: "/docs",
} as const;

/** Why each sponsor technology is load-bearing rather than decorative. */
export const SPONSOR_CLAIMS = {
  hedera:
    "A five-dollar monthly stream and a sixty-dollar placement sale are destroyed by a thirty-cent fee. This business is arithmetically impossible where settlement costs more than a cent.",
  hcs: "The valuable field in this product is the date. Anyone can claim they spotted someone early; only an unforgeable consensus timestamp proves it.",
  ens: "A right nobody can verify is a right nobody will buy. The subname is the asset: resolving it is reading the contract and checking the date.",
  bloxchain:
    "The agent signs multi-year commitments with strangers and assigns rights to third parties. Those are exactly the two actions a human should see before they execute.",
} as const;
