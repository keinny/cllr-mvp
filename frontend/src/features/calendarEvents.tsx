// Events in the Council Calendar that are not meetings: how one is shown, and the form to write it.

import { useState, type FormEvent } from "react";
import { CalendarDays, Clock, MapPin, Pencil, Trash2 } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Badge, Button, Dialog, Field } from "../components/ui";
import { useToast } from "../components/Toast";
import { formatDate, formatWeekday } from "../lib/format";
import { errorText } from "../lib/useAsync";
import { EVENT_KINDS, type CalendarEvent, type CalendarEventInput } from "../types";

const KIND_TONE = { "Council event": "green", "Training or workshop": "green", "Public holiday": "red", Deadline: "amber", Other: "grey" } as const;

const day = (date: string) => `${formatWeekday(date)}, ${formatDate(date)}`;

export function EventRow({ event, onEdit, onRemove }: { event: CalendarEvent; onEdit?: () => void; onRemove?: () => void }) {
  const time = event.startTime ? `${event.startTime}${event.endTime ? ` to ${event.endTime}` : ""} hrs` : "All day";
  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
      <div className="min-w-0 flex-1 basis-64">
        <Badge tone={KIND_TONE[event.kind]}>{event.kind}</Badge>
        <p className="mt-1 font-semibold text-navy-900">{event.title}</p>
        <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <li className="flex items-center gap-1.5">
            <CalendarDays aria-hidden className="size-4 shrink-0" /> {day(event.startDate)}
            {event.endDate && ` to ${day(event.endDate)}`}
          </li>
          <li className="flex items-center gap-1.5">
            <Clock aria-hidden className="size-4 shrink-0" /> {time}
          </li>
          {event.venue && (
            <li className="flex items-center gap-1.5">
              <MapPin aria-hidden className="size-4 shrink-0" /> {event.venue}
            </li>
          )}
        </ul>
        {event.description && <p className="mt-1 whitespace-pre-line text-[0.95rem]">{event.description}</p>}
      </div>
      {onEdit && <Button variant="ghost" aria-label={`Edit ${event.title}`} onClick={onEdit} icon={<Pencil className="size-5" />} />}
      {onRemove && <Button variant="ghost" aria-label={`Remove ${event.title}`} onClick={onRemove} icon={<Trash2 className="size-5 text-danger-700" />} />}
    </div>
  );
}

function problems(form: CalendarEventInput): Record<string, string> {
  const found: Record<string, string> = {};
  if (!form.title.trim()) found.title = "Enter what the event is.";
  if (!form.startDate) found.startDate = "Choose the date.";
  if (form.endDate && form.endDate < form.startDate) found.endDate = "The last day cannot be before the first day.";
  if (form.endTime && !form.startTime) found.startTime = "Enter a start time too, or leave both empty.";
  const oneDay = !form.endDate || form.endDate === form.startDate;
  if (form.endTime && form.startTime && oneDay && form.endTime <= form.startTime) found.endTime = "The end time must be after the start time.";
  return found;
}

export function EventFormDialog({ event, date, onClose, onSaved }: { event?: CalendarEvent; date: string; onClose: () => void; onSaved: (e: CalendarEvent) => void }) {
  const { api } = useApp();
  const toast = useToast();
  const [form, setForm] = useState<CalendarEventInput>(() => {
    if (!event) return { title: "", kind: "Council event", startDate: date, endDate: null, startTime: null, endTime: null, venue: "", description: "" };
    const { id: _, ...input } = event;
    return input;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CalendarEventInput>(key: K, value: CalendarEventInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = problems(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const saved = event ? await api.updateEvent(event.id, form) : await api.addEvent(form);
      toast(event ? "Event saved." : "Event added to the calendar.");
      onSaved(saved);
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={event ? "Edit event" : "Add an event"}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="event-form" disabled={busy}>
            {busy ? "Saving…" : event ? "Save changes" : "Add event"}
          </Button>
        </>
      }
    >
      <form id="event-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Event" htmlFor="ev-title" error={errors.title} hint="For example: Ward visit to Banana Ward. Everyone who signs in can see it.">
            <input id="ev-title" className="field" value={form.title} maxLength={200} onChange={(e) => set("title", e.target.value)} />
          </Field>
        </div>
        <Field label="Kind of event" htmlFor="ev-kind">
          <select id="ev-kind" className="field" value={form.kind} onChange={(e) => set("kind", e.target.value as CalendarEventInput["kind"])}>
            {EVENT_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Venue" htmlFor="ev-venue" hint="Optional">
          <input id="ev-venue" className="field" value={form.venue} maxLength={200} onChange={(e) => set("venue", e.target.value)} />
        </Field>
        <Field label="Date" htmlFor="ev-start" error={errors.startDate}>
          <input id="ev-start" type="date" className="field" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
        <Field label="Last day" htmlFor="ev-end" error={errors.endDate} hint="Only if it lasts more than one day">
          <input id="ev-end" type="date" className="field" min={form.startDate} value={form.endDate ?? ""} onChange={(e) => set("endDate", e.target.value || null)} />
        </Field>
        <Field label="Start time" htmlFor="ev-from" error={errors.startTime} hint="Leave empty if it is all day">
          <input id="ev-from" type="time" className="field" value={form.startTime ?? ""} onChange={(e) => set("startTime", e.target.value || null)} />
        </Field>
        <Field label="End time" htmlFor="ev-to" error={errors.endTime} hint="Optional">
          <input id="ev-to" type="time" className="field" value={form.endTime ?? ""} onChange={(e) => set("endTime", e.target.value || null)} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Details" htmlFor="ev-desc" hint="Optional">
            <textarea id="ev-desc" className="field" rows={3} maxLength={2000} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
