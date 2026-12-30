import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router";
import { Briefcase, FilePenLine, FolderKanban, Settings2, UserRound } from "lucide-react";
import { useApp } from "../app/AppContext";
import { APP_NAME, CouncilEmblem } from "../components/brand";
import { Button, ErrorBlock, Field, LoadingBlock } from "../components/ui";
import { errorText, useAsync } from "../lib/useAsync";
import type { DemoUser, Role } from "../types";

const ROLE_ICON: Record<Role, typeof UserRound> = {
  councillor: UserRound,
  clerk: FilePenLine,
  secretary: FolderKanban,
  management: Briefcase,
  admin: Settings2,
};

const ROLE_SUMMARY: Record<Role, string> = {
  councillor: "Read meeting packs, minutes, resolutions and budget papers.",
  clerk: "Write and upload committee minutes, and record recommendations to Council.",
  secretary: "Create meetings, prepare agendas, upload and publish papers.",
  management: "Review agenda packs, departmental reports and resolution progress.",
  admin: "Everything above, plus Settings.",
};

export function LoginPage() {
  const { api, user, council } = useApp();
  const location = useLocation();
  const options = useAsync(() => api.signInOptions(), [api]);
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  useEffect(() => {
    document.title = "Sign in · CouncilConnect";
  }, []);

  if (user) return <Navigate to={from} replace />;

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 lg:flex-row">
      <section className="flex flex-col items-center justify-center px-6 py-10 text-center text-white sm:px-10 lg:w-[42%] lg:py-12">
        <CouncilEmblem className="size-28 lg:size-40" />
        <h1 className="mt-6 text-3xl font-semibold leading-tight lg:text-4xl">{council.name}</h1>
        <p className="mt-2 text-lg text-white/85 lg:text-xl">{APP_NAME}: councillors’ meeting portal</p>
        <p className="mt-6 hidden max-w-sm text-white/75 sm:block">
          Agendas, meeting papers, minutes, resolutions and budgets for councillors and council staff.
        </p>
      </section>

      <section className="flex flex-1 items-start justify-center bg-canvas px-4 py-8 sm:px-8 lg:items-center">
        <div className="w-full max-w-xl">
          <h2 className="text-2xl font-semibold text-navy-900">Sign in</h2>
          {options.loading && !options.data && <LoadingBlock rows={4} />}
          {options.error && <ErrorBlock message={options.error} onRetry={options.reload} />}
          {options.data?.method === "demo" && <DemoSignIn users={options.data.demoUsers} />}
          {options.data?.method === "password" && <PasswordSignIn />}
          <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
            The people, meetings and figures in this demonstration are made-up samples, not records of {council.name}.
            {api.mode === "mock" && " Anything you change stays in this browser."}
          </p>
        </div>
      </section>
    </div>
  );
}

function SignInError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-3 rounded-lg bg-danger-50 p-3 text-danger-700">
      {message}
    </p>
  );
}

function DemoSignIn({ users }: { users: DemoUser[] }) {
  const { signIn, council } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      await signIn(id); // the page then moves on by itself
    } catch (e) {
      setError(errorText(e));
      setBusy(null);
    }
  };

  return (
    <>
      <p className="mb-5 mt-1 text-muted">Demonstration sign-in: choose a sample person. No password is needed.</p>
      <SignInError message={error} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {users.map((u) => {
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
                  <Icon aria-hidden className="size-5 text-brand" /> {council.roles[u.role]}
                </span>
                <span className="font-medium">{u.name}</span>
                <span className="text-sm text-muted">{u.role === "secretary" ? council.words(u.title) : u.title}</span>
                <span className="text-sm text-muted">{ROLE_SUMMARY[u.role]}</span>
                {busy === u.id && <span className="text-sm font-semibold text-navy-700">Signing in…</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function PasswordSignIn() {
  const { signInWithPassword } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(email, password);
    } catch (err) {
      setError(errorText(err));
      setPassword("");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <SignInError message={error} />
      <Field label="Email address" htmlFor="email">
        <input id="email" type="email" className="field" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="password">
        <input
          id="password"
          type="password"
          className="field"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-sm text-muted">Forgotten your password? Ask the ICT office for a new temporary one.</p>
    </form>
  );
}
