import { useRef, useState } from "react";
import { useChanges, EditForm, FormActions } from "./ui/Changes";
import { PageHeader, StatusLabel, Button } from "./ui/Controls";
import { Feedback, QueryState } from "./ui/Feedback";
import { useQueryData } from "./useQueryData";
import { stamp } from "./format";
import { optionLabel } from "./agendaData";
import type { FormEvent } from "react";
import { useCommand, type Submit } from "./useCommand";
import { AvailabilityFields, availabilityData, type Availability } from "./Availability";
import { CaseList, type ReviewCase } from "./Corrections";

type Patient = Availability & {
  id: string;
  name: string;
  phone: string | null;
  homeLocation: string | null;
  active: boolean;
  version: number;
};
type Resource = {
  id: string;
  name: string;
  kind: string;
  opensAt: string;
  closesAt: string;
  capacity: number | null;
  active: boolean;
  version: number;
};
type Block = { id: string; resourceId: string; startsAt: string; endsAt: string; reason: string };
type Impact = { subjectId: string; eventId: string; label: string; startsAt: string; kind: string };
type RecoveryWindow = { patientId: string; weekday: number; kind: "AVAILABLE" | "BLOCKED"; starts: string; ends: string };
const weekdays = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
type Data = { timezone: string; recoveryWindows: RecoveryWindow[]; patients: Patient[]; resources: Resource[]; blocks: Block[]; impacts: Impact[] };
const kinds: Record<string, string> = { THERAPIST: "Terapista", ROOM: "Stanza", MACHINE: "Macchinario" };
function field(f: FormData, key: string) {
  return String(f.get(key) ?? "").trim();
}

function PatientForm({
  p,
  windows,
  submit,
  selected,
  back,
}: {
  p?: Patient;
  windows?: RecoveryWindow[];
  submit: Submit;
  selected: (id: string) => void;
  back: () => void;
}) {
  const [id] = useState(() => p?.id ?? crypto.randomUUID());
  const [rows, setRows] = useState(() =>
    (windows ?? []).map(({ weekday, kind, starts, ends }) => ({ key: crypto.randomUUID(), weekday, kind, starts, ends })),
  );
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { quality, ...dates } = availabilityData(f);
    return submit(
      "/daily/patients/" + id,
      {
        version: p?.version ?? 0,
        name: field(f, "name"),
        phone: field(f, "phone") || null,
        homeLocation: field(f, "home") || null,
        active: f.has("active"),
        ...dates,
        availabilityQuality: quality,
        recoveryWindows: windows && rows.map(({ key }) => ({
          weekday: Number(f.get("weekday-" + key)),
          kind: f.get("kind-" + key),
          starts: f.get("starts-" + key),
          ends: f.get("ends-" + key),
        })),
      },
      () => {
        selected(id);
        return "Scheda paziente salvata.";
      },
    );
  }
  return (
    <EditForm onSubmit={save}>
      <h3>{p ? "Scheda paziente" : "Nuovo paziente"}</h3>
      <fieldset>
        <label>
          Nome e cognome
          <input name="name" maxLength={120} defaultValue={p?.name} required />
        </label>
        <label>
          Recapito telefonico
          <input name="phone" type="tel" maxLength={80} defaultValue={p?.phone ?? ""} />
        </label>
        <label>
          Domicilio
          <input name="home" maxLength={250} defaultValue={p?.homeLocation ?? ""} />
        </label>
        <label className="inline-check">
          <input type="checkbox" name="active" defaultChecked={p?.active ?? true} />
          Paziente attivo
        </label>
        <AvailabilityFields right={p} />
      </fieldset>
      {windows && (
        <section className="recovery-windows">
          <h4>Fasce orarie per i recuperi</h4>
          <p>
            Senza fasce sono ammessi tutti gli orari. Se aggiungi disponibilità, l’intera seduta deve rientrare
            in una di queste fasce settimanali. Le indisponibilità hanno sempre la precedenza. Orari del centro.
          </p>
          {rows.map((row, i) => (
            <fieldset key={row.key}>
              <legend>Fascia {i + 1}</legend>
              <label>
                Giorno
                <select name={"weekday-" + row.key} defaultValue={row.weekday}>
                  {weekdays.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}
                </select>
              </label>
              <label>
                Tipo di fascia
                <select name={"kind-" + row.key} defaultValue={row.kind}>
                  <option value="AVAILABLE">Disponibile</option>
                  <option value="BLOCKED">Indisponibile</option>
                </select>
              </label>
              <label>
                Dalle
                <input type="time" required name={"starts-" + row.key} defaultValue={row.starts.slice(0, 5)} />
              </label>
              <label>
                Alle
                <input type="time" required name={"ends-" + row.key} defaultValue={row.ends.slice(0, 5)} />
              </label>
              <button type="button" className="secondary" onClick={() => setRows(rows.filter((item) => item.key !== row.key))}>
                Rimuovi fascia {i + 1}
              </button>
            </fieldset>
          ))}
          <button type="button" className="secondary" onClick={() =>
            setRows([...rows, { key: crypto.randomUUID(), weekday: 1, kind: "AVAILABLE", starts: "", ends: "" }])
          }>
            Aggiungi fascia
          </button>
        </section>
      )}
      <FormActions submit="Salva paziente" cancel={back} />
    </EditForm>
  );
}

