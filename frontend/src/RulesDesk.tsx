import { Feedback, QueryState } from "./ui/Feedback";
import { readResponse, failureMessage } from "./http";
import { optionLabel } from "./agendaData";
import { StatusLabel } from "./ui/Controls";
import { useStamp } from "./Organization";
import { useChanges, EditForm, FormActions } from "./ui/Changes";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { OperationsPane, type OperationsData } from "./OperationsPane";
import { PolicyPane } from "./PolicyPane";
import type { Policy } from "./PolicyPane";
import { MatchExplanation, type MatchDetails } from "./MatchExplanation";
import { labels } from "./Recoveries";
import { useCommand } from "./useCommand";
import type { Submit } from "./useCommand";
type Channel = "SIMULATOR" | "PHONE";
type Permission = {
  patientId: string;
  channel: Channel;
  version: number;
  recipient: string;
  allowed: boolean;
  evidence: string;
  actor: string;
  recordedAt: string;
};
export type Message = {
  id: string;
  rightId: string;
  patientId: string;
  patient: string;
  groupName: string;
  startsAt: string;
  state: string;
  delivery: string;
  reply: string | null;
  token: string;
  version: number | null;
  responseMinutes: number;
  deadline: string | null;
};
type EventRow = {
  id: string;
  offerId: string;
  channel: Channel;
  recipient: string;
  event: string;
  occurredAt: string;
  actor: string;
};
type Item = {
  id: string;
  recipient: string;
  token: string | null;
  decision: string;
  receivedAt: string;
  state: string;
  offerId: string | null;
  reason: string | null;
  handledBy: string | null;
};
export type Board = OperationsData & {
  now: string;
  patients: { id: string; name: string }[];
  policies: Policy[];
  permissions: Permission[];
  messages: Message[];
  events: EventRow[];
  inbox: Item[];
  decisions: (MatchDetails & {
    runId: string;
    rightId: string;
    originId: string;
    patient: string;
    groupName: string;
    startsAt: string;
    priorityAt: string;
    evaluatedAt: string;
    version: number | null;
  })[];
};
const channelName = (c: Channel) => (c === "PHONE" ? "Telefono assistito" : "Messaggio simulato");
const reply = (d: string) => (d === "ACCEPT" ? "Accettazione" : "Rifiuto");
const title = (m: Message, stamp: ReturnType<typeof useStamp>) =>
  m.patient + " · " + m.groupName + " · " + stamp(m.startsAt) + " · " + m.id.slice(0, 8);

