import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { expireUnpaidOrders } from './modules/orders/orders.service.js';
import { confirmPayment } from './modules/payments/payments.service.js';

const app = createApp();
const server = app.listen(env.PORT, env.HOST, () => logger.info(`API listening on http://${env.HOST}:${env.PORT}`));

// Release stock held by unpaid orders whose payment window has passed.
const sweep = async () => {
  try {
    const n = await expireUnpaidOrders((ref) => confirmPayment(ref));
    if (n) logger.info({ cancelled: n }, 'Expired unpaid orders');
  } catch (err) {
    logger.error({ err }, 'Order expiry sweep failed');
  }
};
const timer = setInterval(sweep, 5 * 60_000);
setTimeout(sweep, 10_000);

const shutdown = (signal: string) => {
  logger.info(`${signal} received, shutting down`);
  clearInterval(timer);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
// Windows has no POSIX signals; PM2 (shutdown_with_message) asks the process to stop with a message instead.
process.on('message', (msg) => {
  if (msg === 'shutdown') shutdown('shutdown message');
});
