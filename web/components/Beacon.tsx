/**
 * The mark: a lighthouse, as one gesture.
 *
 * It replaced a reticle, and the reason is the product rather than the
 * fashion. A reticle is something you point at a target; a lighthouse stands
 * in one place, sweeps the dark on a fixed schedule, and is useful to whoever
 * is looking for it. That is what this agent does - it does not chase anyone,
 * and what it offers a creator is being found.
 *
 * Three masses, no outlines: a lantern that overhangs its tower, which is the
 * one silhouette cue separating a lighthouse from a radio mast; a tower with
 * concave sides, so it flares into the ground rather than sitting on it; and
 * one beam thrown to a single side. The beam is asymmetric on purpose. A
 * symmetric pair reads as broadcast, which is the opposite of what this does.
 *
 * Two forms, one geometry. `Mark` is still. `Beacon` turns the beam, and is
 * used only while the agent is working, so motion here always means one thing.
 */

function Tower() {
  return (
    <g fill="currentColor">
      {/* lantern */}
      <path d="M28.5 10.5a4.5 4.5 0 1 0-9 0v4.1h9v-4.1Z" />
      {/* gallery, overhanging */}
      <path d="M17.4 15.4h13.2c.7 0 1.2.6 1.2 1.3 0 .7-.5 1.3-1.2 1.3H17.4c-.7 0-1.2-.6-1.2-1.3 0-.7.5-1.3 1.2-1.3Z" />
      {/* tower, concave, flaring into the ground */}
      <path d="M19.1 18.9c-.2 8.3-2.6 16-6.1 22.5-.4.8.2 1.7 1.1 1.7h19.8c.9 0 1.5-.9 1.1-1.7-3.5-6.5-5.9-14.2-6.1-22.5h-9.8Z" />
    </g>
  );
}

/** The beam: a cone from the lamp, narrow at the source and widening out. */
function Beam() {
  return (
    <path
      d="M27.92 8.49L43.61 2.47A21 21 0 0 1 44.99 10.73L28.20 10.15A4.2 4.2 0 0 0 27.92 8.49Z"
      fill="currentColor"
      opacity="0.5"
    />
  );
}

export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <Beam />
      <Tower />
    </svg>
  );
}

/**
 * The working state.
 *
 * The beam turns about the lamp on the Y axis, which in projection is what a
 * real beam does: it narrows to nothing as it comes round to face you, widens
 * as it swings away, and reappears on the other side. A spinner would have
 * said "something is happening". This says which thing, with the object that
 * is already in the sidebar.
 */
export function Beacon({ size = 24, label }: { size?: number; label?: string }) {
  return (
    <span className="beacon" role="status" aria-live="polite">
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <g className="beacon__beam">
          <Beam />
        </g>
        <Tower />
      </svg>
      {label && <span className="beacon__label">{label}</span>}
      <span className="sr-only">{label ?? "Working"}</span>
    </span>
  );
}
