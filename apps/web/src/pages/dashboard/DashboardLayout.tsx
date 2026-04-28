import { Outlet, NavLink, useNavigate } from "react-router-dom";
import {
  ShoppingCart, LayoutDashboard, Package, Warehouse,
  BarChart3, Settings, LogOut, ChevronRight, Store,
  Users, Truck, Tag, Receipt,
} from "lucide-react";
import { useAuthStore } from "@/store/auth";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/products", label: "Produse", icon: Package },
  { to: "/inventory", label: "Stoc & Recepții", icon: Warehouse },
  { to: "/reports", label: "Rapoarte", icon: BarChart3 },
];

const businessItems = [
  { to: "/customers", label: "Clienți CRM", icon: Users },
  { to: "/procurement", label: "Achiziții", icon: Truck },
  { to: "/promotions", label: "Promoții", icon: Tag },
  { to: "/expenses", label: "Cheltuieli", icon: Receipt },
];

export default function DashboardLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  return (
    <div className="flex h-screen bg-slate-950">
      {/* Sidebar */}
      <aside className="w-60 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0">
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-800">
          <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center">
            <ShoppingCart className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-white text-sm leading-tight">TamTamMarket</p>
            <p className="text-slate-500 text-xs">Business Suite</p>
          </div>
        </div>

        {/* Go to POS */}
        <div className="px-3 py-3 border-b border-slate-800">
          <button
            onClick={() => navigate("/pos")}
            className="w-full flex items-center justify-between gap-2 bg-blue-600/10 hover:bg-blue-600/20
                       border border-blue-600/30 rounded-xl px-3 py-2.5 text-blue-400 text-sm font-medium transition-colors"
          >
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4" />
              Deschide POS
            </div>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {/* Core */}
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 pb-1 pt-1">
            Operațiuni
          </p>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                )
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {item.label}
            </NavLink>
          ))}

          {/* Business modules */}
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 pb-1 pt-3">
            Management Business
          </p>
          {businessItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                )
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {item.label}
            </NavLink>
          ))}

          {/* Settings */}
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 pb-1 pt-3">
            Configurare
          </p>
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                isActive
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              )
            }
          >
            <Settings className="w-4 h-4 shrink-0" />
            Setări
          </NavLink>
        </nav>

        {/* User */}
        <div className="border-t border-slate-800 p-3">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-8 h-8 rounded-full bg-blue-700 flex items-center justify-center text-white text-xs font-bold">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-200 truncate">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
            </div>
            <button
              onClick={logout}
              className="text-slate-500 hover:text-red-400 transition-colors p-1"
              title="Deconectare"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
