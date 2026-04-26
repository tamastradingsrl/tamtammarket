import { useQuery } from "@tanstack/react-query";
import {
  ReceiptText, TrendingUp, TrendingDown, CreditCard, Banknote,
  AlertTriangle, Package,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function DashboardHome() {
  const { activeStoreId } = useAuthStore();
  const today = new Date().toISOString().split("T")[0];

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
    return { hour: `${String(h).padStart(2, "0")}:00`, revenue: found ? parseFloat(found.revenue) : 0, receipts: found?.receipts ?? 0 };
  }).filter((d) => d.revenue > 0 || d.receipts > 0);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-slate-400 text-sm mt-1">{formatDate(today)} — Situație zilnică</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          icon={<ReceiptText className="w-5 h-5 text-blue-400" />}
          label="Bonuri emise"
          value={data?.today?.receiptCount ?? 0}
          sub="azi"
          color="blue"
        />
        <KPICard
          icon={<TrendingUp className="w-5 h-5 text-green-400" />}
          label="Vânzări totale"
          value={formatCurrency(data?.today?.totalSales ?? 0)}
          sub={
            todayVsYesterday !== 0
              ? `${todayVsYesterday > 0 ? "+" : ""}${todayVsYesterday.toFixed(1)}% față de ieri`
              : "față de ieri"
          }
          color={todayVsYesterday >= 0 ? "green" : "red"}
        />
        <KPICard
          icon={<Banknote className="w-5 h-5 text-amber-400" />}
          label="Numerar"
          value={formatCurrency(data?.today?.cashTotal ?? 0)}
          sub="din total vânzări"
          color="amber"
        />
        <KPICard
          icon={<CreditCard className="w-5 h-5 text-purple-400" />}
          label="Card"
          value={formatCurrency(data?.today?.cardTotal ?? 0)}
          sub="din total vânzări"
          color="purple"
        />
      </div>

      {/* Grafic vanzari pe ore */}
      {hourlyData.length > 0 && (
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">Vânzări pe ore</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={hourlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="hour" tick={{ fill: "#64748b", fontSize: 11 }} />
              <YAxis tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={(v) => `${v} RON`} />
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
              <p className="text-slate-600 text-sm text-green-500">✓ Toate produsele au stoc suficient</p>
            )}
            {data?.lowStockProducts?.map((p: any) => (
              <div key={p.name} className="flex items-center justify-between gap-2">
                <p className="text-sm text-slate-200 truncate flex-1">{p.name}</p>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-amber-400 font-mono">{parseFloat(p.quantity).toFixed(0)} buc</span>
                  <span className="text-xs text-slate-600">/ min {p.minStock}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function KPICard({
  icon, label, value, sub, color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  color: "blue" | "green" | "amber" | "purple" | "red";
}) {
  const bgMap = { blue: "bg-blue-500/10", green: "bg-green-500/10", amber: "bg-amber-500/10", purple: "bg-purple-500/10", red: "bg-red-500/10" };
  return (
    <div className="card flex flex-col gap-3">
      <div className={`w-10 h-10 rounded-xl ${bgMap[color]} flex items-center justify-center`}>
        {icon}
      </div>
      <div>
        <p className="text-xs text-slate-500 mb-0.5">{label}</p>
        <p className="text-xl font-bold text-white">{value}</p>
        {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}
