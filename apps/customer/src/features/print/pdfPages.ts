/**
 * Best-effort PDF page count without a PDF library: counts page objects in the raw file.
 * Works for most PDFs exported from Word, Google Docs and phone scanners; returns 0 when unsure
 * (e.g. compressed object streams) so the UI can ask the student to type the count.
 */
export async function countPdfPages(file: File): Promise<number> {
  const text = new TextDecoder("latin1").decode(await file.arrayBuffer());
  if (!text.startsWith("%PDF")) throw new Error("This doesn't look like a PDF file");
  const pages = text.match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0;
  if (pages) return pages;
  // Fallback: the largest /Count in a /Pages tree node.
  const counts = [...text.matchAll(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)/g)].map(m => Number(m[1]));
  return counts.length ? Math.max(...counts) : 0;
}
