/**
 * The brief, taken as a conversation.
 *
 * Four things make a campaign: what is sold, what counts as a customer, what
 * one is worth, and how much may be spent. The intake keeps asking until it
 * has all four, one question at a time, and never asks for one it already
 * has. Everything else - the ceiling on every deal - is arithmetic on these.
 */

export interface Brief {
  product?: string;
  conversion?: string;
  valueUsd?: number;
  budgetUsd?: number;
  /** Share of a customer's value the business keeps. */
  keepPct: number;
}

export const EMPTY_BRIEF: Brief = { keepPct: 60 };

const NOUNS = ["signup", "install", "trial", "customer", "sale", "lead", "subscriber", "user", "download", "demo"];

const money = (s: string) => Number(s.replace(/,/g, ""));

const UNITS: Record<string, number> = {
  zero: 0, a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1_000 };

/** "five hundred" -> 500, "twelve" -> 12, "two thousand five hundred" -> 2500. Undefined if no number words. */
function wordsToNumber(t: string): number | undefined {
  let total = 0;
  let current = 0;
  let seen = false;
  for (const w of t.split(/[^a-z]+/)) {
    if (w in UNITS && (w !== "a" || seen === false)) {
      if (w === "a") continue;
      current += UNITS[w]!;
      seen = true;
    } else if (w in SCALES) {
      current = (current || 1) * SCALES[w]!;
      if (SCALES[w]! >= 1_000) {
        total += current;
        current = 0;
      }
      seen = true;
    }
  }
  return seen ? total + current : undefined;
}

/** A bare amount: "$2", "2", "2.50", "1,500", "two dollars", "twelve bucks", "five hundred". */
function bareAmount(t: string): number | undefined {
  const n = t.match(/\$?\s*([\d,]+(?:\.\d+)?)/);
  if (n?.[1]) return money(n[1]);
  return wordsToNumber(t);
}

/** Small talk that is not a product: "I want to start a campaign", "hi". */
const NOT_A_PRODUCT = /^(hi|hello|hey|yo|start|i want|i'd like|i would like|let'?s|can you|help|new campaign|campaign)\b/;

export function absorb(prev: Brief, text: string): Brief {
  const b: Brief = { ...prev };
  const t = text.toLowerCase().trim();

  // A short reply answers the question that was just asked, so "$2" or "two
  // dollars" fills the value, and "500" fills the budget.
  const asked = nextQuestion(prev);
  const short = t.split(/\s+/).length <= 4;
  const aboutBudget = /budget|spend|total/.test(t);
  if (short && !aboutBudget && prev.product && prev.conversion && prev.valueUsd === undefined) {
    const v = bareAmount(t);
    if (v !== undefined) {
      b.valueUsd = v;
      return b;
    }
  }
  if (short && prev.valueUsd !== undefined && prev.budgetUsd === undefined) {
    const v = bareAmount(t);
    if (v !== undefined) {
      b.budgetUsd = v;
      return b;
    }
  }
  void asked;

  const noun = NOUNS.find((n) => t.includes(n));
  if (noun && !b.conversion) b.conversion = noun === "trial" ? "free-trial signup" : noun;

  // "worth $8", "$8 a signup", "$8 per install"
  const worth =
    t.match(/worth\s*\$?\s*([\d,]+(?:\.\d+)?)/) ??
    t.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(?:a|an|per|each|\/)\s*(?:free-trial\s*)?[a-z]+/);
  if (worth?.[1] && (noun || /worth/.test(t))) b.valueUsd = money(worth[1]);
  if (b.valueUsd === undefined) {
    const said = t.match(/worth\s+(?:about\s+|around\s+)?([a-z\s-]+?)(?:\s+(?:dollars?|bucks?|usd)\b|[.,;]|$)/);
    const v = said?.[1] ? wordsToNumber(said[1]) : undefined;
    if (v !== undefined) b.valueUsd = v;
  }

  // "$1,500 by the 20th", "budget of $2000", "spend $900"
  const budget =
    t.match(/budget[^$\d]*\$?\s*([\d,]+)/) ??
    t.match(/spend[^$\d]*\$?\s*([\d,]+)/) ??
    t.match(/\$\s*([\d,]{3,})(?!\s*(?:a|an|per|each)\b)/);
  if (budget?.[1] && money(budget[1]) !== b.valueUsd) b.budgetUsd = money(budget[1]);

  const keep = t.match(/keep\s*(\d{1,2})\s*%/);
  if (keep?.[1]) b.keepPct = Number(keep[1]);

  // The first thing said that is not a number is taken as the product.
  if (!b.product && !NOT_A_PRODUCT.test(t)) {
    const sold = text.match(/\bwe\s+(?:sell|make|build|run|offer)\s+([^,.;]+)/i);
    if (sold?.[1]) b.product = sold[1].trim();
    else if (!worth && !budget) b.product = text.trim().replace(/\.$/, "");
  }
  return b;
}

/** The next thing to ask, or null when the brief is complete. */
export function nextQuestion(b: Brief): string | null {
  if (!b.product) return "What are you selling? One line is enough.";
  if (!b.conversion) return "What counts as a customer here - a signup, an install, a paid account?";
  if (b.valueUsd === undefined) return `What is one ${b.conversion} worth to you, in dollars?`;
  if (b.budgetUsd === undefined) return "And the most you want to spend on this campaign?";
  return null;
}

/** The most Scout may pay per projected customer. */
export const ceilingPer = (b: Brief) => (b.valueUsd ?? 0) * (1 - b.keepPct / 100);

export function isComplete(b: Brief) {
  return nextQuestion(b) === null;
}
