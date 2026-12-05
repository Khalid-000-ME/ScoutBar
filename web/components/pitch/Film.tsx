"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createFilm, type Film as Scene } from "./scene";
import { ACTS, actStart, linesAt, segmentAt, SLIDES, TOTAL as DURATION, workedAt } from "./script";

/**
 * The player.
 *
 * Captions are DOM, not 3D text. They are typography, they have to be crisp
 * at whatever the recording resolution is, and they should be set in the same
 * face as the product. Both the scene and the captions read the same `t`, so
 * they cannot drift apart however the film is played back.
 *
 * The transport exists because this is going to be screen-recorded: space to
 * start and stop, R to go back, arrows to scrub, and H to hide every control
 * so the recording has nothing in it but the film. It idles on the first
 * frame rather than autoplaying, so you can start the recorder first.
 */

export function Film() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const tRef = useRef(0);
  const playRef = useRef(false);

  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = createFilm(canvas);
    sceneRef.current = scene;

    const fit = () => {
      const r = canvas.getBoundingClientRect();
      scene.resize(Math.max(1, r.width), Math.max(1, r.height));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playRef.current) {
        tRef.current += dt;
        if (tRef.current >= DURATION) {
          tRef.current = DURATION;
          playRef.current = false;
          setPlaying(false);
        }
        setT(tRef.current);
      }
      const seg = segmentAt(tRef.current);
      // Under a slide, hold the clip's first frame so the cut lands on it.
      scene.render(seg.kind === "clip" ? seg.t : (ACTS[seg.act]?.at ?? 0));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const toggle = useCallback(() => {
    playRef.current = !playRef.current;
    if (playRef.current && tRef.current >= DURATION) tRef.current = 0;
    setPlaying(playRef.current);
  }, []);

  const seek = useCallback((to: number) => {
    tRef.current = Math.min(DURATION, Math.max(0, to));
    setT(tRef.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key.toLowerCase() === "r") {
        seek(0);
      } else if (e.key.toLowerCase() === "h") {
        setChrome((c) => !c);
      } else if (e.key === "ArrowRight") {
        if (e.shiftKey) {
          const cur = segmentAt(tRef.current).act;
          seek(actStart(Math.min(ACTS.length - 1, cur + 1)));
        } else seek(tRef.current + 2);
      } else if (e.key === "ArrowLeft") {
        if (e.shiftKey) {
          const cur = segmentAt(tRef.current).act;
          seek(actStart(Math.max(0, cur - 1)));
        } else seek(tRef.current - 2);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seek, toggle]);

  const seg = segmentAt(t);
  const ft = seg.kind === "clip" ? seg.t : -1;
  const lines = seg.kind === "clip" ? linesAt(ft) : [];
  const centre = lines.filter((l) => (l.place ?? "centre") === "centre");
  const bottom = lines.filter((l) => l.place === "bottom");
  const act = ACTS[seg.act];
  const slide = seg.kind === "slide" ? SLIDES[seg.index] : undefined;
  // Fade in over the first half second, out over the last.
  const slideAlpha = seg.kind === "slide" ? Math.min(1, seg.local / 0.5, (4 - seg.local) / 0.5) : 0;

  return (
    <div className="film" onClick={toggle}>
      <canvas ref={canvasRef} className="film__canvas" />

      {/* Letterbox. It is going to be recorded and cropped to 16:9 anyway, and
          the bars give the captions a place to sit that is not on top of the
          picture. */}
      <div className="film__bar film__bar--top" />
      <div className="film__bar film__bar--bot" />

      <div className="film__caps" aria-live="polite">
        {centre.map((l) => (
          <div className="cap cap--centre" key={l.at}>
            <p className="cap__big">{l.text}</p>
            {l.sub && <p className="cap__sub">{l.sub}</p>}
          </div>
        ))}
      </div>

      <div className="film__low">
        {bottom.map((l) => (
          <div className="cap cap--bottom" key={l.at}>
            <p className="cap__mid">{l.text}</p>
            {l.sub && <p className="cap__sub">{l.sub}</p>}
          </div>
        ))}
      </div>

      {/* The one thing that must be on screen whenever a figure is. */}
      {slide && t > 0.01 && (
        <div className="slide" style={{ opacity: Math.max(0, slideAlpha) }}>
          <span className="slide__n">{String(seg.act + 1).padStart(2, "0")} — {act?.name}</span>
          <h2 className="slide__t">{slide.title}</h2>
          <p className="slide__s">{slide.sub}</p>
          <div className="slide__dots">
            {ACTS.map((a, i) => (
              <span key={a.name} className={i <= seg.act ? "is-on" : ""} />
            ))}
          </div>
        </div>
      )}

      {ft >= 0 && workedAt(ft) && (
        <p className="film__note">Worked example — the demo campaign, same figures as /slate</p>
      )}

      {t < 1.2 && !playing && ready && (
        <div className="film__start">
          <p className="cap__big">Scout</p>
          <p className="cap__sub">Press space.</p>
        </div>
      )}

      {chrome && (
        <div className="film__ui" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="icon-btn" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
            {playing ? (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <rect x="2" y="1.5" width="2.8" height="9" rx="0.6" />
                <rect x="7.2" y="1.5" width="2.8" height="9" rx="0.6" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <path d="M3 1.8 10 6l-7 4.2V1.8Z" />
              </svg>
            )}
          </button>

          <input
            className="film__scrub"
            type="range"
            min={0}
            max={DURATION}
            step={0.1}
            value={t}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Scrub"
          />

          <span className="film__time">
            {String(Math.floor(t / 60)).padStart(2, "0")}:{String(Math.floor(t % 60)).padStart(2, "0")}
            <span style={{ opacity: 0.4 }}> / {String(Math.floor(DURATION / 60)).padStart(2, "0")}:{String(Math.floor(DURATION % 60)).padStart(2, "0")}</span>
          </span>

          <span className="film__act">{act?.name}</span>
          <span className="film__keys">space · r · h · ←→</span>
        </div>
      )}
    </div>
  );
}
