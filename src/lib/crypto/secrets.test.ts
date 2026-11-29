import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { decryptSecret, encryptSecret, getEncryptionKey } from "./secrets";

const key = randomBytes(32).toString("base64");

describe("secrets", () => {
  it("round-trips", () => {
    expect(decryptSecret(encryptSecret("consumer-key-123", key), key)).toBe("consumer-key-123");
  });

  it("uses a fresh IV each time", () => {
    expect(encryptSecret("same", key)).not.toBe(encryptSecret("same", key));
  });

  it("rejects tampered ciphertext", () => {
    const [v, iv, tag, ct] = encryptSecret("secret", key).split(".");
    const bytes = Buffer.from(ct, "base64");
    bytes[0] ^= 0xff;
    expect(() => decryptSecret([v, iv, tag, bytes.toString("base64")].join("."), key)).toThrow();
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => encryptSecret("x", randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
  });

  it("getEncryptionKey requires PORTSNIPER_ENCRYPTION_KEY", () => {
    vi.stubEnv("PORTSNIPER_ENCRYPTION_KEY", "");
    expect(() => getEncryptionKey()).toThrow(/PORTSNIPER_ENCRYPTION_KEY/);
    vi.stubEnv("PORTSNIPER_ENCRYPTION_KEY", key);
    expect(getEncryptionKey()).toBe(key);
    vi.unstubAllEnvs();
  });
});
