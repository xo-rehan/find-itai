import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { ApiError } from './errorHandler.js';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new ApiError(
          400,
          'Validation failed for request payload.',
          'VALIDATION_ERROR',
          parsed.error.flatten().fieldErrors
        )
      );
    }
    req.body = parsed.data;
    return next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        new ApiError(
          400,
          'Invalid query parameters.',
          'VALIDATION_ERROR',
          parsed.error.flatten().fieldErrors
        )
      );
    }
    req.query = parsed.data as Request['query'];
    return next();
  };
}
