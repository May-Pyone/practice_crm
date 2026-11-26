import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/AppError.js';

type TokenPayload = {
  sub: string;
  email: string;
  role: UserRole;
};

export function requireAuth(request: Request, _response: Response, next: NextFunction) {
  const token = request.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    next(new AppError(401, 'Authentication is required'));
    return;
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret) as TokenPayload;
    request.user = { id: payload.sub, email: payload.email, role: payload.role };
    next();
  } catch {
    next(new AppError(401, 'Your session is invalid or has expired'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (request: Request, _response: Response, next: NextFunction) => {
    if (!request.user || !roles.includes(request.user.role)) {
      next(new AppError(403, 'You do not have permission for this action'));
      return;
    }
    next();
  };
}

