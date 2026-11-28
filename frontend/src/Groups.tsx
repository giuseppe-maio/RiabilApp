import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { useCommand, type Submit } from "./useCommand";
import { CorrectionForm } from "./Corrections";
import { NoticeForm, RecoveryPanel } from "./Recoveries";

type Item = { id: string; name: string };
type Resource = Item & { kind: string; active:boolean; capacity: number | null };
type Schedule = Item & { therapistId: string; roomId: string; capacity: number; durationMinutes: number };
type Slot = { scheduleId: string; weekday: number; starts: string };
type Session = { id: string; scheduleId: string; sessionDate: string; starts: string; startsAt: string; endsAt: string;
  capacity: number; occupied: number; present: number; absent: number; policyVersion:number|null; cancelled: boolean };
type Subscription = { id: string; scheduleId: string; patientId: string; registeredOn: string; monthStart: string; monthEnd: string; enrolled: boolean };
type Participant = { recoveryOfferId: string | null; personalAbsence: boolean; id: string; sessionId: string; patientId: string; subscriptionId: string; status: string };
type Additional = { id: string; originSessionId: string; state: "UNPLANNED"; cancelledAt: string; cancelledBy: string; reason: string|null };
type Snapshot = { additionalId: string; participationId: string; patientName: string; category: "ORDINARY_EXPECTED"|"ORDINARY_ABSENT"|"RECOVERY_GUEST";
  participationStatus: string; offerState: string|null; rightId: string|null; attempt: number|null };
export type Month = { month: string; today: string; timezone: string; patients: (Item & {active:boolean})[]; resources: Resource[]; schedules: Schedule[]; slots: Slot[];
  sessions: Session[]; subscriptions: Subscription[]; participants: Participant[]; additionalSessions: Additional[]; cancellationParticipants: Snapshot[] };
const weekdays = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
const dateLabel = (iso: string) => iso.split("-").reverse().join("/");
const nameOf = (items: Item[], id: string) => items.find(item => item.id === id)?.name;
const options = (items: Item[]) => items.map(item => <option key={item.id} value={item.id}>{item.name}{items.some(x=>x.id!==item.id && x.name===item.name)?" · "+item.id.slice(0,8):""}</option>);

function ScheduleForm({ resources, submit, close, created }: {
  resources: Resource[]; submit: Submit; close: () => void; created: (id: string) => void;
}) {
  const rooms = resources.filter(r => r.active && r.capacity!==null && r.kind === "ROOM");
  const [roomId,setRoomId] = useState(rooms[0]?.id ?? "");
  const [capacity,setCapacity] = useState(String(rooms[0]?.capacity ?? 20));
  const [slots,setSlots] = useState([{weekday:2,starts:"17:00"},{weekday:4,starts:"18:00"}]);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void submit("/group-schedules",{name:fields.get("name"),therapistId:fields.get("therapist"),roomId,
      durationMinutes:Number(fields.get("duration")),capacity:Number(capacity),slots}, receipt => {
      created(receipt.id);
      return "Programma settimanale salvato.";
    });
  }
  return <form className="booking-form" onSubmit={save}>
    <h3>Nuovo gruppo</h3><fieldset>
      <label>Nome del gruppo<input name="name" maxLength={100} required/></label>
      <label>Terapista<select name="therapist" required>{options(resources.filter(r => r.active && r.kind === "THERAPIST"))}</select></label>
      <label>Stanza<select value={roomId} onChange={e => {
        setRoomId(e.target.value); setCapacity(String(rooms.find(r => r.id === e.target.value)?.capacity ?? ""));
      }}>{rooms.map(r => <option key={r.id} value={r.id}>{r.name} · {r.capacity} posti</option>)}</select></label>
      <label>Posti per seduta<input type="number" min="1" max={rooms.find(r => r.id === roomId)?.capacity ?? undefined}
        value={capacity} onChange={e => setCapacity(e.target.value)} required/></label>
      <label>Durata (minuti)<input type="number" min="1" max="1440" name="duration" defaultValue="60" required/></label>
      <div className="full"><h4>Orari settimanali</h4>
        {slots.map((slot,i) => <div className="slot-row" key={i}>
          <label>Giorno {i+1}<select value={slot.weekday} onChange={e => setSlots(slots.map((s,n) => n===i ? {...s,weekday:Number(e.target.value)} : s))}>
            {weekdays.map((day,n) => <option key={day} value={n+1}>{day}</option>)}</select></label>
          <label>Ora {i+1}<input type="time" required value={slot.starts} onChange={e => setSlots(slots.map((s,n) => n===i ? {...s,starts:e.target.value} : s))}/></label>
          {slots.length>1 && <button className="secondary" type="button" aria-label={"Rimuovi orario "+(i+1)}
            onClick={() => setSlots(slots.filter((_,n) => n!==i))}>Rimuovi</button>}
        </div>)}
        <button type="button" className="secondary" onClick={() => setSlots([...slots,{weekday:1,starts:"09:00"}])}>Aggiungi orario</button>
      </div>
      <div className="actions full"><button>Salva programma</button><button type="button" className="secondary" onClick={close}>Chiudi</button></div>
    </fieldset>
  </form>;
}

