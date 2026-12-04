"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Scroll reveal.
 *
 * An IntersectionObserver rather than a scroll listener, so it costs nothing on
 * the main thread, and `once` by default: a section that re-animates every time
 * it scrolls back into view is distracting on a page someone is narrating.
 *
 * `prefers-reduced-motion` is handled in CSS, where the reveal resolves to its
 * final state immediately.
 */
export function Reveal({
  children,
  delay = 0,
  threshold = 0.18,
  as: Tag = "div",
  className = "",
}: {
  children: ReactNode;
  delay?: 0 | 1 | 2 | 3 | 4;
  threshold?: number;
  as?: "div" | "section" | "li" | "span" | "p";
  className?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShown(true);
            observer.disconnect();
          }
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return (
    <Tag
      ref={ref as never}
      className={`reveal ${className}`}
      data-shown={shown}
      data-delay={delay || undefined}
    >
      {children}
    </Tag>
  );
}

/**
 * Whether a node is the section currently on screen.
 *
 * Used to start the core animation only when it is actually being looked at,
 * so the loop is in step with whoever is talking over it rather than already
 * three cycles in.
 */
export function useInView<T extends HTMLElement>(threshold = 0.5): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setInView(entry.isIntersecting);
      },
      { threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, inView];
}
