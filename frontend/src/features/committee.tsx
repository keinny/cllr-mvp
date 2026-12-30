// Committee meetings: each item with the resolution made on it, who proposed
// it and who seconded it. Everyone reads it; the clerk and the Secretary write it.

import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Pencil, Plus } from "lucide-react";
import { useApp, useCanMinute } from "../app/AppContext";
import { Badge, Button, Dialog, EmptyState, Field } from "../components/ui";
import { useToast } from "../components/Toast";
import { errorText } from "../lib/useAsync";
import { DEPARTMENTS, type AgendaItem, type Councillor, type Department, type Meeting, type MeetingDetail, type Resolution, type ResolutionKind } from "../types";
import { CouncillorSelect } from "./shared";

/** The councillors a meeting belongs to: the committee's members on the day, or everyone for other meetings. */
export function meetingMembers({ members }: Pick<MeetingDetail, "members">, councillors: Councillor[]): Councillor[] {
  if (!members) return councillors;
  return councillors.filter((c) => members.some((m) => m.councillorId === c.id));
}

/** Who an attendance list shows: the members, and anyone recorded at the time who has since left the committee. */
export function attendanceList({ members: seats, attendance }: MeetingDetail, councillors: Councillor[]): Councillor[] {
  const members = new Set(meetingMembers({ members: seats }, councillors));
  const recorded = new Set(attendance.filter((a) => a.status !== "Not yet recorded").map((a) => a.councillorId));
  return councillors.filter((c) => members.has(c) || recorded.has(c.id));
}

/** Who may propose or second: at a committee meeting, only members marked present. Names already recorded stay listed. */
export function eligibleMovers(detail: MeetingDetail | null, councillors: Councillor[], recorded: (string | null)[] = []): Councillor[] {
  if (detail?.meeting.type !== "Committee Meeting") return councillors;
  const present = new Set(detail.attendance.filter((a) => a.status === "Present").map((a) => a.councillorId));
  const members = new Set(meetingMembers(detail, councillors).map((c) => c.id));
  return councillors.filter((c) => recorded.includes(c.id) || (members.has(c.id) && present.has(c.id)));
}

type Entry = { item?: AgendaItem; res?: Resolution };

