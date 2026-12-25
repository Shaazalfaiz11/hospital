import Link from "next/link";

export function PageHeader({ title, sub, actions }: { title: string; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {sub ? <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

const STAT_ICON_TONES: Record<string, string> = {
  green: "bg-success/12 text-success",
  lime: "bg-accent/25 text-[#003032] dark:text-accent",
  blue: "bg-info/12 text-info",
  amber: "bg-warning/12 text-warning",
  red: "bg-destructive/12 text-destructive",
  slate: "bg-muted text-muted-foreground",
};

export function Stat({
  label,
  value,
  sub,
  href,
  tone,
  icon,
  iconTone,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  href?: string;
  tone?: "warn" | "bad";
  icon?: React.ReactNode;
  iconTone?: keyof typeof STAT_ICON_TONES;
}) {
  const resolvedIconTone = iconTone ?? (tone === "bad" ? "red" : tone === "warn" ? "amber" : "green");
  const body = (
    <div
      className={`card flex h-full items-start justify-between gap-3 p-5 ${
        href ? "transition hover:border-accent hover:shadow-sm" : ""
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <div
          className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums ${
            tone === "bad" ? "text-destructive" : tone === "warn" ? "text-warning" : "text-foreground"
          }`}
        >
          {value}
        </div>
        {sub ? <div className="mt-1 text-xs text-muted-foreground">{sub}</div> : null}
      </div>
      {icon ? (
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${STAT_ICON_TONES[resolvedIconTone] ?? STAT_ICON_TONES.slate}`}>
          {icon}
        </div>
      ) : null}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

const TONES: Record<string, string> = {
  green: "border-success/25 bg-success/10 text-success",
  amber: "border-warning/25 bg-warning/10 text-warning",
  red: "border-destructive/25 bg-destructive/10 text-destructive",
  blue: "border-info/25 bg-info/10 text-info",
  slate: "border-border bg-muted text-muted-foreground",
  purple: "border-accent/40 bg-accent/20 text-[#003032] dark:text-accent",
};

export function Badge({ tone = "slate", children }: { tone?: keyof typeof TONES | string; children: React.ReactNode }) {
  return <span className={`badge ${TONES[tone] ?? TONES.slate}`}>{children}</span>;
}

export function statusTone(status: string) {
  switch (status) {
    case "NEW":
    case "QUEUED":
    case "READING":
    case "PENDING":
    case "DRAFT":
      return "blue";
    case "NEEDS_REVIEW":
    case "ACCEPTED":
    case "SENT":
    case "OUT_FOR_DELIVERY":
      return "amber";
    case "READY":
    case "COMPLETED":
    case "CONFIRMED":
    case "FINAL":
    case "VERIFIED":
    case "RECEIVED":
      return "green";
    case "REJECTED":
    case "CANCELLED":
    case "FAILED":
    case "VOID":
      return "red";
    default:
      return "slate";
  }
}

export function ScheduleBadge({ schedule }: { schedule: string }) {
  if (schedule === "NONE") return null;
  return <Badge tone={schedule === "H" ? "amber" : "red"}>Sch {schedule}</Badge>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-5 py-12 text-center text-sm text-muted-foreground">{children}</div>;
}

export function Card({ title, actions, children, className = "" }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      {title ? (
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Field({ label, children, hint, className = "" }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
