import { deployedArtifacts, displayValue } from "@/lib/deployments";

/**
 * The proof table.
 *
 * A judge spends two to four minutes on a project, so this does their
 * verification work for them: what it is, where it lives, one click to the
 * explorer. Every row that is live is clickable and opens in a new tab.
 *
 * A row with nothing deployed says so in plain words. That is deliberate - a
 * dead link to an explorer is worse than an honest gap, because it makes a judge
 * doubt the rows that do work.
 */
export function ProofTable() {
  const artifacts = deployedArtifacts();

  return (
    <div
      style={{
        border: "1px solid var(--line)",
        borderRadius: "var(--r-lg)",
        overflow: "hidden",
        background: "var(--ink-850)",
      }}
    >
      {artifacts.map((artifact, index) => {
        const live = Boolean(artifact.value && artifact.href);
        return (
          <div
            key={artifact.label}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, auto)",
              gap: "var(--s-4)",
              alignItems: "center",
              padding: "var(--s-3) var(--s-5)",
              borderTop: index === 0 ? "none" : "1px solid var(--line)",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "var(--t-sm)", fontWeight: 600, marginBottom: 1 }}>
                {artifact.label}
              </div>
              <div style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", lineHeight: 1.45 }}>
                {artifact.what}
              </div>
            </div>

            {live ? (
              <a
                className="mono link-underline"
                href={artifact.href ?? undefined}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: "var(--t-xs)",
                  color: "var(--accent)",
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                {displayValue(artifact)}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M7 17 17 7M17 7H9M17 7v8" />
                </svg>
              </a>
            ) : (
              <span
                className="mono"
                style={{ fontSize: "var(--t-xs)", color: "var(--text-faint)", whiteSpace: "nowrap" }}
              >
                {displayValue(artifact)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
