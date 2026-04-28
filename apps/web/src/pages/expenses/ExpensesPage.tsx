import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Receipt, Plus, X, Filter, PieChart,
  Banknote, CreditCard, Building, HelpCircle, Trash2,
} from "lucide-react";
import { PieChart as RePieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency, formatDate } from "@/lib/utils";

const PAYMENT_ICONS: Record<string, any> = {
  cash: Banknote,
  card: CreditCard,
  transfer: Building,
  other: HelpCircle,
};

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Numerar",
  card: "Card",
  transfer: "Transfer bancar",
  other: "Altele",
};

export default function ExpensesPage() {
  const [tab, setTab] = useState<"list" | "summary">("list");
  const [showForm, setShowForm] = useState(false);
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split("T")[0];
  });
  const [dateTo, setDateTo] = useState(new Date().toISOString().split("T")[0]);
  const { activeStoreId } = useAuthStore();
  const qc = useQueryClient();

  const params = new URLSearchParams({ from: dateFrom, to: dateTo });
  if (activeStoreId) params.set("storeId", activeStoreId);

  const { data: expensesData, isLoading } = useQuery({
    queryKey: ["expenses", dateFrom, dateTo, activeStoreId],
    queryFn: async () => {
      const { data } = await api.get(`/expenses?${params}&limit=100`);
      return data;
    },
  });

  const { data: summary } = useQuery({
    queryKey: ["expenses-summary", dateFrom, dateTo, activeStoreId],
    queryFn: async () => {
      const { data } = await api.get(`/expenses/summary?${params}`);
      return data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/expenses/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["expenses-summary"] });
    },
  });

  const expenses: any[] = expensesData?.data ?? [];
  const totals = expensesData?.totals;

  const pieData = summary?.byCategory
    ?.filter((c: any) => parseFloat(c.totalAmount) > 0)
    ?.map((c: any) => ({
      name: c.categoryName ?? "Fără categorie",
      value: parseFloat(c.totalAmount),
      color: c.categoryColor ?? "#6366f1",
    })) ?? [];

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Receipt className="w-6 h-6 text-blue-400" /> Cheltuieli Operaționale
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Perioadă: {formatDate(dateFrom)} — {formatDate(dateTo)}
          </p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> Cheltuială nouă
        </button>
      </div>

      {/* Date filters */}
      <div className="card flex items-center gap-4 py-3">
        <Filter className="w-4 h-4 text-slate-400 shrink-0" />
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">De la</label>
            <input type="date" className="input text-sm py-1.5 px-2" value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Până la</label>
            <input type="date" className="input text-sm py-1.5 px-2" value={dateTo}
              onChange={(e) => setDateTo(e.target.value)} />
          </div>
          {/* Quick presets */}
          {[
            { label: "Luna curentă", fn: () => {
              const d = new Date(); d.setDate(1);
              setDateFrom(d.toISOString().split("T")[0]);
              setDateTo(new Date().toISOString().split("T")[0]);
            }},
            { label: "Luna trecută", fn: () => {
              const d = new Date(); d.setDate(0);
              const to = d.toISOString().split("T")[0];
              d.setDate(1);
              setDateFrom(d.toISOString().split("T")[0]);
              setDateTo(to);
            }},
          ].map((p) => (
            <button key={p.label} className="text-xs text-blue-400 hover:text-blue-300 underline-offset-2 hover:underline"
              onClick={p.fn}>{p.label}</button>
          ))}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card py-3">
          <p className="text-xs text-slate-500">Total cheltuieli</p>
          <p className="text-2xl font-bold text-red-400 mt-1">
            {formatCurrency(parseFloat(totals?.totalAmount ?? 0))}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{totals?.count ?? 0} înregistrări</p>
        </div>
        <div className="card py-3">
          <p className="text-xs text-slate-500">TVA deductibil</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">
            {formatCurrency(parseFloat(totals?.totalVat ?? 0))}
          </p>
        </div>
        <div className="card py-3">
          <p className="text-xs text-slate-500">Fără TVA</p>
          <p className="text-2xl font-bold text-slate-200 mt-1">
            {formatCurrency(parseFloat(totals?.totalAmount ?? 0) - parseFloat(totals?.totalVat ?? 0))}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 rounded-xl p-1 w-fit">
        {(["list", "summary"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
              ${tab === t ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"}`}
          >
            {t === "list" ? "Listă cheltuieli" : "Sumar & Grafice"}
          </button>
        ))}
      </div>

      {tab === "list" && (
        <div className="card overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Data</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Descriere</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Categorie</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Metodă plată</th>
                <th className="text-right px-4 py-3 text-slate-400 font-medium">Sumă</th>
                <th className="text-right px-4 py-3 text-slate-400 font-medium">TVA</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={7} className="text-center py-8 text-slate-500">Se încarcă...</td></tr>
              )}
              {expenses.length === 0 && !isLoading && (
                <tr><td colSpan={7} className="text-center py-10 text-slate-500">
                  <Receipt className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  Nicio cheltuială înregistrată în această perioadă
                </td></tr>
              )}
              {expenses.map((e) => {
                const PayIcon = PAYMENT_ICONS[e.paymentMethod] ?? HelpCircle;
                return (
                  <tr key={e.id} className="border-b border-slate-800/50 hover:bg-slate-800/20">
                    <td className="px-4 py-3 text-slate-400 text-xs">
                      {formatDate(e.expenseDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-200">{e.description}</p>
                      {e.receiptNumber && (
                        <p className="text-xs text-slate-500">Nr: {e.receiptNumber}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {e.categoryName ? (
                        <span className="inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: `${e.categoryColor}20`, color: e.categoryColor }}>
                          {e.categoryName}
                        </span>
                      ) : (
                        <span className="text-slate-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      <span className="flex items-center gap-1.5 text-xs">
                        <PayIcon className="w-3.5 h-3.5" />
                        {PAYMENT_LABELS[e.paymentMethod]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-red-400">
                      {formatCurrency(parseFloat(e.amount))}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400 text-xs">
                      {parseFloat(e.vatAmount) > 0
                        ? formatCurrency(parseFloat(e.vatAmount))
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => {
                          if (confirm("Șterge această cheltuială?")) {
                            deleteMutation.mutate(e.id);
                          }
                        }}
                        className="text-slate-600 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === "summary" && summary && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Pie chart by category */}
          <div className="card">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-blue-400" /> Distribuție pe categorii
            </h3>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={260}>
                <RePieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90}
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    labelLine={false}
                  >
                    {pieData.map((entry: any, i: number) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                </RePieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-slate-500 text-center py-8">Nicio cheltuială în perioadă</p>
            )}
          </div>

          {/* Category breakdown */}
          <div className="card">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">Detaliu pe categorii</h3>
            <div className="space-y-3">
              {summary.byCategory?.map((cat: any) => {
                const total = parseFloat(totals?.totalAmount ?? 0);
                const catTotal = parseFloat(cat.totalAmount);
                const pct = total > 0 ? (catTotal / total * 100) : 0;
                return (
                  <div key={cat.categoryId ?? "none"}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm text-slate-300 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.categoryColor ?? "#6366f1" }} />
                        {cat.categoryName ?? "Fără categorie"}
                      </span>
                      <span className="text-sm font-semibold text-slate-200">
                        {formatCurrency(catTotal)}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full">
                      <div className="h-1.5 rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: cat.categoryColor ?? "#6366f1",
                        }} />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{cat.count} înregistrări · {pct.toFixed(1)}%</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Monthly trend */}
          {summary.byMonth?.length > 0 && (
            <div className="card lg:col-span-2">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Trend lunar cheltuieli</h3>
              <div className="space-y-2">
                {summary.byMonth.slice(0, 6).map((m: any) => {
                  const maxVal = Math.max(...summary.byMonth.map((mm: any) => parseFloat(mm.totalAmount)));
                  const pct = maxVal > 0 ? (parseFloat(m.totalAmount) / maxVal * 100) : 0;
                  return (
                    <div key={m.month} className="flex items-center gap-3">
                      <span className="text-xs text-slate-400 w-20 shrink-0">
                        {new Date(m.month).toLocaleDateString("ro-RO", { month: "short", year: "numeric" })}
                      </span>
                      <div className="flex-1 h-6 bg-slate-800 rounded-lg overflow-hidden">
                        <div className="h-6 bg-red-500/40 rounded-lg flex items-center px-2"
                          style={{ width: `${pct}%` }}>
                        </div>
                      </div>
                      <span className="text-sm text-slate-300 w-28 text-right shrink-0">
                        {formatCurrency(parseFloat(m.totalAmount))}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <NewExpenseModal
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            qc.invalidateQueries({ queryKey: ["expenses"] });
            qc.invalidateQueries({ queryKey: ["expenses-summary"] });
          }}
        />
      )}
    </div>
  );
}

function NewExpenseModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { activeStoreId } = useAuthStore();
  const [form, setForm] = useState({
    description: "",
    amount: "",
    vatAmount: "",
    paymentMethod: "cash",
    receiptNumber: "",
    expenseDate: new Date().toISOString().split("T")[0],
    categoryId: "",
    notes: "",
  });
  const [error, setError] = useState("");

  const { data: categories = [] } = useQuery({
    queryKey: ["expense-categories"],
    queryFn: async () => {
      const { data } = await api.get("/expenses/categories");
      return data;
    },
  });

  const mutation = useMutation({
    mutationFn: async () => {
      await api.post("/expenses", {
        ...form,
        amount: parseFloat(form.amount),
        vatAmount: form.vatAmount ? parseFloat(form.vatAmount) : 0,
        storeId: activeStoreId || undefined,
        categoryId: form.categoryId || undefined,
        receiptNumber: form.receiptNumber || undefined,
        notes: form.notes || undefined,
      });
    },
    onSuccess: onSaved,
    onError: (err: any) => setError(err.response?.data?.error ?? "Eroare"),
  });

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-2xl p-6 w-full max-w-md border border-slate-700 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Înregistrare cheltuială</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="label">Descriere *</label>
            <input className="input w-full" placeholder="ex: Factură curent electric"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Sumă totală (RON) *</label>
              <input className="input w-full" type="number" min="0" step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div>
              <label className="label">din care TVA (RON)</label>
              <input className="input w-full" type="number" min="0" step="0.01"
                value={form.vatAmount}
                onChange={(e) => setForm({ ...form, vatAmount: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Categorie</label>
              <select className="input w-full" value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">Fără categorie</option>
                {categories.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Metodă plată</label>
              <select className="input w-full" value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                {Object.entries(PAYMENT_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Data cheltuielii *</label>
              <input className="input w-full" type="date" value={form.expenseDate}
                onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
            </div>
            <div>
              <label className="label">Nr. document</label>
              <input className="input w-full" placeholder="Factură/Chitanță"
                value={form.receiptNumber}
                onChange={(e) => setForm({ ...form, receiptNumber: e.target.value })} />
            </div>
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
            disabled={mutation.isPending || !form.description || !form.amount}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Se salvează..." : "Salvează"}
          </button>
        </div>
      </div>
    </div>
  );
}
