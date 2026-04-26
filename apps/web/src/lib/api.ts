import axios from "axios";
import { useAuthStore } from "@/store/auth";

const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshing: Promise<string> | null = null;

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;

      if (!refreshing) {
        refreshing = refreshToken().finally(() => { refreshing = null; });
      }

      try {
        const newToken = await refreshing;
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      } catch {
        useAuthStore.getState().logout();
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

async function refreshToken(): Promise<string> {
  const rt = useAuthStore.getState().refreshToken;
  if (!rt) throw new Error("No refresh token");

  const { data } = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken: rt });
  useAuthStore.getState().setTokens(data.accessToken, data.refreshToken);
  return data.accessToken;
}
