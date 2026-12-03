/**
 * Client-side encryption for Secret pages (D72), with the browser's Web
 * Crypto only. A random 256-bit data key (DEK) encrypts note text with
 * AES-256-GCM. The DEK is stored only wrapped (encrypted): once with a key
 * derived from the master password (PBKDF2-SHA256), once with the recovery
 * key. A wrong password or recovery key fails the GCM check on unwrap, so no
 * separate verifier is stored. Keys never leave the browser.
 */

/** OWASP's 2023 figure for PBKDF2-HMAC-SHA256. */
export const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const RECOVERY_BYTES = 32;

/** Bytes encrypted with AES-GCM: a fresh IV and the ciphertext, both base64. */
export type Sealed = { iv: string; data: string };

/** A stored Sealed value, or null when `value` is not one. */
export function toSealed(value: unknown): Sealed | null {
  const sealed = value as Sealed | null;
  return typeof sealed?.iv === "string" && typeof sealed.data === "string"
    ? { iv: sealed.iv, data: sealed.data }
    : null;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export const randomBytes = (length: number) =>
  crypto.getRandomValues(new Uint8Array(length));

export const newSalt = () => randomBytes(SALT_BYTES);

/** The key that wraps the DEK, from the master password. Slow on purpose (about 0.5–1 s). */
export async function passwordKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}

/** The key that wraps the DEK, from the recovery key's 32 random bytes. */
export function recoveryWrapKey(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "wrapKey",
    "unwrapKey",
  ]);
}

/** A new DEK. Extractable only so it can be wrapped; the unlocked copy is not. */
export function newDataKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

export async function wrapDataKey(
  dataKey: CryptoKey,
  wrapKey: CryptoKey,
): Promise<Sealed> {
  const iv = randomBytes(IV_BYTES);
  const wrapped = await crypto.subtle.wrapKey("raw", dataKey, wrapKey, {
    name: "AES-GCM",
    iv,
  });
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(wrapped)) };
}

/**
 * The DEK from its wrapped copy; throws if `wrapKey` is wrong. `extractable`
 * only to wrap it again (new password, new recovery key).
 */
export function unwrapDataKey(
  sealed: Sealed,
  wrapKey: CryptoKey,
  extractable = false,
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "raw",
    fromBase64(sealed.data),
    wrapKey,
    { name: "AES-GCM", iv: fromBase64(sealed.iv) },
    { name: "AES-GCM", length: 256 },
    extractable,
    ["encrypt", "decrypt"],
  );
}

/**
 * Encrypts `text` with the DEK. `context` (e.g. the note id) is bound to the
 * ciphertext as additional data, so it cannot be moved to another note.
 */
export async function encryptText(
  dataKey: CryptoKey,
  text: string,
  context: string,
): Promise<Sealed> {
  const iv = randomBytes(IV_BYTES);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    dataKey,
    encoder.encode(text),
  );
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** Decrypts what `encryptText` sealed with the same `context`; throws if changed. */
export async function decryptText(
  dataKey: CryptoKey,
  sealed: Sealed,
  context: string,
): Promise<string> {
  const data = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64(sealed.iv),
      additionalData: encoder.encode(context),
    },
    dataKey,
    fromBase64(sealed.data),
  );
  return decoder.decode(data);
}

// Recovery key: 32 random bytes written in base32 (A–Z, 2–7), in groups of 4.
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function newRecoveryBytes(): Uint8Array<ArrayBuffer> {
  return randomBytes(RECOVERY_BYTES);
}

export function formatRecoveryKey(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)?.join("-") ?? out;
}

/** The recovery key's bytes; null if it is not one (spaces, dashes and case are ignored). */
export function parseRecoveryKey(text: string): Uint8Array<ArrayBuffer> | null {
  const chars = text.toUpperCase().replace(/[\s-]/g, "");
  if (chars.length !== Math.ceil((RECOVERY_BYTES * 8) / 5)) return null;
  const bytes = new Uint8Array(RECOVERY_BYTES);
  let bits = 0;
  let value = 0;
  let index = 0;
  for (const char of chars) {
    const digit = BASE32.indexOf(char);
    if (digit < 0) return null;
    value = ((value << 5) | digit) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      if (index < RECOVERY_BYTES) bytes[index++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return index === RECOVERY_BYTES ? bytes : null;
}
