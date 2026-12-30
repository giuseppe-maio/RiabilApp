const currency = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
export const euro = (value: string) => currency.format(Number(value));
export const date = (iso: string) => iso.split("-").reverse().join("/");
export function stamp(iso: string, timezone: string, seconds = false) {
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: timezone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(seconds ? { second: "2-digit" } : {}),
  })
    .format(new Date(iso))
    .replace(",", "");
}
export function localToday(timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
}
