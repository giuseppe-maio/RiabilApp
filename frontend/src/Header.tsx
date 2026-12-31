import { useState } from "react";
import { version } from "../package.json";
import { profileTitles, type Catalog } from "./navigation";
import { useChanges } from "./ui/Changes";
import { Button, IconButton } from "./ui/Controls";
import { Icon } from "./ui/Icon";

type HeaderProps = { catalog?: Catalog; csrf?: string; onHome?: () => void };

export function Header({ catalog, csrf, onHome }: HeaderProps) {
  const [info, setInfo] = useState(false);
  const { leave } = useChanges();
  const org = catalog?.organization;
  return (
    <header
      className="app-header no-print"
      onKeyDown={(e) => {
        if (info && e.key === "Escape") {
          e.currentTarget.querySelector<HTMLButtonElement>(".organization")?.focus();
          setInfo(false);
        }
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setInfo(false);
      }}
    >
      <div className="top">
        <div className="shell">
          {onHome && (
            <IconButton
              variant="quiet"
              className="home-button"
              icon="home"
              label="Home"
              onClick={() => {
                setInfo(false);
                onHome();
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
              icon={org.profile === "CENTER" ? "center" : "person"}
              aria-label={org.name + " · " + profileTitles[org.profile] + " · Demo · Catalogo prestazioni"}
              aria-expanded={info}
              aria-controls="catalog"
              onClick={() => setInfo(!info)}
            >
              <span className="org-name">{org.name}</span>
              <span className="short-name">{profileTitles[org.profile]}</span>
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
              <Button variant="quiet" type="submit" icon="logout" aria-label="Cambia profilo" title="Cambia profilo">
                <span>Cambia profilo</span>
              </Button>
            </form>
          )}
        </div>
      </div>
      {org && catalog && (
        <div id="catalog" hidden={!info} className="catalog shell">
          <h2>{org.name}</h2>
          <p>
            {profileTitles[org.profile]} ·{" "}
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
    </header>
  );
}
