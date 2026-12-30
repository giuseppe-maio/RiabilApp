import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Button } from "./Controls";
import { Icon } from "./Icon";

export function Feedback({
  error,
  notice,
  retry,
  retryText = "Riprova",
}: {
  error?: string;
  notice?: string;
  retry?: () => void;
  retryText?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) ref.current.scrollIntoView({ block: "center" });
    }
  }, [error]);
  if (!error && !notice) return null;
  return (
    <div ref={ref} className={"feedback no-print " + (error ? "error" : "success")} role={error ? "alert" : "status"}>
      <Icon name={error ? "error" : "success"} />
      <span>{error || notice}</span>
      {error && retry && (
        <Button compact icon="reload" onClick={retry}>
          {retryText}
        </Button>
      )}
    </div>
  );
}

export function QueryState({
  error,
  loading,
  empty,
  retry,
  children,
}: {
  error?: string;
  loading?: string;
  empty?: string;
  retry?: () => void;
  children?: ReactNode;
}) {
  if (error) return <Feedback error={error} retry={retry} />;
  if (loading)
    return (
      <div role="status" className="loading" aria-busy="true">
        <Icon name="loading" />
        {loading}
      </div>
    );
  if (empty) return <p className="empty">{empty}</p>;
  return <>{children}</>;
}
