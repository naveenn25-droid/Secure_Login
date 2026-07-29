import argon2 from 'argon2';
import crypto from 'crypto';
import { env } from '../config/env';

// Precomputed dummy Argon2id hash for constant-time verification when user doesn't exist
// Hashed value of "DummyPassword123!" with pepper using Argon2id
let DUMMY_HASH: string | null = null;

async function getDummyHash(): Promise<string> {
  if (!DUMMY_HASH) {
    DUMMY_HASH = await argon2.hash('DummyPassword123!' + env.PEPPER, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
    });
  }
  return DUMMY_HASH;
}

/**
 * Hashes a password using Argon2id with server-side PEPPER
 * OWASP recommended parameters: memory 64MB, timeCost 3, parallelism 1, hashLength 32
 */
export async function hashPassword(password: string): Promise<string> {
  const pepperedPassword = password + env.PEPPER;
  return argon2.hash(pepperedPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    hashLength: 32,
  });
}

/**
 * Verifies a password using Argon2id with server-side PEPPER
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    const pepperedPassword = password + env.PEPPER;
    return await argon2.verify(hash, pepperedPassword);
  } catch (error) {
    return false;
  }
}

/**
 * Constant-time dummy verification when user is not found to prevent response timing leakage
 */
export async function dummyVerifyPassword(password: string): Promise<boolean> {
  try {
    const dummyHash = await getDummyHash();
    await argon2.verify(dummyHash, password + env.PEPPER);
  } catch (error) {
    // Ignore error
  }
  return false;
}

/**
 * Generates a cryptographically secure random token (hex format)
 */
export function generateRandomToken(bytes: number = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Computes SHA-256 hash of a string (token, recovery code)
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Encrypts an MFA secret using AES-256-GCM
 */
export function encryptMfaSecret(secret: string): string {
  const iv = crypto.randomBytes(12);
  const key = Buffer.from(env.MFA_ENCRYPTION_KEY, 'utf-8');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  
  let encrypted = cipher.update(secret, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypts an MFA secret using AES-256-GCM
 */
export function decryptMfaSecret(encryptedData: string): string {
  const [ivHex, authTagHex, encryptedText] = encryptedData.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const key = Buffer.from(env.MFA_ENCRYPTION_KEY, 'utf-8');
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

/**
 * Generates formatted recovery codes (e.g. "A1B2-C3D4-E5F6-G7H8")
 */
export function generateRecoveryCodes(count: number = 8): { rawCodes: string[]; hashedCodes: string[] } {
  const rawCodes: string[] = [];
  const hashedCodes: string[] = [];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  for (let i = 0; i < count; i++) {
    let code = '';
    const bytes = crypto.randomBytes(16);
    for (let j = 0; j < 16; j++) {
      if (j > 0 && j % 4 === 0) code += '-';
      code += chars[bytes[j] % chars.length];
    }
    rawCodes.push(code);
    hashedCodes.push(hashToken(code));
  }

  return { rawCodes, hashedCodes };
}
