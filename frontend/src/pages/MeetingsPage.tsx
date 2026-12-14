import { useSearchParams } from "react-router";
import { CalendarDays, RotateCcw } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Button, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "../components/ui";
import { MeetingRow } from "../features/shared";
import { todayIso } from "../lib/format";
import { useAsync, useDebouncedInput } from "../lib/useAsync";
import { COMMITTEES, MEETING_STATUSES, MEETING_TYPES, type CommitteeName, type MeetingStatus, type MeetingType } from "../types";

const YEARS = [2027, 2026, 2025];

export function MeetingsPage() {
  const { api } = useApp();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const type = (params.get("type") ?? "") as MeetingType | "";
  const year = params.get("year") ? Number(params.get("year")) : "";
  const status = (params.get("status") ?? "") as MeetingStatus | "";
  const committee = (params.get("committee") ?? "") as CommitteeName | "";

  const state = useAsync(() => api.listMeetings({ q, type, year, status, committee }), [api, q, type, year, status, committee]);

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };  const [qText, setQText] = useDebouncedInput(q, (next) => setFilter("q", next));


  const today = todayIso();
  const upcoming = (state.data ?? []).filter((m) => m.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = (state.data ?? []).filter((m) => m.date < today);
  const filtered = Boolean(q || type || year || status || committee);

  return (
    <>
      <PageHeader
        title="Meetings & Archive"
        crumbs={[{ label: "Home", to: "/" }, { label: "Meetings & Archive" }]}
        description="Upcoming, current and past meetings. Open a meeting to see its agenda, papers, minutes, resolutions and attendance."
      />

      <section aria-label="Filters" className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1.6fr_1.3fr_0.9fr_1.1fr_auto]">
        <div>
          <label htmlFor="mq" className="label">
            Search
          </label>
          <input id="mq" type="search" className="field" placeholder="Title, reference or venue" value={qText} onChange={(e) => setQText(e.target.value)} />
        </div>
        <div>
          <label htmlFor="mcommittee" className="label">
            Committee
          </label>
          <select id="mcommittee" className="field" value={committee} onChange={(e) => setFilter("committee", e.target.value)}>
            <option value="">All committees</option>
            {(["Standing", "Special"] as const).map((kind) => (
              <optgroup key={kind} label={`${kind} committees`}>
                {COMMITTEES.filter((c) => c.kind === kind).map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="mtype" className="label">
            Meeting type
          </label>
          <select id="mtype" className="field" value={type} onChange={(e) => setFilter("type", e.target.value)}>
            <option value="">All types</option>
            {MEETING_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="myear" className="label">
            Year
          </label>
          <select id="myear" className="field" value={year} onChange={(e) => setFilter("year", e.target.value)}>
            <option value="">All years</option>
            {YEARS.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="mstatus" className="label">
            Status
          </label>
          <select id="mstatus" className="field" value={status} onChange={(e) => setFilter("status", e.target.value)}>
            <option value="">All statuses</option>
            {MEETING_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <Button onClick={() => setParams({}, { replace: true })} disabled={!filtered} icon={<RotateCcw aria-hidden className="size-4" />} className="w-full">
            Clear
          </Button>
        </div>
      </section>

      {state.loading && !state.data && <LoadingBlock rows={5} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && state.data.length === 0 && (
        <EmptyState
          icon={<CalendarDays />}
          title="No meetings match these filters"
          action={
            <Button variant="primary" onClick={() => setParams({}, { replace: true })}>
              Show all meetings
            </Button>
          }
        >
          Try a different year or meeting type, or clear the search.
        </EmptyState>
      )}
      {state.data && state.data.length > 0 && (
        <div className="space-y-8">
          {upcoming.length > 0 && (
            <section aria-labelledby="up">
              <h2 id="up" className="mb-3 text-lg font-bold text-navy-900">
                Upcoming <span className="font-normal text-muted">({upcoming.length})</span>
              </h2>
              <div className="space-y-2">
                {upcoming.map((m) => (
                  <MeetingRow key={m.id} meeting={m} />
                ))}
              </div>
            </section>
          )}
          {past.length > 0 && (
            <section aria-labelledby="past">
              <h2 id="past" className="mb-3 text-lg font-bold text-navy-900">
                Past meetings and archive <span className="font-normal text-muted">({past.length})</span>
              </h2>
              <div className="space-y-2">
                {past.map((m) => (
                  <MeetingRow key={m.id} meeting={m} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
