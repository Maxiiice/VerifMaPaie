import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { winAnsi } from "./win-ansi";

/** Petit moteur de mise en page A4 (texte, paragraphes, tableaux) au-dessus de pdf-lib. */

export type Column = { title: string; width: number; align?: "left" | "right" };

export async function createDoc(opts: { title: string; landscape?: boolean; footer?: string }) {
  const doc = await PDFDocument.create();
  doc.setTitle(winAnsi(opts.title));
  doc.setProducer("VérifMaPaie");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = opts.landscape ? [842, 595] : [595, 842];
  const M = 48;
  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.42, 0.42, 0.46);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const width = W - 2 * M;

  const ensure = (h: number) => {
    if (y - h < M + 16) {
      page = doc.addPage([W, H]);
      y = H - M;
      return true;
    }
    return false;
  };

  const wrap = (text: string, f: PDFFont, size: number, max: number): string[] => {
    const out: string[] = [];
    for (const para of winAnsi(text).split("\n")) {
      let line = "";
      for (const word of para.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(next, size) > max && line) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  };

  const api = {
    width,
    text(s: string, o: { size?: number; bold?: boolean; muted?: boolean; gap?: number; align?: "left" | "right" } = {}) {
      const size = o.size ?? 10;
      const f = o.bold ? bold : font;
      for (const l of wrap(s, f, size, width)) {
        ensure(size + 4);
        const x = o.align === "right" ? M + width - f.widthOfTextAtSize(l, size) : M;
        page.drawText(l, { x, y: y - size, size, font: f, color: o.muted ? muted : ink });
        y -= size + (o.gap ?? 4);
      }
    },
    space(h: number) {
      y -= h;
    },
    rule() {
      ensure(8);
      page.drawLine({ start: { x: M, y }, end: { x: M + width, y }, thickness: 0.5, color: rgb(0.82, 0.82, 0.84) });
      y -= 8;
    },
    accent() {
      page.drawRectangle({ x: M, y: y - 4, width: 28, height: 4, color: rgb(0.9, 0.93, 0.33) });
      y -= 14;
    },
    table(columns: Column[], rows: string[][], o: { size?: number; boldLast?: boolean } = {}) {
      const size = o.size ?? 8.5;
      const total = columns.reduce((s, c) => s + c.width, 0);
      const widths = columns.map((c) => (c.width / total) * width);
      const drawRow = (cells: string[], f: PDFFont, shade: boolean) => {
        const wrapped = cells.map((c, i) => wrap(c, f, size, widths[i] - 6));
        const h = Math.max(...wrapped.map((w) => w.length)) * (size + 3) + 5;
        if (ensure(h)) header();
        if (shade) page.drawRectangle({ x: M, y: y - h + 2, width, height: h, color: rgb(0.96, 0.95, 0.92) });
        let x = M;
        wrapped.forEach((lines, i) => {
          lines.forEach((l, j) => {
            const tx = columns[i].align === "right" ? x + widths[i] - 3 - f.widthOfTextAtSize(l, size) : x + 3;
            page.drawText(l, { x: tx, y: y - size - 1 - j * (size + 3), size, font: f, color: ink });
          });
          x += widths[i];
        });
        y -= h;
      };
      const header = () => drawRow(columns.map((c) => c.title), bold, true);
      header();
      rows.forEach((r, i) => drawRow(r, o.boldLast && i === rows.length - 1 ? bold : font, false));
    },
    async save(): Promise<Uint8Array> {
      const pages = doc.getPages();
      pages.forEach((pg, i) => {
        const label = winAnsi(`${opts.footer ? `${opts.footer} · ` : ""}${i + 1} / ${pages.length}`);
        pg.drawText(label, { x: W - M - font.widthOfTextAtSize(label, 7.5), y: 24, size: 7.5, font, color: muted });
      });
      return doc.save();
    },
  };
  return api;
}
