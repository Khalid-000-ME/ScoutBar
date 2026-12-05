import type { Metadata } from "next";
import { Film } from "@/components/pitch/Film";

/**
 * The pitch film.
 *
 * Its own route with no sidebar, no nav and no footer: it is two minutes of
 * picture meant to be screen-recorded, and anything else on the page ends up
 * in the recording.
 */

export const metadata: Metadata = {
  title: "Scout Bar — the pitch",
  description: "Two minutes on what a customer costs.",
};

export default function Pitch() {
  return <Film />;
}
