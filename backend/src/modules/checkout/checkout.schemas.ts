import { z } from 'zod';
import { email, nigerianPhone } from '../auth/auth.schemas.js';

export const checkoutSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email,
  phone: nigerianPhone,
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(60),
  universityId: z.string().uuid().optional().nullable(),
  campusId: z.string().uuid().optional().nullable(),
  hostel: z.string().trim().max(120).optional(),
  instructions: z.string().trim().max(500).optional(),
  deliveryZoneId: z.string().uuid({ message: 'Choose a delivery option.' }),
  couponCode: z.string().trim().max(40).optional(),
  saveAddress: z.boolean().optional(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const quoteSchema = z.object({
  deliveryZoneId: z.string().uuid().optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  couponCode: z.string().trim().max(40).optional(),
});
