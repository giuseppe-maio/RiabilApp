import { useState } from "react";
import type { Entry, Week } from "./agendaData";

export function WeekGrid({
  week,
  editing,
  book,
  move,
  showDay,
}: {
  week: Week;
  editing: boolean;
  book: (start: string, roomId?: string) => void;
  move: (entry: Entry, start?: string, roomId?: string) => void;
  showDay: (date: string) => void;
}) {
  const [dragged, setDragged] = useState<Entry | null>(null);
  const [target, setTarget] = useState("");
  function endDrag() {
    setDragged(null);
    setTarget("");
  }
  const roomCount = week.rooms.length;
  return (
    <div className="week-scroll" role="region" aria-label="Calendario dal lunedì al venerdì" tabIndex={0}>
      <table
        className={"week-grid" + (roomCount ? " by-room" : "")}
        style={roomCount ? { minWidth: Math.max(720, 58 + week.columns.length * 110) } : undefined}
      >
        <colgroup span={1} className="time-column" />
        {week.days.map((d) => (
          <colgroup key={d.date} span={roomCount || 1} />
        ))}
        <thead>
          <tr>
            <th scope="col" rowSpan={roomCount ? 2 : 1}>
              Ora
            </th>
            {week.days.map((d) => (
              <th key={d.date} scope={roomCount ? "colgroup" : "col"} colSpan={roomCount || 1}>
                <button disabled={editing} title="Apri la giornata" onClick={() => showDay(d.date)}>
                  {d.label}
                </button>
              </th>
            ))}
          </tr>
          {roomCount > 0 && (
            <tr>
              {week.days.flatMap((day) =>
                week.rooms.map((room) => (
                  <th key={day.date + room.id} scope="col">
                    {room.name}
                    {room.id && !room.active ? " (inattiva)" : ""}
                  </th>
                )),
              )}
            </tr>
          )}
        </thead>
        <tbody>
          {week.slots.map((slot) => (
            <tr key={slot.time}>
              <th scope="row">{slot.time}</th>
              {slot.cells.map(({ events, continuedUntil }, i) => {
                const { day, room } = week.columns[i];
                const start = day.date + "T" + slot.time;
                const cellId = start + "/" + (room?.id ?? "");
                const canBook = !editing && (!room || room.active);
                const occupied = room?.id && (continuedUntil || events.some((event) => !event.cancelled));
                const description = "Prenota " + day.label + " alle " + slot.time + (room ? " · " + room.name : "");
                return (
                  <td
                    key={cellId}
                    className={[
                      i % (roomCount || 1) === 0 ? "day-start" : "",
                      occupied ? "occupied" : "",
                      dragged && target === cellId ? "drop-target" : "",
                    ].join(" ")}
                    onDragOver={(e) => {
                      if (dragged && canBook) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setTarget(cellId);
                      }
                    }}
                    onDrop={(e) => {
                      if (dragged && canBook) {
                        e.preventDefault();
                        move(dragged, start, room?.id);
                        endDrag();
                      }
                    }}
                  >
                    <button
                      className="add-slot"
                      disabled={!canBook}
                      aria-label={description}
                      title={description}
                      onClick={() => book(start, room?.id)}
                    >
                      +
                    </button>
                    {continuedUntil && <small className="continued-slot">Fino alle {continuedUntil}</small>}
                    {events.map((event) => {
                      const movable = event.entry?.status === "BOOKED" ? event.entry : undefined;
                      return (
                        <div
                          key={event.id}
                          className={
                            "week-event" +
                            (event.cancelled
                              ? " cancelled"
                              : !event.entry
                                ? " group"
                                : event.entry.status === "PERFORMED"
                                  ? " performed"
                                  : "")
                          }
                          draggable={!editing && !!movable}
                          onDragStart={(e) => {
                            if (movable) {
                              e.dataTransfer.setData("text/plain", movable.id);
                              e.dataTransfer.effectAllowed = "move";
                              setDragged(movable);
                            }
                          }}
                          onDragEnd={endDrag}
                        >
                          <b>
                            {event.time}–{event.end}
                          </b>
                          <strong>{event.title}</strong>
                          <span>{event.details.join(" · ")}</span>
                          <small>{event.status}</small>
                          {movable && (
                            <button disabled={editing} className="move-event" onClick={() => move(movable)}>
                              Sposta
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
