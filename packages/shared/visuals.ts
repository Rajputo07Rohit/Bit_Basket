import type { DeptSlug } from "./types";

/**
 * Friendly stand-in visuals until real product photos are added.
 * Matched by keywords in the product slug; falls back to the department emoji.
 */
export const DEPT_EMOJI: Record<DeptSlug, string> = {
  print: "🖨️", stationery: "✏️", hostel: "🧺", food: "🍔",
};

export const DEPT_TAGLINE: Record<DeptSlug, string> = {
  print: "Notes, reports, posters",
  stationery: "Pens, notebooks, lab files",
  hostel: "Toiletries, snacks, laundry",
  food: "Canteen meals & chai",
};

const RULES: [RegExp, string][] = [
  [/calculator/, "🧮"], [/graph/, "📈"], [/notebook/, "📓"], [/pen/, "🖊️"], [/highlighter/, "🖍️"],
  [/geometry/, "📐"], [/drafter/, "📏"], [/lab-record|file/, "📁"], [/sheets|ream/, "📄"],
  [/colour-print/, "🎨"], [/photocopy/, "📑"], [/print/, "🖨️"], [/spiral|staple/, "📎"],
  [/hard-binding/, "📕"], [/lamination/, "🪪"], [/passport|photo/, "📸"],
  [/detergent/, "🧺"], [/toothpaste/, "🪥"], [/soap/, "🧼"], [/shampoo/, "🧴"], [/mosquito/, "🦟"],
  [/biscuit/, "🍪"], [/bottle/, "🥤"], [/extension/, "🔌"],
  [/maggi|noodle/, "🍜"], [/sandwich/, "🥪"], [/coffee/, "🧋"], [/roll/, "🌯"], [/rice/, "🍛"],
  [/momo/, "🥟"], [/chai|tea/, "☕"], [/fries/, "🍟"], [/soda|lime/, "🍋"],
];

export const productEmoji = (slug: string, dept?: DeptSlug) =>
  RULES.find(([re]) => re.test(slug))?.[1] ?? (dept ? DEPT_EMOJI[dept] : "🛍️");
