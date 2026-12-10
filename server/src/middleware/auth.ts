import { NextFunction, Request, Response } from 'express';
import { getFirebaseAuth } from '../config/firebase.js';
import { DataStore } from '../services/storeService.js';
import { UserRole } from '../types/domain.js';
import { ApiError } from './errorHandler.js';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name?: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export type TokenVerifier = (token: string) => Promise<{
  uid: string;
  email?: string;
  name?: string;
  admin?: boolean;
}>;

const defaultTokenVerifier: TokenVerifier = async (token: string) => {
  const decoded = await getFirebaseAuth().verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: decoded.email,
    name: decoded.name,
    admin: decoded.admin === true
  };
};

export function createAuthMiddleware(
  store: DataStore,
  verifyToken: TokenVerifier = defaultTokenVerifier
) {
  async function requireAuth(req: Request, _res: Response, next: NextFunction) {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next(
          new ApiError(
            401,
            'Authentication required. Missing Bearer token.',
            'UNAUTHORIZED'
          )
        );
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        return next(
          new ApiError(401, 'Invalid authentication token.', 'UNAUTHORIZED')
        );
      }

      const decoded = await verifyToken(token);
      const profile = await store.getUser(decoded.uid);

      if (profile?.isSuspended) {
        return next(
          new ApiError(
            403,
            'This account has been suspended by an administrator.',
            'ACCOUNT_SUSPENDED'
          )
        );
      }

      const role: UserRole =
        decoded.admin || profile?.role === 'admin' ? 'admin' : 'user';

      req.user = {
        uid: decoded.uid,
        email: decoded.email ?? profile?.email ?? '',
        name: decoded.name ?? profile?.name,
        role
      };

      // Ensure user profile exists in database on first authenticated request
      if (!profile) {
        await store.upsertUser({
          uid: decoded.uid,
          name: decoded.name ?? decoded.email?.split('@')[0] ?? 'Campus User',
          email: decoded.email ?? '',
          role,
          createdAt: new Date().toISOString()
        });
      }

      return next();
    } catch (err) {
      if (err instanceof ApiError) return next(err);
      return next(
        new ApiError(
          401,
          'Authentication token is invalid or expired.',
          'INVALID_TOKEN'
        )
      );
    }
  }

  function requireAdmin(req: Request, _res: Response, next: NextFunction) {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.', 'UNAUTHORIZED'));
    }
    if (req.user.role !== 'admin') {
      return next(
        new ApiError(
          403,
          'Administrator privileges are required for this action.',
          'FORBIDDEN'
        )
      );
    }
    return next();
  }

  return { requireAuth, requireAdmin };
}
