"use client";

import { usePathname } from "next/navigation";
import { BRAND } from "@scout/shared";
import { CAMPAIGNS } from "@/lib/demo";
import { Mark } from "@/components/Beacon";

/**
 * The console frame.
 *
 * One sidebar that never moves and one pane that scrolls. Everything a person
 * does here is either "which campaign" or "what about this creator", so the
 * sidebar answers the first question permanently and the pane is free to
 * answer only the second.
 *
 * The worked-example disclaimer lives here, once, at the bottom of the
 * sidebar. It used to be a band at the top of all four screens, which meant
 * the first thing on every page was a paragraph about the page rather than
 * the thing the page is for.
 */

const MAIN = [
  { href: "/campaigns", label: "Campaigns" },
  { href: "/funds", label: "Funds" },
  { href: "/ledger", label: "Ledger" },
  { href: "/chain", label: "On chain" },
  { href: "/live", label: "Live" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const on = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <div className="frame">
      <aside className="side">
        <a className="side__brand" href="/" aria-label={`${BRAND.name}, home`}>
          <Mark size={17} />
          <span className="hero-face" style={{ fontSize: "1rem" }}>
            {BRAND.name}
          </span>
        </a>

        <a className="side__link side__link--new" href="/campaigns/new">
          <Plus />
          New campaign
        </a>

        {MAIN.map((item) => (
          <a
            key={item.href}
            className={`side__link${on(item.href) ? " side__link--on" : ""}`}
            href={item.href}
            aria-current={on(item.href) ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}

        <span className="side__group">Recent</span>
        {CAMPAIGNS.map((c) => (
          <a
            key={c.id}
            className={`side__link${path === `/campaigns/${c.id}` ? " side__link--on" : ""}`}
            href={`/campaigns/${c.id}`}
          >
            {c.name}
          </a>
        ))}

        <span className="side__spacer" />

        {/*
          Two different claims, and keeping them apart is the point. The
          campaign screens are a worked example with fixed figures. The
          contracts are deployed and a deal really settled, which is a
          different kind of statement and gets its own line.
        */}
        <p className="side__foot">
          Campaign figures are a worked example. The contracts are live on Hedera testnet &mdash;{" "}
          <a href="/chain">see the deal settle</a>.
        </p>
      </aside>

      <div className="pane">{children}</div>
    </div>
  );
}


function Plus() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 1.5v11M1.5 7h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
