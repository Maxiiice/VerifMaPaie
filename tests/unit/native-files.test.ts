import { describe, expect, it } from "vitest";
import { downloadName } from "@/lib/native/filename";

describe("nom du fichier enregistré depuis l'application", () => {
  it("Content-Disposition, encodé ou non", () => {
    expect(downloadName(`attachment; filename="rapport-2026-03.pdf"`, "/app/bulletins/x/rapport", "application/pdf")).toBe("rapport-2026-03.pdf");
    expect(downloadName(`attachment; filename*=UTF-8''r%C3%A9capitulatif%20mars.csv`, "/x", "text/csv; charset=utf-8")).toBe("récapitulatif mars.csv");
    expect(downloadName(`inline; filename=bulletin.pdf`, "/x", "application/pdf")).toBe("bulletin.pdf");
  });

  it("sans en-tête : fin de l'adresse et extension du type", () => {
    expect(downloadName(null, "https://site.fr/app/bulletins/cm123/fichier", "application/pdf")).toBe("cm123-fichier.pdf");
    expect(downloadName(null, "/app/heures/export/csv?mois=2026-03", "text/csv")).toBe("export-csv.csv");
  });

  it("aucun chemin ni caractère interdit", () => {
    expect(downloadName(`attachment; filename="../../etc/passwd"`, "/x", null)).toBe("-..-etc-passwd");
    expect(downloadName(`attachment; filename="a:b*c?.pdf"`, "/x", "application/pdf")).toBe("a-b-c-.pdf");
  });
});
