// One committee meeting for the clerk: minutes, attendance and uploaded files.

import { useState, type FormEvent } from "react";
import { useParams, useSearchParams } from "react-router";
import { CheckCircle2, Eye, FileUp, Send, Undo2 } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { Button, ButtonLink, Dialog, ErrorBlock, Field, LoadingBlock, Notice, PageHeader, StatusBadge, Tabs } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { attendanceList } from "../../features/committee";
import { MinutesDocument, MinutesEditor } from "../../features/minutes";
import { MeetingMeta } from "../../features/shared";
import { todayIso } from "../../lib/format";
import { errorText, useAsync } from "../../lib/useAsync";
import type { Meeting, MeetingDetail, MinutesStatusInput } from "../../types";
import { AttendanceEditor, PapersManager } from "../desk/DeskMeetingPage";
import { CLERK_CATEGORIES } from "../desk/UploadPage";

type Tab = "minutes" | "attendance" | "papers";

export function ClerkMeetingPage() {
  const { meetingId = "" } = useParams();
  const { api, council } = useApp();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") ?? "minutes") as Tab;
  const state = useAsync(async () => {
    const [detail, councillors, committees] = await Promise.all([api.getMeeting(meetingId), api.councillors(), api.committees()]);
    return { detail, councillors, others: committees.find((c) => c.name === detail.meeting.committee)?.others ?? [] };
  }, [api, meetingId]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (state.loading && state.data?.detail.meeting.id !== meetingId) return <LoadingBlock rows={5} />;
  if (state.error || !state.data) return <ErrorBlock message={state.error ?? ""} onRetry={state.reload} />;
  const { detail, councillors, others } = state.data;
  const { meeting, minutes } = detail;
  if (meeting.type !== "Committee Meeting") return <ErrorBlock message="Minutes are written here for committee meetings only." />;
  const status = minutes?.status;
  const confirmed = status === "Confirmed";
  const recorded = detail.attendance.some((a) => a.status === "Present");
  const show = (next: (d: MeetingDetail) => MeetingDetail) => state.setData((d) => (d ? { ...d, detail: next(d.detail) } : d));

  const setStatus = async (input: MinutesStatusInput, message: string) => {
    setBusy(true);
    try {
      const next = await api.setMinutesStatus(meeting.id, input);
      show(() => next);
      setConfirming(false);
      toast(message);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={meeting.title}
        crumbs={[{ label: "Committee Clerk", to: "/clerk" }, { label: meeting.reference }]}
        description={
          <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-2">
              Minutes: <StatusBadge status={status ?? "Not started"} />
              <span className="text-sm text-muted">
                {minutes?.reference ?? (detail.proposedMinutesReference && `Will be numbered ${detail.proposedMinutesReference} when sent to members`)}
              </span>
            </p>
            <MeetingMeta meeting={meeting} />
          </div>
        }
        actions={
          <>
            {minutes && (
              <ButtonLink to={`/meetings/${meeting.id}/minutes`} icon={<Eye aria-hidden className="size-5" />}>
                View and print
              </ButtonLink>
            )}
            <ButtonLink to={`/clerk/upload?meetingId=${meeting.id}`} icon={<FileUp aria-hidden className="size-5" />}>
              Upload minutes
            </ButtonLink>
          </>
        }
      />
      <Tabs<Tab>
        label="Committee meeting"
        active={tab}
        onChange={(t) => setParams(t === "minutes" ? {} : { tab: t }, { replace: true })}
        tabs={[
          { id: "minutes", label: "Write minutes" },
          { id: "attendance", label: "Attendance" },
          {
            id: "papers",
            label: "Uploaded files",
            count: detail.documents.filter((d) => CLERK_CATEGORIES.includes(d.category) && d.status !== "Superseded").length,
          },
        ]}
      />

      {/* Kept on the page while another tab is open, so nothing typed is lost. */}
      <div role="tabpanel" id="panel-minutes" aria-labelledby="tab-minutes" hidden={tab !== "minutes"}>
        {confirmed ? (
          <MinutesDocument detail={detail} councillors={councillors} />
        ) : (
          <>
            {!recorded && meeting.date <= todayIso() && (
              <div className="mb-5">
                <Notice tone="amber" title="Record attendance first">
                  Nobody is marked present yet. Only members who were present can propose or second.{" "}
                  <button type="button" className="font-semibold text-navy-900 underline" onClick={() => setParams({ tab: "attendance" }, { replace: true })}>
                    Open Attendance
                  </button>
                </Notice>
              </div>
            )}
            <MinutesEditor
              key={`${meeting.id}-${status ?? "new"}`}
              detail={detail}
              councillors={councillors}
              others={others}
              reload={state.reload}
              onSaved={(saved) => show((d) => ({ ...d, minutes: saved }))}
              actions={(save, ready) =>
                status === "Circulated" ? (
                  <>
                    <Button
                      variant="primary"
                      disabled={busy || !ready}
                      onClick={async () => (await save()) && setConfirming(true)}
                      icon={<CheckCircle2 aria-hidden className="size-5" />}
                    >
                      Confirm minutes
                    </Button>
                    <Button
                      disabled={busy || !ready}
                      onClick={async () => (await save()) && setStatus({ status: "Draft" }, `Taken back. Only you, the ${council.head} and ICT can see the minutes.`)}
                      icon={<Undo2 aria-hidden className="size-5" />}
                    >
                      Take back
                    </Button>
                  </>
                ) : (
                  <Button
                    disabled={busy || !ready}
                    onClick={async () => (await save()) && setStatus({ status: "Circulated" }, "Sent. Councillors can now read the draft minutes.")}
                    icon={<Send aria-hidden className="size-5" />}
                  >
                    Send to members
                  </Button>
                )
              }
            />
          </>
        )}
      </div>
      {tab === "attendance" && (
        <div role="tabpanel" id="panel-attendance" aria-labelledby="tab-attendance">
          {confirmed && (
            <div className="mb-4">
              <Notice>The minutes are confirmed, so attendance can no longer be changed.</Notice>
            </div>
          )}
          <fieldset disabled={confirmed} className="min-w-0">
            <AttendanceEditor detail={detail} councillors={attendanceList(detail, councillors)} reload={state.reload} />
          </fieldset>
        </div>
      )}
      {tab === "papers" && (
        <div role="tabpanel" id="panel-papers" aria-labelledby="tab-papers">
          <PapersManager detail={detail} reload={state.reload} area="/clerk" categories={CLERK_CATEGORIES} />
        </div>
      )}
      {confirming && (
        <ConfirmMinutesDialog
          meeting={meeting}
          busy={busy}
          onClose={() => setConfirming(false)}
          onConfirm={(confirmedOn, signedBy) => setStatus({ status: "Confirmed", confirmedOn, signedBy }, "The minutes are confirmed.")}
        />
      )}
    </>
  );
}

function ConfirmMinutesDialog({
  meeting,
  busy,
  onClose,
  onConfirm,
}: {
  meeting: Meeting;
  busy: boolean;
  onClose: () => void;
  onConfirm: (confirmedOn: string, signedBy: string) => void;
}) {
  const [date, setDate] = useState(todayIso());
  const [signedBy, setSignedBy] = useState(meeting.chair);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onConfirm(date, signedBy.trim());
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Confirm the minutes"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="confirm-minutes" disabled={busy || !date || !signedBy.trim()}>
            {busy ? "Saving…" : "Confirm and lock"}
          </Button>
        </>
      }
    >
      <form id="confirm-minutes" onSubmit={submit} className="space-y-4">
        <p>Do this after the committee has agreed the minutes are correct and the person presiding has signed them.</p>
        <Field label="Confirmed on" htmlFor="cm-date">
          <input id="cm-date" type="date" className="field" min={meeting.date} max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Signed by" htmlFor="cm-signed" hint="The person who presided when the minutes were confirmed.">
          <input id="cm-signed" className="field" maxLength={120} value={signedBy} onChange={(e) => setSignedBy(e.target.value)} />
        </Field>
        <Notice tone="amber" title="This cannot be undone">
          The minutes, attendance and items are locked, and draft resolutions and recommendations become recorded decisions.
        </Notice>
      </form>
    </Dialog>
  );
}
