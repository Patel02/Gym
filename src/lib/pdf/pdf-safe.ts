import type { PDFFont, PDFPage } from "pdf-lib";

// The built-in PDF fonts (Helvetica, Times, Courier) only cover WinAnsi
// (basic Latin + Western European). Anything else — ✓, ★, ₹, or a name written
// in Gujarati / Devanagari — makes pdf-lib throw and the whole PDF fails.
// These helpers turn such text into something printable instead.

const REPLACEMENTS: Record<string, string> = {
  "✓": "OK",
  "✔": "OK",
  "★": "*",
  "☆": "*",
  "₹": "Rs.",
  "→": "->",
  "←": "<-",
  "×": "x",
};

// WinAnsi printable range plus the extra characters it maps (• – — ‘ ’ “ ” … €).
const WIN_ANSI = /[\u0020-\u007E\u00A0-\u00FF\u2022\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u20AC\n]/;

export function pdfSafe(text: string): string {
  let out = "";
  for (const ch of String(text ?? "")) {
    if (WIN_ANSI.test(ch)) out += ch;
    else if (REPLACEMENTS[ch]) out += REPLACEMENTS[ch];
    else out += ""; // unsupported script or symbol: dropped rather than crashing
  }
  return out.replace(/ {2,}/g, " ");
}

/** Makes every drawText / width measurement on this page and these fonts crash-proof. */
export function makePdfTextSafe(page: PDFPage, fonts: PDFFont[]): void {
  const draw = page.drawText.bind(page);
  page.drawText = (text, options) => draw(pdfSafe(text), options);
  for (const font of fonts) {
    const width = font.widthOfTextAtSize.bind(font);
    font.widthOfTextAtSize = (text, size) => width(pdfSafe(text), size);
  }
}
