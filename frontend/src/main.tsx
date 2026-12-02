import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Groups } from "./Groups";
import { Daily } from "./Daily";
import { RulesDesk } from "./RulesDesk";
import { Administration } from "./Administration";
import { Agenda } from "./Agenda";
import type { AgendaSelection } from "./agendaData";
import { Reports } from "./reporting/Reports";
import "./style.css";
import { version } from "../package.json";

type Session = { subject: string | null; csrf: string };
type ServiceItem = { id: string; name: string; mode: "INDIVIDUAL" | "GROUP"; locationKind: "HOME" | "CENTER" };
type Catalog = {
  organization: {
    id: string; name: string; profile: "SOLE_PRACTITIONER" | "CENTER";
    therapists: number; administrators: number;
  };
  services: ServiceItem[];
};
type State = { status: "loading" | "error" } | { status: "ready"; session: Session; catalog: Catalog | null };

async function read<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

const profiles = [
  { subject: "domicilio.demo", title: "Studio domiciliare", description: "Organizza le visite a domicilio nell’agenda settimanale e stampa i report dello studio.", action: "Entra nello studio" },
  { subject: "centro.demo", title: "Centro riabilitativo", description: "Consulta l’agenda dei terapisti, le sedute di gruppo e i report del centro.", action: "Entra nel centro" }
];

function ProfileSelection({ csrf }: { csrf: string }) {
  return <>
    <h1>Scegli il profilo demo</h1>
    <p className="intro">Accedi con un’identità simulata. Ogni organizzazione ha il proprio catalogo.</p>
    {new URLSearchParams(window.location.search).has("accesso") &&
      <p role="alert">Accesso fallito. Seleziona di nuovo il profilo.</p>}
    <div className="profiles">
      {profiles.map(profile => <form key={profile.subject} action="/login" method="post">
        <h2>{profile.title}</h2><p>{profile.description}</p>
        <input type="hidden" name="_csrf" value={csrf} />
        <input type="hidden" name="username" value={profile.subject} />
        <input type="hidden" name="password" value="demo" />
        <button type="submit">{profile.action} <span aria-hidden="true">→</span></button>
      </form>)}
    </div>
  </>;
}

function Workspace({ catalog, csrf }: { catalog: Catalog; csrf: string }) {
  const [view,setView] = useState<"agenda" | "groups" | "daily" | "admin" | "rules" | "reports">("agenda");
  const [selection, setSelection] = useState<AgendaSelection>({ period:"week", date:"", therapist:"", room:"" });
  const { organization: org, services } = catalog;
  const team = [org.therapists === 1 ? "1 terapista" : org.therapists + " terapisti"];
  if (org.administrators > 0) team.push(org.administrators === 1 ? "1 amministratore" : org.administrators + " amministratori");
  return <>
    <p className="eyebrow">{org.profile === "CENTER" ? "Profilo centro" : "Profilo domiciliare"}</p>
    <h1>{org.name}</h1><p className="intro">Organico demo · {team.join(" e ")}</p>
    <nav className="workspace-nav" aria-label="Area di lavoro">
      <button aria-pressed={view === "agenda"} onClick={() => setView("agenda")}>Agenda</button>
      <button aria-pressed={view === "reports"} onClick={() => setView("reports")}>Report</button>
      {org.profile === "CENTER" && <button aria-pressed={view === "groups"} onClick={() => setView("groups")}>Posturale di gruppo</button>}
      <button aria-pressed={view==="daily"} onClick={()=>setView("daily")}>Gestione quotidiana</button>
      <button aria-pressed={view==="admin"} onClick={()=>setView("admin")}>Amministrazione</button>
      {org.profile==="CENTER" && <button aria-pressed={view==="rules"} onClick={()=>setView("rules")}>Regole e comunicazioni</button>}
    </nav>
    {view === "reports" ? <Reports organization={org.name} center={org.profile==="CENTER"} selection={selection} change={setSelection}/> :
      view === "rules" ? <RulesDesk csrf={csrf}/> : view === "admin" ? <Administration csrf={csrf}/> : view === "daily" ? <Daily csrf={csrf} center={org.profile==="CENTER"}/> : view === "groups" ? <Groups csrf={csrf}/> :
      <Agenda csrf={csrf} center={org.profile==="CENTER"} selection={selection} change={setSelection} openReports={date => {
        setSelection({ ...selection, date }); setView("reports");
      }}/>}
    <section aria-labelledby="catalog-title">
      <h2 id="catalog-title">Catalogo prestazioni</h2>
      <table>
        <thead><tr><th scope="col">Prestazione</th><th scope="col">Modalità</th><th scope="col">Luogo</th></tr></thead>
        <tbody>{services.map(item => <tr key={item.id}>
          <th scope="row">{item.name}</th><td>{item.mode === "GROUP" ? "Gruppo" : "Individuale"}</td>
          <td>{item.locationKind === "HOME" ? "Domicilio" : "Centro"}</td>
        </tr>)}</tbody>
      </table>
    </section>
  </>;
}

function App() {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const session = await read<Session>("/api/v1/session");
        const catalog = session.subject ? await read<Catalog>("/api/v1/catalog") : null;
        if (active) setState({ status: "ready", session, catalog });
      } catch {
        if (active) setState({ status: "error" });
      }
    }
    void load();
    return () => { active = false; };
  }, []);
  return <>
    <header><div className="bar"><span className="brand">RiabilApp</span><span className="env">Demo locale {version}</span>
      {state.status === "ready" && state.session.subject &&
        <form className="logout" method="post" action="/logout">
          <input type="hidden" name="_csrf" value={state.session.csrf} />
          <button type="submit">Cambia profilo</button>
        </form>}
    </div></header>
    <main>
      {state.status === "loading" && <p role="status">Caricamento dell’area di lavoro…</p>}
      {state.status === "error" && <><h1>Area di lavoro indisponibile</h1><p role="alert">Impossibile caricare i dati dal server.</p>
        <button onClick={() => window.location.reload()}>Riprova</button></>}
      {state.status === "ready" && (state.catalog ? <Workspace catalog={state.catalog} csrf={state.session.csrf} /> : <ProfileSelection csrf={state.session.csrf} />)}
    </main>
    <footer>Ambiente dimostrativo con dati sintetici</footer>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
