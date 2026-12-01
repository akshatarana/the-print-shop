import { z } from 'zod';
export const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(200) });
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10, 'Use at least 10 characters').max(200),
});
