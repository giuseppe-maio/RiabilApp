import { useState } from "react";
import type { Entry, Week } from "./agendaData";

export function WeekGrid({ week, editing, book, move, showDay }: {
  week: Week; editing: boolean; book: (start: string) => void; move: (entry: Entry, start?: string) => void; showDay: (date: string) => void;
}) {
  const [dragged, setDragged] = useState<Entry | null>(null);
  const [target, setTarget] = useState("");
  function endDrag() { setDragged(null); setTarget(""); }
  return <div className="week-scroll" role="region" aria-label="Calendario dal lunedì al venerdì" tabIndex={0}>
    <table className="week-grid">
      <thead><tr><th scope="col">Ora</th>{week.days.map(d => <th key={d.date} scope="col">
        <button disabled={editing} title="Apri la giornata" onClick={() => showDay(d.date)}>{d.label}</button></th>)}</tr></thead>
      <tbody>{week.slots.map(slot => <tr key={slot.time}>
        <th scope="row">{slot.time}</th>
        {slot.cells.map((events, i) => {
          const day = week.days[i];
          const start = day.date + "T" + slot.time;
          return <td key={start} className={dragged && target === start ? "drop-target" : undefined}
            onDragOver={e => { if (dragged) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setTarget(start); } }}
            onDrop={e => { if (dragged) { e.preventDefault(); move(dragged, start); endDrag(); } }}>
            <button className="add-slot" disabled={editing} aria-label={"Prenota " + day.label + " alle " + slot.time}
              title={"Prenota alle " + slot.time} onClick={() => book(start)}>+</button>
            {events.map(event => {
              const movable = !editing && event.entry?.status === "BOOKED" ? event.entry : undefined;
              return <div key={event.id} className={"week-event" + (event.cancelled ? " cancelled" : "")}
                draggable={!!movable} onDragStart={e => {
                  if (movable) { e.dataTransfer.setData("text/plain", movable.id); e.dataTransfer.effectAllowed = "move"; setDragged(movable); }
                }} onDragEnd={endDrag}>
                <b>{event.time}–{event.end}</b><strong>{event.title}</strong>
                <span>{event.details.join(" · ")}</span><small>{event.status}</small>
                {movable && <button className="move-event" onClick={() => move(movable)}>Sposta</button>}
              </div>;
            })}
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
