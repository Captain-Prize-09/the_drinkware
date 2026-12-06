import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);
export const password = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Use at least one letter and one number.');
export const nigerianPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => /^(\+?234|0)[789][01]\d{8}$/.test(v), 'Enter a valid Nigerian phone number.');

export const registerSchema = z.object({
  email,
  password,
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: nigerianPhone.optional(),
  universityId: z.string().uuid().optional(),
  marketingOptIn: z.boolean().optional().default(false),
  referralCode: z.string().trim().max(20).optional(),
});

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });
