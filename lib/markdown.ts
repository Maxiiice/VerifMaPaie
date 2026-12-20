/**
 * Markdown minimal et sûr pour les pages éditées dans /admin : aucun HTML brut n'est interprété,
 * les liens n'acceptent que http(s), mailto et les chemins internes.
 */
export type Inline = { t: "text"; v: string } | { t: "strong"; c: Inline[] } | { t: "em"; c: Inline[] } | { t: "code"; v: string } | { t: "link"; href: string; c: Inline[] };
export type Block =
  | { t: "h"; level: 2 | 3; c: Inline[]; id: string }
  | { t: "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] }
  | { t: "quote"; c: Inline[] }
  | { t: "hr" };

export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^(https?:\/\/|mailto:)/i.test(h)) return h;
  if (/^\/(?!\/)/.test(h) || h.startsWith("#")) return h;
  return null;
}

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  const re = /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(`([^`]+)`)|(\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > last) out.push({ t: "text", v: src.slice(last, m.index) });
    if (m[2]) out.push({ t: "strong", c: parseInline(m[2]) });
    else if (m[4]) out.push({ t: "em", c: parseInline(m[4]) });
    else if (m[6]) out.push({ t: "code", v: m[6] });
    else if (m[8]) {
      const href = safeHref(m[9]);
      out.push(href ? { t: "link", href, c: parseInline(m[8]) } : { t: "text", v: m[8] });
    }
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) });
  return out;
}

export function inlineText(c: Inline[]): string {
  return c.map((i) => (i.t === "text" || i.t === "code" ? i.v : inlineText(i.c))).join("");
}

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join(" ")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    const h = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (h) {
      flush();
      const c = parseInline(h[2]);
      blocks.push({ t: "h", level: h[1].length >= 3 ? 3 : 2, c, id: slugify(inlineText(c)) });
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ t: "hr" });
      continue;
    }
    const list = /^([-*]|\d+[.)])\s+/.exec(trimmed);
    if (list) {
      flush();
      const kind = /\d/.test(list[1]) ? "ol" : "ul";
      const items: Inline[][] = [];
      while (i < lines.length) {
        const m = /^\s*([-*]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (!m || /\d/.test(m[1]) !== (kind === "ol")) break;
        items.push(parseInline(m[2]));
        i++;
      }
      i--;
      blocks.push({ t: kind, items });
      continue;
    }
    if (trimmed.startsWith(">")) {
      flush();
      blocks.push({ t: "quote", c: parseInline(trimmed.replace(/^>\s?/, "")) });
      continue;
    }
    para.push(trimmed);
  }
  flush();
  return blocks;
}
