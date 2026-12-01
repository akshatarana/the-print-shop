import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { User } from '../models';
import { ApiError } from '../utils/ApiError';
import { ok } from '../utils/response';
import { clearAuthCookie, setAuthCookie, signToken } from '../middleware/auth';
import { logActivity } from '../services/activityService';
import { getRolePermissions } from '../services/roleService';
import { DEFAULT_ROLES, RoleKey } from '../config/permissions';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

function publicUser(u: any, permissions: Iterable<string>) {
  return {
    id: String(u._id ?? u.id),
    name: u.name,
    email: u.email,
    role: u.role,
    roleName: DEFAULT_ROLES[u.role as RoleKey]?.name ?? u.role,
    title: u.title,
    permissions: [...permissions],
  };
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash +failedLogins +lockedUntil +tokenVersion');
  const fail = async (reason: string) => {
    await logActivity({ ip: req.ip, user: undefined }, { action: 'auth.login_failed', entityType: 'User', entityId: user?._id, summary: `Failed sign-in for ${email} (${reason})` });
    throw ApiError.unauthorized('Incorrect email or password');
  };
  if (!user || !user.active) return fail(user ? 'inactive account' : 'unknown email');
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ApiError(423, `Too many failed attempts. Try again after ${user.lockedUntil.toLocaleTimeString()}.`, 'LOCKED');
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    user.failedLogins = (user.failedLogins ?? 0) + 1;
    if (user.failedLogins >= MAX_FAILED) {
      user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000);
      user.failedLogins = 0;
    }
    await user.save();
    return fail('wrong password');
  }
  user.failedLogins = 0;
  user.lockedUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  setAuthCookie(res, signToken(String(user._id), user.tokenVersion ?? 0));
  const perms = await getRolePermissions(user.role as RoleKey);
  await logActivity(
    { ip: req.ip, user: { id: String(user._id), name: user.name, email: user.email, role: user.role as RoleKey, permissions: perms } },
    { action: 'auth.login', entityType: 'User', entityId: user._id, summary: `${user.name} signed in` },
  );
  ok(res, publicUser(user, perms));
}

export async function logout(req: Request, res: Response) {
  if (req.user) await logActivity(req, { action: 'auth.logout', entityType: 'User', entityId: req.user.id, summary: `${req.user.name} signed out` });
  clearAuthCookie(res);
  ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  const user = await User.findById(req.user!.id).lean();
  ok(res, publicUser(user, req.user!.permissions));
}

export async function changePassword(req: Request, res: Response) {
  const user = await User.findById(req.user!.id).select('+passwordHash +tokenVersion');
  if (!user || !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw ApiError.badRequest('Current password is incorrect');
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  user.tokenVersion = (user.tokenVersion ?? 0) + 1; // sign out other sessions
  await user.save();
  setAuthCookie(res, signToken(String(user._id), user.tokenVersion));
  await logActivity(req, { action: 'auth.password_changed', entityType: 'User', entityId: user._id, summary: `${user.name} changed their password` });
  ok(res, { changed: true });
}
