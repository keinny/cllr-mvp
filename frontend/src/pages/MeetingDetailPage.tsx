import { useParams, useSearchParams, Link } from "react-router";
import { BookOpenText, FileText, FolderKanban, Gavel, Info, LockKeyhole, PenLine, Users } from "lucide-react";
import { useApp, useCanMinute, useUser } from "../app/AppContext";
import { Badge, Button, ButtonLink, EmptyState, ErrorBlock, LoadingBlock, Notice, PageHeader, StatusBadge, Tabs } from "../components/ui";
import { AttendanceRegister } from "../features/attendanceRegister";
import { attendanceList, CommitteeRegister, meetingMembers } from "../features/committee";
import { AttendanceLockCard, SignInForm, useWaitForUnlock } from "../features/signIn";
import { DocumentRow, MeetingMeta, ResolutionRow } from "../features/shared";
import { formatDateTime, seatLabel } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import { ATTENDANCE_STATUSES, type AgendaItem, type CouncilDocument, type MeetingDetail } from "../types";

type Tab = "overview" | "agenda" | "minutes" | "resolutions" | "attendance";
const MINUTE_CATEGORIES = new Set(["Draft minutes", "Confirmed minutes", "Previous minutes"]);

export function MeetingDetailPage() {
  const { meetingId = "" } = useParams();
  const { api, can, council } = useApp();
  const user = useUser();
  const canMinute = useCanMinute();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") ?? "overview") as Tab;
  const attending = params.get("attend") === "1";
  const state = useAsync(async () => {
    const [detail, councillors] = await Promise.all([api.getMeeting(meetingId), api.councillors()]);
    return { detail, councillors };
  }, [api, meetingId]);

  const showDetail = (detail: MeetingDetail) => state.setData((d) => (d ? { ...d, detail } : d));
  const loaded = state.data?.detail;
  const isMember = Boolean(loaded && meetingMembers(loaded.meeting, state.data!.councillors).some((c) => c.id === user.councillorId));
  useWaitForUnlock(loaded?.access.locked && loaded.access.stage === "closed" && isMember ? loaded.meeting.id : null, showDetail);

  // Keep the page while it reloads after a save, but not when a different meeting is opened.
  if (state.loading && state.data?.detail.meeting.id !== meetingId) return <LoadingBlock rows={5} />;
  if (state.error || !state.data) {
    return (
      <>
        <PageHeader title="Meeting" crumbs={[{ label: "Meetings & Archive", to: "/meetings" }, { label: "Not found" }]} />
        <ErrorBlock
          message={state.error === "Not found." ? "This meeting does not exist or is not yet published." : (state.error ?? "")}
          onRetry={state.reload}
        />
      </>
    );
  }

  const { detail, councillors } = state.data;
  const { meeting, agenda, documents, resolutions, attendance, access } = detail;
  const minutes = documents.filter((d) => MINUTE_CATEGORIES.has(d.category) && d.status !== "Superseded");
  const current = documents.filter((d) => d.status !== "Superseded");
  const isCommittee = meeting.type === "Committee Meeting";
  const canAttend = access.locked && isMember;

  return (
    <>
      <PageHeader
        title={meeting.title}
        crumbs={[{ label: "Meetings & Archive", to: "/meetings" }, { label: meeting.reference }]}
        description={
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={meeting.status} />
              <span>{meeting.type}</span>
              <span>· {meeting.reference}</span>
            </div>
            <MeetingMeta meeting={meeting} />
            {access.signedAt && <p className="text-ok-700">You signed in as present on {formatDateTime(access.signedAt)}.</p>}
          </div>
        }
        actions={
          <>
            <ButtonLink
              to={`/meetings/${meeting.id}/pack`}
              variant={canAttend ? "secondary" : "primary"}
              size="lg"
              icon={<BookOpenText aria-hidden className="size-5" />}
            >
              {access.stage === "finished" ? "Open meeting pack" : "Read through"}
            </ButtonLink>
            {canAttend && (
              <Button
                variant="primary"
                size="lg"
                disabled={!access.canSign}
                onClick={() => setParams({ attend: "1" }, { replace: true })}
                icon={access.canSign ? <PenLine aria-hidden className="size-5" /> : <LockKeyhole aria-hidden className="size-5" />}
              >
                Attend meeting
              </Button>
            )}
            {canMinute(meeting) && (
              <ButtonLink to={`/${can("clerk") ? "clerk" : "desk"}/meetings/${meeting.id}`} size="lg" icon={<FolderKanban aria-hidden className="size-5" />}>
                Manage
              </ButtonLink>
            )}
          </>
        }
      />

      {can("secretary", "admin", "management") && <AttendanceLockCard detail={detail} onChange={showDetail} />}
      {access.locked && isMember && access.stage === "closed" && (
        <p className="card mb-6 flex items-center gap-3 p-4">
          <LockKeyhole aria-hidden className="size-6 shrink-0 text-brand" />
          <span>You can read through the agenda and papers now. ICT unlocks Attend meeting when the meeting starts.</span>
        </p>
      )}
      {access.canSign && attending && (
        <SignInForm
          detail={detail}
          onSigned={(opened) => {
            showDetail(opened);
            setParams({ tab: "resolutions" }, { replace: true });
          }}
        />
      )}
      <Tabs<Tab>
        label="Meeting sections"
        active={tab}
        onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "agenda", label: "Agenda & Papers", count: agenda.length },
          { id: "minutes", label: "Minutes", count: minutes.length + (detail.minutes ? 1 : 0) },
          { id: "resolutions", label: isCommittee ? "Items & Resolutions" : "Resolutions", count: access.locked ? undefined : resolutions.length },
          { id: "attendance", label: "Attendance" },
        ]}
      />

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <Overview detail={detail} papers={current.length} />}
        {tab === "agenda" && <AgendaPanel meetingId={meeting.id} meetingDate={meeting.date} agenda={agenda} documents={documents} />}
        {tab === "minutes" &&
          (minutes.length || detail.minutes ? (
            <div className="space-y-2">
              <Notice>Draft minutes are not an official record until they are confirmed and signed at a later meeting.</Notice>
              {detail.minutes && (
                <Link to={`/meetings/${meeting.id}/minutes`} className="card flex flex-wrap items-center gap-3 p-4 transition hover:border-brand">
                  <FileText aria-hidden className="size-6 text-brand" />
                  <span className="font-semibold text-navy-900">Minutes of this meeting</span>
                  <StatusBadge status={detail.minutes.status} />
                </Link>
              )}
              {minutes.map((d) => (
                <DocumentRow key={d.id} doc={d} to={`/meetings/${meeting.id}/pack?doc=${d.id}`} />
              ))}
            </div>
          ) : (
            <EmptyState icon={<FileText />} title="No minutes yet">
              {isCommittee ? "The Committee Clerk sends them to members after the meeting." : `Minutes are uploaded by the ${council.head} after the meeting.`}
            </EmptyState>
          ))}
        {tab === "resolutions" && access.locked && (
          <EmptyState icon={<LockKeyhole />} title="Items and resolutions are locked">
            {isMember
              ? "They open when you tap Attend meeting, tick present and sign."
              : `They open to members of the ${meeting.committee ?? "committee"} who sign in as present, and to every councillor when the meeting is over.`}
          </EmptyState>
        )}
        {tab === "resolutions" && isCommittee && !access.locked && <CommitteeRegister detail={detail} councillors={councillors} reload={state.reload} />}
        {tab === "resolutions" &&
          !isCommittee &&
          (resolutions.length ? (
            <div className="space-y-2">
              {resolutions.map((r) => (
                <ResolutionRow key={r.id} res={r} />
              ))}
            </div>
          ) : (
            <EmptyState icon={<Gavel />} title="No resolutions recorded for this meeting" />
          ))}
        {tab === "attendance" && (
          <div className="space-y-6">
            {canMinute(meeting) && <AttendanceRegister detail={detail} />}
            <AttendancePanel attendance={attendance} councillors={attendanceList(detail, councillors)} />
          </div>
        )}
      </div>
    </>
  );
}

