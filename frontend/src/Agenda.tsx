import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

type Item = { id: string; name: string };
type Patient = Item & { homeLocation: string | null };
type Resource = Item & { kind: "THERAPIST" | "ROOM" | "MACHINE"; opensAt: string; closesAt: string };
type Plan = Item & { durationMinutes: number; locationKind: string; needsRoom: boolean; needsMachine: boolean };
type Entry = {
  id: string; patientId: string; serviceId: string; therapistId: string; roomId: string | null; machineId: string | null;
  startsAt: string; endsAt: string; place: string; status: "BOOKED" | "CANCELLED"; version: number;
};
type Day = { date: string; timezone: string; patients: Patient[]; resources: Resource[]; services: Plan[]; appointments: Entry[] };
type Editor = { action: "book" } | { action: "reschedule" | "cancel"; entry: Entry };

function localInput(instant: string, timezone: string) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  return formatter.format(new Date(instant)).replace(" ", "T");
}

function Choices({ items }: { items: Item[] }) {
  return items.map(item => <option key={item.id} value={item.id}>{item.name}</option>);
}

function BookingForm({ day, editor, csrf, close, saved }: {
  day: Day; editor: Editor; csrf: string; close: () => void; saved: (date: string, message: string) => void;
}) {
  const entry = "entry" in editor ? editor.entry : undefined;
  const [serviceId, setServiceId] = useState(entry?.serviceId ?? day.services[0]?.id ?? "");
  const [patientId, setPatientId] = useState(entry?.patientId ?? day.patients[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const retry = useRef({ signature: "", key: "" });
  const plan = day.services.find(s => s.id === serviceId);
  const home = day.patients.find(p => p.id === patientId)?.homeLocation;
  const title = { book: "Nuova prenotazione", reschedule: "Sposta appuntamento", cancel: "Annulla appuntamento" }[editor.action];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "");
    const start = field("start");
    const reason = field("reason").trim();
    const payload = editor.action === "cancel" ? { reason } : {
      patientId, serviceId, therapistId: field("therapist"), roomId: field("room") || null,
      machineId: field("machine") || null, start, reason: reason || null
    };
    const path = editor.action === "book" ? "/api/v1/appointments" : "/api/v1/appointments/" + entry!.id + "/" + editor.action;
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
      const messages = { book: "Prenotazione confermata.", reschedule: "Appuntamento spostato.", cancel: "Appuntamento annullato." };
      saved(start.slice(0, 10) || day.date, messages[editor.action]);
    } catch (e) {
      setError(e instanceof TypeError ? "Risposta del server non disponibile. Riprova per verificare l’esito." :
        e instanceof Error ? e.message : "Impossibile completare l’operazione.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <form className="booking-form" onSubmit={submit}>
    <h3>{title}</h3>
    {entry && <p>{day.patients.find(p => p.id === entry.patientId)?.name} · {localInput(entry.startsAt, day.timezone).replace("T", " alle ")}</p>}
    <fieldset disabled={pending}>
      {editor.action !== "cancel" && <>
        <label>Paziente<select value={patientId} disabled={!!entry} onChange={e => setPatientId(e.target.value)} required>
          <Choices items={day.patients}/></select></label>
        <label>Prestazione<select value={serviceId} disabled={!!entry} onChange={e => setServiceId(e.target.value)} required>
          <Choices items={day.services}/></select></label>
        <label>Inizio ({day.timezone})<input type="datetime-local" name="start" required
          defaultValue={entry ? localInput(entry.startsAt,day.timezone) : day.date + "T09:00"}/></label>
        <label>Terapista<select name="therapist" defaultValue={entry?.therapistId} required>
          <Choices items={day.resources.filter(r => r.kind === "THERAPIST")}/></select></label>
        {plan?.needsRoom && <label>Stanza<select name="room" defaultValue={entry?.roomId ?? undefined} required>
          <Choices items={day.resources.filter(r => r.kind === "ROOM")}/></select></label>}
        {plan?.needsMachine && <label>Macchinario<select name="machine" defaultValue={entry?.machineId ?? undefined} required>
          <Choices items={day.resources.filter(r => r.kind === "MACHINE")}/></select></label>}
        {plan && <p className="full">Durata demo {plan.durationMinutes} min{plan.locationKind === "HOME" ? " · " + home : ""}</p>}
      </>}
      {editor.action !== "book" && <label className="full">Motivo<input name="reason" maxLength={250} required/></label>}
      <div className="actions full"><button type="submit">{pending ? "Invio…" : editor.action === "book" ? "Conferma prenotazione" : title}</button>
        <button type="button" className="secondary" onClick={close}>Chiudi</button></div>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function Agenda({ csrf }: { csrf: string }) {
  const [date,setDate] = useState("");
  const [therapist,setTherapist] = useState("");
  const [revision,setRevision] = useState(0);
  const [day,setDay] = useState<Day | null>(null);
  const [editor,setEditor] = useState<Editor | null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (therapist) params.set("therapistId", therapist);
    setDay(null);
    setError("");
    async function load() {
      try {
        const response = await fetch("/api/v1/agenda?" + params, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data: Day = await response.json();
        if (!controller.signal.aborted) setDay(data);
      } catch {
        if (!controller.signal.aborted) setError("Impossibile caricare l’agenda.");
      }
    }
    void load();
    return () => controller.abort();
  }, [date,therapist,revision]);
  function refresh() { setEditor(null); setRevision(n => n+1); }
  function saved(newDate: string, message: string) { setNotice(message); setDate(newDate); setTherapist(""); refresh(); }
  const label = (items: Item[], id: string | null) => items.find(item => item.id === id)?.name;
  return <section aria-labelledby="agenda-title" className="agenda">
    <div className="agenda-head"><h2 id="agenda-title">Agenda individuale</h2>
      {!editor && day && <button onClick={() => {setNotice(""); setEditor({action:"book"});}}>Nuova prenotazione</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <><p role="alert">{error}</p><button className="secondary" onClick={refresh}>Riprova</button></>}
    {!day && !error && <p role="status">Caricamento agenda…</p>}
    {day && <>
      {editor ? <BookingForm key={editor.action + ("entry" in editor ? editor.entry.id : "")} day={day} editor={editor}
        csrf={csrf} close={refresh} saved={saved}/> :
        <div className="agenda-filters">
          <label>Giorno<input type="date" value={day.date} onChange={e => {setNotice(""); setDate(e.target.value);}}/></label>
          {day.resources.filter(r => r.kind === "THERAPIST").length > 1 &&
            <label>Filtra per terapista<select value={therapist} onChange={e => {setNotice(""); setTherapist(e.target.value);}}>
              <option value="">Tutti i terapisti</option><Choices items={day.resources.filter(r => r.kind === "THERAPIST")}/></select></label>}
          <button className="secondary" onClick={refresh}>Aggiorna</button>
        </div>}
      {day.appointments.length === 0 && <p className="empty">Nessun appuntamento per la giornata selezionata.</p>}
      <ul className="visits">{day.appointments.map(a => <li key={a.id}>
        <strong>{localInput(a.startsAt, day.timezone).slice(11)}–{localInput(a.endsAt, day.timezone).slice(11)}</strong>
        <div><h3>{label(day.patients,a.patientId)}</h3>
          <p>{label(day.services,a.serviceId)} · {a.status === "CANCELLED" ? "Annullato" : "Prenotato"}</p>
          <p>{[label(day.resources,a.therapistId),a.place,label(day.resources,a.machineId)].filter(Boolean).join(" · ")}</p></div>
        {!editor && a.status === "BOOKED" && <div className="actions">
          <button className="secondary" onClick={() => {setNotice(""); setEditor({action:"reschedule",entry:a});}}>Sposta</button>
          <button className="secondary" onClick={() => {setNotice(""); setEditor({action:"cancel",entry:a});}}>Annulla</button>
        </div>}
      </li>)}</ul>
    </>}
  </section>;
}
