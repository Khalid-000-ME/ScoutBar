#!/usr/bin/env node
/**
 * Simulations against the live app and the live contract.
 *
 * Every step goes through the running app's own API (/api/live), so each one
 * is a real Hedera testnet transaction signed by the role the contract
 * requires, and each one appears on the app's Runs page as it happens.
 *
 *   npm run sim:deal                one deal, quote to settled, balances checked
 *   npm run sim:guards              calls the contract must refuse, then a clean finish
 *   npm run sim:campaign            three deals at different prices
 *   npm run sim:all                 all of the above
 *
 * Needs the app running (npm run dev) with web/.env.local configured.
 * SCOUT_URL overrides the app address (default http://localhost:3000).
 * Each settled deal moves price + 15% of testnet USDC out of the business
 * wallet; sim:all spends about 7.76 USDC. Top up at faucet.circle.com.
 */

const BASE = process.env.SCOUT_URL ?? "http://localhost:3000";
const CEILING = 1.5; // the ceiling the API quotes under, in dollars
const ok = (s) => console.log(`  \x1b[32m✓\x1b[0m ${s}`);
const bad = (s) => console.log(`  \x1b[31m✗\x1b[0m ${s}`);
let failures = 0;

async function call(action, body) {
  const res = await fetch(`${BASE}/api/live/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, ...(await res.json()) };
}

async function state(run) {
  const res = await fetch(`${BASE}/api/live/state?run=${encodeURIComponent(run)}`);
  return res.json();
}

const hashscan = (h) => `https://hashscan.io/testnet/transaction/${h}`;

/** A step that must succeed. */
async function must(action, ctx) {
  const r = await call(action, ctx);
  if (r.ok) ok(`${action.padEnd(8)} → ${r.state.state.padEnd(9)} ${hashscan(r.hash)}`);
  else {
    bad(`${action} failed: ${r.error}`);
    failures++;
  }
  return r;
}

/** A step the contract must refuse. */
async function refuse(action, ctx, why) {
  const r = await call(action, { ...ctx, expectFail: true });
  if (!r.ok) ok(`${action.padEnd(8)} refused (${why}): ${r.error}`);
  else {
    bad(`${action} was accepted but should have been refused (${why})`);
    failures++;
  }
  return r;
}

const newRun = (tag) => `sim-${tag}-${Date.now().toString(36)}`;

async function deal(price = Number(process.env.SIM_PRICE ?? 1), label) {
  const run = newRun("deal");
  const ctx = { run, price, label: label ?? `Simulated deal · $${price.toFixed(2)}`, campaign: "tinybase-dec" };
  console.log(`\n${ctx.label}  (${run})`);
  const before = await state(run);
  if (before.configured === false) throw new Error("The app has no chain configuration - see web/.env.local");

  for (const step of ["quote", "approve", "escrow", "deliver", "settle"]) {
    const r = await must(step, ctx);
    if (!r.ok) return;
  }

  const after = await state(run);
  const paid = BigInt(after.creatorHas) - BigInt(before.creatorHas);
  const want = BigInt(Math.round(price * 1e6));
  after.state === "settled" ? ok("deal is settled on chain") : (bad(`deal ended ${after.state}`), failures++);
  paid === want
    ? ok(`creator received exactly $${price.toFixed(2)} USDC`)
    : (bad(`creator received ${Number(paid) / 1e6}, expected ${price}`), failures++);
  BigInt(after.escrowHolds) === BigInt(before.escrowHolds)
    ? ok("escrow holds nothing extra afterwards")
    : (bad("escrow balance changed"), failures++);
}

async function guards() {
  const run = newRun("guards");
  const ctx = { run, campaign: "tinybase-dec", label: "Guards · what the contract refuses" };
  console.log(`\n${ctx.label}  (${run})`);

  await refuse("quote", { ...ctx, price: CEILING + 10 }, `price above the $${CEILING} ceiling`);
  await must("quote", { ...ctx, price: 0.5 });
  await refuse("escrow", ctx, "nothing escrows before the business approves");
  await refuse("settle", ctx, "no payout before a post is delivered");
  await must("approve", ctx);
  await must("escrow", ctx);
  await refuse("settle", ctx, "still no post");
  await must("deliver", ctx);
  await must("settle", ctx);
  await refuse("settle", ctx, "a deal cannot be paid twice");
}

async function campaign() {
  console.log("\nCampaign · three creators");
  for (const [price, who] of [
    [0.4, "@thebackendletter"],
    [0.5, "@selfhost_ada"],
    [0.6, "@ci_marco"],
  ]) {
    await deal(price, `Campaign deal · ${who} · $${price.toFixed(2)}`);
  }
}

const which = process.argv[2] ?? "all";
const plan = { deal: [deal], guards: [guards], campaign: [campaign], all: [deal, guards, campaign] }[which];
if (!plan) {
  console.error("usage: sim.mjs deal|guards|campaign|all");
  process.exit(2);
}

try {
  await fetch(BASE).catch(() => {
    throw new Error(`The app is not reachable at ${BASE}. Start it with npm run dev.`);
  });
  for (const f of plan) await f();
} catch (e) {
  console.error(`\n${e.message}`);
  process.exit(1);
}

console.log(failures === 0 ? "\n\x1b[32mAll checks passed.\x1b[0m See them in the app at /runs" : `\n\x1b[31m${failures} check(s) failed.\x1b[0m`);
process.exit(failures === 0 ? 0 : 1);
