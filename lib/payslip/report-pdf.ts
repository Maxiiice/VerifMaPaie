import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { FindingStatus } from "./check";
import { groupOf } from "./check";
import { winAnsi } from "@/lib/pdf/win-ansi";

/** Rapport de contrôle d'un bulletin, en PDF (A4), généré côté serveur avec pdf-lib. */

export type ReportData = {
  title: string;
  subtitle: string;
  score: number | null;
  summary: string;
  toleranceLabel: string;
  generatedAt: string;
  disclaimer: string;
  findings: { status: FindingStatus; code: string; label: string; expected: string; actual: string; explanation: string }[];
};

const COLORS: Record<FindingStatus, [number, number, number]> = {
  OK: [0.13, 0.5, 0.33],
  MISMATCH: [0.75, 0.2, 0.15],
  MISSING: [0.78, 0.45, 0.05],
  UNCONFIGURED: [0.45, 0.45, 0.5],
};
const LABELS: Record<FindingStatus, string> = { OK: "OK", MISMATCH: "ÉCART", MISSING: "MANQUANT", UNCONFIGURED: "NON PARAMÉTRÉ" };
const GROUP_TITLES = {
  EXPECTED: "Comparaison avec la paie attendue",
  HOURS: "Heures payées",
  TOTALS: "Totaux du bulletin",
  RATE_CHANGE: "Taux modifiés depuis le mois précédent",
  ARITHMETIC: "Calcul de chaque ligne",
} as const;

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of winAnsi(text).split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

export async function buildReportPdf(d: ReportData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(winAnsi(d.title));
  doc.setProducer("VérifMaPaie");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.42, 0.42, 0.46);
  const M = 48;
  const W = 595 - 2 * M;
  let page: PDFPage = doc.addPage([595, 842]);
  let y = 842 - M;

  const ensure = (h: number) => {
    if (y - h < M + 20) {
      page = doc.addPage([595, 842]);
      y = 842 - M;
    }
  };
  const text = (s: string, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; width?: number; gap?: number } = {}) => {
    const size = opts.size ?? 10;
    const f = opts.f ?? font;
    for (const l of wrap(s, f, size, opts.width ?? W)) {
      ensure(size + 4);
      page.drawText(l, { x: opts.x ?? M, y: y - size, size, font: f, color: opts.color ?? ink });
      y -= size + (opts.gap ?? 4);
    }
  };

  // En-tête
  page.drawRectangle({ x: M, y: y - 4, width: 28, height: 4, color: rgb(0.98, 0.8, 0.2) });
  y -= 14;
  text("VérifMaPaie — rapport de contrôle", { size: 9, f: bold, color: muted });
  y -= 4;
  text(d.title, { size: 20, f: bold });
  text(d.subtitle, { size: 10, color: muted });
  y -= 10;

  // Score
  ensure(70);
  const scoreColor = d.score == null ? COLORS.UNCONFIGURED : d.score >= 90 ? COLORS.OK : d.score >= 70 ? COLORS.MISSING : COLORS.MISMATCH;
  page.drawRectangle({ x: M, y: y - 60, width: W, height: 60, color: rgb(0.96, 0.95, 0.92) });
  page.drawText(d.score == null ? "-" : `${d.score}/100`, { x: M + 16, y: y - 40, size: 24, font: bold, color: rgb(...scoreColor) });
  const sumLines = wrap(d.summary, font, 10, W - 150);
  sumLines.slice(0, 3).forEach((l, i) => page.drawText(l, { x: M + 130, y: y - 22 - i * 13, size: 10, font, color: ink }));
  y -= 72;
  text(`${d.toleranceLabel} · généré le ${d.generatedAt}`, { size: 8, color: muted });
  y -= 8;

  for (const [key, title] of Object.entries(GROUP_TITLES)) {
    const rows = d.findings.filter((f) => groupOf(f.code) === key);
    if (!rows.length) continue;
    ensure(40);
    y -= 6;
    text(title.toUpperCase(), { size: 9, f: bold, color: muted });
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: M + W, y: y + 2 }, thickness: 0.5, color: rgb(0.85, 0.85, 0.85) });
    y -= 4;
    for (const f of rows) {
      const exp = wrap(f.explanation, font, 8.5, W - 90);
      ensure(16 + exp.length * 11);
      const c = rgb(...COLORS[f.status]);
      page.drawText(winAnsi(LABELS[f.status]), { x: M, y: y - 10, size: 7.5, font: bold, color: c });
      const label = wrap(f.label, bold, 10, W - 200)[0];
      page.drawText(label, { x: M + 90, y: y - 10, size: 10, font: bold, color: ink });
      const vals = winAnsi(f.expected || f.actual ? `attendu ${f.expected} · lu ${f.actual}` : "");
      if (vals) page.drawText(vals, { x: M + W - font.widthOfTextAtSize(vals, 9), y: y - 10, size: 9, font, color: ink });
      y -= 15;
      for (const l of exp) {
        page.drawText(l, { x: M + 90, y: y - 8.5, size: 8.5, font, color: muted });
        y -= 11;
      }
      y -= 5;
    }
  }

  y -= 10;
  text(d.disclaimer, { size: 8, color: muted });

  const pages = doc.getPages();
  pages.forEach((pg, i) => {
    const label = `${i + 1} / ${pages.length}`;
    pg.drawText(label, { x: 595 - M - font.widthOfTextAtSize(label, 8), y: 24, size: 8, font, color: muted });
  });
  return doc.save();
}
