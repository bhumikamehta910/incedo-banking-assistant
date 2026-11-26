import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Layers3,
  Files,
  Bell,
  MessagesSquare,
  UserRound,
  LogOut,
  RotateCw,
} from "lucide-react";
import Auth, { Brand } from "./Auth";
import {
  api,
  shortDate,
  type Application,
  type Member,
  type Notice,
  type Product,
  type Ticket,
} from "./api";
import {
  ApplicationList,
  ApplyForm,
  ProductCards,
  type Run,
} from "./Applications";
import Support from "./Support";
import "./style.css";

function Workspace({
  member,
  logout,
  update,
}: {
  member: Member;
  logout: () => void;
  update: (m: Member) => void;
}) {
  const agent = member.role === "Agent";
  const [page, navigate] = useState("Overview");
  const [apps, setApps] = useState<Application[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [notes, setNotes] = useState<Notice[]>([]);
  const [selected, select] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, notify] = useState("");
  const [error, setError] = useState("");
  async function refresh() {
    const [a, p, t, n] = await Promise.all([
      api<Application[]>("applications"),
      api<Product[]>("products"),
      api<Ticket[]>("tickets"),
      agent ? Promise.resolve([]) : api<Notice[]>("notifications"),
    ]);
    setApps(a);
    setProducts(p);
    setTickets(t);
    setNotes(n);
  }
  useEffect(() => {
    refresh()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  const run: Run = async (operation, message) => {
    setBusy(true);
    setError("");
    notify("");
    try {
      await operation();
      await refresh();
      notify(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  function go(next: string) {
    navigate(next);
    select(null);
    setError("");
    notify("");
  }
  function apply(p: Product) {
    go("Products");
    select(p);
  }
  const navigation = [
    { name: "Overview", icon: LayoutDashboard },
    ...(agent ? [] : [{ name: "Products", icon: Layers3 }]),
    { name: "Applications", icon: Files },
    ...(agent ? [] : [{ name: "Notifications", icon: Bell }]),
    { name: "Support tickets", icon: MessagesSquare },
    { name: "Profile", icon: UserRound },
  ];
  const pending = apps.filter((a) => a.status === "Pending review").length;
  return (
    <div className="layout">
      <aside>
        <Brand />
        <nav aria-label="Main navigation">
          {navigation.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              aria-current={page === name ? "page" : undefined}
              onClick={() => go(name)}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <button
          className="signout"
          onClick={async () => {
            try {
              await api("logout", {});
              logout();
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <LogOut size={18} /> Sign out
        </button>
      </aside>
      <div>
        <header className="topbar">
          <span className="meta">{agent ? "Agent" : "Customer"} workspace</span>
          <div className="identity">
            <span className="avatar">
              {member.displayName
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()}
            </span>
            <span>
              {member.displayName}
              <span className="user-role">{member.role}</span>
            </span>
          </div>
        </header>
        <main className="content">
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          {message && (
            <div role="status" className="success">
              {message}
            </div>
          )}
          {loading ? (
            <p role="status">Loading workspace…</p>
          ) : (
            <>
              {page === "Overview" && (
                <>
                  <section className="hero">
                    <div className="overline">
                      <span className="line" />{" "}
                      {agent ? "AGENT OVERVIEW" : "PERSONAL BANKING"}
                    </div>
                    <h1>
                      {agent ? (
                        "Review workspace"
                      ) : (
                        <>
                          Welcome, <em>{member.displayName.split(" ")[0]}.</em>
                        </>
                      )}
                    </h1>
                    <p>
                      {agent
                        ? "Review incoming applications and help customers with their requests."
                        : "Manage your applications and stay up to date with your requests."}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => go(agent ? "Applications" : "Products")}
                    >
                      {agent ? "Review applications" : "Explore products"}
                    </button>
                  </section>
                  <div className="metrics">
                    {[
                      ["Applications", apps.length],
                      ["Pending review", pending],
                      ["Support tickets", tickets.length],
                    ].map(([label, value]) => (
                      <div className="metric" key={label}>
                        <small>{label}</small>
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                  {!agent && (
                    <section>
                      <div className="section-head">
                        <h2>Banking products</h2>
                      </div>
                      <ProductCards products={products} select={apply} />
                    </section>
                  )}
                  <section className="panel">
                    <div className="section-head">
                      <h2>Recent applications</h2>
                      <button
                        className="text-button"
                        onClick={() => go("Applications")}
                      >
                        View applications
                      </button>
                    </div>
                    {apps.length === 0 ? (
                      <p className="empty">No applications yet.</p>
                    ) : (
                      apps.slice(0, 3).map((a) => (
                        <div className="item" key={a.id}>
                          <div className="row">
                            <strong>{a.product}</strong>
                            <span className="badge">{a.status}</span>
                          </div>
                          <small>
                            #{a.id} ·{" "}
                            {agent ? a.customer : shortDate(a.created)}
                          </small>
                        </div>
                      ))
                    )}
                  </section>
                  {agent && (
                    <section className="panel">
                      <div className="section-head">
                        <h2>Recent tickets</h2>
                        <button
                          className="text-button"
                          onClick={() => go("Support tickets")}
                        >
                          View tickets
                        </button>
                      </div>
                      {tickets.length ? (
                        tickets.slice(0, 3).map((t) => (
                          <div className="item" key={t.id}>
                            <strong>{t.subject}</strong>
                            <small>
                              {t.customer} · #{t.id}
                            </small>
                          </div>
                        ))
                      ) : (
                        <p className="empty">No tickets yet.</p>
                      )}
                    </section>
                  )}
                </>
              )}
              {page === "Products" && (
                <>
                  <h1>Banking products</h1>
                  {selected ? (
                    <ApplyForm
                      product={selected}
                      busy={busy}
                      run={run}
                      cancel={() => select(null)}
                      done={() => go("Applications")}
                    />
                  ) : (
                    <ProductCards products={products} select={apply} />
                  )}
                </>
              )}
              {page === "Applications" && (
                <>
                  <h1>Applications</h1>
                  <section className="panel">
                    <ApplicationList
                      items={apps}
                      agent={agent}
                      run={run}
                      busy={busy}
                    />
                  </section>
                </>
              )}
              {page === "Notifications" && (
                <>
                  <h1>Notifications</h1>
                  <section className="panel">
                    {notes.length ? (
                      notes.map((n) => (
                        <div className="item" key={n.id}>
                          <small>{shortDate(n.created)}</small>
                          <p>{n.text}</p>
                        </div>
                      ))
                    ) : (
                      <p className="empty">
                        Application decisions will appear here.
                      </p>
                    )}
                  </section>
                </>
              )}
              {page === "Support tickets" && (
                <Support
                  tickets={tickets}
                  agent={agent}
                  busy={busy}
                  run={run}
                />
              )}
              {page === "Profile" && (
                <>
                  <h1>Your profile</h1>
                  <form
                    className="panel narrow"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      void run(async () => {
                        await api("profile", data);
                        update(await api<Member>("profile"));
                      }, "Profile saved.");
                    }}
                  >
                    <label>
                      Email address
                      <input value={member.email} readOnly />
                    </label>
                    <label>
                      Display name
                      <input
                        defaultValue={member.displayName}
                        name="displayName"
                        required
                        minLength={2}
                        maxLength={80}
                      />
                    </label>
                    <label>
                      City
                      <input
                        defaultValue={member.city}
                        name="city"
                        maxLength={80}
                      />
                    </label>
                    <div>
                      <button disabled={busy} className="primary">
                        Save profile
                      </button>
                    </div>
                  </form>
                </>
              )}
            </>
          )}
          <footer className="row meta">
            <span>Incedo Banking · Synthetic demo</span>
            <button
              className="inline-flex items-center gap-2"
              disabled={busy || loading}
              onClick={() => void run(async () => {}, "Workspace refreshed.")}
            >
              <RotateCw size={15} />
              Refresh workspace
            </button>
          </footer>
        </main>
      </div>
    </div>
  );
}
function App() {
  const [member, setMember] = useState<Member | null>(null);
  const [ready, setReady] = useState(false);
  const load = async () => setMember(await api<Member>("profile"));
  useEffect(() => {
    load()
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  if (!ready) return <main className="content">Opening workspace…</main>;
  return member ? (
    <Workspace
      member={member}
      update={setMember}
      logout={() => setMember(null)}
    />
  ) : (
    <Auth signedIn={load} />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
