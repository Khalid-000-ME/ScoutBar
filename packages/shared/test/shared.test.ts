import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  AGENT_WRITABLE_KEYS,
  CREATOR_WRITABLE_KEYS,
  PUBLISHED_SCHEMAS,
  REASON_CODES,
  SCOUT_KEYS,
  WRITE_ONCE_KEYS,
  assertDecisionConsistent,
  caip10,
  caip19Erc20,
  canWrite,
  decisionSchema,
  formatAmount,
  fromMinor,
  isPermanentDecline,
  noteSubname,
  toMinor,
  truncate,
  txUrl,
  verdictFor,
} from "../src/index.js";

const HASH = `0x${"ab".repeat(32)}` as const;

describe("money", () => {
  it("round-trips minor units without touching a float", () => {
    assert.equal(toMinor("5.00"), 5_000_000n);
    assert.equal(fromMinor(5_000_000n), "5.000000");
    assert.equal(formatAmount(5_000_000n), "5.00 USDC");
  });

  it("refuses an amount that would silently lose value", () => {
    assert.throws(() => toMinor("5.0000001"), /decimal places/);
  });

  it("formats a negative balance rather than losing the sign", () => {
    assert.equal(fromMinor(-1_500_000n), "-1.500000");
  });
});

describe("reason codes", () => {
  it("maps every code to exactly one verdict", () => {
    for (const code of REASON_CODES) {
      assert.ok(["back", "decline"].includes(verdictFor(code)), code);
    }
  });

  it("rejects a decision whose verdict and code disagree", () => {
    assert.throws(() => assertDecisionConsistent("back", "DECLINE_BURST_ONLY"), /cannot carry/);
    assert.doesNotThrow(() => assertDecisionConsistent("back", "BACK_SUSTAINED_RHYTHM"));
  });

  it("treats a timing decline as reconsiderable and an eligibility one as final", () => {
    // The whole point of ALREADY_PRICED is that it was a judgment about when,
    // so a later sweep must be free to look again.
    assert.equal(isPermanentDecline("DECLINE_ALREADY_PRICED"), false);
    assert.equal(isPermanentDecline("DECLINE_INELIGIBLE"), true);
    assert.equal(isPermanentDecline("DECLINE_INBOUND"), true);
  });
});

describe("the decision schema", () => {
  const base = {
    verdict: "back" as const,
    reason: "BACK_SUSTAINED_RHYTHM" as const,
    persistence: 71,
    ceiling: 62,
    rationale: "Eleven straight weeks on one subject, replies answered individually.",
    offer_stream_minor: "5000000",
    confidence: "medium" as const,
  };

  it("accepts a well-formed backing", () => {
    assert.doesNotThrow(() => decisionSchema.parse(base));
  });

  it("refuses a backing that carries a decline code", () => {
    assert.throws(() => decisionSchema.parse({ ...base, reason: "DECLINE_BURST_ONLY" }));
  });

  it("refuses a decline that carries an offer", () => {
    // A thin case is a decline, not a smaller number. If the model could shade
    // a weak backing into a reduced stream, the rubric's "declining is the
    // default" instruction would be unenforceable.
    assert.throws(() =>
      decisionSchema.parse({
        ...base,
        verdict: "decline",
        reason: "DECLINE_CEILING_LOW",
        offer_stream_minor: "1000000",
      }),
    );
  });

  it("refuses a backing with no stream", () => {
    assert.throws(() => decisionSchema.parse({ ...base, offer_stream_minor: "0" }));
  });

  it("refuses a rationale long enough to be a transcript", () => {
    assert.throws(() => decisionSchema.parse({ ...base, rationale: "x".repeat(401) }));
  });
});

