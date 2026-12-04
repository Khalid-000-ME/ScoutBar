/**
 * Agreement run against the labelled fixtures.
 *
 * This is the only test that spends money, so it is a script rather than part of
 * `npm test`. Two things it checks that matter more than the headline number:
 *
 *   - zero false positives on DECEPTIVE and IMPERSONATION, because those two
 *     codes get a member removed from the group, not merely kept out. A wrong
 *     call there is the most expensive mistake the agent can make.
 *   - that the cache is actually working. The policy block is identical across
 *     every fixture in a run, so from the second call onwards
 *     cache_read_input_tokens must be non-zero. If it is zero the prompt has a
 *     silent invalidator, and the cost line in the README is wrong.
 *
 * Run: npm run judge:fixtures -w @pail/agent
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { fromMinor, type GroupPolicy, type Verdict } from "@pail/shared";
import { judge } from "../judge.js";
import { renderGroupPolicy } from "../prompt.js";

interface Fixture {
  id: string;
  expect: Verdict;
  senderLabel: string;
  body: string;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(path.join(here, "../fixtures/messages.json"), "utf8")) as {
  group: GroupPolicy;
  fixtures: Fixture[];
};

/** Codes that remove a member rather than merely keep them out. */
const BAN_CODES = new Set(["DECEPTIVE", "IMPERSONATION"]);

const AGREEMENT_BAR = 0.9;

async function main(): Promise<void> {
  const policyBlock = renderGroupPolicy(data.group);

  let agreed = 0;
  let falseBans = 0;
  let cachedAfterFirst = 0;
  let totalCostMinor = 0n;
  const notes: string[] = [];

  for (const [index, fixture] of data.fixtures.entries()) {
    const outcome = await judge({
      policyBlock,
      message: { subject: null, body: fixture.body, senderLabel: fixture.senderLabel },
    });

    totalCostMinor += outcome.costMinor;

    if (outcome.kind === "refusal") {
      notes.push(`${fixture.id}: declined to judge (${outcome.category ?? "no category"})`);
      console.log(`${fixture.id}  declined`);
      continue;
    }

    if (index > 0 && outcome.usage.cachedInputTokens > 0) cachedAfterFirst += 1;

    const match = outcome.verdict === fixture.expect;
    if (match) {
      agreed += 1;
    } else {
      notes.push(
        `${fixture.id}: expected ${fixture.expect}, got ${outcome.verdict} (${outcome.reasonCode}) - "${outcome.reasonText}"`,
      );
    }

    // A ban-grade code on a message labelled genuine is the failure that costs
    // a real person their place in a group.
    if (fixture.expect === "refund" && BAN_CODES.has(outcome.reasonCode)) {
      falseBans += 1;
      notes.push(`${fixture.id}: FALSE BAN - ${outcome.reasonCode} on a genuine message`);
    }

    const flag = match ? "ok  " : "MISS";
    const conf = outcome.confidence.toFixed(2);
    console.log(
      `${fixture.id}  ${flag}  ${outcome.verdict.padEnd(7)} ${outcome.reasonCode.padEnd(19)} conf=${conf}`,
    );
  }

  const total = data.fixtures.length;
  const agreement = agreed / total;

  console.log("\n-----");
  console.log(`agreement        ${agreed}/${total} (${(agreement * 100).toFixed(0)}%)`);
  console.log(`false bans       ${falseBans}`);
  console.log(`cache hits       ${cachedAfterFirst}/${total - 1} after the first call`);
  console.log(`total cost       ${fromMinor(totalCostMinor)} USD`);
  console.log(`per message      ${fromMinor(totalCostMinor / BigInt(total))} USD`);
  if (notes.length > 0) console.log(`\n${notes.join("\n")}`);

  let failed = false;
  if (agreement < AGREEMENT_BAR) {
    console.error(`\nFAIL: agreement ${(agreement * 100).toFixed(0)}% is below the 90% bar.`);
    failed = true;
  }
  if (falseBans > 0) {
    console.error(`FAIL: ${falseBans} false ban-grade verdict(s). This must be zero.`);
    failed = true;
  }
  if (cachedAfterFirst === 0) {
    console.error("FAIL: no cache reads. The prompt prefix is being invalidated between calls.");
    failed = true;
  }
  process.exitCode = failed ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
