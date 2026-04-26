import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Plus, Search, Edit2, ToggleLeft, ToggleRight, Package } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency } from "@/lib/utils";

export default function ProductsPage() {
  const { activeStoreId } = useAuthStore();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["products", search, page, activeStoreId],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), limit: "30" });
      if (search) p.set("search", search);
      if (activeStoreId) p.set("storeId", activeStoreId);
      const { data } = await api.get(`/products?${p}`);
      return data;
    },
  });

  const { data: vatRates = [] } = useQuery({
    queryKey: ["vat-rates"],
    queryFn: async () => {
      const { data } = await api.get("/products/vat-rates/list");
      return data;
    },
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await api.get("/products/categories/list");
      return data;
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await api.patch(`/products/${id}`, { isActive: !isActive });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success("Produs actualizat");
    },
  });

  const products = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Produse</h1>
          <p className="text-slate-400 text-sm">
            {pagination?.total ?? 0} produse în nomenclator
          </p>
        </div>
        <button
          className="btn-primary flex items-center gap-2"
          onClick={() => setShowForm(true)}
        >
          <Plus className="w-4 h-4" /> Produs nou
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          className="input pl-9"
          placeholder="Caută după nume, cod bare, SKU..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
      </div>

      {/* Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400 text-xs uppercase">
                <th className="text-left px-4 py-3 font-medium">Produs</th>
                <th className="text-left px-4 py-3 font-medium">Cod bare</th>
                <th className="text-left px-4 py-3 font-medium">Categorie</th>
                <th className="text-right px-4 py-3 font-medium">Preț vânzare</th>
                <th className="text-right px-4 py-3 font-medium">TVA</th>
                <th className="text-right px-4 py-3 font-medium">Stoc</th>
                <th className="text-center px-4 py-3 font-medium">Activ</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {isLoading && (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">
                    Se încarcă...
                  </td>
                </tr>
              )}
              {!isLoading && products.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-12">
                    <Package className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                    <p className="text-slate-500">Niciun produs găsit</p>
                  </td>
                </tr>
              )}
              {products.map((p: any) => (
                <tr key={p.id} className="hover:bg-slate-800/50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-100">{p.name}</p>
                    {p.sku && <p className="text-xs text-slate-500">SKU: {p.sku}</p>}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-400 text-xs">{p.barcode ?? "—"}</td>
                  <td className="px-4 py-3">
                    {p.categoryName ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-700 text-slate-300 text-xs">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: p.categoryColor ?? "#475569" }}
                        />
                        {p.categoryName}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-100">
                    {formatCurrency(parseFloat(p.price))}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-400">{p.vatRateValue}%</td>
                  <td className="px-4 py-3 text-right">
                    {p.stockQuantity !== null ? (
                      <span className={parseFloat(p.stockQuantity) <= p.minStock ? "text-amber-400" : "text-slate-300"}>
                        {parseFloat(p.stockQuantity).toFixed(0)} {p.unit}
                      </span>
                    ) : <span className="text-slate-600">—</span>}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => toggleMutation.mutate({ id: p.id, isActive: p.isActive })}
                      className={p.isActive ? "text-green-400" : "text-slate-600"}
                    >
                      {p.isActive ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button className="text-slate-500 hover:text-slate-300 p-1">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {pagination && pagination.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
            <p className="text-xs text-slate-500">
              {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} din {pagination.total}
            </p>
            <div className="flex gap-2">
              <button
                className="btn-secondary py-1.5 px-3 text-xs"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </button>
              <button
                className="btn-secondary py-1.5 px-3 text-xs"
                disabled={page >= pagination.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Următor
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
