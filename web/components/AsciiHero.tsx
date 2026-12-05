"use client";

import { useEffect, useRef } from "react";

/**
 * A field of characters behind the hero.
 *
 * Two things move it: a slow flow that always runs, and the pointer, which
 * lifts the characters under it into denser, darker glyphs and lets them
 * settle again as it leaves. Drawn on one canvas at 30fps, paused when the
 * tab is hidden, and still when the visitor asks for reduced motion.
 */

const RAMP = " .,:;-=+*#%@";
const CELL = 15;

export function AsciiHero() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let cols = 0;
    let rows = 0;
    let dpr = 1;
    const mouse = { x: -999, y: -999, tx: -999, ty: -999, on: 0 };

    const fit = () => {
      const r = host.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      cols = Math.ceil(w / CELL);
      rows = Math.ceil(h / CELL);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);

    const move = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      mouse.tx = e.clientX - r.left;
      mouse.ty = e.clientY - r.top;
      if (mouse.x < -900) {
        mouse.x = mouse.tx;
        mouse.y = mouse.ty;
      }
    };
    const leave = () => {
      mouse.tx = -999;
      mouse.ty = -999;
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);

    const draw = (t: number) => {
      // The pointer is followed, not snapped to, so the lift trails it.
      mouse.x += (mouse.tx - mouse.x) * 0.16;
      mouse.y += (mouse.ty - mouse.y) * 0.16;
      mouse.on += ((mouse.tx > -900 ? 1 : 0) - mouse.on) * 0.08;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.font = `${CELL - 2}px ui-monospace, "Geist Mono", Menlo, monospace`;
      g.textBaseline = "top";

      const s = t / 1000;
      const R = 150;
      for (let j = 0; j < rows; j++) {
        // Fade the field out toward the bottom of the hero.
        const fade = 1 - Math.pow(j / rows, 2.2);
        for (let i = 0; i < cols; i++) {
          const x = i * CELL;
          const y = j * CELL;
          let v =
            0.5 +
            0.25 * Math.sin(i * 0.19 + s * 0.7) +
            0.25 * Math.sin(j * 0.27 - s * 0.55 + Math.sin(i * 0.07 + s * 0.3) * 2);

          const dx = x - mouse.x;
          const dy = y - mouse.y;
          const d2 = dx * dx + dy * dy;
          let lift = 0;
          if (d2 < R * R * 4) {
            lift = Math.exp(-d2 / (R * R)) * mouse.on;
            // A ring that travels outward from the pointer.
            v += lift * (0.55 + 0.25 * Math.sin(Math.sqrt(d2) * 0.09 - s * 5));
          }

          v = Math.max(0, Math.min(1, v));
          const k = Math.floor(v * (RAMP.length - 1));
          if (k === 0) continue;
          const a = (0.05 + v * 0.16 + lift * 0.3) * fade;
          if (a < 0.015) continue;
          g.fillStyle = `rgba(10,10,10,${a.toFixed(3)})`;
          g.fillText(RAMP[k] as string, x, y);
        }
      }
    };

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 33) return;
      last = now;
      draw(now);
    };

    if (still) draw(0);
    else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return <canvas ref={ref} className="ascii-hero" aria-hidden="true" />;
}
