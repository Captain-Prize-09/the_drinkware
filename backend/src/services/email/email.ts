import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';

let transporter: Transporter | null = null;
function getTransporter(): Transporter | null {
  if (!env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  return transporter;
}

export interface EmailInput {
  to: string;
  subject: string;
  text: string;
  type: string;
  userId?: string | null;
  /** Contains a secret link (verification / password reset): body is not stored in the database. */
  sensitive?: boolean;
}

/** In tests, sent emails are captured here instead of going anywhere. */
export const testOutbox: EmailInput[] = [];

/**
 * Records a notification and sends it over SMTP. When SMTP is not configured the message is
 * logged and marked SKIPPED, so local development works without credentials.
 * Never throws: email failures must not break checkout or payment processing.
 */
export async function sendEmail(input: EmailInput): Promise<void> {
  const notification = await prisma.notification
    .create({
      data: {
        userId: input.userId ?? null, type: input.type, recipient: input.to, subject: input.subject,
        body: input.sensitive ? '[redacted: contains a one-time link]' : input.text,
      },
    })
    .catch((err) => {
      logger.error({ err }, 'Failed to record notification');
      return null;
    });
  if (env.isTest) testOutbox.push(input);
  const t = getTransporter();
  if (!t) {
    // In development the link is printed so you can click it; never log secrets in production.
    logger.info({ to: input.to, subject: input.subject, text: env.isProd && input.sensitive ? '[redacted]' : input.text }, '[email skipped: SMTP not configured]');
    if (notification) await prisma.notification.update({ where: { id: notification.id }, data: { status: 'SKIPPED' } });
    return;
  }
  try {
    await t.sendMail({ from: env.EMAIL_FROM, to: input.to, subject: input.subject, text: input.text });
    if (notification) await prisma.notification.update({ where: { id: notification.id }, data: { status: 'SENT', sentAt: new Date() } });
  } catch (err) {
    logger.error({ err, to: input.to }, 'Email send failed');
    if (notification)
      await prisma.notification.update({ where: { id: notification.id }, data: { status: 'FAILED', error: String(err).slice(0, 500) } });
  }
}
