import { useState } from "react";
import { Banknote, CreditCard, Wallet, FileText } from "lucide-react";
import { api, shortDate, type Product, type Application } from "./api";

export type Run = (
  operation: () => Promise<void>,
  message: string,
) => Promise<void>;
export const descriptions: Record<string, string> = {
  "Savings Account":
    "Start a savings application and track your account request.",
  "Credit Card": "Apply for a credit card and submit your supporting document.",
  "Personal Loan": "Request a personal loan for a planned expense.",
};
export function ProductCards({
  products,
  select,
}: {
  products: Product[];
  select: (p: Product) => void;
}) {
  return (
    <div className="cards">
      {products.map((p) => {
        const Icon =
          p.name === "Credit Card"
            ? CreditCard
            : p.name === "Personal Loan"
              ? Banknote
              : Wallet;
        return (
          <article className="card" key={p.id}>
            <span className="icon-tile">
              <Icon />
            </span>
            <h3>{p.name}</h3>
            <p className="muted">{descriptions[p.name]}</p>
            <button
              className="secondary"
              aria-label={"Apply for " + p.name}
              onClick={() => select(p)}
            >
              Apply now
            </button>
          </article>
        );
      })}
    </div>
  );
}
export function ApplyForm({
  product,
  done,
  cancel,
  run,
  busy,
}: {
  product: Product;
  done: () => void;
  cancel: () => void;
  run: Run;
  busy: boolean;
}) {
  return (
    <section className="panel narrow stack">
      <h2>Apply for {product.name}</h2>
      <p className="muted">
        Use fictional details. You can upload a synthetic KYC document after saving.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const purpose = String(new FormData(e.currentTarget).get("purpose"));
          void run(async () => {
            await api("applications", { productId: product.id, purpose });
            done();
          }, "Application saved. Upload a document to submit for review.");
        }}
      >
        <label>
          Purpose of application
          <textarea name="purpose" required minLength={5} maxLength={500} />
        </label>
        <div className="actions">
          <button className="primary" disabled={busy}>
            Save application
          </button>
          <button type="button" className="secondary" onClick={cancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
export function ApplicationList({
  items,
  agent,
  run,
  busy,
}: {
  items: Application[];
  agent: boolean;
  run: Run;
  busy: boolean;
}) {
  if (!items.length) return <p className="empty">No applications yet.</p>;
  return (
    <div>
      {items.map((a) => (
        <article key={a.id} className="item">
          <div className="row">
            <div>
              <div className="meta">
                Application #{a.id} · {shortDate(a.created)}
              </div>
              <h3>{a.product}</h3>
            </div>
            <span className={"badge " + a.status.split(" ")[0].toLowerCase()}>
              {a.status}
            </span>
          </div>
          {agent && (
            <p>
              <strong>Customer</strong> · {a.customer}
            </p>
          )}
          <p>{a.purpose}</p>
          {a.document && (
            <a
              href={"/api/applications/" + a.id + "/document"}
              className="inline-flex items-center gap-2"
            >
              <FileText size={17} />
              Download document ({a.document})
            </a>
          )}
          {a.reason && (
            <p className="info">
              <strong>Decision reason</strong> · {a.reason}
            </p>
          )}
          {!agent && a.status === "Awaiting KYC" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void run(async () => {
                  await api("applications/" + a.id + "/kyc", data);
                }, "Document submitted for review.");
              }}
            >
              <p>
                Choose a synthetic document from your device, or use a sample below.
                Please keep real identity documents out of this demo.
              </p>
              <div className="sample-links">
                {["pdf", "jpg", "png"].map((f) => (
                  <a key={f} href={"/api/samples/" + f}>
                    Sample {f.toUpperCase()}
                  </a>
                ))}
              </div>
              <label>
                Dummy KYC file (PDF, JPG or PNG, up to 5 MB)
                <input
                  type="file"
                  name="file"
                  required
                  accept=".pdf,.jpg,.jpeg,.png"
                />
              </label>
              <div>
                <button disabled={busy} className="primary">
                  Upload document
                </button>
              </div>
            </form>
          )}
          {agent && a.status === "Pending review" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                void run(async () => {
                  await api("applications/" + a.id + "/decision", data);
                }, "Decision saved and customer notified.");
              }}
            >
              <label>
                Review decision
                <select name="status" defaultValue="" required>
                  <option value="" disabled>
                    Select decision
                  </option>
                  <option>Approved</option>
                  <option>Rejected</option>
                </select>
              </label>
              <label>
                Reason
                <textarea
                  name="reason"
                  minLength={3}
                  maxLength={500}
                  required
                />
              </label>
              <div>
                <button className="primary" disabled={busy}>
                  Save decision
                </button>
              </div>
            </form>
          )}
        </article>
      ))}
    </div>
  );
}
