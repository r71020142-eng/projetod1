import "server-only";
import crypto from "node:crypto";

const CIPHER_PREFIX = "v1:";

function resolveAes256Key(): Buffer {
  const rawKey = process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY?.trim();
  if (!rawKey) {
    throw new Error("WHATSAPP_TOKEN_ENCRYPTION_KEY_MISSING");
  }

  // Aceita 64 chars hex ou deriva determinística SHA-256 de segredo com >= 16 caracteres
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }

  if (rawKey.length < 16) {
    throw new Error("WHATSAPP_TOKEN_ENCRYPTION_KEY_TOO_SHORT");
  }

  return crypto.createHash("sha256").update(rawKey, "utf8").digest();
}

export function isEncryptionConfigured(): boolean {
  try {
    resolveAes256Key();
    return true;
  } catch {
    return false;
  }
}

export function encryptSecret(plaintext: string): string {
  const key = resolveAes256Key();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string): string {
  if (!payload || !payload.startsWith(CIPHER_PREFIX)) {
    throw new Error("INVALID_ENCRYPTED_PAYLOAD");
  }
  const parts = payload.slice(CIPHER_PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("INVALID_ENCRYPTED_PAYLOAD");
  }

  const key = resolveAes256Key();
  const iv = Buffer.from(parts[0], "base64");
  const authTag = Buffer.from(parts[1], "base64");
  const ciphertext = Buffer.from(parts[2], "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

export function hashSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret, "utf8").digest("hex");
}

export function generateHighEntropySecret(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
