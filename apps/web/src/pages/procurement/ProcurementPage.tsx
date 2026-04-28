import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Truck, Plus, Search, Package, ChevronRight, X,
  CheckCircle2, Clock, AlertTriangle, Send, RotateCcw,
  FileText, Building2,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency, formatDate } from "@/lib/utils";

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  draft: { label: "Schiță", color: "text-slate-400", icon: FileText },
  sent: { label: "Trimisă", color: "text-blue-400", icon: Send },
  partial: { label: "Partial", color: "text-amber-400", icon: RotateCcw },
  received: { label: "Recepționată", color: "text-green-400", icon: CheckCircle2 },
  cancelled: { label: "Anulată", color: "text-red-400", icon: X },
};

export default function ProcurementPage() {
  const [tab, setTab] = useState<"orders" | "suppliers">("orders");
  const [selectedPO, setSelectedPO] = useState<any>(null);
  const [showNewPO, setShowNewPO] = useState(false);
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const { activeStoreId } = useAuthStore();
  const qc = useQueryClient();

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ["purchase-orders", activeStoreId, statusFilter],
    queryFn: async () => {
      const p = new URLSearchParams({ limit: "50" });
      if (activeStoreId) p.set("storeId", activeStoreId);
      if (statusFilter) p.set("status", statusFilter);
      const { data } = await api.get(`/procurement/purchase-orders?${p}`);
      return data;
    },
    enabled: tab === "orders",
  });

  const { data: suppliers = [], isLoading: suppliersLoading } = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => {
      const { data } = await api.get("/procurement/suppliers");
      return data;
    },
  });

  const { data: poDetail } = useQuery({
    queryKey: ["po-detail", selectedPO?.id],
    queryFn: async () => {
      const { data } = await api.get(`/procurement/purchase-orders/${selectedPO.id}`);
      return data;
    },
    enabled: !!selectedPO?.id,
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      await api.patch(`/procurement/purchase-orders/${id}/status`, { status });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["purchase-orders"] }),
  });

  const orders: any[] = ordersData?.data ?? [];

  return (
    <div className="flex h-full">
      <div className={`flex flex-col p-6 space-y-4 ${selectedPO ? "w-1/2 border-r border-slate-800" : "flex-1"}`}>
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Truck className="w-6 h-6 text-blue-400" /> Achiziții & Furnizori
            </h1>
            <p className="text-slate-400 text-sm mt-1">Gestionare comenzi de aprovizionare</p>
          </div>
          <button
            onClick={() => tab === "orders" ? setShowNewPO(true) : setShowNewSupplier(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            {tab === "orders" ? "Comandă nouă" : "Furnizor nou"}
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-800/50 rounded-xl p-1 w-fit">
          {(["orders", "suppliers"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
                ${tab === t ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"}`}
            >
              {t === "orders" ? "Comenzi" : "Furnizori"}
              {t === "orders" && ordersData && (
                <span className="ml-2 text-xs bg-blue-600/30 text-blue-400 rounded-full px-2">
                  {ordersData.pagination?.total}
                </span>
              )}
            </button>
          ))}
        </div>

        {tab === "orders" && (
          <>
            {/* Status filter */}
            <div className="flex gap-2 flex-wrap">
              {["", "draft", "sent", "partial", "received"].map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
                    ${statusFilter === s
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-400 hover:text-slate-200"}`}
                >
                  {s === "" ? "Toate" : STATUS_CONFIG[s]?.label ?? s}
                </button>
              ))}
            </div>

            {/* Orders stats */}
            <div className="grid grid-cols-4 gap-3">
              {["draft", "sent", "partial", "received"].map((s) => {
                const count = orders.filter((o) => o.status === s).length;
                const cfg = STATUS_CONFIG[s];
                return (
                  <div key={s} className="card py-3 cursor-pointer hover:bg-slate-800/60"
                    onClick={() => setStatusFilter(s === statusFilter ? "" : s)}>
                    <p className={`text-lg font-bold ${cfg.color}`}>{count}</p>
                    <p className="text-xs text-slate-500">{cfg.label}</p>
                  </div>
                );
              })}
            </div>

            {/* Orders table */}
            <div className="card overflow-hidden p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="text-left px-4 py-3 text-slate-400 font-medium">Nr. comandă</th>
                    <th className="text-left px-4 py-3 text-slate-400 font-medium">Furnizor</th>
                    <th className="text-left px-4 py-3 text-slate-400 font-medium">Status</th>
                    <th className="text-right px-4 py-3 text-slate-400 font-medium">Total</th>
                    <th className="text-left px-4 py-3 text-slate-400 font-medium">Data</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {ordersLoading && (
                    <tr><td colSpan={6} className="text-center py-8 text-slate-500">Se încarcă...</td></tr>
                  )}
                  {orders.length === 0 && !ordersLoading && (
                    <tr><td colSpan={6} className="text-center py-10 text-slate-500">
                      <Package className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      Nicio comandă
                    </td></tr>
                  )}
                  {orders.map((o) => {
                    const cfg = STATUS_CONFIG[o.status];
                    const StatusIcon = cfg?.icon ?? FileText;
                    return (
                      <tr
                        key={o.id}
                        className={`border-b border-slate-800/50 hover:bg-slate-800/30 cursor-pointer
                          ${selectedPO?.id === o.id ? "bg-blue-600/10" : ""}`}
                        onClick={() => setSelectedPO(o)}
                      >
                        <td className="px-4 py-3 font-mono text-blue-400 text-xs">{o.orderNumber}</td>
                        <td className="px-4 py-3">
                          <p className="text-slate-200">{o.supplierName}</p>
                          <p className="text-xs text-slate-500">{o.storeName}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`flex items-center gap-1.5 text-xs font-medium ${cfg?.color}`}>
                            <StatusIcon className="w-3.5 h-3.5" /> {cfg?.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-200">
                          {formatCurrency(parseFloat(o.total))}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-xs">{formatDate(o.createdAt)}</td>
                        <td className="px-4 py-3">
                          <ChevronRight className="w-4 h-4 text-slate-600" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === "suppliers" && (
          <div className="card overflow-hidden p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="text-left px-4 py-3 text-slate-400 font-medium">Furnizor</th>
                  <th className="text-left px-4 py-3 text-slate-400 font-medium">Contact</th>
                  <th className="text-right px-4 py-3 text-slate-400 font-medium">Comenzi</th>
                  <th className="text-right px-4 py-3 text-slate-400 font-medium">Valoare totală</th>
                </tr>
              </thead>
              <tbody>
                {suppliersLoading && (
                  <tr><td colSpan={4} className="text-center py-8 text-slate-500">Se încarcă...</td></tr>
                )}
                {suppliers.map((s: any) => (
                  <tr key={s.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-500" />
                        <div>
                          <p className="text-slate-200 font-medium">{s.name}</p>
                          {s.cui && <p className="text-xs text-slate-500">CUI: {s.cui}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs">
                      {s.phone && <p>{s.phone}</p>}
                      {s.email && <p>{s.email}</p>}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">{s.totalOrders}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-200">
                      {formatCurrency(parseFloat(s.totalOrderedValue ?? 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PO Detail Panel */}
      {selectedPO && (
        <div className="w-1/2 flex flex-col p-6 space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white font-mono">{selectedPO.orderNumber}</h2>
            <button onClick={() => setSelectedPO(null)} className="text-slate-500 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {poDetail && (
            <>
              <div className="card space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-200">{poDetail.supplierName}</p>
                    <p className="text-xs text-slate-500">
                      {poDetail.supplierCui && `CUI: ${poDetail.supplierCui} · `}
                      Creat: {formatDate(poDetail.createdAt)}
                    </p>
                  </div>
                  <span className={`text-sm font-medium ${STATUS_CONFIG[poDetail.status]?.color}`}>
                    {STATUS_CONFIG[poDetail.status]?.label}
                  </span>
                </div>

                {/* Status actions */}
                <div className="flex gap-2 pt-1">
                  {poDetail.status === "draft" && (
                    <button
                      className="btn-primary text-xs flex-1"
                      onClick={() => updateStatusMutation.mutate({ id: poDetail.id, status: "sent" })}
                    >
                      <Send className="w-3 h-3 mr-1" /> Marchează trimisă
                    </button>
                  )}
                  {["sent", "partial", "draft"].includes(poDetail.status) && (
                    <button
                      className="btn-secondary text-xs flex-1 text-green-400 border-green-700/50"
                      onClick={() => updateStatusMutation.mutate({ id: poDetail.id, status: "received" })}
                    >
                      <CheckCircle2 className="w-3 h-3 mr-1" /> Recepționează tot
                    </button>
                  )}
                  {!["received", "cancelled"].includes(poDetail.status) && (
                    <button
                      className="btn-secondary text-xs text-red-400 border-red-700/50"
                      onClick={() => updateStatusMutation.mutate({ id: poDetail.id, status: "cancelled" })}
                    >
                      Anulează
                    </button>
                  )}
                </div>
              </div>

              {/* Items */}
              <div className="card space-y-3">
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Articole ({poDetail.items?.length ?? 0})
                </h3>
                {poDetail.items?.map((item: any) => (
                  <div key={item.id} className="flex items-center justify-between py-2 border-b border-slate-800/50 last:border-0">
                    <div className="flex-1">
                      <p className="text-sm text-slate-200">{item.productName}</p>
                      <p className="text-xs text-slate-500">
                        {item.quantityOrdered} {item.unit} × {formatCurrency(parseFloat(item.unitPurchasePrice))}
                        {item.quantityReceived > 0 && (
                          <span className="ml-2 text-green-400">
                            ✓ {item.quantityReceived} recepționate
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-slate-200 ml-4">
                      {formatCurrency(parseFloat(item.total))}
                    </span>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="card space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Subtotal (fără TVA)</span>
                  <span className="text-slate-200">{formatCurrency(parseFloat(poDetail.subtotal))}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">TVA</span>
                  <span className="text-slate-200">{formatCurrency(parseFloat(poDetail.vatTotal))}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t border-slate-700 pt-2">
                  <span className="text-slate-200">Total</span>
                  <span className="text-white">{formatCurrency(parseFloat(poDetail.total))}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* New PO Modal */}
      {showNewPO && (
        <NewPOModal
          suppliers={suppliers}
          onClose={() => setShowNewPO(false)}
          onSaved={() => {
            setShowNewPO(false);
            qc.invalidateQueries({ queryKey: ["purchase-orders"] });
          }}
        />
      )}

      {/* New Supplier Modal */}
      {showNewSupplier && (
        <NewSupplierModal
          onClose={() => setShowNewSupplier(false)}
          onSaved={() => {
            setShowNewSupplier(false);
            qc.invalidateQueries({ queryKey: ["suppliers"] });
          }}
        />
      )}
    </div>
  );
}

function NewSupplierModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", cui: "", phone: "", email: "", address: "" });
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: async (data: typeof form) => api.post("/procurement/suppliers", data),
    onSuccess: onSaved,
    onError: (err: any) => setError(err.response?.data?.error ?? "Eroare"),
  });

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-slate-900 rounded-2xl p-6 w-full max-w-md border border-slate-700 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Furnizor nou</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="label">Nume firmă *</label>
            <input className="input w-full" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">CUI</label>
              <input className="input w-full" value={form.cui}
                onChange={(e) => setForm({ ...form, cui: e.target.value })} />
            </div>
            <div>
              <label className="label">Telefon</label>
              <input className="input w-full" value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input w-full" type="email" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
        </div>
        <div className="flex gap-3 mt-5">
          <button className="btn-secondary flex-1" onClick={onClose}>Anulează</button>
          <button className="btn-primary flex-1" disabled={mutation.isPending}
            onClick={() => mutation.mutate(form)}>
            {mutation.isPending ? "Se salvează..." : "Salvează"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NewPOModal({
  suppliers,
  onClose,
  onSaved,
}: {
  suppliers: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { activeStoreId } = useAuthStore();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [expectedAt, setExpectedAt] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState([
    { productName: "", unit: "buc", quantityOrdered: 1, unitPurchasePrice: 0, vatRate: 19 },
  ]);
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      await api.post("/procurement/purchase-orders", {
        storeId: activeStoreId,
        supplierId,
        expectedAt: expectedAt || undefined,
        notes: notes || undefined,
        items,
      });
    },
    onSuccess: onSaved,
    onError: (err: any) => setError(err.response?.data?.error ?? "Eroare"),
  });

  const addItem = () => setItems([...items, { productName: "", unit: "buc", quantityOrdered: 1, unitPurchasePrice: 0, vatRate: 19 }]);
  const removeItem = (i: number) => setItems(items.filter((_, idx) => idx !== i));
  const updateItem = (i: number, field: string, value: any) => {
    const updated = [...items];
    (updated[i] as any)[field] = value;
    setItems(updated);
  };

  const total = items.reduce((s, item) => {
    const sub = item.quantityOrdered * item.unitPurchasePrice;
    return s + sub + sub * item.vatRate / 100;
  }, 0);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-2xl p-6 w-full max-w-2xl border border-slate-700 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Comandă achiziție nouă</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Furnizor *</label>
              <select className="input w-full" value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Selectează furnizor...</option>
                {suppliers.map((s: any) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Data livrare estimată</label>
              <input className="input w-full" type="date" value={expectedAt}
                onChange={(e) => setExpectedAt(e.target.value)} />
            </div>
          </div>

          {/* Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">Articole *</label>
              <button className="text-blue-400 text-xs hover:text-blue-300" onClick={addItem}>
                + Adaugă articol
              </button>
            </div>
            <div className="space-y-2">
              {items.map((item, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input className="input col-span-4 text-sm" placeholder="Produs"
                    value={item.productName}
                    onChange={(e) => updateItem(i, "productName", e.target.value)} />
                  <input className="input col-span-2 text-sm" type="number" placeholder="Cant." min="0"
                    value={item.quantityOrdered}
                    onChange={(e) => updateItem(i, "quantityOrdered", parseFloat(e.target.value) || 0)} />
                  <input className="input col-span-2 text-sm" type="number" placeholder="Preț ach." step="0.01"
                    value={item.unitPurchasePrice}
                    onChange={(e) => updateItem(i, "unitPurchasePrice", parseFloat(e.target.value) || 0)} />
                  <select className="input col-span-2 text-sm" value={item.vatRate}
                    onChange={(e) => updateItem(i, "vatRate", parseFloat(e.target.value))}>
                    <option value={19}>TVA 19%</option>
                    <option value={9}>TVA 9%</option>
                    <option value={5}>TVA 5%</option>
                    <option value={0}>TVA 0%</option>
                  </select>
                  <span className="text-xs text-slate-400 col-span-1 text-right">
                    {formatCurrency(item.quantityOrdered * item.unitPurchasePrice * (1 + item.vatRate / 100))}
                  </span>
                  {items.length > 1 && (
                    <button className="col-span-1 text-red-500 hover:text-red-400" onClick={() => removeItem(i)}>
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Note</label>
            <textarea className="input w-full resize-none" rows={2} value={notes}
              onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-slate-700">
            <span className="text-slate-400">Total comandă</span>
            <span className="text-xl font-bold text-white">{formatCurrency(total)}</span>
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}
        </div>

        <div className="flex gap-3 mt-5">
          <button className="btn-secondary flex-1" onClick={onClose}>Anulează</button>
          <button className="btn-primary flex-1" disabled={mutation.isPending || !supplierId || !activeStoreId}
            onClick={() => mutation.mutate()}>
            {mutation.isPending ? "Se salvează..." : "Creează comanda"}
          </button>
        </div>
      </div>
    </div>
  );
}
