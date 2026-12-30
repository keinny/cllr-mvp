// Minutes of a committee meeting, laid out the way Zambian councils write them:
// who was present, the opening, matters arising, each item with what was
// resolved and who moved it, the closing, and the Chairperson's signature.

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Pencil, Plus, Save } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Badge, Button, Field } from "../components/ui";
import { useToast } from "../components/Toast";
import { formatDate, formatDateTime } from "../lib/format";
import { errorText } from "../lib/useAsync";
import type { AgendaItem, Committee, Councillor, MeetingDetail, Minutes, MinutesInput, MinutesText, Resolution } from "../types";
import { attendanceList, CommitteeEntryDialog, eligibleMovers } from "./committee";

// ------------------------------------------------------------------ writing

const EMPTY: MinutesText = { openedAt: null, closedAt: null, inAttendance: "", opening: "", mattersArising: "", itemNotes: {}, otherBusiness: "", closing: "" };

export function MinutesEditor({
  detail,
  councillors,
  others,
  reload,
  onSaved,
  actions,
}: {
  detail: MeetingDetail;
  councillors: Councillor[];
  /** The committee's people without a vote: new minutes start with them listed. */
  others: Committee["others"];
  reload: () => void;
  onSaved: (minutes: Minutes) => void;
  /** Extra buttons; `save` keeps what was typed and says whether that worked. */
  actions: (save: () => Promise<boolean>, ready: boolean) => ReactNode;
}) {
  const { api } = useApp();
  const toast = useToast();
  const { meeting, agenda, resolutions, minutes } = detail;
  const [form, setForm] = useState<MinutesInput>(() => {
    const { openedAt, closedAt, inAttendance, opening, mattersArising, itemNotes, otherBusiness, closing, version } = minutes ?? {
      ...EMPTY,
      inAttendance: others.map((o) => [o.name, o.position].filter(Boolean).join(", ")).join("\n"),
      openedAt: meeting.startTime,
      version: 0,
    };
    return { openedAt, closedAt, inAttendance, opening, mattersArising, itemNotes, otherBusiness, closing, version };
  });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [entry, setEntry] = useState<{ item?: AgendaItem; res?: Resolution } | null>(null);
  const change = (patch: Partial<MinutesText>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  // An item may have been removed while this page was open; its notes go with it.
  const input = (): MinutesInput => ({
    ...form,
    itemNotes: Object.fromEntries(agenda.flatMap((a) => (form.itemNotes[a.id]?.trim() ? [[a.id, form.itemNotes[a.id]!]] : []))),
  });

  const save = async (): Promise<boolean> => {
    if (!dirty && form.version > 0) return true;
    setBusy(true);
    try {
      const saved = await api.saveMinutes(meeting.id, input());
      setForm((f) => ({ ...f, version: saved.version }));
      setDirty(false);
      onSaved(saved);
      return true;
    } catch (e) {
      toast(errorText(e), "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Nothing typed is lost: leaving for another page saves, closing the browser asks first.
  const leaving = useRef<() => void>(() => {});
  useEffect(() => {
    leaving.current = () => {
      if (dirty && !busy)
        api.saveMinutes(meeting.id, input()).then(
          () => toast("Your minutes were saved."),
          (e) => toast(`Your last changes to the minutes were not saved. ${errorText(e)}`, "error"),
        );
    };
  });
  useEffect(() => () => leaving.current(), []);
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);

  const text = (key: "inAttendance" | "opening" | "mattersArising" | "otherBusiness" | "closing", label: string, hint: string, rows = 3) => (
    <Field label={label} htmlFor={`min-${key}`} hint={hint}>
      <textarea id={`min-${key}`} className="field" rows={rows} maxLength={10000} value={form[key]} onChange={(e) => change({ [key]: e.target.value })} />
    </Field>
  );
  const decisions = (list: Resolution[]) =>
    list.map((r) => (
      <li key={r.id} className="flex flex-wrap items-start gap-2 rounded-lg bg-navy-50 p-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-navy-900">
            {r.kind === "Recommendation" ? "Recommendation to Council" : "Resolution"} {r.reference}
            {r.recordStatus === "Draft" && <Badge tone="amber">Draft</Badge>}
          </p>
          <p className="mt-1">{r.wording}</p>
          <p className="mt-1 text-sm text-muted">{movedBy(r, councillors) ?? "Proposer and seconder not recorded yet."}</p>
        </div>
        <Button
          variant="ghost"
          aria-label={`Edit ${r.reference}`}
          onClick={() => setEntry({ res: r, item: agenda.find((a) => a.id === r.agendaItemId) })}
          icon={<Pencil className="size-4" />}
        />
      </li>
    ));
  const unlinked = resolutions.filter((r) => !agenda.some((a) => a.id === r.agendaItemId));

  return (
    <>
      <div className="space-y-5">
        <section className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <h2 className="text-lg font-semibold text-navy-900 sm:col-span-2">Opening</h2>
          <Field label="Meeting opened at" htmlFor="min-opened">
            <input id="min-opened" type="time" className="field" value={form.openedAt ?? ""} onChange={(e) => change({ openedAt: e.target.value || null })} />
          </Field>
          <Field label="Meeting closed at" htmlFor="min-closed">
            <input id="min-closed" type="time" className="field" value={form.closedAt ?? ""} onChange={(e) => change({ closedAt: e.target.value || null })} />
          </Field>
          <div className="space-y-4 sm:col-span-2">
            {text("inAttendance", "Officers in attendance", "One on each line, by position. Members present come from the Attendance tab.")}
            {text("opening", "Opening and declarations of interest", "Who called the meeting to order, and any interest a member declared.")}
            {text("mattersArising", "Matters arising from the last minutes", "Follow-up on earlier decisions, if any.")}
          </div>
        </section>

        <section aria-labelledby="min-items" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="min-items" className="text-lg font-semibold text-navy-900">
              Items discussed
            </h2>
            <Button onClick={() => setEntry({})} icon={<Plus aria-hidden className="size-5" />}>
              Add item
            </Button>
          </div>
          {agenda.length === 0 && <p className="card p-4 text-muted">No items on the agenda yet.</p>}
          {agenda.map((item) => (
            <div key={item.id} className="card space-y-3 p-4 sm:p-5">
              <Field
                label={`${item.number}. ${item.title}`}
                htmlFor={`note-${item.id}`}
                hint="What was reported, and what members observed. Record the decision, not every word."
              >
                <textarea
                  id={`note-${item.id}`}
                  className="field"
                  rows={4}
                  maxLength={10000}
                  value={form.itemNotes[item.id] ?? ""}
                  onChange={(e) => change({ itemNotes: { ...form.itemNotes, [item.id]: e.target.value } })}
                />
              </Field>
              <ul className="space-y-2">{decisions(resolutions.filter((r) => r.agendaItemId === item.id))}</ul>
              <Button
                onClick={() => setEntry({ item })}
                aria-label={`Write recommendation or resolution for item ${item.number}`}
                icon={<Plus aria-hidden className="size-4" />}
              >
                Write recommendation or resolution
              </Button>
            </div>
          ))}
          {unlinked.length > 0 && <ul className="card space-y-2 p-4">{decisions(unlinked)}</ul>}
        </section>

        <section className="card space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-semibold text-navy-900">Closing</h2>
          {text("otherBusiness", "Any other business", "Leave empty if there was none.")}
          {text("closing", "Closing", "How the meeting ended.", 2)}
        </section>
      </div>

      <div className="bottom-20 z-10 mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3 sm:sticky sm:shadow-lg side:bottom-4">
        <Button
          variant="primary"
          onClick={async () => (await save()) && toast("Minutes saved.")}
          disabled={busy || (!dirty && form.version > 0)}
          icon={<Save aria-hidden className="size-5" />}
        >
          {busy ? "Saving…" : "Save"}
        </Button>
        {actions(save, !busy && (dirty || form.version > 0))}
        <span role="status" className="ml-auto text-sm text-muted">
          {dirty ? "Not saved yet" : minutes ? `Saved ${formatDateTime(minutes.updatedAt)} by ${minutes.updatedBy}` : "Nothing written yet"}
        </span>
      </div>

      {entry && (
        <CommitteeEntryDialog
          meeting={meeting}
          entry={entry}
          movers={eligibleMovers(detail, councillors, [entry.res?.proposedBy ?? null, entry.res?.secondedBy ?? null])}
          onClose={() => setEntry(null)}
          onSaved={() => {
            setEntry(null);
            reload();
          }}
          onItemAdded={reload}
        />
      )}
    </>
  );
}

function movedBy(res: Resolution, councillors: Councillor[]): string | null {
  const name = (id: string | null) => councillors.find((c) => c.id === id)?.name;
  const [proposer, seconder] = [name(res.proposedBy), name(res.secondedBy)];
  if (!proposer) return null;
  return `Proposed by ${proposer}${seconder ? ` and seconded by ${seconder}` : ""}`;
}

// ------------------------------------------------------------------ reading and printing

export function MinutesDocument({ detail, councillors }: { detail: MeetingDetail; councillors: Councillor[] }) {
  const { council } = useApp();
  const { meeting, agenda, resolutions, attendance, minutes } = detail;
  if (!minutes) return null;
  const status = new Map(attendance.map((a) => [a.councillorId, a.status]));
  const members = attendanceList(detail, councillors);
  const named = (wanted: string) => members.filter((c) => status.get(c.id) === wanted).map((c) => c.name);
  const officers = minutes.inAttendance.split("\n").filter((line) => line.trim());
  const unlinked = resolutions.filter((r) => !agenda.some((a) => a.id === r.agendaItemId));
  const decisions = (list: Resolution[]) =>
    list.map((r) => {
      const moved = movedBy(r, councillors);
      return (
        <div key={r.id} className="mt-3 break-inside-avoid border-l-4 border-navy-900 pl-4">
          <p className="font-semibold">
            {r.kind === "Recommendation" ? "Recommendation to Council" : "Resolution"} {r.reference}
          </p>
          <p>
            {moved && `${moved}: `}
            {r.wording}
          </p>
          {r.councilDecision && <p className="text-sm text-muted">Council’s decision: {r.councilDecision}.</p>}
        </div>
      );
    });

  return (
    <article className="card mx-auto max-w-3xl space-y-6 p-5 leading-relaxed sm:p-10 print:max-w-none print:border-0 print:p-0">
      <header className="text-center">
        <p className="font-heading font-semibold uppercase text-navy-900">{council.name}</p>
        <h2 className="mt-2 font-semibold uppercase text-navy-900">
          Minutes of the {meeting.committee ?? meeting.title} meeting held at {meeting.venue} on {formatDate(meeting.date)}
          {minutes.openedAt && ` at ${minutes.openedAt} hours`}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {minutes.reference && `Minutes ${minutes.reference} · `}Meeting {meeting.reference}
        </p>
        {minutes.status !== "Confirmed" && <p className="mt-3 font-semibold text-warn-800">DRAFT: not yet confirmed by the Committee</p>}
      </header>

      <Names title="Present" names={named("Present")} note={`In the chair: ${meeting.chair}`} />
      <Names title="Apologies" names={named("Apology received")} />
      <Names title="Absent" names={named("Absent")} />
      <Names title="In attendance" names={officers} />

      <Part title="Opening">
        <Paragraphs text={minutes.opening} />
      </Part>
      <Part title="Matters arising">
        <Paragraphs text={minutes.mattersArising} />
      </Part>
      {agenda.map((item) => (
        <Part key={item.id} title={`${item.number}. ${item.title}`}>
          <Paragraphs text={minutes.itemNotes[item.id] ?? ""} />
          {decisions(resolutions.filter((r) => r.agendaItemId === item.id))}
        </Part>
      ))}
      {unlinked.length > 0 && <Part title="Other decisions">{decisions(unlinked)}</Part>}
      <Part title="Any other business">
        <Paragraphs text={minutes.otherBusiness} />
      </Part>
      <Part title="Closing">
        <Paragraphs text={minutes.closing} />
        {minutes.closedAt && <p>The meeting closed at {minutes.closedAt} hours.</p>}
      </Part>

      <footer className="break-inside-avoid border-t border-line pt-6">
        {minutes.status === "Confirmed" ? (
          <p>
            Confirmed as a true record on {formatDate(minutes.confirmedOn)} and signed by {minutes.signedBy}.
          </p>
        ) : (
          <div className="grid gap-8 pt-6 sm:grid-cols-2 print:grid-cols-2">
            <p className="border-t border-ink pt-1">Committee Chairperson</p>
            <p className="border-t border-ink pt-1">Date</p>
          </div>
        )}
      </footer>
    </article>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 break-after-avoid font-semibold uppercase text-navy-900">{title}</h3>
      {children}
    </section>
  );
}

function Names({ title, names, note }: { title: string; names: string[]; note?: string }) {
  if (!names.length && !note) return null;
  return (
    <Part title={title}>
      {names.length ? (
        <ul className="columns-1 sm:columns-2 print:columns-2">
          {names.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Attendance has not been recorded.</p>
      )}
      {note && <p className="mt-1">{note}</p>}
    </Part>
  );
}

function Paragraphs({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-muted">Nothing recorded.</p>;
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="mb-2 whitespace-pre-line last:mb-0">
          {p.split("\n").map((line, j) => (
            <Fragment key={j}>
              {j > 0 && "\n"}
              {line}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  );
}
