// Home: a simple dashboard. One clear next step (read the papers for the next
// meeting), the papers not yet opened, large shortcuts, a search box and the
// latest notices. Short words, large tap targets, one column on phones.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import {
  Bell,
  BookOpenText,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Clock,
  FilePenLine,
  FolderKanban,
  Gavel,
  ListOrdered,
  LockKeyhole,
  MapPin,
  PenLine,
  Search,
  UserRound,
  Wallet,
} from "lucide-react";
import { SCHEDULERS, useApp, useUser } from "../app/AppContext";
import { Button, ButtonLink, ErrorBlock, FileIcon, LoadingBlock } from "../components/ui";
import { meetingMembers } from "../features/committee";
import { useWaitForUnlock } from "../features/signIn";
import { formatDate, formatWeekday, greeting, isOverdue, todayIso, whenFromToday } from "../lib/format";
import { freshness } from "../lib/personal";
import { useAsync } from "../lib/useAsync";
import type { CouncilDocument, Meeting, MeetingAccess } from "../types";

const MAX_UNREAD_SHOWN = 3;
const MAX_NOTICES_SHOWN = 2;

export function HomePage() {
  const { api, can, council } = useApp();
  const user = useUser();
  const state = useAsync(async () => {
    const [meetings, documents, resolutions, announcements] = await Promise.all([
      api.listMeetings(),
      api.listDocuments({ status: "Published" }),
      api.listResolutions(),
      api.announcements(),
    ]);
    const next = nextMeeting(meetings, todayIso());
    const detail = next?.type === "Committee Meeting" ? await api.getMeeting(next.id) : null;
    const access = detail?.access ?? null;
    const member = detail?.access.locked ? meetingMembers(detail, await api.councillors()).some((c) => c.id === user.councillorId) : false;
    const meetingDates = new Map(meetings.map((m) => [m.id, m.date]));
    return { documents, meetingDates, resolutions, announcements, next, access, member };
  }, [api, user.councillorId]);

  const waiting = state.data?.member && state.data.access?.stage === "closed" ? (state.data.next?.id ?? null) : null;
  useWaitForUnlock(waiting, ({ access }) => state.setData((d) => (d ? { ...d, access } : d)));

  useEffect(() => {
    document.title = "Home · CouncilConnect";
  }, []);

  const today = todayIso();

  return (
    <div className="mx-auto max-w-3xl lg:max-w-none">
      <header className="mb-5">
        <h1 className="text-2xl font-semibold text-navy-900 sm:text-3xl">
          {greeting()}, {user.name}
        </h1>
        <p className="mt-1 text-lg text-muted">
          {formatWeekday(today)}, {formatDate(today)}
        </p>
      </header>

      {state.loading && !state.data && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data &&
        (() => {
          const { documents, meetingDates, resolutions, announcements, next, access, member } = state.data;
          const unread = documents
            .filter((d) => freshness(user.id, d, d.meetingId ? meetingDates.get(d.meetingId) : undefined) !== null)
            // Papers for the next meeting first, then the newest.
            .sort((a, b) => Number(b.meetingId === next?.id) - Number(a.meetingId === next?.id) || b.uploadedAt.localeCompare(a.uploadedAt));
          const late = resolutions.filter((r) => r.recordStatus === "Recorded" && isOverdue(r.targetDate, r.status, today)).length;

          return (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
              <div className="space-y-6">
                <NextMeetingCard meeting={next} today={today} access={access} member={member} />
                <UnreadPapers docs={unread} />

                <section aria-labelledby="shortcuts">
                  <h2 id="shortcuts" className="mb-3 text-xl font-semibold text-navy-900">
                    Go to
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Shortcut to="/meetings" icon={<CalendarDays className="size-7" />} title="Meetings" text="All meetings and minutes" />
                    <Shortcut
                      to="/calendar"
                      icon={<CalendarRange className="size-7" />}
                      title="Council Calendar"
                      text={can(...SCHEDULERS) ? "Set up meetings and events" : "Dates of meetings and events"}
                    />
                    <Shortcut
                      to="/resolutions"
                      icon={<Gavel className="size-7" />}
                      title="Resolutions"
                      text="What the Council decided"
                      flag={late > 0 ? `${late} late` : undefined}
                    />
                    <Shortcut to="/budgets" icon={<Wallet className="size-7" />} title="Budgets" text="Budget and money reports" />
                    {user.councillorId && (
                      <Shortcut to="/profile" icon={<UserRound className="size-7" />} title="My profile" text="My committees and motions" />
                    )}
                    {can("clerk", "secretary", "admin") && (
                      <Shortcut to="/clerk" icon={<FilePenLine className="size-7" />} title="Committee Clerk" text="Minutes and recommendations" />
                    )}
                    {can("secretary", "admin") && (
                      <Shortcut to="/desk" icon={<FolderKanban className="size-7" />} title={`${council.head}’s Desk`} text="Agendas, papers and decisions" />
                    )}
                  </div>
                </section>
              </div>
              <div className="space-y-6">
                <SearchBox />

                {announcements.length > 0 && (
                  <section aria-labelledby="notices" className="card p-5">
                    <h2 id="notices" className="mb-1 flex items-center gap-2 text-xl font-semibold text-navy-900">
                      <Bell aria-hidden className="size-5 text-brand" /> Notices
                    </h2>
                    <ul className="divide-y divide-line">
                      {announcements.slice(0, MAX_NOTICES_SHOWN).map((n) => (
                        <li key={n.id} className="py-3">
                          <p className="text-lg font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-base leading-relaxed text-ink">{n.body}</p>
                          <p className="mt-1 text-sm text-muted">{formatDate(n.date)}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          );
        })()}
    </div>
  );
}

/** The next full or ordinary council meeting if there is one, otherwise the next meeting of any kind. */
export function nextMeeting(meetings: Meeting[], today: string): Meeting | undefined {
  const upcoming = meetings
    .filter((m) => m.date >= today && !["Completed", "Archived"].includes(m.status))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  return upcoming.find((m) => m.type === "Full Council Meeting" || m.type === "Ordinary Council Meeting") ?? upcoming[0];
}

function NextMeetingCard({ meeting, today, access, member }: { meeting: Meeting | undefined; today: string; access: MeetingAccess | null; member: boolean }) {
  const { council } = useApp();
  if (!meeting) {
    return (
      <section className="card p-6 text-center">
        <CalendarDays aria-hidden className="mx-auto size-10 text-muted" />
        <h2 className="mt-2 text-xl font-semibold text-navy-900">No meeting coming up</h2>
        <p className="mt-1 text-lg text-muted">The next meeting will show here when the {council.head} adds it.</p>
      </section>
    );
  }
  // A member who has not signed yet; other councillors only read.
  const attend = Boolean(access?.locked && member);
  const AttendIcon = access?.canSign ? PenLine : LockKeyhole;
  return (
    <section aria-labelledby="next-meeting" className="rounded-lg bg-navy-900 p-5 text-white sm:p-6">
      <p className="text-base font-semibold text-white/80">Next meeting · {whenFromToday(meeting.date, today)}</p>
      <h2 id="next-meeting" className="mt-1 text-2xl font-semibold leading-snug">
        {meeting.title}
      </h2>
      <ul className="mt-3 space-y-1.5 text-lg text-white/90">
        <li className="flex items-center gap-3">
          <CalendarDays aria-hidden className="size-5 shrink-0 text-white/70" />
          {formatWeekday(meeting.date)}, {formatDate(meeting.date)}
        </li>
        <li className="flex items-center gap-3">
          <Clock aria-hidden className="size-5 shrink-0 text-white/70" />
          Starts at {meeting.startTime}
        </li>
        <li className="flex items-center gap-3">
          <MapPin aria-hidden className="size-5 shrink-0 text-white/70" />
          {meeting.venue}
        </li>
      </ul>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <ButtonLink
          to={`/meetings/${meeting.id}/pack`}
          size="lg"
          className="min-h-14 bg-white text-lg text-navy-900 hover:bg-navy-50"
          icon={<BookOpenText aria-hidden className="size-6" />}
        >
          {access ? "Read through" : "Read the papers"}
        </ButtonLink>
        <ButtonLink
          to={access?.canSign ? `/meetings/${meeting.id}?attend=1` : `/meetings/${meeting.id}`}
          size="lg"
          variant="ghost"
          className="min-h-14 border border-white/40 text-lg text-white hover:bg-white/10"
          icon={attend ? <AttendIcon aria-hidden className="size-6" /> : <ListOrdered aria-hidden className="size-6" />}
        >
          {attend ? "Attend meeting" : "See the agenda"}
        </ButtonLink>
      </div>
      {attend && !access?.canSign && <p className="mt-3 text-white/85">Attend meeting is locked until ICT unlocks it at the start of the meeting.</p>}
    </section>
  );
}

function UnreadPapers({ docs }: { docs: CouncilDocument[] }) {
  if (docs.length === 0) {
    return (
      <section className="card flex items-center gap-3 p-5">
        <CheckCircle2 aria-hidden className="size-8 shrink-0 text-ok-700" />
        <p className="text-lg font-semibold text-navy-900">No new papers to read.</p>
      </section>
    );
  }
  const shown = docs.slice(0, MAX_UNREAD_SHOWN);
  return (
    <section aria-labelledby="unread" className="card p-5">
      <h2 id="unread" className="text-xl font-semibold text-navy-900">
        {docs.length === 1 ? "1 new paper to read" : `${docs.length} new papers to read`}
      </h2>
      <ul className="mt-3 space-y-2">
        {shown.map((d) => (
          <li key={d.id}>
            <Link
              to={d.meetingId ? `/meetings/${d.meetingId}/pack?doc=${d.id}` : `/documents/${d.id}`}
              className="flex min-h-16 items-center gap-3 rounded-lg border border-line bg-white p-3 transition hover:border-brand active:bg-navy-50"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-info-50 text-info-700">
                <FileIcon kind={d.fileKind} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold leading-snug text-navy-900">{d.title}</span>
                <span className="block text-sm text-muted">{d.version > 1 ? `Changed (version ${d.version})` : "New"}</span>
              </span>
              <ChevronRight aria-hidden className="size-6 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      {docs.length > shown.length && (
        <p className="mt-3 text-base text-muted">
          And {docs.length - shown.length} more. They are marked <strong>New</strong> in the meeting papers.
        </p>
      )}
    </section>
  );
}

function Shortcut({ to, icon, title, text, flag }: { to: string; icon: ReactNode; title: string; text: string; flag?: string }) {
  return (
    <Link to={to} className="card flex min-h-20 items-center gap-4 p-4 transition hover:border-brand active:bg-navy-50 sm:flex-col sm:items-start sm:gap-2">
      <span aria-hidden className="flex shrink-0 items-center text-brand">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-lg font-semibold text-navy-900">{title}</span>
          {flag && <span className="rounded-full bg-danger-50 px-2 py-0.5 text-sm font-semibold text-danger-700">{flag}</span>}
        </span>
        <span className="block text-base text-muted">{text}</span>
      </span>
      <ChevronRight aria-hidden className="size-6 shrink-0 text-muted sm:hidden" />
    </Link>
  );
}

function SearchBox() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (term.length >= 2) navigate(`/search?q=${encodeURIComponent(term)}`);
  };
  return (
    <section aria-labelledby="find" className="card p-5">
      <h2 id="find" className="text-xl font-semibold text-navy-900">
        Find a paper
      </h2>
      <p className="mt-0.5 text-base text-muted">Type a word, for example “roads” or “budget”.</p>
      <form role="search" onSubmit={onSubmit} className="mt-3 flex flex-col gap-3 sm:flex-row lg:flex-col">
        <label htmlFor="home-search" className="sr-only">
          Word to search for
        </label>
        <input
          id="home-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="field min-h-14 flex-1 text-lg lg:flex-none"
          minLength={2}
          enterKeyHint="search"
        />
        <Button type="submit" variant="primary" size="lg" className="min-h-14 text-lg" icon={<Search aria-hidden className="size-6" />}>
          Search
        </Button>
      </form>
    </section>
  );
}
