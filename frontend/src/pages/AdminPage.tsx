import { useState } from "react";
import { Database, History, RotateCcw, ShieldCheck, Users } from "lucide-react";
import { ROLE_LABELS, useApp } from "../app/AppContext";
import { Button, ButtonLink, ConfirmDialog, ErrorBlock, LoadingBlock, Notice, PageHeader } from "../components/ui";
import { useToast } from "../components/Toast";
import type { AccountsApi } from "../services";
import { MockApi } from "../services/mockApi";
import { formatDateTime } from "../lib/format";
import { useAsync } from "../lib/useAsync";

export function AdminPage() {
  const { api } = useApp();
  const toast = useToast();
  const state = useAsync(() => api.adminOverview(), [api]);
  const [confirmReset, setConfirmReset] = useState(false);

  const reset = async () => {
    if (api instanceof MockApi) {
      await api.resetDemo();
      toast("Demo data reset to the original sample records.");
      setConfirmReset(false);
      state.reload();
    }
  };

  return (
    <>
      <PageHeader
        title="System overview"
        crumbs={[{ label: "Home", to: "/" }, { label: "System overview" }]}
        description="Accounts, activity, storage and configuration."
      />
      {state.loading && !state.data && <LoadingBlock rows={3} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {Object.entries(state.data.counts).map(([k, v]) => (
              <div key={k} className="card p-4">
                <p className="text-2xl font-bold text-navy-900">{v}</p>
                <p className="text-sm capitalize text-muted">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</p>
              </div>
            ))}
          </div>

          {api.accounts && state.data.accountsEnabled && (
            <>
              <ButtonLink to="/admin/accounts" variant="primary" icon={<Users aria-hidden className="size-5" />}>
                Manage accounts
              </ButtonLink>
              <ActivityLog accounts={api.accounts} />
            </>
          )}

          {!state.data.accountsEnabled && (
            <section className="card p-5">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-navy-900">
                <Users aria-hidden className="size-5" /> Demonstration users
              </h2>
              <ul className="divide-y divide-line">
                {state.data.users.map((u) => (
                  <li key={u.id} className="flex flex-wrap justify-between gap-2 py-3">
                    <span>
                      <span className="font-semibold">{u.name}</span>
                      <span className="block text-sm text-muted">{u.title}</span>
                    </span>
                    <span className="text-sm font-semibold text-muted">{ROLE_LABELS[u.role]}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card space-y-3 p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
              <Database aria-hidden className="size-5" /> Storage and configuration
            </h2>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-sm text-muted">Environment</dt>
                <dd className="font-semibold">{state.data.environment}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Demo sign-in</dt>
                <dd className="font-semibold">{state.data.demoLoginEnabled ? "On" : "Off"}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Upload limit</dt>
                <dd className="font-semibold">{state.data.maxUploadMb} MB per file</dd>
              </div>
            </dl>
            <p className="text-muted">{state.data.storageNote}</p>
            {api.mode === "mock" && (
              <Button variant="danger" onClick={() => setConfirmReset(true)} icon={<RotateCcw aria-hidden className="size-4" />}>
                Reset demo data
              </Button>
            )}
          </section>

          <Notice title="Before real council records are added">
            <ShieldCheck aria-hidden className="mr-1 inline size-4" />
            {state.data.accountsEnabled
              ? "Agree where personal data may be stored (Data Protection Act No. 3 of 2021), switch on daily backups and test a restore, and add two-step verification for staff. See the deployment guide."
              : "Demo sign-in must be replaced with individual accounts, and the records kept in a database with backups. See the deployment guide."}
          </Notice>
        </div>
      )}
      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data?"
        message="All meetings, agenda changes, uploads and resolutions you created in this browser will be removed, and the original sample records restored. This cannot be undone."
        confirmLabel="Reset demo data"
        danger
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}

/** Who did what, newest first. */
function ActivityLog({ accounts }: { accounts: AccountsApi }) {
  const log = useAsync(() => accounts.activity(), [accounts]);
  return (
    <section className="card p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-navy-900">
        <History aria-hidden className="size-5" /> Recent activity
      </h2>
      {log.loading && !log.data && <LoadingBlock rows={3} />}
      {log.error && <ErrorBlock message={log.error} onRetry={log.reload} />}
      <ul className="max-h-96 divide-y divide-line overflow-y-auto">
        {log.data?.map((entry) => (
          <li key={entry.id} className="flex flex-wrap justify-between gap-x-4 py-2">
            <span>
              <span className="font-semibold">{entry.actorName}</span>: {entry.action}
              {entry.target && <span className="block text-sm text-muted">{entry.target}</span>}
            </span>
            <time dateTime={entry.at} className="text-sm text-muted">
              {formatDateTime(entry.at)}
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}
