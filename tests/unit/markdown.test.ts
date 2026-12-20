import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown, safeHref, slugify } from "@/lib/markdown";

describe("markdown des pages éditées", () => {
  it("découpe titres, paragraphes et listes", () => {
    const b = parseMarkdown("## Heures sup'\n\nUn **texte**\nsur deux lignes.\n\n- un\n- deux\n\n1. premier\n2. second\n\n> note\n\n---");
    expect(b.map((x) => x.t)).toEqual(["h", "p", "ul", "ol", "quote", "hr"]);
    expect(b[0]).toMatchObject({ level: 2, id: "heures-sup" });
    expect(b[2]).toMatchObject({ items: [[{ t: "text", v: "un" }], [{ t: "text", v: "deux" }]] });
  });

  it("n'interprète pas le HTML et filtre les liens dangereux", () => {
    expect(parseInline("<script>alert(1)</script>")).toEqual([{ t: "text", v: "<script>alert(1)</script>" }]);
    expect(parseInline("[x](javascript:alert(1))")[0]).toEqual({ t: "text", v: "x" });
    expect(parseInline("[x](/simulateur-brut-net)")[0]).toMatchObject({ t: "link", href: "/simulateur-brut-net" });
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("https://service-public.fr")).toBe("https://service-public.fr");
  });

  it("slugify retire accents et ponctuation", () => {
    expect(slugify("Majoration à 25 % !")).toBe("majoration-a-25");
  });
});
