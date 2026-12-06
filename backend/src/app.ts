import express from 'express';
import path from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { loadSession } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { accountRouter } from './modules/account/account.routes.js';
import { catalogRouter } from './modules/catalog/catalog.routes.js';
import { reviewsRouter } from './modules/reviews/reviews.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { wishlistRouter } from './modules/wishlist/wishlist.routes.js';
import { deliveryRouter } from './modules/delivery/delivery.routes.js';
import { checkoutRouter } from './modules/checkout/checkout.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter, webhookRouter } from './modules/payments/payments.routes.js';
import { adminRouter } from './modules/admin/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], imgSrc: ["'self'", 'data:'] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  if (!env.isTest) app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  // Local uploads (Nginx serves this directory directly in production).
  app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR), { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', db: 'ok', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'unreachable' });
    }
  });

  // Webhook first: needs the raw body and is authenticated by HMAC, not cookies/CSRF.
  app.use('/api/v1/payments', webhookRouter);

  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter);
  app.use('/api', loadSession);
  app.use('/api', csrfProtection);

  const v1 = express.Router();
  v1.use('/auth', authRouter);
  v1.use('/account', accountRouter);
  v1.use('/products/:slug/reviews', reviewsRouter);
  v1.use('/', catalogRouter);
  v1.use('/cart', cartRouter);
  v1.use('/wishlist', wishlistRouter);
  v1.use('/delivery', deliveryRouter);
  v1.use('/checkout', checkoutRouter);
  v1.use('/orders', ordersRouter);
  v1.use('/payments', paymentsRouter);
  v1.use('/admin', adminRouter);
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
