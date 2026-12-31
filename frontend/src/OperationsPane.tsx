import type { Board, Message } from "./RulesDesk";
import type { Submit } from "./useCommand";
import { labels } from "./Recoveries";
import { date } from "./format";
import { useStamp } from "./Organization";
import { Button, StatusLabel } from "./ui/Controls";
import { EditForm, FormActions, useChanges } from "./ui/Changes";
import { ProlongedAbsences } from "./ProlongedAbsences";

type Contact = {
  id: string;
  offerId: string;
  actor: string;
  startedAt: string;
  reviewAt: string;
  flaggedAt: string | null;
  recipient: string;
  permissionVersion: number;
  outcome: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  reason: string | null;
};
type Work = {
  id: string;
  patient: string;
  groupName: string;
  sessionDate: string;
  state: string;
  expiresAt: string;
  version: number | null;
  underReview: boolean;
  waiverReason: string | null;
  waivedAt: string | null;
  waivedBy: string | null;
};
export type OperationsData = {
  calls: Contact[];
  rights: Work[];
  periods: {
    id: string;
    patient: string;
    starts: string;
    ends: string;
    sessions: number;
    version: number;
    actor: string;
    reason: string;
    recordedAt: string;
    communicatedAt: string;
  }[];
};
type Props = {
  b: Board;
  submit: Submit;
  openTab: (tab: string, offer?: string) => void;
};
const outcomes: Record<string, string> = {
  DELIVERED: "Comunicazione confermata",
  NO_ANSWER: "Nessuna risposta alla chiamata",
  NOT_CONTACTED: "Contatto non avvenuto",
  ARCHIVED: "Verifica conclusa a proposta chiusa",
};
const pending = (b: Board, id: string) => b.calls.find((c) => c.offerId === id && !c.outcome);
const needsCheck = (c: Contact, now: string) => !!c.flaggedAt || Date.parse(c.reviewAt) <= Date.parse(now);
const policy = (b: Board, version: number | null) => b.policies.find((p) => p.version === version);
const isDue = (b: Board, version: number | null, deadline: string) => {
  const minutes = policy(b, version)?.alertMinutes;
  return !!minutes && Date.parse(deadline) <= Date.parse(b.now) + minutes * 60000;
};

function Waiver({ right, offer, submit }: { right: Work; offer?: Message; submit: Submit }) {
  return (
    <details>
      <summary>Rinuncia al diritto</summary>
      <EditForm
        review={() => ({
          title: "Rinuncia definitiva",
          danger: true,
          accept: "Conferma rinuncia",
          cancel: "Mantieni diritto",
          message: right.patient + " · " + right.groupName + " del " + date(right.sessionDate) +
            ". Il diritto sarà chiuso senza altre proposte." + (offer ? " Il posto sarà liberato." : ""),
        })}
        onSubmit={(e) => submit(
          "/recovery-rights/" + right.id + "/waiver",
          { offerId: offer?.id ?? null, confirmed: new FormData(e.currentTarget).has("confirmed"),
            reason: new FormData(e.currentTarget).get("reason") },
          () => "Rinuncia registrata. Diritto chiuso.",
        )}
      >
        <fieldset>
          <label className="full">
            Evidenza della rinuncia
            <input name="reason" maxLength={300} required />
          </label>
          <label className="inline-check full">
            <input type="checkbox" required name="confirmed" />
            Il paziente rinuncia espressamente all’intero diritto, anche a eventuali alternative.
          </label>
          <FormActions submit="Registra rinuncia" danger />
        </fieldset>
      </EditForm>
    </details>
  );
}

