import { useEffect,useState } from "react";
import type { FormEvent } from "react";
import { useCommand } from "./useCommand";
import type { Submit } from "./useCommand";
import { date,euro,exportReport,kindLabel,patientName } from "./financialReport";
import type { Payment,Position,Report } from "./financialReport";

function localToday() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
type Editor = {action:"price"|"collect"|"correct"; position:Position; payment?:Payment};
function MoneyForm({editor,submit,pending,close}:{editor:Editor;submit:Submit;pending:boolean;close:()=>void}) {
  const {action,position:p,payment}=editor;
  const prior=payment?.amount??p.amountDue;
  const title=action==="price"?"Registra dovuto":action==="collect"?"Registra incasso":payment?"Rettifica incasso":"Rettifica dovuto";
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const field=(name:string)=>String(data.get(name)??"").trim();
    const amount=field("amount").replace(",",".");
    const target={id:p.id,kind:p.kind,version:p.version,amount};
    const done=(message:string)=>{close();return message;};
    if(action==="price") await submit("/admin/obligations",{subscriptionId:p.id,amount,terms:field("terms"),dueOn:field("dueOn")||null},()=>done("Dovuto registrato."));
    if(action==="collect") await submit("/admin/payments",{...target,paidOn:field("paidOn"),method:field("method")},()=>done("Incasso registrato."));
    if(action==="correct") await submit("/admin/corrections",{...target,paymentId:payment?.id??null,reason:field("reason")},()=>done("Rettifica registrata."));
  }
  return <form className="booking-form no-print" onSubmit={save}>
    <h4>{title}</h4>
    {action==="correct" && <p>Importo attuale <strong>{euro(prior!)}</strong>{payment && " · "+date(payment.paidOn)+" · "+payment.method}</p>}
    <fieldset disabled={pending}>
      <label>{action==="correct"?"Importo corretto (€)":action==="collect"?"Importo incassato (€)":"Importo dovuto (€)"}
        <input name="amount" inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" required
          defaultValue={action==="collect"?p.remaining??"":action==="correct"?prior??"":""}/></label>
      {action==="price" && <><label>Condizioni concordate<input name="terms" maxLength={300} required/></label>
        <label>Scadenza concordata (facoltativa)<input name="dueOn" type="date"/></label></>}
      {action==="collect" && <><label>Data incasso<input name="paidOn" type="date" defaultValue={localToday()} max={localToday()} required/></label>
        <label>Modalità di incasso<input name="method" maxLength={80} required/></label></>}
      {action==="correct" && <label>Motivo della rettifica<input name="reason" maxLength={300} required/></label>}
      <div className="actions full"><button type="submit">Conferma {action==="correct"?"rettifica":action==="collect"?"incasso":"dovuto"}</button>
        <button type="button" className="secondary" onClick={close}>Chiudi</button></div>
    </fieldset>
  </form>;
}

