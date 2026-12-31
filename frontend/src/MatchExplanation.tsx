const matchReason: Record<string, string> = {
  SELECTED: "Primo diritto idoneo in FIFO",
  FIFO_WAIT: "Precede un altro diritto idoneo",
  ELIGIBLE: "Idoneo",
  FULL: "Posti esauriti",
  SESSION_UNAVAILABLE: "Seduta indisponibile",
  SUBSCRIPTION_PERIOD: "Fuori abbonamento",
  INCOMPATIBLE_SESSION: "Seduta incompatibile",
  CHECK_AVAILABILITY: "Disponibilità da verificare",
  RESOURCES: "Risorse indisponibili",
  PROLONGED_ABSENCE: "Assenza prolungata",
  UNDER_REVIEW: "Rettifica in verifica",
  PATIENT_BUSY: "Paziente già impegnato",
  DAILY_LIMIT: "Limite giornaliero raggiunto",
  WEEKLY_LIMIT: "Limite settimanale raggiunto",
  WEEKLY_RECOVERY_LIMIT: "Limite settimanale di recuperi raggiunto",
  REGULAR_DAY: "Giorno abituale del gruppo di origine",
  ALREADY_PROPOSED: "Seduta già proposta",
};

export type MatchDetails = {
  reason: string;
  exclusions: string[];
  dailyCount: number | null;
  weeklyCount: number | null;
  weeklyRecoveries: number | null;
  dailyLimit: number | null;
  weeklyLimit: number | null;
  weeklyRecoveryLimit: number | null;
  allowedHours: string | null;
  blockedHours: string | null;
};

export function MatchExplanation({ result, first }: { result: MatchDetails; first?: boolean }) {
  const reasons = result.exclusions?.length ? result.exclusions : [result.reason];
  const counts = [
    ["Sedute del giorno", result.dailyCount, result.dailyLimit],
    ["Sedute della settimana", result.weeklyCount, result.weeklyLimit],
    ["Recuperi della settimana", result.weeklyRecoveries, result.weeklyRecoveryLimit],
  ].filter(([, count, limit]) => count != null && limit != null);
  function explain(code: string) {
    if (code === "ELIGIBLE") return first ? "Primo idoneo in FIFO" : "Idoneo, preceduto in FIFO";
    if (code === "OUTSIDE_HOURS") return result.allowedHours
      ? "Disponibile solo " + result.allowedHours
      : "Nessuna fascia disponibile in questo giorno";
    if (code === "BLOCKED_HOURS") return "Indisponibile " + result.blockedHours;
    return matchReason[code] ?? code;
  }
  return (
    <>
      <strong>{reasons.map(explain).join(" · ")}</strong>
      {counts.length > 0 && <p>{counts.map(([label, count, limit]) => label + " " + count + "/" + limit).join(" · ")}</p>}
    </>
  );
}
