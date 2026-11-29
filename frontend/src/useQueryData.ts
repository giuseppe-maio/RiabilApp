import { useEffect, useState } from "react";

/** Associa la risposta ai filtri che l'hanno richiesta, anche in caso di navigazione rapida. */
export function useQueryData<T>(url: string | null, revision: number, fallback: string) {
  const key = url + "#" + revision;
  const [result, setResult] = useState<{ key: string; data?: T; error?: string } | null>(null);
  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    async function load(path: string) {
      try {
        const response = await fetch(path, { signal: abort.signal, cache: "no-store" });
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.detail || fallback);
        const data: T = await response.json();
        if (!abort.signal.aborted) setResult({ key, data });
      } catch (error) {
        if (!abort.signal.aborted) setResult({ key, error: error instanceof TypeError || !(error instanceof Error) ? fallback : error.message });
      }
    }
    void load(url);
    return () => abort.abort();
  }, [key, url, fallback]);
  return result?.key === key ? result : null;
}
