import { Prisma, type InventoryMovementType } from '@prisma/client';
import type { Tx } from '../../config/prisma.js';
import { conflict, notFound } from '../../utils/httpError.js';

/**
 * All stock changes go through these functions. Each one is a single guarded UPDATE so that
 * concurrent checkouts cannot oversell, and each writes an inventory_movements row.
 * They must be called inside a transaction.
 */

type Row = { on_hand: number; reserved: number };

async function log(
  tx: Tx,
  variantId: string,
  type: InventoryMovementType,
  quantity: number,
  row: Row,
  extra: { orderId?: string; actorId?: string; reason?: string } = {},
) {
  await tx.inventoryMovement.create({
    data: { variantId, type, quantity, onHandAfter: row.on_hand, reservedAfter: row.reserved, ...extra },
  });
}

export async function reserve(tx: Tx, variantId: string, qty: number, orderId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
    UPDATE inventory SET reserved = reserved + ${qty}, updated_at = now()
    WHERE variant_id = ${variantId}::uuid AND on_hand - reserved >= ${qty}
    RETURNING on_hand, reserved`);
  if (rows.length !== 1) return false;
  await log(tx, variantId, 'RESERVATION', qty, rows[0]!, { orderId });
  return true;
}

export async function releaseReservation(tx: Tx, variantId: string, qty: number, orderId: string, reason?: string) {
  const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
    UPDATE inventory SET reserved = GREATEST(reserved - ${qty}, 0), updated_at = now()
    WHERE variant_id = ${variantId}::uuid RETURNING on_hand, reserved`);
  if (rows[0]) await log(tx, variantId, 'RESERVATION_RELEASE', -qty, rows[0], { orderId, reason });
}

/** Converts a reservation into a sale (payment confirmed). */
export async function commitReservation(tx: Tx, variantId: string, qty: number, orderId: string) {
  const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
    UPDATE inventory SET on_hand = on_hand - ${qty}, reserved = reserved - ${qty}, updated_at = now()
    WHERE variant_id = ${variantId}::uuid AND reserved >= ${qty} AND on_hand >= ${qty}
    RETURNING on_hand, reserved`);
  if (rows.length !== 1) throw conflict('Inventory reservation is inconsistent for this order.');
  await log(tx, variantId, 'SALE', -qty, rows[0]!, { orderId });
}

/** Sells directly from available stock (used when a payment arrives after the reservation expired). */
export async function sellFromAvailable(tx: Tx, variantId: string, qty: number, orderId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
    UPDATE inventory SET on_hand = on_hand - ${qty}, updated_at = now()
    WHERE variant_id = ${variantId}::uuid AND on_hand - reserved >= ${qty}
    RETURNING on_hand, reserved`);
  if (rows.length !== 1) return false;
  await log(tx, variantId, 'SALE', -qty, rows[0]!, { orderId, reason: 'Paid after reservation expired' });
  return true;
}

export async function returnToStock(tx: Tx, variantId: string, qty: number, orderId: string, actorId?: string, reason?: string) {
  const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
    UPDATE inventory SET on_hand = on_hand + ${qty}, updated_at = now()
    WHERE variant_id = ${variantId}::uuid RETURNING on_hand, reserved`);
  if (rows[0]) await log(tx, variantId, 'RETURN', qty, rows[0], { orderId, actorId, reason });
}

/** Manual adjustment by staff: positive restocks, negative write-offs. */
export async function adjust(
  tx: Tx,
  variantId: string,
  delta: number,
  actorId: string,
  reason: string,
  type: 'ADJUSTMENT' | 'RESTOCK' | 'INITIAL' = 'ADJUSTMENT',
) {
  const exists = await tx.inventory.findUnique({ where: { variantId } });
  if (!exists) throw notFound('Inventory record not found for this variant.');
  const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
    UPDATE inventory SET on_hand = on_hand + ${delta}, updated_at = now()
    WHERE variant_id = ${variantId}::uuid AND on_hand + ${delta} >= reserved AND on_hand + ${delta} >= 0
    RETURNING on_hand, reserved`);
  if (rows.length !== 1) throw conflict('Stock cannot go below the quantity reserved for pending orders.');
  await log(tx, variantId, type, delta, rows[0]!, { actorId, reason });
  return rows[0]!;
}
