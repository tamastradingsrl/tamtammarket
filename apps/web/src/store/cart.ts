import { create } from "zustand";
import type { CartItem } from "@tamtam/shared";
import { roundMoney } from "@/lib/utils";

interface CartState {
  items: CartItem[];
  addItem: (product: CartItem["product"], quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  applyDiscount: (productId: string, discountPercent: number) => void;
  clearCart: () => void;
  totals: () => { subtotal: number; discountTotal: number; vatTotal: number; total: number };
  vatBreakdown: () => Array<{ rate: number; base: number; amount: number }>;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],

  addItem: (product, qty = 1) => {
    set((state) => {
      const existing = state.items.find((i) => i.product.id === product.id);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.product.id === product.id
              ? { ...i, quantity: i.quantity + qty, total: roundMoney((i.quantity + qty) * i.product.price * (1 - i.discountPercent / 100)) }
              : i
          ),
        };
      }
      return {
        items: [...state.items, {
          product,
          quantity: qty,
          discountPercent: 0,
          total: roundMoney(qty * product.price),
        }],
      };
    });
  },

  updateQuantity: (productId, quantity) => {
    if (quantity <= 0) {
      get().removeItem(productId);
      return;
    }
    set((state) => ({
      items: state.items.map((i) =>
        i.product.id === productId
          ? { ...i, quantity, total: roundMoney(quantity * i.product.price * (1 - i.discountPercent / 100)) }
          : i
      ),
    }));
  },

  removeItem: (productId) => {
    set((state) => ({ items: state.items.filter((i) => i.product.id !== productId) }));
  },

  applyDiscount: (productId, discountPercent) => {
    set((state) => ({
      items: state.items.map((i) =>
        i.product.id === productId
          ? { ...i, discountPercent, total: roundMoney(i.quantity * i.product.price * (1 - discountPercent / 100)) }
          : i
      ),
    }));
  },

  clearCart: () => set({ items: [] }),

  totals: () => {
    const items = get().items;
    let subtotal = 0;
    let discountTotal = 0;
    let vatTotal = 0;
    let total = 0;

    for (const item of items) {
      const itemSubtotal = roundMoney(item.quantity * item.product.price);
      const itemDiscount = roundMoney(itemSubtotal * item.discountPercent / 100);
      const itemNet = itemSubtotal - itemDiscount;
      const itemVat = roundMoney(itemNet - itemNet / (1 + item.product.vatRate / 100));

      subtotal += itemSubtotal;
      discountTotal += itemDiscount;
      vatTotal += itemVat;
      total += itemNet;
    }

    return {
      subtotal: roundMoney(subtotal),
      discountTotal: roundMoney(discountTotal),
      vatTotal: roundMoney(vatTotal),
      total: roundMoney(total),
    };
  },

  vatBreakdown: () => {
    const items = get().items;
    const breakdown = new Map<number, { base: number; amount: number }>();

    for (const item of items) {
      const rate = item.product.vatRate;
      const net = roundMoney(item.quantity * item.product.price * (1 - item.discountPercent / 100));
      const vatAmount = roundMoney(net - net / (1 + rate / 100));
      const base = roundMoney(net - vatAmount);

      const existing = breakdown.get(rate) ?? { base: 0, amount: 0 };
      breakdown.set(rate, {
        base: roundMoney(existing.base + base),
        amount: roundMoney(existing.amount + vatAmount),
      });
    }

    return Array.from(breakdown.entries()).map(([rate, v]) => ({ rate, ...v })).sort((a, b) => b.rate - a.rate);
  },
}));
