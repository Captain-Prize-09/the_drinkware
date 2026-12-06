import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { wishlistApi } from '../services/store';
import { errorMessage } from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface WishlistState {
  ids: Set<string>;
  toggle: (productId: string, name?: string) => Promise<void>;
  reload: () => Promise<void>;
}
const WishlistCtx = createContext<WishlistState | null>(null);
export const useWishlist = () => {
  const ctx = useContext(WishlistCtx);
  if (!ctx) throw new Error('useWishlist outside WishlistProvider');
  return ctx;
};

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [ids, setIds] = useState<Set<string>>(new Set());

  const reload = useCallback(async () => {
    if (!user) return setIds(new Set());
    try {
      setIds(new Set((await wishlistApi.get()).productIds));
    } catch {
      /* ignore */
    }
  }, [user]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const toggle = async (productId: string, name?: string) => {
    if (!user) {
      toast('Sign in to save items to your wishlist.', 'info');
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    const saved = ids.has(productId);
    setIds((s) => {
      const n = new Set(s);
      if (saved) n.delete(productId);
      else n.add(productId);
      return n;
    });
    try {
      const r = saved ? await wishlistApi.remove(productId) : await wishlistApi.add(productId);
      setIds(new Set(r.productIds));
      toast(saved ? 'Removed from your wishlist' : `${name ?? 'Item'} saved to your wishlist`);
    } catch (err) {
      toast(errorMessage(err), 'error');
      void reload();
    }
  };

  return <WishlistCtx.Provider value={{ ids, toggle, reload }}>{children}</WishlistCtx.Provider>;
}
