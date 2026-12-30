import { useMemo, useState } from "react";
import { agendaUrl, optionLabel, weekRows } from "../agendaData";
import type { AgendaData, AgendaSelection, Item } from "../agendaData";
import { useQueryData } from "../useQueryData";
import { AgendaFilters } from "../AgendaFilters";
import { Button } from "../ui/Controls";
import { QueryState, Feedback } from "../ui/Feedback";
import type { FormPatient, PdfReport, ReportKind } from "./agendaPdf";
import { FinancialOverview } from "./FinancialOverview";
import { date } from "../format";

type Props = {
  organization: string;
  center: boolean;
  selection: AgendaSelection;
  change: (value: AgendaSelection) => void;
};

function PdfActions({ report }: { report?: PdfReport }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function generate(print: boolean) {
    if (!report) return;
    setError("");
    // La scheda di stampa va aperta durante il gesto dell’utente.
    const preview = print ? window.open("", "_blank") : null;
    if (print && !preview) {
      setError("Il browser ha bloccato la stampa. Consenti la nuova scheda oppure scegli Scarica PDF.");
      return;
    }
    if (preview) {
      preview.opener = null;
      preview.document.title = "Preparazione PDF";
    }
    setBusy(true);
    try {
      const { agendaPdf } = await import("./agendaPdf");
      const pdf = agendaPdf(report);
      if (preview) await pdf.print(preview);
      else
        await pdf.download(
          report.kind === "week"
            ? "agenda-" + report.week.days[0].date + ".pdf"
            : report.kind === "privacy"
              ? "informativa-privacy.pdf"
              : "consenso-fisioterapia.pdf",
        );
    } catch {
      preview?.close();
      setError("Impossibile generare il PDF. Riprova.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="actions">
        <Button icon="print" variant="primary" disabled={busy || !report} onClick={() => void generate(true)}>
          Stampa
        </Button>
        <Button icon="download" disabled={busy || !report} onClick={() => void generate(false)}>
          Scarica PDF
        </Button>
      </div>
      {busy && <p role="status">Preparazione PDF…</p>}
      <Feedback error={error} />
    </>
  );
}

function WeekReport({ organization, center, selection, change }: Props) {
  const [revision, setRevision] = useState(0);
  const result = useQueryData<AgendaData>(
    agendaUrl({ ...selection, period: "week" }),
    revision,
    "Impossibile caricare la settimana.",
  );
  const data = result?.data;
  const week = useMemo(() => (data ? weekRows(data, center, selection.room) : null), [data, center, selection.room]);
  const therapists = data?.resources.filter((r) => r.kind === "THERAPIST") ?? [];
  const refresh = () => setRevision((n) => n + 1);
  return (
    <>
      <QueryState error={result?.error} loading={!result ? "Caricamento settimana…" : undefined} retry={refresh} />
      {data && week && (
        <>
          <AgendaFilters
            day={data}
            center={center}
            selection={{ ...selection, period: "week" }}
            refresh={refresh}
            change={(next) => change({ ...next, period: selection.period })}
          />
          <p className="report-caption">
            Dal {date(week.days[0].date)} al {date(week.days[4].date)}
            {" · "}
            {data.appointments.length === 1
              ? "1 appuntamento individuale"
              : data.appointments.length + " appuntamenti individuali"}
            {" · "}
            {data.groupSessions.length === 1 ? "1 seduta di gruppo" : data.groupSessions.length + " sedute di gruppo"}
          </p>
          <PdfActions
            report={{
              kind: "week",
              organization,
              week,
              timezone: data.timezone,
              therapist: therapists.find((t) => t.id === selection.therapist)?.name ?? "Tutti i terapisti",
            }}
          />
        </>
      )}
    </>
  );
}

function PatientFormReport({ organization, kind }: { organization: string; kind: "privacy" | "consent" }) {
  const [selection, setSelection] = useState("");
  const [revision, setRevision] = useState(0);
  const list = useQueryData<Item[]>(
    "/api/v1/reports/patients",
    revision,
    "Impossibile caricare i nominativi dei pazienti.",
  );
  const patients = list?.data ?? [];
  const selected = patients.find((p) => p.id === selection);
  const details = useQueryData<FormPatient>(
    selected ? "/api/v1/reports/patients/" + selected.id : null,
    revision,
    "Impossibile caricare i dati del paziente.",
  );
  const patient = details?.data;
  const blank = selection === "blank";
  return (
    <>
      <div className="agenda-filters">
        <label>
          Paziente
          <select aria-label="Paziente" value={selection} onChange={(e) => setSelection(e.target.value)}>
            <option value="" disabled>
              Scegli un paziente
            </option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {optionLabel(p, patients)}
              </option>
            ))}
            <option value="blank">Modello vuoto da compilare a mano</option>
          </select>
        </label>
      </div>
      {!list && <p role="status">Caricamento pazienti…</p>}
      {selected && !details && <p role="status">Caricamento anagrafica…</p>}
      <Feedback error={list?.error || details?.error} retry={() => setRevision((n) => n + 1)} />
      {patient && (
        <p className="report-caption">
          <strong>{patient.name}</strong>
          <br />
          Domicilio: {patient.homeLocation || "Non registrato"}
          <br />
          Telefono: {patient.phone || "Non registrato"}
        </p>
      )}
      {blank && <p className="report-caption">Modello vuoto da compilare a mano</p>}
      <PdfActions
        key={kind + selection}
        report={blank || patient ? { kind, organization, patient: patient ?? null } : undefined}
      />
    </>
  );
}

export function Reports(props: Props) {
  const [kind, setKind] = useState<ReportKind | "financial">("week");
  return (
    <section className="agenda reporting" aria-labelledby="report-title">
      <h1 tabIndex={-1} id="report-title">
        Report
      </h1>
      <div className="agenda-filters no-print">
        <label>
          Documento
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="week">Riepilogo della settimana</option>
            <option value="privacy">Informativa privacy e presa visione</option>
            <option value="consent">Consenso informato alla fisioterapia</option>
            <option value="financial">Riepilogo economico</option>
          </select>
        </label>
      </div>
      {kind === "week" ? (
        <WeekReport {...props} />
      ) : kind === "financial" ? (
        <>
          <h3>Riepilogo economico</h3>
          <FinancialOverview />
        </>
      ) : (
        <PatientFormReport organization={props.organization} kind={kind} />
      )}
    </section>
  );
}
