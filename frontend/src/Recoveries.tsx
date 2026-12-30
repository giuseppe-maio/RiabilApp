import { date } from "./format";
import { useStamp } from "./Organization";
import { useQueryData } from "./useQueryData";
import { readResponse } from "./http";
import { Feedback, QueryState } from "./ui/Feedback";
import { StatusLabel, Button } from "./ui/Controls";
import { EditForm, FormActions, useChanges } from "./ui/Changes";
import { availabilityData, AvailabilityFields } from "./Availability";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Month } from "./Groups";
import type { Submit } from "./useCommand";

type Right = {
  policyVersion: number | null;
  id: string;
  originId: string;
  patient: string;
  groupName: string;
  sessionDate: string;
  priorityAt: string;
  communicatedAt: string;
  expiresAt: string;
  availableFrom: string | null;
  availabilityQuality: string | null;
  unavailableFrom: string | null;
  unavailableThrough: string | null;
  endQuality: string | null;
  state: string;
  reason: string | null;
};
type Offer = {
  policyVersion: number | null;
  deliveryChannel: string | null;
  id: string;
  rightId: string;
  groupName: string;
  startsAt: string;
  endsAt: string;
  state: string;
  delivery: string;
  deadline: string | null;
  replyToken: string;
  reply: string | null;
  receivedAt: string | null;
  attempt: number | null;
  sequenceNo: number;
  responseMinutes: number;
  participationStatus: string;
};
type Board = { now: string; simulated: boolean; rights: Right[]; offers: Offer[] };

export const labels: Record<string, string> = {
  WITHDRAWN: "Ritirato per rettifica",
  TO_RECONCILE: "Da riconciliare per annullamento del centro",
  CENTER_CANCELLED: "Seduta annullata dal centro",
  WAITING: "In attesa",
  OFFERED: "Proposta aperta",
  BOOKED: "Recupero prenotato",
  SATISFIED: "Recupero svolto",
  FORFEITED: "Diritto decaduto",
  NO_RESPONSE: "Mancata risposta",
  SUBSCRIPTION_END: "Fine abbonamento",
  LAST_RECOVERY_MISSED: "Ultimo recupero mancato",
  PENDING: "In attesa di consegna",
  DELIVERED: "Consegnata",
  UNKNOWN: "Consegna incerta",
  FAILED: "Consegna fallita",
  OPEN: "Aperta",
  ACCEPTED: "Accettata",
  DECLINED: "Rifiutata",
  NO_RESPONSE_TIMEOUT: "Scaduta senza risposta",
  SESSION_STARTED: "Seduta iniziata",
  INCOMPATIBLE: "Disponibilità da verificare",
  PRESENT: "Presente",
  ABSENT: "Assente",
  RELEASED: "Posto liberato",
};
export const matchReason: Record<string, string> = {
  SELECTED: "Primo diritto idoneo in FIFO",
  FIFO_WAIT: "Precede un altro diritto idoneo",
  ELIGIBLE: "Idoneo",
  FULL: "Posti esauriti",
  SESSION_UNAVAILABLE: "Seduta indisponibile",
  SUBSCRIPTION_PERIOD: "Fuori abbonamento",
  INCOMPATIBLE_SESSION: "Seduta incompatibile",
  CHECK_AVAILABILITY: "Disponibilità da verificare",
  RESOURCES: "Risorse indisponibili",
  UNDER_REVIEW: "Rettifica in verifica",
  PATIENT_BUSY: "Paziente già impegnato",
  ALREADY_PROPOSED: "Seduta già proposta",
};

function inputTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function NoticeForm({ id, submit, close }: { id: string; submit: Submit; close: () => void }) {
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return submit(
      "/participations/" + id + "/personal-absence",
      {
        communicatedAt: new Date(String(f.get("at"))).toISOString(),
        ...availabilityData(f),
      },
      (r) => {
        close();
        return r.affected ? "Assenza comunicata. Diritto registrato." : "Assenza già comunicata.";
      },
    );
  }
  return (
    <EditForm onSubmit={save}>
      <fieldset>
        <label>
          Comunicata il (ora del dispositivo)
          <input type="datetime-local" name="at" defaultValue={inputTime(new Date())} required />
        </label>
        <AvailabilityFields />
      </fieldset>
      <FormActions submit="Conferma comunicazione" cancel={close} />
    </EditForm>
  );
}

