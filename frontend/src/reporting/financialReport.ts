export type Kind = "VISIT" | "SUBSCRIPTION";
export type Position = { id:string; kind:Kind; patientId:string; patient:string; label:string; periodOn:string;
  originalDue:string|null; amountDue:string|null; paid:string; remaining:string|null; terms:string|null; dueOn:string|null; version:number };
export type Payment = { id:string; kind:Kind; positionId:string; originalAmount:string; amount:string; paidOn:string; method:string };
type Correction = { id:string; kind:Kind; positionId:string; paymentId:string|null; previousAmount:string; newAmount:string;
  actor:string; reason:string; recordedAt:string };
export type Report = { organizationId:string; organization:string; timezone:string; from:string; to:string; patientId:string|null;
  patients:{id:string;name:string}[]; positions:Position[]; payments:Payment[]; corrections:Correction[];
  totals:{due:string;collected:string;outstanding:string} };

export const euro = (value:string) => new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR"}).format(Number(value));
export const date = (value:string) => value.split("-").reverse().join("/");
export const kindLabel = (kind:Kind) => kind==="VISIT" ? "Visita" : "Abbonamento";
export function patientName(report:Report) {
  return report.patients.find(p=>p.id===report.patientId)?.name ?? "Tutti i pazienti";
}

export function exportReport(r:Report) {
  const rows:string[][]=[];
  const columns=["formato","organizzazione_id","organizzazione","dal","al","filtro_paziente_id","valuta","riga","paziente_id",
    "paziente","origine","posizione_id","movimento_id","riferimento_id","descrizione","data","precedente","importo","residuo","note","scadenza","autore"];
  function add(type:string,p:Position|null,id:string,ref:string,label:string,day:string,previous:string,value:string,
               remaining="",notes="",deadline="",actor="") {
    rows.push(["riabilapp-economia-v1",r.organizationId,r.organization,r.from,r.to,r.patientId??"","EUR",type,p?.patientId??"",
      p?.patient??"",p?.kind??"",p?.id??"",id,ref,label,day,previous,value,remaining,notes,deadline,actor]);
  }
  add("TOTALE",null,"","","Dovuto di competenza","","",r.totals.due);
  add("TOTALE",null,"","","Incassato nel periodo","","",r.totals.collected);
  add("TOTALE",null,"","","Residuo attuale di competenza","","",r.totals.outstanding);
  for (const p of r.positions) {
    add("POSIZIONE",p,p.id,"",p.label,p.periodOn,p.originalDue??"",p.amountDue??"",p.remaining??"",p.terms??"",p.dueOn??"");
    for (const e of r.payments.filter(x=>x.positionId===p.id && x.kind===p.kind))
      add("INCASSO",p,e.id,p.id,e.method,e.paidOn,e.originalAmount,e.amount);
    for (const c of r.corrections.filter(x=>x.positionId===p.id && x.kind===p.kind))
      add("RETTIFICA",p,c.id,c.paymentId??p.id,c.paymentId?"Incasso":"Dovuto",c.recordedAt,c.previousAmount,c.newAmount,"",c.reason,"",c.actor);
  }
  function cell(s:string) {
    const safe=/^[\s]*[=+@-]|^[\t\r\n]/.test(s)?"'"+s:s;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  const csv=[columns,...rows].map(row=>row.map(cell).join(";")).join("\r\n")+"\r\n";
  const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url; link.download="RiabilApp-economia-"+r.from+"_"+r.to+".csv"; link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function localToday() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
