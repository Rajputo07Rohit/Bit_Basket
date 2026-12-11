import { PASSPORT_PER_SET, PRINT_RATES } from "./constants";
import type { PrintBinding, PrintOptions } from "./types";

export const PRINT_DEPT_ID = "d1";
export const MAX_PRINT_PAGES = 500;
export const MAX_PRINT_COPIES = 20;
export const MAX_PRINT_FILE_MB = 10;

export const PRINT_BINDINGS: PrintBinding[] = ["none", "staple", "tape", "spiral"];
export const BINDING_LABEL: Record<PrintBinding, string> = {
  none: "Loose", staple: "Staple", tape: "Tape binding", spiral: "Spiral binding",
};

/** A passport photo job: always colour, priced per set. */
export const passportOptions = (sets: number): PrintOptions => ({ color: "color", sides: "single", copies: sets, binding: "none", passport: true });

/** Sheets of paper a job uses (2-sided puts two pages on a sheet). */
export const sheetsFor = (pages: number, o: PrintOptions) =>
  (o.sides === "double" ? Math.ceil(pages / 2) : pages) * o.copies;

/** Price in paise for a print job. Same function on client and server so totals always match. */
export function computePrintPrice(pages: number, o: PrintOptions) {
  if (o.passport) {
    const total = PRINT_RATES.passportSet * o.copies;
    return { printing: total, binding: 0, lamination: 0, sheets: 0, total };
  }
  // Double-sided: each full sheet (2 pages) at the double-sided rate; an odd last page is
  // printed on one side at the single-sided rate. 3 B&W pages = ₹3 + ₹2 = ₹5.
  const perCopy = o.sides === "double"
    ? Math.floor(pages / 2) * PRINT_RATES.doubleSheet[o.color] + (pages % 2) * PRINT_RATES[o.color]
    : pages * PRINT_RATES[o.color];
  const printing = perCopy * o.copies;
  const binding = PRINT_RATES.binding[o.binding] * o.copies;
  const sheets = sheetsFor(pages, o);
  const lamination = o.laminate ? sheets * PRINT_RATES.lamination : 0;
  return { printing, binding, lamination, sheets, total: printing + binding + lamination };
}

export const describePrint = (pages: number, o: PrintOptions) => o.passport
  ? `Passport photos · ${o.copies} set${o.copies > 1 ? "s" : ""} (${o.copies * PASSPORT_PER_SET} pcs)`
  : [`${pages} pg`, o.color === "bw" ? "B&W" : "Colour", o.sides === "double" ? "2-sided" : "1-sided",
    `${o.copies} cop${o.copies > 1 ? "ies" : "y"}`, o.laminate ? "Laminated" : BINDING_LABEL[o.binding] ?? o.binding]
    .filter(Boolean).join(" · ");

/** Passport photos are sent as one JPEG (the app shrinks phone photos before upload). */
export const PASSPORT_MAX_PX = 1600;

/** Longest note a student can leave for the print shop. */
export const MAX_PRINT_INSTRUCTIONS = 300;
