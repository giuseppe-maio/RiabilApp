import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import { agendaUrl, localInput, optionLabel, shiftDate, weekRows } from "./agendaData";
import type { Item, Entry, AgendaData, AgendaSelection } from "./agendaData";
import { WeekGrid } from "./WeekGrid";
import { RoomFilter } from "./RoomFilter";
import { useQueryData } from "./useQueryData";

type Editor = ({ action: "book" } | { action: "reschedule" | "cancel" | "performance" | "payment"; entry: Entry }) & { start?: string; roomId?: string };

function euro(amount: string) { return amount.replace(".", ",") + " €"; }

function italianDate(iso: string) { return iso.split("-").reverse().join("/"); }

function Choices({ items }: { items: Item[] }) {
  return items.map(item => <option key={item.id} value={item.id}>{optionLabel(item, items)}</option>);
}

function AppointmentForm({ day, editor, csrf, therapist, close, saved }: {
  day: AgendaData; editor: Editor; csrf: string; therapist: string; close: () => void; saved: (date: string, message: string, therapist: string, room: string) => void;
}) {
  const entry = "entry" in editor ? editor.entry : undefined;
  const [serviceId, setServiceId] = useState(entry?.serviceId ?? day.services[0]?.id ?? "");
  const [patientId, setPatientId] = useState(entry?.patientId ?? day.patients.find(p=>p.active)?.id ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const retry = useRef({ signature: "", key: "" });
  const plan = day.services.find(s => s.id === serviceId);
  const home = day.patients.find(p => p.id === patientId)?.homeLocation;
  const booking = editor.action === "book" || editor.action === "reschedule";
  const today = localInput(new Date().toISOString(), day.timezone).slice(0, 10);
  const title = { performance: "Registra visita svolta", payment: "Registra incasso", book: "Nuova prenotazione", reschedule: "Sposta appuntamento", cancel: "Annulla appuntamento" }[editor.action];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "");
    const start = field("start");
    const reason = field("reason").trim();
    let path = "/api/v1/appointments" + (entry ? "/" + entry.id + "/" + editor.action : "");
    let payload;
    switch (editor.action) {
      case "performance":
        payload = { performedAt: field("performedAt"), actualMinutes: Number(field("actualMinutes")),
          therapistId: field("performedTherapist"), amountDue: field("amountDue").replace(",", ".") };
        break;
      case "payment":
        path = "/api/v1/payments";
        payload = { chargeId: editor.entry.id, amount: editor.entry.remaining, currency: "EUR",
          paidOn: field("paidOn"), method: field("method").trim() };
        break;
      case "cancel":
        payload = { reason };
        break;
      default:
        payload = { patientId, serviceId, therapistId: field("therapist"), roomId: field("room") || null,
          machineId: field("machine") || null, start, reason: reason || null };
    }
    const body = JSON.stringify(payload);
    const signature = JSON.stringify([path, entry?.version, body]);
    if (retry.current.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const headers: Record<string,string> = {
        "Content-Type": "application/json", "X-CSRF-TOKEN": csrf, "Idempotency-Key": retry.current.key
      };
      if (entry) headers["If-Match"] = '"' + entry.version + '"';
      const result = await fetch(path, { method: "POST", headers, body });
      if (!result.ok) {
        const problem = await result.json().catch(() => null);
        throw new Error(problem?.detail || "Operazione non riuscita. Aggiorna l’agenda e riprova.");
      }
      const messages = { performance: "Visita svolta e importo dovuto registrati.", payment: "Incasso registrato.", book: "Prenotazione confermata.", reschedule: "Appuntamento spostato.", cancel: "Appuntamento annullato." };
      saved(start.slice(0, 10) || day.date, messages[editor.action], field("therapist"), field("room"));
    } catch (e) {
      setError(e instanceof TypeError ? "Risposta del server non disponibile. Riprova per verificare l’esito." :
        e instanceof Error ? e.message : "Impossibile completare l’operazione.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <form className="booking-form" onSubmit={submit}>
    <h3 ref={heading} tabIndex={-1}>{title}</h3>
    {entry && <p>{day.patients.find(p => p.id === entry.patientId)?.name} · {localInput(entry.startsAt, day.timezone).replace("T", " alle ")}</p>}
    <fieldset disabled={pending}>
      {booking && <>
        <label>Paziente<select value={patientId} disabled={!!entry} onChange={e => setPatientId(e.target.value)} required>
          <Choices items={day.patients.filter(p=>p.active || p.id===entry?.patientId)}/></select></label>
        <label>Prestazione<select value={serviceId} disabled={!!entry} onChange={e => setServiceId(e.target.value)} required>
          <Choices items={day.services}/></select></label>
        <label>Inizio ({day.timezone})<input type="datetime-local" name="start" required
          defaultValue={editor.start ?? (entry ? localInput(entry.startsAt,day.timezone) : day.date + "T09:00")}/></label>
        <label>Terapista<select name="therapist" defaultValue={entry?.therapistId ?? (therapist || undefined)} required>
          <Choices items={day.resources.filter(r => r.active && r.kind === "THERAPIST")}/></select></label>
        {plan?.needsRoom && <label>Stanza<select name="room" defaultValue={editor.roomId || entry?.roomId || undefined} required>
          <Choices items={day.resources.filter(r => r.active && r.kind === "ROOM")}/></select></label>}
        {plan?.needsMachine && <label>Macchinario<select name="machine" defaultValue={entry?.machineId ?? undefined} required>
          <Choices items={day.resources.filter(r => r.active && r.kind === "MACHINE")}/></select></label>}
        {plan && <p className="full">Durata demo {plan.durationMinutes} min{plan.locationKind === "HOME" ? " · " + home : ""}</p>}
      </>}
      {editor.action === "performance" && entry && <>
        <label>Inizio effettivo ({day.timezone})<input type="datetime-local" name="performedAt" required
          defaultValue={localInput(entry.startsAt, day.timezone)}/></label>
        <label>Durata effettiva (minuti)<input type="number" name="actualMinutes" min="1" max="1440" step="1" required
          defaultValue={(Date.parse(entry.endsAt) - Date.parse(entry.startsAt)) / 60000}/></label>
        <label>Terapista della visita<select name="performedTherapist" defaultValue={entry.therapistId} required>
          <Choices items={day.resources.filter(r => r.kind === "THERAPIST")}/></select></label>
        <label>Importo dovuto (€)<input name="amountDue" inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?"
          title="Importo in euro con al massimo due decimali" placeholder="0,00" required/></label>
      </>}
      {editor.action === "payment" && entry?.remaining && <>
        <p className="full">Importo del saldo <strong>{euro(entry.remaining)}</strong></p>
        <label>Data incasso<input type="date" name="paidOn" defaultValue={today} max={today} required/></label>
        <label>Modalità di incasso<input name="method" maxLength={80} placeholder="Es. bonifico" required/></label>
      </>}
      {(editor.action === "cancel" || editor.action === "reschedule") && <label className="full">Motivo<input name="reason" maxLength={250} required/></label>}
      <div className="actions full"><button type="submit">{pending ? "Invio…" : editor.action === "book" ? "Conferma prenotazione" : title}</button>
        <button type="button" className="secondary" onClick={close}>Chiudi</button></div>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function Agenda({ csrf, center, selection, change, openReports }: {
  csrf: string; center: boolean; selection: AgendaSelection; change: (selection: AgendaSelection) => void; openReports: (date: string) => void;
}) {
  const { period, date, therapist, room } = selection;
  const [revision,setRevision] = useState(0);
  const [editor,setEditor] = useState<Editor | null>(null);
  const [notice,setNotice] = useState("");
  const result = useQueryData<AgendaData>(agendaUrl(selection), revision, "Impossibile caricare l’agenda.");
  const day = result?.data, error = result?.error;
  const week = useMemo(() => period === "week" && day ? weekRows(day, center, room) : null, [period, day, center, room]);
  function refresh() { setEditor(null); setRevision(n => n+1); }
  function saved(newDate: string, message: string, assigned: string, assignedRoom: string) {
    const destination = room && assignedRoom !== room && day?.resources.find(r => r.id === assignedRoom);
    setNotice(destination ? message + " Stanza di destinazione: " + destination.name + "." : message);
    const weekend = [0, 6].includes(new Date(newDate + "T00:00:00Z").getUTCDay());
    change({ ...selection, date: newDate, period: weekend ? "day" : period, therapist: therapist && assigned ? assigned : therapist });
    refresh();
  }
  function navigate(value: string, nextPeriod = period) {
    setNotice("");
    change({ ...selection, date: value, period: nextPeriod });
  }
  function open(editor: Editor) { setNotice(""); setEditor(editor); }
  const label = (items: Item[], id: string | null) => items.find(item => item.id === id)?.name;
  return <section aria-labelledby="agenda-title" className="agenda">
    <div className="agenda-head"><h2 id="agenda-title">Agenda</h2>
      {!editor && day && <div className="actions">
        <button className="secondary" onClick={() => openReports(date || day.date)}>Stampe PDF</button>
        <button disabled={!!room && !day.resources.some(r => r.id === room && r.active)}
          onClick={() => open({action:"book", roomId:room})}>Nuova prenotazione</button>
      </div>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <><p role="alert">{error}</p><button className="secondary" onClick={refresh}>Riprova</button></>}
    {!day && !error && <p role="status">Caricamento agenda…</p>}
    {day && <>
      {editor ? <AppointmentForm key={editor.action + ("entry" in editor ? editor.entry.id : "")} day={day} editor={editor}
        csrf={csrf} therapist={therapist} close={refresh} saved={saved}/> : <>
        <div className="workspace-nav period-switch" role="group" aria-label="Vista agenda">
          <button aria-pressed={period === "day"} onClick={() => navigate(date, "day")}>Giornaliera</button>
          <button aria-pressed={period === "week"} onClick={() => navigate(date, "week")}>Settimanale</button>
        </div>
        <div className="agenda-filters">
          {week && <button className="secondary" onClick={() => navigate(shiftDate(day.date, -7))}>Settimana precedente</button>}
          <label>{week ? "Settimana del" : "Giorno"}<input type="date" value={date || day.date} onChange={e => navigate(e.target.value)}/></label>
          {week && <button className="secondary" onClick={() => navigate(shiftDate(day.date, 7))}>Settimana successiva</button>}
          {day.resources.filter(r => r.kind === "THERAPIST").length > 1 &&
            <label>Filtra per terapista<select value={therapist} onChange={e => {setNotice(""); change({...selection, date:date || day.date, therapist:e.target.value});}}>
              <option value="">Tutti i terapisti</option><Choices items={day.resources.filter(r => r.kind === "THERAPIST")}/></select></label>}
          {center && <RoomFilter data={day} value={room} onChange={id => {
            setNotice(""); change({...selection, date:date || day.date, room:id});
          }}/>}
          <button className="secondary" onClick={refresh}>Aggiorna</button>
        </div>
      </>}
      {week ? <>
        <h3 className="week-heading">Dal {italianDate(day.date)} al {italianDate(week.days[4].date)}</h3>
        {!editor && <p className="week-hint">Seleziona + per prenotare. Per cambiare giorno o orario, trascina la visita oppure scegli Sposta.</p>}
        <WeekGrid week={week} editing={!!editor} book={(start, roomId) => open({action:"book", start, roomId})}
          move={(entry, start, roomId) => open({action:"reschedule", entry, start, roomId})} showDay={d => navigate(d, "day")}/>
      </> : <>
      {day.appointments.length === 0 && day.groupSessions.length === 0 && <p className="empty">Nessun appuntamento per la giornata selezionata.</p>}
      {day.groupSessions.length > 0 && <div><h3>Sedute di gruppo</h3><ul className="visits">{day.groupSessions.map(s =>
        <li key={s.id}><strong>{localInput(s.startsAt,day.timezone).slice(11)}–{localInput(s.endsAt,day.timezone).slice(11)}</strong>
          <div>{s.name}{s.cancelled && <strong> · Annullata dal centro</strong>}<p>{s.therapist} · {s.room}</p></div></li>)}</ul></div>}
      <ul className="visits">{day.appointments.map(a => <li key={a.id}>
        <strong>{localInput(a.startsAt, day.timezone).slice(11)}–{localInput(a.endsAt, day.timezone).slice(11)}</strong>
        <div><h3>{label(day.patients,a.patientId)}</h3>
          <p>{label(day.services,a.serviceId)} · {{ BOOKED: "Prenotato", CANCELLED: "Annullato", PERFORMED: "Svolta" }[a.status]}</p>
          <p>{[label(day.resources,a.therapistId),a.place,label(day.resources,a.machineId)].filter(Boolean).join(" · ")}</p>
          {a.performedAt && a.amountDue && <>
            <p>Visita svolta il {italianDate(localInput(a.performedAt,day.timezone).slice(0,10))} alle {localInput(a.performedAt,day.timezone).slice(11)}
              {" · "}{a.actualMinutes} min effettivi · {label(day.resources,a.performedTherapistId)}</p>
            <p><strong>Dovuto {euro(a.amountDue)}</strong> · Incassato {euro(a.amountPaid ?? "0.00")}</p>
            {a.paidOn && <p>Ultimo incasso del {italianDate(a.paidOn)} · {a.paymentMethod}</p>}
          </>}
        </div>
        {!editor && a.status === "PERFORMED" && a.remaining && Number(a.remaining) > 0 &&
          <button onClick={() => open({action:"payment",entry:a})}>Registra incasso</button>}
        {!editor && a.status === "BOOKED" && <div className="actions">
          <button onClick={() => open({action:"performance",entry:a})}>Registra visita svolta</button>
          <button className="secondary" onClick={() => open({action:"reschedule",entry:a})}>Sposta</button>
          <button className="secondary" onClick={() => open({action:"cancel",entry:a})}>Annulla</button>
        </div>}
      </li>)}</ul>
      </>}
    </>}
  </section>;
}
