import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Gavel, RotateCcw } from "lucide-react";
import { useApp, useCanMinute } from "../app/AppContext";
import { Button, EmptyState, ErrorBlock, Field, LoadingBlock, MoreFilters, Notice, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import { CouncillorSelect, ResolutionRow, ResolutionStatusBadges } from "../features/shared";
import { formatDate, isOverdue, yearOptions } from "../lib/format";
import { eligibleMovers } from "../features/committee";
import { errorText, useAsync, useDebouncedInput } from "../lib/useAsync";
import { DEPARTMENTS, RESOLUTION_STATUSES, type Department, type ResolutionStatus } from "../types";

export function ResolutionsPage() {
  const { api, council } = useApp();
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") ?? "") as ResolutionStatus | "";
  const department = (params.get("department") ?? "") as Department | "";
  const meetingId = params.get("meetingId") ?? "";
  const year = params.get("year") ? Number(params.get("year")) : "";
  const q = params.get("q") ?? "";

  const meetings = useAsync(() => api.listMeetings(), [api]);
  const state = useAsync(() => api.listResolutions({ status, department, meetingId, year, q }), [api, status, department, meetingId, year, q]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };  const [qText, setQText] = useDebouncedInput(q, (next) => set("q", next));

  const meetingById = new Map((meetings.data ?? []).map((m) => [m.id, m]));
  const filtered = Boolean(status || department || meetingId || year || q);

  return (
    <>
      <PageHeader
        title="Resolutions register"
        crumbs={[{ label: "Home", to: "/" }, { label: "Resolutions" }]}
        description="Council decisions, who is responsible and how implementation is progressing. Each resolution links back to the meeting and agenda item it came from."
      />
      <section aria-label="Filters" className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1.3fr_1.5fr_0.8fr_auto]">
        <div>
          <label htmlFor="rq" className="label">
            Search
          </label>
          <input id="rq" type="search" className="field" placeholder="Subject, wording or reference" value={qText} onChange={(e) => setQText(e.target.value)} />
        </div>
        <MoreFilters active={[status, department, meetingId, year].filter(Boolean).length}>
          <div>
            <label htmlFor="rstatus" className="label">
              Status
            </label>
            <select id="rstatus" className="field" value={status} onChange={(e) => set("status", e.target.value)}>
              <option value="">All</option>
              {RESOLUTION_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rdept" className="label">
              Department
            </label>
            <select id="rdept" className="field" value={department} onChange={(e) => set("department", e.target.value)}>
              <option value="">All</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {council.words(d)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rmeeting" className="label">
              Meeting
            </label>
            <select id="rmeeting" className="field" value={meetingId} onChange={(e) => set("meetingId", e.target.value)}>
              <option value="">All meetings</option>
              {(meetings.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {formatDate(m.date)}: {m.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ryear" className="label">
              Year
            </label>
            <select id="ryear" className="field" value={year} onChange={(e) => set("year", e.target.value)}>
              <option value="">All</option>
              {yearOptions().map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setParams({}, { replace: true })} disabled={!filtered} icon={<RotateCcw aria-hidden className="size-4" />} className="w-full">
              Clear
            </Button>
          </div>
        </MoreFilters>
      </section>

      {state.loading && !state.data && <LoadingBlock rows={5} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data?.length === 0 && (
        <EmptyState icon={<Gavel />} title="No resolutions match these filters" action={<Button onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
      )}
      {state.data && state.data.length > 0 && (
        <>
          {/* Phones and tablets held upright: cards. The table needs more width. */}
          <ul className="space-y-2 lg:hidden">
            {state.data.map((r) => (
              <li key={r.id}>
                <ResolutionRow res={r} meeting={meetingById.get(r.meetingId)} />
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[46rem] text-left">
              <caption className="sr-only">Resolutions</caption>
              <thead className="border-b border-line bg-navy-50 text-sm text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Reference
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Subject
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Department
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Target date
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {state.data.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-navy-50/60">
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-semibold text-muted">{r.reference}</td>
                    <td className="px-4 py-3">
                      <Link to={`/resolutions/${r.id}`} className="font-semibold text-navy-900 hover:underline">
                        {r.subject}
                      </Link>
                      <p className="text-sm text-muted">{meetingById.get(r.meetingId)?.title}</p>
                    </td>
                    <td className="px-4 py-3 text-[0.95rem]">{council.words(r.department)}</td>
                    <td className={`whitespace-nowrap px-4 py-3 text-[0.95rem] ${isOverdue(r.targetDate, r.status) ? "font-semibold text-danger-700" : ""}`}>
                      {r.targetDate ? formatDate(r.targetDate) : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <ResolutionStatusBadges res={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

export function ResolutionDetailPage() {
  const { resolutionId = "" } = useParams();
  const { api, council } = useApp();
  const canMinute = useCanMinute();
  const toast = useToast();
  const state = useAsync(async () => {
    const res = await api.getResolution(resolutionId);
    const [detail, councillors] = await Promise.all([api.getMeeting(res.meetingId).catch(() => null), api.councillors()]);
    return { res, detail, councillors };
  }, [api, resolutionId]);
  const [status, setStatus] = useState<ResolutionStatus | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (state.loading) return <LoadingBlock rows={4} />;
  if (state.error || !state.data) return <ErrorBlock message={state.error ?? ""} onRetry={state.reload} />;
  const { res, detail, councillors } = state.data;
  const item = detail?.agenda.find((a) => a.id === res.agendaItemId);
  const movers = eligibleMovers(detail, councillors, [res.proposedBy, res.secondedBy]);

  const canEdit = canMinute(detail?.meeting);

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.updateResolution(res.id, {
        ...(status && status !== res.status ? { status } : {}),
        ...(note.trim() ? { progressNote: note.trim() } : {}),
      });
      state.setData((d) => (d ? { ...d, res: updated } : d));
      setNote("");
      setStatus("");
      toast("Progress updated.");
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const setMover = async (patch: { proposedBy: string | null } | { secondedBy: string | null }) => {
    setBusy(true);
    try {
      const updated = await api.updateResolution(res.id, patch);
      state.setData((d) => (d ? { ...d, res: updated } : d));
      toast("Saved.");
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const record = async () => {
    setBusy(true);
    try {
      const updated = await api.updateResolution(res.id, { recordStatus: "Recorded" });
      state.setData((d) => (d ? { ...d, res: updated } : d));
      toast("Marked as a recorded decision.");
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={res.subject}
        crumbs={[{ label: "Resolutions", to: "/resolutions" }, { label: res.reference }]}
        description={<ResolutionStatusBadges res={res} />}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {res.recordStatus === "Draft" && (
            <Notice tone="amber" title="Draft record">
              This is a draft entry prepared by the {council.head}’s office. It is not an adopted decision until it is recorded in the confirmed minutes.
            </Notice>
          )}
          <section className="card p-5">
            <h2 className="mb-2 font-bold text-navy-900">{res.kind === "Recommendation" ? "Recommendation to Council" : "Resolution wording"}</h2>
            <blockquote className="border-l-4 border-navy-900 pl-4 text-[1.05rem] leading-relaxed">{res.wording}</blockquote>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 font-bold text-navy-900">Progress notes</h2>
            {res.progressNotes.length ? (
              <ol className="space-y-3 border-l-2 border-line pl-4">
                {[...res.progressNotes].reverse().map((n, i) => (
                  <li key={i}>
                    <p className="text-sm text-muted">
                      {formatDate(n.date)} · {n.author}
                    </p>
                    <p>{n.note}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted">No progress has been reported yet.</p>
            )}
            {canEdit && (
              <div className="mt-5 space-y-3 border-t border-line pt-4">
                <h3 className="font-semibold">Update progress</h3>
                <Field label="Status" htmlFor="res-status">
                  <select id="res-status" className="field" value={status || res.status} onChange={(e) => setStatus(e.target.value as ResolutionStatus)}>
                    {RESOLUTION_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Progress note" htmlFor="res-note" hint="For example: contractor appointed; works 40% complete.">
                  <textarea id="res-note" className="field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={save} disabled={busy || (!note.trim() && (!status || status === res.status))}>
                    Save update
                  </Button>
                  {res.recordStatus === "Draft" && (
                    <Button onClick={record} disabled={busy}>
                      Mark as recorded decision
                    </Button>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
        <aside className="card h-fit p-5">
          <h2 className="mb-3 font-bold text-navy-900">Source and responsibility</h2>
          <dl className="space-y-3 text-[0.95rem]">
            <div>
              <dt className="text-sm text-muted">Meeting</dt>
              <dd>
                {detail ? (
                  <Link to={`/meetings/${detail.meeting.id}`} className="font-semibold text-navy-900 underline">
                    {detail.meeting.title}
                  </Link>
                ) : (
                  "Not available"
                )}
                {detail && <p className="text-sm text-muted">{detail.meeting.reference}</p>}
              </dd>
            </div>
            {item && detail && (
              <div>
                <dt className="text-sm text-muted">Agenda item</dt>
                <dd>
                  <Link to={`/meetings/${detail.meeting.id}/agenda/${item.id}`} className="font-semibold text-navy-900 underline">
                    {item.number}. {item.title}
                  </Link>
                </dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-muted">Responsible department</dt>
              <dd>{council.words(res.department)}</dd>
            </div>
            {(
              [
                ["Proposed by", res.proposedBy],
                ["Seconded by", res.secondedBy],
              ] as const
            ).map(([label, id]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd>
                  {id ? (
                    <Link to={`/councillors/${id}`} className="font-semibold text-navy-900 underline">
                      {councillors.find((c) => c.id === id)?.name ?? "Councillor"}
                    </Link>
                  ) : (
                    "Not recorded"
                  )}
                </dd>
              </div>
            ))}
            <div>
              <dt className="text-sm text-muted">Date adopted</dt>
              <dd>{res.dateAdopted ? formatDate(res.dateAdopted) : "Not yet adopted"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Target completion</dt>
              <dd className={isOverdue(res.targetDate, res.status) ? "font-semibold text-danger-700" : ""}>{formatDate(res.targetDate)}</dd>
            </div>
            {res.kind === "Recommendation" && (
              <div>
                <dt className="text-sm text-muted">Council’s decision</dt>
                <dd>
                  {res.councilDecision && res.councilMeetingId ? (
                    <Link to={`/meetings/${res.councilMeetingId}`} className="font-semibold text-navy-900 underline">
                      {res.councilDecision}
                    </Link>
                  ) : (
                    "Waiting for Council"
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-muted">Record status</dt>
              <dd>
                <StatusBadge status={res.recordStatus} />
              </dd>
            </div>
          </dl>
          {canEdit && detail?.minutes?.status !== "Confirmed" && (
            <fieldset disabled={busy} className="mt-5 space-y-3 border-t border-line pt-4">
              <legend className="sr-only">Who moved the motion</legend>
              <Field label="Change proposer" htmlFor="res-proposed">
                <CouncillorSelect id="res-proposed" value={res.proposedBy} exclude={res.secondedBy} councillors={movers} onChange={(v) => setMover({ proposedBy: v })} />
              </Field>
              <Field label="Change seconder" htmlFor="res-seconded">
                <CouncillorSelect id="res-seconded" value={res.secondedBy} exclude={res.proposedBy} councillors={movers} onChange={(v) => setMover({ secondedBy: v })} />
              </Field>
            </fieldset>
          )}
        </aside>
      </div>
    </>
  );
}
