export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const expiredEvent = "riabil-session-expired";

export async function readResponse<T>(response: Response, fallback: string): Promise<T> {
  if (response.ok) return response.json();
  const status = response.status;
  const detail = (await response.json().catch(() => null))?.detail;
  if (status === 401) window.dispatchEvent(new Event(expiredEvent));
  const messages: Record<number, string> = {
    401: "Sessione scaduta. Accedi di nuovo.",
    403: "Operazione non autorizzata. Verifica i permessi o aggiorna la sessione.",
    404: "Elemento non disponibile. Aggiorna l’elenco.",
    409: "I dati sono cambiati. Aggiorna e verifica prima di riprovare.",
    412: "Versione superata. Rileggi i dati prima di riprovare.",
    428: "Versione mancante. Ricarica i dati prima di riprovare.",
  };
  const informative = typeof detail === "string" && [400, 409, 422].includes(status) && detail.trim();
  throw new HttpError(status, informative || messages[status] || fallback);
}

export function failureMessage(error: unknown, fallback: string) {
  return error instanceof HttpError ? error.message : fallback;
}
