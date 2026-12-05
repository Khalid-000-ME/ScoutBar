"use client";

import { usePathname } from "next/navigation";

/**
 * A campaign's four jobs.
 *
 * The brief, the conversation, the quotes waiting on a decision, and the
 * posts that were bought. They happen at four different moments and stacking
 * them down one page made a wall nobody could work in.
 */
export function Tabs({ id, counts }: { id: string; counts: { quotes: number; posts: number } }) {
  const path = usePathname();
  const base = `/campaigns/${id}`;
  const items = [
    { href: base, label: "Chat", n: undefined as number | undefined },
    { href: `${base}/dashboard`, label: "Dashboard", n: undefined },
    { href: `${base}/quotes`, label: "Quotes", n: counts.quotes },
    { href: `${base}/posts`, label: "Posts", n: counts.posts },
    { href: `${base}/brief`, label: "Brief", n: undefined },
  ];

  return (
    <nav className="tabs" aria-label="Campaign">
      {items.map((it) => {
        const on = it.href === base ? path === base : path.startsWith(it.href);
        return (
          <a key={it.href} className={`tab${on ? " tab--on" : ""}`} href={it.href} aria-current={on ? "page" : undefined}>
            {it.label}
            {it.n !== undefined && it.n > 0 && <span className="tab__n">{it.n}</span>}
          </a>
        );
      })}
    </nav>
  );
}