function Overview({ detail, papers }: { detail: MeetingDetail; papers: number }) {
  const { meeting } = detail;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="card p-5 lg:col-span-2">
        <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-navy-900">
          <Info aria-hidden className="size-5" /> About this meeting
        </h2>
        <p>{meeting.description}</p>
        <h3 className="mb-1 mt-5 font-semibold text-navy-900">Notice of meeting</h3>
        <p className="rounded-lg bg-navy-50 p-4 text-[0.95rem]">{meeting.notice}</p>
      </section>
      <section className="card p-5">
        <h2 className="mb-3 text-lg font-bold text-navy-900">At a glance</h2>
        <dl className="space-y-3">
          <div>
            <dt className="text-sm text-muted">Chair</dt>
            <dd className="font-medium">{meeting.chair}</dd>
          </div>

          <div>
            <dt className="text-sm text-muted">Agenda items</dt>
            <dd className="font-medium">{detail.agenda.length}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Papers</dt>
            <dd className="font-medium">{papers}</dd>
          </div>
          {!detail.access.locked && (
            <div>
              <dt className="text-sm text-muted">Resolutions</dt>
              <dd className="font-medium">{detail.resolutions.length}</dd>
            </div>
          )}
        </dl>
      </section>
    </div>
  );
}

function AgendaPanel({ meetingId, meetingDate, agenda, documents }: { meetingId: string; meetingDate: string; agenda: AgendaItem[]; documents: CouncilDocument[] }) {
  const { council } = useApp();
  const current = documents.filter((d) => d.status !== "Superseded");
  const general = current.filter((d) => !d.agendaItemId);
  if (!agenda.length && !current.length) {
    return (
      <EmptyState icon={<FileText />} title="The agenda has not been published yet">
        Agenda items and papers appear here once the {council.head} publishes them.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-6">
      {general.length > 0 && (
        <section aria-labelledby="general-papers">
          <h2 id="general-papers" className="mb-2 font-bold text-navy-900">
            Meeting papers
          </h2>
          <div className="space-y-2">
            {general.map((d) => (
              <DocumentRow key={d.id} doc={d} to={`/meetings/${meetingId}/pack?doc=${d.id}`} meetingDate={meetingDate} />
            ))}
          </div>
        </section>
      )}
      <section aria-labelledby="agenda-items">
        <h2 id="agenda-items" className="mb-2 font-bold text-navy-900">
          Agenda
        </h2>
        <ol className="space-y-3">
          {agenda.map((item) => {
            const papers = current.filter((d) => d.agendaItemId === item.id);
            return (
              <li key={item.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy-900 font-bold text-white">{item.number}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/meetings/${meetingId}/agenda/${item.id}`} className="font-semibold text-navy-900 hover:underline">
                        {item.title}
                      </Link>
                      {item.status !== "Published" && <StatusBadge status={item.status} />}
                      {papers.length > 0 && (
                        <Badge tone="grey">
                          {papers.length} paper{papers.length > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-[0.95rem] text-muted">{item.description}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {council.words(item.department)}
                      {item.presenter && ` · Presenter: ${item.presenter}`}
                    </p>
                    {papers.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {papers.map((d) => (
                          <DocumentRow key={d.id} doc={d} to={`/meetings/${meetingId}/pack?doc=${d.id}`} meetingDate={meetingDate} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function AttendancePanel({ attendance, councillors }: { attendance: MeetingDetail["attendance"]; councillors: { id: string; name: string; ward: string | null }[] }) {
  const byId = new Map(attendance.map((a) => [a.councillorId, a.status]));
  const signedAt = new Map(attendance.map((a) => [a.councillorId, a.signedAt]));
  const counts = ATTENDANCE_STATUSES.map((s) => ({ status: s, n: councillors.filter((c) => (byId.get(c.id) ?? "Not yet recorded") === s).length }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map((c) => (
          <div key={c.status} className="card p-4">
            <p className="text-2xl font-bold text-navy-900">{c.n}</p>
            <p className="text-sm text-muted">{c.status}</p>
          </div>
        ))}
      </div>
      <Notice>
        <Users aria-hidden className="mr-1 inline size-4" /> This is an attendance summary only. Whether a quorum was present depends on the applicable law and
        the Council's approved Standing Orders, which are not configured in this demonstration.
      </Notice>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[28rem] text-left">
          <thead className="border-b border-line bg-navy-50 text-sm text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                Councillor
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Ward
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {councillors.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3 text-muted">{seatLabel(c)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={byId.get(c.id) ?? "Not yet recorded"} />
                  {signedAt.get(c.id) && <span className="ml-2 text-sm text-muted">Signed {formatDateTime(signedAt.get(c.id)!)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
