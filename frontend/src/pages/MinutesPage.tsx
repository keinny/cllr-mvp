import { useParams } from "react-router";
import { FileText, PenLine, Printer } from "lucide-react";
import { useApp, useCanMinute } from "../app/AppContext";
import { Button, ButtonLink, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "../components/ui";
import { MinutesDocument } from "../features/minutes";
import { useAsync } from "../lib/useAsync";

export function MinutesPage() {
  const { meetingId = "" } = useParams();
  const { api } = useApp();
  const canMinute = useCanMinute();
  const state = useAsync(async () => {
    const [detail, councillors] = await Promise.all([api.getMeeting(meetingId), api.councillors()]);
    return { detail, councillors };
  }, [api, meetingId]);

  if (state.loading) return <LoadingBlock rows={5} />;
  if (state.error || !state.data) return <ErrorBlock message={state.error ?? ""} onRetry={state.reload} />;
  const { detail, councillors } = state.data;
  const { meeting, minutes } = detail;

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Minutes"
          crumbs={[
            { label: "Meetings & Archive", to: "/meetings" },
            { label: meeting.reference, to: `/meetings/${meeting.id}?tab=minutes` },
            { label: "Minutes" },
          ]}
          description={meeting.title}
          actions={
            <>
              {minutes && (
                <Button variant="primary" onClick={() => window.print()} icon={<Printer aria-hidden className="size-5" />}>
                  Print or save as PDF
                </Button>
              )}
              {canMinute(meeting) && meeting.type === "Committee Meeting" && (
                <ButtonLink to={`/clerk/meetings/${meeting.id}`} icon={<PenLine aria-hidden className="size-5" />}>
                  Committee Clerk page
                </ButtonLink>
              )}
            </>
          }
        />
      </div>
      {minutes ? (
        <MinutesDocument detail={detail} councillors={councillors} />
      ) : (
        <EmptyState icon={<FileText />} title="No minutes yet">
          They appear here once the Committee Clerk sends them to members.
        </EmptyState>
      )}
    </>
  );
}
