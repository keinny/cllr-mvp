// Committee meetings: each item with the resolution made on it, who proposed
// it and who seconded it. Everyone reads it; the Secretary writes it here.

import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Pencil, Plus } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Badge, Button, Dialog, EmptyState, Field } from "../components/ui";
import { useToast } from "../components/Toast";
import { errorText } from "../lib/useAsync";
import { DEPARTMENTS, type AgendaItem, type Councillor, type Department, type Meeting, type MeetingDetail, type Resolution } from "../types";
import { CouncillorSelect } from "./shared";

/** Who may propose or second at this meeting: the committee's own members, or every councillor for other meetings. */
export function eligibleMovers(meeting: Meeting | undefined, councillors: Councillor[]): Councillor[] {
  if (!meeting?.committee) return councillors;
  return councillors.filter((c) => c.committees.some((s) => s.name === meeting.committee));
}

type Entry = { item?: AgendaItem; res?: Resolution };

export function CommitteeRegister({ detail, councillors, reload }: { detail: MeetingDetail; councillors: Councillor[]; reload: () => void }) {
  const { can } = useApp();
  const canWrite = can("secretary", "admin");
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
        <EmptyState title="No items yet">Items and resolutions appear here once the Council Secretary writes them.</EmptyState>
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
                    <p className="text-muted">No resolution recorded.</p>
                    {canWrite && (
                      <Button onClick={() => setEntry({ item })} aria-label={`Write resolution for item ${item.number}`} icon={<Pencil aria-hidden className="size-4" />}>
                        Write resolution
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
          members={eligibleMovers(meeting, councillors)}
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
          Resolution {res.reference}
        </Link>
        {res.recordStatus === "Draft" && <Badge tone="amber">Draft (not adopted)</Badge>}
        {onEdit && (
          <Button variant="ghost" className="ml-auto" onClick={onEdit} aria-label={`Edit resolution ${res.reference}`} icon={<Pencil aria-hidden className="size-4" />}>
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

function CommitteeEntryDialog({
  meeting,
  entry,
  members,
  onClose,
  onSaved,
  onItemAdded,
}: {
  meeting: Meeting;
  entry: Entry;
  members: Councillor[];
  onClose: () => void;
  onSaved: () => void;
  onItemAdded: () => void;
}) {
  const { api } = useApp();
  const toast = useToast();
  const { res } = entry;
  // Once a new item is saved it is kept here, so trying again after an error does not add it twice.
  const [item, setItem] = useState(entry.item);
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState<Department>(DEPARTMENTS[0]);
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
    if (!text && (!isNewItem || proposedBy || secondedBy || recorded)) found.wording = "Write the resolution.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const recordStatus = recorded ? ("Recorded" as const) : ("Draft" as const);
      if (res) {
        await api.updateResolution(res.id, { ...(locked ? {} : { wording: text, recordStatus }), proposedBy, secondedBy });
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
            proposedBy,
            secondedBy,
          });
        }
      }
      toast(text ? "Resolution saved." : "Item added.");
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
      title={res ? `Edit resolution ${res.reference}` : item ? "Write resolution" : "Add item"}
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
                    <option key={d}>{d}</option>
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
        <div className="sm:col-span-2">
          <Field
            label="Resolution made"
            htmlFor="ce-wording"
            error={errors.wording}
            hint={locked ? "This is a recorded decision, so its wording cannot be changed." : isNewItem ? "Leave empty if the item has not been decided yet." : 'For example: "That the Committee RECOMMENDS…"'}
          >
            <textarea id="ce-wording" className="field" rows={4} maxLength={4000} readOnly={locked} value={wording} onChange={(e) => setWording(e.target.value)} />
          </Field>
        </div>
        <Field label="Proposed by" htmlFor="ce-proposed">
          <CouncillorSelect id="ce-proposed" value={proposedBy} exclude={secondedBy} councillors={members} onChange={setProposedBy} />
        </Field>
        <Field label="Seconded by" htmlFor="ce-seconded">
          <CouncillorSelect id="ce-seconded" value={secondedBy} exclude={proposedBy} councillors={members} onChange={setSecondedBy} />
        </Field>
        {meeting.committee && <p className="text-sm text-muted sm:col-span-2">Only members of the {meeting.committee} are listed.</p>}
        {!locked && (
          <label className="tap flex cursor-pointer items-center gap-3 sm:col-span-2">
            <input type="checkbox" className="size-5 shrink-0" checked={recorded} onChange={(e) => setRecorded(e.target.checked)} />
            Confirmed in the minutes. Until this is ticked, the resolution shows as a draft.
          </label>
        )}
      </form>
    </Dialog>
  );
}
