import { CalendarRange, FileUp, FolderKanban } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { ButtonLink, EmptyState, ErrorBlock, LoadingBlock, Notice, PageHeader } from "../../components/ui";
import { MeetingRow } from "../../features/shared";
import { todayIso } from "../../lib/format";
import { useAsync } from "../../lib/useAsync";
import type { Meeting } from "../../types";

export function DeskHomePage() {
  const { api, council } = useApp();
  const state = useAsync(() => api.listMeetings(), [api]);

  const today = todayIso();
  const drafts = (state.data ?? []).filter((m) => m.status === "Draft" || m.status === "Awaiting approval");
  const upcoming = (state.data ?? []).filter((m) => m.date >= today && !drafts.includes(m)).sort((a, b) => a.date.localeCompare(b.date));
  const recent = (state.data ?? []).filter((m) => m.date < today && !drafts.includes(m)).slice(0, 5);

  return (
    <>
      <PageHeader
        title={`${council.head}’s Desk`}
        crumbs={[{ label: "Home", to: "/" }, { label: `${council.head}’s Desk` }]}
        description="Build agendas, publish papers and record resolutions."
        actions={
          <>
            <ButtonLink to="/calendar" size="lg" icon={<CalendarRange aria-hidden className="size-5" />}>
              Council Calendar
            </ButtonLink>
            <ButtonLink to="/desk/upload" variant="primary" size="lg" icon={<FileUp aria-hidden className="size-5" />}>
              Upload document
            </ButtonLink>
          </>
        }
      />
      <div className="mb-6">
        <Notice title="Working from Word?">
          Keep preparing minutes and reports in Microsoft Word. When a paper is final, use <strong>File → Save As → PDF</strong> in Word, then upload the PDF here
          and choose <strong>Published</strong>. You can also upload the Word file as an editable source.
        </Notice>
      </div>

      {state.loading && !state.data && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && state.data.length === 0 && (
        <EmptyState icon={<FolderKanban />} title="No meetings yet" action={<ButtonLink to="/calendar">Open the Council Calendar</ButtonLink>}>
          A committee clerk or ICT sets up each meeting in the Council Calendar. It then appears here.
        </EmptyState>
      )}
      {state.data && state.data.length > 0 && (
        <div className="space-y-8">
          <Section title="Drafts (not visible to councillors)" meetings={drafts} empty="No draft meetings." />
          <Section title="Upcoming" meetings={upcoming} empty="No upcoming published meetings." />
          <Section title="Recent" meetings={recent} empty="No past meetings." />
        </div>
      )}

    </>
  );
}

function Section({ title, meetings, empty }: { title: string; meetings: Meeting[]; empty: string }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-navy-900">{title}</h2>
      {meetings.length ? (
        <div className="space-y-2">
          {meetings.map((m) => (
            <MeetingRow key={m.id} meeting={m} to={`/desk/meetings/${m.id}`} />
          ))}
        </div>
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </section>
  );
}
