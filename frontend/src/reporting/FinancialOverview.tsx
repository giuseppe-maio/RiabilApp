import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { optionLabel } from "../agendaData";
import { useQueryData } from "../useQueryData";
import { date, euro, exportReport, kindLabel, localToday, patientName } from "./financialReport";
import type { Payment, Position, Report } from "./financialReport";

type Props = {
  revision?: number; pending?: boolean; onFilterChange?: () => void; onRefresh?: () => void;
  paymentAction?: (p: Position, e: Payment) => ReactNode;
  positionActions?: (p: Position) => ReactNode;
};

export function FinancialOverview({ revision = 0, pending = false, onFilterChange, onRefresh, paymentAction, positionActions }: Props) {
  const month = localToday().slice(0, 7);
  const [from,setFrom] = useState(month + "-01");
  const [to,setTo] = useState(() => month + "-" + new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate());
  const [patient,setPatient] = useState("");
  const [patients,setPatients] = useState<Report["patients"]>([]);
  const [reload,setReload] = useState(0);
  const valid = from.length === 10 && to.length === 10 && from <= to;
  const params = new URLSearchParams({from,to,...(patient ? {patientId:patient} : {})});
  const result = useQueryData<Report>(valid ? "/api/v1/admin/report?" + params : null, revision + reload, "Riepilogo indisponibile.");
  const report = result?.data;
  useEffect(() => { if (report) setPatients(report.patients); }, [report]);
  return <div className="financial-overview">
    <fieldset className="group-controls no-print" disabled={pending}><div className="agenda-filters">
      <label>Dal<input type="date" value={from} onChange={e=>{onFilterChange?.();setFrom(e.target.value);}}/></label>
      <label>Al<input type="date" value={to} onChange={e=>{onFilterChange?.();setTo(e.target.value);}}/></label>
      <label>Paziente<select value={patient} onChange={e=>{onFilterChange?.();setPatient(e.target.value);}}><option value="">Tutti i pazienti</option>
        {patients.map(p=><option key={p.id} value={p.id}>{optionLabel(p,patients)}</option>)}</select></label>
      <button className="secondary" onClick={()=>{onFilterChange?.();onRefresh?.();setReload(n=>n+1);}}>Aggiorna</button>
    </div></fieldset>
    {!valid && <p role="alert">Indica un intervallo di date valido.</p>}
    {result?.error && <p role="alert">{result.error}</p>}
    {!report && valid && !result?.error && <p role="status">Caricamento del riepilogo…</p>}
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
        return <article className="money-position" key={p.kind+p.id}>
          <h4>{p.patient} · {p.label}</h4>
          <p>{kindLabel(p.kind)} · Competenza {date(p.periodOn)}{p.dueOn && " · Scadenza "+date(p.dueOn)}</p>
          {p.terms && <p>{p.terms}</p>}
          {p.amountDue===null?<p><strong>Dovuto da definire</strong></p>:<p><strong>Dovuto {euro(p.amountDue)}</strong> · Incassato {euro(p.paid)} · Residuo {euro(p.remaining!)}</p>}
          {payments.map(e=><div className="money-entry" key={e.id}>
            <span>Incasso del {date(e.paidOn)} · {e.method} · {euro(e.amount)}{(e.paidOn<from||e.paidOn>to)?" · Fuori periodo":""}</span>
            {paymentAction?.(p,e)}
          </div>)}
          {corrections.length>0 && <><h5>Storico rettifiche</h5><ul>{corrections.map(c=>{
            const receipt=payments.find(e=>e.id===c.paymentId);
            return <li key={c.id}>
            {new Date(c.recordedAt).toLocaleString("it-IT",{timeZone:report.timezone})} · {c.actor} · {receipt?"Incasso del "+date(receipt.paidOn)+" · "+receipt.method:"Dovuto"} da {euro(c.previousAmount)} a {euro(c.newAmount)} · {c.reason}
          </li>;})}</ul></>}
          {positionActions?.(p)}
        </article>;
      })}
    </>}
  </div>;
}
