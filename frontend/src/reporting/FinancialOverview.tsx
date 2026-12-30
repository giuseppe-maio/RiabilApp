import { Button, StatusLabel, ActiveFilters } from "../ui/Controls";
import { QueryState } from "../ui/Feedback";
import { useChanges } from "../ui/Changes";
import { useTimezone } from "../Organization";
import { localToday, date, euro, stamp } from "../format";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { optionLabel } from "../agendaData";
import { useQueryData } from "../useQueryData";
import { exportReport, kindLabel, patientName } from "./financialReport";
import type { Payment, Position, Report } from "./financialReport";

type Props = {
  revision?: number;
  pending?: boolean;
  onFilterChange?: () => void;
  onRefresh?: () => void;
  paymentAction?: (p: Position, e: Payment) => ReactNode;
  positionActions?: (p: Position) => ReactNode;
};

export function FinancialOverview({
  revision = 0,
  pending = false,
  onFilterChange,
  onRefresh,
  paymentAction,
  positionActions,
}: Props) {
  const { leave } = useChanges();
  function filter(change: () => void) {
    leave(() => {
      onFilterChange?.();
      change();
    });
  }
  function refresh() {
    filter(() => {
      onRefresh?.();
      setReload((n) => n + 1);
    });
  }
  const month = localToday(useTimezone()).slice(0, 7);
  const [from, setFrom] = useState(month + "-01");
  const [to, setTo] = useState(
    () => month + "-" + new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate(),
  );
  const [patient, setPatient] = useState("");
  const [patients, setPatients] = useState<Report["patients"]>([]);
  const [reload, setReload] = useState(0);
  const valid = from.length === 10 && to.length === 10 && from <= to;
  const params = new URLSearchParams({ from, to, ...(patient ? { patientId: patient } : {}) });
  const result = useQueryData<Report>(
    valid ? "/api/v1/admin/report?" + params : null,
    revision + reload,
    "Riepilogo indisponibile.",
  );
  const report = result?.data;
  useEffect(() => {
    if (report) setPatients(report.patients);
  }, [report]);
  return (
    <div className="financial-overview">
      <fieldset className="group-controls no-print" disabled={pending}>
        <div className="agenda-filters">
          <label>
            Dal
            <input
              type="date"
              value={from}
              onChange={(e) => {
                const value = e.target.value;
                filter(() => setFrom(value));
              }}
            />
          </label>
          <label>
            Al
            <input
              type="date"
              value={to}
              onChange={(e) => {
                const value = e.target.value;
                filter(() => setTo(value));
              }}
            />
          </label>
          <label>
            Paziente
            <select
              value={patient}
              onChange={(e) => {
                const value = e.target.value;
                filter(() => setPatient(value));
              }}
            >
              <option value="">Tutti i pazienti</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {optionLabel(p, patients)}
                </option>
              ))}
            </select>
          </label>
          <Button icon="reload" onClick={refresh}>
            Aggiorna
          </Button>
        </div>
      </fieldset>
      {!valid && <p role="alert">Indica un intervallo di date valido.</p>}
      <ActiveFilters
        items={
          patient
            ? [
                {
                  label: patients.find((x) => x.id === patient)?.name ?? "Paziente",
                  clear: () => filter(() => setPatient("")),
                },
              ]
            : []
        }
      />
      <QueryState
        error={result?.error}
        retry={refresh}
        loading={!result && valid ? "Caricamento del riepilogo…" : undefined}
      />
      {report && (
        <>
          <p className="report-caption">
            {report.organization} · {date(report.from)} – {date(report.to)} · {patientName(report)}
          </p>
          <dl className="money-totals">
            <div>
              <dt>Dovuto di competenza</dt>
              <dd>{euro(report.totals.due)}</dd>
            </div>
            <div>
              <dt>Incassato nel periodo</dt>
              <dd>{euro(report.totals.collected)}</dd>
            </div>
            <div>
              <dt>Residuo attuale di competenza</dt>
              <dd>{euro(report.totals.outstanding)}</dd>
            </div>
          </dl>
          <p>
            Il dovuto segue la data della visita o il primo giorno del mese di abbonamento. Il residuo comprende anche
            gli incassi successivi.
          </p>
          <div className="actions report-actions no-print">
            <Button icon="download" onClick={() => exportReport(report)}>
              Esporta CSV
            </Button>
            <Button icon="print" onClick={() => window.print()}>
              Stampa riepilogo
            </Button>
          </div>
          <h3>Posizioni economiche</h3>
          {report.positions.length === 0 && (
            <p className="empty">Nessuna visita, quota o incasso per i filtri scelti.</p>
          )}
          {report.positions.map((p) => {
            const payments = report.payments.filter((e) => e.positionId === p.id && e.kind === p.kind);
            const corrections = report.corrections.filter((e) => e.positionId === p.id && e.kind === p.kind);
            return (
              <article className="money-position" key={p.kind + p.id}>
                <h4>
                  {p.patient} · {p.label}
                </h4>
                <p>
                  {kindLabel(p.kind)} · Competenza {date(p.periodOn)}
                  {p.dueOn && " · Scadenza " + date(p.dueOn)}
                </p>
                {p.terms && <p>{p.terms}</p>}
                {p.amountDue === null ? (
                  <StatusLabel tone="warning">Dovuto da definire</StatusLabel>
                ) : (
                  <dl className="money-values">
                    <div>
                      <dt>Dovuto</dt>
                      <dd>{euro(p.amountDue)}</dd>
                    </div>
                    <div>
                      <dt>Incassato</dt>
                      <dd>{euro(p.paid)}</dd>
                    </div>
                    <div>
                      <dt>Residuo</dt>
                      <dd>{euro(p.remaining!)}</dd>
                    </div>
                  </dl>
                )}
                {payments.map((e) => (
                  <div className="money-entry" key={e.id}>
                    <span>
                      Incasso del {date(e.paidOn)} · {e.method} · {euro(e.amount)}
                      {e.paidOn < from || e.paidOn > to ? " · Fuori periodo" : ""}
                    </span>
                    {paymentAction?.(p, e)}
                  </div>
                ))}
                {corrections.length > 0 && (
                  <>
                    <h5>Storico rettifiche</h5>
                    <ul>
                      {corrections.map((c) => {
                        const receipt = payments.find((e) => e.id === c.paymentId);
                        return (
                          <li key={c.id}>
                            {stamp(c.recordedAt, report.timezone, true)} · {c.actor} ·{" "}
                            {receipt ? "Incasso del " + date(receipt.paidOn) + " · " + receipt.method : "Dovuto"} da{" "}
                            {euro(c.previousAmount)} a {euro(c.newAmount)} · {c.reason}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {positionActions?.(p)}
              </article>
            );
          })}
        </>
      )}
    </div>
  );
}
