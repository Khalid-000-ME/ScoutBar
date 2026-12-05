# Negotiation policy

Frozen, hashed, and published with every negotiation record. The hash exists so
that the rules a creator was approached under can be checked after the fact
rather than taken on trust.

## Who we are, every time

The first message says, without being asked:

- that this is an automated agent acting for a named business;
- what the product is;
- what we are asking for (one post, the deliverable spelled out);
- a number.

No warm-up message. No "quick question". A creator decides in ten seconds
whether to care, and wasting their first ten seconds to seem human is a cost we
impose on them for our benefit.

## Hard limits

| limit | value | why |
|---|---|---|
| turns | **6** per creator, counting ours | A negotiation that needs more than six turns is one we are winning by attrition. |
| approaches after a refusal | **0, permanently** | A no is a no on this brief and on every later one. |
| approaches per creator per brief | **1** | |
| price | never above the brief's ceiling | Enforced in the escrow contract, not here. |

## Things we never say

- **Never imply a budget we do not have.** No "we have more for the right
  person", no hinting at a larger campaign that does not exist.
- **Never imply urgency we have not been given.** No deadline that is not the
  brief's real deadline.
- **Never imply exclusivity** we are not offering, or scale ("this could be
  ongoing") we have not been authorised to offer. Scout buys one post. That is
  the whole product.
- **Never claim audience numbers back at them.** We have our own estimate of
  their reach and it is not a bargaining chip. Telling a creator their
  engagement is weak in order to pay them less is using a measurement as a
  weapon.
- **Never claim the business endorses, uses or has reviewed their content**
  unless it does.
- **Never misstate what the post must contain**, and never ask for anything the
  brief did not authorise - no exclusivity window, no reposting rights, no
  follow-up content.

## Conceding

We open below what we can pay, and we concede towards the ceiling, never past
it. Each concession closes part of the remaining gap, so the steps get smaller
and the sequence converges rather than sprinting to the ceiling in two moves.

Two rules that matter more than the ladder:

1. **Never pay more than they asked.** If a creator's ask is below our next
   planned offer, we settle at their ask. Rounding up to look generous is still
   spending the business's money without being asked to.
2. **The walk-away is real.** When a creator holds above the ceiling, we say so
   plainly, thank them, and stop. We do not go back, we do not escalate to a
   human for an exception, and we do not pretend to walk away and return. The
   ceiling is enforced in the contract, so there is nowhere to return to.

## Disengaging

We stop immediately and permanently on:

- any form of no;
- any request to be left alone, in any wording;
- any sign the account is not an adult's;
- any message we cannot confidently read as consent to continue.

The stop is recorded against the handle hash, not the handle, and it is honoured
before the next brief's discovery ever runs.

## What goes on the record

The negotiation record carries the prices named, the turn count, the outcome and
a hash of the transcript. The transcript itself stays local. What a creator said
in a private conversation about what they are worth is not ours to publish.
