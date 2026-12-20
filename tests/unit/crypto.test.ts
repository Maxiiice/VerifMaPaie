import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptBuffer, decryptString, encryptBuffer, encryptString, safeEqual, sha256 } from "@/lib/crypto";

const key = randomBytes(32);

describe("chiffrement AES-256-GCM", () => {
  it("chiffre et déchiffre un buffer", () => {
    const plain = Buffer.from("%PDF-1.7 bulletin de paie");
    const enc = encryptBuffer(plain, key);
    expect(enc.subarray(0, plain.length).equals(plain)).toBe(false);
    expect(decryptBuffer(enc, key).equals(plain)).toBe(true);
  });

  it("utilise un IV différent à chaque chiffrement", () => {
    expect(encryptString("abc", key)).not.toBe(encryptString("abc", key));
  });

  it("refuse une donnée altérée (tag d'authentification)", () => {
    const enc = encryptBuffer(Buffer.from("montant 1 234,56"), key);
    enc[enc.length - 1] ^= 0xff;
    expect(() => decryptBuffer(enc, key)).toThrow();
  });

  it("refuse une mauvaise clé", () => {
    const enc = encryptString("secret", key);
    expect(() => decryptString(enc, randomBytes(32))).toThrow();
  });

  it("utilitaires", () => {
    expect(sha256("a")).toHaveLength(64);
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
  });
});
