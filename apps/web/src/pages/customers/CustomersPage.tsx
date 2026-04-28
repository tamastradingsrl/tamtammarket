import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users, Search, Plus, Phone, Mail, Star, TrendingUp,
  X, ChevronRight, Gift, ShoppingBag, AlertCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["customers", search, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), limit: "50" });
      if (search) p.set("search", search);
      const { data } = await api.get(`/customers?${p}`);
      return data;
    },
  });

  const { data: customerDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["customer", selectedCustomer?.id],
    queryFn: async () => {
      const { data } = await api.get(`/customers/${selectedCustomer.id}`);
      return data;
    },
    enabled: !!selectedCustomer?.id,
  });

  const { data: customerReceipts } = useQuery({
    queryKey: ["customer-receipts", selectedCustomer?.id],
    queryFn: async () => {
      const { data } = await api.get(`/customers/${selectedCustomer.id}/receipts?limit=10`);
      return data;
    },
    enabled: !!selectedCustomer?.id,
  });

  const customers: any[] = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <div className="flex h-full">
      {/* Main list */}
      <div className={`flex flex-col p-6 space-y-4 ${selectedCustomer ? "w-1/2 border-r border-slate-800" : "flex-1"}`}>
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Users className="w-6 h-6 text-blue-400" /> Clienți CRM
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              {pagination?.total ?? 0} clienți înregistrați
            </p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Client nou
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-full"
            placeholder="Caută după nume, telefon, email..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-3 gap-3">
          <div className="card py-3">
            <p className="text-xs text-slate-500">Total clienți</p>
            <p className="text-xl font-bold text-white mt-1">{pagination?.total ?? 0}</p>
          </div>
          <div className="card py-3">
            <p className="text-xs text-slate-500">Cu puncte fidelitate</p>
            <p className="text-xl font-bold text-amber-400 mt-1">
              {customers.filter((c) => c.loyaltyPoints > 0).length}
            </p>
          </div>
          <div className="card py-3">
            <p className="text-xs text-slate-500">Valoare medie client</p>
            <p className="text-xl font-bold text-green-400 mt-1">
              {customers.length > 0
                ? formatCurrency(customers.reduce((s, c) => s + parseFloat(c.totalSpent ?? 0), 0) / customers.length)
                : "0 RON"}
            </p>
          </div>
        </div>

        {/* Table */}
        <div className="card overflow-hidden p-0">
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="text-left px-4 py-3 text-slate-400 font-medium">Client</th>
                  <th className="text-left px-4 py-3 text-slate-400 font-medium">Contact</th>
                  <th className="text-right px-4 py-3 text-slate-400 font-medium">Total chelt.</th>
                  <th className="text-right px-4 py-3 text-slate-400 font-medium">Puncte</th>
                  <th className="text-right px-4 py-3 text-slate-400 font-medium">Vizite</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr><td colSpan={6} className="text-center py-8 text-slate-500">Se încarcă...</td></tr>
                )}
                {!isLoading && customers.length === 0 && (
                  <tr><td colSpan={6} className="text-center py-8 text-slate-500">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    Niciun client găsit
                  </td></tr>
                )}
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    className={`border-b border-slate-800/50 hover:bg-slate-800/30 cursor-pointer transition-colors
                      ${selectedCustomer?.id === c.id ? "bg-blue-600/10" : ""}`}
                    onClick={() => setSelectedCustomer(c)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-700/50 flex items-center justify-center text-xs text-blue-300 font-bold shrink-0">
                          {(c.firstName?.[0] ?? c.phone?.[0] ?? "?").toUpperCase()}
                        </div>
                        <div>
                          <p className="text-slate-200 font-medium">
                            {c.firstName || c.lastName
                              ? `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim()
                              : <span className="text-slate-500 italic">Fără nume</span>}
                          </p>
                          {c.lastPurchaseAt && (
                            <p className="text-xs text-slate-500">
                              Ultima vizită: {formatDate(c.lastPurchaseAt)}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      <div className="space-y-0.5">
                        {c.phone && (
                          <p className="flex items-center gap-1 text-xs">
                            <Phone className="w-3 h-3" /> {c.phone}
                          </p>
                        )}
                        {c.email && (
                          <p className="flex items-center gap-1 text-xs">
                            <Mail className="w-3 h-3" /> {c.email}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-green-400">
                      {formatCurrency(parseFloat(c.totalSpent ?? 0))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.loyaltyPoints > 0 ? (
                        <span className="text-amber-400 flex items-center justify-end gap-1">
                          <Star className="w-3 h-3" /> {c.loyaltyPoints}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">{c.totalReceipts}</td>
                    <td className="px-4 py-3">
                      <ChevronRight className="w-4 h-4 text-slate-600" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination && pagination.pages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
              <p className="text-xs text-slate-500">
                Pagina {page} din {pagination.pages}
              </p>
              <div className="flex gap-2">
                <button
                  className="btn-secondary text-xs py-1 px-3"
                  disabled={page <= 1}
                  onClick={() => setPage(p => p - 1)}
                >Anterior</button>
                <button
                  className="btn-secondary text-xs py-1 px-3"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage(p => p + 1)}
                >Următor</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Customer detail panel */}
      {selectedCustomer && (
        <div className="w-1/2 flex flex-col p-6 space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">
              {customerDetail
                ? `${customerDetail.firstName ?? ""} ${customerDetail.lastName ?? ""}`.trim() || "Client fără nume"
                : "Se încarcă..."}
            </h2>
            <button onClick={() => setSelectedCustomer(null)} className="text-slate-500 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {detailLoading ? (
            <div className="text-slate-500 text-center py-8">Se încarcă...</div>
          ) : customerDetail && (
            <>
              {/* Contact info */}
              <div className="card space-y-2">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Date contact</h3>
                {customerDetail.phone && (
                  <p className="flex items-center gap-2 text-sm text-slate-300">
                    <Phone className="w-4 h-4 text-slate-500" /> {customerDetail.phone}
                  </p>
                )}
                {customerDetail.email && (
                  <p className="flex items-center gap-2 text-sm text-slate-300">
                    <Mail className="w-4 h-4 text-slate-500" /> {customerDetail.email}
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  Înregistrat: {formatDate(customerDetail.createdAt)}
                </p>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-3">
                <div className="card py-3 text-center">
                  <TrendingUp className="w-5 h-5 text-green-400 mx-auto mb-1" />
                  <p className="text-lg font-bold text-white">
                    {formatCurrency(parseFloat(customerDetail.totalSpent ?? 0))}
                  </p>
                  <p className="text-xs text-slate-500">Total cheltuit</p>
                </div>
                <div className="card py-3 text-center">
                  <ShoppingBag className="w-5 h-5 text-blue-400 mx-auto mb-1" />
                  <p className="text-lg font-bold text-white">{customerDetail.totalReceipts}</p>
                  <p className="text-xs text-slate-500">Vizite</p>
                </div>
                <div className="card py-3 text-center">
                  <Gift className="w-5 h-5 text-amber-400 mx-auto mb-1" />
                  <p className="text-lg font-bold text-amber-400">{customerDetail.loyaltyPoints}</p>
                  <p className="text-xs text-slate-500">Puncte</p>
                </div>
              </div>

              {/* Recent receipts */}
              <div className="card space-y-3">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Ultimele cumpărături
                </h3>
                {customerReceipts?.data?.length === 0 && (
                  <p className="text-slate-600 text-sm">Nicio cumpărătură</p>
                )}
                {customerReceipts?.data?.map((r: any) => (
                  <div key={r.id} className="flex items-center justify-between py-2 border-b border-slate-800/50 last:border-0">
                    <div>
                      <p className="text-sm text-slate-200 font-medium">{r.receiptNumber}</p>
                      <p className="text-xs text-slate-500">{formatDateTime(r.createdAt)}</p>
                      <p className="text-xs text-slate-500">{r.storeName} · {r.itemCount} produse</p>
                    </div>
                    <span className={`text-sm font-semibold ${r.type === "sale" ? "text-green-400" : "text-red-400"}`}>
                      {r.type === "return" ? "-" : ""}{formatCurrency(parseFloat(r.total))}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* New Customer Modal */}
      {showForm && (
        <NewCustomerModal
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            qc.invalidateQueries({ queryKey: ["customers"] });
          }}
        />
      )}
    </div>
  );
}

function NewCustomerModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    firstName: "", lastName: "", phone: "", email: "", notes: "",
  });
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: async (data: typeof form) => {
      await api.post("/customers", data);
    },
    onSuccess: onSaved,
    onError: (err: any) => {
      setError(err.response?.data?.error ?? "Eroare la salvare");
    },
  });

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-slate-900 rounded-2xl p-6 w-full max-w-md border border-slate-700 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Client nou</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Prenume</label>
              <input className="input w-full" value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <label className="label">Nume</label>
              <input className="input w-full" value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Telefon *</label>
            <input className="input w-full" placeholder="07xx xxx xxx" value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input w-full" type="email" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label">Note</label>
            <textarea className="input w-full resize-none" rows={2} value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
        </div>

        <div className="flex gap-3 mt-5">
          <button className="btn-secondary flex-1" onClick={onClose}>Anulează</button>
          <button
            className="btn-primary flex-1"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(form)}
          >
            {mutation.isPending ? "Se salvează..." : "Salvează"}
          </button>
        </div>
      </div>
    </div>
  );
}
