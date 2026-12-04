"use client";

import { useEffect, useRef } from "react";

/**
 * The ASCII gradient field.
 *
 * A vertical gradient rendered as characters rather than pixels: each cell picks
 * a glyph from the ramp `.:-=+*#%@` according to how bright that point is, so
 * the dense glyphs mass at the light end and the sparse ones thin out into the
 * dark. The colour of each cell is sampled from the same five-stop snow-country
 * scale, so the type and the tone move together instead of one being laid over
 * the other.
 *
 * Why a canvas and not a background image: the field has to re-flow to any
 * viewport without the character grid stretching, which an image cannot do -
 * stretched monospace glyphs read as a blurry photo of text and lose the whole
 * effect. The grid is rebuilt on resize so the cells stay square-ish at any size.
 *
 * Performance is the real constraint here, because this sits behind the hero of
 * a page that gets screen-recorded. Two things keep it cheap:
 *
 *   - It draws at 12fps, not 60. Dithered and ASCII art reads *better* slightly
 *     stepped, so the honest frame rate is also the better-looking one, and it
 *     leaves the main thread free for the scroll.
 *   - Draws are grouped by ramp level, so `fillStyle` is set nine times a frame
 *     instead of once per cell. Setting fill colour per cell is what makes naive
 *     versions of this effect janky.
 *
 * With reduced motion requested it renders one static frame and stops. The
 * texture is the point; the drift is decoration.
 */

/** Dark to light. Index 0 is the sparsest glyph. */
const RAMP = ".:-=+*#%@";

/** The snow-country scale, light to dark, as the reference defines it. */
const STOPS: [number, number, number][] = [
  [0xd6, 0xda, 0xdf],
  [0xc7, 0xcd, 0xd4],
  [0x9b, 0xa2, 0xac],
  [0x59, 0x60, 0x6b],
  [0x25, 0x2a, 0x32],
];

const FPS = 12;

/** Sample the five-stop scale. `t` of 0 is the lightest stop. */
function sampleScale(t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * (STOPS.length - 1);
  const index = Math.min(STOPS.length - 2, Math.floor(scaled));
  const frac = scaled - index;
  const a = STOPS[index] as [number, number, number];
  const b = STOPS[index + 1] as [number, number, number];
  const mix = (i: number) => Math.round((a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * frac);
  return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`;
}

/**
 * Cheap value noise.
 *
 * Not simplex, and it does not need to be: the output is quantised to nine
 * glyphs, so the artefacts a better noise function would fix are not
 * representable in the final image anyway.
 */
function noise(x: number, y: number, t: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + t * 0.7) * 43758.5453;
  return s - Math.floor(s);
}

export interface AsciiFieldProps {
  /** 0 keeps the field flat; higher values let the noise push cells around. */
  turbulence?: number;
  /** Overall opacity of the field. */
  opacity?: number;
  /** Larger cells are cheaper and read as coarser. */
  cell?: number;
  /** Fade the bottom of the field into the page background. */
  fade?: boolean;
  /**
   * Hold the field back from the left, so a column of text can sit on clean
   * background. The reference does this literally - solid swatches on the left,
   * the glyph field on the right - and it is the only way the headline stays
   * readable without dropping the texture to the point of being invisible.
   */
  scrim?: boolean;
  className?: string;
}

export function AsciiField({
  turbulence = 0.22,
  opacity = 0.55,
  cell = 12,
  fade = true,
  scrim = false,
  className,
}: AsciiFieldProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let raf = 0;
    let last = 0;
    let frame = 0;
    let stopped = false;

    // One bucket per ramp level: every cell that wants the same glyph colour is
    // drawn together, so fillStyle changes nine times a frame rather than once
    // per cell.
    const buckets: { x: number; y: number; char: string }[][] = RAMP.split("").map(() => []);

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Cells are taller than they are wide, the way a terminal cell is, so the
      // glyphs do not end up stretched apart horizontally.
      cols = Math.ceil(width / (cell * 0.62)) + 1;
      rows = Math.ceil(height / cell) + 1;
      ctx.font = `${cell}px var(--font-mono), ui-monospace, monospace`;
      ctx.textBaseline = "top";
    };

    const draw = (time: number) => {
      const t = reduced ? 0 : time * 0.00022;

      ctx.clearRect(0, 0, width, height);
      for (const bucket of buckets) bucket.length = 0;

      for (let row = 0; row < rows; row += 1) {
        // The gradient itself: top of the field is lightest.
        const base = row / Math.max(1, rows - 1);

        for (let col = 0; col < cols; col += 1) {
          const n = noise(col, row, t);
          // Noise nudges a cell up or down the ramp, which is what gives the
          // band edges their broken, dithered look instead of a hard line.
          const value = Math.min(1, Math.max(0, base + (n - 0.5) * turbulence));

          const level = Math.min(RAMP.length - 1, Math.floor((1 - value) * RAMP.length));
          const bucket = buckets[level];
          if (!bucket) continue;

          bucket.push({
            x: col * cell * 0.62,
            y: row * cell,
            char: RAMP[level] ?? ".",
          });
        }
      }

      for (let level = 0; level < buckets.length; level += 1) {
        const bucket = buckets[level];
        if (!bucket || bucket.length === 0) continue;
        // Level 0 is the sparsest glyph and belongs to the dark end.
        ctx.fillStyle = sampleScale(1 - level / (RAMP.length - 1));
        for (const item of bucket) ctx.fillText(item.char, item.x, item.y);
      }
    };

    const loop = (time: number) => {
      if (stopped) return;
      if (time - last >= 1000 / FPS) {
        last = time;
        draw(time);
        frame += 1;
      }
      raf = requestAnimationFrame(loop);
    };

    const onResize = () => {
      resize();
      draw(performance.now());
    };

    resize();
    draw(0);

    if (!reduced) raf = requestAnimationFrame(loop);
    window.addEventListener("resize", onResize);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      void frame;
    };
  }, [turbulence, cell]);

  const mask = [
    // Clear at the very top as well as the bottom. The nav floats over the hero
    // with no bar of its own, and the lightest band of the field is exactly
    // where its links sit - without this the menu is unreadable on load, which
    // is the first thing anyone sees.
    fade
      ? "linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.35) 7%, #000 16%, rgba(0,0,0,0.78) 46%, rgba(0,0,0,0.22) 68%, rgba(0,0,0,0) 92%)"
      : null,
    scrim
      ? "linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.18) 34%, rgba(0,0,0,0.85) 56%, #000 72%)"
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`ascii-field${className ? ` ${className}` : ""}`}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        // Through a variable rather than set directly, so a media query can pull
        // the field back on narrow screens. There the text column runs the full
        // width and the horizontal scrim has nothing to protect, so the only
        // thing keeping the copy legible is how faint the field is.
        ["--ascii-op" as string]: String(opacity),
        opacity: "var(--ascii-op)",
        pointerEvents: "none",
        // Two masks compose: the vertical fade hands the screen back to the
        // page, the horizontal one keeps the text column clear.
        maskImage: mask || undefined,
        WebkitMaskImage: mask || undefined,
        maskComposite: mask.includes(",") ? "intersect" : undefined,
        WebkitMaskComposite: mask.includes(",") ? "source-in" : undefined,
      }}
    />
  );
}
