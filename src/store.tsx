import React, { createContext, useContext, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import { products, STORE } from './data';
import { money } from './theme';

export type CartItem = {
  key: string;
  productId: string;
  optionIndex: number;
  variant?: string;
  packs: number;
  notes?: string;
};

type Store = {
  items: CartItem[];
  count: number;
  total: number;
  add: (item: Omit<CartItem, 'key'>) => void;
  setPacks: (key: string, packs: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  user: { name: string } | null;
  login: (name: string) => void;
  logout: () => void;
};

const Ctx = createContext<Store | null>(null);

export const itemPrice = (i: CartItem) => {
  const p = products.find((x) => x.id === i.productId)!;
  return p.options[i.optionIndex].price * i.packs;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [user, setUser] = useState<{ name: string } | null>(null);

  const value = useMemo<Store>(() => {
    const total = items.reduce((s, i) => s + itemPrice(i), 0);
    return {
      items,
      total,
      count: items.reduce((s, i) => s + i.packs, 0),
      add: (item) => {
        const key = `${item.productId}-${item.optionIndex}-${item.variant ?? ''}`;
        setItems((prev) => {
          const found = prev.find((p) => p.key === key);
          if (found) return prev.map((p) => (p.key === key ? { ...p, packs: p.packs + item.packs } : p));
          return [...prev, { ...item, key }];
        });
      },
      setPacks: (key, packs) =>
        setItems((prev) => (packs <= 0 ? prev.filter((p) => p.key !== key) : prev.map((p) => (p.key === key ? { ...p, packs } : p)))),
      remove: (key) => setItems((prev) => prev.filter((p) => p.key !== key)),
      clear: () => setItems([]),
      user,
      login: (name) => setUser({ name }),
      logout: () => setUser(null),
    };
  }, [items, user]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('StoreProvider ausente');
  return c;
};

export const openWhatsApp = (text: string) =>
  Linking.openURL(`https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(text)}`);

export function orderMessage(items: CartItem[], total: number, delivery: string, name?: string) {
  const lines = items.map((i) => {
    const p = products.find((x) => x.id === i.productId)!;
    const o = p.options[i.optionIndex];
    return `• ${i.packs}x ${p.name} (${o.qty} ${p.unitLabel}${i.variant ? ', ' + i.variant : ''}) = ${money(itemPrice(i))}`;
  });
  return [
    `Olá, ClubGraf! Quero fazer um pedido pelo app${name ? ` (${name})` : ''}:`,
    '',
    ...lines,
    '',
    `Total: ${money(total)}`,
    `Recebimento: ${delivery}`,
  ].join('\n');
}
