import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Token format: v1.<iv b64>.<auth tag b64>.<ciphertext b64>
const VERSION = "v1";

function keyBytes(keyB64: string): Buffer {
  const key = Buffer.from(keyB64, "base64");
  if (key.length !== 32) throw new Error("Encryption key must be 32 bytes (base64-encoded).");
  return key;
}

export function encryptSecret(plain: string, keyB64: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(keyB64), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), ciphertext.toString("base64")].join(".");
}

export function decryptSecret(token: string, keyB64: string): string {
  const [version, iv, tag, ciphertext] = token.split(".");
  if (version !== VERSION || !iv || !tag || !ciphertext) throw new Error("Unrecognized secret format.");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(keyB64), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}

export function getEncryptionKey(): string {
  const key = process.env.PORTSNIPER_ENCRYPTION_KEY;
  if (!key) throw new Error("PORTSNIPER_ENCRYPTION_KEY is not set.");
  keyBytes(key);
  return key;
}
