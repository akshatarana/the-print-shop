import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { Role, User } from '../models';
import { ApiError } from '../utils/ApiError';
import { created, ok } from '../utils/response';
import { can } from '../middleware/auth';
import { P, ALL_PERMISSIONS, DEFAULT_ROLES, PERMISSION_INFO, type Permission, type RoleKey } from '../config/permissions';
import { invalidateRoleCache } from '../services/roleService';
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
  const users = await User.aggregate([{ $match: { active: true } }, { $group: { _id: '$role', n: { $sum: 1 } } }]);
  const counts = Object.fromEntries(users.map((u) => [u._id, u.n]));
  ok(res, {
    roles: roles.map((r) => ({ ...r, activeUsers: counts[r.key] ?? 0, editable: r.key !== 'owner', defaultPermissions: DEFAULT_ROLES[r.key as RoleKey]?.permissions ?? [] })),
    permissions: ALL_PERMISSIONS.map((key) => ({ key, ...PERMISSION_INFO[key] })),
  });
}

/** Rules that stop a role edit from leaving the role unusable. */
function checkRolePermissions(perms: Set<Permission>) {
  if (!perms.has(P.JOBS_VIEW_ALL) && !perms.has(P.JOBS_VIEW_ASSIGNED)) throw ApiError.rule('A role must be able to see either all jobs or the jobs assigned to it');
  const needsFinance = [P.PAYMENTS_RECORD, P.PAYMENTS_VERIFY, P.PAYMENTS_ADJUST, P.CREDIT_TERMS_APPROVE, P.EXPENSES_MANAGE, P.REPORTS_FINANCE];
  if (needsFinance.some((p) => perms.has(p)) && !perms.has(P.FINANCE_VIEW)) {
    throw ApiError.rule('Money permissions also need "See prices, payments and balances"');
  }
}

/** Owner edits a role's permissions. The owner role itself can't be edited (it always has everything). */
export async function updateRolePermissions(req: Request, res: Response) {
  const key = req.params.key as RoleKey;
  if (key === 'owner') throw ApiError.rule('The Owner role always has full access and cannot be edited');
  const role = await Role.findOne({ key });
  if (!role) throw ApiError.notFound('Role not found');
  const next = new Set<Permission>(req.body.permissions);
  checkRolePermissions(next);
  const before = new Set(role.permissions as Permission[]);
  const added = [...next].filter((p) => !before.has(p));
  const removed = [...before].filter((p) => !next.has(p as Permission));
  const ordered = ALL_PERMISSIONS.filter((p) => next.has(p));
  const isDefault = ordered.length === DEFAULT_ROLES[key].permissions.length && DEFAULT_ROLES[key].permissions.every((p) => next.has(p));
  role.permissions = ordered;
  role.customized = !isDefault;
  await role.save();
  invalidateRoleCache();
  await logActivity(req, {
    action: 'role.updated', entityType: 'Role', entityId: role._id, sensitive: true,
    summary: `Changed ${role.name} permissions${added.length ? ` – added: ${added.map((p) => PERMISSION_INFO[p].label).join(', ')}` : ''}${removed.length ? ` – removed: ${removed.map((p) => PERMISSION_INFO[p as Permission].label).join(', ')}` : ''}`,
    data: { added, removed },
  });
  ok(res, role.toObject());
}

/** Restores a role's built-in permissions. */
export async function resetRolePermissions(req: Request, res: Response) {
  const key = req.params.key as RoleKey;
  const role = await Role.findOne({ key });
  if (!role) throw ApiError.notFound('Role not found');
  role.permissions = DEFAULT_ROLES[key].permissions;
  role.customized = false;
  await role.save();
  invalidateRoleCache();
  await logActivity(req, { action: 'role.reset', entityType: 'Role', entityId: role._id, sensitive: true, summary: `Reset ${role.name} to its default permissions` });
  ok(res, role.toObject());
}
