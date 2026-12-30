import { optionLabel, shiftDate, type AgendaSelection, type AgendaData } from "./agendaData";
import { RoomFilter } from "./RoomFilter";
import { ActiveFilters, Button, IconButton } from "./ui/Controls";
import { useState } from "react";

export function AgendaFilters({
  selection,
  day,
  center,
  change,
  refresh,
}: {
  selection: AgendaSelection;
  day: AgendaData;
  center: boolean;
  change: (s: AgendaSelection) => void;
  refresh: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { room, therapist, period } = selection;
  const week = period === "week",
    label = week ? "Settimana" : "Giorno",
    step = week ? 7 : 1;
  const therapists = day.resources.filter((r) => r.kind === "THERAPIST");
  const apply = (s: Partial<AgendaSelection>) => change({ ...selection, date: selection.date || day.date, ...s });
  return (
    <div className="filter-bar no-print">
      <div className="agenda-filters">
        <div className="date-nav">
          <IconButton
            label={label + " precedente"}
            icon="left"
            onClick={() => apply({ date: shiftDate(day.date, -step) })}
          />
          <label>
            {week ? "Settimana del" : "Giorno"}
            <input type="date" value={selection.date || day.date} onChange={(e) => apply({ date: e.target.value })} />
          </label>
          <IconButton
            label={label + (week ? " successiva" : " successivo")}
            icon="right"
            onClick={() => apply({ date: shiftDate(day.date, step) })}
          />
        </div>
        {(center || therapists.length > 1) && (
          <>
            <Button
              className="toggle-filters"
              icon="filter"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              Filtri
            </Button>
            <div className={"resource-filters" + (expanded ? " open" : "")}>
              {therapists.length > 1 && (
                <label>
                  Filtra per terapista
                  <select value={therapist} onChange={(e) => apply({ therapist: e.target.value })}>
                    <option value="">Tutti i terapisti</option>
                    {therapists.map((t) => (
                      <option key={t.id} value={t.id}>
                        {optionLabel(t, therapists)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {center && <RoomFilter data={day} value={room} onChange={(room) => apply({ room })} />}
            </div>
          </>
        )}
        <Button icon="reload" onClick={refresh}>
          Aggiorna
        </Button>
      </div>
      <ActiveFilters
        items={(
          [
            ["therapist", therapist],
            ["room", room],
          ] as const
        ).flatMap(([key, id]) =>
          id
            ? [
                {
                  label:
                    (key === "room" ? "Stanza · " : "Terapista · ") +
                    (day.resources.find((r) => r.id === id)?.name ?? "Non disponibile"),
                  clear: () => apply({ [key]: "" }),
                },
              ]
            : [],
        )}
      />
    </div>
  );
}