function CallCard({ m, b, submit, openTab }: Props & { m: Message }) {
  const stamp = useStamp();
  const { leave } = useChanges();
  const phone = b.permissions.find((p) => p.patientId === m.patientId && p.channel === "PHONE");
  const history = b.calls.filter((c) => c.offerId === m.id);
  const call = pending(b, m.id);
  const closed = m.state !== "OPEN";
  const authorized = phone?.allowed && (!call || call.permissionVersion === phone.version);
  const blocked = m.delivery === "UNKNOWN" || b.rights.some((r) => r.id === m.rightId && r.underReview);
  const review = call && (closed || !authorized || needsCheck(call, b.now));
  const path = "/manual-contacts/" + call?.id + "/outcome";
  return (
    <article className="operation-card">
      <h4>{m.patient} · {m.groupName} · {stamp(m.startsAt)}</h4>
      <p>Proposta {m.id.slice(0, 8)} · {labels[m.state]} · {labels[m.delivery]} · Regole v{m.version}</p>
      {!authorized && <p>Permesso telefonico assente, revocato o modificato. Verifica i permessi.</p>}
      {blocked && <p>Verifica la consegna o la rettifica aperta prima di procedere.</p>}
      {call ? (
        <>
          <StatusLabel tone={review ? "warning" : "info"}>{review ? "Esito da verificare" : "In carico"}</StatusLabel>
          <p>{call.actor} · Presa in carico {stamp(call.startedAt)} · Verifica entro {stamp(call.reviewAt)}</p>
          <p>Controlla se la chiamata è già avvenuta prima di procedere. Non ripeterla in caso di dubbio.</p>
          {authorized && !closed && <p>Destinatario sintetico · <strong>{call.recipient}</strong></p>}
          {!call.flaggedAt && (
            <Button onClick={() => leave(() => void submit(path, { outcome: "UNCERTAIN" },
              () => "Contatto sospeso per verifica. Nessun nuovo invio."))}>
              Segnala esito incerto
            </Button>
          )}
          <EditForm
            key={call.id + String(closed)}
            review={(form) => ({
              title: "Conferma verifica",
              accept: "Conferma esito",
              cancel: "Torna alla telefonata",
              message: m.patient + " · " + outcomes[String(form.get("outcome"))] +
                (form.get("outcome") === "DELIVERED" ? ". Il termine decorre dalla conferma." : ". Nessuna consegna registrata."),
            })}
            onSubmit={(e) => {
              const form = new FormData(e.currentTarget);
              return submit(path, { outcome: form.get("outcome"), reason: form.get("reason") },
                () => "Esito registrato. Verifica la proposta per eventuali risposte.");
            }}
          >
            <fieldset>
              <label>
                Esito verificato
                <select required name="outcome" defaultValue="">
                  <option value="">Scegli un esito</option>
                  {closed ? <option value="ARCHIVED">{outcomes.ARCHIVED}</option> : (
                    <>
                      {authorized && !blocked && <option value="DELIVERED">{outcomes.DELIVERED}</option>}
                      <option value="NO_ANSWER">{outcomes.NO_ANSWER}</option>
                      <option value="NOT_CONTACTED">{outcomes.NOT_CONTACTED}</option>
                    </>
                  )}
                </select>
              </label>
              <label>Nota di verifica<input name="reason" maxLength={300} required /></label>
              <FormActions submit="Registra esito" />
            </fieldset>
          </EditForm>
        </>
      ) : (
        <div className="actions">
          {phone?.allowed && !blocked && (
            <Button variant="primary" onClick={() => leave(() => void submit("/communications/" + m.id + "/calls",
              { permissionVersion: phone.version, attempts: history.length },
              () => "Presa in carico registrata. Controlla il destinatario prima della simulazione."))}>
              Prendi in carico
            </Button>
          )}
          {!authorized && <Button onClick={() => openTab("contacts")}>Verifica permessi</Button>}
        </div>
      )}
      <Button onClick={() => openTab("messages", m.id)}>Apri proposta</Button>
    </article>
  );
}

function PhoneQueue(props: Props & { queue: Message[] }) {
  const { b, queue } = props;
  const stamp = useStamp();
  const history = b.calls.filter((c) => c.outcome);
  return (
    <div className="group-block">
      <h3>Coda telefonica</h3>
      <p>Solo simulazioni. Prendi in carico la proposta prima del contatto. Una chiamata senza risposta lascia il posto riservato e non avvia il termine.</p>
      {!queue.length && <p className="empty">Nessun contatto in coda. Attiva la coda in una versione delle regole per i nuovi diritti.</p>}
      {queue.map((m) => <CallCard key={m.id} m={m} {...props} />)}
      <details>
        <summary>Storico telefonate ({history.length})</summary>
        <ul>{history.map((c) => {
          const m = b.messages.find((x) => x.id === c.offerId);
          return <li key={c.id}>{m?.patient} · {c.offerId.slice(0, 8)} · {outcomes[c.outcome!]} · {c.reason} ·{" "}
            {c.actor} dal {stamp(c.startedAt)} · {c.flaggedAt && "Verifica richiesta il " + stamp(c.flaggedAt) + " · "}
            {c.resolvedBy} il {stamp(c.resolvedAt!)}</li>;
        })}</ul>
      </details>
    </div>
  );
}

