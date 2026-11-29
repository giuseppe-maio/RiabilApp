import { useMemo, useState } from "react";
import { agendaUrl, optionLabel, weekRows } from "../agendaData";
import type { AgendaData, AgendaSelection, Item } from "../agendaData";
import { useQueryData } from "../useQueryData";
import type { PdfReport, ReportKind } from "./agendaPdf";
import { FinancialOverview } from "./FinancialOverview";
import { date } from "./financialReport";

type Props = { organization: string; selection: AgendaSelection; change: (value: AgendaSelection) => void };

function PdfActions({ report }: { report: PdfReport }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function generate(print: boolean) {
    setError("");
    // La scheda di stampa va aperta durante il gesto dell’utente.
    const preview = print ? window.open("", "_blank") : null;
    if (print && !preview) { setError("Il browser ha bloccato la stampa. Consenti la nuova scheda oppure scegli Scarica PDF."); return; }
    if (preview) { preview.opener = null; preview.document.title = "Preparazione PDF"; }
    setBusy(true);
    try {
      const { agendaPdf } = await import("./agendaPdf");
      const pdf = agendaPdf(report);
      if (preview) await pdf.print(preview);
      else await pdf.download(report.kind === "week" ? "agenda-" + report.week.days[0].date + ".pdf" :
        report.kind === "privacy" ? "informativa-privacy.pdf" : "consenso-fisioterapia.pdf");
    } catch {
      preview?.close();
      setError("Impossibile generare il PDF. Riprova.");
    } finally { setBusy(false); }
  }
  return <>
    <div className="actions">
      <button disabled={busy} onClick={() => void generate(true)}>Stampa</button>
      <button disabled={busy} className="secondary" onClick={() => void generate(false)}>Scarica PDF</button>
    </div>
    {busy && <p role="status">Preparazione PDF…</p>}{error && <p role="alert">{error}</p>}
  </>;
}

function WeekReport({ organization, selection, change }: Props) {
  const [revision, setRevision] = useState(0);
  const result = useQueryData<AgendaData>(agendaUrl({ ...selection, period: "week" }), revision, "Impossibile caricare la settimana.");
  const data = result?.data;
  const week = useMemo(() => data ? weekRows(data) : null, [data]);
  const therapists = data?.resources.filter(r => r.kind === "THERAPIST") ?? [];
  return <>
    <div className="agenda-filters">
      <label>Settimana del<input type="date" value={selection.date || data?.date || ""} onChange={e => change({ ...selection, date:e.target.value })}/></label>
      {data && therapists.length > 1 && <label>Filtra per terapista<select value={selection.therapist} onChange={e => change({ ...selection, date:selection.date || data.date, therapist:e.target.value })}>
        <option value="">Tutti i terapisti</option>{therapists.map(t => <option key={t.id} value={t.id}>{optionLabel(t, therapists)}</option>)}
      </select></label>}
      <button className="secondary" onClick={() => setRevision(n => n + 1)}>Aggiorna</button>
    </div>
    {result?.error && <p role="alert">{result.error}</p>}
    {!result && <p role="status">Caricamento settimana…</p>}
    {data && week && <>
      <p className="report-caption">Dal {date(week.days[0].date)} al {date(week.days[4].date)}
        {" · "}{data.appointments.length === 1 ? "1 appuntamento individuale" : data.appointments.length + " appuntamenti individuali"}
        {" · "}{data.groupSessions.length === 1 ? "1 seduta di gruppo" : data.groupSessions.length + " sedute di gruppo"}</p>
      <PdfActions report={{ kind:"week", organization, week, timezone:data.timezone, therapist:therapists.find(t => t.id === selection.therapist)?.name ?? "Tutti i terapisti" }}/>
    </>}
  </>;
}

function PatientFormReport({ organization, kind }: { organization: string; kind: "privacy" | "consent" }) {
  const [patient, setPatient] = useState("");
  const [revision, setRevision] = useState(0);
  const list = useQueryData<Item[]>("/api/v1/reports/patients", revision, "Impossibile caricare i nominativi dei pazienti.");
  const patients = list?.data ?? [];
  return <>
    <div className="agenda-filters"><label>Paziente<select aria-label="Paziente" value={patient} onChange={e => setPatient(e.target.value)}>
      <option value="">Da compilare a mano</option>
      {patients.map(p => <option key={p.id} value={p.id}>{optionLabel(p, patients)}</option>)}
    </select></label></div>
    {list?.error && <><p role="alert">{list.error}</p><button className="secondary" onClick={() => setRevision(n => n + 1)}>Riprova</button></>}
    <PdfActions key={kind} report={{ kind, organization, patient:patients.find(p => p.id === patient)?.name ?? "" }}/>
  </>;
}

export function Reports(props: Props) {
  const [kind, setKind] = useState<ReportKind | "financial">("week");
  return <section className="agenda reporting" aria-labelledby="report-title">
    <h2 id="report-title">Report</h2>
    <div className="agenda-filters no-print"><label>Documento<select value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
      <option value="week">Riepilogo della settimana</option>
      <option value="privacy">Informativa privacy e presa visione</option>
      <option value="consent">Consenso informato alla fisioterapia</option>
      <option value="financial">Riepilogo economico</option>
    </select></label></div>
    {kind === "week" ? <WeekReport {...props}/> : kind === "financial" ? <><h3>Riepilogo economico</h3><FinancialOverview/></> :
      <PatientFormReport organization={props.organization} kind={kind}/>}
  </section>;
}
