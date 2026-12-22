/** Nom de fichier d'un téléchargement : en-tête Content-Disposition, sinon fin de l'adresse et type MIME. */
const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "text/csv": "csv",
  "application/json": "json",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function downloadName(disposition: string | null, url: string, mime: string | null): string {
  let name: string | null = null;
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(disposition ?? "");
  if (star) {
    try {
      name = decodeURIComponent(star[1].trim().replace(/^"|"$/g, ""));
    } catch {}
  }
  if (!name) name = /filename\s*=\s*"([^"]+)"/.exec(disposition ?? "")?.[1] ?? /filename\s*=\s*([^;\s]+)/.exec(disposition ?? "")?.[1] ?? null;
  if (!name) {
    const path = new URL(url, "https://x.invalid").pathname.split("/").filter(Boolean);
    name = path.slice(-2).join("-") || "document";
  }
  // Pas de chemin ni de caractère interdit dans le nom écrit sur l'appareil
  name = name.replace(/[/\\?%*:|"<>\u0000-\u001f]/g, "-").replace(/^\.+/, "").slice(0, 120) || "document";
  const ext = EXT[(mime ?? "").split(";")[0].trim().toLowerCase()];
  if (ext && !name.toLowerCase().endsWith(`.${ext}`)) name += `.${ext}`;
  return name;
}
