import { Navigate, Outlet, useLocation } from "react-router-dom";

import { isDesktopApp } from "../config/desktop.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useT } from "../i18n/I18nContext.jsx";
import { BrandLoader } from "./ui.jsx";

function FullPageSpinner() {
  const t = useT();
  return <BrandLoader label={t("Checking your session")} />;
}

/** "/": the workspace when signed in; otherwise the landing page (web) or the sign-in page (desktop app). */
export function HomeRoute({ app, landing }) {
  const { isAuthenticated, checking } = useAuth();
  if (checking) return <FullPageSpinner />;
  if (isAuthenticated) return app;
  if (isDesktopApp()) return <Navigate to="/login" replace />;
  return landing;
}

export function ProtectedRoute() {
  const { isAuthenticated, checking } = useAuth();
  const location = useLocation();
  if (checking) return <FullPageSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

export function AdminRoute() {
  const { isAuthenticated, isAdmin, checking } = useAuth();
  const location = useLocation();
  if (checking) return <FullPageSpinner />;
  if (!isAuthenticated) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, isAdmin, checking } = useAuth();
  const location = useLocation();
  if (checking) return <FullPageSpinner />;
  if (isAuthenticated) return <Navigate to={isAdmin && location.pathname === "/admin/login" ? "/admin/users" : "/"} replace />;
  return <Outlet />;
}
