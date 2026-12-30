// The committees and councillors ICT looks after in Settings.

import { useState, type FormEvent, type ReactNode } from "react";
import { History, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "../app/AppContext";
import { useToast } from "../components/Toast";
import { Badge, Button, ConfirmDialog, Dialog, ErrorBlock, Field, LoadingBlock } from "../components/ui";
import { errorText, useAsync } from "../lib/useAsync";
import { formatDate, seatLabel, todayIso } from "../lib/format";
import {
  COMMITTEE_KINDS,
  COMMITTEE_ROLES,
  PR_CATEGORIES,
  type Committee,
  type CommitteeInput,
  type CommitteeRole,
  type Councillor,
  type PrCategory,
} from "../types";

const LONG = 200;

export function FormDialog({
  title,
  saveLabel,
  onClose,
  onSave,
  children,
}: {
  title: string;
  saveLabel: string;
  onClose: () => void;
  onSave: () => Promise<void>;
  children: ReactNode;
}) {
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setProblem("");
    setBusy(true);
    try {
      await onSave();
    } catch (err) {
      setProblem(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title={title}
      onClose={onClose}
      footer={
        <div className="w-full space-y-3">
          {problem && (
            <p role="alert" className="rounded-lg bg-danger-50 p-3 text-danger-700">
              {problem}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" form="settings-form" variant="primary" disabled={busy}>
              {busy ? "Saving…" : saveLabel}
            </Button>
          </div>
        </div>
      }
    >
      <form id="settings-form" onSubmit={submit} className="space-y-4">
        {children}
      </form>
    </Dialog>
  );
}

// ------------------------------------------------------------------ Committees

const roleOn = (councillor: Councillor, committee: string) => councillor.committees.find((s) => s.name === committee)?.role;

export function CommitteesPanel() {
  const { api } = useApp();
  const toast = useToast();
  const state = useAsync(async () => {
    const [committees, councillors] = await Promise.all([api.committees(), api.councillors()]);
    return { committees, councillors };
  }, [api]);
  const [editing, setEditing] = useState<Committee | "new" | null>(null);
  const [removing, setRemoving] = useState<Committee | null>(null);
  const [history, setHistory] = useState<Committee | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.removeCommittee(removing.code);
      toast(`${removing.name} removed.`);
      state.reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const summary = (committee: Committee) => {
    const members = state.data!.councillors.filter((c) => roleOn(c, committee.name));
    const chair = members.find((c) => roleOn(c, committee.name) === "Chairperson");
    return `${members.length === 1 ? "1 member" : `${members.length} members`} · ${chair ? `Chairperson: ${chair.name}` : "No chairperson"}`;
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">The council's committees and who sits on them.</p>
        <Button variant="primary" onClick={() => setEditing("new")} disabled={!state.data} icon={<Plus aria-hidden className="size-5" />}>
          Add committee
        </Button>
      </div>
      {state.loading && !state.data && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && (
        <ul className="card divide-y divide-line">
          {state.data.committees.map((c) => (
            <li key={c.code} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {c.name} {!c.active && <Badge>Not active</Badge>}
                </p>
                <p className="text-sm text-muted">
                  {[c.code, c.kind, c.clerk && `Clerk: ${c.clerk}`, c.quorum && `Quorum: ${c.quorum}`].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm text-muted">
                  {summary(c)}
                  {c.others.length > 0 && ` · ${c.others.length} without a vote`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} icon={<Pencil aria-hidden className="size-4" />}>
                  Edit
                </Button>
                <Button onClick={() => setHistory(c)} aria-label={`Members over time: ${c.name}`} icon={<History aria-hidden className="size-4" />}>
                  History
                </Button>
                <Button onClick={() => setRemoving(c)} aria-label={`Remove ${c.name}`} icon={<Trash2 aria-hidden className="size-4" />}>
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && state.data && (
        <CommitteeDialog
          committee={editing === "new" ? null : editing}
          councillors={state.data.councillors}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            toast(`${saved.name} saved.`);
            setEditing(null);
            state.reload();
          }}
        />
      )}
      {history && state.data && <HistoryDialog committee={history} councillors={state.data.councillors} onClose={() => setHistory(null)} />}
      <ConfirmDialog
        open={removing !== null}
        title="Remove this committee?"
        message={`${removing?.name} and its list of members will be removed. A committee that has meetings on record cannot be removed: edit it and mark it as not active.`}
        confirmLabel="Remove committee"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

function HistoryDialog({ committee, councillors, onClose }: { committee: Committee; councillors: Councillor[]; onClose: () => void }) {
  const { api } = useApp();
  const terms = useAsync(() => api.committeeHistory(committee.code), [api, committee.code]);
  return (
    <Dialog open title="Members over time" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <p className="mb-2 font-semibold">{committee.name}</p>
      <p className="mb-3 text-sm text-muted">Each meeting keeps the members the committee had on that day.</p>
      {terms.loading && !terms.data && <LoadingBlock rows={3} />}
      {terms.error && <ErrorBlock message={terms.error} onRetry={terms.reload} />}
      {terms.data?.length === 0 && <p className="text-muted">Nobody has been a member yet.</p>}
      <ul className="divide-y divide-line">
        {terms.data?.map((t) => (
          <li key={t.id} className="flex flex-wrap justify-between gap-x-4 py-2">
            <span>
              <span className="font-semibold">{councillors.find((c) => c.id === t.councillorId)?.name}</span>, {t.role}
            </span>
            <span className="text-sm text-muted">
              {t.startedOn ? `From ${formatDate(t.startedOn)}` : "From before these records"}
              {t.endedOn && ` until ${formatDate(t.endedOn)}`}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

const NEW_COMMITTEE: Committee = { code: "", name: "", kind: "Standing", description: "", clerk: "", quorum: null, active: true, others: [] };

function CommitteeDialog({
  committee,
  councillors,
  onClose,
  onSaved,
}: {
  committee: Committee | null;
  councillors: Councillor[];
  onClose: () => void;
  onSaved: (saved: Committee) => void;
}) {
  const { api } = useApp();
  const [form, setForm] = useState<Committee>(committee ?? NEW_COMMITTEE);
  const [roles, setRoles] = useState<Record<string, CommitteeRole | "">>(() =>
    committee ? Object.fromEntries(councillors.map((c) => [c.id, roleOn(c, committee.name) ?? ""])) : {},
  );
  const [effectiveOn, setEffectiveOn] = useState(todayIso());
  const setOther = (index: number, patch: Partial<Committee["others"][number]>) =>
    setForm((f) => ({ ...f, others: f.others.map((o, i) => (i === index ? { ...o, ...patch } : o)) }));

  const setRole = (id: string, role: CommitteeRole | "") =>
    setRoles((current) => {
      const next = { ...current, [id]: role };
      // One chairperson and one vice chairperson: whoever had the place becomes a member.
      if (role && role !== "Member") for (const other of Object.keys(next)) if (other !== id && next[other] === role) next[other] = "Member";
      return next;
    });

  const save = async () => {
    const members = Object.entries(roles).flatMap(([councillorId, role]) => (role ? [{ councillorId, role }] : []));
    const input: CommitteeInput = {
      name: form.name.trim(),
      kind: form.kind,
      description: form.description.trim(),
      clerk: form.clerk.trim(),
      quorum: form.quorum,
      active: form.active,
      others: form.others.map((o) => ({ name: o.name.trim(), position: o.position.trim() })).filter((o) => o.name),
      members,
      effectiveOn,
    };
    onSaved(committee ? await api.updateCommittee(committee.code, input) : await api.addCommittee({ ...input, code: form.code.trim().toUpperCase() }));
  };

  return (
    <FormDialog title={committee ? "Edit committee" : "Add committee"} saveLabel={committee ? "Save changes" : "Add committee"} onClose={onClose} onSave={save}>
      <Field label="Name" htmlFor="committee-name" hint={committee ? "A new name also shows on the committee's earlier meetings." : undefined}>
        <input id="committee-name" className="field" required maxLength={LONG} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Code"
          htmlFor="committee-code"
          hint={committee ? "Cannot be changed: it is in the reference numbers." : "2 to 5 letters. Meetings are numbered with it, as in MMC/FIN/01/2027."}
        >
          <input
            id="committee-code"
            className="field uppercase"
            required
            disabled={committee !== null}
            pattern="[A-Za-z]{2,5}"
            title="2 to 5 letters"
            maxLength={5}
            autoComplete="off"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
          />
        </Field>
        <Field label="Kind" htmlFor="committee-kind">
          <select id="committee-kind" className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Committee["kind"] })}>
            {COMMITTEE_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="What the committee does" htmlFor="committee-description" hint="Its mandate or terms of reference. Optional.">
        <textarea
          id="committee-description"
          className="field"
          rows={2}
          maxLength={2000}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Committee clerk" htmlFor="committee-clerk" hint="Optional">
          <input id="committee-clerk" className="field" maxLength={LONG} value={form.clerk} onChange={(e) => setForm({ ...form, clerk: e.target.value })} />
        </Field>
        <Field label="Quorum" htmlFor="committee-quorum" hint="Members needed for a meeting. Leave empty until it is confirmed.">
          <input
            id="committee-quorum"
            type="number"
            min={1}
            max={200}
            className="field"
            value={form.quorum ?? ""}
            onChange={(e) => setForm({ ...form, quorum: e.target.value ? Number(e.target.value) : null })}
          />
        </Field>
      </div>
      {committee && (
        <label className="tap flex cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Active. Untick to stop new meetings; the committee's records stay.
        </label>
      )}
      <fieldset>
        <legend className="label">Councillors on the committee (they vote)</legend>
        {councillors.length === 0 && <p className="text-muted">Add councillors first, in the Councillors tab.</p>}
        <ul className="divide-y divide-line">
          {councillors.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <label htmlFor={`seat-${c.id}`} className="min-w-0">
                <span className="font-semibold">{c.name}</span> <span className="block text-sm text-muted">{seatLabel(c)}</span>
              </label>
              <select
                id={`seat-${c.id}`}
                className="field !w-48"
                value={roles[c.id] ?? ""}
                onChange={(e) => setRole(c.id, e.target.value as CommitteeRole | "")}
              >
                <option value="">Not a member</option>
                {COMMITTEE_ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </fieldset>
      <Field label="Members as from" htmlFor="committee-from" hint="If you change who sits on the committee, the day it took effect. Earlier meetings keep the earlier members.">
        <input
          id="committee-from"
          type="date"
          required
          className="field"
          max={todayIso()}
          value={effectiveOn}
          onChange={(e) => setEffectiveOn(e.target.value)}
        />
      </Field>
      <fieldset className="space-y-3">
        <legend className="label">Others who attend (no vote)</legend>
        {form.others.map((other, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input
              className="field min-w-0 flex-1 basis-40"
              aria-label={`Name of person ${i + 1}`}
              placeholder="Name"
              required
              maxLength={LONG}
              value={other.name}
              onChange={(e) => setOther(i, { name: e.target.value })}
            />
            <input
              className="field min-w-0 flex-1 basis-40"
              aria-label={`Position of person ${i + 1}`}
              placeholder="Position"
              maxLength={LONG}
              value={other.position}
              onChange={(e) => setOther(i, { position: e.target.value })}
            />
            <Button
              aria-label={`Remove person ${i + 1}`}
              onClick={() => setForm((f) => ({ ...f, others: f.others.filter((_, j) => j !== i) }))}
              icon={<Trash2 aria-hidden className="size-4" />}
            />
          </div>
        ))}
        <Button onClick={() => setForm((f) => ({ ...f, others: [...f.others, { name: "", position: "" }] }))} icon={<Plus aria-hidden className="size-4" />}>
          Add person
        </Button>
      </fieldset>
    </FormDialog>
  );
}

// ------------------------------------------------------------------ Councillors

interface CouncillorForm {
  id: string | null;
  name: string;
  pr: boolean;
  ward: string;
  prCategory: PrCategory;
}

const NEW_COUNCILLOR: CouncillorForm = { id: null, name: "", pr: false, ward: "", prCategory: "Women" };

export function CouncillorsPanel() {
  const { api, council } = useApp();
  const toast = useToast();
  const list = useAsync(async () => {
    const [councillors, equipment] = await Promise.all([api.councillors(), api.equipment()]);
    return councillors.map((c) => ({ ...c, items: equipment.filter((e) => e.councillorId === c.id && !e.returnedOn).map((e) => e.kind) }));
  }, [api]);
  const [form, setForm] = useState<CouncillorForm | null>(null);

  const save = async () => {
    if (!form) return;
    const input = form.pr
      ? { name: form.name.trim(), ward: null, prCategory: form.prCategory }
      : { name: form.name.trim(), ward: form.ward.trim(), prCategory: null };
    const saved = form.id ? await api.updateCouncillor(form.id, input) : await api.addCouncillor(input);
    toast(`${saved.name} saved.`);
    setForm(null);
    list.reload();
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">Add a councillor here first, then choose their committees and make their account.</p>
        <Button variant="primary" onClick={() => setForm(NEW_COUNCILLOR)} icon={<Plus aria-hidden className="size-5" />}>
          Add councillor
        </Button>
      </div>
      {list.loading && !list.data && <LoadingBlock rows={4} />}
      {list.error && <ErrorBlock message={list.error} onRetry={list.reload} />}
      {list.data && (
        <ul className="card divide-y divide-line">
          {list.data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-muted">
                  {seatLabel(c)}
                  {c.prCategory && ` (${c.prCategory})`} · {c.committees.length === 1 ? "1 committee" : `${c.committees.length} committees`}
                </p>
                <p className="text-sm text-muted">{c.items.length ? `Council equipment: ${c.items.join(", ")}` : "No council equipment"}</p>
              </div>
              <div className="shrink-0">
                <Button
                  onClick={() => setForm({ id: c.id, name: c.name, pr: c.ward === null, ward: c.ward ?? "", prCategory: c.prCategory ?? "Women" })}
                  aria-label={`Edit ${c.name}`}
                  icon={<Pencil aria-hidden className="size-4" />}
                >
                  Edit
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <FormDialog
          title={form.id ? "Edit councillor" : "Add councillor"}
          saveLabel={form.id ? "Save changes" : "Add councillor"}
          onClose={() => setForm(null)}
          onSave={save}
        >
          <Field label="Name" htmlFor="councillor-name" hint="As it should appear, for example Cllr. Yellow">
            <input
              id="councillor-name"
              className="field"
              required
              maxLength={LONG}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="Elected" htmlFor="councillor-seat">
            <select id="councillor-seat" className="field" value={form.pr ? "pr" : "ward"} onChange={(e) => setForm({ ...form, pr: e.target.value === "pr" })}>
              <option value="ward">For a ward</option>
              <option value="pr">By proportional representation</option>
            </select>
          </Field>
          {form.pr ? (
            <Field
              label="Category"
              htmlFor="councillor-category"
              hint={`Only ICT, the ${council.head} and the councillor see the category. Others see "Proportional representation".`}
            >
              <select
                id="councillor-category"
                className="field"
                value={form.prCategory}
                onChange={(e) => setForm({ ...form, prCategory: e.target.value as PrCategory })}
              >
                {PR_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Ward" htmlFor="councillor-ward">
              <input
                id="councillor-ward"
                className="field"
                required
                maxLength={LONG}
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
              />
            </Field>
          )}
        </FormDialog>
      )}
    </>
  );
}
