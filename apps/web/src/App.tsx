import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import LoginPage from "@/pages/auth/LoginPage";
import POSLayout from "@/pages/pos/POSLayout";
import DashboardLayout from "@/pages/dashboard/DashboardLayout";
import DashboardHome from "@/pages/dashboard/DashboardHome";
import ProductsPage from "@/pages/products/ProductsPage";
import InventoryPage from "@/pages/inventory/InventoryPage";
import ReportsPage from "@/pages/reports/ReportsPage";
import SettingsPage from "@/pages/settings/SettingsPage";
import CustomersPage from "@/pages/customers/CustomersPage";
import ProcurementPage from "@/pages/procurement/ProcurementPage";
import PromotionsPage from "@/pages/promotions/PromotionsPage";
import ExpensesPage from "@/pages/expenses/ExpensesPage";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAuthStore();
  if (!accessToken) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireStore({ children }: { children: React.ReactNode }) {
  const { activeStoreId } = useAuthStore();
  if (!activeStoreId) return <Navigate to="/select-store" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        {/* POS - interfata casa de marcat (fullscreen, dark) */}
        <Route
          path="/pos"
          element={
            <RequireAuth>
              <RequireStore>
                <POSLayout />
              </RequireStore>
            </RequireAuth>
          }
        />

        {/* Dashboard - admin/manager */}
        <Route
          path="/"
          element={
            <RequireAuth>
              <DashboardLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardHome />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="procurement" element={<ProcurementPage />} />
          <Route path="promotions" element={<PromotionsPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
