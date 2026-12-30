// Council property that councillors hold: ICT keeps the list in Settings, and each councillor's profile shows theirs.

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "../app/AppContext";
import { useToast } from "../components/Toast";
import { Button, ConfirmDialog, ErrorBlock, Field, LoadingBlock } from "../components/ui";
import { formatDate, todayIso } from "../lib/format";
import { errorText, useAsync } from "../lib/useAsync";
import { EQUIPMENT_KINDS, type Councillor, type Equipment, type EquipmentInput } from "../types";
import { FormDialog } from "./settings";

export function EquipmentDetails({ item }: { item: Equipment }) {
  const numbers = [item.serialNumber && `Serial ${item.serialNumber}`, item.assetNumber && `Asset ${item.assetNumber}`].filter(Boolean).join(" · ");
  return (
    <>
      <p className="font-semibold">
        {item.name} <span className="font-normal text-muted">({item.kind})</span>
      </p>
      {numbers && <p className="break-words text-sm text-muted">{numbers}</p>}
      <p className="text-sm text-muted">
        Given {formatDate(item.issuedOn)}
        {item.returnedOn && ` · Returned ${formatDate(item.returnedOn)}`}
      </p>
      {item.note && <p className="break-words text-sm text-muted">{item.note}</p>}
    </>
  );
}

export function EquipmentPanel() {
  const { api, council } = useApp();
  const toast = useToast();
  const state = useAsync(async () => {
    const [equipment, councillors] = await Promise.all([api.equipment(), api.councillors()]);
    return { equipment, councillors };
  }, [api]);
  const [editing, setEditing] = useState<Equipment | "new" | null>(null);
  const [removing, setRemoving] = useState<Equipment | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.removeEquipment(removing.id);
      toast(`${removing.name} removed.`);
      state.reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const nameOf = (id: string) => state.data?.councillors.find((c) => c.id === id)?.name;

  const section = (title: string, items: Equipment[], none: string) => (
    <section className="mb-6">
      <h2 className="mb-2 text-lg font-semibold text-navy-900">
        {title} ({items.length})
      </h2>
      {items.length === 0 ? (
        <p className="card p-4 text-muted">{none}</p>
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold text-navy-900">{nameOf(e.councillorId)}</p>
                <EquipmentDetails item={e} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setEditing(e)} aria-label={`Edit ${e.name}, ${nameOf(e.councillorId)}`} icon={<Pencil aria-hidden className="size-4" />}>
                  Edit
                </Button>
                <Button
                  onClick={() => setRemoving(e)}
                  aria-label={`Remove ${e.name}, ${nameOf(e.councillorId)}`}
                  icon={<Trash2 aria-hidden className="size-4" />}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          Council devices given to councillors. Each councillor sees their own on their profile, and the {council.head} sees everyone's.
        </p>
        <Button variant="primary" onClick={() => setEditing("new")} disabled={!state.data} icon={<Plus aria-hidden className="size-5" />}>
          Add equipment
        </Button>
      </div>
      {state.loading && !state.data && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && (
        <>
          {section(
            "With councillors",
            state.data.equipment.filter((e) => !e.returnedOn),
            "No councillor has council equipment.",
          )}
          {section(
            "Returned",
            state.data.equipment.filter((e) => e.returnedOn),
            "Nothing has been returned yet.",
          )}
        </>
      )}
      {editing && state.data && (
        <EquipmentDialog
          item={editing === "new" ? null : editing}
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
        title="Remove this entry?"
        message={`${removing?.name} will be taken off the list. Do this only for an entry made by mistake. If the item came back, tap Edit and fill in the return date instead.`}
        confirmLabel="Remove entry"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}

function EquipmentDialog({
  item,
  councillors,
  onClose,
  onSaved,
}: {
  item: Equipment | null;
  councillors: Councillor[];
  onClose: () => void;
  onSaved: (saved: Equipment) => void;
}) {
  const { api } = useApp();
  const [form, setForm] = useState<EquipmentInput>(() => {
    if (!item) return { councillorId: "", kind: "Tablet", name: "", serialNumber: "", assetNumber: "", issuedOn: todayIso(), returnedOn: null, note: "" };
    const { id: _, ...input } = item;
    return input;
  });
  const set = (change: Partial<EquipmentInput>) => setForm((f) => ({ ...f, ...change }));

  const save = async () => {
    const input = { ...form, name: form.name.trim(), serialNumber: form.serialNumber.trim(), assetNumber: form.assetNumber.trim(), note: form.note.trim() };
    onSaved(item ? await api.updateEquipment(item.id, input) : await api.addEquipment(input));
  };

  const text = (key: "name" | "serialNumber" | "assetNumber" | "note", label: string, hint?: string) => (
    <Field label={label} htmlFor={`equipment-${key}`} hint={hint}>
      <input
        id={`equipment-${key}`}
        className="field"
        autoComplete="off"
        required={key === "name"}
        maxLength={200}
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <FormDialog title={item ? "Edit equipment" : "Add equipment"} saveLabel={item ? "Save changes" : "Add equipment"} onClose={onClose} onSave={save}>
      <Field label="Councillor" htmlFor="equipment-councillor">
        <select id="equipment-councillor" className="field" required value={form.councillorId} onChange={(e) => set({ councillorId: e.target.value })}>
          <option value="">Choose…</option>
          {councillors.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" htmlFor="equipment-kind">
          <select id="equipment-kind" className="field" value={form.kind} onChange={(e) => set({ kind: e.target.value as Equipment["kind"] })}>
            {EQUIPMENT_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        {text("name", "Make and model")}
        {text("serialNumber", "Serial number (optional)")}
        {text("assetNumber", "Council asset number (optional)")}
        <Field label="Given on" htmlFor="equipment-issued">
          <input id="equipment-issued" type="date" className="field" required value={form.issuedOn} onChange={(e) => set({ issuedOn: e.target.value })} />
        </Field>
        <Field label="Returned on" htmlFor="equipment-returned" hint="Leave empty while the councillor has it.">
          <input
            id="equipment-returned"
            type="date"
            className="field"
            min={form.issuedOn}
            value={form.returnedOn ?? ""}
            onChange={(e) => set({ returnedOn: e.target.value || null })}
          />
        </Field>
      </div>
      {text("note", "Note (optional)", "Its condition, or what came with it, such as a charger")}
    </FormDialog>
  );
}
