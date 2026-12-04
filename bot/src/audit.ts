import { shouldBan, type GroupPolicy, type Membership } from "@pail/shared";
import { judge, renderGroupPolicy, type Ledger, type SelfRegulator } from "@pail/agent";
import type { Store } from "./store.js";
import type { ChatActions } from "./pipeline.js";

/**
 * Reading a cleared member's later posts.
 *
 * The obvious attack on a deposit gate is to buy your way past it honestly. Ask
 * one real question, get the $0.50 back, and you now hold an unlimited licence
 * to shill in a group that believes it has been filtered. A gate that only ever
 * looks at the first message is not a filter, it is a one-time toll with extra
 * steps.
 *
 * So clearance is revocable. Three things make that fair rather than punitive:
 *
 *   1. No money is ever taken retroactively. A settled refund is final - that is
 *      what makes the deposit safe to pay in the first place. The only thing an
 *      audit can take away is the free pass, and the worst outcome is that the
 *      next post needs a fresh deposit.
 *   2. The post is never held. A cleared member posts in real time; the audit
 *      happens afterwards, out of their way. Reinstating the hold would undo the
 *      thing they paid for.
 *   3. One bad call does not cost membership. A single off-topic message is
 *      noise, and the model is not perfect; it takes STRIKE_LIMIT of them. The
 *      exception is deception and impersonation, where one is already one too
 *      many and the sender is removed outright.
 *
 * Audits cost the agent money and earn it nothing - there is no stake attached
 * to a member's post to take a fee from. That is a real line in the ledger and
 * it is recorded as one, because the profitability claim is only worth something
 * if the unpaid work is in it too.
 */

/** Posts after clearing that are read no matter what. */
export const PROBATION_POSTS = 3;

/** Forfeit-worthy audits, after probation, that send a member back to the gate. */
export const STRIKE_LIMIT = 2;

export interface AuditDeps {
  store: Store;
  ledger: Ledger;
  regulator: SelfRegulator;
  chat: ChatActions;
  /** Share of post-probation messages to read, 0 to 1. */
  auditRate: number;
  /** Injectable so tests are deterministic. */
  random?: () => number;
}

export type AuditResult =
  | { action: "skipped" }
  | { action: "cleared" }
  | { action: "strike"; strikes: number }
  | { action: "revoked" }
  | { action: "banned" };

/**
 * Decide whether this post gets read.
 *
 * Every post during probation, then a sample. Sampling rather than reading
 * everything is a cost decision and an honest one: at $0.0097 a judgment, a
 * chatty group would otherwise cost more to audit than it ever earns in
 * forfeits. A sampled audit still works, because the shiller does not know which
 * message is the one being read.
 */
export function shouldAudit(
  membership: Membership,
  auditRate: number,
  random: () => number = Math.random,
): boolean {
  if (membership.state !== "member") return false;
  if (membership.postsSinceCleared < PROBATION_POSTS) return true;
  if (auditRate <= 0) return false;
  if (auditRate >= 1) return true;
  return random() < auditRate;
}

export async function auditMemberPost(
  deps: AuditDeps,
  input: {
    membership: Membership;
    group: GroupPolicy;
    text: string;
    senderLabel: string;
    messageId: number;
  },
): Promise<AuditResult> {
  const { membership, group, text } = input;
  const random = deps.random ?? Math.random;

  const posts = membership.postsSinceCleared + 1;
  const now = new Date().toISOString();

  if (!shouldAudit(membership, deps.auditRate, random)) {
    // Still count the post. Probation is measured in posts made, not in posts
    // read, or a member could walk out of probation while being sampled past.
    await deps.store.upsertMembership({ ...membership, postsSinceCleared: posts, updatedAt: now });
    return { action: "skipped" };
  }

  const outcome = await judge({
    policyBlock: renderGroupPolicy(group),
    message: { subject: null, body: text, senderLabel: input.senderLabel },
    strictMode: deps.regulator.strictMode,
  });

  await deps.ledger.recordCost({
    ref: `audit:${group.chatId}:${input.messageId}`,
    amountMinor: outcome.costMinor,
    category: "audit",
    model: outcome.model,
    inputTokens: outcome.kind === "verdict" ? outcome.usage.inputTokens : null,
    outputTokens: outcome.kind === "verdict" ? outcome.usage.outputTokens : null,
    cachedTokens: outcome.kind === "verdict" ? outcome.usage.cachedInputTokens : null,
  });

  // A refusal is not a strike. The agent declining to judge says nothing about
  // the member, and treating silence as guilt is exactly the failure mode a
  // deposit gate is supposed to avoid.
  if (outcome.kind === "refusal" || outcome.verdict === "refund") {
    await deps.store.upsertMembership({ ...membership, postsSinceCleared: posts, updatedAt: now });
    return outcome.kind === "refusal" ? { action: "skipped" } : { action: "cleared" };
  }

  if (shouldBan(outcome.reasonCode)) {
    await deps.chat.ban(group.chatId, membership.tgUserId);
    await deps.store.upsertMembership({
      ...membership,
      state: "banned",
      postsSinceCleared: posts,
      strikes: membership.strikes + 1,
      clearedAt: null,
      updatedAt: now,
    });
    await deps.chat.notify(
      membership.tgUserId,
      [
        `You have been removed from ${group.title}.`,
        "",
        outcome.reasonText,
        "",
        "Your earlier deposit was refunded and stays refunded. This is about what you posted afterwards.",
      ].join("\n"),
    );
    return { action: "banned" };
  }

  const strikes = membership.strikes + 1;

  if (strikes < STRIKE_LIMIT) {
    await deps.store.upsertMembership({
      ...membership,
      postsSinceCleared: posts,
      strikes,
      updatedAt: now,
    });
    await deps.chat.notify(
      membership.tgUserId,
      [
        `A warning about your post in ${group.title}.`,
        "",
        outcome.reasonText,
        "",
        `Nothing has happened to your money and your post is still up. One more like it and your next post in this group will need a deposit again.`,
      ].join("\n"),
    );
    return { action: "strike", strikes };
  }

  // Back to the gate. Not banned, not fined - they simply stop being someone the
  // group has already vouched for, and the next thing they post is staked like
  // anyone else's first message.
  await deps.store.upsertMembership({
    ...membership,
    state: "restricted",
    postsSinceCleared: 0,
    strikes: 0,
    clearedAt: null,
    escrowId: null,
    messageId: null,
    firstPostMessageId: null,
    firstPostText: null,
    updatedAt: now,
  });

  await deps.chat.notify(
    membership.tgUserId,
    [
      `Your clearance in ${group.title} has been withdrawn.`,
      "",
      outcome.reasonText,
      "",
      "Your earlier deposit stays refunded - nothing has been taken. Your next post in this group needs a deposit again, and a genuine one gets it back the same way the first did.",
    ].join("\n"),
  );

  return { action: "revoked" };
}
