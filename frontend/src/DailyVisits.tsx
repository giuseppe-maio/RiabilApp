import type { Editor } from "./AppointmentForm";
import { localInput, type Item, type AgendaData } from "./agendaData";
import { date as italianDate, euro } from "./format";
import { StatusLabel, Button } from "./ui/Controls";

export function DailyVisits({
  day,
  editor,
  open,
}: {
  day: AgendaData;
  editor: Editor | null;
  open: (editor: Editor) => void;
}) {
  const label = (items: Item[], id: string | null) => items.find((item) => item.id === id)?.name;

  return (
    <>
      {day.appointments.length === 0 && day.groupSessions.length === 0 && (
        <p className="empty">Nessun appuntamento per la giornata selezionata.</p>
      )}
      {day.groupSessions.length > 0 && (
        <div>
          <h3>Sedute di gruppo</h3>
          <ul className="visits">
            {day.groupSessions.map((s) => (
              <li key={s.id}>
                <strong>
                  {localInput(s.startsAt, day.timezone).slice(11)}–{localInput(s.endsAt, day.timezone).slice(11)}
                </strong>
                <div>
                  {s.name}
                  {s.cancelled && <strong> · Annullata dal centro</strong>}
                  <p>
                    {s.therapist} · {s.room}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="visits">
        {day.appointments.map((a) => (
          <li key={a.id}>
            <strong>
              {localInput(a.startsAt, day.timezone).slice(11)}–{localInput(a.endsAt, day.timezone).slice(11)}
            </strong>
            <div>
              <h3>{label(day.patients, a.patientId)}</h3>
              <p>
                {label(day.services, a.serviceId)}{" "}
                <StatusLabel
                  tone={a.status === "CANCELLED" ? "neutral" : a.status === "PERFORMED" ? "success" : "info"}
                >
                  {{ BOOKED: "Prenotato", CANCELLED: "Annullato", PERFORMED: "Svolta" }[a.status]}
                </StatusLabel>
              </p>
              <p>
                {[label(day.resources, a.therapistId), a.place, label(day.resources, a.machineId)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {a.performedAt && a.amountDue && (
                <>
                  <p>
                    Visita svolta il {italianDate(localInput(a.performedAt, day.timezone).slice(0, 10))} alle{" "}
                    {localInput(a.performedAt, day.timezone).slice(11)}
                    {" · "}
                    {a.actualMinutes} min effettivi · {label(day.resources, a.performedTherapistId)}
                  </p>
                  <p>
                    <strong>Dovuto {euro(a.amountDue)}</strong> · Incassato {euro(a.amountPaid ?? "0.00")}
                  </p>
                  {a.paidOn && (
                    <p>
                      Ultimo incasso del {italianDate(a.paidOn)} · {a.paymentMethod}
                    </p>
                  )}
                </>
              )}
            </div>
            {!editor && a.status === "PERFORMED" && a.remaining && Number(a.remaining) > 0 && (
              <Button variant="primary" onClick={() => open({ action: "payment", entry: a })}>
                Registra incasso
              </Button>
            )}
            {!editor && a.status === "BOOKED" && (
              <div className="actions">
                <Button variant="primary" onClick={() => open({ action: "performance", entry: a })}>
                  Registra visita svolta
                </Button>
                <Button icon="move" onClick={() => open({ action: "reschedule", entry: a })}>
                  Sposta
                </Button>
                <Button variant="quiet" icon="ban" onClick={() => open({ action: "cancel", entry: a })}>
                  Annulla
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
