import { useState, type FormEvent } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { ROLE_LABELS, useApp, useUser } from "../app/AppContext";
import { useToast } from "../components/Toast";
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorBlock, Field, LoadingBlock, PageHeader } from "../components/ui";
import { errorText, useAsync } from "../lib/useAsync";
import { ApiError, type AccountsApi } from "../services";
import type { Account, AccountInput, AccountWithPassword, Councillor, Role } from "../types";

export function AccountsPage() {
  const { api } = useApp();
  if (!api.accounts) return <EmptyState title="This demonstration has no accounts">Accounts are used in the live version.</EmptyState>;
  return <Accounts accounts={api.accounts} />;
}

function Accounts({ accounts }: { accounts: AccountsApi }) {
  const { api } = useApp();
  const me = useUser();
  const toast = useToast();
  const list = useAsync(() => accounts.list(), [accounts]);
  const councillors = useAsync(() => api.councillors(), [api]);
  const [adding, setAdding] = useState(false);
  const [handover, setHandover] = useState<AccountWithPassword | null>(null);
  const [confirm, setConfirm] = useState<{ account: Account; what: "reset" | "off" } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      setConfirm(null);
      list.reload();
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const setActive = (account: Account, active: boolean) =>
    run(async () => {
      await accounts.setActive(account.id, active);
      toast(`${account.name}'s account is ${active ? "on" : "off"}.`);
    });

  const onConfirm = () => {
    if (!confirm) return;
    const { account, what } = confirm;
    if (what === "off") void setActive(account, false);
    else void run(async () => setHandover(await accounts.resetPassword(account.id)));
  };

  return (
    <>
      <PageHeader
        title="Accounts"
        crumbs={[{ label: "Home", to: "/" }, { label: "System overview", to: "/admin" }, { label: "Accounts" }]}
        description="Who may sign in, and what they may do."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)} icon={<UserPlus aria-hidden className="size-5" />}>
            Add account
          </Button>
        }
      />
      {list.loading && !list.data && <LoadingBlock rows={4} />}
      {list.error && <ErrorBlock message={list.error} onRetry={list.reload} />}
      {list.data && (
        <ul className="card divide-y divide-line">
          {list.data.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  {a.name} {!a.active && <Badge tone="red">Off</Badge>} {a.active && a.mustChangePassword && <Badge tone="amber">Temporary password</Badge>}
                </p>
                <p className="break-all text-sm text-muted">{a.email}</p>
                <p className="text-sm text-muted">
                  {ROLE_LABELS[a.role]}
                  {a.title && ` · ${a.title}`}
                </p>
              </div>
              {a.id === me.id ? (
                <span className="text-sm text-muted">You</span>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => setConfirm({ account: a, what: "reset" })}
                    aria-label={`New password for ${a.name}`}
                    icon={<KeyRound aria-hidden className="size-4" />}
                  >
                    New password
                  </Button>
                  {a.active ? (
                    <Button onClick={() => setConfirm({ account: a, what: "off" })} aria-label={`Switch off ${a.name}`}>
                      Switch off
                    </Button>
                  ) : (
                    <Button onClick={() => void setActive(a, true)} disabled={busy} aria-label={`Switch on ${a.name}`}>
                      Switch on
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <AddAccountDialog
          accounts={accounts}
          councillors={(councillors.data ?? []).filter((c) => !list.data?.some((a) => a.councillorId === c.id))}
          onClose={() => setAdding(false)}
          onMade={(made) => {
            setAdding(false);
            setHandover(made);
            list.reload();
          }}
        />
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.what === "off" ? "Switch off this account?" : "Give a new temporary password?"}
        message={
          confirm?.what === "off"
            ? `${confirm.account.name} will be signed out now and cannot sign in until you switch the account on again.`
            : `${confirm?.account.name}'s present password stops working, and they are signed out on every device.`
        }
        confirmLabel={confirm?.what === "off" ? "Switch off" : "Give new password"}
        danger={confirm?.what === "off"}
        busy={busy}
        onConfirm={onConfirm}
        onCancel={() => setConfirm(null)}
      />
      <HandoverDialog made={handover} onClose={() => setHandover(null)} />
    </>
  );
}

function HandoverDialog({ made, onClose }: { made: AccountWithPassword | null; onClose: () => void }) {
  return (
    <Dialog
      open={made !== null}
      title="Temporary password"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {made && (
        <div className="space-y-3">
          <p>
            Give this to <strong>{made.account.name}</strong> in person or by phone. They sign in with{" "}
            <strong className="break-all">{made.account.email}</strong> and then choose their own password.
          </p>
          <p className="select-all rounded-lg border border-line bg-navy-50 p-4 text-center font-mono text-xl font-semibold">{made.temporaryPassword}</p>
          <p className="text-sm text-muted">It is shown only once. If it is lost, give a new one.</p>
        </div>
      )}
    </Dialog>
  );
}

const EMPTY: AccountInput = { email: "", name: "", role: "councillor", title: "", councillorId: null };

function AddAccountDialog({
  accounts,
  councillors,
  onClose,
  onMade,
}: {
  accounts: AccountsApi;
  councillors: Councillor[];
  onClose: () => void;
  onMade: (made: AccountWithPassword) => void;
}) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isCouncillor = form.role === "councillor";

  const chooseCouncillor = (id: string) => {
    const councillor = councillors.find((c) => c.id === id);
    setForm((f) => ({ ...f, councillorId: id || null, name: councillor?.name ?? "", title: councillor ? `Councillor, ${councillor.ward}` : "" }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isCouncillor && !form.councillorId) return setErrors({ councillorId: "Choose the councillor." });
    setErrors({});
    setBusy(true);
    try {
      onMade(await accounts.create({ ...form, name: form.name.trim(), title: form.title.trim() }));
    } catch (err) {
      const fields = err instanceof ApiError ? Object.fromEntries(err.fieldErrors.map((f) => [f.field, f.message])) : {};
      if (fields.email) fields.email = "Enter a full email address.";
      setErrors({ ...fields, form: errorText(err) });
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      title="Add account"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-account" variant="primary" disabled={busy}>
            {busy ? "Adding…" : "Add account"}
          </Button>
        </>
      }
    >
      <form id="add-account" onSubmit={submit} className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-lg bg-danger-50 p-3 text-danger-700">
            {errors.form}
          </p>
        )}
        <Field label="Role" htmlFor="account-role" hint="A role cannot be changed later. Someone who changes jobs gets a new account.">
          <select
            id="account-role"
            className="field"
            value={form.role}
            onChange={(e) => setForm({ ...EMPTY, email: form.email, role: e.target.value as Role })}
          >
            {Object.entries(ROLE_LABELS).map(([role, label]) => (
              <option key={role} value={role}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {isCouncillor ? (
          <Field label="Councillor" htmlFor="account-councillor" error={errors.councillorId} hint="Only councillors without an account are listed.">
            <select id="account-councillor" className="field" value={form.councillorId ?? ""} onChange={(e) => chooseCouncillor(e.target.value)}>
              <option value="">Choose…</option>
              {councillors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.ward}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <>
            <Field label="Name" htmlFor="account-name" error={errors.name}>
              <input
                id="account-name"
                className="field"
                required
                maxLength={200}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Job title" htmlFor="account-title" error={errors.title}>
              <input id="account-title" className="field" maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
          </>
        )}
        <Field label="Email address" htmlFor="account-email" error={errors.email} hint="Used to sign in. No email is sent.">
          <input
            id="account-email"
            type="email"
            className="field"
            autoComplete="off"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </Field>
      </form>
    </Dialog>
  );
}
