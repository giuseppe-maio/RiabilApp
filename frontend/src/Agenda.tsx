import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

type Item = { id: string; name: string };
type Patient = Item & { homeLocation: string | null; active:boolean };
type Resource = Item & { kind: "THERAPIST" | "ROOM" | "MACHINE"; opensAt: string; closesAt: string; active:boolean };
type Plan = Item & { durationMinutes: number; locationKind: string; needsRoom: boolean; needsMachine: boolean };
type Entry = {
  id: string; patientId: string; serviceId: string; therapistId: string; roomId: string | null; machineId: string | null;
  startsAt: string; endsAt: string; place: string; status: "BOOKED" | "CANCELLED" | "PERFORMED"; version: number;
  performedAt: string | null; performedTherapistId: string | null; actualMinutes: number | null;
  remaining: string | null; amountDue: string | null; paymentId: string | null; amountPaid: string | null; paidOn: string | null; paymentMethod: string | null;
};
type Day = { date: string; timezone: string; patients: Patient[]; resources: Resource[]; services: Plan[]; appointments: Entry[]; groupSessions: { id: string; name: string; therapist: string; room: string; startsAt: string; endsAt: string; cancelled: boolean }[] };
type Editor = { action: "book" } | { action: "reschedule" | "cancel" | "performance" | "payment"; entry: Entry };

function localInput(instant: string, timezone: string) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  return formatter.format(new Date(instant)).replace(" ", "T");
}

function euro(amount: string) { return amount.replace(".", ",") + " €"; }

function italianDate(iso: string) { return iso.split("-").reverse().join("/"); }

function Choices({ items }: { items: Item[] }) {
  return items.map(item => <option key={item.id} value={item.id}>{item.name}{items.some(x=>x.id!==item.id && x.name===item.name)?" · "+item.id.slice(0,8):""}</option>);
}

function AppointmentForm({ day, editor, csrf, close, saved }: {
  day: Day; editor: Editor; csrf: string; close: () => void; saved: (date: string, message: string) => void;
}) {
  const entry = "entry" in editor ? editor.entry : undefined;
  const [serviceId, setServiceId] = useState(entry?.serviceId ?? day.services[0]?.id ?? "");
  const [patientId, setPatientId] = useState(entry?.patientId ?? day.patients.find(p=>p.active)?.id ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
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
      {booking && <>
        <label>Paziente<select value={patientId} disabled={!!entry} onChange={e => setPatientId(e.target.value)} required>
          <Choices items={day.patients.filter(p=>p.active || p.id===entry?.patientId)}/></select></label>
        <label>Prestazione<select value={serviceId} disabled={!!entry} onChange={e => setServiceId(e.target.value)} required>
          <Choices items={day.services}/></select></label>
        <label>Inizio ({day.timezone})<input type="datetime-local" name="start" required
          defaultValue={entry ? localInput(entry.startsAt,day.timezone) : day.date + "T09:00"}/></label>
        <label>Terapista<select name="therapist" defaultValue={entry?.therapistId} required>
          <Choices items={day.resources.filter(r => r.active && r.kind === "THERAPIST")}/></select></label>
        {plan?.needsRoom && <label>Stanza<select name="room" defaultValue={entry?.roomId ?? undefined} required>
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
  function open(editor: Editor) { setNotice(""); setEditor(editor); }
  const label = (items: Item[], id: string | null) => items.find(item => item.id === id)?.name;
  return <section aria-labelledby="agenda-title" className="agenda">
    <div className="agenda-head"><h2 id="agenda-title">Agenda individuale</h2>
      {!editor && day && <button onClick={() => open({action:"book"})}>Nuova prenotazione</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <><p role="alert">{error}</p><button className="secondary" onClick={refresh}>Riprova</button></>}
    {!day && !error && <p role="status">Caricamento agenda…</p>}
    {day && <>
      {editor ? <AppointmentForm key={editor.action + ("entry" in editor ? editor.entry.id : "")} day={day} editor={editor}
        csrf={csrf} close={refresh} saved={saved}/> :
        <div className="agenda-filters">
          <label>Giorno<input type="date" value={day.date} onChange={e => {setNotice(""); setDate(e.target.value);}}/></label>
          {day.resources.filter(r => r.kind === "THERAPIST").length > 1 &&
            <label>Filtra per terapista<select value={therapist} onChange={e => {setNotice(""); setTherapist(e.target.value);}}>
              <option value="">Tutti i terapisti</option><Choices items={day.resources.filter(r => r.kind === "THERAPIST")}/></select></label>}
          <button className="secondary" onClick={refresh}>Aggiorna</button>
        </div>}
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
  </section>;
}
