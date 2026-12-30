import { useEffect, useRef, useState, type FormEvent } from "react";
import { localInput, optionLabel, type Item, type Entry, type AgendaData } from "./agendaData";
import { EditForm, FormActions } from "./ui/Changes";
import { euro, stamp } from "./format";
import type { Submit } from "./useCommand";

export type Editor = (
  { action: "book" } | { action: "reschedule" | "cancel" | "performance" | "payment"; entry: Entry }
) & { start?: string; roomId?: string };

function Choices({ items }: { items: Item[] }) {
  return items.map((item) => (
    <option key={item.id} value={item.id}>
      {optionLabel(item, items)}
    </option>
  ));
}

export function AppointmentForm({
  day,
  editor,
  send,
  pending,
  stale,
  conflict,
  therapist,
  close,
  saved,
}: {
  day: AgendaData;
  editor: Editor;
  send: Submit;
  pending: boolean;
  stale: boolean;
  conflict: boolean;
  therapist: string;
  close: () => void;
  saved: (date: string, message: string, therapist: string, room: string) => string;
}) {
  const entry = "entry" in editor ? editor.entry : undefined;
  const [serviceId, setServiceId] = useState(entry?.serviceId ?? day.services[0]?.id ?? "");
  const [patientId, setPatientId] = useState(entry?.patientId ?? day.patients.find((p) => p.active)?.id ?? "");

  const [overlap, setOverlap] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  const plan = day.services.find((s) => s.id === serviceId);
  const home = day.patients.find((p) => p.id === patientId)?.homeLocation;
  const booking = editor.action === "book" || editor.action === "reschedule";
  const today = localInput(new Date().toISOString(), day.timezone).slice(0, 10);
  const title = {
    performance: "Registra visita svolta",
    payment: "Registra incasso",
    book: "Nuova prenotazione",
    reschedule: "Sposta appuntamento",
    cancel: "Annulla appuntamento",
  }[editor.action];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "");
    const start = field("start");
    const reason = field("reason").trim();
    let path = "/appointments" + (entry ? "/" + entry.id + "/" + editor.action : "");
    let payload;
    switch (editor.action) {
      case "performance":
        payload = {
          performedAt: field("performedAt"),
          actualMinutes: Number(field("actualMinutes")),
          therapistId: field("performedTherapist"),
          amountDue: field("amountDue").replace(",", "."),
        };
        break;
      case "payment":
        path = "/payments";
        payload = {
          chargeId: editor.entry.id,
          amount: editor.entry.remaining,
          currency: "EUR",
          paidOn: field("paidOn"),
          method: field("method").trim(),
        };
        break;
      case "cancel":
        payload = { reason };
        break;
      default:
        payload = {
          patientId,
          serviceId,
          therapistId: field("therapist"),
          roomId: field("room") || null,
          machineId: field("machine") || null,
          start,
          reason: reason || null,
        };
    }

    const machine = field("machine");
    // Il server segnala il conflitto complessivo. Indichiamo solo sovrapposizioni visibili nella selezione.
    const occupied =
      machine &&
      day.appointments.some(
        (a) =>
          a.machineId === machine &&
          a.id !== entry?.id &&
          a.status !== "CANCELLED" &&
          localInput(a.endsAt, day.timezone) > start &&
          Date.parse(localInput(a.startsAt, day.timezone) + "Z") <
            Date.parse(start + "Z") + (plan?.durationMinutes ?? 0) * 60000,
      );
    setOverlap(occupied ? (day.resources.find((r) => r.id === machine)?.name ?? "") : "");
    return send(
      path,
      payload,
      () => {
        const messages = {
          performance: "Visita svolta e importo dovuto registrati.",
          payment: "Incasso registrato.",
          book: "Prenotazione confermata.",
          reschedule: "Appuntamento spostato.",
          cancel: "Appuntamento annullato.",
        };

        return saved(start.slice(0, 10) || day.date, messages[editor.action], field("therapist"), field("room"));
      },
      entry?.version,
    );
  }
  return (
    <EditForm onSubmit={submit}>
      <h3 ref={heading} tabIndex={-1}>
        {title}
      </h3>
      {entry && (
        <p>
          {day.patients.find((p) => p.id === entry.patientId)?.name} · {stamp(entry.startsAt, day.timezone)}
        </p>
      )}
      <fieldset disabled={pending || stale}>
        <legend className="visually-hidden">{title}</legend>
        {booking && (
          <>
            <label>
              Paziente
              <select
                name="patient"
                value={patientId}
                disabled={!!entry}
                onChange={(e) => setPatientId(e.target.value)}
                required
              >
                <Choices items={day.patients.filter((p) => p.active || p.id === entry?.patientId)} />
              </select>
            </label>
            <label>
              Prestazione
              <select
                name="service"
                value={serviceId}
                disabled={!!entry}
                onChange={(e) => setServiceId(e.target.value)}
                required
              >
                <Choices items={day.services} />
              </select>
            </label>
            <label>
              Inizio ({day.timezone})
              <input
                type="datetime-local"
                name="start"
                required
                defaultValue={editor.start ?? (entry ? localInput(entry.startsAt, day.timezone) : day.date + "T09:00")}
              />
            </label>
            <label>
              Terapista
              <select name="therapist" defaultValue={entry?.therapistId ?? (therapist || undefined)} required>
                <Choices items={day.resources.filter((r) => r.active && r.kind === "THERAPIST")} />
              </select>
            </label>
            {plan?.needsRoom && (
              <label>
                Stanza
                <select name="room" defaultValue={editor.roomId || entry?.roomId || undefined} required>
                  <Choices items={day.resources.filter((r) => r.active && r.kind === "ROOM")} />
                </select>
              </label>
            )}
            {plan?.needsMachine && (
              <label>
                Macchinario
                <select name="machine" defaultValue={entry?.machineId ?? undefined} required>
                  <Choices items={day.resources.filter((r) => r.active && r.kind === "MACHINE")} />
                </select>
              </label>
            )}
            {plan && (
              <p className="full">
                Durata demo {plan.durationMinutes} min{plan.locationKind === "HOME" ? " · " + home : ""}
              </p>
            )}
          </>
        )}
        {editor.action === "performance" && entry && (
          <>
            <label>
              Inizio effettivo ({day.timezone})
              <input
                type="datetime-local"
                name="performedAt"
                required
                defaultValue={localInput(entry.startsAt, day.timezone)}
              />
            </label>
            <label>
              Durata effettiva (minuti)
              <input
                type="number"
                name="actualMinutes"
                min="1"
                max="1440"
                step="1"
                required
                defaultValue={(Date.parse(entry.endsAt) - Date.parse(entry.startsAt)) / 60000}
              />
            </label>
            <label>
              Terapista della visita
              <select name="performedTherapist" defaultValue={entry.therapistId} required>
                <Choices items={day.resources.filter((r) => r.kind === "THERAPIST")} />
              </select>
            </label>
            <label>
              Importo dovuto (€)
              <input
                name="amountDue"
                inputMode="decimal"
                pattern="[0-9]{1,9}([.,][0-9]{1,2})?"
                title="Importo in euro con al massimo due decimali"
                placeholder="0,00"
                required
              />
            </label>
          </>
        )}
        {editor.action === "payment" && entry?.remaining && (
          <>
            <p className="full">
              Importo del saldo <strong>{euro(entry.remaining)}</strong>
            </p>
            <label>
              Data incasso
              <input type="date" name="paidOn" defaultValue={today} max={today} required />
            </label>
            <label>
              Modalità di incasso
              <input name="method" maxLength={80} placeholder="Es. bonifico" required />
            </label>
          </>
        )}
        {(editor.action === "cancel" || editor.action === "reschedule") && (
          <label className="full">
            Motivo
            <input name="reason" maxLength={250} required />
          </label>
        )}
      </fieldset>
      {conflict && overlap && (
        <p className="warning feedback">
          Nell’agenda consultata {overlap} risultava già impegnato per l’orario dell’ultimo invio.
        </p>
      )}
      <FormActions
        cancel={close}
        disabled={stale}
        danger={editor.action === "cancel"}
        cancelText={editor.action === "cancel" ? "Mantieni appuntamento" : "Chiudi"}
        submit={editor.action === "book" ? "Conferma prenotazione" : title}
      />
    </EditForm>
  );
}
