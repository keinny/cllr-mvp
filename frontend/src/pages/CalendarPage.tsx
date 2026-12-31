// Council Calendar: every meeting and event by month. Committee clerks and ICT set them up here; everyone else reads.

import { useState } from "react";
import { useSearchParams } from "react-router";
import { CalendarPlus, CalendarRange, ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import { SCHEDULERS, useApp } from "../app/AppContext";
import { Button, ConfirmDialog, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "../components/ui";
import { useToast } from "../components/Toast";
import { EventFormDialog, EventRow } from "../features/calendarEvents";
import { MeetingFormDialog } from "../features/desk/forms";
import { MeetingRow } from "../features/shared";
import { addMonths, calendarEntries, entriesBetween, entryId, entryLabel, monthGrid, type CalendarEntry } from "../lib/calendar";
import { formatDate, formatWeekday, todayIso } from "../lib/format";
import { errorText, useAsync } from "../lib/useAsync";
import type { CalendarEvent, Meeting } from "../types";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MAX_SHOWN = 3;

const isDraft = (m: Meeting) => m.status === "Draft" || m.status === "Awaiting approval";

const LOOKS = {
  Meeting: "border-brand bg-navy-100 text-navy-900",
  "Draft meeting": "border-dashed border-brand bg-white text-navy-900",
  Event: "border-ok-700 bg-ok-50 text-ok-700",
  "Public holiday": "border-danger-700 bg-danger-50 text-danger-700",
  Deadline: "border-warn-800 bg-warn-50 text-warn-800",
};
type Look = keyof typeof LOOKS;

function lookOf(entry: CalendarEntry): Look {
  if (entry.type === "meeting") return isDraft(entry.meeting) ? "Draft meeting" : "Meeting";
  return entry.event.kind === "Public holiday" || entry.event.kind === "Deadline" ? entry.event.kind : "Event";
}

type Form = { type: "meeting"; meeting?: Meeting } | { type: "event"; event?: CalendarEvent };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function CalendarPage() {
  const { api, can } = useApp();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const state = useAsync(async () => {
    const [meetings, events] = await Promise.all([api.listMeetings(), api.events()]);
    return calendarEntries(meetings, events);
  }, [api]);
  const [form, setForm] = useState<Form | null>(null);
  const [removing, setRemoving] = useState<CalendarEvent | null>(null);
  const [busy, setBusy] = useState(false);

  const today = todayIso();
  const setsUp = can(...SCHEDULERS);
  const month = MONTH.test(params.get("month") ?? "") ? params.get("month")! : today.slice(0, 7);
  const grid = monthGrid(month);
  const day = grid.includes(params.get("day") ?? "") ? params.get("day")! : null;
  const monthName = formatDate(`${month}-01`).slice(3);
  const entries = state.data ?? [];
  const listed = day ? entriesBetween(entries, day, day) : entriesBetween(entries, `${month}-01`, `${month}-31`);
  const looks = (Object.keys(LOOKS) as Look[]).filter((look) => look !== "Draft meeting" || setsUp || can("secretary"));

  const show = (nextMonth: string, nextDay: string | null = null) => setParams({ month: nextMonth, ...(nextDay && { day: nextDay }) }, { replace: true });

  const saved = (date: string) => {
    setForm(null);
    show(date.slice(0, 7), date);
    state.reload();
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.removeEvent(removing.id);
      toast(`Removed "${removing.title}" from the calendar.`);
      setRemoving(null);
      state.reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const others = (own?: string) => (date: string) => entriesBetween(entries, date, date).filter((e) => entryId(e) !== own).map(entryLabel);

  return (
    <>
      <PageHeader
        title="Council Calendar"
        crumbs={[{ label: "Home", to: "/" }, { label: "Council Calendar" }]}
        description={setsUp ? "Set up meetings and add other events. Tap a day to see it or to add something on it." : "All council meetings and events. Tap a day to see what is on."}
        actions={
          setsUp && (
            <>
              <Button variant="primary" size="lg" onClick={() => setForm({ type: "meeting" })} icon={<CalendarPlus aria-hidden className="size-5" />}>
                Set up meeting
              </Button>
              <Button size="lg" onClick={() => setForm({ type: "event" })} icon={<Plus aria-hidden className="size-5" />}>
                Add event
              </Button>
            </>
          )
        }
      />

      {state.loading && !state.data && <LoadingBlock rows={5} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && (
        <>
          <section aria-label="Month" className="card mb-6 p-2 sm:p-4">
            <div className="mb-3 flex items-center gap-1 sm:gap-2">
              <h2 aria-live="polite" className="min-w-0 flex-1 px-2 text-lg font-semibold text-navy-900 sm:text-xl">
                {monthName}
              </h2>
              <Button onClick={() => show(today.slice(0, 7), today)}>Today</Button>
              <Button variant="ghost" aria-label="Previous month" onClick={() => show(addMonths(month, -1))} icon={<ChevronLeft className="size-6" />} />
              <Button variant="ghost" aria-label="Next month" onClick={() => show(addMonths(month, 1))} icon={<ChevronRight className="size-6" />} />
            </div>
            <div aria-hidden className="grid grid-cols-7 text-center text-sm font-semibold text-muted">
              {WEEKDAYS.map((name) => (
                <span key={name} className="pb-1">
                  {name.slice(0, 3)}
                </span>
              ))}
            </div>
            <ul className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line">
              {grid.map((date) => (
                <li key={date} className="min-w-0 bg-white">
                  <DayButton
                    date={date}
                    entries={entriesBetween(entries, date, date)}
                    outside={!date.startsWith(month)}
                    isToday={date === today}
                    selected={date === day}
                    onSelect={() => show(month, date === day ? null : date)}
                  />
                </li>
              ))}
            </ul>
            <ul aria-label="Colours" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-sm text-muted">
              {looks.map((look) => (
                <li key={look} className="flex items-center gap-1.5">
                  <span aria-hidden className={`size-3.5 rounded border ${LOOKS[look]}`} /> {look}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="listed">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 id="listed" className="mr-auto text-lg font-bold text-navy-900">
                {day ? `${formatWeekday(day)}, ${formatDate(day)}` : `All of ${monthName}`}
              </h2>
              {day && <Button onClick={() => show(month)}>Show all of {monthName}</Button>}
            </div>
            {listed.length === 0 ? (
              <EmptyState icon={<CalendarRange />} title={day ? "Nothing on this day" : "Nothing this month"}>
                {setsUp && "Use Set up meeting or Add event above."}
              </EmptyState>
            ) : (
              <ul className="space-y-2">
                {listed.map((e) => (
                  <li key={entryId(e)}>
                    {e.type === "event" ? (
                      <EventRow
                        event={e.event}
                        onEdit={setsUp ? () => setForm({ type: "event", event: e.event }) : undefined}
                        onRemove={setsUp ? () => setRemoving(e.event) : undefined}
                      />
                    ) : (
                      <div className="flex items-stretch gap-2">
                        <div className="min-w-0 flex-1">
                          <MeetingRow meeting={e.meeting} />
                        </div>
                        {setsUp && !["Completed", "Archived"].includes(e.meeting.status) && (
                          <Button aria-label={`Edit ${e.meeting.title}`} onClick={() => setForm({ type: "meeting", meeting: e.meeting })} icon={<Pencil className="size-5" />} />
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {form?.type === "meeting" && (
        <MeetingFormDialog open meeting={form.meeting} date={day ?? ""} alsoOn={others(form.meeting?.id)} onClose={() => setForm(null)} onSaved={(m) => saved(m.date)} />
      )}
      {form?.type === "event" && <EventFormDialog event={form.event} date={day ?? ""} onClose={() => setForm(null)} onSaved={(e) => saved(e.startDate)} />}
      <ConfirmDialog
        open={removing !== null}
        title="Remove this event?"
        message={
          <p>
            Remove <strong>{removing?.title}</strong> from the Council Calendar? Nobody will see it any more.
          </p>
        }
        confirmLabel="Remove event"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

/** One square of the month: titles on wide screens, coloured dots on phones. */
function DayButton({
  date,
  entries,
  outside,
  isToday,
  selected,
  onSelect,
}: {
  date: string;
  entries: CalendarEntry[];
  outside: boolean;
  isToday: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const label = [`${formatWeekday(date)}, ${formatDate(date)}`, isToday && "today", entries.length ? entries.map(entryLabel).join("; ") : "nothing planned"];
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label.filter(Boolean).join(", ")}
      onClick={onSelect}
      className={`flex h-full min-h-14 w-full flex-col items-stretch gap-1 p-1 text-left align-top transition-colors hover:bg-navy-50 focus-visible:-outline-offset-2 md:min-h-28 ${
        selected ? "bg-navy-50 ring-2 ring-inset ring-brand" : outside ? "bg-canvas" : ""
      }`}
    >
      <span
        className={`flex size-7 items-center justify-center self-center rounded-full text-sm font-semibold md:self-start ${
          isToday ? "bg-brand text-white" : outside ? "text-muted" : "text-navy-900"
        }`}
      >
        {Number(date.slice(8))}
      </span>
      <span className="flex justify-center gap-1 md:hidden">
        {entries.slice(0, MAX_SHOWN).map((e) => (
          <span key={entryId(e)} className={`size-2.5 rounded-full border-2 ${LOOKS[lookOf(e)]}`} />
        ))}
      </span>
      <span className="hidden flex-col gap-1 md:flex">
        {entries.slice(0, MAX_SHOWN).map((e) => (
          <span key={entryId(e)} className={`truncate rounded border border-l-4 px-1 text-xs leading-5 ${LOOKS[lookOf(e)]}`}>
            {entryLabel(e)}
          </span>
        ))}
        {entries.length > MAX_SHOWN && <span className="px-1 text-xs text-muted">{entries.length - MAX_SHOWN} more</span>}
      </span>
    </button>
  );
}
