import "server-only";
import path from "node:path";
import { env } from "@/lib/env";
import { flag } from "@/lib/server/settings";

/**
 * Extraction du texte d'un bulletin : pdf-parse pour les PDF « texte »,
 * repli OCR tesseract.js (langue fra) pour les scans et les photos.
 * Tout se passe sur le serveur : le document ne quitte jamais la machine.
 * Seul le modèle de langue OCR est téléchargé une fois (sans aucune donnée utilisateur)
 * si TESSDATA_PATH ne pointe pas vers un fra.traineddata local.
 */

export type Extraction = { text: string; method: "PDF_TEXT" | "OCR" };

const MIN_TEXT = 60;

export function sniffMime(buf: Uint8Array): "application/pdf" | "image/png" | "image/jpeg" | "image/webp" | null {
  const b = buf;
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

async function ocr(images: (Uint8Array | Buffer)[]): Promise<string> {
  if (!(await flag("ocr"))) throw new Error("OCR désactivé par un administrateur");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("fra", 1, {
    ...(env().TESSDATA_PATH ? { langPath: env().TESSDATA_PATH, gzip: false } : {}),
    cachePath: path.join(env().STORAGE_DIR, "tessdata"),
  });
  try {
    const out: string[] = [];
    for (const img of images) {
      const { data } = await worker.recognize(Buffer.from(img));
      out.push(data.text);
    }
    return out.join("\n");
  } finally {
    await worker.terminate();
  }
}

export async function extractText(buf: Buffer, mime: string): Promise<Extraction> {
  if (mime === "application/pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buf) });
    try {
      const res = await parser.getText({ pageJoiner: "" });
      if (res.text.replace(/\s+/g, "").length >= MIN_TEXT) return { text: res.text, method: "PDF_TEXT" };
      // PDF scanné : rendu des pages en images puis OCR
      const shots = await parser.getScreenshot({ scale: 2, imageDataUrl: false, imageBuffer: true, first: 4 });
      return { text: await ocr(shots.pages.map((p) => p.data)), method: "OCR" };
    } finally {
      await parser.destroy();
    }
  }
  return { text: await ocr([buf]), method: "OCR" };
}

/** Texte de chaque page d'un PDF (sans OCR) ; null si le PDF n'a pas de couche texte exploitable. */
export async function extractPdfPages(buf: Buffer): Promise<string[] | null> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buf) });
  try {
    const res = await parser.getText({ pageJoiner: "" });
    if (res.text.replace(/\s+/g, "").length < MIN_TEXT) return null;
    return res.pages.map((pg) => pg.text);
  } finally {
    await parser.destroy();
  }
}
