import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  LineChart, Line, ComposedChart, Area,
} from "recharts";
import {
  FileDown, BarChart3, TrendingUp, Users, DollarSign,
  Target, Award, ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency, formatDate } from "@/lib/utils";

const today = new Date().toISOString().split("T")[0];
const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

type Tab = "sales" | "profit" | "employees" | "customers" | "vat";

const TABS: Array<{ id: Tab; label: string; icon: any }> = [
  { id: "sales", label: "Vânzări", icon: BarChart3 },
  { id: "profit", label: "Profit & Loss", icon: DollarSign },
  { id: "employees", label: "Angajați", icon: Award },
  { id: "customers", label: "Clienți", icon: Users },
  { id: "vat", label: "TVA", icon: ShieldCheck },
];

export default function ReportsPage() {
  const { activeStoreId } = useAuthStore();
  const [tab, setTab] = useState<Tab>("sales");
  const [from, setFrom] = useState(thirtyDaysAgo);
  const [to, setTo] = useState(today);
  const [groupBy, setGroupBy] = useState<"day" | "week" | "month">("day");

  const commonParams = () => {
    const p = new URLSearchParams({ from, to });
    if (activeStoreId) p.set("storeId", activeStoreId);
    return p;
  };

  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ["sales-report", from, to, groupBy, activeStoreId],
    queryFn: async () => {
      const p = new URLSearchParams({ from, to, groupBy });
      if (activeStoreId) p.set("storeId", activeStoreId);
      const { data } = await api.get(`/reports/sales?${p}`);
      return data;
    },
    enabled: tab === "sales",
  });

  const { data: topProducts = [] } = useQuery({
    queryKey: ["top-products", from, to, activeStoreId],
    queryFn: async () => {
      const p = commonParams();
      p.set("limit", "15");
      const { data } = await api.get(`/reports/top-products?${p}`);
      return data;
    },
    enabled: tab === "sales",
  });

  const { data: vatReport } = useQuery({
    queryKey: ["vat-report", from, to, activeStoreId],
    queryFn: async () => {
      const { data } = await api.get(`/reports/vat-report?${commonParams()}`);
      return data;
    },
    enabled: tab === "vat",
  });

  const { data: profitData, isLoading: profitLoading } = useQuery({
    queryKey: ["profit-report", from, to, groupBy, activeStoreId],
    queryFn: async () => {
      const p = commonParams();
      p.set("groupBy", groupBy);
      const { data } = await api.get(`/reports/profit?${p}`);
      return data;
    },
    enabled: tab === "profit",
  });

  const { data: employeeData, isLoading: empLoading } = useQuery({
    queryKey: ["employees-report", from, to, activeStoreId],
    queryFn: async () => {
      const { data } = await api.get(`/reports/employees?${commonParams()}`);
      return data;
    },
    enabled: tab === "employees",
  });

  const { data: customerData, isLoading: custLoading } = useQuery({
    queryKey: ["customers-report", from, to, activeStoreId],
    queryFn: async () => {
      const { data } = await api.get(`/reports/customers?${commonParams()}`);
      return data;
    },
    enabled: tab === "customers",
  });

  const chartData = (salesData?.sales ?? []).map((s: any) => ({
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
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Rapoarte Business</h1>
          <p className="text-slate-400 text-sm">Analiză completă vânzări, profit, angajați și clienți</p>
        </div>
        <button className="btn-secondary flex items-center gap-2 text-sm">
          <FileDown className="w-4 h-4" /> Export
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 rounded-xl p-1 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap
                ${tab === t.id ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"}`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Date filters */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-slate-400 mb-1">De la</label>
          <input type="date" className="input py-2 text-sm" value={from}
            onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Până la</label>
          <input type="date" className="input py-2 text-sm" value={to}
            onChange={(e) => setTo(e.target.value)} />
        </div>
        {(tab === "sales" || tab === "profit") && (
          <div>
            <label className="block text-xs text-slate-400 mb-1">Grupare</label>
            <select className="input py-2 text-sm" value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as any)}>
              <option value="day">Zilnic</option>
              <option value="week">Săptămânal</option>
              <option value="month">Lunar</option>
            </select>
          </div>
        )}
        {/* Presets */}
        <div className="flex gap-2 flex-wrap">
          {[
            { label: "7 zile", fn: () => { setFrom(new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0]); setTo(today); }},
            { label: "30 zile", fn: () => { setFrom(thirtyDaysAgo); setTo(today); }},
            { label: "Luna curentă", fn: () => {
              const d = new Date(); d.setDate(1);
              setFrom(d.toISOString().split("T")[0]); setTo(today);
            }},
          ].map((p) => (
            <button key={p.label} className="btn-secondary text-xs py-1.5 px-3" onClick={p.fn}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ─── VANZARI TAB ─── */}
      {tab === "sales" && (
        <div className="space-y-4">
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
              <p className="text-xs text-slate-500 mb-1">Net (Vânzări − Retururi)</p>
              <p className="text-2xl font-bold text-green-400">{formatCurrency(totalSales - totalReturns)}</p>
            </div>
          </div>

          {chartData.length > 0 && (
            <div className="card">
              <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-400" /> Evoluție vânzări
              </h2>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="period" tick={{ fill: "#64748b", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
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
            <div className="card">
              <h2 className="text-sm font-semibold text-slate-300 mb-4">Top produse vândute</h2>
              <div className="space-y-2">
                {topProducts.slice(0, 10).map((p: any, i: number) => (
                  <div key={p.productId ?? i} className="flex items-center gap-3">
                    <span className="text-xs text-slate-600 w-5 shrink-0">{i + 1}.</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-slate-200 truncate">{p.productName}</p>
                      <div className="w-full bg-slate-800 rounded-full h-1 mt-1">
                        <div className="bg-blue-500 h-1 rounded-full"
                          style={{ width: `${Math.min(100, (parseFloat(p.totalRevenue) / parseFloat(topProducts[0]?.totalRevenue ?? 1)) * 100)}%` }} />
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-slate-200 shrink-0">
                      {formatCurrency(parseFloat(p.totalRevenue))}
                    </span>
                  </div>
                ))}
                {topProducts.length === 0 && <p className="text-slate-600 text-sm">Nicio vânzare în perioadă</p>}
              </div>
            </div>

            <div className="card">
              <h2 className="text-sm font-semibold text-slate-300 mb-4">Vânzări nete (grafic liniar)</h2>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="period" tick={{ fill: "#64748b", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: 8 }}
                    formatter={(v: number) => [formatCurrency(v)]} />
                  <Line type="monotone" dataKey="vanzari" name="Vânzări" stroke="#3b82f6" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ─── PROFIT TAB ─── */}
      {tab === "profit" && (
        <div className="space-y-4">
          {profitLoading ? (
            <div className="text-slate-500 text-center py-10">Se calculează...</div>
          ) : profitData && (
            <>
              {/* P&L Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Venituri totale</p>
                  <p className="text-xl font-bold text-white">{formatCurrency(profitData.totals?.revenue ?? 0)}</p>
                </div>
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Cost marfă (COGS)</p>
                  <p className="text-xl font-bold text-orange-400">{formatCurrency(profitData.totals?.cogs ?? 0)}</p>
                </div>
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Profit brut</p>
                  <p className={`text-xl font-bold ${profitData.totals?.grossProfit >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {formatCurrency(profitData.totals?.grossProfit ?? 0)}
                  </p>
                  <p className="text-xs text-slate-500">{profitData.totals?.grossMarginPct?.toFixed(1)}% marjă</p>
                </div>
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Profit net</p>
                  <p className={`text-xl font-bold ${profitData.totals?.netProfit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {formatCurrency(profitData.totals?.netProfit ?? 0)}
                  </p>
                  <p className="text-xs text-slate-500">după cheltuieli</p>
                </div>
              </div>

              {/* Expenses info */}
              <div className="card bg-red-950/20 border-red-800/30">
                <p className="text-sm text-slate-400">
                  Cheltuieli operaționale: <span className="text-red-400 font-semibold">{formatCurrency(profitData.totals?.expenses ?? 0)}</span>
                  <span className="text-slate-500 ml-2">· reducere profit din vânzări</span>
                </p>
              </div>

              {/* Timeline chart */}
              {profitData.timeline?.length > 0 && (
                <div className="card">
                  <h2 className="text-sm font-semibold text-slate-300 mb-4">Evoluție Venituri / Profit</h2>
                  <ResponsiveContainer width="100%" height={260}>
                    <ComposedChart data={profitData.timeline.map((t: any) => ({
                      period: formatDate(t.period),
                      venituri: t.revenue,
                      profitBrut: t.grossProfit,
                      profitNet: t.netProfit,
                      cheltuieli: t.expenses,
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="period" tick={{ fill: "#64748b", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: 8 }}
                        formatter={(val: number, name: string) => [formatCurrency(val), name]}
                      />
                      <Area type="monotone" dataKey="venituri" name="Venituri" fill="#3b82f620" stroke="#3b82f6" strokeWidth={2} />
                      <Line type="monotone" dataKey="profitBrut" name="Profit brut" stroke="#10b981" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="profitNet" name="Profit net" stroke="#34d399" strokeWidth={2} dot={false} strokeDasharray="4 4" />
                      <Bar dataKey="cheltuieli" name="Cheltuieli" fill="#ef444450" radius={[4, 4, 0, 0]} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Product profitability */}
              <div className="card">
                <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                  <Target className="w-4 h-4 text-green-400" /> Profitabilitate per produs
                </h2>
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800">
                        <th className="text-left py-2 px-3 text-slate-400 font-medium">Produs</th>
                        <th className="text-right py-2 px-3 text-slate-400 font-medium">Venituri</th>
                        <th className="text-right py-2 px-3 text-slate-400 font-medium">COGS</th>
                        <th className="text-right py-2 px-3 text-slate-400 font-medium">Profit brut</th>
                        <th className="text-right py-2 px-3 text-slate-400 font-medium">Marjă</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profitData.productProfitability?.map((p: any) => (
                        <tr key={p.productId ?? p.productName} className="border-b border-slate-800/50">
                          <td className="py-2 px-3 text-slate-200">{p.productName}</td>
                          <td className="py-2 px-3 text-right text-slate-300">{formatCurrency(parseFloat(p.revenue))}</td>
                          <td className="py-2 px-3 text-right text-orange-400">{formatCurrency(parseFloat(p.cogs))}</td>
                          <td className={`py-2 px-3 text-right font-semibold ${parseFloat(p.grossProfit) >= 0 ? "text-green-400" : "text-red-400"}`}>
                            {formatCurrency(parseFloat(p.grossProfit))}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span className={`text-xs font-medium px-2 py-0.5 rounded-full
                              ${parseFloat(p.marginPct) >= 30 ? "bg-green-900/50 text-green-400"
                                : parseFloat(p.marginPct) >= 10 ? "bg-amber-900/50 text-amber-400"
                                : "bg-red-900/50 text-red-400"}`}>
                              {parseFloat(p.marginPct).toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── ANGAJATI TAB ─── */}
      {tab === "employees" && (
        <div className="space-y-4">
          {empLoading ? (
            <div className="text-slate-500 text-center py-10">Se calculează...</div>
          ) : employeeData && (
            <>
              <div className="grid grid-cols-1 gap-4">
                {employeeData.employees?.map((emp: any, i: number) => (
                  <div key={emp.userId} className="card">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold
                          ${i === 0 ? "bg-amber-600" : i === 1 ? "bg-slate-500" : "bg-slate-700"}`}>
                          {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}
                        </div>
                        <div>
                          <p className="text-base font-semibold text-white">
                            {emp.firstName} {emp.lastName}
                          </p>
                          <p className="text-xs text-slate-500 capitalize">{emp.role}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold text-green-400">{formatCurrency(parseFloat(emp.totalSales))}</p>
                        <p className="text-xs text-slate-500">vânzări totale</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-slate-800/50 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold text-white">{emp.totalReceipts}</p>
                        <p className="text-xs text-slate-500">bonuri emise</p>
                      </div>
                      <div className="bg-slate-800/50 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold text-blue-400">{formatCurrency(parseFloat(emp.avgTicket))}</p>
                        <p className="text-xs text-slate-500">bon mediu</p>
                      </div>
                      <div className="bg-slate-800/50 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold text-slate-300">{emp.shiftsWorked}</p>
                        <p className="text-xs text-slate-500">ture lucrate</p>
                      </div>
                      <div className="bg-slate-800/50 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold text-cyan-400">{emp.uniqueCustomers}</p>
                        <p className="text-xs text-slate-500">clienți unici</p>
                      </div>
                    </div>

                    {parseFloat(emp.totalReturns) > 0 && (
                      <p className="text-xs text-red-400 mt-2">
                        Retururi: {formatCurrency(parseFloat(emp.totalReturns))}
                        · Reduceri acordate: {formatCurrency(parseFloat(emp.totalDiscountsGiven))}
                      </p>
                    )}
                  </div>
                ))}
                {employeeData.employees?.length === 0 && (
                  <p className="text-slate-500 text-center py-10">Nicio activitate în perioada selectată</p>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── CLIENTI TAB ─── */}
      {tab === "customers" && (
        <div className="space-y-4">
          {custLoading ? (
            <div className="text-slate-500 text-center py-10">Se calculează...</div>
          ) : customerData && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Total clienți</p>
                  <p className="text-2xl font-bold text-white">{customerData.overview?.totalCustomers ?? 0}</p>
                </div>
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Noi luna aceasta</p>
                  <p className="text-2xl font-bold text-blue-400">{customerData.overview?.newThisMonth ?? 0}</p>
                </div>
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Valoare medie LTV</p>
                  <p className="text-2xl font-bold text-green-400">
                    {formatCurrency(parseFloat(customerData.overview?.avgLifetimeValue ?? 0))}
                  </p>
                </div>
                <div className="card text-center">
                  <p className="text-xs text-slate-500 mb-1">Medie vizite/client</p>
                  <p className="text-2xl font-bold text-amber-400">
                    {parseFloat(customerData.overview?.avgPurchases ?? 0).toFixed(1)}
                  </p>
                </div>
              </div>

              {customerData.identifiedSales && (
                <div className="card">
                  <h3 className="text-sm font-semibold text-slate-300 mb-4">Identificare clienți</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-500">Bonuri cu client identificat</p>
                      <p className="text-xl font-bold text-white">{customerData.identifiedSales.identified}</p>
                      <p className="text-sm text-green-400">{formatCurrency(parseFloat(customerData.identifiedSales.identifiedRevenue))}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Bonuri anonime</p>
                      <p className="text-xl font-bold text-slate-400">{customerData.identifiedSales.anonymous}</p>
                      <p className="text-sm text-slate-400">{formatCurrency(parseFloat(customerData.identifiedSales.anonymousRevenue))}</p>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="card">
                  <h3 className="text-sm font-semibold text-slate-300 mb-4">Top clienți (valoare)</h3>
                  <div className="space-y-2">
                    {customerData.topCustomers?.slice(0, 10).map((c: any, i: number) => (
                      <div key={c.id} className="flex items-center gap-2">
                        <span className="text-xs text-slate-600 w-5">{i + 1}.</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-slate-200 truncate">
                            {`${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || c.phone || "Client"}
                          </p>
                          <p className="text-xs text-slate-500">{c.totalReceipts} vizite</p>
                        </div>
                        <span className="text-sm font-semibold text-cyan-400">
                          {formatCurrency(parseFloat(c.totalSpent))}
                        </span>
                      </div>
                    ))}
                    {!customerData.topCustomers?.length && (
                      <p className="text-slate-600 text-sm">Nicio vânzare cu client</p>
                    )}
                  </div>
                </div>

                <div className="card">
                  <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                    <Users className="w-4 h-4 text-red-400" /> Clienți la risc (60+ zile inactivi)
                  </h3>
                  <div className="space-y-2">
                    {customerData.atRiskCustomers?.slice(0, 8).map((c: any) => (
                      <div key={c.id} className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-slate-300 truncate">
                            {`${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || c.phone}
                          </p>
                          <p className="text-xs text-red-400">{c.daysInactive} zile fără vizită</p>
                        </div>
                        <span className="text-xs text-slate-400">
                          {formatCurrency(parseFloat(c.totalSpent))}
                        </span>
                      </div>
                    ))}
                    {!customerData.atRiskCustomers?.length && (
                      <p className="text-green-500 text-sm">✓ Niciun client la risc</p>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── TVA TAB ─── */}
      {tab === "vat" && (
        <div className="space-y-4">
          {vatReport ? (
            <>
              <div className="card">
                <h2 className="text-sm font-semibold text-slate-300 mb-4">
                  Declarație TVA: {vatReport.tenant?.name} (CUI: {vatReport.tenant?.cui})
                </h2>
                <div className="space-y-3">
                  {vatReport.breakdown?.map((v: any) => (
                    <div key={v.vatRate} className="flex justify-between items-center py-3 border-b border-slate-800">
                      <div>
                        <p className="text-sm font-semibold text-slate-200">Cota TVA {v.vatRate}%</p>
                        <p className="text-xs text-slate-500">
                          Bază impozabilă: {formatCurrency(parseFloat(v.bazaImpozabila))}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-bold text-blue-400">
                          {formatCurrency(parseFloat(v.tvaColectata))}
                        </p>
                        <p className="text-xs text-slate-500">TVA colectată</p>
                      </div>
                    </div>
                  ))}
                  {vatReport.totals && (
                    <div className="flex justify-between items-center pt-2">
                      <div>
                        <p className="font-bold text-slate-200">TOTAL</p>
                        <p className="text-xs text-slate-500">
                          Bază: {formatCurrency(vatReport.totals.bazaImpozabila)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold text-white">
                          {formatCurrency(vatReport.totals.tvaColectata)}
                        </p>
                        <p className="text-xs text-slate-500">TVA de plătit</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="text-slate-500 text-center py-10">Se calculează...</div>
          )}
        </div>
      )}
    </div>
  );
}
