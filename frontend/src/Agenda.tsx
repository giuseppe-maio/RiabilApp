import { useMemo, useState, useRef, useEffect } from "react";
import { agendaUrl, weekRows, type AgendaSelection, type AgendaData } from "./agendaData";
import { WeekGrid } from "./WeekGrid";
import { AgendaFilters } from "./AgendaFilters";
import { AppointmentForm, type Editor } from "./AppointmentForm";
import { DailyVisits } from "./DailyVisits";
import { date as italianDate, stamp } from "./format";
import { useQueryData } from "./useQueryData";
import { useCommand } from "./useCommand";
import { Button, PageHeader } from "./ui/Controls";
import { Feedback, QueryState } from "./ui/Feedback";
import { useChanges } from "./ui/Changes";

export function Agenda({
  csrf,
  center,
  selection,
  change,
  openReports,
}: {
  csrf: string;
  center: boolean;
  selection: AgendaSelection;
  change: (selection: AgendaSelection) => void;
  openReports: (date: string) => void;
}) {
  const { period, date, therapist, room } = selection;

  const origin = useRef<HTMLElement | null>(null);
  const section = useRef<HTMLElement>(null);
  const cmd = useCommand(csrf);
  const { leave } = useChanges();
  const [editor, setEditor] = useState<Editor | null>(null);
  const result = useQueryData<AgendaData>(agendaUrl(selection), cmd.revision, "Impossibile caricare l’agenda.");
  const day = result?.data;
  const week = useMemo(
    () => (period === "week" && day ? weekRows(day, center, room) : null),
    [period, day, center, room],
  );

  const stale = !!cmd.error && (cmd.status === 412 || cmd.status === 428);
  const comparison = useQueryData<AgendaData>(
    stale ? agendaUrl(selection) : null,
    cmd.revision,
    "Non è stato possibile confrontare i dati.",
  );
  const current = editor && "entry" in editor && comparison?.data?.appointments.find((a) => a.id === editor.entry.id);
  useEffect(() => {
    if (editor || !day || !origin.current) return;
    const target = origin.current;
    origin.current = null;
    if (target.isConnected && !target.matches(":disabled")) target.focus();
    else section.current?.querySelector("h1")?.focus();
  }, [day, editor]);
  function close() {
    setEditor(null);
    cmd.setError("");
  }
  function refresh() {
    leave(() => {
      close();
      cmd.setRevision((n) => n + 1);
    });
  }
  function saved(newDate: string, message: string, assigned: string, assignedRoom: string) {
    const destination = room && assignedRoom !== room && day?.resources.find((r) => r.id === assignedRoom);
    const weekend = [0, 6].includes(new Date(newDate + "T00:00:00Z").getUTCDay());
    change({
      ...selection,
      date: newDate,
      period: weekend ? "day" : period,
      therapist: therapist && assigned ? assigned : therapist,
    });
    close();
    return destination ? message + " Destinazione · " + destination.name + " (fuori filtro)." : message;
  }

  function filter(s: AgendaSelection) {
    cmd.setNotice("");
    change(s);
  }
  function open(editor: Editor) {
    origin.current = document.activeElement as HTMLElement;
    cmd.setNotice("");
    setEditor(editor);
  }
  const inactive = !!room && !day?.resources.some((r) => r.id === room && r.active);
  return (
    <section ref={section} className="agenda">
      <PageHeader title="Agenda">
        {!editor && day && (
          <>
            <Button icon="print" onClick={() => openReports(date || day.date)}>
              Stampe PDF
            </Button>
            <Button
              icon="new"
              variant="primary"
              disabled={inactive}
              onClick={() => open({ action: "book", roomId: room })}
            >
              Nuova prenotazione
            </Button>
          </>
        )}
      </PageHeader>
      <Feedback notice={cmd.notice} />
      <QueryState error={result?.error} loading={!result ? "Caricamento agenda…" : undefined} retry={refresh}>
        {day && (
          <>
            {editor ? (
              <>
                <AppointmentForm
                  editor={editor}
                  day={day}
                  therapist={therapist}
                  send={cmd.submit}
                  pending={cmd.pending}
                  conflict={cmd.status === 409 && !!cmd.error}
                  stale={stale}
                  saved={saved}
                  close={close}
                />
                {stale && (
                  <QueryState
                    error={comparison?.error}
                    loading={!comparison ? "Confronto con l’agenda corrente…" : undefined}
                  >
                    <div className="panel">
                      <h3>Dati correnti</h3>
                      {current && day ? (
                        <p>
                          {stamp(current.startsAt, day.timezone)} · {current.place} ·{" "}
                          {{ BOOKED: "Prenotato", CANCELLED: "Annullato", PERFORMED: "Svolta" }[current.status]} ·
                          Versione {current.version}
                        </p>
                      ) : (
                        <p>La visita non compare più in questa selezione.</p>
                      )}
                      <p>Confronta con il modulo sopra. Rileggi l’agenda per aprire la visita aggiornata.</p>
                    </div>
                  </QueryState>
                )}
                <Feedback error={cmd.error} retry={refresh} retryText="Rileggi agenda" />
              </>
            ) : (
              <>
                <div className="workspace-nav period-switch" role="group" aria-label="Vista agenda">
                  <button aria-pressed={period === "day"} onClick={() => filter({ ...selection, period: "day" })}>
                    Giornaliera
                  </button>
                  <button aria-pressed={period === "week"} onClick={() => filter({ ...selection, period: "week" })}>
                    Settimanale
                  </button>
                </div>
                <AgendaFilters selection={selection} day={day} change={filter} refresh={refresh} center={center} />
                {inactive && <p>La stanza è inattiva. Rimuovi il filtro per prenotare.</p>}
              </>
            )}
            {week ? (
              <>
                <h2 className="week-heading">
                  Dal {italianDate(day.date)} al {italianDate(week.days[4].date)}
                </h2>
                {!editor && (
                  <p className="week-hint">
                    Seleziona + per prenotare. Per cambiare orario trascina la visita oppure scegli Sposta.
                  </p>
                )}
                <a className="skip-grid" href="#after-grid">
                  Salta il calendario
                </a>
                <WeekGrid
                  week={week}
                  editing={!!editor}
                  book={(start, roomId) => open({ action: "book", start, roomId })}
                  move={(entry, start, roomId) => open({ action: "reschedule", entry, start, roomId })}
                  showDay={(d) => filter({ ...selection, date: d, period: "day" })}
                />
                <div tabIndex={-1} id="after-grid" />
              </>
            ) : (
              <DailyVisits day={day} editor={editor} open={open} />
            )}
          </>
        )}
      </QueryState>
    </section>
  );
}
