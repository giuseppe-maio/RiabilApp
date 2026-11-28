import { useEffect,useState } from "react";
import type { FormEvent } from "react";
import { useCommand,type Submit } from "./useCommand";
import { AvailabilityFields,availabilityData,type Availability } from "./Availability";
import { CaseList,type ReviewCase } from "./Corrections";

type Patient=Availability & {id:string;name:string;phone:string|null;homeLocation:string|null;active:boolean;version:number};
type Resource={id:string;name:string;kind:string;opensAt:string;closesAt:string;capacity:number|null;active:boolean;version:number};
type Block={id:string;resourceId:string;startsAt:string;endsAt:string;reason:string};
type Impact={subjectId:string;eventId:string;label:string;startsAt:string;kind:string};
type Data={timezone:string;patients:Patient[];resources:Resource[];blocks:Block[];impacts:Impact[]};
const kinds:Record<string,string>={THERAPIST:"Terapista",ROOM:"Stanza",MACHINE:"Macchinario"};
const stamp=(at:string,tz:string)=>new Date(at).toLocaleString("it-IT",{timeZone:tz,dateStyle:"short",timeStyle:"short"});
function field(f:FormData,key:string){return String(f.get(key)??"").trim();}

function PatientForm({p,submit,selected}:{p?:Patient;submit:Submit;selected:(id:string)=>void}) {
  const [id]=useState(()=>p?.id??crypto.randomUUID());
  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const f=new FormData(e.currentTarget);const {quality,...dates}=availabilityData(f);
    void submit("/daily/patients/"+id,{version:p?.version??0,name:field(f,"name"),phone:field(f,"phone")||null,
      homeLocation:field(f,"home")||null,active:f.has("active"),...dates,availabilityQuality:quality},()=>{
      selected(id);return "Scheda paziente salvata.";
    });
  }
  return <form className="booking-form" onSubmit={save}><h3>{p?"Scheda paziente":"Nuovo paziente"}</h3><fieldset>
    <label>Nome e cognome<input name="name" maxLength={120} defaultValue={p?.name} required/></label>
    <label>Recapito telefonico<input name="phone" type="tel" maxLength={80} defaultValue={p?.phone??""}/></label>
    <label>Domicilio<input name="home" maxLength={250} defaultValue={p?.homeLocation??""}/></label>
    <label className="inline-check"><input type="checkbox" name="active" defaultChecked={p?.active??true}/>Paziente attivo</label>
    <AvailabilityFields right={p}/>
    <div className="actions full"><button>Salva paziente</button></div></fieldset></form>;
}

function ResourceForm({r,submit,selected}:{r?:Resource;submit:Submit;selected:(id:string)=>void}) {
  const [id]=useState(()=>r?.id??crypto.randomUUID()),[kind,setKind]=useState(r?.kind??"ROOM");
  return <form className="booking-form" onSubmit={e=>{
    e.preventDefault();const f=new FormData(e.currentTarget),cap=field(f,"capacity");
    void submit("/daily/resources/"+id,{version:r?.version??0,name:field(f,"name"),kind,opensAt:field(f,"opens"),closesAt:field(f,"closes"),
      capacity:cap?Number(cap):null,active:f.has("active")},()=>{selected(id);return "Risorsa salvata.";});
  }}><h3>{r?"Scheda risorsa":"Nuova risorsa"}</h3><fieldset>
    <label>Nome della risorsa<input name="name" maxLength={120} defaultValue={r?.name} required/></label>
    {r?<p>{kinds[kind]}</p>:<label>Categoria<select value={kind} onChange={e=>setKind(e.target.value)}><option value="ROOM">Stanza</option><option value="MACHINE">Macchinario</option></select></label>}
    <label>Disponibile dalle<input type="time" name="opens" defaultValue={r?.opensAt.slice(0,5)} required/></label>
    <label>Disponibile fino alle<input type="time" name="closes" defaultValue={r?.closesAt.slice(0,5)} required/></label>
    {kind==="ROOM" && <label>Posti per gruppi (facoltativo)<input type="number" name="capacity" min="1" step="1" defaultValue={r?.capacity??""}/></label>}
    <label className="inline-check"><input type="checkbox" name="active" defaultChecked={r?.active??true}/>Risorsa attiva</label>
    <div className="actions full"><button>Salva risorsa</button></div></fieldset></form>;
}

