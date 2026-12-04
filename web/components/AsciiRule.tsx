"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A horizontal rule made of glyphs.
 *
 * It replaces a 1px border where a section boundary should be felt rather than
 * drawn. Two reasons it is not just a repeated string in the markup: the number
 * of characters has to match the width, which only the browser knows, and the
 * pattern should settle rather than tile - a visibly repeating unit reads as a
 * mistake, where a varied run reads as texture.
 *
 * It is `aria-hidden` and non-selectable. A screen reader hitting forty
 * punctuation marks would announce every one of them.
 */
export function AsciiRule({ ramp = ".:-=+*#" }: { ramp?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState("");

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const build = () => {
      // 0.6em per monospace character at the rule's font size, near enough.
      const count = Math.ceil(element.clientWidth / (0.6 * 12));
      let out = "";
      for (let i = 0; i < count; i += 1) {
        // Deterministic, so it does not reshuffle on every resize, but uneven
        // enough that no repeating unit is visible.
        const n = Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.11));
        out += ramp[Math.floor(n * ramp.length) % ramp.length] ?? ".";
      }
      setLine(out);
    };

    build();
    const observer = new ResizeObserver(build);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ramp]);

  return <div ref={ref} className="ascii-rule" aria-hidden="true">{line}</div>;
}
