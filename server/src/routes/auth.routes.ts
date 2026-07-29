import { Router, Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { AuthController } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { csrfProtection } from '../middleware/csrf';
import { authLimiter, passwordResetLimiter, mfaLimiter } from '../middleware/rateLimiter';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  mfaVerifySchema,
} from '../schemas/auth.schema';

function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      next(error);
    }
  };
}

const router = Router();

// CSRF Token retrieval
router.get('/csrf-token', AuthController.getCsrfToken);

// Public Auth Endpoints
router.post('/register', authLimiter, csrfProtection, validate(registerSchema), AuthController.register);
router.post('/login', authLimiter, csrfProtection, validate(loginSchema), AuthController.login);
router.post('/verify-email', validate(verifyEmailSchema), AuthController.verifyEmail);
router.post('/forgot-password', passwordResetLimiter, csrfProtection, validate(forgotPasswordSchema), AuthController.forgotPassword);
router.post('/reset-password', passwordResetLimiter, csrfProtection, validate(resetPasswordSchema), AuthController.resetPassword);
router.post('/refresh', AuthController.refreshToken);
router.post('/logout', AuthController.logout);

// Protected User Endpoints
router.get('/me', requireAuth, AuthController.me);
router.post('/change-password', requireAuth, csrfProtection, validate(changePasswordSchema), AuthController.changePassword);
router.post('/resend-verification', requireAuth, csrfProtection, AuthController.resendVerification);

// MFA Endpoints
router.post('/mfa/setup', requireAuth, csrfProtection, AuthController.setupMFA);
router.post('/mfa/enable', requireAuth, mfaLimiter, csrfProtection, AuthController.enableMFA);
router.post('/mfa/disable', requireAuth, csrfProtection, AuthController.disableMFA);

// Sessions & Security Activity
router.get('/sessions', requireAuth, AuthController.getSessions);
router.delete('/sessions/:sessionId', requireAuth, csrfProtection, AuthController.revokeSession);
router.get('/audit-logs', requireAuth, AuthController.getAuditLogs);

export default router;
