// Small, reusable building blocks shared by every page.

import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronDown, ChevronRight, FileSpreadsheet, FileText, FileType2, Image, Presentation, X } from "lucide-react";
import type { FileKind } from "../types";

// ----------------------------------------------------------------- Filters

/** Filters after the search box. On phones they stay folded behind a button, so the list comes first. */
export function MoreFilters({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="sm:hidden"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        icon={<ChevronDown aria-hidden className={`size-5 transition-transform ${open ? "rotate-180" : ""}`} />}
      >
        {active > 0 ? `Filters (${active} on)` : "Filters"}
      </Button>
      <div className={open ? "contents" : "hidden sm:contents"}>{children}</div>
    </>
  );
}

// ------------------------------------------------------------------ Button

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-navy-700 disabled:bg-brand/50",
  secondary: "border border-line bg-white text-navy-900 hover:bg-navy-50 disabled:text-muted",
  ghost: "text-navy-900 hover:bg-navy-50 disabled:text-muted",
  danger: "bg-danger-700 text-white hover:bg-danger-700/90 disabled:opacity-60",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: ReactNode;
  size?: "md" | "lg";
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", icon, size = "md", className = "", children, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`tap inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed ${
        size === "lg" ? "px-5 py-3 text-base" : "px-4 py-2 text-[0.95rem]"
      } ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});

export function ButtonLink({
  to,
  variant = "secondary",
  icon,
  children,
  className = "",
  size = "md",
}: {
  to: string;
  variant?: Variant;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  size?: "md" | "lg";
}) {
  return (
    <Link
      to={to}
      className={`tap inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors ${
        size === "lg" ? "px-5 py-3 text-base" : "px-4 py-2 text-[0.95rem]"
      } ${VARIANTS[variant]} ${className}`}
    >
      {icon}
      {children}
    </Link>
  );
}

// ------------------------------------------------------------------ Badges

type Tone = "green" | "amber" | "red" | "blue" | "grey" | "navy";
const TONES: Record<Tone, string> = {
  green: "bg-ok-50 text-ok-700 ring-ok-700/20",
  amber: "bg-warn-50 text-warn-800 ring-warn-800/20",
  red: "bg-danger-50 text-danger-700 ring-danger-700/20",
  blue: "bg-info-50 text-info-700 ring-info-700/20",
  grey: "bg-navy-50 text-muted ring-line",
  navy: "bg-navy-900 text-white ring-navy-900",
};

const STATUS_TONE: Record<string, Tone> = {
  Published: "green",
  Completed: "green",
  Recorded: "green",
  Present: "green",
  Discussed: "green",
  "Confirmed minutes": "green",
  Confirmed: "green",
  Circulated: "blue",
  "In progress": "blue",
  Draft: "amber",
  "Awaiting review": "amber",
  "Awaiting approval": "amber",
  Pending: "amber",
  "Apology received": "amber",
  Adjourned: "amber",
  Deferred: "grey",
  Superseded: "grey",
  Archived: "grey",
  "Not yet recorded": "grey",
  Absent: "red",
  "Not implemented": "red",
  Overdue: "red",
};

export function Badge({ tone = "grey", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.8rem] font-semibold ring-1 ring-inset ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "grey"}>{status}</Badge>;
}

// ------------------------------------------------------------------ Page header and breadcrumbs

export interface Crumb {
  label: string;
  to?: string;
}

export function PageHeader({
  title,
  crumbs = [],
  description,
  actions,
}: {
  title: string;
  crumbs?: Crumb[];
  description?: ReactNode;
  actions?: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} · CouncilConnect`;
  }, [title]);
  return (
    <header className="mb-6">
      {crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                {c.to ? (
                  <Link to={c.to} className="rounded px-0.5 py-1 hover:text-navy-900 hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page">{c.label}</span>
                )}
                {i < crumbs.length - 1 && <ChevronRight aria-hidden className="size-4" />}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-navy-900 sm:text-3xl">{title}</h1>
          {description && <div className="mt-1 max-w-3xl text-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

// ------------------------------------------------------------------ States

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 text-navy-700 [&>svg]:size-10">{icon}</div>}
      <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
      {children && <div className="mt-1 max-w-md text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-navy-100/70 ${className}`} />;
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full" />
      ))}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card border-danger-700/30 bg-danger-50 p-5">
      <p className="font-semibold text-danger-700">Something went wrong</p>
      <p className="mt-1 text-ink">{message}</p>
      {onRetry && (
        <Button className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Notice({ tone = "blue", title, children }: { tone?: "blue" | "amber"; title?: string; children: ReactNode }) {
  const cls = tone === "amber" ? "border-warn-800/25 bg-warn-50" : "border-info-700/25 bg-info-50";
  return (
    <div className={`rounded-xl border p-4 ${cls}`}>
      {title && <p className="font-semibold text-ink">{title}</p>}
      <div className="text-[0.95rem] text-ink">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ Dialog

export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal?.();
    if (!open && dialog.open) dialog.close?.();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-hidden open:flex ${wide ? "max-w-2xl" : "max-w-lg"} rounded-2xl border border-line p-0 text-ink shadow-xl backdrop:bg-navy-950/45`}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3">
        <h2 id={titleId} className="text-lg font-semibold text-navy-900">
          {title}
        </h2>
        <Button variant="ghost" aria-label="Close" onClick={onClose} icon={<X className="size-5" />} />
      </div>
      <div className="min-h-0 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-ink">{message}</div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ Form fields

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-sm font-medium text-danger-700" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="hint">{hint}</p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Tabs

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line px-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          id={`tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`panel-${t.id}`}
          onClick={() => onChange(t.id)}
          className={`tap -mb-px shrink-0 whitespace-nowrap border-b-[3px] px-4 font-semibold transition-colors ${
            active === t.id ? "border-brand text-navy-900" : "border-transparent text-muted hover:text-navy-900"
          }`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded-full bg-navy-50 px-2 py-0.5 text-xs text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ File icon

export function FileIcon({ kind, className = "size-6" }: { kind: FileKind; className?: string }) {
  const props = { className, "aria-hidden": true } as const;
  switch (kind) {
    case "pdf":
      return <FileText {...props} />;
    case "docx":
      return <FileType2 {...props} />;
    case "xlsx":
      return <FileSpreadsheet {...props} />;
    case "pptx":
      return <Presentation {...props} />;
    default:
      return <Image {...props} />;
  }
}

export const FILE_KIND_LABEL: Record<FileKind, string> = {
  pdf: "PDF",
  docx: "Word document",
  xlsx: "Excel spreadsheet",
  pptx: "PowerPoint",
  image: "Image",
};
