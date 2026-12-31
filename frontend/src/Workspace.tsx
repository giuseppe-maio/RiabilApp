import { Timezone } from "./Organization";
import { useRef, useState } from "react";
import { Header } from "./Header";
import { Groups } from "./Groups";
import { Daily } from "./Daily";
import { RulesDesk } from "./RulesDesk";
import { Administration } from "./Administration";
import { Agenda } from "./Agenda";
import { Reports } from "./reporting/Reports";
import type { AgendaSelection } from "./agendaData";
import { navigation, profileTitles, type Catalog, type View } from "./navigation";
import { Button } from "./ui/Controls";
import { Icon } from "./ui/Icon";
import { useChanges } from "./ui/Changes";

export function Workspace({ catalog, csrf }: { catalog: Catalog; csrf: string }) {
  const [view, setView] = useState<View>("home");
  const [selection, setSelection] = useState<AgendaSelection>({ period: "week", date: "", therapist: "", room: "" });
  const main = useRef<HTMLElement>(null);
  const { leave } = useChanges();
  const org = catalog.organization,
    center = org.profile === "CENTER";
  const items = navigation(center);
  function open(id: View, date?: string) {
    if (id !== "home" && !items.some((item) => item.id === id)) return;
    leave(() => {
      if (date) setSelection({ ...selection, date });
      setView(id);
      requestAnimationFrame(() => {
        main.current?.querySelector("h1")?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      });
    });
  }
  return (
    <>
      <Header catalog={catalog} csrf={csrf} onHome={() => open("home")} />
      <Timezone.Provider value={org.timezone}>
        <main ref={main} className={"shell workspace view-" + view}>
          {view === "home" ? (
            <div className={center ? "home home-center" : "home"}>
              <div className="home-heading">
                <h1 tabIndex={-1}>Home</h1>
                <span>{profileTitles[org.profile]}</span>
              </div>
              <nav className="home-tiles" aria-label="Area di lavoro">
                {items.map(({ id, title, icon, description }) => (
                  <Button
                    key={id}
                    className="home-tile"
                    aria-describedby={"description-" + id}
                    onClick={() => open(id)}
                  >
                    <span className="tile-icon">
                      <Icon name={icon} size={28} />
                    </span>
                    <span className="tile-text">
                      <strong>{title}</strong>
                      {/* Only the title names the button. aria-describedby reads the supporting text separately. */}
                      <span id={"description-" + id} aria-hidden="true">
                        {description}
                      </span>
                    </span>
                    <Icon name="next" size={20} />
                  </Button>
                ))}
              </nav>
            </div>
          ) : view === "reports" ? (
            <Reports organization={org.name} center={center} selection={selection} change={setSelection} />
          ) : view === "rules" ? (
            <RulesDesk csrf={csrf} />
          ) : view === "admin" ? (
            <Administration csrf={csrf} />
          ) : view === "daily" ? (
            <Daily csrf={csrf} center={center} />
          ) : view === "groups" ? (
            <Groups csrf={csrf} />
          ) : (
            <Agenda
              csrf={csrf}
              center={center}
              selection={selection}
              change={setSelection}
              openReports={(date) => open("reports", date)}
            />
          )}
        </main>
      </Timezone.Provider>
    </>
  );
}
