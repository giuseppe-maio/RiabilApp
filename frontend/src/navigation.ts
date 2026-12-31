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
export const profileTitles = {
  SOLE_PRACTITIONER: "Professionista",
  CENTER: "Studio medico",
};

type Destination = {
  id: "agenda" | "reports" | "groups" | "daily" | "admin" | "rules";
  title: string;
  icon: IconName;
  description: string;
  center?: boolean;
};
export type View = "home" | Destination["id"];
const destinations: Destination[] = [
  { id: "agenda", title: "Agenda", icon: "agenda", description: "Pianifica e sposta le visite." },
  { id: "reports", title: "Report", icon: "reports", description: "Stampa riepiloghi e moduli." },
  {
    id: "groups",
    title: "Posturale di gruppo",
    icon: "groups",
    description: "Gestisci presenze e recuperi.",
    center: true,
  },
  {
    id: "daily",
    title: "Gestione quotidiana",
    icon: "daily",
    description: "Gestisci pazienti e risorse.",
  },
  {
    id: "admin",
    title: "Amministrazione",
    icon: "admin",
    description: "Controlla incassi e saldi.",
  },
  {
    id: "rules",
    title: "Regole e comunicazioni",
    icon: "rules",
    description: "Gestisci permessi e messaggi.",
    center: true,
  },
];
export const navigation = (center: boolean) => destinations.filter((item) => center || !item.center);
