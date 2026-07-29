import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  // Safe HTTP methods do not require CSRF header check
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const cookieCsrfToken = req.cookies['XSRF-TOKEN'];
  const headerCsrfToken = req.headers['x-xsrf-token'] as string;

  if (!cookieCsrfToken || !headerCsrfToken || cookieCsrfToken !== headerCsrfToken) {
    logger.warn(
      {
        ip: req.ip,
        method: req.method,
        path: req.path,
        hasCookie: !!cookieCsrfToken,
        hasHeader: !!headerCsrfToken,
      },
      'CSRF token validation failed'
    );
    return res.status(403).json({
      code: 'CSRF_INVALID',
      message: 'Invalid or missing CSRF token',
      requestId: req.id,
    });
  }

  next();
}
