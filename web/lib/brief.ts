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

export function absorb(prev: Brief, text: string): Brief {
  const b: Brief = { ...prev };
  const t = text.toLowerCase();

  const noun = NOUNS.find((n) => t.includes(n));
  if (noun && !b.conversion) b.conversion = noun === "trial" ? "free-trial signup" : noun;

  // "worth $8", "$8 a signup", "$8 per install"
  const worth =
    t.match(/worth\s*\$?\s*([\d,]+(?:\.\d+)?)/) ??
    t.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(?:a|an|per|each|\/)\s*(?:free-trial\s*)?[a-z]+/);
  if (worth?.[1] && (noun || /worth/.test(t))) b.valueUsd = money(worth[1]);

  // "$1,500 by the 20th", "budget of $2000", "spend $900"
  const budget =
    t.match(/budget[^$\d]*\$?\s*([\d,]+)/) ??
    t.match(/spend[^$\d]*\$?\s*([\d,]+)/) ??
    t.match(/\$\s*([\d,]{3,})(?!\s*(?:a|an|per|each)\b)/);
  if (budget?.[1] && money(budget[1]) !== b.valueUsd) b.budgetUsd = money(budget[1]);

  const keep = t.match(/keep\s*(\d{1,2})\s*%/);
  if (keep?.[1]) b.keepPct = Number(keep[1]);

  // The first thing said that is not a number is taken as the product.
  if (!b.product && !worth && !budget) b.product = text.trim().replace(/\.$/, "");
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
