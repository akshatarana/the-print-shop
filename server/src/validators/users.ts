import { z } from 'zod';
import { ROLE_KEYS } from '../config/permissions';
import { optStr, reqStr } from './common';
export const createUserSchema = z.object({
  name: reqStr(120),
  email: z.string().trim().email(),
  phone: optStr(40),
  title: optStr(120),
  role: z.enum(ROLE_KEYS),
  password: z.string().min(10, 'Use at least 10 characters').max(200),
});
export const updateUserSchema = z.object({
  name: reqStr(120).optional(),
  phone: optStr(40),
  title: optStr(120),
  role: z.enum(ROLE_KEYS).optional(),
  active: z.boolean().optional(),
});
export const resetPasswordSchema = z.object({ password: z.string().min(10).max(200) });
