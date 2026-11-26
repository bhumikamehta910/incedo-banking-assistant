import { useState } from "react";
import {
  Landmark,
  ShieldCheck,
  Layers3,
  MessagesSquare,
  Fingerprint,
  Eye,
  EyeOff,
} from "lucide-react";
import { api } from "./api";

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Landmark size={22} />
      </span>
      Incedo
      <span className="brand-divider" /> <small>Banking</small>
    </div>
  );
}
export default function Auth({ signedIn }: { signedIn: () => Promise<void> }) {
  const [register, setRegister] = useState(false);
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [success, setSuccess] = useState(false);
  return (
    <main className="auth-layout">
      <section className="auth-cover">
        <Brand />
        <div className="cover-content">
          <div className="overline">
            <span className="line" /> CUSTOMER PORTAL
          </div>
          <h1>
            Your banking,
            <br />
            <em>in one place.</em>
          </h1>
          <p>
            Apply for products, follow your applications and speak with our
            support team.
          </p>
          <div className="cover-products">
            <div>
              <Layers3 /> Banking products
            </div>
            <div>
              <MessagesSquare /> Personal support
            </div>
          </div>
        </div>
        <div className="cover-foot">
          <ShieldCheck size={17} /> Synthetic banking demonstration
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-box">
          <div className="icon-tile">
            <Fingerprint />
          </div>
          <h2>{register ? "Create your profile" : "Welcome back"}</h2>
          <p className="muted">
            {register
              ? "Use fictional details for your demo account."
              : "Sign in to your banking workspace."}
          </p>
          <form
            key={String(register)}
            onSubmit={async (e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              setBusy(true);
              setFeedback("");
              setSuccess(false);
              try {
                if (register) {
                  await api("register", data);
                  setRegister(false);
                  setSuccess(true);
                  setFeedback(
                    "Account created. Sign in with your new credentials.",
                  );
                } else {
                  await api("login", data);
                  await signedIn();
                }
              } catch (err) {
                setFeedback((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {register && (
              <label>
                Display name
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              Email address
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                autoComplete="username"
                placeholder="you@example.test"
              />
            </label>
            <label>
              Password
              <span className="password">
                <input
                  type={visible ? "text" : "password"}
                  name="password"
                  aria-label="Password"
                  required
                  maxLength={128}
                  minLength={register ? 8 : 1}
                  autoComplete={register ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            {register && (
              <small>
                Use 8+ characters with an uppercase letter, lowercase letter,
                number and symbol.
              </small>
            )}
            {feedback && (
              <div role="status" className={success ? "success" : "error"}>
                {feedback}
              </div>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            </button>
          </form>
          <p className="switch">
            {register ? "Already registered?" : "New to Incedo Banking?"}{" "}
            <button
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setFeedback("");
              }}
            >
              {register ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
