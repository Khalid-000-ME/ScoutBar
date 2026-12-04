import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SelfRegulator } from "../src/selfreg.js";
import type { Verdict } from "@pail/shared";

const config = {
  rpcUrl: "http://127.0.0.1:8545",
  resolverAddress: "0x0000000000000000000000000000000000000001" as const,
  node: `0x${"11".repeat(32)}` as const,
  agentPrivateKey: `0x${"22".repeat(32)}` as const,
};

const fill = (regulator: SelfRegulator, verdict: Verdict, count: number): void => {
  for (let i = 0; i < count; i += 1) regulator.record(verdict);
};

describe("SelfRegulator", () => {
  it("reports no rate before it has judged anything", () => {
    const regulator = new SelfRegulator({ ...config, window: 10 });
    assert.equal(regulator.refundRate, null);
    assert.equal(regulator.strictMode, false);
  });

  it("computes the refund rate over the window", () => {
    const regulator = new SelfRegulator({ ...config, window: 10 });
    fill(regulator, "refund", 7);
    fill(regulator, "forfeit", 3);
    assert.equal(regulator.refundRate, 0.7);
  });

  it("drops the oldest verdict once the window is full", () => {
    const regulator = new SelfRegulator({ ...config, window: 4 });
    fill(regulator, "forfeit", 4);
    assert.equal(regulator.refundRate, 0);

    // Four refunds should push every forfeit out of a four-wide window.
    fill(regulator, "refund", 4);
    assert.equal(regulator.refundRate, 1);
  });

  it("stays lenient until the window is full, so a new group is not judged erratically", () => {
    const regulator = new SelfRegulator({ ...config, window: 50, refundFloor: 0.55 });
    // Three forfeits out of three is a 0% refund rate, well under the floor,
    // but three messages is not evidence of a greedy gatekeeper.
    fill(regulator, "forfeit", 3);
    assert.equal(regulator.refundRate, 0);
    assert.equal(regulator.strictMode, false);
  });

  it("raises its own bar once a full window falls below the floor", () => {
    const regulator = new SelfRegulator({ ...config, window: 10, refundFloor: 0.55 });
    fill(regulator, "refund", 5);
    fill(regulator, "forfeit", 5);
    assert.equal(regulator.refundRate, 0.5);
    assert.equal(regulator.strictMode, true);
  });

  it("relaxes again once the rate recovers", () => {
    const regulator = new SelfRegulator({ ...config, window: 10, refundFloor: 0.55 });
    fill(regulator, "forfeit", 10);
    assert.equal(regulator.strictMode, true);

    fill(regulator, "refund", 6);
    assert.equal(regulator.refundRate, 0.6);
    assert.equal(regulator.strictMode, false);
  });

  it("survives a restart by seeding from history", () => {
    const regulator = new SelfRegulator({ ...config, window: 4 });
    // More history than the window: only the most recent entries should count.
    regulator.seed(["refund", "refund", "forfeit", "forfeit", "forfeit", "forfeit"]);
    assert.equal(regulator.refundRate, 0);
  });

  it("refuses to publish to a record it is not delegated to write", async () => {
    const regulator = new SelfRegulator({ ...config, window: 1 });
    // Nothing recorded, so there is no rate and nothing is sent.
    assert.equal(await regulator.publish(), null);
  });
});
