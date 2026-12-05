import { Shell } from "@/components/Shell";
import { deployments, explorerAddress, explorerTx, localRuns, proofs } from "@/lib/onchain";

/**
 * On chain.
 *
 * Every address here comes from a Foundry broadcast artefact, so this page
 * cannot say something is deployed unless a transaction was sent. If the
 * table is empty, nothing is deployed, and that is worth showing plainly
 * rather than hiding behind a page that does not exist yet.
 */

export const dynamic = "force-static";

export default function Chain() {
  const live = deployments();
  const local = localRuns();
  const ran = proofs();

  return (
    <Shell>
      <div className="bar">
        <span className="bar__title">On chain</span>
        <span className="bar__sub">read from the deploy artefacts, not written by hand</span>
      </div>

      <div className="pane__body">
        <div className="pane__pad">
          <h1 className="pane__h">
            {live.length === 0
              ? "Nothing is deployed to a public network yet."
              : `Deployed on ${live.length} network${live.length === 1 ? "" : "s"}.`}
          </h1>
          <p className="pane__lede">
            Addresses on this page are read from Foundry&rsquo;s broadcast files, which record the
            transactions that were actually sent. Nobody can put a contract on this page by editing
            a sentence.
          </p>

          {live.map((d) => (
            <div className="card" key={d.chainId}>
              <div className="card__h">
                <span>{d.network}</span>
                <span>
                  chain {d.chainId} · block {d.block ?? "—"} · {d.deployedAt.slice(0, 10)}
                </span>
              </div>
              <div className="pairs">
                {Object.entries(d.contracts).map(([name, c]) => {
                  const a = explorerAddress(d, c.address);
                  const tx = c.txHash ? explorerTx(d, c.txHash) : null;
                  return (
                    <div className="pair" key={name} style={{ gridTemplateColumns: "10rem minmax(0,1fr)" }}>
                      <span className="pair__k">{name}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="mono" style={{ fontSize: "var(--t-xs)", wordBreak: "break-all" }}>
                          {a ? (
                            <a className="link-underline" href={a} target="_blank" rel="noreferrer">
                              {c.address}
                            </a>
                          ) : (
                            c.address
                          )}
                        </div>
                        {tx && (
                          <div className="mono" style={{ fontSize: "0.625rem", color: "var(--text-faint)", marginTop: 4 }}>
                            <a className="link-underline" href={tx} target="_blank" rel="noreferrer">
                              deploy transaction
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/*
            A deployed address proves a contract exists. It does not prove
            money moves the way the contract says, which is the only claim
            worth making, so each step is a hash a judge can open.
          */}
          {ran.map((p) => (
            <div key={`proof-${p.chainId}`}>
              {p.deals.map((deal) => (
                <div className="card" key={deal.dealKey}>
                  <div className="card__h">
                    <span>{deal.name}</span>
                    <span>
                      ${(Number(deal.priceMinor) / 1e6).toFixed(2)} under a $
                      {(Number(deal.ceilingMinor) / 1e6).toFixed(2)} ceiling · {p.feeBps / 100}% fee
                    </span>
                  </div>
                  <div className="pairs">
                    {deal.steps.map((st, i) => (
                      <div className="pair" key={st.txHash} style={{ gridTemplateColumns: "8.5rem minmax(0,1fr)" }}>
                        <span className="pair__k">
                          <span className="mono" style={{ color: "var(--text-faint)", marginRight: "0.5rem" }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          {st.step}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="pair__v">{st.what}</div>
                          <div className="mono" style={{ fontSize: "0.625rem", marginTop: 4, wordBreak: "break-all" }}>
                            <a
                              className="link-underline"
                              href={`${p.explorer}/transaction/${st.txHash}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {st.txHash}
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/*
                The reverts matter more than the settlements. Anyone can show
                money moving; the claim worth checking is that it cannot move
                the other ways, and that is only visible when somebody tries.
              */}
              <div className="card">
                <div className="card__h">
                  <span>And what cannot happen</span>
                  <span className="tag tag--bad">both revert</span>
                </div>
                <div className="pairs">
                  {p.mustRevert.map((r) => (
                    <div className="pair" key={r.call}>
                      <div>
                        <div className="pair__k">
                          {r.caller} calls <span className="mono">{r.call}</span>
                        </div>
                        <div className="mono" style={{ fontSize: "0.625rem", color: "var(--forfeit)", marginTop: 4 }}>
                          reverted: {r.revertedWith}
                        </div>
                      </div>
                      <span className="pair__v">{r.what}</span>
                    </div>
                  ))}
                </div>
                <div className="card__b" style={{ borderTop: "1px solid var(--line)" }}>
                  <p>
                    Creator received{" "}
                    <b style={{ color: "var(--refund)" }}>
                      ${(Number(p.balancesAfter.creator) / 1e6).toFixed(2)}
                    </b>{" "}
                    across both deals. The escrow holds $
                    {(Number(p.balancesAfter.stillEscrowed) / 1e6).toFixed(2)}.
                  </p>
                  {p.note && <p style={{ color: "var(--text-faint)", fontSize: "var(--t-xs)" }}>{p.note}</p>}
                </div>
              </div>
            </div>
          ))}

          {local.length > 0 && (
            <div className="card">
              <div className="card__h">
                <span>Local runs</span>
                <span className="tag">not a deployment</span>
              </div>
              <div className="card__b">
                <p>
                  The full lifecycle &mdash; quote, approval, escrow, delivery, settlement &mdash;
                  runs against a real EVM node and the four balances come out exact. Reproduce it
                  with <span className="mono">anvil</span> and{" "}
                  <span className="mono">contracts/script/lifecycle.sh</span>.
                </p>
                <p style={{ color: "var(--text-faint)", fontSize: "var(--t-xs)" }}>
                  {local.map((d) => `${d.network}: PromoDeal ${d.contracts.PromoDeal?.address ?? "—"}`).join(" · ")}
                </p>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card__h">
              <span>What a deploy needs</span>
            </div>
            <div className="pairs">
              {[
                ["A funded test account", "Hedera testnet gives 10,000 test HBAR free at portal.hedera.com. Gas only."],
                ["Four role addresses", "Business, treasury, agent, fee recipient. On a test network these can be one key; in production three of them are different people."],
                ["A token to settle in", "Left unset, the deploy creates a faucet token and funds the treasury with $1,000 of it."],
              ].map(([k, v]) => (
                <div className="pair" key={k}>
                  <span className="pair__k">{k}</span>
                  <span className="pair__v">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
