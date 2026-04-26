import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Search, Warehouse, ArrowDownToLine } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency } from "@/lib/utils";

export default function InventoryPage() {
  const { activeStoreId } = useAuthStore();
  const [search, setSearch] = useState("");
  const [showLowOnly, setShowLowOnly] = useState(false);
  const [tab, setTab] = useState<"stock" | "receptions">("stock");

  const { data: stock = [], isLoading } = useQuery({
    queryKey: ["stock", activeStoreId, search, showLowOnly],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (activeStoreId) p.set("storeId", activeStoreId);
      if (search) p.set("search", search);
      if (showLowOnly) p.set("lowStock", "true");
      const { data } = await api.get(`/inventory/stock?${p}`);
      return data;
    },
  });

  const lowCount = stock.filter((s: any) => s.isLowStock).length;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Stoc & Recepții</h1>
          <p className="text-slate-400 text-sm">
            {stock.length} produse
            {lowCount > 0 && (
              <span className="ml-2 text-amber-400">· {lowCount} cu stoc scăzut</span>
            )}
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <ArrowDownToLine className="w-4 h-4" /> Recepție marfă
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-0">
        {(["stock", "receptions"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            {t === "stock" ? "Stoc curent" : "Recepții NIR"}
          </button>
        ))}
      </div>

      {tab === "stock" && (
        <>
          {/* Filtre */}
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                className="input pl-9"
                placeholder="Caută produs..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              onClick={() => setShowLowOnly(!showLowOnly)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors ${
                showLowOnly
                  ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700"
              }`}
            >
              <AlertTriangle className="w-4 h-4" /> Stoc scăzut
            </button>
          </div>

          {/* Table stoc */}
          <div className="card p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 text-xs uppercase">
                    <th className="text-left px-4 py-3 font-medium">Produs</th>
                    <th className="text-left px-4 py-3 font-medium">Categorie</th>
                    <th className="text-right px-4 py-3 font-medium">Stoc curent</th>
                    <th className="text-right px-4 py-3 font-medium">Stoc minim</th>
                    <th className="text-right px-4 py-3 font-medium">Preț achizitie</th>
                    <th className="text-right px-4 py-3 font-medium">Valoare stoc</th>
                    <th className="text-center px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {isLoading && (
                    <tr><td colSpan={7} className="text-center py-8 text-slate-500">Se încarcă...</td></tr>
                  )}
                  {!isLoading && stock.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center py-12">
                        <Warehouse className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                        <p className="text-slate-500">Niciun produs în stoc</p>
                      </td>
                    </tr>
                  )}
                  {stock.map((s: any) => {
                    const qty = parseFloat(s.quantity);
                    const minStock = parseFloat(s.minStock);
                    const stockValue = s.purchasePrice ? qty * parseFloat(s.purchasePrice) : null;

                    return (
                      <tr key={`${s.id}-${s.storeId}`} className="hover:bg-slate-800/50 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-100">{s.name}</p>
                          {s.barcode && <p className="text-xs text-slate-500 font-mono">{s.barcode}</p>}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-xs">{s.categoryName ?? "—"}</td>
                        <td className="px-4 py-3 text-right">
                          <span className={`font-mono font-semibold ${s.isLowStock ? "text-amber-400" : "text-slate-100"}`}>
                            {qty.toFixed(0)} {s.unit}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500 font-mono text-xs">
                          {minStock.toFixed(0)} {s.unit}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-400">
                          {s.purchasePrice ? formatCurrency(parseFloat(s.purchasePrice)) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {stockValue !== null ? formatCurrency(stockValue) : "—"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {s.isLowStock ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs">
                              <AlertTriangle className="w-3 h-3" /> Scăzut
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 text-xs">
                              ✓ OK
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "receptions" && (
        <div className="card flex flex-col items-center justify-center py-16 text-slate-600">
          <ArrowDownToLine className="w-10 h-10 mb-3" />
          <p className="text-sm">Modulul de recepții NIR</p>
          <p className="text-xs mt-1">Înregistrare intrări marfă de la furnizori</p>
          <button className="btn-primary mt-4 text-sm">Recepție nouă</button>
        </div>
      )}
    </div>
  );
}
