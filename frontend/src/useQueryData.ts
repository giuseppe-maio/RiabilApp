import { useEffect, useState } from "react";
import { failureMessage, HttpError, readResponse } from "./http";

export function useQueryData<T>(url: string | null, revision: number, fallback: string) {
  const key = url + "#" + revision;
  const [result, setResult] = useState<{ key: string; data?: T; error?: string; status?: number } | null>(null);
  useEffect(() => {
    setResult(null);
    if (!url) return;
    const abort = new AbortController();
    fetch(url, { signal: abort.signal, cache: "no-store" })
      .then((response) => readResponse<T>(response, fallback))
      .then((data) => {
        if (!abort.signal.aborted) setResult({ key, data });
      })
      .catch((error) => {
        if (!abort.signal.aborted)
          setResult({
            key,
            error: failureMessage(error, fallback),
            status: error instanceof HttpError ? error.status : undefined,
          });
      });
    return () => abort.abort();
  }, [key, url, fallback]);
  return result?.key === key ? result : null;
}
