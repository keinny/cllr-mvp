import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Briefcase, FolderKanban, Settings2, UserRound } from "lucide-react";
import { ROLE_LABELS, useApp } from "../app/AppContext";
import { APP_NAME, COUNCIL_NAME, CouncilEmblem } from "../components/brand";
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
      <section className="flex flex-col items-center justify-center px-6 py-10 text-center text-white sm:px-10 lg:w-[42%] lg:py-12">
        <CouncilEmblem className="size-24 lg:size-40" />
        <h1 className="mt-6 text-3xl font-semibold leading-tight lg:text-4xl">{COUNCIL_NAME}</h1>
        <p className="mt-2 text-lg text-white/85 lg:text-xl">{APP_NAME}: councillors’ meeting portal</p>
        <p className="mt-6 hidden max-w-sm text-white/75 sm:block">
          Agendas, meeting papers, minutes, resolutions and budgets for councillors and council staff.
        </p>
      </section>

      <section className="flex flex-1 items-start justify-center bg-canvas px-4 py-8 sm:px-8 lg:items-center">
        <div className="w-full max-w-xl">
          <h2 className="text-2xl font-semibold text-navy-900">Sign in</h2>
          <p className="mb-5 mt-1 text-muted">Demonstration sign-in: choose a sample person. No password is needed.</p>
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
                    className="card flex h-full w-full flex-col items-start gap-2 p-4 text-left transition hover:border-brand hover:bg-navy-50 disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2 font-semibold text-navy-900">
                      <Icon aria-hidden className="size-5 text-brand" /> {ROLE_LABELS[u.role]}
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
          <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
            The people, meetings and figures in this demonstration are made-up samples, not records of {COUNCIL_NAME}.
            {api.mode === "mock" && " Anything you change stays in this browser."}
          </p>
        </div>
      </section>
    </div>
  );
}
