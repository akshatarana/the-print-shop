import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { Role, User } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { can } from '../middleware/auth';
import { P, ALL_PERMISSIONS } from '../config/permissions';
import { logActivity } from '../services/activityService';

/** Staff directory. Everyone can list active staff (needed for assignment pickers); only staff managers see details. */
export async function listUsers(req: Request, res: Response) {
  const manage = can(req, P.STAFF_MANAGE);
  const filter: Record<string, unknown> = manage && req.query.all === 'true' ? {} : { active: true };
  if (typeof req.query.role === 'string' && req.query.role) filter.role = { $in: req.query.role.split(',') };
  const users = await User.find(filter)
    .select(manage ? 'name email phone role title active lastLoginAt createdAt' : 'name role title')
    .sort({ name: 1 })
    .lean();
  ok(res, users);
}

export async function createUser(req: Request, res: Response) {
  const { password, ...rest } = req.body;
  if (await User.exists({ email: rest.email.toLowerCase() })) throw ApiError.conflict('A user with this email already exists');
  const user = await User.create({ ...rest, passwordHash: await bcrypt.hash(password, 12) });
  await logActivity(req, { action: 'staff.created', entityType: 'User', entityId: user._id, summary: `Created account for ${user.name} (${user.role})` });
  const { passwordHash, ...safe } = user.toObject();
  void passwordHash;
  created(res, safe);
}

export async function updateUser(req: Request, res: Response) {
  const user = await User.findById(req.params.id).select('+tokenVersion');
  if (!user) throw ApiError.notFound('User not found');
  if (String(user._id) === req.user!.id && (req.body.active === false || (req.body.role && req.body.role !== user.role))) {
    throw ApiError.rule('You cannot deactivate yourself or change your own role');
  }
  const before = { role: user.role, active: user.active };
  Object.assign(user, req.body);
  if (req.body.active === false || (req.body.role && req.body.role !== before.role)) user.tokenVersion = (user.tokenVersion ?? 0) + 1; // force re-login
  await user.save();
  await logActivity(req, {
    action: 'staff.updated', entityType: 'User', entityId: user._id,
    summary: `Updated ${user.name}${before.role !== user.role ? ` – role ${before.role} → ${user.role}` : ''}${before.active !== user.active ? ` – ${user.active ? 'reactivated' : 'deactivated'}` : ''}`,
    data: { before, after: { role: user.role, active: user.active } },
  });
  ok(res, { id: user._id, name: user.name, role: user.role, active: user.active });
}

export async function resetPassword(req: Request, res: Response) {
  const user = await User.findById(req.params.id).select('+tokenVersion');
  if (!user) throw ApiError.notFound('User not found');
  user.set('passwordHash', await bcrypt.hash(req.body.password, 12));
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();
  await logActivity(req, { action: 'staff.password_reset', entityType: 'User', entityId: user._id, summary: `Reset password for ${user.name}` });
  ok(res, { reset: true });
}

export async function listRoles(_req: Request, res: Response) {
  const roles = await Role.find().sort({ createdAt: 1 }).lean();
  ok(res, { roles, permissions: ALL_PERMISSIONS });
}
