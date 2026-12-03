import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { fetchConfig } from "../api/backup.js";
import { requestJson } from "../api/client.js";
import AuthLayout, { FormError } from "../components/AuthLayout.jsx";
import GoogleSignInSection from "../components/GoogleSignIn.jsx";
import { SpinnerIcon, UserIcon } from "../components/Icons.jsx";
import { Alert, Field, PasswordInput } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useT } from "../i18n/I18nContext.jsx";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = ({ name, email, password, confirm }) => {
  if (!name.trim()) return "Enter your name";
  if (!EMAIL_PATTERN.test(email.trim())) return "Enter a valid email address";
  if (password.length < 8) return "Password must be at least 8 characters";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Password must contain at least one letter and one number";
  if (password !== confirm) return "The two passwords do not match";
  return null;
};

export default function RegisterPage() {
  const { register } = useAuth();
  const t = useT();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [enabled, setEnabled] = useState(true);
  // Free plan size, shown as a welcome offer (set by the admin).
  const [freeRuns, setFreeRuns] = useState(null);
  useEffect(() => {
    requestJson("/api/billing/plans", { auth: false })
      .then(({ data }) => setFreeRuns(data.free_uses_limit))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    fetchConfig()
      .then((config) => setEnabled(config.registration_enabled))
      .catch(() => undefined);
  }, []);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate(form);
    if (problem) {
      setError(t(problem));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(t(err.message));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={t("Create an account")}
      subtitle={
        freeRuns ? (
          <>
            {t("Includes")}{" "}
            <strong className="text-ink">
              {Number(freeRuns) === 1 ? t("1 free backup & restore operation") : t("{count} free backup & restore operations", { count: freeRuns })}
            </strong>{" "}
            — {t("no card needed. A new account is approved by an administrator.")}
          </>
        ) : (
          t("A new account is approved by an administrator before you can run operations.")
        )
      }
      footer={
        <>
          {t("Already have an account?")}{" "}
          <Link to="/login" className="font-medium text-accent-soft hover:text-violet-200 hover:underline">
            {t("Sign in")}
          </Link>
        </>
      }
    >
      {!enabled ? (
        <Alert tone="warning">
          {t("Registration is turned off on this server. Ask the administrator for an account.")}
        </Alert>
      ) : (
        <>
        <div className="mb-4">
          <GoogleSignInSection mode="register" disabled={submitting} onSignedIn={() => navigate("/", { replace: true })} onError={setError} />
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field label={t("Name")}>
            <input
              type="text"
              value={form.name}
              onChange={set("name")}
              autoComplete="name"
              placeholder={t("Your name")}
              className="field"
              disabled={submitting}
              autoFocus
            />
          </Field>
          <Field label={t("Email")}>
            <input
              type="email"
              value={form.email}
              onChange={set("email")}
              autoComplete="email"
              placeholder="you@example.com"
              className="field"
              disabled={submitting}
              dir="ltr"
            />
          </Field>
          <Field label={t("Password")} hint={t("At least 8 characters, with a letter and a number.")}>
            <PasswordInput value={form.password} onChange={set("password")} placeholder={t("Choose a password")} disabled={submitting} />
          </Field>
          <Field label={t("Confirm password")}>
            <PasswordInput value={form.confirm} onChange={set("confirm")} placeholder={t("Type it again")} disabled={submitting} />
          </Field>
          <button type="submit" className="btn-accent mt-2 h-11 w-full" disabled={submitting}>
            {submitting ? <SpinnerIcon /> : <UserIcon />}
            {submitting ? t("Creating account…") : t("Create account")}
          </button>
        </form>
        </>
      )}
    </AuthLayout>
  );
}
