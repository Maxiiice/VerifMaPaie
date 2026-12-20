import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { decryptBuffer, encryptBuffer, randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";

/**
 * Stockage des fichiers utilisateur : chiffrés AES-256-GCM (clé ENCRYPTION_KEY), sur disque,
 * hors du dossier public. Le nom de fichier est aléatoire et ne révèle rien du contenu.
 */

const root = () => path.resolve(env().STORAGE_DIR, "files");
const KEY_RE = /^[a-f0-9]{2}\/[A-Za-z0-9_-]{20,80}\.bin$/;

function resolveKey(key: string): string {
  if (!KEY_RE.test(key)) throw new Error("Clé de stockage invalide");
  return path.join(root(), key);
}

export async function putEncrypted(data: Buffer): Promise<string> {
  const id = randomToken(24);
  const shard = Buffer.from(id).toString("hex").slice(0, 2);
  const key = `${shard}/${id}.bin`;
  const file = resolveKey(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, encryptBuffer(data), { mode: 0o600 });
  return key;
}

export async function getDecrypted(key: string): Promise<Buffer> {
  return decryptBuffer(await readFile(resolveKey(key)));
}

export async function removeStored(key: string): Promise<void> {
  try {
    await rm(resolveKey(key), { force: true });
  } catch {
    // clé invalide ou fichier déjà supprimé
  }
}
