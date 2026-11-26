import { useState } from "react";
import { Sparkles, MessagesSquare } from "lucide-react";
import { api, shortDate, type Analysis, type Ticket } from "./api";
import type { Run } from "./Applications";

function Conversation({
  ticket,
  agent,
  busy,
  run,
}: {
  ticket: Ticket;
  agent: boolean;
  busy: boolean;
  run: Run;
}) {
  const [result, setResult] = useState<Analysis | null>(null);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  async function analyze() {
    setThinking(true);
    setError("");
    try {
      setResult(await api<Analysis>("tickets/" + ticket.id + "/analysis", {}));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setThinking(false);
    }
  }
  return (
    <section className="panel stack">
      <div>
        <small>
          Ticket #{ticket.id} · {ticket.customer}
        </small>
        <h2>{ticket.subject}</h2>
      </div>
      {ticket.messages.map((m) => (
        <div key={m.id} className={"message " + (m.fromAgent ? "staff" : "")}>
          <small>
            {m.fromAgent ? "Support agent" : ticket.customer} ·{" "}
            {shortDate(m.created)}
          </small>
          <p>{m.text}</p>
        </div>
      ))}
      {agent && (
        <>
          <section className="analysis">
            <div className="row">
              <h3 className="flex items-center gap-2">
                <Sparkles size={18} /> Ticket assistant
              </h3>
              {result && (
                <span className="badge">
                  {result.source === "Local rules"
                    ? "Offline demo · Local rules"
                    : "Live · Google Gemini"}
                </span>
              )}
            </div>
            <p className="muted">
              Review the analysis and edit your reply before sending.
            </p>
            <div>
              <button
                className="secondary"
                disabled={thinking || busy}
                onClick={analyze}
              >
                {thinking ? "Analyzing…" : "Analyze ticket"}
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {result && (
              <>
                <dl>
                  <dt>Summary</dt>
                  <dd>{result.summary}</dd>
                  <dt>Sentiment</dt>
                  <dd>{result.sentiment}</dd>
                  <dt>Recommended next action</dt>
                  <dd>{result.action}</dd>
                  <dt>Suggested response</dt>
                  <dd>{result.reply}</dd>
                </dl>
                <div>
                  <button
                    className="secondary"
                    onClick={() => setDraft(result.reply)}
                  >
                    Use suggested response
                  </button>
                </div>
              </>
            )}
          </section>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api("tickets/" + ticket.id + "/reply", { text: draft });
                setDraft("");
                setResult(null);
              }, "Reviewed reply sent.");
            }}
          >
            <label>
              Your reviewed reply
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                required
                maxLength={3000}
              />
            </label>
            <div>
              <button className="primary" disabled={busy || !draft.trim()}>
                Send reply
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
export default function Support({
  tickets,
  agent,
  busy,
  run,
}: {
  tickets: Ticket[];
  agent: boolean;
  busy: boolean;
  run: Run;
}) {
  const [selected, select] = useState<number>();
  const [creating, create] = useState(false);
  const active = tickets.find((t) => t.id === selected) ?? tickets[0];
  return (
    <>
      <div className="section-head">
        <div>
          <h1>Support tickets</h1>
          <p className="muted">
            {agent
              ? "Read customer conversations and prepare a reviewed reply."
              : "Contact the team and read their responses."}
          </p>
        </div>
        {!agent && (
          <button className="primary" onClick={() => create(!creating)}>
            {creating ? "Cancel" : "New ticket"}
          </button>
        )}
      </div>
      {creating && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            void run(async () => {
              const t = await api<{ id: number }>("tickets", body);
              select(t.id);
              create(false);
            }, "Ticket submitted.");
          }}
        >
          <label>
            Subject
            <input required name="subject" minLength={3} maxLength={120} />
          </label>
          <label>
            Message
            <textarea required name="text" minLength={5} maxLength={3000} />
          </label>
          <div>
            <button disabled={busy} className="primary">
              Submit ticket
            </button>
          </div>
        </form>
      )}
      {active ? (
        <div className="ticket-layout">
          <div className="panel">
            <h3 className="flex items-center gap-2">
              <MessagesSquare size={19} /> Conversations
            </h3>
            {tickets.map((t) => (
              <button
                key={t.id}
                className={
                  "ticket-option " + (active.id === t.id ? "active" : "")
                }
                onClick={() => select(t.id)}
              >
                <strong>{t.subject}</strong>
                <small>
                  #{t.id} · {shortDate(t.created)}
                </small>
              </button>
            ))}
          </div>
          <Conversation
            key={active.id}
            ticket={active}
            agent={agent}
            busy={busy}
            run={run}
          />
        </div>
      ) : (
        <div className="panel empty">No support tickets yet.</div>
      )}
    </>
  );
}