function Blocks({r,data,submit}:{r:Resource;data:Data;submit:Submit}) {
  const [open,setOpen]=useState(false);
  return <div><h3>Indisponibilità di {r.name}</h3>
    {data.blocks.filter(b=>b.resourceId===r.id).map(b=><p key={b.id}>{stamp(b.startsAt,data.timezone)} – {stamp(b.endsAt,data.timezone)} · {b.reason}{" "}
      <button className="secondary" onClick={()=>void submit("/daily/blocks/"+b.id+"/revoke",{},()=>"Intervallo di indisponibilità revocato.")}>Revoca intervallo</button></p>)}
    {open?<form className="booking-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);
      void submit("/daily/resources/"+r.id+"/blocks",{version:r.version,start:field(f,"start"),end:field(f,"end"),reason:field(f,"reason")},()=>{
        setOpen(false);return "Indisponibilità registrata. Consulta gli impegni da verificare.";
      });
    }}><fieldset><label>Inizio ({data.timezone})<input type="datetime-local" name="start" required/></label>
      <label>Fine ({data.timezone})<input type="datetime-local" name="end" required/></label>
      <label>Motivo<input name="reason" maxLength={250} required/></label><div className="actions full"><button>Salva indisponibilità</button>
      <button className="secondary" type="button" onClick={()=>setOpen(false)}>Chiudi</button></div></fieldset></form>:
      <button className="secondary" onClick={()=>setOpen(true)}>Aggiungi indisponibilità</button>}</div>;
}

export function Daily({csrf,center}:{csrf:string;center:boolean}) {
  const {revision,setRevision,submit,error,setError,notice,setNotice,pending}=useCommand(csrf);
  const [tab,setTab]=useState("Pazienti"),[filter,setFilter]=useState(""),[inactive,setInactive]=useState(false);
  const [sel,setSel]=useState(""),[newEntry,setNew]=useState(false);
  const [data,setData]=useState<Data|null>(null),[cases,setCases]=useState<ReviewCase[]>([]);
  useEffect(()=>{
    const ctrl=new AbortController();
    async function read(path:string){const r=await fetch("/api/v1/"+path,{signal:ctrl.signal,cache:"no-store"});if(!r.ok)throw new Error();return r.json();}
    Promise.all([read("daily"),center?read("attendance-corrections"):Promise.resolve([])]).then(([d,c])=>{
      if(!ctrl.signal.aborted){setData(d);setCases(c);}
    }).catch(()=>{if(!ctrl.signal.aborted)setError("Impossibile caricare la gestione quotidiana.");});return ()=>ctrl.abort();
  },[revision,center,setError]);
  function switchTab(t:string){setTab(t);setSel("");setFilter("");setNew(false);setNotice("");setError("");}
  const patients=tab==="Pazienti",registry=patients||tab==="Risorse";
  const list=(patients?data?.patients:data?.resources)?.filter(x=>(inactive||x.active)&&x.name.toLocaleLowerCase("it").includes(filter.trim().toLocaleLowerCase("it")))??[];
  const selected=newEntry?undefined:list.find(x=>x.id===sel)??list[0];
  function saved(id:string){setNew(false);setSel(id);setInactive(true);setFilter("");}
  return <section className="agenda" aria-labelledby="daily-title"><h2 id="daily-title">Gestione quotidiana</h2>
    <nav className="workspace-nav" aria-label="Gestione quotidiana">{["Pazienti","Risorse",...(center?["Rettifiche"]:[])].map(t=>
      <button key={t} aria-pressed={t===tab} onClick={()=>switchTab(t)}>{t}</button>)}</nav>
    {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    <button className="secondary" onClick={()=>{setRevision(v=>v+1);setError("");}}>Aggiorna dati</button>
    {!data?<p>Caricamento…</p>:<fieldset className="group-controls" disabled={pending}>
      {registry?<><div className="agenda-filters"><label>{patients?"Cerca paziente":"Cerca risorsa"}<input type="search" value={filter} onChange={e=>{setFilter(e.target.value);setNew(false);}}/></label>
        <label className="inline-check"><input type="checkbox" checked={inactive} onChange={e=>setInactive(e.target.checked)}/>Includi inattivi</label>
        <label>{patients?"Paziente":"Risorsa"}<select value={selected?.id??""} onChange={e=>{setNew(false);setSel(e.target.value);}}>
          {!selected && <option value="">Seleziona</option>}{list.map(x=><option key={x.id} value={x.id}>{x.name}{!x.active?" · inattivo":""}
          {list.some(y=>y.id!==x.id&&y.name===x.name)?" · "+x.id.slice(0,8):""}</option>)}</select></label>
        {(patients||center) && <button className="secondary" onClick={()=>setNew(true)}>{patients?"Nuovo paziente":"Nuova risorsa"}</button>}</div>
        {(selected||newEntry) && (patients?<PatientForm key={selected?selected.id+selected.version:"new-patient"} p={selected as Patient|undefined} selected={saved} submit={submit}/>:
          <><ResourceForm key={selected?selected.id+selected.version:"new-resource"} r={selected as Resource|undefined} selected={saved} submit={submit}/>
          {selected && <Blocks key={selected.id} r={selected as Resource} data={data} submit={submit}/>}</>)}
        {selected && <><h3>Impegni da verificare</h3>{data.impacts.some(i=>i.subjectId===selected.id)?
          <ul>{data.impacts.filter(i=>i.subjectId===selected.id).map(i=><li key={i.eventId}>{stamp(i.startsAt,data.timezone)} · {i.kind} · {i.label}</li>)}</ul>:<p>Nessun impegno da verificare per la scheda selezionata.</p>}</>}
      </>:<CaseList cases={cases} submit={submit}/>}
    </fieldset>}</section>;
}
