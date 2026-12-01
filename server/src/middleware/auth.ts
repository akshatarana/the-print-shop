import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models';
import { ApiError } from '../utils/ApiError';
import { getRolePermissions } from '../services/roleService';
import type { Permission, RoleKey } from '../config/permissions';

export const AUTH_COOKIE = 'ps_session';

interface TokenPayload {
  sub: string;
  v: number;
}

export function signToken(userId: string, tokenVersion: number) {
  return jwt.sign({ sub: userId, v: tokenVersion } satisfies TokenPayload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'strict',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE, { path: '/', httpOnly: true, sameSite: 'strict', secure: env.cookieSecure });
}

/** Requires a valid session cookie; loads the user and their role permissions. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[AUTH_COOKIE];
    if (!token) throw ApiError.unauthorized();
    let payload: TokenPayload;
    try {
      payload = jwt.verify(token, env.jwtSecret) as unknown as TokenPayload;
    } catch {
      throw ApiError.unauthorized('Your session has expired. Please sign in again.');
    }
    const user = await User.findById(payload.sub).select('+tokenVersion').lean();
    if (!user || !user.active || (user.tokenVersion ?? 0) !== payload.v) throw ApiError.unauthorized();
    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role as RoleKey,
      permissions: await getRolePermissions(user.role as RoleKey),
    };
    next();
  } catch (e) {
    next(e);
  }
}

/** Requires ALL listed permissions. */
export const authorize =
  (...perms: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    const missing = perms.filter((p) => !req.user!.permissions.has(p));
    if (missing.length) return next(ApiError.forbidden());
    next();
  };

/** Requires ANY of the listed permissions. */
export const authorizeAny =
  (...perms: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!perms.some((p) => req.user!.permissions.has(p))) return next(ApiError.forbidden());
    next();
  };

export const can = (req: Request, p: Permission) => !!req.user?.permissions.has(p);
