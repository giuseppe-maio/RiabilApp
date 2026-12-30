import licenses from "./assets/licenze.txt?url";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Header } from "./Header";
import { ProfileSelection } from "./ProfileSelection";
import { Workspace } from "./Workspace";
import type { Catalog, Session } from "./navigation";
import { expiredEvent } from "./http";
import { useQueryData } from "./useQueryData";
import { ChangesProvider } from "./ui/Changes";
import { QueryState } from "./ui/Feedback";
import "./style.css";

function App() {
  const [revision, setRevision] = useState(0);
  const [expired, setExpired] = useState(false);
  const session = useQueryData<Session>("/api/v1/session", revision, "Impossibile caricare la sessione.");
  const catalog = useQueryData<Catalog>(
    session?.data?.subject ? "/api/v1/catalog" : null,
    revision,
    "Impossibile caricare il catalogo.",
  );
  useEffect(() => {
    function expire() {
      setExpired(true);
    }
    window.addEventListener(expiredEvent, expire);
    return () => window.removeEventListener(expiredEvent, expire);
  }, []);
  const error = expired ? "Sessione scaduta. Accedi di nuovo." : session?.error || catalog?.error;
  const csrf = session?.data?.csrf;
  return (
    <>
      {csrf && !expired && catalog?.data ? (
        <ChangesProvider key={catalog.data.organization.id}>
          <Workspace catalog={catalog.data} csrf={csrf} />
        </ChangesProvider>
      ) : (
        <ChangesProvider>
          <Header />
          {csrf && !session.data?.subject && !expired ? (
            <ProfileSelection csrf={csrf} />
          ) : (
            <main className="shell">
              <QueryState
                error={error}
                retry={() => {
                  setExpired(false);
                  setRevision((n) => n + 1);
                }}
                loading="Caricamento dell’area di lavoro…"
              />
            </main>
          )}
        </ChangesProvider>
      )}
      <footer className="shell no-print">
        Ambiente dimostrativo con dati sintetici ·{" "}
        <a href={licenses} target="_blank" rel="noopener">
          Licenze di caratteri e icone
        </a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
