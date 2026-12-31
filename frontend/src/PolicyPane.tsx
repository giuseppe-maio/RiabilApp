import { useEffect, useRef } from "react";
import { useStamp } from "./Organization";
import { date } from "./format";
import { useChanges, EditForm, FormActions } from "./ui/Changes";
import { failureMessage, readResponse } from "./http";
import { Feedback } from "./ui/Feedback";
import { useState } from "react";
import type { FormEvent } from "react";
import type { Submit } from "./useCommand";

export type Policy = {
  id: string;
  version: number;
  effectiveFrom: string;
  capacityLimit: number;
  dailyLimit: number | null;
  weeklyLimit: number | null;
  weeklyRecoveryLimit: number | null;
  excludeRegularDays: boolean;
  manualReviewMinutes: number | null;
  prolongedMinDays: number | null;
  allowWaiver: boolean;
  alertMinutes: number | null;
  responseMinutes: number;
  quietFrom: string | null;
  quietUntil: string | null;
  reason: string;
  actor: string;
  publishedAt: string | null;
  publishedBy: string | null;
};
type Preview = {
  version: number;
  capacity: number;
  timing: { clockStartsAt: string; deadline: string; limit: string };
};
const field = (f: FormData, n: string) => String(f.get(n) ?? "").trim();
function scenarioTime(iso: string) {
  const d = new Date(iso);
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function Simulation({ policy, csrf, now }: { policy: Policy; csrf: string; now: string }) {
  const stamp = useStamp();
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  const [preview, setPreview] = useState<Preview | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function simulate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const iso = (n: string) => new Date(field(f, n)).toISOString();
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    setPreview(null);
    setError("");
    try {
      const r = await fetch("/api/v1/rules/" + policy.id + "/simulate", {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-TOKEN": csrf },
        body: JSON.stringify({
          deliveredAt: iso("delivered"),
          startsAt: iso("start"),
          expiresAt: iso("end"),
          groupCapacity: Number(f.get("capacity")),
        }),
      });
      const data = await readResponse<Preview>(r, "Simulazione non riuscita.");
      if (!controller.signal.aborted) setPreview(data);
    } catch (ex) {
      if (!controller.signal.aborted) setError(failureMessage(ex, "Simulazione non riuscita."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="booking-form" onSubmit={simulate} onChange={() => setPreview(null)}>
      <h4>Prova la versione {policy.version}</h4>
      <fieldset disabled={busy}>
        <label>
          Consegna di prova (ora del dispositivo)
          <input type="datetime-local" name="delivered" defaultValue={scenarioTime(now)} required />
        </label>
        <label>
          Inizio seduta di prova (ora del dispositivo)
          <input type="datetime-local" name="start" required />
        </label>
        <label>
          Fine abbonamento di prova (ora del dispositivo)
          <input type="datetime-local" name="end" required />
        </label>
        <label>
          Posti previsti dal gruppo
          <input type="number" min="1" step="1" name="capacity" required />
        </label>
        <div className="actions full">
          <button>Simula regole</button>
        </div>
      </fieldset>
      <Feedback error={error} />
      {preview && (
        <p role="status">
          Posti applicabili {preview.capacity} · Decorrenza del conteggio {stamp(preview.timing.clockStartsAt)} ·
          Termine {stamp(preview.timing.deadline)} ·{" "}
          {
            {
              SUBSCRIPTION_END: "Fine abbonamento",
              SESSION_START: "Inizio seduta",
              RESPONSE_WINDOW: "Finestra di risposta",
            }[preview.timing.limit]
          }
        </p>
      )}
    </form>
  );
}

export function PolicyPane({
  policies,
  submit,
  csrf,
  now,
}: {
  policies: Policy[];
  submit: Submit;
  csrf: string;
  now: string;
}) {
  const stamp = useStamp(),
    { leave, confirm } = useChanges();
  const [seed, setSeed] = useState<Policy | null>(null);
  const [editing, setEditing] = useState(false),
    [selected, setSelected] = useState("");
  const policy = policies.find((p) => p.id === selected) ?? policies[0];
  function draft(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return submit(
      "/rules/drafts",
      {
        effectiveFrom: field(f, "day"),
        capacityLimit: Number(f.get("capacity")),
        responseMinutes: Number(f.get("minutes")),
        dailyLimit: field(f, "dailyLimit") ? Number(f.get("dailyLimit")) : null,
        weeklyLimit: field(f, "weeklyLimit") ? Number(f.get("weeklyLimit")) : null,
        weeklyRecoveryLimit: field(f, "weeklyRecoveryLimit") ? Number(f.get("weeklyRecoveryLimit")) : null,
        excludeRegularDays: f.has("excludeRegularDays"),
        manualReviewMinutes: Number(f.get("manualReviewMinutes")) || null,
        prolongedMinDays: Number(f.get("prolongedMinDays")) || null,
        allowWaiver: f.has("allowWaiver"),
        alertMinutes: Number(f.get("alertMinutes")) || null,
        quietFrom: field(f, "quietFrom") || null,
        quietUntil: field(f, "quietUntil") || null,
        reason: field(f, "reason"),
      },
      (r) => {
        setEditing(false);
        setSelected(r.id);
        return "Bozza salvata.";
      },
    );
  }
  return (
    <div className="group-block">
      <div className="agenda-head">
        <h3>Regole della posturale</h3>
        {!editing && (
          <button
            onClick={() => {
              setSeed(null);
              setEditing(true);
            }}
          >
            Nuova bozza
          </button>
        )}
      </div>
      <p>
        La capienza limita le sedute ancora da generare. Ogni nuovo diritto conserva la versione in vigore alla
        registrazione dell’assenza.
      </p>
      {editing && (
        <EditForm onSubmit={draft}>
          <h4>{seed ? "Copia dalla versione " + seed.version : "Nuova bozza"}</h4>
          <fieldset>
            <label>
              Decorrenza
              <input type="date" name="day" required />
            </label>
            <label>
              Limite di posti per seduta
              <input name="capacity" type="number" min="1" step="1" defaultValue={seed?.capacityLimit} required />
            </label>
            <label>
              Minuti dalla consegna confermata
              <input
                name="minutes"
                type="number"
                defaultValue={seed?.responseMinutes}
                min="1"
                max="2147483647"
                step="1"
                required
              />
            </label>
            <label>
              Inizio fascia serale (facoltativo)
              <input name="quietFrom" type="time" defaultValue={seed?.quietFrom?.slice(0, 5) ?? ""} />
            </label>
            <label>
              Riapertura mattutina
              <input name="quietUntil" type="time" defaultValue={seed?.quietUntil?.slice(0, 5) ?? ""} />
            </label>
            <p className="full">
              Se indichi la fascia, una consegna al suo interno fa partire il conteggio alla riapertura. Seduta e fine
              abbonamento limitano sempre il termine.
            </p>
          </fieldset>
          <fieldset>
            <legend>Frequenza per paziente nei recuperi</legend>
            <p className="full">
              Lascia vuoti i limiti da disattivare. Si contano le sedute di gruppo frequentate, prenotate e con
              posto riservato. La settimana va da lunedì a domenica.
            </p>
            <label>
              Sedute massime al giorno
              <input name="dailyLimit" type="number" min="1" max="2147483647" defaultValue={seed?.dailyLimit ?? ""} />
            </label>
            <label>
              Sedute massime a settimana
              <input name="weeklyLimit" type="number" min="1" max="2147483647" defaultValue={seed?.weeklyLimit ?? ""} />
            </label>
            <label>
              Recuperi massimi a settimana
              <input name="weeklyRecoveryLimit" type="number" min="1" max="2147483647" defaultValue={seed?.weeklyRecoveryLimit ?? ""} />
            </label>
            <label className="inline-check full">
              <input type="checkbox" name="excludeRegularDays" defaultChecked={seed?.excludeRegularDays ?? false} />
              Escludi i giorni abituali del gruppo di origine
            </label>
          </fieldset>
          <fieldset>
            <legend>Gestione operativa dei recuperi</legend>
            <p className="full">
              Lascia vuoti i campi per disattivarli. I minuti di verifica segnalano una telefonata interrotta,
              senza riaprirla né cambiare il termine di risposta.
            </p>
            <label>
              Coda telefonica · minuti prima della verifica
              <input name="manualReviewMinutes" type="number" min="1" max="10080" defaultValue={seed?.manualReviewMinutes ?? ""} />
            </label>
            <label>
              Avviso di scadenza · minuti di anticipo
              <input name="alertMinutes" type="number" min="1" max="10080" defaultValue={seed?.alertMinutes ?? ""} />
            </label>
            <label>
              Assenza prolungata · giorni minimi
              <input name="prolongedMinDays" type="number" min="1" max="366" defaultValue={seed?.prolongedMinDays ?? ""} />
            </label>
            <label className="inline-check full">
              <input type="checkbox" name="allowWaiver" defaultChecked={seed?.allowWaiver ?? false} />
              Consenti la rinuncia esplicita al diritto
            </label>
          </fieldset>
          <fieldset>
            <label className="full">
              Motivo della versione
              <input name="reason" maxLength={300} required />
            </label>
          </fieldset>
          <FormActions submit="Salva bozza" cancel={() => setEditing(false)} cancelText="Chiudi bozza" />
        </EditForm>
      )}
      {!editing &&
        (policy ? (
          <>
            <label className="session-select">
              Versione
              <select value={policy.id} onChange={(e) => setSelected(e.target.value)}>
                {policies.map((p) => (
                  <option value={p.id} key={p.id}>
                    v{p.version} · {p.publishedAt ? "Pubblicata" : "Bozza"} · {p.effectiveFrom}
                  </option>
                ))}
              </select>
            </label>
            <p>
              <strong>
                {policy.capacityLimit} posti al massimo · {policy.responseMinutes} minuti dalla consegna
              </strong>
            </p>
            <p>
              {policy.quietFrom
                ? "Fascia serale " + policy.quietFrom.slice(0, 5) + "–" + policy.quietUntil?.slice(0, 5)
                : "Conteggio continuo"}{" "}
              · {policy.reason} · {policy.actor}
            </p>
            <p>
              Limiti per paziente · Sedute al giorno {policy.dailyLimit ?? "senza limite"} · Sedute a settimana{" "}
              {policy.weeklyLimit ?? "senza limite"} · Recuperi a settimana {policy.weeklyRecoveryLimit ?? "senza limite"} ·{" "}
              Giorni del gruppo {policy.excludeRegularDays ? "esclusi" : "ammessi"}
            </p>
            <p>
              Verifica telefonate {policy.manualReviewMinutes ? "dopo " + policy.manualReviewMinutes + " min" : "disattivata"} ·{" "}
              Avviso {policy.alertMinutes ? policy.alertMinutes + " min prima" : "disattivato"} ·{" "}
              Assenza prolungata {policy.prolongedMinDays ? "da " + policy.prolongedMinDays + " giorni" : "disattivata"} ·{" "}
              Rinuncia {policy.allowWaiver ? "consentita" : "disattivata"}
            </p>
            {policy.publishedAt ? (
              <p>
                Pubblicata da {policy.publishedBy} il {stamp(policy.publishedAt)} · Decorrenza{" "}
                {date(policy.effectiveFrom)}
              </p>
            ) : (
              <button
                className="secondary"
                onClick={() =>
                  leave(() =>
                    confirm(
                      {
                        title: "Pubblica versione demo",
                        message:
                          "Versione " +
                          policy.version +
                          " dal " +
                          date(policy.effectiveFrom) +
                          " · " +
                          policy.capacityLimit +
                          " posti al massimo · " +
                          policy.responseMinutes +
                          " minuti. La nuova regola interesserà le sedute da generare e i nuovi diritti. Quelli esistenti conservano la versione precedente.",
                        accept: "Conferma pubblicazione",
                        cancel: "Mantieni bozza",
                      },
                      () =>
                        void submit("/rules/" + policy.id + "/publish", {}, () => "Versione pubblicata per la demo."),
                    ),
                  )
                }
              >
                Pubblica versione demo
              </button>
            )}
            {!editing && (
              <button
                className="secondary"
                onClick={() => {
                  setSeed(policy);
                  setEditing(true);
                }}
              >
                Copia in una nuova bozza
              </button>
            )}
            <Simulation key={policy.id} policy={policy} csrf={csrf} now={now} />
          </>
        ) : (
          <p className="empty">
            Nessuna versione configurata. I diritti precedenti usano il termine indicato per la singola prova.
          </p>
        ))}
    </div>
  );
}
