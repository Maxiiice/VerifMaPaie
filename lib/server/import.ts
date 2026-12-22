import "server-only";
import { db } from "@/lib/db";
import { decryptString, encryptString } from "@/lib/crypto";
import { PDFDocument } from "pdf-lib";
import { classifyDocument, parseContractText, payslipFacts, splitContractPages, splitPayslipPages, type ContractGuess, type DocKind, type PayslipFacts } from "@/lib/import/documents";
import { buildProposal, type ImportContractDoc, type ImportPayslip, type Proposal } from "@/lib/import/proposal";
import { extractPdfPages, extractText, sniffMime, type Extraction } from "@/lib/payslip/extract";
import { detectPeriod } from "@/lib/payslip/parse";
import { todayKey } from "@/lib/time/tz";
import { logError } from "./log";
import { analyzePayslip, payslipTotals, toCheckLines } from "./payslips";
import { putEncrypted } from "./storage";

export type ImportedFile = { id: string; kind: DocKind; fileName: string; period: string | null; detail: string };

const safeName = (name: string) => name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 200) || "document";
const monthOf = (d: Date) => d.toISOString().slice(0, 7);

/**
 * Import initial, un fichier à la fois : lecture du texte (PDF ou OCR), classement bulletin / contrat.
 * Un bulletin devient un vrai bulletin (fichier chiffré, lignes lues), encore rattaché à aucun contrat ;
 * d'un contrat, on ne garde que les champs lus (chiffrés), pas le fichier.
 */
export async function importFile(userId: string, fileName: string, buf: Buffer): Promise<ImportedFile | { error: string }> {
  const mime = sniffMime(buf);
  if (!mime) return { error: "Format non pris en charge : PDF, PNG, JPEG ou WebP uniquement." };
  const name = safeName(fileName);
  let extraction: Awaited<ReturnType<typeof extractText>>;
  try {
    extraction = await extractText(buf, mime);
  } catch (e) {
    await logError({ message: `Import : lecture impossible (${e instanceof Error ? e.message : String(e)})`, path: "/app/import", userId });
    extraction = { text: "", method: "PDF_TEXT" };
  }
  const kind = extraction.text.trim() ? classifyDocument(extraction.text) : "UNKNOWN";

  // Un PDF peut regrouper plusieurs bulletins ou plusieurs contrats : découpage par numéro.
  const pages = mime === "application/pdf" && extraction.method === "PDF_TEXT" && kind !== "UNKNOWN" ? await extractPdfPages(buf).catch(() => null) : null;

  if (kind === "CONTRACT") {
    const groups = pages && pages.length > 1 ? splitContractPages(pages) : [];
    if (pages && groups.length > 1) {
      const stem = name.replace(/\.pdf$/i, "");
      const docs = [];
      for (const [i, g] of groups.entries()) {
        const guess = parseContractText(g.map((n) => pages[n]).join("\n"));
        docs.push(await addContract(userId, `${stem} (${i + 1} sur ${groups.length}).pdf`.slice(0, 200), guess));
      }
      const starts = docs.map((d) => d.guess.startDate).filter((x): x is string => !!x).sort();
      const dmy = (k: string) => k.split("-").reverse().join("/");
      return {
        id: docs[0].file.id,
        kind,
        fileName: name,
        period: null,
        detail: `${docs.length} contrats trouvés dans ce fichier${starts.length ? ` (${dmy(starts[0])} → ${dmy(starts.at(-1)!)})` : ""}`,
      };
    }
    return (await addContract(userId, name, parseContractText(extraction.text))).file;
  }
  if (kind === "UNKNOWN") {
    const doc = await db.importDoc.create({ data: { userId, kind, fileName: name } });
    return { id: doc.id, kind, fileName: name, period: null, detail: "Ni bulletin ni contrat reconnu : document ignoré" };
  }

  // Plusieurs bulletins : un bulletin enregistré par groupe de pages.
  const groups = pages ? splitPayslipPages(pages) : [];
  if (pages && groups.length > 1) {
    const src = await PDFDocument.load(buf);
    const stem = name.replace(/\.pdf$/i, "");
    const done: ImportedFile[] = [];
    for (const [i, g] of groups.entries()) {
      const out = await PDFDocument.create();
      for (const pg of await out.copyPages(src, g)) out.addPage(pg);
      const part = Buffer.from(await out.save());
      const text = g.map((n) => pages[n]).join("\n");
      done.push(await addPayslip(userId, `${stem} (${i + 1} sur ${groups.length}).pdf`.slice(0, 200), part, mime, { text, method: "PDF_TEXT" }));
    }
    const months = done.map((d) => d.period).filter((x): x is string => !!x).sort();
    const fmtM = (k: string) => k.split("-").reverse().join("/");
    return {
      id: done[0].id,
      kind: "PAYSLIP",
      fileName: name,
      period: null,
      detail: `${done.length} bulletins trouvés dans ce fichier${months.length ? ` (${fmtM(months[0])} → ${fmtM(months.at(-1)!)})` : ""}`,
    };
  }
  return addPayslip(userId, name, buf, mime, extraction);
}

