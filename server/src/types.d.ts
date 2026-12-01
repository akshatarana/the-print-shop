import type { Permission, RoleKey } from './config/permissions';

declare global {
  namespace Express {
    interface AuthUser {
      id: string;
      name: string;
      email: string;
      role: RoleKey;
      permissions: Set<Permission>;
    }
    interface Request {
      user?: AuthUser;
    }
  }
}
export {};
