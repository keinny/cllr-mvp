import { useState } from "react";
import { useNavigate } from "react-router";
import { CalendarPlus, FileUp, FolderKanban } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { Button, ButtonLink, EmptyState, ErrorBlock, LoadingBlock, Notice, PageHeader } from "../../components/ui";
import { MeetingFormDialog } from "../../features/desk/forms";
import { MeetingRow } from "../../features/shared";
import { todayIso } from "../../lib/format";
import { useAsync } from "../../lib/useAsync";
import type { Meeting } from "../../types";

export function DeskHomePage() {
  const { api, council } = useApp();
  const navigate = useNavigate();
  const state = useAsync(() => api.listMeetings(), [api]);
  const [creating, setCreating] = useState(false);

  const today = todayIso();
  const drafts = (state.data ?? []).filter((m) => m.status === "Draft" || m.status === "Awaiting approval");
  const upcoming = (state.data ?? []).filter((m) => m.date >= today && !drafts.includes(m)).sort((a, b) => a.date.localeCompare(b.date));
  const recent = (state.data ?? []).filter((m) => m.date < today && !drafts.includes(m)).slice(0, 5);

  return (
    <>
      <PageHeader
        title={`${council.head}’s Desk`}
        crumbs={[{ label: "Home", to: "/" }, { label: `${council.head}’s Desk` }]}
        description="Prepare meetings, build agendas, publish papers and record resolutions."
        actions={
          <>
            <Button variant="primary" size="lg" onClick={() => setCreating(true)} icon={<CalendarPlus aria-hidden className="size-5" />}>
              New meeting
            </Button>
            <ButtonLink to="/desk/upload" size="lg" icon={<FileUp aria-hidden className="size-5" />}>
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
        <EmptyState icon={<FolderKanban />} title="No meetings yet" action={<Button variant="primary" onClick={() => setCreating(true)}>Create the first meeting</Button>} />
      )}
      {state.data && state.data.length > 0 && (
        <div className="space-y-8">
          <Section title="Drafts (not visible to councillors)" meetings={drafts} empty="No draft meetings." />
          <Section title="Upcoming" meetings={upcoming} empty="No upcoming published meetings." />
          <Section title="Recent" meetings={recent} empty="No past meetings." />
        </div>
      )}

      {creating && (
        <MeetingFormDialog
          open
          onClose={() => setCreating(false)}
          onSaved={(m) => {
            setCreating(false);
            navigate(`/desk/meetings/${m.id}`);
          }}
        />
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
