"use client";

import { useEffect, useState } from "react";
import { BRAND } from "@pail/shared";

const LINKS = [
  { href: "#core", label: "How it works" },
  { href: "#priorart", label: "Prior art" },
  { href: "#proof", label: "Proof" },
  { href: "/ledger", label: "Ledger" },
  { href: BRAND.repo, label: "GitHub", external: true },
];

/**
 * The navbar.
 *
 * Over the hero there is no bar at all - no background, no border, no blur -
 * but the wordmark and links stay fully legible on top of it. The hero owns the
 * top of the screen.
 *
 * Once the hero is behind you, a bar fades in: sticky, inset from the edges with
 * a gap above, so it floats as its own element rather than being glued to the
 * viewport. Softly rounded, never a capsule.
 */
export function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    // A threshold on the hero's own height rather than a fixed pixel value, so
    // the handover happens at the same moment on a laptop and a phone.
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      style={{
        position: "fixed",
        inset: "0 0 auto 0",
        zIndex: 50,
        display: "flex",
        justifyContent: "center",
        paddingTop: scrolled ? "12px" : "26px",
        transition: "padding-top 0.3s var(--ease)",
        pointerEvents: "none",
      }}
    >
      <nav
        style={{
          width: "min(1120px, calc(100% - 2.5rem))",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--s-5)",
          padding: scrolled ? "10px 16px" : "10px 2px",
          borderRadius: "var(--r-lg)",
          border: `1px solid ${scrolled ? "var(--line)" : "transparent"}`,
          background: scrolled ? "rgba(11, 11, 13, 0.72)" : "transparent",
          backdropFilter: scrolled ? "blur(18px)" : "none",
          WebkitBackdropFilter: scrolled ? "blur(18px)" : "none",
          boxShadow: scrolled ? "0 8px 30px rgba(0, 0, 0, 0.35)" : "none",
          transition: "all 0.3s var(--ease)",
          pointerEvents: "auto",
        }}
      >
        <a
          href="/"
          style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}
          aria-label={`${BRAND.name} home`}
        >
          <Mark />
          <span className="hero-face" style={{ fontSize: "1.1rem", letterSpacing: "0.01em" }}>
            {BRAND.name}
          </span>
        </a>

        <div style={{ display: "flex", alignItems: "center", gap: "var(--s-5)" }}>
          <ul
            style={{
              display: "none",
              gap: "var(--s-5)",
              listStyle: "none",
              margin: 0,
              padding: 0,
              fontSize: "var(--t-sm)",
            }}
            className="nav-links"
          >
            {LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noreferrer" : undefined}
                  style={{ color: "var(--text-dim)" }}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <style>{`
          @media (min-width: 860px) {
            .nav-links { display: flex !important; }
          }
        `}</style>
      </nav>
    </header>
  );
}

function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="square">
        <path d="M9 9V7.5A7 7 0 0 1 23 7.5V9" strokeDasharray="5.5 7" />
        <path d="M5 11h22l-2.5 15.5a1.5 1.5 0 0 1-1.5 1.25H9a1.5 1.5 0 0 1-1.5-1.25Z" />
      </g>
      <circle cx="16" cy="19.5" r="3.75" fill="currentColor" />
    </svg>
  );
}
