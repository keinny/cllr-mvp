// Manage one meeting: details and status, agenda, papers, resolutions, attendance.

import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowDown, ArrowUp, BookOpenText, CalendarCheck, FilePenLine, FilePlus2, FileUp, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { Badge, Button, ButtonLink, ConfirmDialog, EmptyState, ErrorBlock, FileIcon, LoadingBlock, PageHeader, StatusBadge, Tabs } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { AgendaItemDialog, MeetingFormDialog, ResolutionDialog } from "../../features/desk/forms";
import { AttendanceRegister } from "../../features/attendanceRegister";
import { attendanceList, CommitteeRegister } from "../../features/committee";
import { AttendanceLockCard, SignatureImage } from "../../features/signIn";
import { MeetingMeta, ResolutionRow, ShortNoticeWarning } from "../../features/shared";
import { formatBytes, formatDateTime, formatShortDate, seatLabel } from "../../lib/format";
import { errorText, useAsync } from "../../lib/useAsync";
import { ATTENDANCE_STATUSES, type AgendaItem, type AttendanceStatus, type CouncilDocument, type DocumentCategory, type MeetingDetail, type MeetingStatus } from "../../types";

type Tab = "agenda" | "papers" | "resolutions" | "attendance" | "register";

export function DeskMeetingPage() {
  const { meetingId = "" } = useParams();
  const { api, council } = useApp();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") ?? "agenda") as Tab;
  const state = useAsync(async () => {
    const [detail, councillors] = await Promise.all([api.getMeeting(meetingId), api.councillors()]);
    return { detail, councillors };
  }, [api, meetingId]);
  const [editing, setEditing] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  if (state.loading && !state.data) return <LoadingBlock rows={5} />;
  if (state.error || !state.data) return <ErrorBlock message={state.error ?? ""} onRetry={state.reload} />;
  const { detail, councillors } = state.data;
  const { meeting } = detail;
  const isCommittee = meeting.type === "Committee Meeting";

  const setStatus = async (status: MeetingStatus) => {
    setStatusBusy(true);
    try {
      await api.updateMeeting(meeting.id, { status });
      toast(status === "Published" ? "Meeting published. Councillors can now see it." : `Meeting status set to ${status.toLowerCase()}.`);
      state.reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={meeting.title}
        crumbs={[{ label: `${council.head}’s Desk`, to: "/desk" }, { label: meeting.reference }]}
        description={
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={meeting.status} /> <span>{meeting.type}</span>
            </div>
            <MeetingMeta meeting={meeting} />
          </div>
        }
        actions={
          <>
            <Button onClick={() => setEditing(true)} icon={<Pencil aria-hidden className="size-4" />}>
              Edit details
            </Button>
            {isCommittee && (
              <ButtonLink to={`/clerk/meetings/${meeting.id}`} icon={<FilePenLine aria-hidden className="size-5" />}>
                Write minutes
              </ButtonLink>
            )}
            <ButtonLink to={`/meetings/${meeting.id}/pack`} icon={<BookOpenText aria-hidden className="size-5" />}>
              Preview meeting pack
            </ButtonLink>
          </>
        }
      />

      <section className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <span className="font-semibold">Meeting status:</span>
        {meeting.status === "Draft" || meeting.status === "Awaiting approval" ? (
          <>
            <span className="text-muted">Only the {council.head}’s office, committee clerks and ICT can see this meeting.</span>
            <Button variant="primary" disabled={statusBusy} onClick={() => setStatus("Published")} icon={<CalendarCheck aria-hidden className="size-5" />} className="ml-auto">
              Publish to councillors
            </Button>
          </>
        ) : (
          <>
            <label htmlFor="meeting-status" className="sr-only">
              Change meeting status
            </label>
            <select
              id="meeting-status"
              className="field w-auto"
              value={meeting.status}
              disabled={statusBusy}
              onChange={(e) => setStatus(e.target.value as MeetingStatus)}
            >
              {(["Published", "In progress", "Adjourned", "Completed", "Archived", "Draft"] as MeetingStatus[]).map((s) => (
                <option key={s} value={s}>
                  {s === "Draft" ? "Draft (hide from councillors)" : s}
                </option>
              ))}
            </select>
          </>
        )}
      </section>

      {(meeting.status === "Draft" || meeting.status === "Awaiting approval") && (
        <div className="mb-6 empty:hidden">
          <ShortNoticeWarning type={meeting.type} date={meeting.date} />
        </div>
      )}

      <AttendanceLockCard detail={detail} onChange={(next) => state.setData((d) => (d ? { ...d, detail: next } : d))} />

      <Tabs<Tab>
        label="Manage meeting"
        active={tab}
        onChange={(t) => setParams(t === "agenda" ? {} : { tab: t }, { replace: true })}
        tabs={[
          { id: "agenda", label: "Agenda", count: detail.agenda.length },
          { id: "papers", label: "Papers & minutes", count: detail.documents.filter((d) => d.status !== "Superseded").length },
          { id: "resolutions", label: isCommittee ? "Items & Resolutions" : "Resolutions", count: detail.resolutions.length },
          { id: "attendance", label: "Attendance" },
          { id: "register", label: "Register" },
        ]}
      />
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "agenda" && <AgendaManager detail={detail} reload={state.reload} />}
        {tab === "papers" && <PapersManager detail={detail} reload={state.reload} />}
        {tab === "resolutions" &&
          (isCommittee ? (
            <CommitteeRegister detail={detail} councillors={councillors} reload={state.reload} />
          ) : (
            <ResolutionsManager detail={detail} reload={state.reload} />
          ))}
        {tab === "register" && <AttendanceRegister detail={detail} />}
        {tab === "attendance" && <AttendanceEditor detail={detail} councillors={attendanceList(detail, councillors)} reload={state.reload} />}
      </div>

      {editing && (
        <MeetingFormDialog
          open
          meeting={meeting}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            state.reload();
          }}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ Agenda

function AgendaManager({ detail, reload }: { detail: MeetingDetail; reload: () => void }) {
  const { api, council } = useApp();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ item?: AgendaItem } | null>(null);
  const [deleting, setDeleting] = useState<AgendaItem | null>(null);
  const [busy, setBusy] = useState(false);
  const items = detail.agenda;

  const move = async (index: number, delta: -1 | 1) => {
    const ids = items.map((i) => i.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setBusy(true);
    try {
      await api.reorderAgenda(detail.meeting.id, ids);
      reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteAgendaItem(detail.meeting.id, deleting.id);
      toast(`Removed "${deleting.title}". Its papers stay with the meeting.`);
      setDeleting(null);
      reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">Use the arrows to change the order. Numbers update automatically.</p>
        <Button variant="primary" onClick={() => setDialog({})} icon={<Plus aria-hidden className="size-5" />}>
          Add agenda item
        </Button>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No agenda items yet" action={<Button variant="primary" onClick={() => setDialog({})}>Add the first item</Button>}>
          Agenda items are configurable. Add them in the order your Standing Orders require.
        </EmptyState>
      ) : (
        <ol className="space-y-2">
          {items.map((item, index) => {
            const papers = detail.documents.filter((d) => d.agendaItemId === item.id && d.status !== "Superseded").length;
            return (
              <li key={item.id} className="card flex flex-wrap items-center gap-3 p-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy-900 font-bold text-white">{item.number}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
                    {item.title} {item.status !== "Published" && <StatusBadge status={item.status} />}
                  </p>
                  <p className="text-sm text-muted">
                    {council.words(item.department)}
                    {item.presenter && ` · ${item.presenter}`} · {papers} paper{papers === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button variant="ghost" aria-label={`Move item ${item.number} up`} disabled={busy || index === 0} onClick={() => move(index, -1)} icon={<ArrowUp className="size-5" />} />
                  <Button
                    variant="ghost"
                    aria-label={`Move item ${item.number} down`}
                    disabled={busy || index === items.length - 1}
                    onClick={() => move(index, 1)}
                    icon={<ArrowDown className="size-5" />}
                  />
                  <ButtonLink to={`/desk/upload?meetingId=${detail.meeting.id}&itemId=${item.id}`} variant="ghost" icon={<FileUp aria-hidden className="size-5" />}>
                    <span className="sr-only">Upload paper for item {item.number}</span>
                  </ButtonLink>
                  <Button variant="ghost" aria-label={`Edit item ${item.number}`} onClick={() => setDialog({ item })} icon={<Pencil className="size-5" />} />
                  <Button variant="ghost" aria-label={`Remove item ${item.number}`} onClick={() => setDeleting(item)} icon={<Trash2 className="size-5 text-danger-700" />} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {dialog && (
        <AgendaItemDialog
          open
          meetingId={detail.meeting.id}
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Remove agenda item?"
        message={
          <>
            <p>
              Remove <strong>{deleting?.title}</strong> from the agenda? The remaining items will be renumbered.
            </p>
            <p className="mt-2 text-muted">Papers attached to it are not deleted; they stay with the meeting as general papers.</p>
          </>
        }
        confirmLabel="Remove item"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

// ------------------------------------------------------------------ Papers

export function PapersManager({
  detail,
  reload,
  area = "/desk",
  categories,
}: {
  detail: MeetingDetail;
  reload: () => void;
  area?: "/desk" | "/clerk";
  /** Only these kinds of paper; all of them when left out. */
  categories?: DocumentCategory[];
}) {
  const { api } = useApp();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<CouncilDocument | null>(null);
  const current = detail.documents.filter((d) => d.status !== "Superseded" && (!categories || categories.includes(d.category)));
  const itemById = new Map(detail.agenda.map((a) => [a.id, a]));

  const update = async (doc: CouncilDocument, patch: Parameters<typeof api.updateDocument>[1], message: string) => {
    setBusyId(doc.id);
    try {
      await api.updateDocument(doc.id, patch);
      toast(message);
      reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusyId(null);
      setArchiving(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">Draft papers are hidden from councillors until you publish them.</p>
        <ButtonLink to={`${area}/upload?meetingId=${detail.meeting.id}`} variant="primary" icon={<Upload aria-hidden className="size-5" />}>
          Upload document
        </ButtonLink>
      </div>
      {current.length === 0 ? (
        <EmptyState
          title="No papers yet"
          action={
            <ButtonLink to={`${area}/upload?meetingId=${detail.meeting.id}`} variant="primary">
              Upload the first paper
            </ButtonLink>
          }
        >
          {categories ? "Upload the signed minutes or the committee's report." : "Upload the notice, agenda, reports and minutes for this meeting."}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {current.map((doc) => {
            const older = detail.documents.filter((d) => d.versionGroupId === doc.versionGroupId && d.id !== doc.id);
            return (
              <li key={doc.id} className="card p-3">
                <div className="flex flex-wrap items-start gap-3">
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${doc.fileKind === "pdf" ? "bg-danger-50 text-danger-700" : "bg-info-50 text-info-700"}`}>
                    <FileIcon kind={doc.fileKind} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
                      <Link to={`/meetings/${detail.meeting.id}/pack?doc=${doc.id}`} className="hover:underline">
                        {doc.title}
                      </Link>
                      <StatusBadge status={doc.status} />
                      {doc.version > 1 && <Badge tone="blue">v{doc.version}</Badge>}
                      {doc.fileKind === "docx" && <Badge tone="amber">Word source</Badge>}
                    </p>
                    <p className="text-sm text-muted">
                      {doc.category} · {doc.fileName} · {formatBytes(doc.sizeBytes)} · {formatShortDate(doc.uploadedAt)}
                      {older.length > 0 && ` · ${older.length} earlier version${older.length > 1 ? "s" : ""} kept`}
                    </p>
                    <div className="mt-2 max-w-sm">
                      <label htmlFor={`item-${doc.id}`} className="sr-only">
                        Agenda item for {doc.title}
                      </label>
                      <select
                        id={`item-${doc.id}`}
                        className="field"
                        value={doc.agendaItemId ?? ""}
                        disabled={busyId === doc.id}
                        onChange={(e) =>
                          update(doc, { agendaItemId: e.target.value || null }, e.target.value ? `Linked to item ${itemById.get(e.target.value)?.number}.` : "Unlinked from agenda item.")
                        }
                      >
                        <option value="">General meeting paper (no agenda item)</option>
                        {detail.agenda.map((a) => (
                          <option key={a.id} value={a.id}>
                            Item {a.number}: {a.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {doc.status !== "Published" ? (
                      <Button variant="primary" disabled={busyId === doc.id} onClick={() => update(doc, { status: "Published" }, "Published. Councillors can now read it.")}>
                        Publish
                      </Button>
                    ) : (
                      <Button disabled={busyId === doc.id} onClick={() => update(doc, { status: "Draft" }, "Moved back to draft. Councillors can no longer see it.")}>
                        Unpublish
                      </Button>
                    )}
                    <ButtonLink to={`${area}/upload?meetingId=${detail.meeting.id}&replaces=${doc.id}`} icon={<FilePlus2 aria-hidden className="size-4" />}>
                      New version
                    </ButtonLink>
                    {doc.status !== "Archived" && (
                      <Button variant="ghost" disabled={busyId === doc.id} onClick={() => setArchiving(doc)}>
                        Archive
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={archiving !== null}
        title="Archive this paper?"
        message="Archived papers stay readable in the meeting record but are no longer marked as current. The file is not deleted."
        confirmLabel="Archive"
        busy={busyId !== null}
        onConfirm={() => archiving && update(archiving, { status: "Archived" }, "Paper archived.")}
        onCancel={() => setArchiving(null)}
      />
    </div>
  );
}

// ------------------------------------------------------------------ Resolutions

function ResolutionsManager({ detail, reload }: { detail: MeetingDetail; reload: () => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">Enter decisions as drafts first. Mark them as recorded once the minutes are confirmed.</p>
        <Button variant="primary" onClick={() => setAdding(true)} icon={<Plus aria-hidden className="size-5" />}>
          Add resolution
        </Button>
      </div>
      {detail.resolutions.length ? (
        detail.resolutions.map((r) => <ResolutionRow key={r.id} res={r} />)
      ) : (
        <EmptyState title="No resolutions for this meeting yet" />
      )}
      {adding && (
        <ResolutionDialog
          open
          meetingId={detail.meeting.id}
          agenda={detail.agenda}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Attendance

export function AttendanceEditor({ detail, councillors, reload }: { detail: MeetingDetail; councillors: { id: string; name: string; ward: string | null }[]; reload: () => void }) {
  const { api } = useApp();
  const toast = useToast();
  const initial = Object.fromEntries(detail.attendance.map((a) => [a.councillorId, a.status])) as Record<string, AttendanceStatus>;
  const [values, setValues] = useState<Record<string, AttendanceStatus>>(initial);
  const signed = new Map(detail.attendance.filter((a) => a.signedAt).map((a) => [a.councillorId, a]));
  const [busy, setBusy] = useState(false);
  const dirty = councillors.some((c) => (values[c.id] ?? "Not yet recorded") !== (initial[c.id] ?? "Not yet recorded"));

  const save = async () => {
    setBusy(true);
    try {
      await api.setAttendance(
        detail.meeting.id,
        councillors.map((c) => ({ councillorId: c.id, status: values[c.id] ?? "Not yet recorded" })),
      );
      toast("Attendance saved.");
      reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">Record who attended. This is a summary only; quorum rules are not calculated.
          {signed.size > 0 && " Changing a signed member to another status removes their signature."}
        </p>
        <div className="flex gap-2">
          <Button onClick={() => setValues(Object.fromEntries(councillors.map((c) => [c.id, "Present" as const])))}>Mark all present</Button>
          <Button variant="primary" disabled={!dirty || busy} onClick={save}>
            {busy ? "Saving…" : "Save attendance"}
          </Button>
        </div>
      </div>
      <ul className="card divide-y divide-line">
        {councillors.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <span>
              <span className="font-medium">{c.name}</span>
              <span className="block text-sm text-muted">{seatLabel(c)}</span>
            </span>
            {signed.get(c.id)?.signature && (
              <span className="ml-auto flex flex-wrap items-center gap-3">
                <SignatureImage signature={signed.get(c.id)!.signature!} name={c.name} />
                <span className="text-sm text-muted">Signed {formatDateTime(signed.get(c.id)!.signedAt!)}</span>
              </span>
            )}
            <label htmlFor={`att-${c.id}`} className="sr-only">
              Attendance for {c.name}
            </label>
            <select
              id={`att-${c.id}`}
              className="field w-auto"
              value={values[c.id] ?? "Not yet recorded"}
              onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.value as AttendanceStatus }))}
            >
              {ATTENDANCE_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}
