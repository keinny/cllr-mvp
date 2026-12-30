// The committees and councillors ICT looks after in Settings.

import { useState, type FormEvent, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "../app/AppContext";
import { useToast } from "../components/Toast";
import { Button, ConfirmDialog, Dialog, ErrorBlock, Field, LoadingBlock } from "../components/ui";
import { errorText, useAsync } from "../lib/useAsync";
import { seatLabel } from "../lib/format";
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
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-muted">
                  {c.code} · {c.kind}
                </p>
                <p className="text-sm text-muted">{summary(c)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`} icon={<Pencil aria-hidden className="size-4" />}>
                  Edit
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
      <ConfirmDialog
        open={removing !== null}
        title="Remove this committee?"
        message={`${removing?.name} and its list of members will be removed. A committee that has meetings on record cannot be removed.`}
        confirmLabel="Remove committee"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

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
  const [form, setForm] = useState<Committee>(committee ?? { code: "", name: "", kind: "Standing" });
  const [roles, setRoles] = useState<Record<string, CommitteeRole | "">>(() =>
    committee ? Object.fromEntries(councillors.map((c) => [c.id, roleOn(c, committee.name) ?? ""])) : {},
  );

  const setRole = (id: string, role: CommitteeRole | "") =>
    setRoles((current) => {
      const next = { ...current, [id]: role };
      // One chairperson and one vice chairperson: whoever had the place becomes a member.
      if (role && role !== "Member") for (const other of Object.keys(next)) if (other !== id && next[other] === role) next[other] = "Member";
      return next;
    });

  const save = async () => {
    const members = Object.entries(roles).flatMap(([councillorId, role]) => (role ? [{ councillorId, role }] : []));
    const input: CommitteeInput = { name: form.name.trim(), kind: form.kind, members };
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
          hint={committee ? "Cannot be changed: it is in the meeting references." : "2 to 5 letters. Meetings are numbered with it, as in MMC/FIN/01/2027."}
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
      <fieldset>
        <legend className="label">Members</legend>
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