function ResourceForm({
  r,
  submit,
  selected,
  back,
}: {
  r?: Resource;
  submit: Submit;
  selected: (id: string) => void;
  back: () => void;
}) {
  const [id] = useState(() => r?.id ?? crypto.randomUUID()),
    [kind, setKind] = useState(r?.kind ?? "ROOM");
  return (
    <EditForm
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          cap = field(f, "capacity");
        return submit(
          "/daily/resources/" + id,
          {
            version: r?.version ?? 0,
            name: field(f, "name"),
            kind,
            opensAt: field(f, "opens"),
            closesAt: field(f, "closes"),
            capacity: cap ? Number(cap) : null,
            active: f.has("active"),
          },
          () => {
            selected(id);
            return "Risorsa salvata.";
          },
        );
      }}
    >
      <h3>{r ? "Scheda risorsa" : "Nuova risorsa"}</h3>
      <fieldset>
        <label>
          Nome della risorsa
          <input name="name" maxLength={120} defaultValue={r?.name} required />
        </label>
        {r ? (
          <p>{kinds[kind]}</p>
        ) : (
          <label>
            Categoria
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="ROOM">Stanza</option>
              <option value="MACHINE">Macchinario</option>
            </select>
          </label>
        )}
        <label>
          Disponibile dalle
          <input type="time" name="opens" defaultValue={r?.opensAt.slice(0, 5)} required />
        </label>
        <label>
          Disponibile fino alle
          <input type="time" name="closes" defaultValue={r?.closesAt.slice(0, 5)} required />
        </label>
        {kind === "ROOM" && (
          <label>
            Posti per gruppi (facoltativo)
            <input type="number" name="capacity" min="1" step="1" defaultValue={r?.capacity ?? ""} />
          </label>
        )}
        <label className="inline-check">
          <input type="checkbox" name="active" defaultChecked={r?.active ?? true} />
          Risorsa attiva
        </label>
      </fieldset>
      <FormActions submit="Salva risorsa" cancel={back} />
    </EditForm>
  );
}

