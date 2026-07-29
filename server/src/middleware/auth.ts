import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  tokenVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface JwtAccessPayload {
  sub: string;
  username: string;
  email: string;
  tokenVersion: number;
  iat: number;
  exp: number;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Authentication token required',
        requestId: req.id,
      });
    }

    const token = authHeader.split(' ')[1];
    
    // Explicitly enforce algorithm whitelist (HS256)
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
    }) as JwtAccessPayload;

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        email: true,
        emailVerified: true,
        mfaEnabled: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Invalid session token',
        requestId: req.id,
      });
    }

    // Check if token version matches (global logout / password reset invalidation)
    if (user.tokenVersion !== payload.tokenVersion) {
      logger.warn({ userId: user.id }, 'Token version mismatch detected, rejecting access');
      return res.status(401).json({
        code: 'TOKEN_EXPIRED',
        message: 'Session has been invalidated. Please log in again.',
        requestId: req.id,
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        code: 'TOKEN_EXPIRED',
        message: 'Access token expired',
        requestId: req.id,
      });
    }
    
    return res.status(401).json({
      code: 'UNAUTHORIZED',
      message: 'Invalid or malformed authentication token',
      requestId: req.id,
    });
  }
}
