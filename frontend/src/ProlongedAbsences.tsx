import { useState } from "react";
import type { Board } from "./RulesDesk";
import type { Submit } from "./useCommand";
import { useStamp, useTimezone } from "./Organization";
import { optionLabel } from "./agendaData";
import { failureMessage, readResponse } from "./http";
import { date } from "./format";
import { EditForm, FormActions } from "./ui/Changes";
import { Feedback } from "./ui/Feedback";

type Preview = {
  policyId: string;
  version: number;
  sessions: { id: string; groupName: string; startsAt: string }[];
};

export function ProlongedAbsences({ b, submit, csrf }: { b: Board; submit: Submit; csrf: string }) {
  const stamp = useStamp();
  const zone = useTimezone();
  const now = new Date(b.now);
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(now);
  const localTime = new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const current = b.policies.filter((p) => p.publishedAt && p.effectiveFrom <= day)
    .sort((a, z) => z.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [revision, reset] = useState(0);
  return (
    <div className="group-block">
      <h3>Assenze prolungate</h3>
      {current?.prolongedMinDays ? (
        <>
          <p>Regole v{current.version} · Almeno {current.prolongedMinDays} giorni, estremi inclusi.
            La registrazione libera i posti ordinari in programma e blocca i recuperi nel periodo.
            Restano invariati scadenze degli abbonamenti e importi.</p>
          <EditForm
            key={revision}
            review={(form) => preview ? {
              title: "Conferma assenza prolungata",
              message: b.patients.find((p) => p.id === form.get("patientId"))?.name + " · " +
                preview.sessions.length + " sedute. Saranno liberati i posti indicati e registrate le assenze.",
              accept: "Conferma assenze",
              cancel: "Torna al periodo",
              danger: true,
            } : undefined}
            onSubmit={async (e) => {
              const form = new FormData(e.currentTarget);
              const input = {
                patientId: form.get("patientId"), starts: form.get("starts"), ends: form.get("ends"),
                communicatedAt: new Date(String(form.get("communicatedAt"))).toISOString(), reason: form.get("reason"),
              };
              setError("");
              if (!preview) {
                try {
                  const response = await fetch("/api/v1/prolonged-absences/preview", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "X-CSRF-TOKEN": csrf },
                    body: JSON.stringify(input),
                  });
                  setPreview(await readResponse<Preview>(response, "Anteprima non disponibile."));
                } catch (ex) {
                  setError(failureMessage(ex, "Anteprima non disponibile."));
                }
                return false;
              }
              const ok = await submit("/prolonged-absences", {
                ...input, policyId: preview.policyId, origins: preview.sessions.map((s) => s.id),
              }, (r) => "Assenza prolungata registrata. Sedute aggiornate: " + r.affected + ".");
              setPreview(undefined);
              if (ok) reset((v) => v + 1);
              return ok;
            }}
          >
            <fieldset onChange={() => { setPreview(undefined); setError(""); }}>
              <label>
                Paziente
                <select name="patientId" required defaultValue="">
                  <option value="">Scegli il paziente</option>
                  {b.patients.map((p) => <option key={p.id} value={p.id}>{optionLabel(p, b.patients)}</option>)}
                </select>
              </label>
              <label>Dal giorno<input name="starts" type="date" required /></label>
              <label>Al giorno<input name="ends" type="date" required /></label>
              <label>
                Comunicazione (ora del dispositivo)
                <input name="communicatedAt" type="datetime-local" required defaultValue={localTime} />
              </label>
              <label className="full">Motivo della registrazione (senza dettagli clinici)
                <input name="reason" maxLength={300} required />
              </label>
            </fieldset>
            <Feedback error={error} />
            {preview && (
              <div className="full" role="status">
                <h4>Sedute interessate ({preview.sessions.length})</h4>
                <ol>{preview.sessions.map((s) => <li key={s.id}>{s.groupName} · {stamp(s.startsAt)}</li>)}</ol>
                <p>Un diritto per ogni assenza con priorità dalla comunicazione. I diritti già scaduti restano chiusi.</p>
              </div>
            )}
            <FormActions submit={preview ? "Registra periodo" : "Verifica sedute"} />
          </EditForm>
        </>
      ) : <p className="empty">Per attivare la funzione indica i giorni minimi nella versione delle regole in vigore.</p>}
      <h4>Periodi registrati</h4>
      {!b.periods.length && <p>Nessun periodo registrato.</p>}
      {b.periods.map((p) => (
        <article className="operation-card" key={p.id}>
          <strong>{p.patient} · {date(p.starts)} – {date(p.ends)}</strong>
          <p>{p.sessions} sedute · Regole v{p.version} · Comunicazione {stamp(p.communicatedAt)}</p>
          <p>{p.reason} · {p.actor} · {stamp(p.recordedAt)}</p>
        </article>
      ))}
    </div>
  );
}
