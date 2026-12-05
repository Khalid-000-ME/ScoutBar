import type { Metadata } from "next";
import { Deck } from "@/components/deck/Deck";

export const metadata: Metadata = {
  title: "Scout Bar — pitch deck",
  description: "Brand promos priced in cost-per-signup.",
};

export default function DeckPage() {
  return <Deck />;
}
