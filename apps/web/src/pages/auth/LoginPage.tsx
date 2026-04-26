import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ShoppingCart, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import type { User } from "@tamtam/shared";

export default function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const loginMutation = useMutation({
    mutationFn: async (creds: { email: string; password: string }) => {
      const { data } = await api.post("/auth/login", creds);
      return data as { accessToken: string; refreshToken: string; user: User };
    },
    onSuccess: (data) => {
      setAuth(data.user, data.accessToken, data.refreshToken);
      if (data.user.role === "cashier") {
        navigate("/pos");
      } else {
        navigate("/");
      }
      toast.success(`Bun venit, ${data.user.firstName}!`);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error ?? "Eroare la autentificare");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate({ email, password });
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mb-4">
            <ShoppingCart className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">TamTamMarket</h1>
          <p className="text-slate-400 text-sm mt-1">Sistem POS & Gestiune</p>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-slate-100 mb-6">Autentificare</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-1.5">Email</label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@firma.ro"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-1.5">Parolă</label>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
            </div>
            <button
              type="submit"
              className="btn-primary w-full mt-2 flex items-center justify-center gap-2"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Se autentifică...</>
              ) : (
                "Intră în cont"
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-slate-500 text-xs mt-6">
          Nu ai cont?{" "}
          <a href="/register" className="text-blue-400 hover:text-blue-300">Înregistrează firma</a>
        </p>
      </div>
    </div>
  );
}
