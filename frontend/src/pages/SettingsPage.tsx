import { useState } from "react";
import { useSearchParams } from "react-router";
import { Database, RotateCcw, ShieldCheck } from "lucide-react";
import { useApp } from "../app/AppContext";
import { Button, ConfirmDialog, ErrorBlock, LoadingBlock, Notice, PageHeader, Tabs } from "../components/ui";
import { useToast } from "../components/Toast";
import { AccountsPanel } from "../features/accounts";
import { CouncilPanel } from "../features/councilType";
import { EquipmentPanel } from "../features/equipment";
import { NumberingPanel } from "../features/numbering";
import { CommitteesPanel, CouncillorsPanel } from "../features/settings";
import type { AccountsApi } from "../services";
import { MockApi } from "../services/mockApi";
import { formatDateTime } from "../lib/format";
import { useAsync } from "../lib/useAsync";

type TabId = "accounts" | "committees" | "numbering" | "councillors" | "equipment" | "council" | "activity" | "system";

/** Everything ICT looks after, in one place. */
export function SettingsPage() {
  const { api } = useApp();
  const [params, setParams] = useSearchParams();
  const tabs: { id: TabId; label: string }[] = [
    { id: "accounts", label: "Accounts" },
    { id: "committees", label: "Committees" },
    { id: "numbering", label: "Numbering" },
    { id: "councillors", label: "Councillors" },
    { id: "equipment", label: "Equipment" },
    { id: "council", label: "Council type" },
    ...(api.accounts ? [{ id: "activity" as const, label: "Activity" }] : []),
    { id: "system", label: "System" },
  ];
  const active = tabs.find((t) => t.id === params.get("tab"))?.id ?? "accounts";

  return (
    <>
      <PageHeader
        title="Settings"
        crumbs={[{ label: "Home", to: "/" }, { label: "Settings" }]}
        description="For ICT only: accounts, committees, reference numbers, councillors, council equipment, the council type and system details."
      />
      <Tabs tabs={tabs} active={active} onChange={(tab) => setParams({ tab }, { replace: true })} label="Settings" />
      <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`}>
        {active === "accounts" && (api.accounts ? <AccountsPanel accounts={api.accounts} /> : <SamplePeople />)}
        {active === "committees" && <CommitteesPanel />}
        {active === "numbering" && <NumberingPanel />}
        {active === "councillors" && <CouncillorsPanel />}
        {active === "equipment" && <EquipmentPanel />}
        {active === "council" && <CouncilPanel />}
        {active === "activity" && api.accounts && <ActivityLog accounts={api.accounts} />}
        {active === "system" && <SystemPanel />}
      </div>
    </>
  );
}

/** The demo has no accounts, only people to sign in as. */
function SamplePeople() {
  const { api, council } = useApp();
  const state = useAsync(() => api.adminOverview(), [api]);
  return (
    <>
      <p className="mb-4 text-muted">This demonstration uses sample people without passwords. In the live version, ICT adds accounts here.</p>
      {state.loading && !state.data && <LoadingBlock rows={3} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && (
        <section className="card px-5 py-2">
          <ul className="divide-y divide-line">
            {state.data.users.map((u) => (
              <li key={u.id} className="flex flex-wrap justify-between gap-2 py-3">
                <span>
                  <span className="font-semibold">{u.name}</span>
                  <span className="block text-sm text-muted">{u.role === "secretary" ? council.words(u.title) : u.title}</span>
                </span>
                <span className="text-sm font-semibold text-muted">{council.roles[u.role]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function SystemPanel() {
  const { api, setCouncilType } = useApp();
  const toast = useToast();
  const state = useAsync(() => api.adminOverview(), [api]);
  const [confirmReset, setConfirmReset] = useState(false);

  const reset = async () => {
    if (api instanceof MockApi) {
      await api.resetDemo();
      await setCouncilType((await api.council()).type); // back to the sample council's titles
      toast("Demo data reset to the original sample records.");
      setConfirmReset(false);
      state.reload();
    }
  };

  return (
    <>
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

/** Who did what, newest first. The server sends the last 50. */
function ActivityLog({ accounts }: { accounts: AccountsApi }) {
  const log = useAsync(() => accounts.activity(), [accounts]);
  return (
    <section className="card p-5">
      {log.loading && !log.data && <LoadingBlock rows={3} />}
      {log.error && <ErrorBlock message={log.error} onRetry={log.reload} />}
      <ul className="divide-y divide-line">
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
