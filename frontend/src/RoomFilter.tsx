import { agendaRooms } from "./agendaData";
import type { AgendaData } from "./agendaData";

export function RoomFilter({ data, value, onChange }: { data: AgendaData; value: string; onChange: (id: string) => void }) {
  return <label>Filtra per stanza<select aria-label="Filtra per stanza" value={value} onChange={e => onChange(e.target.value)}>
    <option value="">Tutte le stanze</option>
    {agendaRooms(data).map(r => <option key={r.id} value={r.id}>{r.name}{r.active ? "" : " (inattiva)"}</option>)}
  </select></label>;
}
