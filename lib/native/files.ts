import { downloadName } from "./filename";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",", 2)[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Téléchargement dans l'application : la vue web ne sait pas enregistrer un fichier.
 * Le fichier est récupéré avec la session, écrit dans le cache de l'application, puis proposé dans la
 * feuille de partage du système (Enregistrer dans Fichiers, Drive, e-mail…).
 * Renvoie false si l'adresse n'est pas un fichier (page HTML) : l'appelant navigue alors normalement.
 */
export async function shareDownload(href: string): Promise<boolean> {
  const res = await fetch(href, { credentials: "include" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const mime = res.headers.get("content-type");
  if (mime?.startsWith("text/html")) return false;
  const name = downloadName(res.headers.get("content-disposition"), href, mime);
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  const { uri } = await Filesystem.writeFile({ path: `partage/${name}`, data: await blobToBase64(await res.blob()), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ title: name, files: [uri], dialogTitle: "Enregistrer ou partager" });
  } catch (e) {
    // Feuille fermée sans choix : pas une erreur
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e;
  }
  return true;
}
