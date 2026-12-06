import { Router } from 'express';
import { z } from 'zod';
import { body, params } from '../../utils/validate.js';
import * as cart from './cart.service.js';

export const cartRouter = Router();

const idParam = z.object({ id: z.string().uuid() });

cartRouter.get('/', async (req, res) => {
  const c = await cart.findCart(req);
  res.json(await cart.cartView(c?.id ?? null, req.user?.id));
});

cartRouter.post('/items', async (req, res) => {
  const input = body(
    req,
    z.object({
      variantId: z.string().uuid().optional(),
      bundleId: z.string().uuid().optional(),
      quantity: z.number().int().min(1).max(50).default(1),
    }),
  );
  const c = await cart.getOrCreateCart(req, res);
  await cart.addItem(c.id, input);
  res.status(201).json(await cart.cartView(c.id, req.user?.id));
});

cartRouter.patch('/items/:id', async (req, res) => {
  const { id } = params(req, idParam);
  const { quantity } = body(req, z.object({ quantity: z.number().int().min(1).max(50) }));
  const c = await cart.getOrCreateCart(req, res);
  await cart.updateItem(c.id, id, quantity);
  res.json(await cart.cartView(c.id, req.user?.id));
});

cartRouter.delete('/items/:id', async (req, res) => {
  const { id } = params(req, idParam);
  const c = await cart.findCart(req);
  if (c) await cart.removeItem(c.id, id);
  res.json(await cart.cartView(c?.id ?? null, req.user?.id));
});

cartRouter.post('/coupon', async (req, res) => {
  const { code } = body(req, z.object({ code: z.string().trim().min(2).max(40) }));
  const c = await cart.getOrCreateCart(req, res);
  await cart.applyCoupon(c.id, code, req.user?.id);
  res.json(await cart.cartView(c.id, req.user?.id));
});

cartRouter.delete('/coupon', async (req, res) => {
  const c = await cart.findCart(req);
  if (c) await cart.removeCoupon(c.id);
  res.json(await cart.cartView(c?.id ?? null, req.user?.id));
});