function RightAvailability({ right, submit }: { right: Right; submit: Submit }) {
  const [edit, setEdit] = useState(false);
  if (!edit)
    return (
      <button className="secondary" onClick={() => setEdit(true)}>
        Aggiorna disponibilità
      </button>
    );
  return (
    <EditForm
      onSubmit={(e) => {
        e.preventDefault();
        return submit(
          "/recovery-rights/" + right.id + "/availability",
          availabilityData(new FormData(e.currentTarget)),
          () => {
            setEdit(false);
            return "Disponibilità aggiornata.";
          },
        );
      }}
    >
      <fieldset>
        <AvailabilityFields right={right} />
      </fieldset>
      <FormActions submit="Salva disponibilità" cancel={() => setEdit(false)} />
    </EditForm>
  );
}

function OfferCard({ offer: o, patient, now, submit }: { offer: Offer; patient: string; now: string; submit: Submit }) {
  const stamp = useStamp();
  const { leave } = useChanges();
  const [defer, setDefer] = useState(false);
  const expired = !!o.deadline && Date.parse(now) >= Date.parse(o.deadline);
  const base = "/recovery-offers/" + o.id;
  function advance(to: string) {
    leave(() => void submit("/recovery-simulator/advance", { to }, () => "Orologio dei recuperi avanzato."));
  }
  function respond(decision: string) {
    void submit(base + "/response", { token: o.replyToken, decision, defer }, (r) =>
      r.affected ? "Risposta acquisita. Consulta l’esito della proposta." : "Proposta già gestita.",
    );
  }
  return (
    <li>
      <div className="recovery-card">
        <h4>
          {patient} · Proposta {o.sequenceNo}
        </h4>
        <p>
          {o.groupName} · {stamp(o.startsAt)} · <strong>{labels[o.state]}</strong> ·{" "}
          {o.policyVersion ? "Regole v" + o.policyVersion : "Termine di prova individuale"}
        </p>
        {expired && o.state === "OPEN" && <p>Termine raggiunto. Verifica le risposte e le scadenze.</p>}
        <p>
          <StatusLabel
            tone={
              o.delivery === "FAILED"
                ? "error"
                : o.delivery === "UNKNOWN"
                  ? "warning"
                  : o.delivery === "DELIVERED"
                    ? "success"
                    : "neutral"
            }
          >
            {labels[o.delivery]}
          </StatusLabel>{" "}
          ·{" "}
          {o.deadline
            ? "Termine " + stamp(o.deadline)
            : "Finestra di prova " + o.responseMinutes + " min dalla consegna"}
        </p>
        {o.deliveryChannel === "PHONE" && o.state === "OPEN" && (
          <p>Registra la risposta telefonica in Regole e comunicazioni.</p>
        )}
        {o.receivedAt && (
          <p>
            {o.reply === "ACCEPT" ? "Accettazione" : "Rifiuto"} ricevuto il {stamp(o.receivedAt)}.
          </p>
        )}
        {o.state === "OPEN" && o.delivery !== "DELIVERED" && (
          <div className="actions">
            {[
              ["DELIVERED", "Simula consegna"],
              ["FAILED", "Consegna fallita"],
              ["UNKNOWN", "Consegna incerta"],
            ].map(([outcome, title]) => (
              <button
                key={outcome}
                className={outcome === "DELIVERED" ? undefined : "secondary"}
                onClick={() =>
                  leave(() => void submit(base + "/delivery", { outcome }, () => "Esito di consegna registrato."))
                }
              >
                {title}
              </button>
            ))}
          </div>
        )}
        {o.state === "OPEN" && o.deadline && (
          <>
            {!expired && !o.reply && o.deliveryChannel !== "PHONE" && (
              <>
                <label className="inline-check">
                  <input type="checkbox" checked={defer} onChange={(e) => setDefer(e.target.checked)} />
                  Elabora la risposta in seguito
                </label>
                <div className="actions">
                  <button onClick={() => leave(() => respond("ACCEPT"))}>Simula accettazione</button>
                  <button className="secondary" onClick={() => leave(() => respond("DECLINE"))}>
                    Simula rifiuto
                  </button>
                </div>
              </>
            )}
            {Date.parse(now) < Date.parse(o.deadline) && (
              <button className="secondary" onClick={() => advance(o.deadline!)}>
                Avanza al termine della proposta
              </button>
            )}
          </>
        )}
        {o.state === "ACCEPTED" && (
          <p>
            Tentativo {o.attempt} di 2 · {labels[o.participationStatus] ?? "In programma"}
          </p>
        )}
        {o.state === "ACCEPTED" && o.participationStatus === "EXPECTED" && (
          <div className="actions">
            {Date.parse(now) < Date.parse(o.endsAt) ? (
              <button className="secondary" onClick={() => advance(o.endsAt)}>
                Avanza a fine seduta
              </button>
            ) : (
              [
                ["PRESENT", "Segna recupero svolto"],
                ["ABSENT", "Segna recupero mancato"],
              ].map(([status, title]) => (
                <button
                  key={status}
                  className={status === "ABSENT" ? "secondary" : undefined}
                  onClick={() =>
                    leave(() => void submit(base + "/attendance", { status }, () => "Esito del recupero registrato."))
                  }
                >
                  {title}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function RecoveryPanel({ data, revision, submit }: { data: Month; revision: number; submit: Submit }) {
  const [board, setBoard] = useState<Board | null>(null);
  const stamp = useStamp();
  const { leave } = useChanges();
  const [candidate, select] = useState("");
  const [simulation, simulate] = useState({ id: "", revision: 0 });
  const result = useQueryData<{ patient: string; reason: string; version: number | null }[]>(
    simulation.id ? "/api/v1/rules/match-preview?sessionId=" + encodeURIComponent(simulation.id) : null,
    simulation.revision,
    "Anteprima non disponibile.",
  );
  const preview = result?.data;
  const [error, setError] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch("/api/v1/recoveries", { cache: "no-store", signal: ctrl.signal });
        const value = await readResponse<Board>(response, "Recuperi non disponibili.");
        if (active) {
          setBoard(value);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      }
      if (active) timer = setTimeout(load, 4000);
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [revision]);
  if (!board)
    return (
      <p role={error ? "alert" : "status"}>{error ? "Impossibile leggere i recuperi." : "Caricamento recuperi…"}</p>
    );
  const candidates = data.sessions.filter(
    (s) => !s.cancelled && s.occupied < s.capacity && Date.parse(s.startsAt) > Date.parse(board.now),
  );
  const waiting = board.rights.filter((r) => r.state === "WAITING");
  const current = candidates.find((s) => s.id === candidate);
  function propose(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!current || error) return Promise.resolve(false);
    return submit(
      "/recovery-match-runs",
      { sessionId: f.get("session"), responseMinutes: f.get("minutes") ? Number(f.get("minutes")) : null },
      (r) =>
        r.affected ? "Posto riservato. La proposta è nel simulatore." : "Nessun diritto compatibile per la seduta.",
    );
  }
  function rightRow(r: Right) {
    return (
      <li key={r.id}>
        <div>
          <strong>{r.patient}</strong> · {labels[r.state]}
          <p>
            {r.groupName} · Seduta del {date(r.sessionDate)} · Priorità {stamp(r.priorityAt)}
          </p>
          <p>
            {r.policyVersion ? "Regole v" + r.policyVersion : "Regole precedenti alla pubblicazione"} · Comunicata il{" "}
            {stamp(r.communicatedAt)} · Fine abbonamento {stamp(r.expiresAt)}
          </p>
          {r.reason && <p>{labels[r.reason]}</p>}
          {r.availableFrom && (
            <p>
              Prima disponibilità {date(r.availableFrom)} ·{" "}
              {r.availabilityQuality === "CERTAIN" ? "Certa" : "Stimata, da verificare"}
            </p>
          )}
          {r.unavailableFrom && (
            <p>
              Indisponibile dal {date(r.unavailableFrom)}
              {r.unavailableThrough ? " al " + date(r.unavailableThrough) : ""} ·{" "}
              {r.unavailableThrough
                ? r.endQuality === "CERTAIN"
                  ? "Fine certa"
                  : "Fine stimata, da verificare"
                : "Fine da definire"}
            </p>
          )}
          {(r.state === "WAITING" || r.state === "OFFERED") && <RightAvailability right={r} submit={submit} />}
        </div>
      </li>
    );
  }
  return (
    <div className="recovery-panel">
      <Feedback
        error={error ? "Aggiornamento dei recuperi non riuscito. In attesa della prossima lettura." : undefined}
      />
      <h3>Coda FIFO</h3>
      {waiting.length ? <ol className="recovery-queue">{waiting.map(rightRow)}</ol> : <p>Nessun diritto in attesa.</p>}
      <h3>Proponi un posto</h3>
      {candidates.length || candidate ? (
        <EditForm onSubmit={propose}>
          <fieldset>
            <label>
              Seduta candidata
              <select
                name="session"
                value={candidate}
                onChange={(e) => {
                  select(e.target.value);
                  simulate({ id: "", revision: 0 });
                }}
                required
              >
                <option value="">Scegli una seduta</option>
                {!current && candidate && (
                  <option value={candidate} disabled>
                    Seduta non più disponibile
                  </option>
                )}
                {candidates.map((s) => (
                  <option key={s.id} value={s.id}>
                    {data.schedules.find((g) => g.id === s.scheduleId)?.name} · {date(s.sessionDate)} ·{" "}
                    {s.starts.slice(0, 5)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Termine di prova dalla consegna (minuti)
              <input
                type="number"
                name="minutes"
                min="1"
                max="2147483647"
                step="1"
                required={waiting.some((r) => !r.policyVersion) && !waiting.some((r) => r.policyVersion)}
              />
            </label>
            <p className="full">
              Per i diritti con regole pubblicate il centro applica i minuti della versione. Per i precedenti indica il
              termine di prova.
            </p>
          </fieldset>
          <FormActions submit="Cerca il primo diritto idoneo" disabled={!current || error || !waiting.length}>
            <Button
              icon="search"
              disabled={!current || error}
              onClick={() => simulate({ id: candidate, revision: simulation.revision + 1 })}
            >
              Simula abbinamento FIFO
            </Button>
          </FormActions>
        </EditForm>
      ) : (
        <p>Nessuna seduta disponibile nel mese selezionato.</p>
      )}
      {simulation.id && current && (
        <QueryState error={result?.error} loading={!result ? "Simulazione in corso…" : undefined} />
      )}
      {!waiting.length && <p>Per riservare un posto deve esserci un diritto in attesa.</p>}
      {preview && current && (
        <div className="panel">
          <h4>Anteprima FIFO</h4>
          <p>Simulazione senza riserva del posto. Il sistema ricontrollerà la coda all’invio.</p>
          {preview.length === 0 ? (
            <p>Nessun diritto in attesa.</p>
          ) : (
            <ol>
              {preview.map((c, i) => (
                <li key={i}>
                  {c.patient} · {matchReason[c.reason]}
                  {c.version ? " · Regole v" + c.version : ""}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      <h3>Simulatore delle comunicazioni</h3>
      <p className="feedback warning">
        Ora dei recuperi {stamp(board.now)} · {board.simulated ? "orologio di prova fermo" : "tempo reale"}. Avanzare
        l’orologio aggiorna tutti i recuperi del centro.
      </p>
      <details>
        <summary>Orologio del simulatore</summary>
        <EditForm
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            return submit(
              "/recovery-simulator/advance",
              { to: new Date(String(f.get("clock"))).toISOString() },
              () => "Orologio dei recuperi avanzato.",
            );
          }}
        >
          <fieldset>
            <label>
              Avanza fino al (ora del dispositivo)
              <input type="datetime-local" required name="clock" min={inputTime(new Date(board.now))} />
            </label>
          </fieldset>
          <FormActions submit="Avanza l’orologio" />
        </EditForm>
        {board.simulated &&
          (board.rights.some((r) => ["WAITING", "OFFERED", "BOOKED", "TO_RECONCILE"].includes(r.state)) ? (
            <p>Puoi riprendere il tempo reale dopo aver concluso tutti i diritti aperti.</p>
          ) : (
            <button
              className="secondary"
              onClick={() =>
                leave(() => void submit("/recovery-simulator/realtime", {}, () => "Tempo reale ripristinato."))
              }
            >
              Riprendi tempo reale
            </button>
          ))}
      </details>
      <button
        className="secondary"
        onClick={() =>
          leave(() => void submit("/recovery-simulator/process", {}, () => "Risposte e scadenze elaborate."))
        }
      >
        Elabora risposte e scadenze
      </button>
      {board.offers.length ? (
        <ul className="visits">
          {board.offers.map((o) => (
            <OfferCard
              key={o.id}
              offer={o}
              now={board.now}
              patient={board.rights.find((r) => r.id === o.rightId)?.patient ?? ""}
              submit={submit}
            />
          ))}
        </ul>
      ) : (
        <p>Nessuna proposta registrata.</p>
      )}
      {board.rights.some((r) => r.state !== "WAITING") && (
        <>
          <h3>Diritti assegnati e conclusi</h3>
          <ul className="visits">{board.rights.filter((r) => r.state !== "WAITING").map(rightRow)}</ul>
        </>
      )}
    </div>
  );
}
