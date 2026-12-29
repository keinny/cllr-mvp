// The committee clerk's desk: which minutes to write, and which recommendations still wait for Council.

import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { FileUp, Gavel, PenLine } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { Badge, Button, ButtonLink, Dialog, EmptyState, ErrorBlock, Field, LoadingBlock, Notice, PageHeader, StatusBadge } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { formatDate, todayIso } from "../../lib/format";
import { errorText, useAsync } from "../../lib/useAsync";
import { COUNCIL_DECISIONS, COUNCIL_MEETING_TYPES, type CouncilDecision, type Meeting, type Minutes, type Resolution } from "../../types";

export function ClerkHomePage() {
  const { api } = useApp();
  const state = useAsync(async () => {
    const [meetings, minutes, resolutions] = await Promise.all([api.listMeetings(), api.listMinutes(), api.listResolutions()]);
    return { meetings, minutes: new Map(minutes.map((m) => [m.meetingId, m])), recommendations: resolutions.filter((r) => r.kind === "Recommendation") };
  }, [api]);
  const [deciding, setDeciding] = useState<Resolution | null>(null);

  const today = todayIso();
  const { meetings = [], minutes = new Map<string, Minutes>(), recommendations = [] } = state.data ?? {};
  const committee = meetings.filter((m) => m.type === "Committee Meeting");
  const held = committee.filter((m) => m.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const open = held.filter((m) => minutes.get(m.id)?.status !== "Confirmed");
  const confirmed = held.filter((m) => minutes.get(m.id)?.status === "Confirmed");
  const upcoming = committee.filter((m) => m.date > today).sort((a, b) => a.date.localeCompare(b.date));
  const waiting = recommendations.filter((r) => !r.councilDecision);
  const decided = recommendations.filter((r) => r.councilDecision);
  const byId = new Map(meetings.map((m) => [m.id, m]));

  return (
    <>
      <PageHeader
        title="Committee Clerk"
        crumbs={[{ label: "Home", to: "/" }, { label: "Committee Clerk" }]}
        description="Write and upload the minutes of committee meetings, and follow each recommendation to Council."
        actions={
          <ButtonLink to="/clerk/upload" variant="primary" size="lg" icon={<FileUp aria-hidden className="size-5" />}>
            Upload minutes
          </ButtonLink>
        }
      />
      {state.loading && !state.data && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && (
        <div className="space-y-8">
          <MeetingList title="Minutes to finish" meetings={open} minutes={minutes} empty="All minutes are confirmed." />

          <section aria-labelledby="waiting">
            <h2 id="waiting" className="mb-3 text-lg font-bold text-navy-900">
              Recommendations waiting for Council
            </h2>
            {waiting.length ? (
              <ul className="space-y-2">
                {waiting.map((r) => (
                  <li key={r.id} className="card flex flex-wrap items-center gap-3 p-4">
                    <Recommendation res={r} meeting={byId.get(r.meetingId)} />
                    <Button
                      onClick={() => setDeciding(r)}
                      aria-label={`Record Council's decision on ${r.reference}`}
                      icon={<Gavel aria-hidden className="size-4" />}
                    >
                      Record Council’s decision
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing is waiting">Recommendations you write in the minutes are listed here until Council decides on them.</EmptyState>
            )}
          </section>

          <Notice title="From the Local Government Act (Third Schedule)">
            Minutes are confirmed and signed by the person presiding at the same or the next meeting. A copy goes to the Minister within one month after that. A
            committee reports to the Council at one of its next two ordinary meetings.
          </Notice>

          {decided.length > 0 && (
            <section aria-labelledby="decided">
              <h2 id="decided" className="mb-3 text-lg font-bold text-navy-900">
                Decided by Council
              </h2>
              <ul className="space-y-2">
                {decided.map((r) => (
                  <li key={r.id} className="card flex flex-wrap items-center gap-3 p-4">
                    <Recommendation res={r} meeting={byId.get(r.meetingId)} council={byId.get(r.councilMeetingId ?? "")} />
                    <Button variant="ghost" onClick={() => setDeciding(r)} aria-label={`Change Council's decision on ${r.reference}`}>
                      Change
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <MeetingList title="Coming up" meetings={upcoming} minutes={minutes} empty="No committee meetings are planned." />
          <MeetingList title="Confirmed minutes" meetings={confirmed} minutes={minutes} empty="No minutes are confirmed yet." />
        </div>
      )}
      {deciding && (
        <CouncilDecisionDialog
          res={deciding}
          meetings={meetings}
          onClose={() => setDeciding(null)}
          onSaved={() => {
            setDeciding(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}

function MeetingList({ title, meetings, minutes, empty }: { title: string; meetings: Meeting[]; minutes: Map<string, Minutes>; empty: string }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-navy-900">{title}</h2>
      {meetings.length ? (
        <ul className="space-y-2">
          {meetings.map((m) => {
            const status = minutes.get(m.id)?.status;
            return (
              <li key={m.id} className="card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-semibold text-navy-900">{m.title}</p>
                  <p className="text-sm text-muted">
                    {formatDate(m.date)} · {m.reference}
                  </p>
                </div>
                {status ? <StatusBadge status={status} /> : <Badge>Not started</Badge>}
                <ButtonLink to={`/clerk/meetings/${m.id}`} variant={status || m.date > todayIso() ? "secondary" : "primary"} icon={<PenLine aria-hidden className="size-4" />}>
                  {status === "Confirmed" ? "Open" : status ? "Continue" : "Write minutes"}
                  <span className="sr-only">: {m.title}</span>
                </ButtonLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </section>
  );
}

function Recommendation({ res, meeting, council }: { res: Resolution; meeting?: Meeting; council?: Meeting }) {
  return (
    <div className="min-w-0 flex-1 basis-64">
      <p className="flex flex-wrap items-center gap-2">
        <Link to={`/resolutions/${res.id}`} className="font-semibold text-navy-900 underline">
          {res.subject}
        </Link>
        {res.councilDecision && (
          <Badge tone={res.councilDecision === "Not adopted" ? "red" : res.councilDecision === "Referred back" ? "amber" : "green"}>
            {res.councilDecision}
          </Badge>
        )}
      </p>
      <p className="mt-1">{res.wording}</p>
      <p className="mt-1 text-sm text-muted">
        {meeting?.title ?? "Committee meeting"}, {formatDate(meeting?.date)}
        {council && ` · Council, ${formatDate(council.date)}`}
      </p>
    </div>
  );
}

function CouncilDecisionDialog({ res, meetings, onClose, onSaved }: { res: Resolution; meetings: Meeting[]; onClose: () => void; onSaved: () => void }) {
  const { api } = useApp();
  const toast = useToast();
  const from = meetings.find((m) => m.id === res.meetingId)?.date ?? "";
  const today = todayIso();
  const councils = meetings
    .filter((m) => COUNCIL_MEETING_TYPES.includes(m.type) && m.date >= from && m.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const [meetingId, setMeetingId] = useState(res.councilMeetingId ?? councils[0]?.id ?? "");
  const [decision, setDecision] = useState<CouncilDecision | "">(res.councilDecision ?? "");
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateResolution(res.id, { councilDecision: decision || null, councilMeetingId: decision ? meetingId : null });
      toast(decision ? "Council’s decision is recorded." : "The recommendation is waiting for Council again.");
      onSaved();
    } catch (err) {
      toast(errorText(err), "error");
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Council’s decision"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            type="submit"
            form="council-decision"
            disabled={busy || (!decision && !res.councilDecision) || (Boolean(decision) && !meetingId)}
          >
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <form id="council-decision" onSubmit={save} className="space-y-4">
        <p>{res.wording}</p>
        {councils.length ? (
          <>
            <Field label="Decided at" htmlFor="cd-meeting">
              <select id="cd-meeting" className="field" value={meetingId} onChange={(e) => setMeetingId(e.target.value)}>
                {councils.map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatDate(m.date)}: {m.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Decision" htmlFor="cd-decision">
              <select id="cd-decision" className="field" value={decision} onChange={(e) => setDecision(e.target.value as CouncilDecision | "")}>
                <option value="">Not decided yet</option>
                {COUNCIL_DECISIONS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <Notice>No Council meeting has been held since this recommendation was made.</Notice>
        )}
      </form>
    </Dialog>
  );
}
