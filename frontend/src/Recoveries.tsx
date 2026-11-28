import {availabilityData,AvailabilityFields} from "./Availability";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Month } from "./Groups";
import type { Submit } from "./useCommand";

type Right = { policyVersion:number|null; id:string; originId:string; patient:string; groupName:string; sessionDate:string; priorityAt:string;
  communicatedAt:string; expiresAt:string; availableFrom:string|null; availabilityQuality:string|null; unavailableFrom:string|null; unavailableThrough:string|null; endQuality:string|null; state:string; reason:string|null };
type Offer = { policyVersion:number|null; deliveryChannel:string|null; id:string; rightId:string; groupName:string; startsAt:string; endsAt:string; state:string; delivery:string;
  deadline:string|null; replyToken:string; reply:string|null; receivedAt:string|null; attempt:number|null; sequenceNo:number;
  responseMinutes:number; participationStatus:string };
type Board = { now:string; simulated:boolean; rights:Right[]; offers:Offer[] };

export const labels:Record<string,string>={WITHDRAWN:"Ritirato per rettifica",TO_RECONCILE:"Da riconciliare per annullamento del centro",CENTER_CANCELLED:"Seduta annullata dal centro",WAITING:"In attesa",OFFERED:"Proposta aperta",BOOKED:"Recupero prenotato",
  SATISFIED:"Recupero svolto",FORFEITED:"Diritto decaduto",NO_RESPONSE:"Mancata risposta",SUBSCRIPTION_END:"Fine abbonamento",
  LAST_RECOVERY_MISSED:"Ultimo recupero mancato",PENDING:"In attesa di consegna",DELIVERED:"Consegnata",UNKNOWN:"Consegna incerta",
  FAILED:"Consegna fallita",OPEN:"Aperta",ACCEPTED:"Accettata",DECLINED:"Rifiutata",NO_RESPONSE_TIMEOUT:"Scaduta senza risposta",
  SESSION_STARTED:"Seduta iniziata",INCOMPATIBLE:"Disponibilità da verificare",PRESENT:"Presente",ABSENT:"Assente",RELEASED:"Posto liberato"};
export const matchReason:Record<string,string>={SELECTED:"Primo diritto idoneo in FIFO",FIFO_WAIT:"Precede un altro diritto idoneo",ELIGIBLE:"Idoneo",FULL:"Posti esauriti",SESSION_UNAVAILABLE:"Seduta indisponibile",
  SUBSCRIPTION_PERIOD:"Fuori abbonamento",INCOMPATIBLE_SESSION:"Seduta incompatibile",CHECK_AVAILABILITY:"Disponibilità da verificare",
  RESOURCES:"Risorse indisponibili",UNDER_REVIEW:"Rettifica in verifica",PATIENT_BUSY:"Paziente già impegnato",ALREADY_PROPOSED:"Seduta già proposta"};
function stamp(value:string) {
  return new Intl.DateTimeFormat("it-IT",{dateStyle:"short",timeStyle:"medium",timeZone:"Europe/Rome"}).format(new Date(value));
}
function inputTime(date:Date) {
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

export function NoticeForm({id,submit,close}:{id:string;submit:Submit;close:()=>void}) {
  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    void submit("/participations/"+id+"/personal-absence",{
      communicatedAt:new Date(String(f.get("at"))).toISOString(),...availabilityData(f)
    },r=>{close();return r.affected ? "Assenza comunicata. Diritto registrato." : "Assenza già comunicata.";});
  }
  return <form className="booking-form" onSubmit={save}><fieldset>
    <label>Comunicata il (ora del dispositivo)<input type="datetime-local" name="at" defaultValue={inputTime(new Date())} required/></label>
    <AvailabilityFields/>
    <div className="actions full"><button>Conferma comunicazione</button><button className="secondary" type="button" onClick={close}>Chiudi</button></div>
  </fieldset></form>;
}

function RightAvailability({right,submit}:{right:Right;submit:Submit}) {
  const [edit,setEdit]=useState(false);
  if(!edit) return <button className="secondary" onClick={()=>setEdit(true)}>Aggiorna disponibilità</button>;
  return <form className="booking-form" onSubmit={e=>{
    e.preventDefault();
    void submit("/recovery-rights/"+right.id+"/availability",availabilityData(new FormData(e.currentTarget)),()=>{
      setEdit(false);return "Disponibilità aggiornata.";
    });
  }}><fieldset><AvailabilityFields right={right}/><div className="actions full"><button>Salva disponibilità</button>
    <button type="button" className="secondary" onClick={()=>setEdit(false)}>Chiudi</button></div></fieldset></form>;
}