export function OperationsPane(props: Props & { tab: string; csrf: string }) {
  const { b, submit, openTab, tab } = props;
  const stamp = useStamp();
  const queue = b.messages.filter((m) => pending(b, m.id) ||
    (m.state === "OPEN" && m.delivery !== "DELIVERED" && policy(b, m.version)?.manualReviewMinutes))
    .sort((a, z) => Number(!!pending(b, z.id)) - Number(!!pending(b, a.id)) || Date.parse(a.startsAt) - Date.parse(z.startsAt));
  if (tab === "calls") return <PhoneQueue {...props} queue={queue} />;
  if (tab === "periods") return <ProlongedAbsences {...props} />;
  const reviews = b.inbox.filter((i) => i.state === "REVIEW").length;
  const active = b.rights.filter((r) => r.state !== "WAIVED");
  const waived = b.rights.filter((r) => r.state === "WAIVED");
  const open = b.messages.filter((m) => m.state === "OPEN");
  const attention = open.filter((m) => ["FAILED", "UNKNOWN"].includes(m.delivery));
  const interrupted = b.calls.filter((c) => {
    if (c.outcome) return false;
    const message = open.find((m) => m.id === c.offerId);
    const permission = b.permissions.find((p) => p.patientId === message?.patientId && p.channel === "PHONE");
    return needsCheck(c, b.now) || !permission?.allowed || permission.version !== c.permissionVersion;
  });
  const due = open.filter((m) => m.deadline && isDue(b, m.version, m.deadline));
  return (
    <div className="group-block">
      <h3>Quadro operativo</h3>
      <p>Situazione al {stamp(b.now)} · Usa Aggiorna per rileggere i dati del centro.</p>
      <div className="operation-counts">
        <span><strong>{active.filter((r) => r.state === "WAITING").length}</strong>In attesa FIFO</span>
        <span><strong>{queue.length}</strong>In coda telefonica</span>
        <span><strong>{due.length}</strong>Risposte in scadenza</span>
        <span><strong>{reviews + attention.length + interrupted.length}</strong>Comunicazioni da verificare</span>
      </div>
      <div className="actions">
        <Button onClick={() => openTab("calls")}>Apri coda telefonica</Button>
        <Button onClick={() => openTab("messages")}>Risposte da verificare ({reviews})</Button>
      </div>
      {interrupted.length > 0 && <p className="feedback warning">Telefonate da riconciliare in coda · {interrupted.length}</p>}
      <h4>Diritti aperti in ordine di priorità</h4>
      {!active.length && <p className="empty">Nessun diritto aperto.</p>}
      {active.map((r) => {
        const m = open.find((x) => x.rightId === r.id);
        const call = m && pending(b, m.id);
        return (
          <article className="operation-card" key={r.id}>
            <h4>{r.patient} · {r.groupName} del {date(r.sessionDate)}</h4>
            <StatusLabel tone={r.underReview || r.state === "TO_RECONCILE" ? "warning" : "neutral"}>{labels[r.state]}</StatusLabel>
            {r.underReview && <p>Rettifica da verificare in Gestione quotidiana.</p>}
            {isDue(b, r.version, r.expiresAt) && <p className="feedback warning">Diritto in scadenza · {stamp(r.expiresAt)}</p>}
            {m && (
              <>
                <p>{m.groupName} · {stamp(m.startsAt)} ·{" "}
                  {attention.includes(m) ? <StatusLabel tone="warning">{labels[m.delivery]}</StatusLabel> : labels[m.delivery]}
                  {call && " · Telefonata da completare"}</p>
                {m.deadline && <p className={due.includes(m) ? "feedback warning" : ""}>Termine di risposta · {stamp(m.deadline)}</p>}
                <Button onClick={() => openTab("messages", m.id)}>Apri proposta</Button>
              </>
            )}
            {policy(b, r.version)?.allowWaiver && !r.underReview && !call && !m?.reply &&
              (r.state === "WAITING" || (r.state === "OFFERED" && m)) &&
              <Waiver right={r} offer={m} submit={submit} />}
          </article>
        );
      })}
      <details>
        <summary>Rinunce registrate ({waived.length})</summary>
        <ul>{waived.map((r) => <li key={r.id}>{r.patient} · {r.groupName} del {date(r.sessionDate)} · {r.waiverReason} ·{" "}
          {r.waivedBy} · {stamp(r.waivedAt!)}</li>)}</ul>
      </details>
    </div>
  );
}
