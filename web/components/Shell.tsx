"use client";

import { useEffect, useState } from "react";
import { CHATS_EVENT, listChats, type SavedChat } from "@/lib/chats";
import { usePathname } from "next/navigation";
import { BRAND } from "@scout/shared";
import { CAMPAIGNS } from "@/lib/demo";
import { Mark } from "@/components/Beacon";
import { ParticleSignIn } from "@/components/Particle";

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
  { href: "/chain", label: "On chain" },
  { href: "/runs", label: "Runs" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const on = (href: string) => path === href || path.startsWith(`${href}/`);
  const [open, setOpen] = useState(false);
  const [chats, setChats] = useState<SavedChat[]>([]);
  const [current, setCurrent] = useState<string | null>(null);

  // Remember whether the sidebar was left open, across pages and reloads.
  useEffect(() => {
    setOpen(localStorage.getItem("scoutbar.side") === "open");
  }, []);
  const toggle = () =>
    setOpen((o) => {
      localStorage.setItem("scoutbar.side", o ? "closed" : "open");
      return !o;
    });

  // The business's own chats, saved in this browser.
  useEffect(() => {
    const load = () => {
      setChats(listChats());
      setCurrent(new URLSearchParams(window.location.search).get("chat"));
    };
    load();
    window.addEventListener(CHATS_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(CHATS_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);

  return (
    <div className={`frame${open ? "" : " frame--closed"}`}>
      <aside className="side" aria-label="Navigation">
        <button
          type="button"
          className="side__toggle"
          onClick={toggle}
          aria-expanded={open}
          aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
          title={open ? "Collapse sidebar" : "Expand sidebar"}
        >
          <PanelIcon />
        </button>
        <a className="side__toggle side__rail-new" href="/campaigns/new" aria-label="New campaign" title="New campaign">
          <Plus />
        </a>
        <a className="side__brand" href="/" aria-label={`${BRAND.name}, home`}>
          <Mark size={17} />
          <span className="wordmark">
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

        {chats.length > 0 && <span className="side__group">Your chats</span>}
        {chats.map((c) => (
          <a
            key={c.id}
            className={`side__link${current === c.id ? " side__link--on" : ""}`}
            href={`/campaigns/new?chat=${c.id}`}
            title={c.title}
          >
            <span className="side__trunc">{c.title}</span>
          </a>
        ))}

        <span className="side__group">Examples</span>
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
        <ParticleSignIn />

        {/*
          Two different claims, and keeping them apart is the point. The
          campaign screens are a worked example with fixed figures. The
          contracts are deployed and a deal really settled, which is a
          different kind of statement and gets its own line.
        */}
        <p className="side__foot">
          Figures are a worked example.
          <br />
          Contracts are live &mdash; <a href="/chain">see the deal</a>.
        </p>
      </aside>

      <div className="pane">{children}</div>
    </div>
  );
}


function PanelIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.75" y="2.25" width="12.5" height="11.5" rx="2.25" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6 2.5v11" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function Plus() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 1.5v11M1.5 7h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
