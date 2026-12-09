import { Navigate, Route, Routes } from "react-router-dom";

import AuroraBackdrop from "./components/AuroraBackdrop.jsx";
import { AdminRoute, HomeRoute, ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards.jsx";
import UpdateNotifier from "./components/UpdateNotifier.jsx";
import ActivatePage from "./pages/ActivatePage.jsx";
import AdminBillingPage from "./pages/AdminBillingPage.jsx";
import AdminUsersPage from "./pages/AdminUsersPage.jsx";
import BackupRestorePage from "./pages/BackupRestorePage.jsx";
import BillingPage from "./pages/BillingPage.jsx";
import CheckoutCompletePage from "./pages/CheckoutCompletePage.jsx";
import GoogleDesktopSignInPage from "./pages/GoogleDesktopSignInPage.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

export default function App() {
  return (
    <>
    {/* JARVIS Aurora Orbital sky behind every page (decorative only). */}
    <AuroraBackdrop />
    {/* "Update available" for the desktop app (self-update) and the website (newer deployment) — on every page. */}
    <UpdateNotifier />
    <Routes>
      {/* Signed in → the workspace. Signed out → the landing page (the desktop app goes straight to sign-in). */}
      <Route path="/" element={<HomeRoute app={<BackupRestorePage />} landing={<LandingPage />} />} />
      <Route path="/welcome" element={<LandingPage />} />
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin/login" element={<LoginPage mode="admin" />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/activate" element={<ActivatePage />} />
      </Route>
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/billing" element={<AdminBillingPage />} />
      </Route>
      {/* Old payment return address (earlier one-off desktop subscription) → Plans & billing. */}
      <Route path="/subscription/success" element={<Navigate to="/billing" replace />} />
      {/* Browser page after paying from the desktop app — open to everyone (no sign-in in the browser needed). */}
      <Route path="/checkout/complete" element={<CheckoutCompletePage />} />
      {/* Browser page for the desktop app's "Continue with Google" — open to everyone, signs in the app, not this browser. */}
      <Route path="/auth/google/desktop" element={<GoogleDesktopSignInPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
