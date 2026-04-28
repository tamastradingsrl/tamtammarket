import { useQuery } from "@tanstack/react-query";
import {
  ReceiptText, TrendingUp, TrendingDown, CreditCard, Banknote,
  AlertTriangle, Package, Users, Truck, Tag, DollarSign, Target,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line } from "recharts";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Link } from "react-router-dom";

export default function DashboardHome() {
  const { activeStoreId } = useAuthStore();
  const today = new Date().toISOString().split("T")[0];

  const monthFrom = (() => { const d = new Date(); d.setDate(1); return d.toISOString().split("T")[0]; })();

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", today, activeStoreId],
    queryFn: async () => {
      const params = new URLSearchParams({ date: today });
      if (activeStoreId) params.set("storeId", activeStoreId);
      const { data } = await api.get(`/reports/dashboard?${params}`);
      return data;
    },
    refetchInterval: 60000,
  });

  const { data: profitData } = useQuery({
    queryKey: ["profit-month", monthFrom, today, activeStoreId],
    queryFn: async () => {
      const p = new URLSearchParams({ from: monthFrom, to: today, groupBy: "day" });
      if (activeStoreId) p.set("storeId", activeStoreId);
      const { data } = await api.get(`/reports/profit?${p}`);
      return data;
    },
  });

  const { data: pendingOrders } = useQuery({
    queryKey: ["pending-po"],
    queryFn: async () => {
      const { data } = await api.get("/procurement/purchase-orders?status=sent&limit=5");
      return data;
    },
  });

  const { data: activePromos } = useQuery({
    queryKey: ["active-promos-count"],
    queryFn: async () => {
      const { data } = await api.get("/promotions?active=true");
      return data;
    },
  });

  const { data: customerOverview } = useQuery({
    queryKey: ["customer-overview"],
    queryFn: async () => {
      const { data } = await api.get("/reports/customers");
      return data;
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-slate-500">Se încarcă...</div>
      </div>
    );
  }

  const todayVsYesterday = data?.today?.totalSales && data?.yesterdayTotal
    ? ((data.today.totalSales - data.yesterdayTotal) / data.yesterdayTotal) * 100
    : 0;

  const hourlyData = Array.from({ length: 24 }, (_, h) => {
    const found = data?.salesByHour?.find((r: any) => r.hour === h);
    return {
      hour: `${String(h).padStart(2, "0")}:00`,
      revenue: found ? parseFloat(found.revenue) : 0,
      receipts: found?.receipts ?? 0,
    };
  }).filter((d) => d.revenue > 0 || d.receipts > 0);

  const monthlyProfitData = profitData?.timeline?.map((t: any) => ({
    date: new Date(t.period).toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit" }),
    revenue: t.revenue,
    profit: t.grossProfit,
    expenses: t.expenses,
  })) ?? [];

  const monthTotals = profitData?.totals;
  const grossMargin = monthTotals?.grossMarginPct ?? 0;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-slate-400 text-sm mt-1">{formatDate(today)} — Situație zilnică</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1 text-sm font-medium px-3 py-1.5 rounded-lg
            ${grossMargin >= 30 ? "bg-green-500/10 text-green-400"
              : grossMargin >= 15 ? "bg-amber-500/10 text-amber-400"
              : "bg-red-500/10 text-red-400"}`}>
            <Target className="w-4 h-4" />
            Marjă brută {grossMargin.toFixed(1)}% (luna curentă)
          </span>
        </div>
      </div>

      {/* KPI Cards - Row 1: Sales today */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          icon={<ReceiptText className="w-5 h-5 text-blue-400" />}
          label="Bonuri emise azi"
          value={data?.today?.receiptCount ?? 0}
          sub="tranzacții"
          color="blue"
        />
        <KPICard
          icon={<TrendingUp className="w-5 h-5 text-green-400" />}
          label="Vânzări azi"
          value={formatCurrency(data?.today?.totalSales ?? 0)}
          sub={
            todayVsYesterday !== 0
              ? `${todayVsYesterday > 0 ? "↑" : "↓"} ${Math.abs(todayVsYesterday).toFixed(1)}% vs ieri`
              : "față de ieri"
          }
          color={todayVsYesterday >= 0 ? "green" : "red"}
        />
        <KPICard
          icon={<Banknote className="w-5 h-5 text-amber-400" />}
          label="Numerar azi"
          value={formatCurrency(data?.today?.cashTotal ?? 0)}
          sub="din total vânzări"
          color="amber"
        />
        <KPICard
          icon={<CreditCard className="w-5 h-5 text-purple-400" />}
          label="Card azi"
          value={formatCurrency(data?.today?.cardTotal ?? 0)}
          sub="din total vânzări"
          color="purple"
        />
      </div>

      {/* KPI Cards - Row 2: Business KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/reports?tab=profit" className="block">
          <KPICard
            icon={<DollarSign className="w-5 h-5 text-emerald-400" />}
            label="Profit brut (luna)"
            value={formatCurrency(monthTotals?.grossProfit ?? 0)}
            sub={`din ${formatCurrency(monthTotals?.revenue ?? 0)} vânzări`}
            color="green"
            clickable
          />
        </Link>
        <Link to="/customers" className="block">
          <KPICard
            icon={<Users className="w-5 h-5 text-cyan-400" />}
            label="Clienți înregistrați"
            value={customerOverview?.overview?.totalCustomers ?? 0}
            sub={`+${customerOverview?.overview?.newThisMonth ?? 0} luna aceasta`}
            color="blue"
            clickable
          />
        </Link>
        <Link to="/procurement" className="block">
          <KPICard
            icon={<Truck className="w-5 h-5 text-orange-400" />}
            label="Comenzi în așteptare"
            value={pendingOrders?.data?.length ?? 0}
            sub="comenzi nerecepționate"
            color={pendingOrders?.data?.length > 0 ? "amber" : "blue"}
            clickable
          />
        </Link>
        <Link to="/promotions" className="block">
          <KPICard
            icon={<Tag className="w-5 h-5 text-pink-400" />}
            label="Promoții active"
            value={activePromos?.length ?? 0}
            sub="campanii în desfășurare"
            color="purple"
            clickable
          />
        </Link>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Hourly sales */}
        {hourlyData.length > 0 && (
          <div className="card">
            <h2 className="text-sm font-semibold text-slate-300 mb-4">Vânzări pe ore — azi</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={hourlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} tickFormatter={(v) => `${v}`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: 8 }}
                  labelStyle={{ color: "#94a3b8" }}
                  formatter={(val: number) => [formatCurrency(val), "Vânzări"]}
                />
                <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Monthly profit trend */}
        {monthlyProfitData.length > 0 && (
          <div className="card">
            <h2 className="text-sm font-semibold text-slate-300 mb-4">Venituri vs Profit (luna curentă)</h2>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={monthlyProfitData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: 8 }}
                  formatter={(val: number, name: string) => [
                    formatCurrency(val),
                    name === "revenue" ? "Venituri" : name === "profit" ? "Profit brut" : "Cheltuieli",
                  ]}
                />
                <Line type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="expenses" stroke="#ef4444" strokeWidth={1.5} dot={false} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
            <div className="flex gap-4 mt-2 text-xs text-slate-500">
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-blue-500 inline-block" /> Venituri</span>
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-green-500 inline-block" /> Profit brut</span>
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-red-500 inline-block" /> Cheltuieli</span>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top produse */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <Package className="w-4 h-4 text-blue-400" /> Top produse azi
          </h2>
          <div className="space-y-2">
            {data?.topProducts?.length === 0 && (
              <p className="text-slate-600 text-sm">Nicio vânzare astăzi</p>
            )}
            {data?.topProducts?.map((p: any, i: number) => (
              <div key={p.productId} className="flex items-center gap-3">
                <span className="text-xs text-slate-600 w-5 text-right">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-200 truncate">{p.productName}</p>
                  <p className="text-xs text-slate-500">{parseFloat(p.totalQty).toFixed(0)} buc.</p>
                </div>
                <span className="text-sm font-semibold text-slate-200 shrink-0">
                  {formatCurrency(parseFloat(p.totalRevenue))}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Stoc scazut */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" /> Stoc scăzut
          </h2>
          <div className="space-y-2">
            {data?.lowStockProducts?.length === 0 && (
              <p className="text-green-500 text-sm">✓ Stocuri în regulă</p>
            )}
            {data?.lowStockProducts?.map((p: any) => (
              <div key={p.name} className="flex items-center justify-between gap-2">
                <p className="text-sm text-slate-200 truncate flex-1">{p.name}</p>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-amber-400 font-mono">{parseFloat(p.quantity).toFixed(0)}</span>
                  <span className="text-xs text-slate-600">/ {p.minStock}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top clienti luna */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-cyan-400" /> Top clienți (luna)
          </h2>
          <div className="space-y-2">
            {customerOverview?.topCustomers?.length === 0 && (
              <p className="text-slate-600 text-sm">Nicio vânzare cu client identificat</p>
            )}
            {customerOverview?.topCustomers?.slice(0, 5).map((c: any, i: number) => (
              <div key={c.id} className="flex items-center gap-2">
                <span className="text-xs text-slate-600 w-5 shrink-0">{i + 1}.</span>
                <p className="text-sm text-slate-200 truncate flex-1">
                  {`${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || c.phone || "Client"}
                </p>
                <span className="text-sm font-semibold text-cyan-400 shrink-0">
                  {formatCurrency(parseFloat(c.totalSpent ?? 0))}
                </span>
              </div>
            ))}
            {!customerOverview?.topCustomers?.length && (
              <p className="text-xs text-slate-500 mt-2">
                Asociați clienți la bonuri din POS pentru a vedea statistici
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Pending POs alert */}
      {pendingOrders?.data?.length > 0 && (
        <div className="card border-amber-600/30 bg-amber-950/20">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
              <Truck className="w-4 h-4" /> Comenzi de achiziție în așteptare
            </h2>
            <Link to="/procurement" className="text-xs text-amber-400 hover:text-amber-300 underline">
              Vezi toate →
            </Link>
          </div>
          <div className="space-y-2">
            {pendingOrders.data.map((po: any) => (
              <div key={po.id} className="flex items-center justify-between text-sm">
                <span className="font-mono text-amber-400">{po.orderNumber}</span>
                <span className="text-slate-400">{po.supplierName}</span>
                <span className="text-slate-300">{formatCurrency(parseFloat(po.total))}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function KPICard({
  icon, label, value, sub, color, clickable,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  color: "blue" | "green" | "amber" | "purple" | "red" | "cyan" | "orange" | "pink";
  clickable?: boolean;
}) {
  const bgMap: Record<string, string> = {
    blue: "bg-blue-500/10",
    green: "bg-green-500/10",
    amber: "bg-amber-500/10",
    purple: "bg-purple-500/10",
    red: "bg-red-500/10",
    cyan: "bg-cyan-500/10",
    orange: "bg-orange-500/10",
    pink: "bg-pink-500/10",
  };
  return (
    <div className={`card flex flex-col gap-3 ${clickable ? "hover:bg-slate-800/60 transition-colors cursor-pointer" : ""}`}>
      <div className={`w-10 h-10 rounded-xl ${bgMap[color]} flex items-center justify-center`}>
        {icon}
      </div>
      <div>
        <p className="text-xs text-slate-500 mb-0.5">{label}</p>
        <p className="text-xl font-bold text-white">{value}</p>
        {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      </div>
      {clickable && <div className="text-xs text-blue-400 -mt-1">Vezi detalii →</div>}
    </div>
  );
}
