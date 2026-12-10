import { BookOpenText, Bell, CalendarDays, Gavel, FileText } from "lucide-react";
import { useApp, useUser } from "../app/AppContext";
import { ButtonLink, EmptyState, ErrorBlock, LoadingBlock, PageHeader, StatusBadge } from "../components/ui";
import { DocumentRow, MeetingMeta, MeetingRow, ResolutionRow } from "../features/shared";
import { formatDate, isOverdue, todayIso } from "../lib/format";
import { useAsync } from "../lib/useAsync";

export function HomePage() {
  const { api } = useApp();
  const user = useUser();
  const state = useAsync(async () => {
    const [meetings, documents, resolutions, announcements] = await Promise.all([
      api.listMeetings(),
      api.listDocuments({ status: "Published" }),
      api.listResolutions(),
      api.announcements(),
    ]);
    return { meetings, documents, resolutions, announcements };
  }, [api]);

  const today = todayIso();
  const firstName = user.name.replace(/^(Cllr\.|Mr\.|Mrs\.|Ms\.)\s*/, "").split(" ")[0];

  return (
    <>
      <PageHeader title={`Good day, ${firstName}`} description={`Today is ${formatDate(today)}.`} />
      {state.loading && !state.data && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data &&
        (() => {
          const { meetings, documents, resolutions, announcements } = state.data;
          const upcoming = meetings.filter((m) => m.date >= today && !["Completed", "Archived"].includes(m.status)).sort((a, b) => a.date.localeCompare(b.date));
          const nextFull = upcoming.find((m) => m.type === "Full Council Meeting" || m.type === "Ordinary Council Meeting") ?? upcoming[0];
          const recentDocs = documents.slice(0, 5);
          const outstanding = resolutions
            .filter((r) => r.recordStatus === "Recorded" && ["Pending", "In progress", "Not implemented"].includes(r.status))
            .sort((a, b) => Number(isOverdue(b.targetDate, b.status)) - Number(isOverdue(a.targetDate, a.status)))
            .slice(0, 4);
          const meetingById = new Map(meetings.map((m) => [m.id, m]));

          return (
            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                {nextFull ? (
                  <section aria-labelledby="next-meeting" className="overflow-hidden rounded-2xl bg-navy-900 text-white shadow-sm">
                    <div className="p-5 sm:p-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold uppercase tracking-wide text-white/70">Next meeting</span>
                        <StatusBadge status={nextFull.status} />
                      </div>
                      <h2 id="next-meeting" className="mt-2 text-2xl font-bold">
                        {nextFull.title}
                      </h2>
                      <p className="mt-1 text-white/75">{nextFull.reference}</p>
                      <MeetingMeta meeting={nextFull} className="mt-3 text-white/85 [&_svg]:text-white/70" />
                      <div className="mt-5 flex flex-wrap gap-3">
                        <ButtonLink
                          to={`/meetings/${nextFull.id}/pack`}
                          size="lg"
                          className="bg-white text-navy-900 hover:bg-navy-50"
                          icon={<BookOpenText aria-hidden className="size-5" />}
                        >
                          Open meeting pack
                        </ButtonLink>
                        <ButtonLink to={`/meetings/${nextFull.id}`} size="lg" className="border border-white/40 text-white hover:bg-white/10" variant="ghost">
                          Meeting details
                        </ButtonLink>
                      </div>
                    </div>
                  </section>
                ) : (
                  <EmptyState icon={<CalendarDays />} title="No upcoming meetings">
                    When the Council Secretary publishes the next meeting it will appear here.
                  </EmptyState>
                )}

                <section aria-labelledby="new-papers">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 id="new-papers" className="flex items-center gap-2 text-lg font-bold text-navy-900">
                      <FileText aria-hidden className="size-5" /> Recently published papers
                    </h2>
                  </div>
                  {recentDocs.length ? (
                    <div className="space-y-2">
                      {recentDocs.map((d) => (
                        <DocumentRow key={d.id} doc={d} to={d.meetingId ? `/meetings/${d.meetingId}/pack?doc=${d.id}` : `/documents/${d.id}`} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState title="No papers yet">Published papers will be listed here.</EmptyState>
                  )}
                </section>

                {upcoming.length > 1 && (
                  <section aria-labelledby="upcoming">
                    <h2 id="upcoming" className="mb-3 text-lg font-bold text-navy-900">
                      Other upcoming meetings
                    </h2>
                    <div className="space-y-2">
                      {upcoming
                        .filter((m) => m.id !== nextFull?.id)
                        .map((m) => (
                          <MeetingRow key={m.id} meeting={m} />
                        ))}
                    </div>
                  </section>
                )}
              </div>

              <div className="space-y-6">
                <section aria-labelledby="outstanding">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 id="outstanding" className="flex items-center gap-2 text-lg font-bold text-navy-900">
                      <Gavel aria-hidden className="size-5" /> Outstanding resolutions
                    </h2>
                    <ButtonLink to="/resolutions" variant="ghost">
                      View all
                    </ButtonLink>
                  </div>
                  {outstanding.length ? (
                    <div className="space-y-2">
                      {outstanding.map((r) => (
                        <ResolutionRow key={r.id} res={r} meeting={meetingById.get(r.meetingId)} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState title="Nothing outstanding">All recorded resolutions are completed or deferred.</EmptyState>
                  )}
                </section>

                <section aria-labelledby="notices" className="card p-4">
                  <h2 id="notices" className="mb-2 flex items-center gap-2 text-lg font-bold text-navy-900">
                    <Bell aria-hidden className="size-5" /> Announcements
                  </h2>
                  <ul className="divide-y divide-line">
                    {announcements.map((n) => (
                      <li key={n.id} className="py-3">
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-[0.95rem] text-muted">{n.body}</p>
                        <p className="mt-1 text-sm text-muted">{formatDate(n.date)}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          );
        })()}
    </>
  );
}
