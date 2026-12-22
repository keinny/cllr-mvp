import { useParams, useSearchParams, Link } from "react-router";
import { BookOpenText, FileText, FolderKanban, Gavel, Info, Users } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Badge, ButtonLink, EmptyState, ErrorBlock, LoadingBlock, Notice, PageHeader, StatusBadge, Tabs } from "../components/ui";
import { CommitteeRegister } from "../features/committee";
import { DocumentRow, MeetingMeta, ResolutionRow } from "../features/shared";
import { useAsync } from "../lib/useAsync";
import { ATTENDANCE_STATUSES, type AgendaItem, type CouncilDocument, type MeetingDetail } from "../types";

type Tab = "overview" | "agenda" | "minutes" | "resolutions" | "attendance";
const MINUTE_CATEGORIES = new Set(["Draft minutes", "Confirmed minutes", "Previous minutes"]);

export function MeetingDetailPage() {
  const { meetingId = "" } = useParams();
  const { api, can } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") ?? "overview") as Tab;
  const state = useAsync(async () => {
    const [detail, councillors] = await Promise.all([api.getMeeting(meetingId), api.councillors()]);
    return { detail, councillors };
  }, [api, meetingId]);

  // Keep the page while it reloads after a save, but not when a different meeting is opened.
  if (state.loading && state.data?.detail.meeting.id !== meetingId) return <LoadingBlock rows={5} />;
  if (state.error || !state.data) {
    return (
      <>
        <PageHeader title="Meeting" crumbs={[{ label: "Meetings & Archive", to: "/meetings" }, { label: "Not found" }]} />
        <ErrorBlock message={state.error === "Not found." ? "This meeting does not exist or is not yet published." : (state.error ?? "")} onRetry={state.reload} />
      </>
    );
  }

  const { detail, councillors } = state.data;
  const { meeting, agenda, documents, resolutions, attendance } = detail;
  const minutes = documents.filter((d) => MINUTE_CATEGORIES.has(d.category) && d.status !== "Superseded");
  const current = documents.filter((d) => d.status !== "Superseded");
  const isCommittee = meeting.type === "Committee Meeting";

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
          </div>
        }
        actions={
          <>
            <ButtonLink to={`/meetings/${meeting.id}/pack`} variant="primary" size="lg" icon={<BookOpenText aria-hidden className="size-5" />}>
              Open meeting pack
            </ButtonLink>
            {can("secretary", "admin") && (
              <ButtonLink to={`/desk/meetings/${meeting.id}`} size="lg" icon={<FolderKanban aria-hidden className="size-5" />}>
                Manage
              </ButtonLink>
            )}
          </>
        }
      />

      <Tabs<Tab>
        label="Meeting sections"
        active={tab}
        onChange={(t) => setParams(t === "overview" ? {} : { tab: t }, { replace: true })}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "agenda", label: "Agenda & Papers", count: agenda.length },
          { id: "minutes", label: "Minutes", count: minutes.length },
          { id: "resolutions", label: isCommittee ? "Items & Resolutions" : "Resolutions", count: resolutions.length },
          { id: "attendance", label: "Attendance" },
        ]}
      />

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <Overview detail={detail} papers={current.length} />}
        {tab === "agenda" && <AgendaPanel meetingId={meeting.id} agenda={agenda} documents={documents} />}
        {tab === "minutes" &&
          (minutes.length ? (
            <div className="space-y-2">
              <Notice>Draft minutes are not an official record until Council confirms them at a later meeting.</Notice>
              {minutes.map((d) => (
                <DocumentRow key={d.id} doc={d} to={`/meetings/${meeting.id}/pack?doc=${d.id}`} />
              ))}
            </div>
          ) : (
            <EmptyState icon={<FileText />} title="No minutes yet">
              Minutes are uploaded by the Council Secretary after the meeting.
            </EmptyState>
          ))}
        {tab === "resolutions" && isCommittee && <CommitteeRegister detail={detail} councillors={councillors} reload={state.reload} />}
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
        {tab === "attendance" && <AttendancePanel attendance={attendance} councillors={meeting.committee ? councillors.filter((c) => c.committees.some((s) => s.name === meeting.committee)) : councillors} />}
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
          <div>
            <dt className="text-sm text-muted">Resolutions</dt>
            <dd className="font-medium">{detail.resolutions.length}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function AgendaPanel({ meetingId, agenda, documents }: { meetingId: string; agenda: AgendaItem[]; documents: CouncilDocument[] }) {
  const current = documents.filter((d) => d.status !== "Superseded");
  const general = current.filter((d) => !d.agendaItemId);
  if (!agenda.length && !current.length) {
    return (
      <EmptyState icon={<FileText />} title="The agenda has not been published yet">
        Agenda items and papers appear here once the Council Secretary publishes them.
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
              <DocumentRow key={d.id} doc={d} to={`/meetings/${meetingId}/pack?doc=${d.id}`} />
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
                      {papers.length > 0 && <Badge tone="grey">{papers.length} paper{papers.length > 1 ? "s" : ""}</Badge>}
                    </div>
                    <p className="mt-0.5 text-[0.95rem] text-muted">{item.description}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {item.department}
                      {item.presenter && ` · Presenter: ${item.presenter}`}
                    </p>
                    {papers.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {papers.map((d) => (
                          <DocumentRow key={d.id} doc={d} to={`/meetings/${meetingId}/pack?doc=${d.id}`} />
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

function AttendancePanel({ attendance, councillors }: { attendance: MeetingDetail["attendance"]; councillors: { id: string; name: string; ward: string }[] }) {
  const byId = new Map(attendance.map((a) => [a.councillorId, a.status]));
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
        <Users aria-hidden className="mr-1 inline size-4" /> This is an attendance summary only. Whether a quorum was present depends on the
        applicable law and the Council's approved Standing Orders, which are not configured in this demonstration.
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
                <td className="px-4 py-3 text-muted">{c.ward}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={byId.get(c.id) ?? "Not yet recorded"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