function Blocks({
  r,
  data,
  submit,
  open,
  setOpen,
}: {
  r: Resource;
  data: Data;
  submit: Submit;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const { leave, confirm } = useChanges();
  return (
    <div className="panel">
      <h3>Indisponibilità di {r.name}</h3>
      {data.blocks
        .filter((b) => b.resourceId === r.id)
        .map((b) => (
          <p key={b.id}>
            {stamp(b.startsAt, data.timezone)} – {stamp(b.endsAt, data.timezone)} · {b.reason}{" "}
            <button
              className="secondary"
              disabled={open}
              onClick={() =>
                leave(() =>
                  confirm(
                    {
                      title: "Revoca intervallo",
                      message:
                        r.name +
                        " · " +
                        stamp(b.startsAt, data.timezone) +
                        " – " +
                        stamp(b.endsAt, data.timezone) +
                        ". La risorsa tornerà disponibile in questo intervallo.",
                      accept: "Revoca intervallo",
                      danger: true,
                    },
                    () =>
                      void submit(
                        "/daily/blocks/" + b.id + "/revoke",
                        {},
                        () => "Intervallo di indisponibilità revocato.",
                      ),
                  ),
                )
              }
            >
              Revoca intervallo
            </button>
          </p>
        ))}
      {open ? (
        <EditForm
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            return submit(
              "/daily/resources/" + r.id + "/blocks",
              { version: r.version, start: field(f, "start"), end: field(f, "end"), reason: field(f, "reason") },
              () => {
                setOpen(false);
                return "Indisponibilità registrata. Consulta gli impegni da verificare.";
              },
            );
          }}
        >
          <fieldset>
            <label>
              Inizio ({data.timezone})<input type="datetime-local" name="start" required />
            </label>
            <label>
              Fine ({data.timezone})<input type="datetime-local" name="end" required />
            </label>
            <label>
              Motivo
              <input name="reason" maxLength={250} required />
            </label>
          </fieldset>
          <FormActions submit="Salva indisponibilità" cancel={() => setOpen(false)} />
        </EditForm>
      ) : (
        <button className="secondary" onClick={() => leave(() => setOpen(true))}>
          Aggiungi indisponibilità
        </button>
      )}
    </div>
  );
}

