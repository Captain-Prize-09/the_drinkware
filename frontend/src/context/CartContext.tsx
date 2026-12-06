import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { cartApi } from '../services/store';
import { errorMessage } from '../services/api';
import { useToast } from './ToastContext';
import type { Cart } from '../types';

const empty: Cart = { id: null, items: [], itemCount: 0, totals: { subtotalKobo: 0, discountKobo: 0, deliveryFeeKobo: 0, totalKobo: 0, coupon: null } };

interface CartState {
  cart: Cart;
  loading: boolean;
  busy: boolean;
  reload: () => Promise<void>;
  add: (item: { variantId?: string; bundleId?: string; quantity?: number }, label?: string) => Promise<boolean>;
  update: (id: string, quantity: number) => Promise<void>;
  remove: (id: string) => Promise<void>;
  applyCoupon: (code: string) => Promise<string | null>;
  removeCoupon: () => Promise<void>;
  clearLocal: () => void;
}

const CartCtx = createContext<CartState | null>(null);
export const useCart = () => {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error('useCart outside CartProvider');
  return ctx;
};

export function CartProvider({ children, reloadKey }: { children: ReactNode; reloadKey: number }) {
  const toast = useToast();
  const [cart, setCart] = useState<Cart>(empty);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setCart(await cartApi.get());
    } catch {
      /* keep the last known cart */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, reloadKey]);

  const run = async <T,>(fn: () => Promise<Cart>, ok?: string): Promise<T | true | false> => {
    setBusy(true);
    try {
      setCart(await fn());
      if (ok) toast(ok);
      return true;
    } catch (err) {
      toast(errorMessage(err), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const value: CartState = {
    cart,
    loading,
    busy,
    reload,
    add: async (item, label) => (await run(() => cartApi.add({ quantity: 1, ...item }), label ? `${label} added to your bag` : 'Added to your bag')) === true,
    update: async (id, quantity) => void (await run(() => cartApi.update(id, quantity))),
    remove: async (id) => void (await run(() => cartApi.remove(id), 'Removed from your bag')),
    applyCoupon: async (code) => {
      setBusy(true);
      try {
        setCart(await cartApi.applyCoupon(code));
        return null;
      } catch (err) {
        return errorMessage(err);
      } finally {
        setBusy(false);
      }
    },
    removeCoupon: async () => void (await run(() => cartApi.removeCoupon())),
    clearLocal: () => setCart(empty),
  };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}
