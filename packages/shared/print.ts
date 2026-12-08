import { PRINT_RATES } from "./constants";
import type { PrintBinding, PrintOptions } from "./types";

export const PRINT_DEPT_ID = "d1";
export const MAX_PRINT_PAGES = 500;
export const MAX_PRINT_COPIES = 20;
export const MAX_PRINT_FILE_MB = 10;

export const PRINT_BINDINGS: PrintBinding[] = ["none", "staple", "tape", "spiral"];
export const BINDING_LABEL: Record<PrintBinding, string> = {
  none: "Loose", staple: "Staple", tape: "Tape binding", spiral: "Spiral binding",
};

/** Price in paise for a print job. Same function on client and server so totals always match. */
export function computePrintPrice(pages: number, o: PrintOptions) {
  const perPage = PRINT_RATES[o.color] * (o.sides === "double" ? PRINT_RATES.doubleSideFactor : 1);
  const printing = Math.round(pages * perPage) * o.copies;
  const binding = PRINT_RATES.binding[o.binding] * o.copies;
  return { perPage: Math.round(perPage), printing, binding, total: printing + binding };
}

export const describePrint = (pages: number, o: PrintOptions) =>
  [`${pages} pg`, o.color === "bw" ? "B&W" : "Colour", o.sides === "double" ? "2-sided" : "1-sided",
    `${o.copies} cop${o.copies > 1 ? "ies" : "y"}`, BINDING_LABEL[o.binding] ?? o.binding]
    .filter(Boolean).join(" · ");
