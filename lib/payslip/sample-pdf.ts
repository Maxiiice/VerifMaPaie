import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Génère un bulletin de paie FICTIF au format PDF (tests, seed, mode démo).
 * Les données sont fournies par l'appelant : aucun taux n'est inventé ici.
 */

export type SampleRow = { label: string; base?: number; rate?: number; amount?: number; employerRate?: number; employerAmount?: number };

const fr = (n: number | undefined, digits = 2) =>
  n == null ? "" : n.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 4) }).replace(/[\u202f\u00a0]/g, " ");

/** pdf-lib (polices standard WinAnsi) ne connaît pas certains caractères typographiques. */
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
export const winAnsi = (s: string) =>
  s
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[−]/g, "-")
    .replace(/→/g, "->")
    .replace(/…/g, "...")
    .replace(/[^\n\u0020-\u00ff]/gu, (c) => (WIN_ANSI_EXTRA.has(c) ? c : "?"));

export async function samplePayslipPdf(opts: { title: string; period: string; employer: string; rows: SampleRow[]; totals: SampleRow[] }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.12);
  let y = 800;
  page.drawText(winAnsi(opts.title), { x: 40, y, size: 16, font: bold, color: ink });
  y -= 20;
  page.drawText(winAnsi(opts.employer), { x: 40, y, size: 10, font, color: ink });
  y -= 14;
  page.drawText(winAnsi(opts.period), { x: 40, y, size: 10, font, color: ink });
  y -= 30;
  const cols = [
    { x: 40, w: 200, key: "label", head: "Libellé" },
    { x: 250, w: 60, key: "base", head: "Base" },
    { x: 315, w: 60, key: "rate", head: "Taux" },
    { x: 380, w: 65, key: "amount", head: "Montant" },
    { x: 450, w: 45, key: "employerRate", head: "Taux pat." },
    { x: 500, w: 60, key: "employerAmount", head: "Mt pat." },
  ] as const;
  for (const c of cols) page.drawText(winAnsi(c.head), { x: c.x, y, size: 9, font: bold, color: ink });
  y -= 16;
  const drawRow = (r: SampleRow, f = font) => {
    for (const c of cols) {
      const raw = r[c.key];
      const text = c.key === "label" ? String(raw ?? "") : fr(raw as number | undefined, c.key === "rate" || c.key === "employerRate" ? 4 : 2);
      if (!text) continue;
      const t = winAnsi(text);
      const width = f.widthOfTextAtSize(t, 9);
      page.drawText(t, { x: c.key === "label" ? c.x : c.x + c.w - width, y, size: 9, font: f, color: ink });
    }
    y -= 15;
  };
  opts.rows.forEach((r) => drawRow(r));
  y -= 10;
  opts.totals.forEach((r) => drawRow(r, bold));
  y -= 20;
  page.drawText(winAnsi("Document fictif généré par VérifMaPaie."), { x: 40, y, size: 8, font, color: rgb(0.4, 0.4, 0.45) });
  return doc.save();
}
