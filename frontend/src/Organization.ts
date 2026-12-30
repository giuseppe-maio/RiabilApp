import { stamp } from "./format";
import { createContext, useContext } from "react";
export const Timezone = createContext<string | null>(null);
export function useTimezone() {
  const zone = useContext(Timezone);
  if (!zone) throw new Error("Fuso dell’organizzazione mancante");
  return zone;
}
export function useStamp() {
  const zone = useTimezone();
  return (value: string) => stamp(value, zone, true);
}
