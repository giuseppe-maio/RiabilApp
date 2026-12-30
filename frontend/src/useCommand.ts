import { useRef, useState } from "react";
import { HttpError, readResponse } from "./http";
import { useChanges } from "./ui/Changes";

type Receipt = { id: string; affected: number };
export type Submit = (
  path: string,
  data: object,
  success: (receipt: Receipt) => string,
  version?: number,
) => Promise<boolean>;

export function useCommand(csrf: string) {
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<number>();
  const { block, confirm } = useChanges();
  const busy = useRef(false);
  const retry = useRef<{ signature: string; key: string; uncertain: boolean } | null>(null);
  const submit: Submit = async (path, payload, success, version) => {
    if (busy.current) return false;
    const body = JSON.stringify(payload);
    const signature = JSON.stringify([path, version, body]);
    if (retry.current?.signature !== signature) {
      if (retry.current?.uncertain) {
        confirm(
          {
            title: "Invio precedente da verificare",
            message: "Controlla se il comando precedente è stato registrato prima di inviarne uno diverso.",
            accept: "Ho verificato",
            cancel: "Torna al modulo",
          },
          () => {
            retry.current = null;
            setError("Verifica i dati e invia di nuovo il comando.");
          },
        );
        return false;
      }
      retry.current = { signature, key: crypto.randomUUID(), uncertain: false };
    }
    const request = retry.current;
    const unblock = block();
    busy.current = true;
    setPending(true);
    setError("");
    setNotice("");
    setStatus(undefined);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-CSRF-TOKEN": csrf,
        "Idempotency-Key": request.key,
      };
      if (version !== undefined) headers["If-Match"] = '"' + version + '"';
      const response = await fetch("/api/v1" + path, { method: "POST", body, headers });
      const result = await readResponse<Receipt>(response, "Operazione non riuscita.");
      retry.current = null;
      setNotice(success(result));
      setRevision((n) => n + 1);
      return true;
    } catch (ex) {
      request.uncertain = !(ex instanceof HttpError) || ex.status >= 500;
      setStatus(ex instanceof HttpError ? ex.status : undefined);
      setError(
        !request.uncertain && ex instanceof HttpError
          ? ex.message
          : "Esito da verificare. Rileggi i dati oppure ripeti lo stesso invio.",
      );
      return false;
    } finally {
      busy.current = false;
      unblock();
      setPending(false);
    }
  };
  return { revision, setRevision, pending, notice, setNotice, error, setError, status, submit };
}