function seatCount(count: number, singular: string, plural: string) {
  return count + (count === 1 ? " posto " + singular : " posti " + plural);
}

function Memberships({data, schedule, submit}: {data: Month; schedule: Schedule; submit: Submit}) {
  const [creating,setCreating] = useState(false);
  const subscriptions = data.subscriptions.filter(s => s.scheduleId === schedule.id);
  const eligible = data.patients.filter(p => p.active && !subscriptions.some(s => s.patientId === p.id));
  const first = new Date(data.month+"-01T12:00:00Z");
  first.setUTCDate(0);
  const previousEnd = first.toISOString().slice(0,10);
  const previousStart = previousEnd.slice(0,7)+"-01";
  const maxDate = previousEnd < data.today ? previousEnd : data.today;
  function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    void submit("/subscriptions",{scheduleId:schedule.id,patientId:f.get("patient"),registeredOn:f.get("registeredOn")},() => {
      setCreating(false);
      return "Abbonamento registrato.";
    });
  }
  return <div className="group-block">
    <div className="agenda-head"><h3>Abbonamenti e iscrizioni</h3>
      {!creating && eligible.length>0 && previousStart<=maxDate && <button className="secondary" onClick={() => setCreating(true)}>Nuovo abbonamento</button>}
    </div>
    {previousStart>maxDate && <p>Le sottoscrizioni per questo mese iniziano il {dateLabel(previousStart)}.</p>}
    {creating && <form className="booking-form" onSubmit={subscribe}><fieldset>
      <label>Paziente<select name="patient" required>{options(eligible)}</select></label>
      <label>Data di sottoscrizione<input type="date" name="registeredOn" min={previousStart} max={maxDate}
        defaultValue={data.today >= previousStart && data.today <= previousEnd ? data.today : ""} required/></label>
      <p className="full">L’abbonamento copre il mese selezionato. L’iscrizione assegna un posto in ciascuna seduta.</p>
      <div className="actions full"><button>Conferma abbonamento</button>
        <button type="button" className="secondary" onClick={() => setCreating(false)}>Chiudi</button></div>
    </fieldset></form>}
    {subscriptions.length===0 && <p>Nessun abbonamento per questo gruppo nel mese.</p>}
    <ul className="visits">{subscriptions.map(s => <li key={s.id}><div><strong>{nameOf(data.patients,s.patientId)}</strong>
      <p>{dateLabel(s.monthStart)} – {dateLabel(s.monthEnd)} · {s.enrolled ? "Iscrizione confermata" : "Da iscrivere"}</p></div>
      {!s.enrolled && <button onClick={() => void submit("/enrollments",{subscriptionId:s.id},r => "Iscrizione confermata per "+r.affected+" sedute.")}>Iscrivi al gruppo</button>}
    </li>)}</ul>
  </div>;
}

function CancelSession({id,submit}:{id:string;submit:Submit}) {
  const [open,setOpen]=useState(false);
  if (!open) return <button className="secondary" onClick={()=>setOpen(true)}>Annulla seduta del centro</button>;
  function confirm(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason=new FormData(event.currentTarget).get("reason");
    void submit("/group-sessions/"+id+"/cancel",{reason},r=>{
      setOpen(false);
      return r.affected ? "Seduta annullata. Stanza e terapista liberati." : "Annullamento già registrato.";
    });
  }
  return <form className="booking-form" onSubmit={confirm}><h4>Annullamento della seduta</h4>
    <p>Stanza e terapista torneranno disponibili. Verrà creata una seduta aggiuntiva da pianificare.</p>
    <fieldset><label>Motivo (facoltativo)<input name="reason" maxLength={300}/></label>
      <div className="actions full"><button>Conferma annullamento</button>
        <button type="button" className="secondary" onClick={()=>setOpen(false)}>Mantieni seduta</button></div>
    </fieldset></form>;
}

