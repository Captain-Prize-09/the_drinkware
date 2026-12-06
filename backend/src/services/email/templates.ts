import { env } from '../../config/env.js';
import { formatNaira } from '../../utils/money.js';

const sign = '\n\n— The Drinkware\nStay hydrated, stay iconic.';

export const verifyEmailTemplate = (name: string, token: string) => ({
  subject: 'Verify your email',
  text: `Hi ${name},\n\nConfirm your email address to finish setting up your account:\n${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}\n\nThis link expires in 48 hours.${sign}`,
});

export const resetPasswordTemplate = (name: string, token: string) => ({
  subject: 'Reset your password',
  text: `Hi ${name},\n\nUse this link to choose a new password (valid for 1 hour):\n${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}\n\nIf you didn't ask for this, you can ignore this email.${sign}`,
});

export const orderPlacedTemplate = (o: { orderNumber: string; fullName: string; totalKobo: number }) => ({
  subject: `Order ${o.orderNumber} received`,
  text: `Hi ${o.fullName},\n\nWe've received order ${o.orderNumber} (${formatNaira(o.totalKobo)}). Complete payment to confirm it.${sign}`,
});

export const orderPaidTemplate = (o: { orderNumber: string; fullName: string; totalKobo: number; trackUrl: string }) => ({
  subject: `Payment confirmed — order ${o.orderNumber}`,
  text: `Hi ${o.fullName},\n\nYour payment of ${formatNaira(o.totalKobo)} for order ${o.orderNumber} is confirmed. We're getting it ready.\n\nTrack it here: ${o.trackUrl}${sign}`,
});

export const orderStatusTemplate = (o: { orderNumber: string; fullName: string; statusLabel: string; trackUrl: string }) => ({
  subject: `Order ${o.orderNumber}: ${o.statusLabel}`,
  text: `Hi ${o.fullName},\n\nYour order ${o.orderNumber} is now: ${o.statusLabel}.\n\nTrack it here: ${o.trackUrl}${sign}`,
});
