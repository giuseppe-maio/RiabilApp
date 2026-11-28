import { useEffect, useState } from "react";
import type { Submit } from "./useCommand";
import { labels } from "./Recoveries";

export type ReviewCase={id:string;participationId:string;patient:string;groupName:string;sessionDate:string;beforeStatus:string;
  requestedStatus:string;state:string;actor:string;reason:string;createdAt:string;closedBy:string|null;resolution:string|null;effect:string};
type Preview={token:string;caseId:string|null;beforeStatus:string;requestedStatus:string;rightState:string|null;
  offers:{id:string;sequenceNo:number;groupName:string;startsAt:string;state:string}[];
  conflicts:{eventId:string;label:string;startsAt:string}[];action:string;effect:string};
const outcome=(s:string)=>s==="EXPECTED"?"Atteso":labels[s]??s;
const stamp=(at:string)=>new Date(at).toLocaleString("it-IT",{timeZone:"Europe/Rome",dateStyle:"short",timeStyle:"short"});

export function CorrectionForm({id,target,submit,review=false}:{id:string;target:string;submit:Submit;review?:boolean}) {
  const [open,setOpen]=useState(false),[revision,refresh]=useState(0);
  const [preview,setPreview]=useState<Preview|null>(null),[error,setError]=useState("");
  useEffect(()=>{
    if(!open)return;
    const ctrl=new AbortController();
    setError("");setPreview(null);
    fetch("/api/v1/participations/"+id+"/correction?status="+target,{signal:ctrl.signal,cache:"no-store"})
      .then(async r=>{const v=await r.json();if(!r.ok)throw new Error(v.detail||"Anteprima non disponibile.");return v;})
      .then(v=>{if(!ctrl.signal.aborted)setPreview(v);}).catch(e=>{if(!ctrl.signal.aborted)setError(e.message);});
    return ()=>ctrl.abort();
  },[open,id,target,revision]);
  if(!open)return <button className="secondary" onClick={()=>setOpen(true)}>{review?"Riesamina pratica":"Rettifica esito"}</button>;
  return <div className="correction"><h4>Anteprima della rettifica</h4>
    {error && <p role="alert">{error}</p>}{!error && !preview && <p>Caricamento…</p>}
    {preview && <><p><strong>{outcome(preview.beforeStatus)} → {outcome(target)}</strong></p><p>{preview.effect}</p>
      {preview.rightState && <p>Diritto di recupero · {outcome(preview.rightState)}</p>}
      {preview.offers.map(o=><p key={o.id}>Proposta {o.sequenceNo} · {o.groupName} · {stamp(o.startsAt)} · {outcome(o.state)}</p>)}
      {preview.conflicts.map(c=><p key={c.eventId}>{c.label} · {stamp(c.startsAt)}</p>)}
      {(!preview.caseId || preview.action==="APPLY") && <form onSubmit={e=>{
        e.preventDefault();const reason=new FormData(e.currentTarget).get("reason");
        void submit("/participations/"+id+"/correction",{status:target,preview:preview.token,reason},()=>{
          setOpen(false);return preview.action==="APPLY"?"Esito rettificato.":"Pratica aperta in Gestione quotidiana.";
        });
      }}><label>Motivo della rettifica<input name="reason" required maxLength={250}/></label>
        <button>{preview.action==="APPLY"?"Conferma rettifica":"Apri pratica da verificare"}</button></form>}
      {preview.caseId && preview.action==="REVIEW" && <p>Pratica aperta. Gli impegni collegati richiedono verifica.</p>}</>}
    <div className="actions"><button className="secondary" onClick={()=>refresh(n=>n+1)}>Rileggi anteprima</button>
      <button className="secondary" onClick={()=>setOpen(false)}>Chiudi anteprima</button></div></div>;
}

export function CaseList({cases,submit}:{cases:ReviewCase[];submit:Submit}) {
  return <><h3>Rettifiche del registro</h3>{!cases.length && <p>Nessuna rettifica registrata.</p>}
    <ul className="visits">{cases.map(c=><li key={c.id}><div><strong>{c.patient} · {c.groupName}</strong>
      <p>{c.sessionDate.split("-").reverse().join("/")} · {outcome(c.beforeStatus)} → {outcome(c.requestedStatus)} ·
        {" "+({APPLIED:"Rettifica applicata",REVIEW:"Da verificare",KEPT:"Esito originario confermato"}[c.state])}</p>
      <p>{c.reason} · {c.actor} · {stamp(c.createdAt)}</p>{c.resolution && <p>{c.resolution} · {c.closedBy}</p>}
      {c.state==="REVIEW" && <><p>{c.effect}</p><CorrectionForm id={c.participationId} target={c.requestedStatus} review submit={submit}/>
        <details><summary>Mantieni l’esito registrato</summary><form onSubmit={e=>{
          e.preventDefault();void submit("/attendance-corrections/"+c.id+"/keep",{reason:new FormData(e.currentTarget).get("reason")},()=>"Pratica chiusa con conferma dell’esito originario.");
        }}><label>Motivo della chiusura<input required maxLength={250} name="reason"/></label><button>Conferma chiusura</button></form></details></>}
    </div></li>)}</ul></>;
}
