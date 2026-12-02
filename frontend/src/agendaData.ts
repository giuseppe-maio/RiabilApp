export type Item = { id: string; name: string };
export type AgendaSelection = { period: "day" | "week"; date: string; therapist: string; room: string };
export function agendaUrl({ period, date, therapist, room }: AgendaSelection) {
  const params = new URLSearchParams({ period });
  if (period === "week" && !date && !therapist && !room) params.set("preferPopulatedWeek", "true");
  if (date) params.set("date", date);
  if (therapist) params.set("therapistId", therapist);
  if (room) params.set("roomId", room);
  return "/api/v1/agenda?" + params;
}
export function optionLabel(item: Item, choices: Item[]) {
  return choices.some(other => other.id !== item.id && other.name === item.name) ? item.name + " · " + item.id.slice(0, 8) : item.name;
}
type Patient = Item & { homeLocation: string | null; active:boolean };
type Resource = Item & { kind: "THERAPIST" | "ROOM" | "MACHINE"; opensAt: string; closesAt: string; active:boolean };
type Plan = Item & { durationMinutes: number; locationKind: string; needsRoom: boolean; needsMachine: boolean };
export type Entry = {
  id: string; patientId: string; serviceId: string; therapistId: string; roomId: string | null; machineId: string | null;
  startsAt: string; endsAt: string; place: string; status: "BOOKED" | "CANCELLED" | "PERFORMED"; version: number;
  performedAt: string | null; performedTherapistId: string | null; actualMinutes: number | null;
  remaining: string | null; amountDue: string | null; paymentId: string | null; amountPaid: string | null; paidOn: string | null; paymentMethod: string | null;
};
export type AgendaData = { date: string; timezone: string; patients: Patient[]; resources: Resource[]; services: Plan[]; appointments: Entry[]; groupSessions: { id: string; name: string; therapist: string; roomId: string; room: string; startsAt: string; endsAt: string; cancelled: boolean }[] };

const formatters = new Map<string, Intl.DateTimeFormat>();
export function localInput(instant: string, timezone: string) {
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("sv-SE", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    });
    formatters.set(timezone, formatter);
  }
  return formatter.format(new Date(instant)).replace(" ", "T");
}

// Le date della vista sono giorni del calendario dell’organizzazione, anche se il browser è in un altro fuso.
export function shiftDate(iso: string, days: number) {
  const date = new Date(iso + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

type WeekEvent = {
  id: string; time: string; end: string; title: string; details: string[]; status: string; cancelled: boolean; entry?: Entry;
};
type WeekDay = { date: string; label: string };
type Room = Item & { active: boolean };
export type Week = {
  days: WeekDay[];
  rooms: Room[];
  columns: { day: WeekDay; room?: Room }[];
  slots: { time: string; cells: { events: WeekEvent[]; continuedUntil?: string }[] }[];
};

export function agendaRooms(data: AgendaData) {
  const rooms = data.resources.filter(r => r.kind === "ROOM");
  return rooms.map(r => ({ id:r.id, name:optionLabel(r, rooms), active:r.active }));
}

const weekday = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" });
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function weekRows(data: AgendaData, center: boolean, selectedRoom: string): Week {
  const days = Array.from({ length: 5 }, (_, i) => {
    const date = shiftDate(data.date, i);
    return { date, label: weekday.format(new Date(date + "T00:00:00Z")) };
  });
  const names = new Map([...data.patients, ...data.services, ...data.resources].map(item => [item.id, item.name]));
  const usedRooms = new Set([...data.appointments.map(a => a.roomId), ...data.groupSessions.map(g => g.roomId)]);
  const rooms = center ? agendaRooms(data).filter(r => selectedRoom ? r.id === selectedRoom : r.active || usedRooms.has(r.id)) : [];
  if (center && !selectedRoom && (usedRooms.has(null) || !rooms.length)) {
    rooms.push({ id:"", name:"Senza stanza", active:data.services.some(s => !s.needsRoom) });
  }
  const columns: Week["columns"] = rooms.length ? days.flatMap(day => rooms.map(room => ({ day, room }))) : days.map(day => ({ day }));
  const events = new Map<string, WeekEvent[]>();
  const continuing = new Map<string, string>();
  const openings = data.resources.filter(r => r.active && r.kind === "THERAPIST");
  let first = openings.length ? Math.min(...openings.map(r => minutes(r.opensAt))) : 9 * 60;
  let last = openings.length ? Math.max(...openings.map(r => minutes(r.closesAt))) : 17 * 60;

  function add(startsAt: string, endsAt: string, roomId: string | null, event: Omit<WeekEvent, "time" | "end">) {
    const start = localInput(startsAt, data.timezone);
    const time = start.slice(11);
    const end = localInput(endsAt, data.timezone).slice(11);
    const slot = Math.floor(minutes(time) / 30) * 30;
    first = Math.min(first, slot);
    last = Math.max(last, slot + 30, minutes(end));
    const keyAt = (minute: number) => start.slice(0, 10) + "/" + minute + "/" + (center ? roomId ?? "" : "");
    const key = keyAt(slot);
    const cell = events.get(key) ?? [];
    cell.push({ ...event, time, end });
    events.set(key, cell);
    if (center && roomId && !event.cancelled) {
      for (let m = slot + 30; m < minutes(end); m += 30) {
        const next = keyAt(m);
        if ((continuing.get(next) ?? "") < end) continuing.set(next, end);
      }
    }
  }
  for (const a of data.appointments) {
    add(a.startsAt, a.endsAt, a.roomId, {
      id: a.id, title: names.get(a.patientId) ?? "Paziente",
      details: [names.get(a.serviceId), names.get(a.therapistId), center && a.roomId ? null : a.place,
        a.machineId && names.get(a.machineId)].filter((v): v is string => !!v),
      status: { BOOKED: "Prenotato", PERFORMED: "Svolta", CANCELLED: "Annullato" }[a.status],
      cancelled: a.status === "CANCELLED", entry: a
    });
  }
  for (const g of data.groupSessions) {
    add(g.startsAt, g.endsAt, g.roomId, {
      id: g.id, title: g.name, details: center ? [g.therapist] : [g.therapist, g.room],
      status: g.cancelled ? "Annullata dal centro" : "Seduta di gruppo", cancelled: g.cancelled
    });
  }
  const slots: Week["slots"] = [];
  for (let m = Math.floor(first / 30) * 30; m < Math.min(last, 1440); m += 30) {
    const time = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    const cells = columns.map(({day, room}) => {
      const key = day.date + "/" + m + "/" + (room?.id ?? "");
      return { events:(events.get(key) ?? []).sort((a,b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title, "it")),
        continuedUntil:continuing.get(key) };
    });
    slots.push({ time, cells });
  }
  return { days, rooms, columns, slots };
}
