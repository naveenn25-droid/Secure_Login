import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logger } from '../utils/logger';

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  const requestId = req.id;

  if (err instanceof ZodError) {
    logger.warn({ requestId, errors: err.errors }, 'Validation error');
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Invalid request data',
      errors: err.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      })),
      requestId,
    });
  }

  logger.error(
    {
      requestId,
      errorName: err.name,
      errorMessage: err.message,
      stack: err.stack,
      path: req.path,
      method: req.method,
    },
    'Unhandled server error'
  );

  res.status(err.status || 500).json({
    code: err.code || 'INTERNAL_SERVER_ERROR',
    message: err.isPublic ? err.message : 'An unexpected server error occurred. Please try again later.',
    requestId,
  });
}
