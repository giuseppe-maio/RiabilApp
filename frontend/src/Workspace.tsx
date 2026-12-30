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
import { navigation, type Catalog, type View } from "./navigation";
import { Button } from "./ui/Controls";
import { useChanges } from "./ui/Changes";

export function Workspace({ catalog, csrf }: { catalog: Catalog; csrf: string }) {
  const [view, setView] = useState<View>("agenda");
  const [selection, setSelection] = useState<AgendaSelection>({ period: "week", date: "", therapist: "", room: "" });
  const main = useRef<HTMLElement>(null);
  const { leave } = useChanges();
  const org = catalog.organization,
    center = org.profile === "CENTER";
  const items = navigation(center);
  const active = items.find((item) => item.id === view) ?? items[0];
  function open(id: View, date?: string) {
    const focus = () =>
      requestAnimationFrame(() => {
        main.current?.querySelector("h1")?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      });
    if (id === active.id) {
      focus();
      return;
    }
    if (items.some((item) => item.id === id))
      leave(() => {
        if (date) setSelection({ ...selection, date });
        setView(id);
        focus();
      });
  }
  return (
    <>
      <Header catalog={catalog} csrf={csrf}>
        {items.map(({ id, title, icon }) => (
          <Button key={id} variant="quiet" icon={icon} aria-pressed={active.id === id} onClick={() => open(id)}>
            {title}
          </Button>
        ))}
      </Header>
      <Timezone.Provider value={org.timezone}>
        <main ref={main} className={"shell workspace view-" + active.id}>
          {active.id === "reports" ? (
            <Reports organization={org.name} center={center} selection={selection} change={setSelection} />
          ) : active.id === "rules" ? (
            <RulesDesk csrf={csrf} />
          ) : active.id === "admin" ? (
            <Administration csrf={csrf} />
          ) : active.id === "daily" ? (
            <Daily csrf={csrf} center={center} />
          ) : active.id === "groups" ? (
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
