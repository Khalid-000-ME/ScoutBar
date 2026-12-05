import { Shell } from "@/components/Shell";
import { Refresh } from "@/components/Refresh";
import { allRuns } from "@/lib/runs";
import { live, configured } from "@/lib/chain";

export const dynamic = "force-dynamic";

const EXPLORER = "https://hashscan.io/testnet";
const usdc = (minor?: string) => (minor ? `$${(Number(minor) / 1e6).toFixed(2)}` : "—");

/**
 * Every live run, newest first, refreshed every few seconds.
 *
 * Start `npm run sim:all` in a terminal and watch the steps land here, each
 * with its transaction on HashScan - or the contract's refusal, when the
 * script asked for something it must refuse.
 */
export default function Runs() {
  const runs = allRuns();
  const escrow = configured() ? live().escrow : null;

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">Runs</span>
        <div className="bar__actions">
          <Refresh every={3000} />
        </div>
      </div>
      <div className="pane__body">
        <div className="pane__pad runs">
          {escrow && (
            <p className="runs__contract mono">
              Escrow{" "}
              <a className="link-underline" href={`${EXPLORER}/contract/${escrow}`} target="_blank" rel="noreferrer">
                {escrow}
              </a>
            </p>
          )}

          {runs.length === 0 && (
            <div className="runs__empty">
              <h2>No runs yet.</h2>
              <p className="dim">In a terminal, with the app running:</p>
              <pre>npm run sim:all</pre>
            </div>
          )}

          {runs.map((r) => (
            <div className="run" key={r.run}>
              <div className="run__head">
                <div>
                  <b>{r.label ?? `Run ${r.run}`}</b>
                  <span className="mono dim">{r.run} · {new Date(r.startedAt).toLocaleString("en-GB")}</span>
                </div>
                <span className={`tag${r.state === "settled" ? " tag--good" : ""}`}>{r.state}</span>
              </div>
              <ol className="run__steps">
                {r.steps.map((s, i) => {
                  const refused = Boolean(s.error);
                  const ok = refused ? s.expectFail : true;
                  return (
                    <li key={i} className={ok ? "" : "is-bad"}>
                      <span className={`run__dot${refused ? (ok ? " is-refused" : " is-bad") : " is-ok"}`} />
                      <b>{s.action}</b>
                      <span className="dim">
                        {refused ? `${s.expectFail ? "refused as expected" : "failed"}: ${s.error}` : `→ ${s.state}`}
                      </span>
                      {s.hash ? (
                        <a className="mono link-underline" href={`${EXPLORER}/transaction/${s.hash}`} target="_blank" rel="noreferrer">
                          {s.hash.slice(0, 12)}…
                        </a>
                      ) : (
                        <span className="mono dim">no tx</span>
                      )}
                    </li>
                  );
                })}
              </ol>
              {r.state === "settled" && (
                <p className="run__foot mono dim">creator payout address now holds {usdc(r.creatorHas)} USDC</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
