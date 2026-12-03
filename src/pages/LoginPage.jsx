import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import AuthLayout, { FormError } from "../components/AuthLayout.jsx";
import GoogleSignInSection from "../components/GoogleSignIn.jsx";
import { LockIcon, ShieldIcon, SpinnerIcon, UserIcon } from "../components/Icons.jsx";
import { Alert, Field, PasswordInput } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useT } from "../i18n/I18nContext.jsx";

/** Switch between the user and the admin sign-in page. */
function SignInTabs({ mode }) {
  const t = useT();
  const tab = (active) =>
    `flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-semibold transition-all ${
      active ? "bg-linear-to-r from-violet-600/90 to-fuchsia-600/80 text-white shadow-md shadow-violet-950/30" : "text-muted hover:text-ink"
    }`;
  return (
    <div className="mb-5 flex rounded-xl border border-line-strong bg-field/80 p-1" role="tablist">
      <Link to="/login" replace role="tab" aria-selected={mode === "user"} className={tab(mode === "user")}>
        <UserIcon size={13} /> {t("User sign in")}
      </Link>
      <Link to="/admin/login" replace role="tab" aria-selected={mode === "admin"} className={tab(mode === "admin")}>
        <ShieldIcon size={13} /> {t("Admin sign in")}
      </Link>
    </div>
  );
}

export default function LoginPage({ mode = "user" }) {
  const { login, notice } = useAuth();
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminPage = mode === "admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const goAfterSignIn = (user) => {
    const from = location.state?.from;
    const target = isAdminPage ? (from?.startsWith("/admin") ? from : "/admin/users") : from || "/";
    navigate(user?.role === "admin" || !target.startsWith("/admin") ? target : "/", { replace: true });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError(t("Enter your email and password"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const user = await login(email.trim(), password, { requireAdmin: isAdminPage });
      goAfterSignIn(user);
    } catch (err) {
      setError(t(err.message));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={isAdminPage ? t("Admin sign in") : t("Sign in")}
      subtitle={isAdminPage ? t("For administrators: manage users, plans, payments and licenses.") : t("Only signed-in users can run a backup & restore.")}
      footer={
        isAdminPage ? (
          <>
            {t("Not an administrator?")}{" "}
            <Link to="/login" className="font-medium text-accent-soft hover:text-violet-200 hover:underline">
              {t("Go to user sign in")}
            </Link>
          </>
        ) : (
          <>
            {t("No account yet?")}{" "}
            <Link to="/register" className="font-medium text-accent-soft hover:text-violet-200 hover:underline">
              {t("Create one")}
            </Link>
          </>
        )
      }
    >
      <SignInTabs mode={mode} />
      {notice && !error && <Alert tone="warning" className="mb-4">{t(notice)}</Alert>}
      <div className="mb-4">
        <GoogleSignInSection mode="login" requireAdmin={isAdminPage} disabled={submitting} onSignedIn={goAfterSignIn} onError={setError} />
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {isAdminPage && !error && (
          <Alert tone="info">
            {t("Only accounts with the admin role can sign in here.")}
          </Alert>
        )}
        <FormError message={error} />
        <Field label={t("Email")}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder={isAdminPage ? "admin@example.com" : "you@example.com"}
            className="field"
            disabled={submitting}
            autoFocus
            dir="ltr"
          />
        </Field>
        <Field label={t("Password")}>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder={t("Your password")}
            disabled={submitting}
          />
        </Field>
        <button type="submit" className="btn-accent mt-2 h-11 w-full" disabled={submitting}>
          {submitting ? <SpinnerIcon /> : isAdminPage ? <ShieldIcon /> : <LockIcon />}
          {submitting ? t("Signing in…") : isAdminPage ? t("Sign in as admin") : t("Sign in")}
        </button>
      </form>
    </AuthLayout>
  );
}
