"use client";

import { useEffect, useState } from "react";

/**
 * The section rail.
 *
 * A numbered index pinned to the right edge: every beat of the page as a two
 * digit tick, the one you are in inverted, and its name shown beside it. Click a
 * tick to go there, or use the arrows to step.
 *
 * On this page it is doing more than decoration. The landing page is narrated by
 * scrolling through it while someone talks over it, and the rail is the only
 * thing on screen that says how long the argument is and how far through it you
 * are. A viewer who joins halfway can see there are ten more beats; a presenter
 * can jump back to a beat they skipped without scrolling past four others.
 *
 * It is `aria-hidden` for assistive technology and excluded from the tab order,
 * because every destination in it is already a heading in the document and a
 * link in the nav. A screen reader user gets the same structure twice otherwise,
 * once as prose and once as a column of numbers.
 */

export interface RailSection {
  id: string;
  label: string;
}

export function SectionRail({ sections }: { sections: RailSection[] }) {
  const [active, setActive] = useState(0);
  const [showLabel, setShowLabel] = useState(false);

  // The name shows when you arrive at a beat and then withdraws. Left up
  // permanently it is a chip parked over whatever line of copy runs closest to
  // the right edge, and on this page several of them do.
  useEffect(() => {
    setShowLabel(true);
    const timer = window.setTimeout(() => setShowLabel(false), 1800);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    const nodes = sections
      .map((section) => document.getElementById(section.id))
      .filter((node): node is HTMLElement => Boolean(node));
    if (nodes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = nodes.indexOf(entry.target as HTMLElement);
          if (index >= 0) setActive(index);
        }
      },
      // A band across the middle of the viewport: a beat is current when it is
      // being looked at, not when its top edge has crossed zero.
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
    );

    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, [sections]);

  const go = (index: number) => {
    const clamped = Math.min(sections.length - 1, Math.max(0, index));
    const target = sections[clamped];
    if (!target) return;
    document.getElementById(target.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <aside className="rail" aria-hidden="true">
      <button className="rail__arrow" tabIndex={-1} onClick={() => go(active - 1)}>
        &uarr;
      </button>

      <ol className="rail__list">
        {sections.map((section, index) => (
          <li key={section.id} className="rail__item">
            {/* The name only exists for the current tick. Ten labels stacked up
                the edge of the screen would be a second navigation competing
                with the first. */}
            {index === active && (
              <span className={`rail__label${showLabel ? " rail__label--shown" : ""}`}>
                {section.label}
              </span>
            )}
            <button
              className={`rail__tick${index === active ? " rail__tick--active" : ""}`}
              tabIndex={-1}
              onClick={() => go(index)}
            >
              {String(index + 1).padStart(2, "0")}
            </button>
          </li>
        ))}
      </ol>

      <button className="rail__arrow" tabIndex={-1} onClick={() => go(active + 1)}>
        &darr;
      </button>
    </aside>
  );
}