export function CommitteeRegister({ detail, councillors, reload }: { detail: MeetingDetail; councillors: Councillor[]; reload: () => void }) {
  const canMinute = useCanMinute();
  // Confirmed minutes close the record; only progress and Council's decision change after that.
  const canWrite = canMinute(detail.meeting) && detail.minutes?.status !== "Confirmed";
  const [entry, setEntry] = useState<Entry | null>(null);
  const { meeting, agenda, resolutions } = detail;
  // An item can be removed after its resolution was written; the resolution stays on record.
  const unlinked = resolutions.filter((r) => !agenda.some((a) => a.id === r.agendaItemId));

  const row = (res: Resolution) => (
    <ResolutionEntry key={res.id} res={res} councillors={councillors} onEdit={canWrite ? () => setEntry({ res, item: agenda.find((a) => a.id === res.agendaItemId) }) : undefined} />
  );

  return (
    <div className="space-y-3">
      {canWrite && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted">Write each item, the resolution made on it, and who proposed and seconded it.</p>
          <Button variant="primary" onClick={() => setEntry({})} icon={<Plus aria-hidden className="size-5" />}>
            Add item
          </Button>
        </div>
      )}
      {agenda.length === 0 && resolutions.length === 0 && (
        <EmptyState title="No items yet">Items and resolutions appear here once the Committee Clerk writes them.</EmptyState>
      )}
      {agenda.length > 0 && (
        <ol className="space-y-3">
          {agenda.map((item) => {
            const made = resolutions.filter((r) => r.agendaItemId === item.id);
            return (
              <li key={item.id} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-navy-900">
                    {item.number}. {item.title}
                  </h2>
                  {(item.status === "Draft" || item.status === "Deferred") && <Badge tone={item.status === "Draft" ? "amber" : "grey"}>{item.status}</Badge>}
                </div>
                {made.length > 0 ? (
                  <div className="divide-y divide-line">{made.map(row)}</div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-muted">No recommendation or resolution recorded.</p>
                    {canWrite && (
                      <Button onClick={() => setEntry({ item })} aria-label={`Write recommendation or resolution for item ${item.number}`} icon={<Pencil aria-hidden className="size-4" />}>
                        Write
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {unlinked.length > 0 && (
        <section aria-labelledby="unlinked" className="card p-4 sm:p-5">
          <h2 id="unlinked" className="text-lg font-semibold text-navy-900">
            Other resolutions
          </h2>
          <div className="divide-y divide-line">{unlinked.map(row)}</div>
        </section>
      )}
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
    </div>
  );
}

function ResolutionEntry({ res, councillors, onEdit }: { res: Resolution; councillors: Councillor[]; onEdit?: () => void }) {
  const mover = (id: string | null) =>
    id ? (
      <Link to={`/councillors/${id}`} className="font-semibold text-navy-900 underline">
        {councillors.find((c) => c.id === id)?.name ?? "Councillor"}
      </Link>
    ) : (
      "Not recorded"
    );
  return (
    <div className="py-3 last:pb-0">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link to={`/resolutions/${res.id}`} className="font-semibold text-navy-700 underline">
          {res.kind} {res.reference}
        </Link>
        {res.councilDecision && <Badge tone="blue">Council: {res.councilDecision}</Badge>}
        {res.recordStatus === "Draft" && <Badge tone="amber">Draft (not adopted)</Badge>}
        {onEdit && (
          <Button variant="ghost" className="ml-auto" onClick={onEdit} aria-label={`Edit ${res.kind.toLowerCase()} ${res.reference}`} icon={<Pencil aria-hidden className="size-4" />}>
            Edit
          </Button>
        )}
      </div>
      <p className="mt-1 leading-relaxed">{res.wording}</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted">Proposed by</dt>
          <dd>{mover(res.proposedBy)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Seconded by</dt>
          <dd>{mover(res.secondedBy)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function CommitteeEntryDialog({
  meeting,
  entry,
  movers,
  onClose,
  onSaved,
  onItemAdded,
}: {
  meeting: Meeting;
  entry: Entry;
  movers: Councillor[];
  onClose: () => void;
  onSaved: () => void;
  onItemAdded: () => void;
}) {
  const { api, council } = useApp();
  const toast = useToast();
  const { res } = entry;
  // Once a new item is saved it is kept here, so trying again after an error does not add it twice.
  const [item, setItem] = useState(entry.item);
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState<Department>(DEPARTMENTS[0]);
  const [kind, setKind] = useState<ResolutionKind>(res?.kind ?? "Recommendation");
  const [wording, setWording] = useState(res?.wording ?? "");
  const [proposedBy, setProposedBy] = useState(res?.proposedBy ?? null);
  const [secondedBy, setSecondedBy] = useState(res?.secondedBy ?? null);
  const [recorded, setRecorded] = useState(res?.recordStatus === "Recorded");
  const [errors, setErrors] = useState<{ title?: string; wording?: string }>({});
  const [busy, setBusy] = useState(false);
  const locked = res?.recordStatus === "Recorded";
  const isNewItem = !item && !res;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = wording.trim();
    const found: typeof errors = {};
    if (isNewItem && !title.trim()) found.title = "Write the item.";
    // A new item may be written before the meeting, with the resolution added later.
    if (!text && (!isNewItem || proposedBy || secondedBy || recorded)) found.wording = "Write the wording.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const recordStatus = recorded ? ("Recorded" as const) : ("Draft" as const);
      if (res) {
        await api.updateResolution(res.id, { ...(locked ? {} : { kind, wording: text, recordStatus }), proposedBy, secondedBy });
      } else {
        let target = item;
        if (!target) {
          target = await api.addAgendaItem(meeting.id, { title: title.trim(), description: "", department, presenter: "", status: "Published" });
          setItem(target);
          onItemAdded();
        }
        if (text) {
          await api.createResolution({
            meetingId: meeting.id,
            agendaItemId: target.id,
            subject: target.title,
            wording: text,
            department: target.department,
            targetDate: null,
            recordStatus,
            kind,
            proposedBy,
            secondedBy,
          });
        }
      }
      toast(text ? `${kind} saved.` : "Item added.");
      onSaved();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={res ? `Edit ${res.kind.toLowerCase()} ${res.reference}` : item ? "Write recommendation or resolution" : "Add item"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="committee-form" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <form id="committee-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {isNewItem ? (
          <>
            <div className="sm:col-span-2">
              <Field label="Item" htmlFor="ce-item" error={errors.title} hint="For example: Drainage works update">
                <input id="ce-item" className="field" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Responsible department" htmlFor="ce-dept">
                <select id="ce-dept" className="field" value={department} onChange={(e) => setDepartment(e.target.value as Department)}>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                {council.words(d)}
              </option>
                  ))}
                </select>
              </Field>
            </div>
          </>
        ) : (
          <p className="sm:col-span-2">
            <span className="block text-sm text-muted">Item</span>
            <span className="font-semibold text-navy-900">{item ? `${item.number}. ${item.title}` : res?.subject}</span>
          </p>
        )}
        <fieldset disabled={locked} className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
          <legend className="label">What did the committee make?</legend>
          {(
            [
              ["Recommendation", "Recommendation to Council", "Council must decide on it."],
              ["Resolution", "Committee resolution", "The committee may decide this itself."],
            ] as const
          ).map(([value, label, help]) => (
            <label key={value} className={`tap flex cursor-pointer gap-2 rounded-lg border p-3 ${kind === value ? "border-navy-900 bg-navy-50" : "border-line"}`}>
              <input type="radio" name="ce-kind" className="mt-1 size-5 shrink-0" checked={kind === value} onChange={() => setKind(value)} />
              <span>
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-muted">{help}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="sm:col-span-2">
          <Field
            label="Wording"
            htmlFor="ce-wording"
            error={errors.wording}
            hint={locked ? "This is a recorded decision, so its wording cannot be changed." : isNewItem ? "Leave empty if the item has not been decided yet." : kind === "Recommendation" ? 'For example: "That Council approves the 2027 estimates."' : 'For example: "That the report be adopted."'}
          >
            <textarea id="ce-wording" className="field" rows={4} maxLength={4000} readOnly={locked} value={wording} onChange={(e) => setWording(e.target.value)} />
          </Field>
        </div>
        <Field label="Proposed by" htmlFor="ce-proposed">
          <CouncillorSelect id="ce-proposed" value={proposedBy} exclude={secondedBy} councillors={movers} onChange={setProposedBy} />
        </Field>
        <Field label="Seconded by" htmlFor="ce-seconded">
          <CouncillorSelect id="ce-seconded" value={secondedBy} exclude={proposedBy} councillors={movers} onChange={setSecondedBy} />
        </Field>
        <p className="text-sm text-muted sm:col-span-2">
          {movers.length > 0
            ? "Only members marked present at this meeting are listed."
            : "No member is marked present yet. Members sign in with Attend meeting on their own tablets, or you can record it under Attendance."}
        </p>
        {!locked && (
          <label className="tap flex cursor-pointer items-center gap-3 sm:col-span-2">
            <input type="checkbox" className="size-5 shrink-0" checked={recorded} onChange={(e) => setRecorded(e.target.checked)} />
            Confirmed in the minutes. Until this is ticked, it shows as a draft.
          </label>
        )}
      </form>
    </Dialog>
  );
}