/** D'un contrat, on ne garde que les champs lus (chiffrés), pas le fichier. */
async function addContract(userId: string, name: string, guess: ContractGuess): Promise<{ file: ImportedFile; guess: ContractGuess }> {
  const kind = "CONTRACT" as const;
  const doc = await db.importDoc.create({ data: { userId, kind, fileName: name, dataEnc: encryptString(JSON.stringify(guess)) } });
  const parts = [guess.employerName, guess.clientCompany && `chez ${guess.clientCompany}`, guess.startDate && `début ${guess.startDate.split("-").reverse().join("/")}`].filter(Boolean);
  return { guess, file: { id: doc.id, kind, fileName: name, period: null, detail: parts.length ? `Contrat lu : ${parts.join(", ")}` : "Contrat reconnu, peu d'informations lues" } };
}

async function addPayslip(userId: string, name: string, buf: Buffer, mime: string, extraction: Extraction): Promise<ImportedFile> {
  const period = detectPeriod(extraction.text);
  const payslip = await db.payslip.create({
    data: {
      userId,
      periodMonth: new Date(`${period ?? todayKey().slice(0, 7)}-01T00:00:00Z`),
      fileKey: await putEncrypted(buf),
      fileName: name,
      mimeType: mime,
      fileSize: buf.length,
    },
  });
  try {
    await analyzePayslip(payslip.id, false, extraction);
  } catch (e) {
    await logError({ message: `Import : analyse de bulletin (${e instanceof Error ? e.message : String(e)})`, path: "/app/import", userId });
  }
  const facts = payslipFacts(extraction.text);
  const kind = "PAYSLIP" as const;
  const doc = await db.importDoc.create({ data: { userId, kind, fileName: name, payslipId: payslip.id, dataEnc: encryptString(JSON.stringify(facts)) } });
  return { id: doc.id, kind, fileName: name, period, detail: period ? `Bulletin de ${period.split("-").reverse().join("/")}${facts.employerName ? ` · ${facts.employerName}` : ""}` : "Bulletin : mois non lu, à vérifier" };
}

function readData<T>(enc: string | null): T | null {
  if (!enc) return null;
  try {
    return JSON.parse(decryptString(enc)) as T;
  } catch {
    return null;
  }
}

export async function listImportDocs(userId: string): Promise<ImportedFile[]> {
  const docs = await db.importDoc.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { payslip: { select: { periodMonth: true, parseStatus: true } } } });
  return docs.map((d) => {
    if (d.kind === "PAYSLIP") {
      const f = readData<PayslipFacts>(d.dataEnc);
      const period = d.payslip ? monthOf(d.payslip.periodMonth) : null;
      return { id: d.id, kind: d.kind, fileName: d.fileName, period, detail: `Bulletin${period ? ` de ${period.split("-").reverse().join("/")}` : ""}${f?.employerName ? ` · ${f.employerName}` : ""}` };
    }
    if (d.kind === "CONTRACT") {
      const g = readData<ContractGuess>(d.dataEnc);
      return { id: d.id, kind: d.kind, fileName: d.fileName, period: null, detail: `Contrat${g?.employerName ? ` · ${g.employerName}` : ""}` };
    }
    return { id: d.id, kind: d.kind, fileName: d.fileName, period: null, detail: "Document non reconnu, ignoré" };
  });
}

/** Proposition calculée à partir des documents en attente (recalculée à la validation : rien ne vient du navigateur). */
export async function loadProposal(userId: string): Promise<Proposal & { unknown: string[] }> {
  const docs = await db.importDoc.findMany({ where: { userId }, include: { payslip: { include: { lines: true } } } });
  const contracts: ImportContractDoc[] = [];
  const payslips: ImportPayslip[] = [];
  const unknown: string[] = [];
  for (const d of docs) {
    if (d.kind === "CONTRACT") {
      const guess = readData<ContractGuess>(d.dataEnc);
      if (guess) contracts.push({ docId: d.id, fileName: d.fileName, guess });
    } else if (d.kind === "PAYSLIP" && d.payslip) {
      payslips.push({
        payslipId: d.payslip.id,
        fileName: d.fileName,
        period: monthOf(d.payslip.periodMonth),
        uploadedAt: d.createdAt.toISOString(),
        facts: readData<PayslipFacts>(d.dataEnc) ?? { employerName: null, clientCompany: null, siren: null },
        lines: toCheckLines(d.payslip.lines),
        totals: payslipTotals(d.payslip),
      });
    } else unknown.push(d.fileName);
  }
  return { ...buildProposal({ contracts, payslips }), unknown };
}
