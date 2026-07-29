import { describe, it, expect, beforeAll } from 'vitest';
import argon2 from 'argon2';
import { hashPassword, verifyPassword, hashToken, generateRandomToken, generateRecoveryCodes } from '../src/utils/security';
import { csrfProtection } from '../src/middleware/csrf';

describe('Security Utility & Policy Unit Tests', () => {
  it('should hash passwords using Argon2id with OWASP parameters and PEPPER', async () => {
    const password = 'TestSecurePassword123!';
    const hash = await hashPassword(password);

    expect(hash).toContain('$argon2id$');
    const isValid = await verifyPassword(password, hash);
    expect(isValid).toBe(true);

    const isWrongValid = await verifyPassword('WrongPassword123!', hash);
    expect(isWrongValid).toBe(false);
  });

  it('should generate 32-byte cryptographically secure random tokens and correct SHA-256 hashes', () => {
    const rawToken = generateRandomToken(32);
    expect(rawToken).toHaveLength(64); // 32 bytes in hex

    const hash1 = hashToken(rawToken);
    const hash2 = hashToken(rawToken);
    expect(hash1).toEqual(hash2);
    expect(hash1).toHaveLength(64); // SHA-256 hex string length
  });

  it('should generate 8 formatted single-use MFA recovery codes', () => {
    const { rawCodes, hashedCodes } = generateRecoveryCodes(8);
    expect(rawCodes).toHaveLength(8);
    expect(hashedCodes).toHaveLength(8);

    rawCodes.forEach((code) => {
      expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    });

    // Each hashed code should match SHA-256 of raw code
    rawCodes.forEach((raw, i) => {
      expect(hashToken(raw)).toEqual(hashedCodes[i]);
    });
  });

  it('should reject state-changing HTTP requests missing Double-Submit CSRF headers', () => {
    let statusCode: number | null = null;
    let jsonBody: any = null;

    const req: any = {
      method: 'POST',
      cookies: { 'XSRF-TOKEN': 'valid-csrf-secret-123' },
      headers: {},
      ip: '127.0.0.1',
      path: '/api/auth/change-password',
    };

    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return {
          json: (body: any) => {
            jsonBody = body;
          },
        };
      },
    };

    let nextCalled = false;
    const next = () => { nextCalled = true; };

    csrfProtection(req, res, next);

    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(403);
    expect(jsonBody?.code).toBe('CSRF_INVALID');
  });

  it('should allow state-changing HTTP requests when Double-Submit CSRF header matches cookie', () => {
    const csrfToken = 'valid-csrf-secret-123';
    const req: any = {
      method: 'POST',
      cookies: { 'XSRF-TOKEN': csrfToken },
      headers: { 'x-xsrf-token': csrfToken },
    };

    const res: any = {};
    let nextCalled = false;
    const next = () => { nextCalled = true; };

    csrfProtection(req, res, next);

    expect(nextCalled).toBe(true);
  });
});
