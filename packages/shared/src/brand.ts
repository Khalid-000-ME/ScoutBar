/**
 * Single source of truth for the project's public identity.
 *
 * Anything a reader sees - hero, README, OG image, the outbound offer, the demo
 * narration - pulls its wording from here, so the pitch cannot drift out of sync
 * between surfaces. If the line changes, it changes once.
 */

export const BRAND = {
  name: "Scout Bar",
  tagline: "It prices promo deals by what a customer will cost. Hedera + ENS.",

  /** The line the whole product is organised around. */
  thesis:
    "It doesn't tell you how many followers they have. It tells you what a customer will cost.",

  /** Two or three plain sentences. No pitch voice. */
  what: [
    "You tell Scout Bar what you sell, who should see it, and what one customer is worth to you.",
    "It finds small creators in that niche, judges how much of each audience is actually yours, works out the most it can pay before the deal stops making money, and then negotiates with forty of them at once.",
    "It comes back with prices, projected conversions and a cost per conversion. You approve the ones you want; nothing is paid until the post exists.",
  ].join(" "),

  /** The contrast line. Used in the hero and the README opening. */
  contrast:
    "Every other tool quotes you reach: 47,000 followers, $400, CPM $8.50. Scout Bar quotes you $70, twenty-four signups, $2.92 each - and shows its working for the twenty-four.",

  /** Published, both sides see it, no markup on the creator's fee. */
  commissionBps: 1500,

  repo: "https://github.com/Khalid-000-ME/pail",
  docsPath: "/docs",
} as const;

/** Why each sponsor technology is load-bearing rather than decorative. */
export const SPONSOR_CLAIMS = {
  bloxchain:
    "Review-before-settle is not a safety feature bolted on the side; it is the product. The agent runs forty negotiations and the business does twelve approvals. Committing to a deal is held for a human at any size, and negotiating above the ceiling is blocked outright - a rule the agent cannot talk itself out of.",
  hedera:
    "Deals are $20 to $200 and commissions $3 to $30. A thirty-cent settlement fee destroys those unit economics. This business is arithmetically impossible anywhere that charges more than a cent to move money.",
  hcs:
    "The valuable field is the timestamp on the projection. Anyone can claim a conversion rate after the campaign; only an unforgeable consensus timestamp proves the quote predated the outcome.",
  ens:
    "A creator's rate card and payout address belong to the creator, not to a platform's database. The subname is the record: resolving it is reading the terms and the price band.",
} as const;
