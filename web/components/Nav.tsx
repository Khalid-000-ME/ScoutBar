"use client";

import { useEffect, useRef, useState } from "react";
import { BRAND } from "@scout/shared";

/**
 * The navigation bar.
 *
 * Three behaviours, and each one earns its place on a page that gets scrolled
 * through while someone talks over it:
 *
 *   - It hides when you scroll down and comes back the moment you scroll up.
 *     During a demo the bar is in the way of the thing being presented; the
 *     instant you reach for it, it is there.
 *   - It is transparent over the hero and solid once you have left it, so the
 *     ASCII field opens the page without a slab across the top of it.
 *   - The link for the section you are actually in underlines itself, the rule
 *     growing from the left rather than fading in. On a page narrated by
 *     scrolling, that underline is the only thing telling a viewer where in the
 *     argument they are.
 *
 * The bar is a three-column grid - brand, links, actions - so the links sit
 * optically centred regardless of how wide the brand or the actions get. A flex
 * row with space-between would drift as soon as one side changed.
 */

const LINKS = [
  { href: "#core", label: "The ceiling", id: "core" },
  { href: "#floor", label: "The floor", id: "floor" },
  { href: "#priorart", label: "Prior art", id: "priorart" },
  { href: "#proof", label: "Proof", id: "proof" },
  { href: "/slate", label: "A slate", id: null },
  { href: BRAND.repo, label: "GitHub", id: null, external: true },
];

export function Nav() {
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY.current;

      setScrolled(y > 24);

      // A threshold on the delta, not just the direction. Without it the bar
      // flickers on trackpad jitter and on the rubber-band at the top of the
      // page, which is far more distracting than the bar simply staying put.
      if (Math.abs(delta) > 6) {
        setHidden(delta > 0 && y > window.innerHeight * 0.5);
        lastY.current = y;
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Which beat is on screen. The band is the middle of the viewport, so a
  // section counts as current when it is being looked at rather than when its
  // top edge happens to have crossed zero.
  useEffect(() => {
    const ids = LINKS.map((link) => link.id).filter((id): id is string => Boolean(id));
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => Boolean(node));
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
    );

    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <header className={`nav${hidden ? " nav--hidden" : ""}${scrolled ? " nav--scrolled" : ""}`}>
      <div className="nav__bar">
        <a className="nav__brand" href="/" aria-label={`${BRAND.name}, home`}>
          <Mark />
          <span className="hero-face" style={{ fontSize: "1.0625rem" }}>
            {BRAND.name}
          </span>
        </a>

        <nav className="nav__links" aria-label="Sections">
          {LINKS.map((link) => (
            <a
              key={link.href}
              className={`nav__link${active && link.id === active ? " nav__link--active" : ""}`}
              href={link.href}
              target={link.external ? "_blank" : undefined}
              rel={link.external ? "noreferrer" : undefined}
              aria-current={active && link.id === active ? "true" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="nav__actions">
          <a className="btn" href="#try">
            Try it
          </a>
        </div>
      </div>
    </header>
  );
}

/** The bucket, drawn on the same pixel grid as the wordmark. */
function Mark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 9h14l-1.4 10.2a1 1 0 0 1-1 .8H7.4a1 1 0 0 1-1-.8L5 9Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 9V6.5a3.5 3.5 0 0 1 7 0"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
