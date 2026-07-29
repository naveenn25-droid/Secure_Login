import jwt from 'jsonwebtoken';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import crypto from 'crypto';
import { AuditEventType } from '../types/audit';
import { env } from '../config/env';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';
import {
  hashPassword,
  verifyPassword,
  dummyVerifyPassword,
  generateRandomToken,
  hashToken,
  encryptMfaSecret,
  decryptMfaSecret,
  generateRecoveryCodes,
} from '../utils/security';
import { isPasswordPwned } from '../utils/hibp';
import { AuditService } from './audit.service';

interface RequestContext {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

export class AuthService {
  /**
   * User Registration
   */
  static async register(
    data: { username: string; email: string; password: string },
    ctx: RequestContext
  ) {
    // Check if user or email already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: data.email }, { username: data.username }],
      },
    });

    if (existingUser) {
      // Uniform generic response or specific anti-enumeration error
      const err = new Error('Username or email is already registered');
      (err as any).status = 400;
      (err as any).code = 'USER_EXISTS';
      (err as any).isPublic = true;
      throw err;
    }

    // Check Have I Been Pwned database
    const pwned = await isPasswordPwned(data.password);
    if (pwned) {
      const err = new Error(
        'This password has appeared in a known data breach. Please choose a more secure password.'
      );
      (err as any).status = 400;
      (err as any).code = 'PASSWORD_BREACHED';
      (err as any).isPublic = true;
      throw err;
    }

    // Hash password with Argon2id + Pepper
    const passwordHash = await hashPassword(data.password);

    // Create verification token (32 bytes) and expiry (24 hours)
    const verificationTokenRaw = generateRandomToken(32);
    const emailVerificationTokenHash = hashToken(verificationTokenRaw);
    const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const user = await prisma.user.create({
      data: {
        username: data.username,
        email: data.email,
        passwordHash,
        emailVerified: false,
        emailVerificationTokenHash,
        emailVerificationExpires,
      },
      select: {
        id: true,
        username: true,
        email: true,
        emailVerified: true,
        createdAt: true,
      },
    });

    await AuditService.log({
      userId: user.id,
      eventType: AuditEventType.REGISTER,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { username: user.username, email: user.email },
    });

    logger.info({ userId: user.id, verificationTokenRaw }, '✉️ Verification email token generated');

    return {
      user,
      verificationTokenRaw,
    };
  }

  /**
   * Verify Email Address
   */
  static async verifyEmail(token: string, ctx: RequestContext) {
    const tokenHash = hashToken(token);

    const user = await prisma.user.findFirst({
      where: {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: { gt: new Date() },
      },
    });

    if (!user) {
      const err = new Error('Invalid or expired email verification token');
      (err as any).status = 400;
      (err as any).code = 'INVALID_VERIFICATION_TOKEN';
      (err as any).isPublic = true;
      throw err;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationTokenHash: null,
        emailVerificationExpires: null,
      },
    });

    await AuditService.log({
      userId: user.id,
      eventType: AuditEventType.EMAIL_VERIFIED,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { message: 'Email successfully verified' };
  }

  /**
   * Resend Email Verification Token
   */
  static async resendVerification(userId: string, ctx: RequestContext) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      const err = new Error('User not found');
      (err as any).status = 404;
      (err as any).isPublic = true;
      throw err;
    }

    if (user.emailVerified) {
      return { message: 'Email is already verified' };
    }

    const verificationTokenRaw = generateRandomToken(32);
    const emailVerificationTokenHash = hashToken(verificationTokenRaw);
    const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationTokenHash,
        emailVerificationExpires,
      },
    });

    logger.info({ userId: user.id, verificationTokenRaw }, '✉️ Resent verification email token');

    return {
      message: 'A new verification link has been generated.',
      verificationTokenRaw,
    };
  }

  /**
   * Login with Constant-Time Anti-Enumeration and Dual IP+Account Lockout
   */
  static async login(
    data: { email: string; password: string; mfaCode?: string },
    ctx: RequestContext
  ) {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    // Anti-Enumeration: If user does not exist, execute dummy Argon2 verify (~250-300ms)
    if (!user) {
      await dummyVerifyPassword(data.password);
      await AuditService.log({
        eventType: AuditEventType.LOGIN_FAILURE,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { email: data.email, reason: 'user_not_found' },
      });

      const err = new Error('Invalid email or password');
      (err as any).status = 401;
      (err as any).code = 'INVALID_CREDENTIALS';
      (err as any).isPublic = true;
      throw err;
    }

    // Check Account Lockout
    if (user.accountLockedUntil && user.accountLockedUntil > new Date()) {
      await AuditService.log({
        userId: user.id,
        eventType: AuditEventType.LOGIN_FAILURE,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { reason: 'account_locked' },
      });

      const err = new Error('Account is temporarily locked due to multiple failed login attempts. Please try again later.');
      (err as any).status = 423;
      (err as any).code = 'ACCOUNT_LOCKED';
      (err as any).isPublic = true;
      throw err;
    }

    // Verify Password
    const isPasswordValid = await verifyPassword(data.password, user.passwordHash);

    if (!isPasswordValid) {
      const failedAttempts = user.failedLoginAttempts + 1;
      let accountLockedUntil: Date | null = null;

      // Lock account for 15 minutes after 5 failed attempts
      if (failedAttempts >= 5) {
        accountLockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        await AuditService.log({
          userId: user.id,
          eventType: AuditEventType.ACCOUNT_LOCKED,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { failedAttempts },
        });
      }

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: failedAttempts,
          accountLockedUntil,
        },
      });

      await AuditService.log({
        userId: user.id,
        eventType: AuditEventType.LOGIN_FAILURE,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { failedAttempts, reason: 'wrong_password' },
      });

      const err = new Error('Invalid email or password');
      (err as any).status = 401;
      (err as any).code = 'INVALID_CREDENTIALS';
      (err as any).isPublic = true;
      throw err;
    }

    // MFA Check if enabled
    if (user.mfaEnabled) {
      if (!data.mfaCode) {
        return {
          mfaRequired: true,
          userId: user.id,
        };
      }

      const decryptedSecret = decryptMfaSecret(user.mfaSecretEncrypted!);
      const isMfaValid = speakeasy.totp.verify({
        secret: decryptedSecret,
        encoding: 'base32',
        token: data.mfaCode,
        window: 1,
      });

      if (!isMfaValid) {
        await AuditService.log({
          userId: user.id,
          eventType: AuditEventType.LOGIN_FAILURE,
          ip: ctx.ip,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { reason: 'invalid_mfa_code' },
        });

        const err = new Error('Invalid MFA code');
        (err as any).status = 401;
        (err as any).code = 'INVALID_MFA_CODE';
        (err as any).isPublic = true;
        throw err;
      }
    }

    // Reset failed login counters & update lastLoginAt
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        accountLockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    // Enforce Concurrent Session Limit (Max 5 active refresh tokens per user)
    const activeTokens = await prisma.refreshToken.findMany({
      where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'asc' },
    });

    if (activeTokens.length >= 5) {
      const oldestToken = activeTokens[0];
      await prisma.refreshToken.update({
        where: { id: oldestToken.id },
        data: { revokedAt: new Date() },
      });
    }

    // Generate JWT Access Token (15 minutes)
    const accessToken = jwt.sign(
      {
        sub: user.id,
        username: user.username,
        email: user.email,
        tokenVersion: user.tokenVersion,
      },
      env.JWT_SECRET,
      { expiresIn: '15m', algorithm: 'HS256' }
    );

    // Generate Rotatable Refresh Token (7 days)
    const refreshTokenRaw = generateRandomToken(32);
    const tokenHash = hashToken(refreshTokenRaw);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash,
        expiresAt,
        userAgent: ctx.userAgent,
        ipAddress: ctx.ip,
      },
    });

    await AuditService.log({
      userId: user.id,
      eventType: AuditEventType.LOGIN_SUCCESS,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return {
      mfaRequired: false,
      accessToken,
      refreshTokenRaw,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        emailVerified: user.emailVerified,
        mfaEnabled: user.mfaEnabled,
      },
    };
  }

  /**
   * Refresh Token Rotation & Family Reuse Detection
   */
  static async refreshToken(rawRefreshToken: string, ctx: RequestContext) {
    const tokenHash = hashToken(rawRefreshToken);

    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!tokenRecord) {
      const err = new Error('Invalid or expired refresh token');
      (err as any).status = 401;
      (err as any).code = 'INVALID_REFRESH_TOKEN';
      (err as any).isPublic = true;
      throw err;
    }

    // TOKEN REUSE DETECTED! Token was already revoked.
    // Immediately revoke entire token family to prevent session hijacking.
    if (tokenRecord.revokedAt !== null) {
      await prisma.refreshToken.updateMany({
        where: { familyId: tokenRecord.familyId },
        data: { revokedAt: new Date() },
      });

      await AuditService.log({
        userId: tokenRecord.userId,
        eventType: AuditEventType.TOKEN_REUSE_DETECTED,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { familyId: tokenRecord.familyId },
      });

      const err = new Error('Security alert: Refresh token reuse detected. All sessions in this family have been revoked.');
      (err as any).status = 401;
      (err as any).code = 'TOKEN_REUSE_DETECTED';
      (err as any).isPublic = true;
      throw err;
    }

    // Check Expiration
    if (tokenRecord.expiresAt < new Date()) {
      const err = new Error('Refresh token has expired');
      (err as any).status = 401;
      (err as any).code = 'REFRESH_TOKEN_EXPIRED';
      (err as any).isPublic = true;
      throw err;
    }

    // Rotate Refresh Token: Revoke current token and issue new one in same family
    const newRefreshTokenRaw = generateRandomToken(32);
    const newTokenHash = hashToken(newRefreshTokenRaw);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const newTokenRecord = await prisma.refreshToken.create({
      data: {
        userId: tokenRecord.userId,
        familyId: tokenRecord.familyId,
        tokenHash: newTokenHash,
        expiresAt,
        userAgent: ctx.userAgent,
        ipAddress: ctx.ip,
      },
    });

    await prisma.refreshToken.update({
      where: { id: tokenRecord.id },
      data: {
        revokedAt: new Date(),
        replacedByTokenId: newTokenRecord.id,
      },
    });

    // Generate new Access JWT
    const accessToken = jwt.sign(
      {
        sub: tokenRecord.user.id,
        username: tokenRecord.user.username,
        email: tokenRecord.user.email,
        tokenVersion: tokenRecord.user.tokenVersion,
      },
      env.JWT_SECRET,
      { expiresIn: '15m', algorithm: 'HS256' }
    );

    return {
      accessToken,
      newRefreshTokenRaw,
    };
  }

  /**
   * Logout User
   */
  static async logout(rawRefreshToken: string | undefined, userId: string | undefined, ctx: RequestContext) {
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    if (userId) {
      await AuditService.log({
        userId,
        eventType: AuditEventType.LOGOUT,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
    }

    return { message: 'Successfully logged out' };
  }

  /**
   * Forgot Password - Request Reset Link (Anti-Enumeration)
   */
  static async forgotPassword(email: string, ctx: RequestContext) {
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      await AuditService.log({
        eventType: AuditEventType.PASSWORD_RESET_REQUEST,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { email, result: 'email_not_found' },
      });

      return { message: 'If an account with that email exists, a password reset link has been sent.' };
    }

    const resetTokenRaw = generateRandomToken(32);
    const passwordResetTokenHash = hashToken(resetTokenRaw);
    const passwordResetExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetTokenHash,
        passwordResetExpires,
      },
    });

    await AuditService.log({
      userId: user.id,
      eventType: AuditEventType.PASSWORD_RESET_REQUEST,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    logger.info({ userId: user.id, resetTokenRaw }, '🔑 Password reset token generated');

    return {
      message: 'If an account with that email exists, a password reset link has been sent.',
      resetTokenRaw, // Exposed in dev logs/response for automated testing
    };
  }

  /**
   * Reset Password with Token
   */
  static async resetPassword(data: { token: string; newPassword: string }, ctx: RequestContext) {
    const tokenHash = hashToken(data.token);

    const user = await prisma.user.findFirst({
      where: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpires: { gt: new Date() },
      },
    });

    if (!user) {
      const err = new Error('Invalid or expired password reset token');
      (err as any).status = 400;
      (err as any).code = 'INVALID_RESET_TOKEN';
      (err as any).isPublic = true;
      throw err;
    }

    // Check HIBP breach status
    const pwned = await isPasswordPwned(data.newPassword);
    if (pwned) {
      const err = new Error('This password has appeared in a known data breach. Please choose a different password.');
      (err as any).status = 400;
      (err as any).code = 'PASSWORD_BREACHED';
      (err as any).isPublic = true;
      throw err;
    }

    const newPasswordHash = await hashPassword(data.newPassword);

    // Update password, clear tokens, increment tokenVersion, update passwordChangedAt
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        passwordResetTokenHash: null,
        passwordResetExpires: null,
        tokenVersion: { increment: 1 },
        passwordChangedAt: new Date(),
      },
    });

    // Revoke all active refresh tokens for the user
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await AuditService.log({
      userId: user.id,
      eventType: AuditEventType.PASSWORD_RESET_SUCCESS,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { message: 'Password reset successful. Please log in with your new password.' };
  }

  /**
   * Change Password (Authenticated)
   */
  static async changePassword(
    userId: string,
    data: { currentPassword: string; newPassword: string },
    ctx: RequestContext
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      const err = new Error('User not found');
      (err as any).status = 404;
      (err as any).isPublic = true;
      throw err;
    }

    const isCurrentValid = await verifyPassword(data.currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      const err = new Error('Current password is incorrect');
      (err as any).status = 400;
      (err as any).code = 'INVALID_CURRENT_PASSWORD';
      (err as any).isPublic = true;
      throw err;
    }

    const pwned = await isPasswordPwned(data.newPassword);
    if (pwned) {
      const err = new Error('This password has appeared in a known data breach. Please choose a different password.');
      (err as any).status = 400;
      (err as any).code = 'PASSWORD_BREACHED';
      (err as any).isPublic = true;
      throw err;
    }

    const newPasswordHash = await hashPassword(data.newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
        passwordChangedAt: new Date(),
      },
    });

    // Revoke all sessions except optional current family if desired
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await AuditService.log({
      userId: user.id,
      eventType: AuditEventType.PASSWORD_CHANGE,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { message: 'Password changed successfully. Please log in again.' };
  }

  /**
   * Initiate MFA Setup
   */
  static async setupMFA(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    const secret = speakeasy.generateSecret({
      name: `SecureAuthApp (${user.email})`,
      length: 20,
    });

    const qrCodeUrl = await qrcode.toDataURL(secret.otpauth_url!);

    return {
      secret: secret.base32,
      qrCodeUrl,
    };
  }

  /**
   * Verify and Enable MFA + Issue 8 Single-Use Recovery Codes
   */
  static async enableMFA(userId: string, tempSecret: string, token: string, ctx: RequestContext) {
    const isValid = speakeasy.totp.verify({
      secret: tempSecret,
      encoding: 'base32',
      token,
      window: 1,
    });

    if (!isValid) {
      const err = new Error('Invalid MFA verification code');
      (err as any).status = 400;
      (err as any).code = 'INVALID_MFA_CODE';
      (err as any).isPublic = true;
      throw err;
    }

    const encryptedSecret = encryptMfaSecret(tempSecret);

    // Generate 8 single-use recovery codes
    const { rawCodes, hashedCodes } = generateRecoveryCodes(8);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          mfaEnabled: true,
          mfaSecretEncrypted: encryptedSecret,
        },
      }),
      // Delete old recovery codes if re-enabling
      prisma.mFARecoveryCode.deleteMany({ where: { userId } }),
      // Insert new recovery codes
      prisma.mFARecoveryCode.createMany({
        data: hashedCodes.map((codeHash) => ({
          userId,
          codeHash,
        })),
      }),
    ]);

    await AuditService.log({
      userId,
      eventType: AuditEventType.MFA_ENABLED,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return {
      message: 'MFA successfully enabled',
      recoveryCodes: rawCodes,
    };
  }

  /**
   * Disable MFA
   */
  static async disableMFA(userId: string, password: string, ctx: RequestContext) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    const isValidPassword = await verifyPassword(password, user.passwordHash);
    if (!isValidPassword) {
      const err = new Error('Incorrect password');
      (err as any).status = 400;
      (err as any).code = 'INVALID_CREDENTIALS';
      (err as any).isPublic = true;
      throw err;
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          mfaEnabled: false,
          mfaSecretEncrypted: null,
        },
      }),
      prisma.mFARecoveryCode.deleteMany({ where: { userId } }),
    ]);

    await AuditService.log({
      userId,
      eventType: AuditEventType.MFA_DISABLED,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
    });

    return { message: 'MFA successfully disabled' };
  }

  /**
   * User Sessions Retrieval & Remote Revocation
   */
  static async getUserSessions(userId: string) {
    return prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        familyId: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  static async revokeSession(userId: string, sessionId: string) {
    const session = await prisma.refreshToken.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      const err = new Error('Session not found or unauthorized');
      (err as any).status = 404;
      (err as any).isPublic = true;
      throw err;
    }

    await prisma.refreshToken.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return { message: 'Session successfully revoked' };
  }
}
