// Plain-language forms used on the Town Clerk's or Council Secretary's desk.

import { useState, type FormEvent } from "react";
import { Button, Dialog, Field, Notice } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { SCHEDULERS, useApp } from "../../app/AppContext";
import { ApiError } from "../../services";
import { errorText, useAsync } from "../../lib/useAsync";
import { CommitteeSelect, CouncillorSelect, ShortNoticeWarning } from "../shared";
import {
  AGENDA_STATUSES,
  DEPARTMENTS,
  MEETING_TYPES,
  type AgendaItem,
  type AgendaItemInput,
  type Meeting,
  type MeetingInput,
  type Resolution,
  type ResolutionInput,
} from "../../types";

type Errors = Record<string, string>;

function fieldErrors(error: unknown): Errors {
  if (error instanceof ApiError) return Object.fromEntries(error.fieldErrors.map((e) => [e.field, e.message]));
  return {};
}

// ------------------------------------------------------------------ Meeting

const EMPTY_MEETING: MeetingInput = {
  title: "",
  type: "Full Council Meeting",
  date: "",
  startTime: "09:00",
  venue: "Council Chamber, Civic Centre",
  status: "Draft",
  description: "",
  notice: "",
  chair: "",
  committee: null,
};

export function MeetingFormDialog({
  open,
  meeting,
  date = "",
  alsoOn,
  onClose,
  onSaved,
}: {
  open: boolean;
  meeting?: Meeting;
  /** The day chosen in the calendar, for a new meeting. */
  date?: string;
  /** What else the calendar has on a day, so that two meetings do not clash. */
  alsoOn?: (date: string) => string[];
  onClose: () => void;
  onSaved: (m: Meeting) => void;
}) {
  const { api, council, can } = useApp();
  const toast = useToast();
  // Clerks and ICT decide what meeting it is, when and where; the principal officer edits the rest.
  const setsUp = can(...SCHEDULERS);
  const isDraft = !meeting || meeting.status === "Draft" || meeting.status === "Awaiting approval";
  const [form, setForm] = useState<MeetingInput>(() =>
    meeting
      ? {
          title: meeting.title,
          type: meeting.type,
          date: meeting.date,
          startTime: meeting.startTime,
          venue: meeting.venue,
          status: "Draft",
          description: meeting.description,
          notice: meeting.notice,
          chair: meeting.chair,
          committee: meeting.committee,
        }
      : { ...EMPTY_MEETING, date },
  );
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof MeetingInput>(key: K, value: MeetingInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const local: Errors = {};
    if (!form.title.trim()) local.title = "Enter the meeting title.";
    if (!form.date) local.date = "Choose the meeting date.";
    if (!form.venue.trim()) local.venue = "Enter the venue.";
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const payload = { ...form, title: form.title.trim(), venue: form.venue.trim() };
      const saved = meeting
        ? await api.updateMeeting(meeting.id, { ...payload, status: isDraft && form.status === "Published" ? "Published" : undefined })
        : await api.createMeeting(payload);
      toast(meeting ? "Meeting details saved." : `Meeting created as ${saved.status.toLowerCase()} (${saved.reference}).`);
      onSaved(saved);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const sameDay = form.date && alsoOn ? alsoOn(form.date) : [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={meeting ? "Edit meeting details" : "Set up a meeting"}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="meeting-form" disabled={busy}>
            {busy ? "Saving…" : meeting ? "Save changes" : "Set up meeting"}
          </Button>
        </>
      }
    >
      <form id="meeting-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {!setsUp && (
          <div className="sm:col-span-2">
            <Notice>The title, type, date, time and venue are set by a committee clerk or ICT in the Council Calendar.</Notice>
          </div>
        )}
        {setsUp && (
          <>
            <div className="sm:col-span-2">
              <Field label="Meeting title" htmlFor="mf-title" error={errors.title} hint="For example: First Quarter Full Council Meeting">
                <input id="mf-title" className="field" value={form.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />
              </Field>
            </div>
            <Field label="Type of meeting" htmlFor="mf-type" error={errors.type}>
              <select
                id="mf-type"
                className="field"
                value={form.type}
                onChange={(e) => {
                  const type = e.target.value as MeetingInput["type"];
                  setForm((f) => ({ ...f, type, committee: type === "Committee Meeting" ? f.committee : null }));
                }}
              >
                {MEETING_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            {form.type === "Committee Meeting" && (
              <Field label="Committee" htmlFor="mf-committee" hint="The meeting gets the committee's next number">
                <CommitteeSelect
                  id="mf-committee"
                  value={form.committee ?? ""}
                  none="Choose a committee"
                  activeOnly
                  onChange={(name) => setForm((f) => ({ ...f, committee: name || null, title: f.title.trim() ? f.title : name }))}
                />
              </Field>
            )}
          </>
        )}
        <Field label="Chairperson" htmlFor="mf-chair" hint="Left empty, a new meeting takes the committee's Chairperson">
          <input id="mf-chair" className="field" value={form.chair} maxLength={120} onChange={(e) => set("chair", e.target.value)} />
        </Field>
        {setsUp && (
          <>
            <Field label="Date" htmlFor="mf-date" error={errors.date}>
              <input id="mf-date" type="date" className="field" value={form.date} onChange={(e) => set("date", e.target.value)} />
            </Field>
            <Field label="Start time" htmlFor="mf-time" error={errors.startTime} hint="24-hour clock, Lusaka time">
              <input id="mf-time" type="time" className="field" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Venue" htmlFor="mf-venue" error={errors.venue}>
                <input id="mf-venue" className="field" value={form.venue} maxLength={200} onChange={(e) => set("venue", e.target.value)} />
              </Field>
            </div>
            {(isDraft || form.date !== meeting.date) && (
              <div role="status" className="empty:hidden sm:col-span-2">
                <ShortNoticeWarning type={form.type} date={form.date} />
              </div>
            )}
            {sameDay.length > 0 && (
              <div className="sm:col-span-2">
                <Notice tone="amber" title="Also on this day">
                  {sameDay.join("; ")}
                </Notice>
              </div>
            )}
          </>
        )}
        <div className="sm:col-span-2">
          <Field label="Short description" htmlFor="mf-desc" hint="What the meeting will consider. Optional.">
            <textarea id="mf-desc" className="field" rows={2} maxLength={2000} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Notice wording" htmlFor="mf-notice" hint="Optional. You can also upload the signed notice as a PDF.">
            <textarea id="mf-notice" className="field" rows={3} maxLength={4000} value={form.notice} onChange={(e) => set("notice", e.target.value)} />
          </Field>
        </div>
        {isDraft && setsUp && (
          <fieldset className="sm:col-span-2">
            <legend className="label">Who can see it?</legend>
            <div className="flex flex-wrap gap-3">
              {(["Draft", "Published"] as const).map((s) => (
                <label key={s} className="tap flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2">
                  <input type="radio" name="mf-status" checked={form.status === s} onChange={() => set("status", s)} className="size-5" />
                  {s === "Draft" ? `Draft: only the ${council.head}’s office, committee clerks and ICT` : "Published: visible to councillors"}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ Agenda item

export function AgendaItemDialog({
  open,
  meetingId,
  item,
  onClose,
  onSaved,
}: {
  open: boolean;
  meetingId: string;
  item?: AgendaItem;
  onClose: () => void;
  onSaved: (item: AgendaItem) => void;
}) {
  const { api, council } = useApp();
  const toast = useToast();
  const [form, setForm] = useState<AgendaItemInput>(
    item
      ? { title: item.title, description: item.description, department: item.department, presenter: item.presenter, status: item.status }
      : { title: "", description: "", department: "Office of the Town Clerk", presenter: "", status: "Published" },
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof AgendaItemInput>(key: K, value: AgendaItemInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Enter the agenda item heading.");
      return;
    }
    setBusy(true);
    try {
      const payload = { ...form, title: form.title.trim() };
      const saved = item ? await api.updateAgendaItem(meetingId, item.id, payload) : await api.addAgendaItem(meetingId, payload);
      toast(item ? "Agenda item saved." : `Agenda item ${saved.number} added.`);
      onSaved(saved);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={item ? `Edit agenda item ${item.number}` : "Add agenda item"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="agenda-form" disabled={busy}>
            {busy ? "Saving…" : item ? "Save changes" : "Add item"}
          </Button>
        </>
      }
    >
      <form id="agenda-form" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Heading" htmlFor="af-title" error={error} hint="For example: Confirmation of previous minutes">
          <input id="af-title" className="field" value={form.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Description" htmlFor="af-desc" hint="Optional">
          <textarea id="af-desc" className="field" rows={3} maxLength={2000} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label="Responsible department" htmlFor="af-dept">
          <select id="af-dept" className="field" value={form.department} onChange={(e) => set("department", e.target.value as AgendaItemInput["department"])}>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {council.words(d)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Presenter" htmlFor="af-presenter" hint="Optional, for example: Director of Finance">
          <input id="af-presenter" className="field" value={form.presenter} maxLength={120} onChange={(e) => set("presenter", e.target.value)} />
        </Field>
        <Field label="Status" htmlFor="af-status" hint="Draft items are hidden from councillors.">
          <select id="af-status" className="field" value={form.status} onChange={(e) => set("status", e.target.value as AgendaItemInput["status"])}>
            {AGENDA_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ Resolution

export function ResolutionDialog({
  open,
  meetingId,
  agenda,
  onClose,
  onSaved,
}: {
  open: boolean;
  meetingId: string;
  agenda: AgendaItem[];
  onClose: () => void;
  onSaved: (r: Resolution) => void;
}) {
  const { api, council } = useApp();
  const toast = useToast();
  const [form, setForm] = useState<ResolutionInput>({
    meetingId,
    agendaItemId: null,
    subject: "",
    wording: "",
    department: "Office of the Town Clerk",
    targetDate: null,
    recordStatus: "Draft",
    proposedBy: null,
    secondedBy: null,
  });
  const councillors = useAsync(() => api.councillors(), [api]).data ?? [];
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ResolutionInput>(key: K, value: ResolutionInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const local: Errors = {};
    if (!form.subject.trim()) local.subject = "Enter a short subject.";
    if (!form.wording.trim()) local.wording = "Enter the resolution wording.";
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const saved = await api.createResolution({ ...form, subject: form.subject.trim(), wording: form.wording.trim() });
      toast(`Resolution ${saved.reference} saved as ${saved.recordStatus === "Draft" ? "a draft" : "a recorded decision"}.`);
      onSaved(saved);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add resolution"
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="res-form" disabled={busy}>
            {busy ? "Saving…" : "Save resolution"}
          </Button>
        </>
      }
    >
      <form id="res-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Subject" htmlFor="rf-subject" error={errors.subject}>
            <input id="rf-subject" className="field" maxLength={200} value={form.subject} onChange={(e) => set("subject", e.target.value)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Resolution wording" htmlFor="rf-wording" error={errors.wording} hint='For example: "That Council APPROVES…"'>
            <textarea id="rf-wording" className="field" rows={4} maxLength={4000} value={form.wording} onChange={(e) => set("wording", e.target.value)} />
          </Field>
        </div>
        <Field label="Agenda item" htmlFor="rf-item" hint="Optional">
          <select id="rf-item" className="field" value={form.agendaItemId ?? ""} onChange={(e) => set("agendaItemId", e.target.value || null)}>
            <option value="">Not linked to an item</option>
            {agenda.map((a) => (
              <option key={a.id} value={a.id}>
                {a.number}. {a.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Responsible department" htmlFor="rf-dept">
          <select id="rf-dept" className="field" value={form.department} onChange={(e) => set("department", e.target.value as ResolutionInput["department"])}>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {council.words(d)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Target completion date" htmlFor="rf-target" hint="Optional">
          <input id="rf-target" type="date" className="field" value={form.targetDate ?? ""} onChange={(e) => set("targetDate", e.target.value || null)} />
        </Field>
        <Field label="Proposed by" htmlFor="rf-proposed" hint="Optional">
          <CouncillorSelect id="rf-proposed" value={form.proposedBy} exclude={form.secondedBy} councillors={councillors} onChange={(v) => set("proposedBy", v)} />
        </Field>
        <Field label="Seconded by" htmlFor="rf-seconded" hint="Optional">
          <CouncillorSelect id="rf-seconded" value={form.secondedBy} exclude={form.proposedBy} councillors={councillors} onChange={(v) => set("secondedBy", v)} />
        </Field>
        <fieldset>
          <legend className="label">Record status</legend>
          <div className="space-y-2">
            <label className="tap flex cursor-pointer items-center gap-2">
              <input type="radio" name="rf-record" className="size-5" checked={form.recordStatus === "Draft"} onChange={() => set("recordStatus", "Draft")} />
              Draft (not yet adopted)
            </label>
            <label className="tap flex cursor-pointer items-center gap-2">
              <input type="radio" name="rf-record" className="size-5" checked={form.recordStatus === "Recorded"} onChange={() => set("recordStatus", "Recorded")} />
              Recorded decision of Council
            </label>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