function Permissions({ b, submit }: { b: Board; submit: Submit }) {
  const stamp = useStamp();
  const { leave } = useChanges();
  const [patient, setPatient] = useState(b.patients[0]?.id ?? ""),
    [channel, setChannel] = useState<Channel>("SIMULATOR");
  const history = b.permissions.filter((p) => p.patientId === patient && p.channel === channel);
  const current = history[0];
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return submit(
      "/communications/permissions",
      {
        patientId: patient,
        channel,
        version: current?.version ?? 0,
        recipient: f.get("recipient"),
        allowed: f.get("action") === "allow",
        evidence: f.get("evidence"),
      },
      () => "Permesso di contatto registrato.",
    );
  }
  return (
    <div className="group-block">
      <h3>Permessi di contatto</h3>
      <div className="agenda-filters">
        <label>
          Paziente
          <select
            value={patient}
            onChange={(e) => {
              const value = e.target.value;
              leave(() => setPatient(value));
            }}
          >
            {b.patients.map((p) => (
              <option key={p.id} value={p.id}>
                {optionLabel(p, b.patients)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Canale
          <select
            value={channel}
            onChange={(e) => {
              const value = e.target.value as Channel;
              leave(() => setChannel(value));
            }}
          >
            <option value="SIMULATOR">Messaggio simulato</option>
            <option value="PHONE">Telefono assistito</option>
          </select>
        </label>
      </div>
      <StatusLabel tone={current?.allowed ? "success" : "neutral"}>
        {current
          ? (current.allowed ? "Autorizzato" : "Revocato") + " · " + current.recipient
          : "Permesso non registrato per questo canale."}
      </StatusLabel>
      <EditForm
        key={patient + channel + current?.version}
        onSubmit={save}
        review={(f) =>
          f.get("action") === "revoke"
            ? {
                title: "Revoca contatto",
                danger: true,
                accept: "Conferma revoca",
                cancel: "Mantieni permesso",
                message:
                  b.patients.find((p) => p.id === patient)?.name +
                  " · " +
                  channelName(channel) +
                  " · " +
                  String(f.get("recipient")) +
                  ". I nuovi contatti su questo canale saranno sospesi.",
              }
            : undefined
        }
      >
        <fieldset>
          <label>
            Destinatario sintetico
            <input name="recipient" maxLength={100} defaultValue={current?.recipient ?? ""} required />
          </label>
          <label>
            Operazione
            <select name="action">
              <option value="allow">Autorizza contatto</option>
              <option value="revoke">Revoca contatto</option>
            </select>
          </label>
          <label>
            Evidenza o motivo
            <input name="evidence" maxLength={300} required />
          </label>
          <FormActions submit="Salva permesso" />
        </fieldset>
      </EditForm>
      {history.length > 0 && (
        <details>
          <summary>Storico dei permessi</summary>
          <ul>
            {history.map((h) => (
              <li key={h.version}>
                {stamp(h.recordedAt)} · {h.allowed ? "Autorizzato" : "Revocato"} · {h.recipient} · {h.evidence} ·{" "}
                {h.actor}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Outbox({ b, submit, initial }: { b: Board; submit: Submit; initial: string }) {
  const stamp = useStamp();
  const { leave } = useChanges();
  const [selected, setSelected] = useState(initial);
  const m = b.messages.find((m) => m.id === selected) ?? b.messages[0];
  if (!m)
    return (
      <p className="empty">
        Nessuna proposta da comunicare. Puoi crearla da Posturale di gruppo → Recuperi e simulatore.
      </p>
    );
  const permit = (c: Channel) => b.permissions.find((x) => x.patientId === m.patientId && x.channel === c);
  const manual = b.policies.find((p) => p.version === m.version)?.manualReviewMinutes;
  const pending = b.calls.some((c) => c.offerId === m.id && !c.outcome);
  const digital = permit("SIMULATOR"),
    phone = permit("PHONE");
  const history = b.events.filter((e) => e.offerId === m.id);
  const send = (outcome: string) =>
    leave(
      () =>
        void submit("/recovery-offers/" + m.id + "/delivery", { outcome }, () => "Esito del simulatore registrato."),
    );
  return (
    <div className="group-block">
      <h3>Comunicazioni delle proposte</h3>
      <label>
        Proposta
        <select value={m.id} onChange={(e) => setSelected(e.target.value)}>
          {b.messages.map((x) => (
            <option key={x.id} value={x.id}>
              {title(x, stamp)}
            </option>
          ))}
        </select>
      </label>
      <p>
        <strong>{m.patient}</strong> · {m.groupName} · Seduta del {stamp(m.startsAt)}
      </p>
      <p>
        {labels[m.state] ?? m.state} · {labels[m.delivery]} ·{" "}
        {m.version ? "Regole v" + m.version : "Termine della singola prova"} · {m.responseMinutes} minuti
      </p>
      {m.deadline && <p>Termine di risposta {stamp(m.deadline)}</p>}
      <p className="reference">
        Riferimento della proposta <code>{m.token}</code>
      </p>
      {m.state === "OPEN" && m.delivery !== "DELIVERED" && (
        <>
          <h4>Messaggio simulato</h4>
          <p>
            {digital?.allowed
              ? "Messaggio per " + digital.recipient
              : "Invio simulato sospeso per permesso mancante o revocato."}
          </p>
          <div className="actions">
            {pending && <p>Verifica la telefonata in corso nella coda telefonica prima di un nuovo invio.</p>}
            {digital?.allowed && !pending && (
              <>
                <button onClick={() => send("DELIVERED")}>Simula consegna</button>
                <button className="secondary" onClick={() => send("FAILED")}>
                  Simula invio fallito
                </button>
                <button className="secondary" onClick={() => send("UNKNOWN")}>
                  Simula esito incerto
                </button>
              </>
            )}
          </div>
          <h4>Telefono assistito</h4>
          <p>{phone?.allowed ? phone.recipient : "Permesso telefonico assente o revocato."}</p>
          <div className="actions">
            {manual && <p>Gestisci le telefonate da Coda telefonica.</p>}
            {phone?.allowed && !manual && (
              <button
                onClick={() =>
                  leave(
                    () =>
                      void submit(
                        "/communications/" + m.id + "/phone-delivery",
                        {},
                        () => "Comunicazione telefonica confermata.",
                      ),
                  )
                }
              >
                Conferma comunicazione telefonica
              </button>
            )}
          </div>
        </>
      )}
      {m.state === "OPEN" && m.delivery === "DELIVERED" && !m.reply && phone?.allowed && (
        <div className="actions">
          {["ACCEPT", "DECLINE"].map((d) => (
            <button
              key={d}
              className="secondary"
              onClick={() =>
                leave(
                  () =>
                    void submit(
                      "/communications/" + m.id + "/phone-response",
                      { decision: d },
                      () => "Risposta telefonica registrata.",
                    ),
                )
              }
            >
              {d === "ACCEPT" ? "Registra accettazione telefonica" : "Registra rifiuto telefonico"}
            </button>
          ))}
        </div>
      )}
      {history.length > 0 && (
        <>
          <h4>Registro della proposta</h4>
          <ul>
            {history.map((e) => (
              <li key={e.id}>
                {stamp(e.occurredAt)} · {channelName(e.channel)} · {e.recipient} · {labels[e.event] ?? reply(e.event)} ·{" "}
                {e.actor}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Inbox({ b, submit }: { b: Board; submit: Submit }) {
  const stamp = useStamp();
  const [eventId, setEventId] = useState(() => crypto.randomUUID());
  function acquire(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return submit(
      "/communications/inbox",
      {
        eventId,
        recipient: f.get("sender"),
        token: String(f.get("token")).trim() || null,
        decision: f.get("decision"),
      },
      () => {
        setEventId(crypto.randomUUID());
        return "Risposta acquisita nel registro.";
      },
    );
  }
  return (
    <div className="group-block">
      <h3>Risposte in arrivo</h3>
      <EditForm key={eventId} onSubmit={acquire}>
        <fieldset>
          <label>
            Mittente simulato
            <input name="sender" maxLength={100} required />
          </label>
          <label>
            Riferimento ricevuto (facoltativo)
            <input name="token" maxLength={160} placeholder="Identificativo della proposta" />
          </label>
          <label>
            Risposta ricevuta
            <select name="decision">
              <option value="ACCEPT">Accettazione</option>
              <option value="DECLINE">Rifiuto</option>
            </select>
          </label>
          <FormActions submit="Simula ricezione" />
        </fieldset>
      </EditForm>
      {b.inbox.length === 0 && <p>Nessuna risposta nel registro in arrivo.</p>}
      {b.inbox.map((item) => {
        const options = b.messages.filter(
          (m) =>
            m.state === "OPEN" &&
            !m.reply &&
            (!item.token || item.token === m.token) &&
            b.events.some(
              (e) =>
                e.offerId === m.id &&
                e.channel === "SIMULATOR" &&
                e.event === "DELIVERED" &&
                e.recipient === item.recipient &&
                Date.parse(e.occurredAt) <= Date.parse(item.receivedAt),
            ) &&
            m.deadline &&
            Date.parse(m.deadline) > Date.parse(item.receivedAt),
        );
        const assigned = b.messages.find((m) => m.id === item.offerId);
        return (
          <article className="money-position" key={item.id}>
            <h4>
              {item.recipient} · {reply(item.decision)}
            </h4>
            {item.token && (
              <p className="reference">
                Riferimento ricevuto <code>{item.token}</code>
              </p>
            )}
            <p>
              {stamp(item.receivedAt)} ·{" "}
              {{ REVIEW: "Da verificare", APPLIED: "Associata", DISMISSED: "Archiviata" }[item.state]}
              {assigned ? " · " + title(assigned, stamp) : ""}
            </p>
            {item.reason && (
              <p>
                {item.reason} · {item.handledBy}
              </p>
            )}
            {item.state === "REVIEW" && (
              <EditForm
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  return submit(
                    "/communications/inbox/" + item.id + "/review",
                    { offerId: f.get("offer") || null, reason: f.get("reason") },
                    () => "Verifica della risposta registrata.",
                  );
                }}
              >
                <fieldset>
                  <label>
                    Associazione verificata
                    <select name="offer">
                      <option value="">Archivia senza associare</option>
                      {options.map((m) => (
                        <option value={m.id} key={m.id}>
                          {title(m, stamp)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Motivo della verifica
                    <input name="reason" maxLength={300} required />
                  </label>
                  <FormActions submit="Conferma verifica" />
                </fieldset>
              </EditForm>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function RulesDesk({ csrf }: { csrf: string }) {
  const stamp = useStamp();
  const { leave } = useChanges();
  const cmd = useCommand(csrf);
  const [loading, setLoading] = useState(true);
  const [refreshKey, resetForms] = useState(0);
  function refresh() {
    leave(() => {
      cmd.setNotice("");
      cmd.setError("");
      resetForms((n) => n + 1);
      cmd.setRevision((n) => n + 1);
    });
  }
  const [board, setBoard] = useState<Board | null>(null),
    [error, setError] = useState("");
  const [tab, setTab] = useState("rules");
  const [proposal, setProposal] = useState("");
  function openTab(id: string, offer = "") {
    leave(() => {
      setTab(id);
      setProposal(offer);
      cmd.setNotice("");
      cmd.setError("");
    });
  }
  useEffect(() => {
    const abort = new AbortController();
    setError("");
    setLoading(true);
    fetch("/api/v1/communications", { signal: abort.signal, cache: "no-store" })
      .then(async (r) => {
        const data = await readResponse<Board>(r, "Impossibile aggiornare regole e comunicazioni.");
        if (!abort.signal.aborted) setBoard(data);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(failureMessage(e, "Impossibile aggiornare regole e comunicazioni."));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [cmd.revision]);
  return (
    <section className="agenda groups rules-desk">
      <div className="agenda-head">
        <h1 tabIndex={-1}>Regole e comunicazioni</h1>
        <button className="secondary" onClick={refresh}>
          Aggiorna
        </button>
      </div>
      <QueryState
        error={error}
        loading={loading ? "Lettura di regole e comunicazioni…" : undefined}
        retry={refresh}
      />
      <fieldset key={refreshKey} className="group-controls" disabled={cmd.pending || loading || !!error}>
        <nav className="workspace-nav" aria-label="Gestione delle regole e dei contatti">
          {[
            ["rules", "Regole"],
            ["contacts", "Permessi"],
            ["messages", "Proposte e risposte"],
            ["operations", "Quadro operativo"],
            ["calls", "Coda telefonica"],
            ["periods", "Assenze prolungate"],
          ].map(([id, label]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => tab !== id && openTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <Feedback error={cmd.error} notice={cmd.notice} />
        {board &&
          (tab === "rules" ? (
            <>
              <PolicyPane policies={board.policies} submit={cmd.submit} csrf={csrf} now={board.now} />
              <details className="group-block">
                <summary>Storico degli abbinamenti</summary>
                {board.decisions.length === 0 ? (
                  <p>Nessun abbinamento registrato con questa versione della demo.</p>
                ) : (
                  <ol>
                    {board.decisions.map((d) => (
                      <li key={d.runId + d.rightId}>
                        {stamp(d.evaluatedAt)} · {d.patient} · {d.groupName} del {stamp(d.startsAt)} ·{" "}
                        <MatchExplanation result={d} />
                        <p>
                          Priorità {stamp(d.priorityAt)} ·{" "}
                          {d.version ? "Regole v" + d.version : "Termine della singola prova"} · Assenza{" "}
                          {d.originId.slice(0, 8)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </details>
            </>
          ) : tab === "contacts" ? (
            <Permissions b={board} submit={cmd.submit} />
          ) : tab === "messages" ? (
            <>
              <Outbox b={board} submit={cmd.submit} initial={proposal} />
              <Inbox b={board} submit={cmd.submit} />
            </>
          ) : (
            <OperationsPane b={board} tab={tab} submit={cmd.submit} csrf={csrf} openTab={openTab} />
          ))}
      </fieldset>
    </section>
  );
}
