import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, client, createUser, resetDb } from './helpers.js';
import { prisma } from '../src/config/prisma.js';
import { testOutbox } from '../src/services/email/email.js';

const tokenFrom = (text: string) => decodeURIComponent(/token=([^\s]+)/.exec(text)![1]!);

describe('authentication', () => {
  beforeEach(async () => {
    await resetDb();
    testOutbox.length = 0;
  });

  it('registers a customer, starts a session and hashes the password', async () => {
    const c = await client();
    const res = await c.post('/api/v1/auth/register', { email: 'Ada@Example.com', password: 'Hydrate123', firstName: 'Ada', lastName: 'Obi' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ada@example.com', role: 'CUSTOMER', emailVerifiedAt: null });
    expect(res.body.user.passwordHash).toBeUndefined();
    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'ada@example.com' } });
    expect(stored.passwordHash).not.toContain('Hydrate123');
    const me = await c.get('/api/v1/auth/me');
    expect(me.body.user.email).toBe('ada@example.com');
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((h) => h.startsWith('dw_session='))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('rejects duplicate emails (case-insensitive) and weak passwords', async () => {
    const c = await client();
    await c.post('/api/v1/auth/register', { email: 'ada@example.com', password: 'Hydrate123', firstName: 'Ada', lastName: 'Obi' });
    const dup = await c.post('/api/v1/auth/register', { email: 'ADA@example.com', password: 'Hydrate123', firstName: 'A', lastName: 'B' });
    expect(dup.status).toBe(409);
    const weak = await (await client()).post('/api/v1/auth/register', { email: 'b@example.com', password: 'short', firstName: 'A', lastName: 'B' });
    expect(weak.status).toBe(400);
  });

  it('logs in with correct credentials only, and logout revokes the session', async () => {
    const user = await createUser();
    const c = await client();
    expect((await c.post('/api/v1/auth/login', { email: user.email, password: 'wrong-password1' })).status).toBe(401);
    expect((await c.post('/api/v1/auth/login', { email: 'nobody@example.com', password: 'Password123' })).status).toBe(401);
    expect((await c.post('/api/v1/auth/login', { email: user.email, password: 'Password123' })).status).toBe(200);
    expect((await c.get('/api/v1/auth/me')).body.user.id).toBe(user.id);
    expect((await c.post('/api/v1/auth/logout')).status).toBe(204);
    expect((await c.get('/api/v1/auth/me')).body.user).toBeNull();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('requires a CSRF token for state-changing requests', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'x@example.com', password: 'Password123' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF');
  });

  it('verifies email with a one-time token and never stores the link', async () => {
    const c = await client();
    await c.post('/api/v1/auth/register', { email: 'v@example.com', password: 'Hydrate123', firstName: 'V', lastName: 'E' });
    const mail = testOutbox.find((m) => m.type === 'email_verification')!;
    const stored = await prisma.notification.findFirstOrThrow({ where: { type: 'email_verification' } });
    expect(stored.body).not.toContain('token=');
    const token = tokenFrom(mail.text);
    expect((await c.post('/api/v1/auth/verify-email', { token })).status).toBe(200);
    expect((await c.post('/api/v1/auth/verify-email', { token })).status).toBe(400); // single use
    expect((await c.get('/api/v1/auth/me')).body.user.emailVerifiedAt).not.toBeNull();
  });

  it('resets a password and signs out other sessions', async () => {
    const user = await createUser();
    const other = await client();
    await other.post('/api/v1/auth/login', { email: user.email, password: 'Password123' });
    const c = await client();
    const res = await c.post('/api/v1/auth/forgot-password', { email: user.email });
    expect(res.status).toBe(200);
    // Unknown emails get the same response (no account enumeration).
    expect((await c.post('/api/v1/auth/forgot-password', { email: 'ghost@example.com' })).body).toEqual(res.body);
    const token = tokenFrom(testOutbox.find((m) => m.type === 'password_reset')!.text);
    expect((await c.post('/api/v1/auth/reset-password', { token, password: 'NewPass456' })).status).toBe(200);
    expect((await other.get('/api/v1/auth/me')).body.user).toBeNull();
    expect((await c.post('/api/v1/auth/login', { email: user.email, password: 'NewPass456' })).status).toBe(200);
  });
});
