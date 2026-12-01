import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { fetchConfig } from "../api/backup.js";
import { requestJson } from "../api/client.js";
import AuthLayout, { FormError } from "../components/AuthLayout.jsx";
import { SpinnerIcon, UserIcon } from "../components/Icons.jsx";
import { Alert, Field, PasswordInput } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";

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
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create an account"
      subtitle={
        freeRuns ? (
          <>
            Includes <strong className="text-ink">{freeRuns} free backup &amp; restore operation{Number(freeRuns) === 1 ? "" : "s"}</strong> — no card needed. Accounts are stored in this
            tool's own local database.
          </>
        ) : (
          "Accounts are stored in this tool's own local database."
        )
      }
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-accent-soft hover:text-violet-200 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {!enabled ? (
        <Alert tone="warning">
          Registration is turned off on this server. Ask whoever runs it for an account, or set ALLOW_REGISTRATION=true in
          backend/.env.
        </Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field label="Name">
            <input
              type="text"
              value={form.name}
              onChange={set("name")}
              autoComplete="name"
              placeholder="Your name"
              className="field"
              disabled={submitting}
              autoFocus
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={form.email}
              onChange={set("email")}
              autoComplete="email"
              placeholder="you@example.com"
              className="field"
              disabled={submitting}
            />
          </Field>
          <Field label="Password" hint="At least 8 characters, with a letter and a number.">
            <PasswordInput value={form.password} onChange={set("password")} placeholder="Choose a password" disabled={submitting} />
          </Field>
          <Field label="Confirm password">
            <PasswordInput value={form.confirm} onChange={set("confirm")} placeholder="Type it again" disabled={submitting} />
          </Field>
          <button type="submit" className="btn-accent mt-2 h-11 w-full" disabled={submitting}>
            {submitting ? <SpinnerIcon /> : <UserIcon />}
            {submitting ? "Creating account…" : "Create account"}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