describe("what may be published", () => {
  /**
   * The guarantee this file exists to defend: nothing written to a consensus
   * topic carries a plaintext handle, and nothing ties an audience size to a
   * judgment about somebody's future. Both records are permanent and public.
   *
   * Asserted against the schemas rather than against a sample, because a sample
   * only proves the one record you remembered to write.
   */
  const FORBIDDEN = ["handle", "username", "name", "followers", "url", "profile", "email"];

  /** The hashed form is the one field that is allowed to be about a candidate. */
  const ALLOWED = new Set(["handlehash"]);

  it("has no field on any published schema that could carry an identity", () => {
    for (const [topic, schema] of Object.entries(PUBLISHED_SCHEMAS)) {
      const variants = "options" in schema ? (schema.options as { shape: object }[]) : [schema as unknown as { shape: object }];
      for (const variant of variants) {
        for (const key of Object.keys(variant.shape)) {
          const lowered = key.toLowerCase();
          if (ALLOWED.has(lowered)) continue;
          for (const bad of FORBIDDEN) {
            assert.ok(
              !(lowered === bad || lowered.startsWith(bad)),
              `${topic} topic publishes "${key}", which can carry an identity`,
            );
          }
        }
      }
    }
  });

  it("covers every topic the agent writes to", () => {
    // A new topic added without being listed here is exactly how the guarantee
    // above quietly stops holding.
    assert.equal(Object.keys(PUBLISHED_SCHEMAS).length, 4);
  });

  it("strips a handle that is passed in anyway", () => {
    const parsed = PUBLISHED_SCHEMAS.attest.parse({
      v: 1,
      kind: "attest",
      handleHash: HASH,
      period: 3,
      activeWeeks: 9,
      postsInWindow: 14,
      active: true,
      ts: "2026-12-05T00:00:00.000Z",
      handle: "someone_real",
    } as never);
    assert.equal("handle" in parsed, false);
  });
});

describe("ENS", () => {
  it("lets nobody write the date, the price or the cap", () => {
    for (const key of WRITE_ONCE_KEYS) {
      for (const writer of ["creator", "agent", "owner"] as const) {
        assert.equal(canWrite(writer, key), false, `${writer} could write ${key}`);
      }
    }
  });

  it("gives the creator their own contact and payout, and nothing else", () => {
    assert.equal(canWrite("creator", SCOUT_KEYS.contact), true);
    assert.equal(canWrite("creator", SCOUT_KEYS.payout), true);
    assert.equal(canWrite("creator", SCOUT_KEYS.buyoutMinor), false);
  });

  it("gives the agent the two records that move with the right", () => {
    assert.deepEqual([...AGENT_WRITABLE_KEYS], [SCOUT_KEYS.refusal, SCOUT_KEYS.buyoutMinor]);
    assert.equal(canWrite("agent", SCOUT_KEYS.contact), false);
  });

  it("keeps the creator's and the agent's keys disjoint", () => {
    const overlap = CREATOR_WRITABLE_KEYS.filter((k) => (AGENT_WRITABLE_KEYS as readonly string[]).includes(k));
    assert.deepEqual(overlap, []);
  });

  it("labels a note by hash, never by handle", () => {
    assert.equal(noteSubname(HASH), "abababababababa.notes.scout.eth".replace("abababababababa", "ab".repeat(7)));
  });

  it("refuses to label a hash too short to be one", () => {
    assert.throws(() => noteSubname("0xdead"), /too short/);
  });
});

describe("links", () => {
  it("builds a HashScan transaction link for the right network", () => {
    assert.match(txUrl(296, "0.0.1234@1700000000.0"), /hashscan\.io\/testnet\/transaction/);
  });

  it("refuses to link a chain it does not know", () => {
    assert.throws(() => txUrl(99999, "0xabc"), /Unknown chain/);
  });

  it("writes CAIP identifiers lowercased", () => {
    assert.equal(caip10(296, "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), `eip155:296:0x${"a".repeat(40)}`);
    assert.match(caip19Erc20(296, `0x${"B".repeat(40)}`), /erc20:0x[b]{40}$/);
  });

  it("truncates for display without mangling something already short", () => {
    assert.equal(truncate("0x1234"), "0x1234");
    assert.match(truncate(`0x${"a".repeat(40)}`), /^0x1234|…/);
  });
});