function OfferCard({offer:o,patient,now,submit}:{offer:Offer;patient:string;now:string;submit:Submit}) {
  const [defer,setDefer]=useState(false);
  const base="/recovery-offers/"+o.id;
  function advance(to:string) { void submit("/recovery-simulator/advance",{to},()=>"Orologio dei recuperi avanzato."); }
  function respond(decision:string) {
    void submit(base+"/response",{token:o.replyToken,decision,defer},r=>r.affected ?
      "Risposta acquisita. Consulta l’esito della proposta." : "Proposta già gestita.");
  }
  return <li><div className="recovery-card"><h4>{patient} · Proposta {o.sequenceNo}</h4>
    <p>{o.groupName} · {stamp(o.startsAt)} · <strong>{labels[o.state]}</strong> · {o.policyVersion?"Regole v"+o.policyVersion:"Termine di prova individuale"}</p>
    <p>{labels[o.delivery]} · {o.deadline ? "Termine "+stamp(o.deadline) : "Finestra di prova "+o.responseMinutes+" min dalla consegna"}</p>
    {o.deliveryChannel==="PHONE" && o.state==="OPEN" && <p>Registra la risposta telefonica in Regole e comunicazioni.</p>}
    {o.receivedAt && <p>{o.reply==="ACCEPT"?"Accettazione":"Rifiuto"} ricevuto il {stamp(o.receivedAt)}.</p>}
    {o.state==="OPEN" && o.delivery!=="DELIVERED" && <div className="actions">
      {[["DELIVERED","Simula consegna"],["FAILED","Consegna fallita"],["UNKNOWN","Consegna incerta"]].map(([outcome,title])=>
        <button key={outcome} className={outcome==="DELIVERED"?undefined:"secondary"} onClick={()=>void submit(base+"/delivery",{outcome},()=>"Esito di consegna registrato.")}>{title}</button>)}
    </div>}
    {o.state==="OPEN" && o.deadline && <>
      {!o.reply && o.deliveryChannel!=="PHONE" && <><label className="inline-check"><input type="checkbox" checked={defer} onChange={e=>setDefer(e.target.checked)}/>Elabora la risposta in seguito</label>
        <div className="actions"><button onClick={()=>respond("ACCEPT")}>Simula accettazione</button>
          <button className="secondary" onClick={()=>respond("DECLINE")}>Simula rifiuto</button></div></>}
      {Date.parse(now)<Date.parse(o.deadline) && <button className="secondary" onClick={()=>advance(o.deadline!)}>Avanza al termine della proposta</button>}
    </>}
    {o.state==="ACCEPTED" && <p>Tentativo {o.attempt} di 2 · {labels[o.participationStatus] ?? "In programma"}</p>}
    {o.state==="ACCEPTED" && o.participationStatus==="EXPECTED" && <div className="actions">
      {Date.parse(now)<Date.parse(o.endsAt) ? <button className="secondary" onClick={()=>advance(o.endsAt)}>Avanza a fine seduta</button> :
        [["PRESENT","Segna recupero svolto"],["ABSENT","Segna recupero mancato"]].map(([status,title])=><button key={status}
          className={status==="ABSENT"?"secondary":undefined} onClick={()=>void submit(base+"/attendance",{status},()=>"Esito del recupero registrato.")}>{title}</button>)}
    </div>}
  </div></li>;
}

