import { Role } from '../models';
import { DEFAULT_ROLES, Permission, RoleKey } from '../config/permissions';

let cache: Map<RoleKey, Set<Permission>> | null = null;

export async function getRolePermissions(role: RoleKey): Promise<Set<Permission>> {
  if (!cache) {
    cache = new Map();
    const roles = await Role.find().lean();
    for (const r of roles) cache.set(r.key as RoleKey, new Set(r.permissions as Permission[]));
  }
  return cache.get(role) ?? new Set(DEFAULT_ROLES[role]?.permissions ?? []);
}

export function invalidateRoleCache() {
  cache = null;
}

/**
 * Creates/refreshes the five roles on startup. Roles the owner has customised keep their
 * permissions; the owner role always has every permission so the business can't lock itself out.
 */
export async function syncDefaultRoles() {
  for (const [key, def] of Object.entries(DEFAULT_ROLES)) {
    const existing = await Role.findOne({ key }).select('customized').lean();
    const keepCustom = key !== 'owner' && existing?.customized;
    await Role.updateOne(
      { key },
      { $set: { name: def.name, description: def.description, ...(keepCustom ? {} : { permissions: def.permissions, customized: false }) } },
      { upsert: true },
    );
  }
  invalidateRoleCache();
}