export function Daily({ csrf, center }: { csrf: string; center: boolean }) {
  const cmd = useCommand(csrf),
    { leave } = useChanges();
  const [tab, setTab] = useState("Pazienti"),
    [filter, setFilter] = useState(""),
    [inactive, setInactive] = useState(false);
  const [sel, setSel] = useState(""),
    [block, setBlock] = useState(false);
  const listRef = useRef<HTMLUListElement>(null),
    detail = useRef<HTMLDivElement>(null);
  const patients = tab === "Pazienti",
    registry = patients || tab === "Risorse";
  const result = useQueryData<Data>(registry ? "/api/v1/daily" : null, cmd.revision, "Impossibile caricare le schede.");
  const cases = useQueryData<ReviewCase[]>(
    !registry && center ? "/api/v1/attendance-corrections" : null,
    cmd.revision,
    "Rettifiche non disponibili.",
  );
  const data = result?.data,
    all = (patients ? data?.patients : data?.resources) ?? [];
  const list = all.filter(
    (x) => (inactive || x.active) && x.name.toLocaleLowerCase("it").includes(filter.trim().toLocaleLowerCase("it")),
  );
  const selected = all.find((x) => x.id === sel),
    creating = sel === "new";
  const impacts = data?.impacts.filter((i) => i.subjectId === sel) ?? [];
  function clear() {
    cmd.setNotice("");
    cmd.setError("");
  }
  function select(id: string) {
    clear();
    setSel(id);
    setBlock(false);
    if (id) requestAnimationFrame(() => detail.current?.focus());
  }
  function back() {
    select("");
    requestAnimationFrame(() => {
      const previous = listRef.current?.querySelector<HTMLButtonElement>('[data-id="' + sel + '"]');
      (previous ?? document.getElementById("search-registry"))?.focus();
    });
  }
  function saved(id: string) {
    setSel(id);
    setBlock(false);
    if (creating) setFilter("");
  }
  function refresh() {
    leave(() => {
      clear();
      setBlock(false);
      cmd.setRevision((n) => n + 1);
    });
  }
  return (
    <section className="agenda">
      <PageHeader title="Gestione quotidiana">
        <Button icon="reload" onClick={refresh}>
          Aggiorna dati
        </Button>
        {registry && (patients || center) && !creating && (
          <Button variant="primary" icon="new" onClick={() => leave(() => select("new"))}>
            {patients ? "Nuovo paziente" : "Nuova risorsa"}
          </Button>
        )}
      </PageHeader>
      <nav className="workspace-nav" aria-label="Gestione quotidiana">
        {["Pazienti", "Risorse", ...(center ? ["Rettifiche"] : [])].map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() =>
              t !== tab &&
              leave(() => {
                select("");
                setTab(t);
                setFilter("");
                setInactive(false);
              })
            }
          >
            {t}
          </button>
        ))}
      </nav>
      <Feedback error={cmd.error} notice={cmd.notice} retry={refresh} retryText="Rileggi dati" />
      <fieldset disabled={cmd.pending}>
        {registry ? (
          <QueryState error={result?.error} loading={!result ? "Caricamento schede…" : undefined} retry={refresh}>
            {data && (
              <div className={"registry" + (sel ? " opened" : "")}>
                <div className="panel registry-list">
                  <label>
                    {patients ? "Cerca paziente" : "Cerca risorsa"}
                    <input
                      id="search-registry"
                      type="search"
                      value={filter}
                      onChange={(e) => {
                        const value = e.target.value;
                        leave(() => {
                          setFilter(value);
                          select("");
                        });
                      }}
                    />
                  </label>
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={inactive}
                      onChange={() =>
                        leave(() => {
                          setInactive(!inactive);
                          select("");
                        })
                      }
                    />
                    Includi inattivi
                  </label>
                  <p role="status">
                    {list.length ? list.length + " risultati" : "Nessun risultato. Modifica i filtri."}
                  </p>
                  <ul ref={listRef}>
                    {list.map((x) => (
                      <li key={x.id} aria-current={x.id === sel}>
                        <div>
                          <strong>{optionLabel(x, all)}</strong>
                          <small>
                            {"kind" in x ? kinds[x.kind] + " · " : ""}
                            {x.active ? "Attivo" : "Inattivo"}
                          </small>
                        </div>
                        <Button
                          compact
                          data-id={x.id}
                          disabled={x.id === sel}
                          onClick={() => leave(() => select(x.id))}
                        >
                          Apri
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
                {sel ? (
                  <div ref={detail} tabIndex={-1} className="registry-detail" key={tab + sel}>
                    <div className="agenda-head">
                      <Button icon="back" variant="quiet" onClick={() => leave(back)}>
                        Torna all’elenco
                      </Button>
                      {selected && (
                        <h2>
                          {optionLabel(selected, all)}{" "}
                          <StatusLabel tone={selected.active ? "success" : "neutral"}>
                            {selected.active ? "Attivo" : "Inattivo"}
                          </StatusLabel>
                        </h2>
                      )}
                    </div>
                    {selected && (
                      <aside className={impacts.length ? "feedback warning" : "empty"}>
                        {impacts.length ? (
                          <div>
                            <strong>Impegni da verificare</strong>
                            <ul>
                              {impacts.map((i) => (
                                <li key={i.eventId}>
                                  {stamp(i.startsAt, data.timezone)} · {i.kind} · {i.label}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          "Nessun impegno da verificare."
                        )}
                      </aside>
                    )}
                    {!selected && !creating ? (
                      <p>Scheda non disponibile.</p>
                    ) : patients ? (
                      <PatientForm
                        p={selected as Patient | undefined}
                        windows={center ? (data.recoveryWindows ?? []).filter((row) => row.patientId === sel) : undefined}
                        selected={saved}
                        submit={cmd.submit}
                        back={back}
                      />
                    ) : (
                      <>
                        {!block && (
                          <ResourceForm
                            r={selected as Resource | undefined}
                            selected={saved}
                            submit={cmd.submit}
                            back={back}
                          />
                        )}
                        {selected && (
                          <Blocks
                            r={selected as Resource}
                            data={data}
                            submit={cmd.submit}
                            open={block}
                            setOpen={setBlock}
                          />
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <p className="empty">Apri una scheda dall’elenco per consultarla o modificarla.</p>
                )}
              </div>
            )}
          </QueryState>
        ) : (
          <QueryState loading={!cases ? "Caricamento rettifiche…" : undefined} retry={refresh} error={cases?.error}>
            {cases?.data && <CaseList cases={cases.data} submit={cmd.submit} />}
          </QueryState>
        )}
      </fieldset>
    </section>
  );
}
