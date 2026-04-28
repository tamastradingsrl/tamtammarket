import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Tag, Plus, X, Percent, DollarSign, Gift, Clock,
  CheckCircle2, AlertCircle, ToggleLeft, ToggleRight,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatCurrency } from "@/lib/utils";

const TYPE_CONFIG: Record<string, { label: string; icon: any; color: string }> = {
  percent: { label: "Reducere %", icon: Percent, color: "text-blue-400" },
  fixed: { label: "Reducere fixă", icon: DollarSign, color: "text-green-400" },
  bxgy: { label: "Cumpără X, ia Y gratis", icon: Gift, color: "text-purple-400" },
};

const SCOPE_LABELS: Record<string, string> = {
  all: "Toate produsele",
  category: "Categorie",
  product: "Produse selectate",
  loyalty: "Clienți fideli",
};

export default function PromotionsPage() {
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<"active" | "all">("active");
  const qc = useQueryClient();

  const { data: promos = [], isLoading } = useQuery({
    queryKey: ["promotions", filter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (filter === "active") p.set("active", "true");
      p.set("includeExpired", filter === "all" ? "true" : "false");
      const { data } = await api.get(`/promotions?${p}`);
      return data;
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      await api.patch(`/promotions/${id}`, { isActive });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["promotions"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/promotions/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["promotions"] }),
  });

  const now = new Date();
  const activeCount = promos.filter((p: any) => p.isActive && (!p.endsAt || new Date(p.endsAt) >= now)).length;

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Tag className="w-6 h-6 text-blue-400" /> Promoții & Reduceri
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {activeCount} promoții active acum
          </p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Promoție nouă
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card py-3">
          <p className="text-xs text-slate-500">Active acum</p>
          <p className="text-2xl font-bold text-green-400 mt-1">{activeCount}</p>
        </div>
        <div className="card py-3">
          <p className="text-xs text-slate-500">Total utilizări</p>
          <p className="text-2xl font-bold text-blue-400 mt-1">
            {promos.reduce((s: number, p: any) => s + (p.usesCount ?? 0), 0)}
          </p>
        </div>
        <div className="card py-3">
          <p className="text-xs text-slate-500">Cu cod cupon</p>
          <p className="text-2xl font-bold text-purple-400 mt-1">
            {promos.filter((p: any) => p.couponCode).length}
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex gap-1 bg-slate-800/50 rounded-xl p-1 w-fit">
        {(["active", "all"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
              ${filter === f ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"}`}
          >
            {f === "active" ? "Active" : "Toate"}
          </button>
        ))}
      </div>

      {/* Promotions grid */}
      {isLoading && <div className="text-slate-500 text-center py-10">Se încarcă...</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {promos.map((promo: any) => {
          const typeCfg = TYPE_CONFIG[promo.type];
          const TypeIcon = typeCfg?.icon ?? Tag;
          const isExpired = promo.endsAt && new Date(promo.endsAt) < now;
          const isNotStarted = new Date(promo.startsAt) > now;

          return (
            <div
              key={promo.id}
              className={`card relative ${!promo.isActive || isExpired ? "opacity-60" : ""}`}
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className={`w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center`}>
                    <TypeIcon className={`w-5 h-5 ${typeCfg?.color ?? "text-slate-400"}`} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{promo.name}</p>
                    <p className={`text-xs ${typeCfg?.color}`}>{typeCfg?.label}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleMutation.mutate({ id: promo.id, isActive: !promo.isActive })}
                  className={`text-2xl ${promo.isActive ? "text-green-400" : "text-slate-600"}`}
                >
                  {promo.isActive
                    ? <ToggleRight className="w-6 h-6" />
                    : <ToggleLeft className="w-6 h-6" />}
                </button>
              </div>

              {/* Value */}
              <div className="bg-slate-800/50 rounded-lg p-3 mb-3">
                <p className="text-2xl font-bold text-white">
                  {promo.type === "percent" && `${promo.value}%`}
                  {promo.type === "fixed" && formatCurrency(promo.value)}
                  {promo.type === "bxgy" && `${promo.buyQuantity} + ${promo.getQuantity} gratis`}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {SCOPE_LABELS[promo.scope]}
                  {promo.minOrderAmount && ` · Min. ${formatCurrency(promo.minOrderAmount)}`}
                  {promo.maxUses && ` · Max ${promo.maxUses} utilizări`}
                </p>
              </div>

              {/* Details */}
              <div className="space-y-1.5 text-xs text-slate-400">
                {promo.couponCode && (
                  <p className="flex items-center gap-1.5">
                    <Tag className="w-3 h-3" />
                    Cod: <span className="font-mono font-bold text-blue-400 bg-blue-900/30 px-1.5 py-0.5 rounded">
                      {promo.couponCode}
                    </span>
                  </p>
                )}
                <p className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  {formatDate(promo.startsAt)}
                  {promo.endsAt && ` → ${formatDate(promo.endsAt)}`}
                  {!promo.endsAt && " (fără expirare)"}
                </p>
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-green-500" />
                  {promo.usesCount} utilizări
                  {promo.maxUses && ` din ${promo.maxUses}`}
                </p>
              </div>

              {/* Status badge */}
              {isExpired && (
                <span className="absolute top-3 right-12 text-xs bg-red-900/50 text-red-400 px-2 py-0.5 rounded-full">
                  Expirată
                </span>
              )}
              {isNotStarted && (
                <span className="absolute top-3 right-12 text-xs bg-amber-900/50 text-amber-400 px-2 py-0.5 rounded-full">
                  Programată
                </span>
              )}
            </div>
          );
        })}

        {promos.length === 0 && !isLoading && (
          <div className="col-span-3 text-center py-16 text-slate-500">
            <Tag className="w-12 h-12 mx-auto mb-4 opacity-30" />
            <p className="text-lg font-medium">Nicio promoție</p>
            <p className="text-sm mt-1">Creați prima promoție pentru a atrage mai mulți clienți</p>
          </div>
        )}
      </div>

      {/* New Promotion Modal */}
      {showForm && (
        <NewPromotionModal
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            qc.invalidateQueries({ queryKey: ["promotions"] });
          }}
        />
      )}
    </div>
  );
}

function NewPromotionModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: "",
    type: "percent" as "percent" | "fixed" | "bxgy",
    value: 10,
    scope: "all",
    minOrderAmount: "",
    couponCode: "",
    startsAt: new Date().toISOString().split("T")[0],
    endsAt: "",
    maxUses: "",
    buyQuantity: 2,
    getQuantity: 1,
    description: "",
  });
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      await api.post("/promotions", {
        ...form,
        value: parseFloat(String(form.value)),
        minOrderAmount: form.minOrderAmount ? parseFloat(form.minOrderAmount) : undefined,
        maxUses: form.maxUses ? parseInt(form.maxUses) : undefined,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
        couponCode: form.couponCode || undefined,
      });
    },
    onSuccess: onSaved,
    onError: (err: any) => setError(err.response?.data?.error ?? "Eroare"),
  });

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-2xl p-6 w-full max-w-lg border border-slate-700 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Promoție nouă</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label">Denumire promoție *</label>
            <input className="input w-full" placeholder="ex: Reducere de vară -20%"
              value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>

          <div>
            <label className="label">Descriere</label>
            <input className="input w-full" placeholder="Descriere scurtă..."
              value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          {/* Type selector */}
          <div>
            <label className="label">Tip reducere *</label>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(TYPE_CONFIG).map(([type, cfg]) => {
                const Icon = cfg.icon;
                return (
                  <button
                    key={type}
                    onClick={() => setForm({ ...form, type: type as any })}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-colors
                      ${form.type === type
                        ? "border-blue-500 bg-blue-500/10 text-white"
                        : "border-slate-700 text-slate-400 hover:border-slate-600"}`}
                  >
                    <Icon className={`w-5 h-5 ${form.type === type ? cfg.color : ""}`} />
                    <span className="text-xs font-medium text-center leading-tight">{cfg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Value */}
          {form.type !== "bxgy" && (
            <div>
              <label className="label">
                {form.type === "percent" ? "Procent reducere (%)  *" : "Sumă reducere (RON) *"}
              </label>
              <input className="input w-full" type="number" min="0" step="0.01"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: parseFloat(e.target.value) || 0 })} />
            </div>
          )}

          {form.type === "bxgy" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Cumpără (cantitate)</label>
                <input className="input w-full" type="number" min="1"
                  value={form.buyQuantity}
                  onChange={(e) => setForm({ ...form, buyQuantity: parseInt(e.target.value) || 1 })} />
              </div>
              <div>
                <label className="label">Primești gratis</label>
                <input className="input w-full" type="number" min="1"
                  value={form.getQuantity}
                  onChange={(e) => setForm({ ...form, getQuantity: parseInt(e.target.value) || 1 })} />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Comandă minimă (RON)</label>
              <input className="input w-full" type="number" min="0" placeholder="Opțional"
                value={form.minOrderAmount}
                onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })} />
            </div>
            <div>
              <label className="label">Cod cupon</label>
              <input className="input w-full" placeholder="ex: VARA2025"
                value={form.couponCode}
                onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Data start *</label>
              <input className="input w-full" type="date"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
            </div>
            <div>
              <label className="label">Data expirare</label>
              <input className="input w-full" type="date"
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="label">Număr maxim utilizări</label>
            <input className="input w-full" type="number" min="1" placeholder="Nelimitat"
              value={form.maxUses}
              onChange={(e) => setForm({ ...form, maxUses: e.target.value })} />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}
        </div>

        <div className="flex gap-3 mt-5">
          <button className="btn-secondary flex-1" onClick={onClose}>Anulează</button>
          <button
            className="btn-primary flex-1"
            disabled={mutation.isPending || !form.name}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Se salvează..." : "Activează promoția"}
          </button>
        </div>
      </div>
    </div>
  );
}
