// Domain components reused across pages: meeting cards, document rows, resolution rows.

import { Link } from "react-router";
import { CalendarDays, Clock, MapPin, ChevronRight } from "lucide-react";
import { useApp, useUser } from "../app/AppContext";
import { Badge, FILE_KIND_LABEL, FileIcon, Notice, StatusBadge } from "../components/ui";
import { COUNCIL_NOTICE_DAYS, shortNotice } from "../lib/calendar";
import { formatBytes, formatDate, formatShortDate, formatWeekday, isOverdue } from "../lib/format";
import { freshness } from "../lib/personal";
import { useAsync } from "../lib/useAsync";
import { COMMITTEE_KINDS, type AgendaItem, type CouncilDocument, type Councillor, type Meeting, type MeetingType, type Resolution } from "../types";

export function MeetingMeta({ meeting, className = "" }: { meeting: Meeting; className?: string }) {
  return (
    <dl className={`flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem] text-muted ${className}`}>
      <div className="flex items-center gap-1.5">
        <dt className="sr-only">Date</dt>
        <CalendarDays aria-hidden className="size-4" />
        <dd>
          {formatWeekday(meeting.date)}, {formatDate(meeting.date)}
        </dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="sr-only">Time</dt>
        <Clock aria-hidden className="size-4" />
        <dd>{meeting.startTime} hrs</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="sr-only">Venue</dt>
        <MapPin aria-hidden className="size-4" />
        <dd>{meeting.venue}</dd>
      </div>
    </dl>
  );
}

/** Warns when a Council meeting is too close for the notice the law asks for. It does not stop anyone. */
export function ShortNoticeWarning({ type, date }: { type: MeetingType; date: string }) {
  const days = shortNotice(type, date);
  if (days === null) return null;
  return (
    <Notice tone="amber" title={`Less than ${COUNCIL_NOTICE_DAYS} days’ notice`}>
      {days === 0 ? "This meeting is today." : `This meeting is ${days} day${days === 1 ? "" : "s"} away.`} The Local Government Act asks for written notice to every council member at
      least {COUNCIL_NOTICE_DAYS} days before a Council meeting. You can still save it.
    </Notice>
  );
}

export function MeetingRow({ meeting, to }: { meeting: Meeting; to?: string }) {
  return (
    <Link
      to={to ?? `/meetings/${meeting.id}`}
      className="card flex items-center gap-4 p-4 transition hover:border-brand"
    >
      <div className="hidden w-16 shrink-0 flex-col items-center rounded-lg bg-navy-50 py-2 text-navy-900 sm:flex">
        <span className="text-xs font-semibold uppercase">{formatShortDate(meeting.date).split(" ")[1]}</span>
        <span className="text-2xl font-bold leading-none">{meeting.date.slice(8, 10)}</span>
        <span className="text-xs text-muted">{meeting.date.slice(0, 4)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={meeting.status} />
          <span className="text-sm text-muted">{meeting.type}</span>
          <span className="text-sm text-muted">· {meeting.reference}</span>
        </div>
        <p className="mt-1 font-semibold text-navy-900">{meeting.title}</p>
        <MeetingMeta meeting={meeting} className="mt-1 text-sm" />
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
    </Link>
  );
}

export function FreshnessBadge({ doc, meetingDate }: { doc: CouncilDocument; meetingDate?: string }) {
  const user = useUser();
  const state = freshness(user.id, doc, meetingDate);
  if (state === "new") return <Badge tone="blue">New</Badge>;
  if (state === "updated") return <Badge tone="blue">Updated v{doc.version}</Badge>;
  return null;
}

export function DocumentRow({
  doc,
  to,
  agendaItem,
  meetingDate,
  showMeta = true,
}: {
  doc: CouncilDocument;
  to: string;
  agendaItem?: AgendaItem;
  /** The date of the paper's meeting, so its papers stay marked New until opened. */
  meetingDate?: string;
  showMeta?: boolean;
}) {
  const superseded = doc.status === "Superseded";
  return (
    <Link
      to={to}
      className={`flex items-center gap-3 rounded-lg border border-line bg-white p-3 transition hover:border-brand ${superseded ? "opacity-75" : ""}`}
    >
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${doc.fileKind === "pdf" ? "bg-danger-50 text-danger-700" : "bg-info-50 text-info-700"}`}>
        <FileIcon kind={doc.fileKind} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-navy-900">{doc.title}</span>
          <FreshnessBadge doc={doc} meetingDate={meetingDate} />
          {doc.status !== "Published" && <StatusBadge status={doc.status} />}
        </span>
        {showMeta && (
          <span className="mt-0.5 block text-sm text-muted">
            {doc.category} · v{doc.version} · {FILE_KIND_LABEL[doc.fileKind]} · {formatBytes(doc.sizeBytes)} · {formatShortDate(doc.uploadedAt)}
            {agendaItem && ` · Item ${agendaItem.number}`}
          </span>
        )}
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
    </Link>
  );
}

export function ResolutionStatusBadges({ res }: { res: Resolution }) {
  const overdue = isOverdue(res.targetDate, res.status);
  return (
    <span className="flex flex-wrap gap-1.5">
      <StatusBadge status={res.status} />
      {overdue && <Badge tone="red">Overdue</Badge>}
      {res.kind === "Recommendation" && <Badge tone="blue">{res.councilDecision ? `Council: ${res.councilDecision}` : "Waiting for Council"}</Badge>}
      {res.recordStatus === "Draft" && <Badge tone="amber">Draft record (not adopted)</Badge>}
    </span>
  );
}

export function ResolutionRow({ res, meeting }: { res: Resolution; meeting?: Meeting }) {
  const { council } = useApp();
  return (
    <Link to={`/resolutions/${res.id}`} className="card block p-4 transition hover:border-brand">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted">{res.kind} {res.reference}</span>
        <ResolutionStatusBadges res={res} />
      </div>
      <p className="mt-1 font-semibold text-navy-900">{res.subject}</p>
      <p className="mt-1 text-sm text-muted">
        {council.words(res.department)}
        {res.targetDate && ` · Target ${formatDate(res.targetDate)}`}
        {meeting && ` · ${meeting.title}`}
      </p>
    </Link>
  );
}

/** Drop-down of councillors, used to record who proposed or seconded a motion. */
export function CouncillorSelect({
  id,
  value,
  councillors,
  exclude,
  onChange,
}: {
  id: string;
  value: string | null;
  councillors: Councillor[];
  exclude?: string | null;
  onChange: (id: string | null) => void;
}) {
  return (
    <select id={id} className="field" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Not recorded</option>
      {councillors
        .filter((c) => c.id !== exclude)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
    </select>
  );
}

/** Drop-down of the council's committees, by name. */
export function CommitteeSelect({
  id,
  value,
  none,
  activeOnly = false,
  onChange,
}: {
  id: string;
  value: string;
  none: string;
  /** Leave out committees that get no new meetings. The one chosen stays listed. */
  activeOnly?: boolean;
  onChange: (name: string) => void;
}) {
  const { api } = useApp();
  const committees = useAsync(() => api.committees(), [api]).data ?? [];
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {COMMITTEE_KINDS.map((kind) => (
        <optgroup key={kind} label={`${kind} committees`}>
          {committees
            .filter((c) => c.kind === kind && (!activeOnly || c.active || c.name === value))
            .map((c) => (
              <option key={c.code}>{c.name}</option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}