export function Administration({csrf}:{csrf:string}) {
  const today=localToday(), month=today.slice(0,7);
  const [from,setFrom]=useState(month+"-01");
  const [to,setTo]=useState(()=>month+"-"+new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate());
  const [patient,setPatient]=useState("");
  const [patients,setPatients]=useState<Report["patients"]>([]);
  const [editor,setEditor]=useState<Editor|null>(null);
  const [loaded,setLoaded]=useState<{key:string;data:Report}|null>(null);
  const [readError,setReadError]=useState("");
  const cmd=useCommand(csrf);
  const query=new URLSearchParams({from,to,...(patient?{patientId:patient}:{})}).toString();
  const key=query+"#"+cmd.revision;
  const report=loaded?.key===key?loaded.data:null;
  const valid=from.length===10 && to.length===10 && from<=to;
  useEffect(()=>{
    const abort=new AbortController();
    setEditor(null); setReadError("");
    if(valid) void (async()=>{
      try {
        const res=await fetch("/api/v1/admin/report?"+query,{signal:abort.signal,cache:"no-store"});
        if(!res.ok) throw new Error((await res.json()).detail||"Riepilogo indisponibile.");
        const data:Report=await res.json();
        if(!abort.signal.aborted){setLoaded({key,data});setPatients(data.patients);}
      } catch(err) { if(!abort.signal.aborted) setReadError(err instanceof Error?err.message:"Riepilogo indisponibile."); }
    })();
    return ()=>abort.abort();
  },[key,query,valid]);
  function edit(e:Editor) {cmd.setNotice("");cmd.setError("");setEditor(e);}
  return <section className="agenda administration" aria-labelledby="admin-title">
    <h2 id="admin-title">Amministrazione</h2>
    <fieldset className="group-controls no-print" disabled={cmd.pending}><div className="agenda-filters">
      <label>Dal<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>Al<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
      <label>Paziente<select value={patient} onChange={e=>setPatient(e.target.value)}><option value="">Tutti i pazienti</option>
        {patients.map(p=><option key={p.id} value={p.id}>{p.name}{patients.some(x=>x.id!==p.id&&x.name===p.name)?" · "+p.id.slice(0,8):""}</option>)}</select></label>
      <button className="secondary" onClick={()=>{cmd.setError("");cmd.setRevision(n=>n+1);}}>Aggiorna</button>
    </div></fieldset>
    {!valid && <p role="alert">Indica un intervallo di date valido.</p>}
    {cmd.error && <p className="no-print" role="alert">{cmd.error}</p>}
    {readError && <p role="alert">{readError}</p>}
    {cmd.notice && <p className="no-print" role="status">{cmd.notice}</p>}
    {!report && valid && !readError && <p role="status">Caricamento del riepilogo…</p>}
    {report && <>
      <p className="report-caption">{report.organization} · {date(report.from)} – {date(report.to)} · {patientName(report)}</p>
      <dl className="money-totals">
        <div><dt>Dovuto di competenza</dt><dd>{euro(report.totals.due)}</dd></div>
        <div><dt>Incassato nel periodo</dt><dd>{euro(report.totals.collected)}</dd></div>
        <div><dt>Residuo attuale di competenza</dt><dd>{euro(report.totals.outstanding)}</dd></div>
      </dl>
      <p>Il dovuto segue la data della visita o il primo giorno del mese di abbonamento. Il residuo comprende anche gli incassi successivi.</p>
      <div className="actions report-actions no-print"><button className="secondary" onClick={()=>exportReport(report)}>Esporta CSV</button>
        <button className="secondary" onClick={()=>window.print()}>Stampa riepilogo</button></div>
      <h3>Posizioni economiche</h3>
      {report.positions.length===0 && <p className="empty">Nessuna visita, quota o incasso per i filtri scelti.</p>}
      {report.positions.map(p=>{
        const payments=report.payments.filter(e=>e.positionId===p.id && e.kind===p.kind);
        const corrections=report.corrections.filter(e=>e.positionId===p.id && e.kind===p.kind);
        const selected=editor?.position.id===p.id && editor.position.kind===p.kind;
        return <article className="money-position" key={p.kind+p.id}>
          <h4>{p.patient} · {p.label}</h4>
          <p>{kindLabel(p.kind)} · Competenza {date(p.periodOn)}{p.dueOn && " · Scadenza "+date(p.dueOn)}</p>
          {p.terms && <p>{p.terms}</p>}
          {p.amountDue===null?<p><strong>Dovuto da definire</strong></p>:<p><strong>Dovuto {euro(p.amountDue)}</strong> · Incassato {euro(p.paid)} · Residuo {euro(p.remaining!)}</p>}
          {payments.map(e=><div className="money-entry" key={e.id}>
            <span>Incasso del {date(e.paidOn)} · {e.method} · {euro(e.amount)}{(e.paidOn<from||e.paidOn>to)?" · Fuori periodo":""}</span>
            {!editor && <button className="secondary no-print" onClick={()=>edit({action:"correct",position:p,payment:e})}>Rettifica incasso</button>}
          </div>)}
          {corrections.length>0 && <><h5>Storico rettifiche</h5><ul>{corrections.map(c=>{
            const receipt=payments.find(e=>e.id===c.paymentId);
            return <li key={c.id}>
            {new Date(c.recordedAt).toLocaleString("it-IT",{timeZone:report.timezone})} · {c.actor} · {receipt?"Incasso del "+date(receipt.paidOn)+" · "+receipt.method:"Dovuto"} da {euro(c.previousAmount)} a {euro(c.newAmount)} · {c.reason}
          </li>;})}</ul></>}
          {!editor && <div className="actions no-print">
            {p.amountDue===null?<button onClick={()=>edit({action:"price",position:p})}>Registra dovuto</button>:<>
              {Number(p.remaining)>0 && <button onClick={()=>edit({action:"collect",position:p})}>Registra incasso</button>}
              <button className="secondary" onClick={()=>edit({action:"correct",position:p})}>Rettifica dovuto</button></>}
          </div>}
          {selected && <MoneyForm editor={editor} pending={cmd.pending} submit={cmd.submit} close={()=>setEditor(null)}/>}
        </article>;
      })}
    </>}
  </section>;
}
