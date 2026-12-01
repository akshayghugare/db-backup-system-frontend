import { Navigate, Route, Routes } from "react-router-dom";

import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards.jsx";
import ActivatePage from "./pages/ActivatePage.jsx";
import AdminBillingPage from "./pages/AdminBillingPage.jsx";
import AdminUsersPage from "./pages/AdminUsersPage.jsx";
import BackupRestorePage from "./pages/BackupRestorePage.jsx";
import BillingPage from "./pages/BillingPage.jsx";
import CheckoutCompletePage from "./pages/CheckoutCompletePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<BackupRestorePage />} />
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/activate" element={<ActivatePage />} />
      </Route>
      <Route element={<AdminRoute />}>
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/billing" element={<AdminBillingPage />} />
      </Route>
      {/* Old payment return address (earlier one-off desktop subscription) → Plans & billing. */}
      <Route path="/subscription/success" element={<Navigate to="/billing" replace />} />
      {/* Browser page after paying from the desktop app — open to everyone (no sign-in in the browser needed). */}
      <Route path="/checkout/complete" element={<CheckoutCompletePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
