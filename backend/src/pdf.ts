/**
 * Best-effort PDF page count (same approach as the customer app's pdfPages.ts).
 * Returns -1 if the data isn't a PDF, 0 when the count can't be found (compressed
 * object streams), so callers fall back to the student's own page count.
 */
export function countPdfPages(buf: Buffer): number {
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return -1;
  const text = buf.toString("latin1");
  const pages = text.match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0;
  if (pages) return pages;
  const counts = [...text.matchAll(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)/g)].map(m => Number(m[1]));
  return counts.length ? Math.max(...counts) : 0;
}