export function RecoveryPanel({data,revision,submit}:{data:Month;revision:number;submit:Submit}) {
  const [board,setBoard]=useState<Board|null>(null);
  const [preview,setPreview]=useState<{patient:string;reason:string;version:number|null}[]|null>(null);
  const [previewError,setPreviewError]=useState("");
  async function simulateMatch(session:string) {
    setPreview(null);setPreviewError("");
    try {
      const r=await fetch("/api/v1/rules/match-preview?sessionId="+encodeURIComponent(session),{cache:"no-store"});
      if(!r.ok) throw new Error();
      setPreview(await r.json());
    } catch {setPreviewError("Anteprima non disponibile.");}
  }
  const [error,setError]=useState(false);
  useEffect(()=>{
    setPreview(null);
    const ctrl=new AbortController();
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response=await fetch("/api/v1/recoveries",{cache:"no-store",signal:ctrl.signal});
        if(!response.ok) throw new Error();
        const value:Board=await response.json();
        if(active){setBoard(value);setError(false);}
      } catch { if(active) setError(true); }
      if(active) timer=setTimeout(load,4000);
    }
    void load();
    return ()=>{active=false;clearTimeout(timer);ctrl.abort();};
  },[revision]);
  if(!board) return <p role={error?"alert":"status"}>{error?"Impossibile leggere i recuperi.":"Caricamento recuperi…"}</p>;
  const candidates=data.sessions.filter(s=>!s.cancelled && s.occupied<s.capacity && Date.parse(s.startsAt)>Date.parse(board.now));
  const waiting=board.rights.filter(r=>r.state==="WAITING");
  function propose(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    void submit("/recovery-match-runs",{sessionId:f.get("session"),responseMinutes:f.get("minutes")?Number(f.get("minutes")):null},r=>
      r.affected?"Posto riservato. La proposta è nel simulatore.":"Nessun diritto compatibile per la seduta.");
  }
  function rightRow(r:Right) {return <li key={r.id}><div><strong>{r.patient}</strong> · {labels[r.state]}
    <p>{r.groupName} · Seduta del {r.sessionDate.split("-").reverse().join("/")} · Priorità {stamp(r.priorityAt)}</p>
    <p>{r.policyVersion?"Regole v"+r.policyVersion:"Regole precedenti alla pubblicazione"} · Comunicata il {stamp(r.communicatedAt)} · Fine abbonamento {stamp(r.expiresAt)}</p>
    {r.reason && <p>{labels[r.reason]}</p>}
    {r.availableFrom && <p>Prima disponibilità {r.availableFrom} · {r.availabilityQuality==="CERTAIN"?"Certa":"Stimata, da verificare"}</p>}
    {r.unavailableFrom && <p>Indisponibile dal {r.unavailableFrom}{r.unavailableThrough?" al "+r.unavailableThrough:""} · {r.unavailableThrough?(r.endQuality==="CERTAIN"?"Fine certa":"Fine stimata, da verificare"):"Fine da definire"}</p>}
    {(r.state==="WAITING" || r.state==="OFFERED") && <RightAvailability right={r} submit={submit}/>}
  </div></li>;}
  return <div className="recovery-panel">
    {error && <p role="alert">Aggiornamento dei recuperi non riuscito.</p>}
    <h3>Coda FIFO</h3>{waiting.length ? <ol className="recovery-queue">{waiting.map(rightRow)}</ol> : <p>Nessun diritto in attesa.</p>}
    <h3>Proponi un posto</h3>
    {candidates.length ? <form className="booking-form" onSubmit={propose}><fieldset>
      <label>Seduta candidata<select name="session" onChange={()=>setPreview(null)} required>{candidates.map(s=><option key={s.id} value={s.id}>
        {data.schedules.find(g=>g.id===s.scheduleId)?.name} · {s.sessionDate} · {s.starts.slice(0,5)}</option>)}</select></label>
      <label>Termine di prova dalla consegna (minuti)<input type="number" name="minutes" min="1" max="2147483647" step="1" required={waiting.some(r=>!r.policyVersion) && !waiting.some(r=>r.policyVersion)}/></label>
      <p className="full">Per i diritti con regole pubblicate il centro applica i minuti della versione. Per i precedenti indica il termine di prova.</p>
      <div className="actions full"><button type="button" className="secondary" onClick={e=>void simulateMatch(String(new FormData(e.currentTarget.form!).get("session")))}>Simula abbinamento FIFO</button><button>Cerca il primo diritto idoneo</button></div></fieldset></form> : <p>Nessuna seduta disponibile nel mese selezionato.</p>}
    {previewError && <p role="alert">{previewError}</p>}
    {preview && <div><h4>Anteprima FIFO</h4>{preview.length===0?<p>Nessun diritto in attesa.</p>:<ol>{preview.map((c,i)=><li key={i}>{c.patient} · {matchReason[c.reason]}{c.version?" · Regole v"+c.version:""}</li>)}</ol>}</div>}
    <h3>Simulatore delle comunicazioni</h3>
    <p>Ora dei recuperi {stamp(board.now)} · {board.simulated?"orologio di prova fermo":"tempo reale"}. Avanzare l’orologio aggiorna tutti i recuperi del centro.</p>
    <details><summary>Orologio del simulatore</summary><form className="booking-form" onSubmit={e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      void submit("/recovery-simulator/advance",{to:new Date(String(f.get("clock"))).toISOString()},()=>"Orologio dei recuperi avanzato.");
    }}><fieldset><label>Avanza fino al (ora del dispositivo)<input type="datetime-local" required name="clock" min={inputTime(new Date(board.now))}/></label>
      <div className="actions full"><button>Avanza l’orologio</button></div></fieldset></form>
      {board.simulated && (board.rights.some(r=>["WAITING","OFFERED","BOOKED","TO_RECONCILE"].includes(r.state)) ?
        <p>Puoi riprendere il tempo reale dopo aver concluso tutti i diritti aperti.</p> :
        <button className="secondary" onClick={()=>void submit("/recovery-simulator/realtime",{},()=>"Tempo reale ripristinato.")}>Riprendi tempo reale</button>)}
    </details>
    <button className="secondary" onClick={()=>void submit("/recovery-simulator/process",{},()=>"Risposte e scadenze elaborate.")}>Elabora risposte e scadenze</button>
    {board.offers.length ? <ul className="visits">{board.offers.map(o=><OfferCard key={o.id} offer={o} now={board.now}
      patient={board.rights.find(r=>r.id===o.rightId)?.patient ?? ""} submit={submit}/>)}</ul> : <p>Nessuna proposta registrata.</p>}
    {board.rights.some(r=>r.state!=="WAITING") && <><h3>Diritti assegnati e conclusi</h3><ul className="visits">{board.rights.filter(r=>r.state!=="WAITING").map(rightRow)}</ul></>}
  </div>;
}
