import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Search, ShoppingCart, Trash2, Plus, Minus, CreditCard,
  Banknote, ReceiptText, RotateCcw, ChevronRight, X, Loader2,
  BarChart3, Settings, LogOut, Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { useCartStore } from "@/store/cart";
import { formatCurrency, formatQuantity } from "@/lib/utils";
import PaymentModal from "./PaymentModal";
import BarcodeInput from "./BarcodeInput";
import ProductGrid from "./ProductGrid";
import type { ProductWithStock } from "@tamtam/shared";

export default function POSLayout() {
  const { user, activeStoreId, activeTerminalId, logout } = useAuthStore();
  const { items, addItem, updateQuantity, removeItem, clearCart, totals } = useCartStore();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [shiftId, setShiftId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { subtotal, discountTotal, vatTotal, total } = totals();

  // Categorii
  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await api.get("/products/categories/list");
      return data;
    },
  });

  // Produse
  const { data: productsData, isLoading: loadingProducts } = useQuery({
    queryKey: ["pos-products", search, activeCategory, activeStoreId],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (activeCategory) params.set("categoryId", activeCategory);
      if (activeStoreId) params.set("storeId", activeStoreId);
      params.set("limit", "60");
      const { data } = await api.get(`/products?${params}`);
      return data;
    },
    staleTime: 1000 * 60 * 2,
  });

  const products: ProductWithStock[] = productsData?.data ?? [];

  // Tura curenta
  const { data: currentShift } = useQuery({
    queryKey: ["current-shift", activeTerminalId],
    queryFn: async () => {
      if (!activeTerminalId) return null;
      const { data } = await api.get(`/sales/shifts/current?terminalId=${activeTerminalId}`);
      return data;
    },
    enabled: !!activeTerminalId,
  });

  useEffect(() => {
    if (currentShift?.id) setShiftId(currentShift.id);
  }, [currentShift]);

  // Lookup cod bare
  const barcodeSearch = useMutation({
    mutationFn: async (barcode: string) => {
      const { data } = await api.get(`/products/barcode/${barcode}?storeId=${activeStoreId}`);
      return data as ProductWithStock;
    },
    onSuccess: (product) => {
      addItem({
        id: product.id,
        name: product.name,
        barcode: product.barcode,
        price: product.price,
        priceWithoutVat: product.priceWithoutVat,
        vatRate: product.vatRateValue ?? 19,
        unit: product.unit,
        isWeighed: product.isWeighed,
      });
      toast.success(product.name, { duration: 1500, icon: "✓" });
    },
    onError: () => toast.error("Cod bare negăsit"),
  });

  // Creare bon
  const createSaleMutation = useMutation({
    mutationFn: async (payments: Array<{ method: string; amount: number; changeGiven?: number }>) => {
      const { data } = await api.post("/sales/receipts", {
        storeId: activeStoreId,
        terminalId: activeTerminalId,
        shiftId: shiftId ?? undefined,
        type: "sale",
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          discountPercent: i.discountPercent,
        })),
        payments,
      });
      return data;
    },
    onSuccess: (receipt) => {
      toast.success(`Bon ${receipt.receiptNumber} emis cu succes!`);
      clearCart();
      setShowPayment(false);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error ?? "Eroare la emiterea bonului");
    },
  });

  const handleProductSelect = useCallback((product: ProductWithStock) => {
    addItem({
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      price: product.price,
      priceWithoutVat: product.priceWithoutVat,
      vatRate: (product as any).vatRateValue ?? 19,
      unit: product.unit,
      isWeighed: product.isWeighed,
    });
  }, [addItem]);

  // Focus search la startup
  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const selectedItem = items.find((i) => i.product.id === selectedItemId);

  return (
    <div className="h-screen bg-pos-bg flex flex-col overflow-hidden">
      {/* Header POS */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <ShoppingCart className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-bold text-white text-sm">TamTamMarket POS</span>
            <span className="text-slate-500 text-xs ml-2">
              {user?.firstName} {user?.lastName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 text-xs text-slate-400">
          {shiftId ? (
            <span className="flex items-center gap-1 text-green-400">
              <Zap className="w-3 h-3" /> Tură activă
            </span>
          ) : (
            <span className="text-amber-400">Nicio tură deschisă</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            onClick={() => window.location.href = "/"}
            title="Dashboard"
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          <button
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            title="Setări"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            className="text-slate-400 hover:text-red-400 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            onClick={logout}
            title="Ieșire"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main POS layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Stânga: Produse */}
        <div className="flex flex-col flex-1 overflow-hidden border-r border-slate-800">
          {/* Căutare + Scanner */}
          <div className="p-3 border-b border-slate-800 bg-slate-900">
            <BarcodeInput
              ref={searchRef}
              value={search}
              onChange={setSearch}
              onBarcode={(code) => barcodeSearch.mutate(code)}
            />
          </div>

          {/* Categorii */}
          <div className="flex gap-2 px-3 py-2 overflow-x-auto border-b border-slate-800 shrink-0 bg-slate-900">
            <button
              onClick={() => setActiveCategory(null)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeCategory === null
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-400 hover:bg-slate-700"
              }`}
            >
              Toate
            </button>
            {categories.map((cat: any) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id === activeCategory ? null : cat.id)}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                  activeCategory === cat.id
                    ? "text-white"
                    : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
                style={activeCategory === cat.id && cat.color ? { backgroundColor: cat.color } : undefined}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Grid produse */}
          <div className="flex-1 overflow-y-auto p-3">
            {loadingProducts ? (
              <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              </div>
            ) : (
              <ProductGrid products={products} onSelect={handleProductSelect} />
            )}
          </div>
        </div>

        {/* Dreapta: Coș + Total */}
        <div className="w-96 flex flex-col bg-slate-900">
          {/* Header coș */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-400" />
              <span className="font-semibold text-slate-100 text-sm">
                Coș ({items.length} {items.length === 1 ? "produs" : "produse"})
              </span>
            </div>
            {items.length > 0 && (
              <button
                onClick={clearCart}
                className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Golește
              </button>
            )}
          </div>

          {/* Articole coș */}
          <div className="flex-1 overflow-y-auto">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-2">
                <ShoppingCart className="w-12 h-12" />
                <p className="text-sm">Coșul este gol</p>
                <p className="text-xs">Scanează sau selectează un produs</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {items.map((item) => (
                  <div
                    key={item.product.id}
                    className={`px-4 py-3 cursor-pointer transition-colors ${
                      selectedItemId === item.product.id
                        ? "bg-blue-900/30 border-l-2 border-blue-500"
                        : "hover:bg-slate-800/50"
                    }`}
                    onClick={() =>
                      setSelectedItemId(
                        selectedItemId === item.product.id ? null : item.product.id
                      )
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-100 truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatCurrency(item.product.price)} / {item.product.unit}
                          {item.discountPercent > 0 && (
                            <span className="ml-1 text-amber-400">-{item.discountPercent}%</span>
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-100">
                          {formatCurrency(item.total)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatQuantity(item.quantity, item.product.unit)}
                        </p>
                      </div>
                    </div>

                    {/* Controale cantitate (vizibile la selectare) */}
                    {selectedItemId === item.product.id && (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateQuantity(item.product.id, item.quantity - 1);
                          }}
                          className="w-7 h-7 rounded-lg bg-slate-700 hover:bg-slate-600 flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-sm font-mono w-12 text-center">
                          {formatQuantity(item.quantity, item.product.unit)}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateQuantity(item.product.id, item.quantity + 1);
                          }}
                          className="w-7 h-7 rounded-lg bg-slate-700 hover:bg-slate-600 flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItem(item.product.id);
                            setSelectedItemId(null);
                          }}
                          className="w-7 h-7 rounded-lg bg-red-900/60 hover:bg-red-800 flex items-center justify-center ml-auto"
                        >
                          <Trash2 className="w-3 h-3 text-red-400" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Total + Butoane plată */}
          <div className="border-t border-slate-800 p-4 space-y-3 bg-slate-900">
            {/* Sumar */}
            <div className="space-y-1.5">
              {discountTotal > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="text-slate-400">{formatCurrency(subtotal)}</span>
                </div>
              )}
              {discountTotal > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-amber-400">Discount</span>
                  <span className="text-amber-400">-{formatCurrency(discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">TVA</span>
                <span className="text-slate-400">{formatCurrency(vatTotal)}</span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-700">
                <span className="font-bold text-slate-100 text-lg">TOTAL</span>
                <span className="font-bold text-white text-2xl font-mono">
                  {formatCurrency(total)}
                </span>
              </div>
            </div>

            {/* Butoane plata rapida */}
            <div className="grid grid-cols-2 gap-2">
              <button
                className="pos-key-success py-4 text-sm font-semibold gap-2 flex flex-col items-center"
                disabled={items.length === 0}
                onClick={() => setShowPayment(true)}
              >
                <Banknote className="w-5 h-5" />
                Numerar
              </button>
              <button
                className="pos-key-accent py-4 text-sm font-semibold gap-2 flex flex-col items-center"
                disabled={items.length === 0}
                onClick={() => {
                  if (items.length === 0) return;
                  createSaleMutation.mutate([{ method: "card", amount: total }]);
                }}
              >
                <CreditCard className="w-5 h-5" />
                Card
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                className="btn-secondary py-2.5 text-sm flex items-center justify-center gap-1.5"
                disabled={items.length === 0}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retur
              </button>
              <button
                className="btn-secondary py-2.5 text-sm flex items-center justify-center gap-1.5"
                disabled={items.length === 0}
                onClick={() => setShowPayment(true)}
              >
                <ReceiptText className="w-3.5 h-3.5" /> Alt mod <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal plată numerar */}
      {showPayment && (
        <PaymentModal
          total={total}
          vatBreakdown={useCartStore.getState().vatBreakdown()}
          onConfirm={(payments) => createSaleMutation.mutate(payments)}
          onClose={() => setShowPayment(false)}
          isLoading={createSaleMutation.isPending}
        />
      )}
    </div>
  );
}
