import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Briefcase, FolderKanban, Landmark, Settings2, UserRound } from "lucide-react";
import { ROLE_LABELS, useApp } from "../app/AppContext";
import { ErrorBlock, LoadingBlock } from "../components/ui";
import { errorText, useAsync } from "../lib/useAsync";
import type { Role } from "../types";

const ROLE_ICON: Record<Role, typeof UserRound> = {
  councillor: UserRound,
  secretary: FolderKanban,
  management: Briefcase,
  admin: Settings2,
};

const ROLE_SUMMARY: Record<Role, string> = {
  councillor: "Read meeting packs, minutes, resolutions and budget papers.",
  secretary: "Create meetings, prepare agendas, upload and publish papers.",
  management: "Review agenda packs, departmental reports and resolution progress.",
  admin: "Everything above, plus the system overview.",
};

export function LoginPage() {
  const { api, user, signIn } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const users = useAsync(() => api.demoUsers(), [api]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  useEffect(() => {
    document.title = "Sign in · CouncilConnect";
  }, []);

  if (user) return <Navigate to={from} replace />;

  const choose = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      await signIn(id);
      navigate(from, { replace: true });
    } catch (e) {
      setError(errorText(e));
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 lg:flex-row">
      <section className="flex flex-col justify-between px-6 py-8 text-white sm:px-10 lg:w-[42%] lg:py-12">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-xl bg-white/10">
            <Landmark aria-hidden className="size-7" />
          </span>
          <div>
            <p className="text-xl font-bold">CouncilConnect</p>
            <p className="text-sm text-white/75">Mwamba Municipal Council</p>
          </div>
        </div>
        <div className="my-10 max-w-md lg:my-0">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Council papers, on your tablet.</h1>
          <p className="mt-4 text-lg text-white/80">
            Meeting packs, agendas, minutes, resolutions and budget papers in one place, instead of printed bundles.
          </p>
        </div>
        <p className="text-sm text-white/60">
          Mwamba Municipal Council is a fictional council. All records in this demonstration are sample data.
        </p>
      </section>

      <section className="flex flex-1 items-start justify-center rounded-t-3xl bg-canvas px-4 py-8 sm:px-8 lg:items-center lg:rounded-none lg:rounded-l-3xl">
        <div className="w-full max-w-xl">
          <div className="mb-5 rounded-xl border border-warn-800/25 bg-warn-50 p-4 text-[0.95rem] text-ink">
            <p className="font-semibold">Demonstration sign-in</p>
            <p>
              Choose a sample person to see CouncilConnect from their role. There are no passwords in this MVP; a real deployment
              needs individual accounts with strong passwords and two-step verification.
            </p>
          </div>
          <h2 className="mb-3 text-xl font-bold text-navy-900">Sign in as</h2>
          {users.loading && <LoadingBlock rows={4} />}
          {users.error && <ErrorBlock message={users.error} onRetry={users.reload} />}
          {error && (
            <p role="alert" className="mb-3 rounded-lg bg-danger-50 p-3 text-danger-700">
              {error}
            </p>
          )}
          <ul className="grid gap-3 sm:grid-cols-2">
            {users.data?.map((u) => {
              const Icon = ROLE_ICON[u.role];
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => choose(u.id)}
                    disabled={busy !== null}
                    className="card flex h-full w-full flex-col items-start gap-2 p-4 text-left transition hover:border-navy-700 hover:shadow-md disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2 font-semibold text-navy-900">
                      <Icon aria-hidden className="size-5" /> {ROLE_LABELS[u.role]}
                    </span>
                    <span className="font-medium">{u.name}</span>
                    <span className="text-sm text-muted">{u.title}</span>
                    <span className="text-sm text-muted">{ROLE_SUMMARY[u.role]}</span>
                    {busy === u.id && <span className="text-sm font-semibold text-navy-700">Signing in…</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 text-sm text-muted">
            {api.mode === "mock"
              ? "Running in demo mode: no server is connected, and data stays in this browser."
              : "Connected to the CouncilConnect API."}
          </p>
        </div>
      </section>
    </div>
  );
}
