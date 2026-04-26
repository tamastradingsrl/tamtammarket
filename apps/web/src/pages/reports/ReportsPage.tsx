import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line } from "recharts";
import { FileDown, BarChart3 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency, formatDate } from "@/lib/utils";

const today = new Date().toISOString().split("T")[0];
const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

export default function ReportsPage() {
  const { activeStoreId } = useAuthStore();
  const [from, setFrom] = useState(thirtyDaysAgo);
  const [to, setTo] = useState(today);
  const [groupBy, setGroupBy] = useState<"day" | "week" | "month">("day");

  const { data, isLoading } = useQuery({
    queryKey: ["sales-report", from, to, groupBy, activeStoreId],
    queryFn: async () => {
      const p = new URLSearchParams({ from, to, groupBy });
      if (activeStoreId) p.set("storeId", activeStoreId);
      const { data } = await api.get(`/reports/sales?${p}`);
      return data;
    },
  });

  const { data: topProducts = [] } = useQuery({
    queryKey: ["top-products", from, to, activeStoreId],
    queryFn: async () => {
      const p = new URLSearchParams({ from, to, limit: "10" });
      if (activeStoreId) p.set("storeId", activeStoreId);
      const { data } = await api.get(`/reports/top-products?${p}`);
      return data;
    },
  });

  const { data: vatReport } = useQuery({
    queryKey: ["vat-report", from, to, activeStoreId],
    queryFn: async () => {
      const p = new URLSearchParams({ from, to });
      if (activeStoreId) p.set("storeId", activeStoreId);
      const { data } = await api.get(`/reports/vat-report?${p}`);
      return data;
    },
  });

  const chartData = (data?.sales ?? []).map((s: any) => ({
    period: formatDate(s.period),
    vanzari: parseFloat(s.salesTotal),
    retururi: parseFloat(s.returnsTotal),
    numerar: parseFloat(s.cash),
    card: parseFloat(s.card),
  }));

  const totalSales = chartData.reduce((s: number, d: any) => s + d.vanzari, 0);
  const totalReturns = chartData.reduce((s: number, d: any) => s + d.retururi, 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Rapoarte</h1>
          <p className="text-slate-400 text-sm">Analiza vânzărilor și TVA</p>
        </div>
        <button className="btn-secondary flex items-center gap-2 text-sm">
          <FileDown className="w-4 h-4" /> Export Excel
        </button>
      </div>

      {/* Filtre */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-slate-400 mb-1">De la</label>
          <input type="date" className="input py-2 text-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Până la</label>
          <input type="date" className="input py-2 text-sm" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Grupare</label>
          <select
            className="input py-2 text-sm"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as any)}
          >
            <option value="day">Zilnic</option>
            <option value="week">Săptămânal</option>
            <option value="month">Lunar</option>
          </select>
        </div>
      </div>

      {/* Sumar */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card text-center">
          <p className="text-xs text-slate-500 mb-1">Total Vânzări</p>
          <p className="text-2xl font-bold text-white">{formatCurrency(totalSales)}</p>
        </div>
        <div className="card text-center">
          <p className="text-xs text-slate-500 mb-1">Total Retururi</p>
          <p className="text-2xl font-bold text-red-400">{formatCurrency(totalReturns)}</p>
        </div>
        <div className="card text-center">
          <p className="text-xs text-slate-500 mb-1">Net</p>
          <p className="text-2xl font-bold text-green-400">{formatCurrency(totalSales - totalReturns)}</p>
        </div>
      </div>

      {/* Grafic vanzari */}
      {chartData.length > 0 && (
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-400" /> Evoluție vânzări
          </h2>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="period" tick={{ fill: "#64748b", fontSize: 10 }} />
              <YAxis tick={{ fill: "#64748b", fontSize: 10 }} tickFormatter={(v) => `${v} RON`} />
              <Tooltip
                contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: 8 }}
                formatter={(val: number) => [formatCurrency(val)]}
              />
              <Bar dataKey="numerar" name="Numerar" fill="#f59e0b" radius={[4, 4, 0, 0]} stackId="a" />
              <Bar dataKey="card" name="Card" fill="#3b82f6" radius={[4, 4, 0, 0]} stackId="a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top produse */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">Top produse vândute</h2>
          <div className="space-y-2">
            {topProducts.map((p: any, i: number) => (
              <div key={p.productId} className="flex items-center gap-3">
                <span className="text-xs text-slate-600 w-5 shrink-0">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-200 truncate">{p.productName}</p>
                  <div className="w-full bg-slate-800 rounded-full h-1 mt-1">
                    <div
                      className="bg-blue-500 h-1 rounded-full"
                      style={{ width: `${Math.min(100, (parseFloat(p.totalRevenue) / parseFloat(topProducts[0]?.totalRevenue ?? 1)) * 100)}%` }}
                    />
                  </div>
                </div>
                <span className="text-sm font-semibold text-slate-200 shrink-0">
                  {formatCurrency(parseFloat(p.totalRevenue))}
                </span>
              </div>
            ))}
            {topProducts.length === 0 && <p className="text-slate-600 text-sm">Nicio vânzare în perioada selectată</p>}
          </div>
        </div>

        {/* Raport TVA */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">Situație TVA</h2>
          {vatReport ? (
            <div className="space-y-3">
              {vatReport.breakdown?.map((v: any) => (
                <div key={v.vatRate} className="flex justify-between py-2 border-b border-slate-800">
                  <div>
                    <p className="text-sm text-slate-200">TVA {v.vatRate}%</p>
                    <p className="text-xs text-slate-500">Bază: {formatCurrency(parseFloat(v.bazaImpozabila))}</p>
                  </div>
                  <p className="text-sm font-semibold text-slate-200">{formatCurrency(parseFloat(v.tvaColectata))}</p>
                </div>
              ))}
              {vatReport.totals && (
                <div className="flex justify-between pt-1">
                  <span className="font-semibold text-slate-200">Total TVA colectată</span>
                  <span className="font-bold text-white">{formatCurrency(vatReport.totals.tvaColectata)}</span>
                </div>
              )}
            </div>
          ) : (
            <p className="text-slate-600 text-sm">Se calculează...</p>
          )}
        </div>
      </div>
    </div>
  );
}
