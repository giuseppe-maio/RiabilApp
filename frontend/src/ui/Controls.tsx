import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "danger";
  busy?: boolean;
  icon?: IconName;
  compact?: boolean;
};

export function Button({
  variant = "secondary",
  busy,
  disabled,
  type = "button",
  icon,
  compact,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={["btn", variant, compact ? "compact" : "", className].join(" ")}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      {...props}
    >
      {busy ? <Icon name="loading" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function IconButton({ label, ...props }: ButtonProps & { label: string; icon: IconName }) {
  return <Button {...props} aria-label={label} title={label} />;
}

export function StatusLabel({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "success" | "warning" | "neutral" | "error";
}) {
  return (
    <span className={"status-label " + tone}>
      {tone !== "neutral" && <Icon name={tone} size={15} />}
      {children}
    </span>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-title">
      <h1 tabIndex={-1}>{title}</h1>
      {children && <div className="actions no-print">{children}</div>}
    </div>
  );
}

export function Field({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: (attrs: {
    id: string;
    required?: boolean;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children({
        id,
        required,
        "aria-describedby": error || hint ? id + "-note" : undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {(error || hint) && (
        <small id={id + "-note"} className={error ? "field-error" : ""}>
          {error || hint}
        </small>
      )}
    </div>
  );
}

export function ActiveFilters({ items }: { items: { label: string; clear: () => void }[] }) {
  if (!items.length) return null;
  return (
    <div className="active-filters no-print">
      <span>Filtri attivi</span>
      {items.map(({ label, clear }) => (
        <Button key={label} variant="quiet" compact onClick={clear} aria-label={"Rimuovi filtro " + label}>
          {label}
          <Icon name="close" size={15} />
        </Button>
      ))}
    </div>
  );
}
