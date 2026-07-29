import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit.service';
import { env } from '../config/env';

function setRefreshTokenCookie(res: Response, rawToken: string) {
  res.cookie('refreshToken', rawToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

function clearRefreshTokenCookie(res: Response) {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
  });
}

function setCsrfTokenCookie(res: Response): string {
  const csrfToken = crypto.randomBytes(24).toString('hex');
  res.cookie('XSRF-TOKEN', csrfToken, {
    httpOnly: false, // Readable by client JS for double-submit header
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });
  return csrfToken;
}

export class AuthController {
  static async getCsrfToken(req: Request, res: Response) {
    const csrfToken = setCsrfTokenCookie(res);
    res.json({ csrfToken });
  }

  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.register(req.body, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      res.status(201).json({
        message: 'Registration successful. Please check your email to verify your account.',
        user: result.user,
        verificationTokenRaw: env.NODE_ENV !== 'production' ? result.verificationTokenRaw : undefined,
      });
    } catch (error) {
      next(error);
    }
  }

  static async verifyEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.verifyEmail(req.body.token, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async resendVerification(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.resendVerification(req.user!.id, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.login(req.body, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      if (result.mfaRequired) {
        return res.json({
          mfaRequired: true,
          message: 'MFA verification required',
        });
      }

      setRefreshTokenCookie(res, result.refreshTokenRaw!);
      setCsrfTokenCookie(res);

      res.json({
        mfaRequired: false,
        accessToken: result.accessToken,
        user: result.user,
      });
    } catch (error) {
      next(error);
    }
  }

  static async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const rawRefreshToken = req.cookies.refreshToken;
      if (!rawRefreshToken) {
        return res.status(401).json({
          code: 'NO_REFRESH_TOKEN',
          message: 'Refresh token cookie missing',
          requestId: req.id,
        });
      }

      const result = await AuthService.refreshToken(rawRefreshToken, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      setRefreshTokenCookie(res, result.newRefreshTokenRaw);

      res.json({
        accessToken: result.accessToken,
      });
    } catch (error) {
      clearRefreshTokenCookie(res);
      next(error);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const rawRefreshToken = req.cookies.refreshToken;
      await AuthService.logout(rawRefreshToken, req.user?.id, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      clearRefreshTokenCookie(res);
      res.json({ message: 'Successfully logged out' });
    } catch (error) {
      next(error);
    }
  }

  static async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.forgotPassword(req.body.email, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.resetPassword(req.body, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      clearRefreshTokenCookie(res);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.changePassword(req.user!.id, req.body, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      clearRefreshTokenCookie(res);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction) {
    try {
      res.json({ user: req.user });
    } catch (error) {
      next(error);
    }
  }

  static async setupMFA(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.setupMFA(req.user!.id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async enableMFA(req: Request, res: Response, next: NextFunction) {
    try {
      const { tempSecret, token } = req.body;
      const result = await AuthService.enableMFA(req.user!.id, tempSecret, token, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async disableMFA(req: Request, res: Response, next: NextFunction) {
    try {
      const { password } = req.body;
      const result = await AuthService.disableMFA(req.user!.id, password, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.id,
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async getSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const sessions = await AuthService.getUserSessions(req.user!.id);
      res.json({ sessions });
    } catch (error) {
      next(error);
    }
  }

  static async revokeSession(req: Request, res: Response, next: NextFunction) {
    try {
      const { sessionId } = req.params;
      const result = await AuthService.revokeSession(req.user!.id, sessionId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  static async getAuditLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const logs = await AuditService.getUserLogs(req.user!.id);
      res.json({ logs });
    } catch (error) {
      next(error);
    }
  }
}
