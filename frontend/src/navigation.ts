import type { IconName } from "./ui/Icon";

export type Session = { subject: string | null; csrf: string };
export type Catalog = {
  organization: {
    id: string;
    name: string;
    profile: "SOLE_PRACTITIONER" | "CENTER";
    timezone: string;
    therapists: number;
    administrators: number;
  };
  services: { id: string; name: string; mode: "INDIVIDUAL" | "GROUP"; locationKind: "HOME" | "CENTER" }[];
};
export type View = "agenda" | "reports" | "groups" | "daily" | "admin" | "rules";
type Destination = { id: View; title: string; icon: IconName; center?: boolean };
const destinations: Destination[] = [
  { id: "agenda", title: "Agenda", icon: "agenda" },
  { id: "reports", title: "Report", icon: "reports" },
  { id: "groups", title: "Posturale di gruppo", icon: "groups", center: true },
  { id: "daily", title: "Gestione quotidiana", icon: "daily" },
  { id: "admin", title: "Amministrazione", icon: "admin" },
  { id: "rules", title: "Regole e comunicazioni", icon: "rules", center: true },
];
export const navigation = (center: boolean) => destinations.filter((item) => center || !item.center);
