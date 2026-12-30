import { useState } from "react";

export type Availability = {
  availableFrom: string | null;
  availabilityQuality: string | null;
  unavailableFrom: string | null;
  unavailableThrough: string | null;
  endQuality: string | null;
};
export function availabilityData(f: FormData) {
  const date = f.get("availableFrom") || null,
    start = f.get("unavailableFrom") || null,
    end = f.get("unavailableThrough") || null;
  return {
    availableFrom: date,
    quality: date ? f.get("quality") : null,
    unavailableFrom: start,
    unavailableThrough: end,
    endQuality: end ? f.get("endQuality") : null,
  };
}
export function AvailabilityFields({ right }: { right?: Availability }) {
  const [first, setFirst] = useState(right?.availableFrom ?? "");
  const [start, setStart] = useState(right?.unavailableFrom ?? "");
  const [end, setEnd] = useState(right?.unavailableThrough ?? "");
  function qualitySelect(name: string, label: string, initial: string | null | undefined) {
    return (
      <label>
        {label}
        <select name={name} required defaultValue={initial ?? ""}>
          <option value="" disabled>
            Scegli
          </option>
          <option value="CERTAIN">Certa</option>
          <option value="ESTIMATED">Stimata</option>
        </select>
      </label>
    );
  }
  return (
    <>
      <h4 className="full">Disponibilità</h4>
      <label>
        Prima disponibilità indicata (facoltativa)
        <input type="date" name="availableFrom" value={first} onChange={(e) => setFirst(e.target.value)} />
      </label>
      {first && qualitySelect("quality", "Qualifica della prima disponibilità", right?.availabilityQuality)}
      <h4 className="full">Intervallo di indisponibilità</h4>
      <label>
        Indisponibile dal (facoltativo)
        <input
          type="date"
          name="unavailableFrom"
          value={start}
          onChange={(e) => {
            setStart(e.target.value);
            if (!e.target.value) setEnd("");
          }}
        />
      </label>
      {start && (
        <label>
          Indisponibile fino al (incluso)
          <input
            type="date"
            name="unavailableThrough"
            min={start}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      )}
      {end && qualitySelect("endQuality", "Qualifica della fine indisponibilità", right?.endQuality)}
    </>
  );
}