function CancelledRoster({additional,rows,timezone}:{additional:Additional;rows:Snapshot[];timezone:string}) {
  const at=new Intl.DateTimeFormat("it-IT",{dateStyle:"short",timeStyle:"short",timeZone:timezone}).format(new Date(additional.cancelledAt));
  return <div><h4>Seduta annullata dal centro</h4><p>{at} · {additional.cancelledBy}{additional.reason && " · "+additional.reason}</p>
    <h4>Partecipanti al momento dell’annullamento</h4>
    {!rows.length && <p>Nessun partecipante alla data di annullamento.</p>}
    <ul className="visits">{rows.map(p=><li key={p.participationId}><div><strong>{p.patientName}</strong>
      <p>{{ORDINARY_EXPECTED:"Iscritto atteso",ORDINARY_ABSENT:"Iscritto già assente",RECOVERY_GUEST:"Ospite in recupero"}[p.category]}
      {p.category==="RECOVERY_GUEST" && (p.offerState==="ACCEPTED"?" · Prenotato, tentativo "+p.attempt:" · Posto riservato")+" · Da riconciliare"}
      {p.category==="ORDINARY_ABSENT" && p.rightId && " · Assenza personale comunicata"}</p></div></li>)}</ul></div>;
}

function Sessions({data,schedule,submit}: {data: Month; schedule: Schedule; submit: Submit}) {
  const sessions = data.sessions.filter(s => s.scheduleId===schedule.id);
  const [selected,setSelected] = useState("");
  const [noticeFor,setNoticeFor] = useState("");
  const session = sessions.find(s => s.id===selected) ?? sessions[0];
  const participants = data.participants.filter(p => p.sessionId===session?.id);
  const extras = data.additionalSessions.filter(a=>sessions.some(s=>s.id===a.originSessionId));
  const additional = extras.find(a=>a.originSessionId===session?.id);
  const completed = session && Date.parse(session.endsAt)<=Date.now();
  return <div className="group-block"><div className="agenda-head"><h3>Sedute del mese</h3>
    <button className="secondary" onClick={() => void submit("/group-schedules/"+schedule.id+"/materializations",{month:data.month},
      r => r.affected ? r.affected+" sedute generate." : "Sedute già presenti nel calendario.")}>Genera sedute del mese</button></div>
    {session ? <>
      <label className="session-select">Seduta<select value={session.id} onChange={e => setSelected(e.target.value)}>
        {sessions.map(s => <option key={s.id} value={s.id}>{dateLabel(s.sessionDate)} · {s.starts.slice(0,5)} · {s.cancelled ? "Annullata" : s.occupied+"/"+s.capacity+" posti occupati"}</option>)}
      </select></label>
      {additional ? <CancelledRoster additional={additional} rows={data.cancellationParticipants.filter(p=>p.additionalId===additional.id)} timezone={data.timezone}/> : <>
      <p>{seatCount(session.capacity-session.occupied,"libero","liberi")} su {session.capacity} · Presenti {session.present} · Assenti {session.absent}{session.policyVersion?" · Capienza da regole v"+session.policyVersion:""}</p>
      <h4>Registro presenze</h4>
      {participants.length===0 && <p>Nessun partecipante iscritto alla seduta.</p>}
      {!completed && participants.length>0 && <p>Il registro apre al termine della seduta.</p>}
      <ul className="visits">{participants.map(p => <li key={p.id}><div><strong>{nameOf(data.patients,p.patientId)}</strong>
        <p>{{HELD:"Posto riservato",EXPECTED:"Presenza da registrare",PRESENT:"Presente",ABSENT:"Assente"}[p.status]}</p></div>
        {p.recoveryOfferId && <span>Recupero</span>}
        {!p.recoveryOfferId && !p.personalAbsence && p.status!=="PRESENT" && (noticeFor===p.id ?
          <NoticeForm id={p.id} submit={submit} close={()=>setNoticeFor("")}/> :
          <button className="secondary" onClick={()=>setNoticeFor(p.id)}>Comunica assenza</button>)}
        {(p.status==="PRESENT" || p.status==="ABSENT") && <CorrectionForm key={p.id+p.status} id={p.id}
          target={p.status==="PRESENT"?"ABSENT":(!completed && !p.recoveryOfferId?"EXPECTED":"PRESENT")} submit={submit}/>}
        {p.personalAbsence && <span>Assenza comunicata</span>}
        {completed && !p.recoveryOfferId && p.status==="EXPECTED" && <div className="actions">{["PRESENT","ABSENT"].map(status =>
          <button key={status} className={status==="ABSENT"?"secondary":undefined} onClick={() => void submit("/participations/"+p.id+"/attendance",{status},
            () => "Esito registrato per "+nameOf(data.patients,p.patientId)+".")}>{status==="PRESENT"?"Segna presente":"Segna assente"}</button>)}</div>}
      </li>)}</ul>
      {!participants.some(p=>p.status==="PRESENT" || (p.recoveryOfferId && p.status==="ABSENT")) &&
        <CancelSession key={session.id} id={session.id} submit={submit}/>}</>}
    </> : <p>Nessuna seduta generata per il mese selezionato.</p>}
    {extras.length>0 && <><h4>Sedute aggiuntive da pianificare</h4><ul className="visits">
      {extras.map(a=>{const origin=sessions.find(s=>s.id===a.originSessionId)!;
        return <li key={a.id}><div><strong>Da pianificare</strong><p>Per la seduta del {dateLabel(origin.sessionDate)} alle {origin.starts.slice(0,5)}</p></div>
          {origin.id!==session?.id && <button className="secondary" onClick={()=>setSelected(origin.id)}>Vedi annullamento del {dateLabel(origin.sessionDate)}</button>}</li>;
      })}</ul></>}
  </div>;
}

