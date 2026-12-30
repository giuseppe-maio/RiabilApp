import { useRef, useState, type ReactNode } from "react";
import { version } from "../package.json";
import type { Catalog } from "./navigation";
import { useChanges } from "./ui/Changes";
import { Button } from "./ui/Controls";
import { Icon } from "./ui/Icon";

export function Header({ catalog, csrf, children }: { catalog?: Catalog; csrf?: string; children?: ReactNode }) {
  const [menu, setMenu] = useState(false),
    [info, setInfo] = useState(false);
  const { leave } = useChanges();
  const header = useRef<HTMLElement>(null);
  const org = catalog?.organization;
  const center = org?.profile === "CENTER";
  function close() {
    setMenu(false);
    setInfo(false);
  }
  return (
    <header
      className="app-header no-print"
      ref={header}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          header.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
          close();
        }
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) close();
      }}
    >
      <div className="top">
        <div className="shell">
          {org && (
            <Button
              variant="quiet"
              className="menu-toggle"
              icon={menu ? "close" : "menu"}
              aria-label="Menu"
              title="Menu"
              aria-controls="sections"
              aria-expanded={menu}
              onClick={() => {
                setMenu(!menu);
                setInfo(false);
              }}
            />
          )}
          <span className="brand">
            <Icon name="brand" size={29} />
            RiabilApp
          </span>
          <span className="env">Demo locale {version}</span>
          {org && (
            <Button
              variant="quiet"
              className="organization"
              icon={center ? "center" : "home"}
              aria-label={org.name + " · " + (center ? "Centro" : "Studio") + " · Demo · Catalogo prestazioni"}
              aria-expanded={info}
              aria-controls="catalog"
              onClick={() => {
                setInfo(!info);
                setMenu(false);
              }}
            >
              <span className="org-name">{org.name}</span>
              <span className="short-name">{center ? "Centro" : "Studio"} · Demo</span>
              <Icon name="down" size={15} />
            </Button>
          )}
          {org && (
            <form
              className="logout"
              method="post"
              action="/logout"
              onSubmit={(e) => {
                e.preventDefault();
                const node = e.currentTarget;
                leave(() => node.submit());
              }}
            >
              <input type="hidden" name="_csrf" value={csrf} />
              <Button variant="quiet" type="submit" icon="logout">
                Cambia profilo
              </Button>
            </form>
          )}
        </div>
      </div>
      {org && catalog && (
        <div id="catalog" hidden={!info} className="catalog shell">
          <h2>{org.name}</h2>
          <p>
            {center ? "Profilo centro" : "Profilo domiciliare"} ·{" "}
            {org.therapists === 1 ? "1 terapista" : org.therapists + " terapisti"}
            {org.administrators > 0 && " · " + org.administrators + " amministratore"}
          </p>
          <table>
            <caption>Catalogo prestazioni</caption>
            <thead>
              <tr>
                <th scope="col">Prestazione</th>
                <th scope="col">Modalità</th>
                <th scope="col">Luogo</th>
              </tr>
            </thead>
            <tbody>
              {catalog.services.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{item.name}</th>
                  <td>{item.mode === "GROUP" ? "Gruppo" : "Individuale"}</td>
                  <td>{item.locationKind === "HOME" ? "Domicilio" : "Centro"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {org && (
        <nav
          id="sections"
          className={"shell sections" + (menu ? " open" : "")}
          aria-label="Area di lavoro"
          onClick={(e) => {
            if ((e.target as Element).closest("button")) close();
          }}
        >
          {children}
        </nav>
      )}
    </header>
  );
}
