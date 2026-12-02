import { useState, type FormEvent } from "react";
import { EMAIL_RE, ErrorSummary, Field, Icon, type FormErrors } from "../ui";
import { ApiError, api, type Me } from "../api/client";
import { Blob, Sprig } from "../components/art";

const DEMO = { email: "sarah@everwell.demo", password: "everwell-demo-2026" };

interface Props {
  onSignedIn: (me: Me) => void;
  onDemo: () => void;
  /** Shown when the API can't be reached. */
  offline?: boolean;
}

export function SignIn({ onSignedIn, onDemo, offline }: Props) {
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [f, setF] = useState({ name: "", email: "", password: "", relation: "", parentName: "", parentRelation: "Mother", parentAge: "75" });
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: FormErrors = {};
    if (!EMAIL_RE.test(f.email.trim())) found.email = "Enter a valid email address.";
    if (mode === "register") {
      if (!f.name.trim()) found.name = "Add your name.";
      if (f.password.length < 10) found.password = "Use at least 10 characters.";
      if (!f.parentName.trim()) found.parentName = "Who are you caring for?";
      const age = Number(f.parentAge);
      if (!Number.isInteger(age) || age < 40 || age > 120) found.parentAge = "Enter an age between 40 and 120.";
    } else if (!f.password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      const me =
        mode === "signin"
          ? await api<Me>("POST", "/auth/login", { email: f.email.trim(), password: f.password })
          : await api<Me>("POST", "/auth/register", {
              name: f.name.trim(),
              email: f.email.trim(),
              password: f.password,
              relation: f.relation.trim(),
              parent: { name: f.parentName.trim(), relation: f.parentRelation.trim() || "Parent", age: Number(f.parentAge) },
            });
      onSignedIn(me);
    } catch (err) {
      const e2 = err as ApiError;
      setErrors({ form: e2.message, ...(e2.fields ?? {}) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth" id="main-content">
      <section className="auth__intro">
        <a href="#" className="brand auth__brand">
          <Sprig className="brand__sprig" />
          <span className="brand__name">Everwell</span>
        </a>
        <h1 className="display">
          A little care, <em>every day.</em>
        </h1>
        <p className="lead">One calm place for a family to share a parent's medication, appointments and daily care.</p>
        <figure className="auth__art" aria-hidden="true">
          <Blob className="auth__blob" />
          <Sprig className="auth__sprig" />
        </figure>
      </section>

      <section className="auth__card" aria-labelledby="auth-h">
        <p className="eyebrow">{mode === "signin" ? "Welcome back" : "Start a care circle"}</p>
        <h2 id="auth-h" className="h2">
          {mode === "signin" ? "Sign in" : "Create your account"}
        </h2>
        {offline && (
          <p className="callout">
            <Icon name="info" size={18} />
            The Everwell server isn't running, so you can only look around with sample data for now.
          </p>
        )}
        <form className="form" onSubmit={submit} noValidate>
          {errors.form ? (
            <div className="callout callout--error" role="alert">
              <Icon name="info" size={18} />
              <p>{errors.form}</p>
            </div>
          ) : (
            <ErrorSummary errors={errors} />
          )}
          {mode === "register" && (
            <div className="form__row">
              <Field label="Your name" error={errors.name}>
                {(p) => <input {...p} className="input" value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />}
              </Field>
              <Field label="You are their…" optional>
                {(p) => <input {...p} className="input" value={f.relation} onChange={(e) => set("relation", e.target.value)} placeholder="e.g. Daughter" />}
              </Field>
            </div>
          )}
          <Field label="Email" error={errors.email}>
            {(p) => <input {...p} type="email" className="input" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />}
          </Field>
          <Field label="Password" error={errors.password} hint={mode === "register" ? "At least 10 characters." : undefined}>
            {(p) => (
              <input
                {...p}
                type="password"
                className="input"
                value={f.password}
                onChange={(e) => set("password", e.target.value)}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            )}
          </Field>
          {mode === "register" && (
            <>
              <hr className="rule" />
              <p className="field__label">Who you're caring for</p>
              <Field label="Their name" error={errors.parentName}>
                {(p) => <input {...p} className="input" value={f.parentName} onChange={(e) => set("parentName", e.target.value)} placeholder="e.g. Eleanor Hughes" />}
              </Field>
              <div className="form__row">
                <Field label="They are your…">
                  {(p) => <input {...p} className="input" value={f.parentRelation} onChange={(e) => set("parentRelation", e.target.value)} />}
                </Field>
                <Field label="Age" error={errors.parentAge}>
                  {(p) => <input {...p} type="number" inputMode="numeric" className="input" value={f.parentAge} onChange={(e) => set("parentAge", e.target.value)} />}
                </Field>
              </div>
            </>
          )}
          <button type="submit" className="btn btn--primary auth__submit" disabled={busy || offline}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" size={18} />}
            {mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="auth__alt">
          <button type="button" className="btn btn--text" onClick={() => setMode(mode === "signin" ? "register" : "signin")}>
            {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
          {mode === "signin" && !offline && (
            <button
              type="button"
              className="btn btn--text"
              onClick={() => setF((p) => ({ ...p, email: DEMO.email, password: DEMO.password }))}
            >
              Fill in the demo login
            </button>
          )}
        </div>
        <hr className="rule" />
        <button type="button" className="btn btn--quiet auth__demo" onClick={onDemo}>
          <Icon name="leaf" size={18} /> Look around with sample data
        </button>
        <p className="microcopy">Sample data stays in this browser tab and resets when you reload.</p>
      </section>
    </main>
  );
}
