import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Chiffrement symétrique AES-256-GCM.
 * Format binaire : [version:1][iv:12][tag:16][ciphertext]
 */
const VERSION = 1;
const IV_LEN = 12;
const TAG_LEN = 16;

function key(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error("ENCRYPTION_KEY manquant");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("ENCRYPTION_KEY doit faire 32 octets");
  return buf;
}

export function encryptBuffer(plain: Buffer, k: Buffer = key()): Buffer {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), enc]);
}

export function decryptBuffer(payload: Buffer, k: Buffer = key()): Buffer {
  if (payload.length < 1 + IV_LEN + TAG_LEN || payload[0] !== VERSION) {
    throw new Error("Charge chiffrée invalide");
  }
  const iv = payload.subarray(1, 1 + IV_LEN);
  const tag = payload.subarray(1 + IV_LEN, 1 + IV_LEN + TAG_LEN);
  const data = payload.subarray(1 + IV_LEN + TAG_LEN);
  const decipher = createDecipheriv("aes-256-gcm", k, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

export function encryptString(text: string, k?: Buffer): string {
  return encryptBuffer(Buffer.from(text, "utf8"), k).toString("base64");
}

export function decryptString(b64: string, k?: Buffer): string {
  return decryptBuffer(Buffer.from(b64, "base64"), k).toString("utf8");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
