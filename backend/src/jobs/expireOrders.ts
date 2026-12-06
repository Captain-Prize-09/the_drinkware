/** One-off run of the unpaid-order expiry sweep (the API server also runs it every 5 minutes). */
import { prisma } from '../config/prisma.js';
import { expireUnpaidOrders } from '../modules/orders/orders.service.js';
import { confirmPayment } from '../modules/payments/payments.service.js';

const n = await expireUnpaidOrders((ref) => confirmPayment(ref));
console.log(`Cancelled ${n} expired unpaid order(s).`);
await prisma.$disconnect();