export function Groups({csrf}: {csrf: string}) {
  const [recoveries,setRecoveries] = useState(false);
  const [month,setMonth] = useState("");
  const [groupId,setGroup] = useState("");
  const [data,setData] = useState<Month | null>(null);
  const [create,setCreate] = useState(false);
  const {revision,setRevision,pending,notice,setNotice,error,setError,submit}=useCommand(csrf);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch("/api/v1/groups"+(month ? "?month="+month : ""),{signal:controller.signal,cache:"no-store"})
      .then(async r => { if (!r.ok) throw new Error(); return await r.json() as Month; })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(() => { if (!controller.signal.aborted) setError("Impossibile caricare il calendario."); });
    return () => controller.abort();
  },[month,revision]);
  const schedule=data?.schedules.find(s=>s.id===groupId) ?? data?.schedules[0];
  return <section className="agenda groups" aria-labelledby="groups-title"><h2 id="groups-title">Ginnastica posturale di gruppo</h2>
    <nav className="workspace-nav" aria-label="Gestione posturale">
      <button aria-pressed={!recoveries} onClick={()=>{setRecoveries(false);setNotice("");setError("");}}>Programmi e presenze</button>
      <button aria-pressed={recoveries} onClick={()=>{setRecoveries(true);setNotice("");setError("");}}>Recuperi e simulatore</button>
    </nav>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error} <button className="secondary" onClick={()=>setRevision(n=>n+1)}>Aggiorna dati</button></p>}
    {!data && !error && <p role="status">Caricamento calendario…</p>}
    {data && <fieldset className="group-controls" disabled={pending}><div className="agenda-filters">
      <label>Mese di attività<input type="month" value={month || data.month} onChange={e=>{
        if (e.target.value) {setMonth(e.target.value);setData(null);setNotice("");}
      }}/></label>
      {!recoveries && schedule && <label>Gruppo<select value={schedule.id} onChange={e=>{setGroup(e.target.value);setNotice("");}}>{options(data.schedules)}</select></label>}
      <button className="secondary" onClick={()=>setRevision(n=>n+1)}>Aggiorna calendario</button>
      {!recoveries && !create && <button className="secondary" onClick={()=>{setCreate(true);setError("");setNotice("");}}>Nuovo gruppo</button>}
    </div>
    {recoveries ? <RecoveryPanel data={data} revision={revision} submit={submit}/> : create ? <ScheduleForm resources={data.resources} submit={submit} close={()=>setCreate(false)} created={id=>{setGroup(id);setCreate(false);}}/> :
      schedule ? <>
        <h3>{schedule.name}</h3><p>{nameOf(data.resources,schedule.therapistId)} · {nameOf(data.resources,schedule.roomId)} · {schedule.durationMinutes} min · {schedule.capacity} {schedule.capacity === 1 ? "posto" : "posti"}</p>
        <p>{data.slots.filter(s=>s.scheduleId===schedule.id).map(s=>weekdays[s.weekday-1]+" "+s.starts.slice(0,5)).join(" · ")}</p>
        <Memberships key={data.month+schedule.id} data={data} schedule={schedule} submit={submit}/>
        <Sessions key={schedule.id+data.month} data={data} schedule={schedule} submit={submit}/>
      </> : <p>Crea un gruppo per pianificare le sedute e aprire le iscrizioni.</p>}
    </fieldset>}
  </section>;
}
