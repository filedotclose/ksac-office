import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const secret =
    process.env.MAILER_ENCRYPTION_SECRET ||
    process.env.JWT_SECRET ||
    "ksac_office_default_development_jwt_secret_min_32_bytes";
  return crypto.createHash("sha256").update(secret).digest();
}

/**
 * Encrypts sensitive per-login SMTP credentials using AES-256-GCM.
 */
export function encryptSmtpSecret(plaintext: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts stored AES-256-GCM SMTP credentials. Returns null if malformed or tampered.
 */
export function decryptSmtpSecret(payload: string): string | null {
  if (!payload || typeof payload !== "string") return null;
  const parts = payload.split(":");
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, encHex] = parts;
  if (!ivHex || !tagHex || !encHex) return null;

  try {
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const encrypted = Buffer.from(encHex, "hex");
    if (iv.length !== IV_LENGTH || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv(ALGORITHM, getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * Masks an App Password for safe client status display without exposing the secret.
 */
export function maskSmtpSecret(secret: string): string {
  const clean = (secret || "").replace(/\s+/g, "");
  if (!clean) return "";
  if (clean.length <= 4) return "••••";
  return `•••• •••• •••• ${clean.slice(-4)}`;
}
