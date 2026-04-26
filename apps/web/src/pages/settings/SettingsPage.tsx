import { useQuery } from "@tanstack/react-query";
import { Store, Terminal, Users, Printer, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const { data } = useQuery({
    queryKey: ["tenant-me"],
    queryFn: async () => {
      const { data } = await api.get("/tenants/me");
      return data;
    },
  });

  const tenant = data?.tenant;
  const stores = data?.stores ?? [];
  const terminals = data?.terminals ?? [];

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Setări</h1>
        <p className="text-slate-400 text-sm">Configurare firmă, magazine și terminale POS</p>
      </div>

      {/* Firma */}
      <section className="card space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <Store className="w-4 h-4 text-blue-400" />
          <h2 className="font-semibold text-slate-200">Date firmă</h2>
        </div>
        {tenant && (
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-500 text-xs">Denumire</p>
              <p className="text-slate-100 font-medium">{tenant.name}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">CUI</p>
              <p className="text-slate-100 font-medium">{tenant.cui}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Email</p>
              <p className="text-slate-100">{tenant.email}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Plan abonament</p>
              <span className="inline-block px-2 py-0.5 rounded-full bg-blue-600/20 text-blue-400 text-xs capitalize">
                {tenant.subscriptionPlan}
              </span>
            </div>
          </div>
        )}
        <button className="btn-secondary text-sm py-2">Editează date firmă</button>
      </section>

      {/* Magazine */}
      <section className="card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-blue-400" />
            <h2 className="font-semibold text-slate-200">Magazine ({stores.length})</h2>
          </div>
          <button className="btn-primary py-1.5 px-3 text-xs">+ Magazin nou</button>
        </div>
        <div className="space-y-2">
          {stores.map((s: any) => (
            <div key={s.id} className="flex items-center justify-between p-3 bg-slate-800 rounded-xl">
              <div>
                <p className="text-sm font-medium text-slate-100">{s.name}</p>
                <p className="text-xs text-slate-500">{s.address ?? "Adresă nesetată"} · {s.county}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${s.isActive ? "bg-green-400" : "bg-slate-600"}`} />
                <button className="text-slate-500 hover:text-slate-300">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Terminale */}
      <section className="card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-blue-400" />
            <h2 className="font-semibold text-slate-200">Terminale POS ({terminals.length})</h2>
          </div>
          <button className="btn-primary py-1.5 px-3 text-xs">+ Terminal nou</button>
        </div>
        <div className="space-y-2">
          {terminals.map((t: any) => (
            <div key={t.id} className="flex items-center justify-between p-3 bg-slate-800 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-slate-700 rounded-lg flex items-center justify-center">
                  <Printer className="w-4 h-4 text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-100">{t.name}</p>
                  <p className="text-xs text-slate-500 capitalize">
                    Printer: {t.printerType ?? "nesetat"}
                  </p>
                </div>
              </div>
              <button className="text-slate-500 hover:text-slate-300">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Utilizatori */}
      <section className="card">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-400" />
            <h2 className="font-semibold text-slate-200">Utilizatori & Roluri</h2>
          </div>
          <button className="btn-primary py-1.5 px-3 text-xs">+ Utilizator</button>
        </div>
        <p className="text-slate-500 text-sm">Admin, Manager, Casier — cu acces per magazin</p>
      </section>
    </div>
  );
}
