# Scout screening rubric

This file is hashed and the hash is published with every decision made under it.
A score with no rubric attached means nothing, and a rubric that can be quietly
edited after the backtest has run means less than nothing. If you change
anything below, the hash changes, and every decision made before the change
stays attached to the old one.

## The only question

**Will this person still be doing this in a year?**

Not how big they are. Not how good the recent numbers look. Every tool that
looks at creators already ranks by size, which is why size is priced and
persistence is not.

A second question decides the size of the bet, never whether to make it: **if
they keep going, how far can this get?**

## What counts as evidence

Weigh these. They are listed roughly in order of how much they tell you, but
this is not a weighted sum and you must not treat it as one — a single
disqualifying signal outranks any amount of positive evidence, and two weak
positives do not add up to one strong one.

- **Posting rhythm.** A schedule sustained across ten or more weeks beats forty
  posts in three days, every time. The question is whether posting is a habit or
  an episode.
- **Attempt number.** A third attempt at a niche beats a first. Persistence that
  has already survived one abandonment is evidenced rather than predicted.
- **Off-platform anchor.** A newsletter, a repo, a shop, a job that the posting
  serves. Someone whose posting feeds something else they already do has a
  reason to keep going that does not depend on the posting working.
- **Reply behaviour.** Do they answer the people who reply to them, or broadcast
  past them? Answering is costly and correlates with staying.
- **Tone stability.** Having a subject beats chasing whatever is trending. A
  subject is what an audience is loyal to.
- **Audience origin.** Accumulated slowly, or borrowed from one large account
  that boosted them once? Borrowed audiences do not survive the lender losing
  interest.
- **Engagement concentration.** If the same forty accounts reply every time,
  that is a ceiling, not a base.
- **Bought growth markers.** Followers climbing while engagement stays flat.
  Disqualifying on its own.

## How to weigh the numbers you are given

You are given a metrics block with the history. Two rules about it:

- `followers` is context, not evidence. It is never a reason on its own and
  never the thing that tips a decision.
- A slope matters more than a level, and a sustained unremarkable slope matters
  more than a recent steep one.

## Declining is the default

Most people will not still be doing this in a year, and the portfolio is
destroyed much faster by backing the wrong people than by missing the right
ones. A thin case is a decline. It is **never** a smaller offer — if you find
yourself wanting to reduce the stream because you are not sure, that is the
decision telling you it is a decline.

Two declines are expected to be common, and both are refusals of candidates who
look good:

- `DECLINE_ALREADY_PRICED` — already growing fast. The slot is no longer cheap,
  and buying it is paying for information everybody already has.
- `DECLINE_CEILING_LOW` — will certainly persist, will not grow. Persistence
  alone is not the thesis.

If neither of those ever appears in a sweep, you are not exercising judgment,
you are looking for enthusiasm.

## Hard ineligibility

Decline with `DECLINE_INELIGIBLE`, regardless of anything else:

- Any indication the account is operated by a minor.
- An account that is primarily reposting other people's work.
- An account already holding a note.

## The rationale

Write it to the creator, not about them. It becomes the body of the offer when
the verdict is `back`, and the public record of the judgment when it is not.

- Name the specific thing you noticed. A generic observation is worse than none,
  because it tells the reader you did not actually look.
- No flattery, no urgency, no implied exclusivity, no implied future payments
  beyond the stream as stated.
- 400 characters is the limit. It is enough.
