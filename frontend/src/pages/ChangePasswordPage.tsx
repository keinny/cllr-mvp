import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useApp, useUser } from "../app/AppContext";
import { useToast } from "../components/Toast";
import { Button, Field, PageHeader } from "../components/ui";
import { errorText } from "../lib/useAsync";

const MIN_LENGTH = 10;

/** Changing your own password. Also the only page open to someone still on a temporary password. */
export function ChangePasswordPage() {
  const { changePassword, signOut } = useApp();
  const { mustChangePassword: forced, email } = useUser();
  const toast = useToast();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ next?: string; again?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Change password · CouncilConnect";
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < MIN_LENGTH) return setErrors({ next: `Use at least ${MIN_LENGTH} characters.` });
    if (next !== again) return setErrors({ again: "The two new passwords are not the same." });
    setErrors({});
    setBusy(true);
    try {
      await changePassword(current, next);
      toast("Your password has been changed.");
      if (!forced) navigate("/");
    } catch (err) {
      setErrors({ form: errorText(err) });
      setBusy(false);
    }
  };

  const form = (
    <form onSubmit={submit} className="card max-w-lg space-y-4 p-5">
      {errors.form && (
        <p role="alert" className="rounded-lg bg-danger-50 p-3 text-danger-700">
          {errors.form}
        </p>
      )}
      <input type="email" name="email" autoComplete="username" value={email ?? ""} readOnly hidden />
      <Field label={forced ? "Temporary password" : "Current password"} htmlFor="current">
        <input
          id="current"
          type="password"
          className="field"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </Field>
      <Field label="New password" htmlFor="next" error={errors.next} hint={`At least ${MIN_LENGTH} characters. Three or four unrelated words work well.`}>
        <input id="next" type="password" className="field" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="New password again" htmlFor="again" error={errors.again}>
        <input id="again" type="password" className="field" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : "Save new password"}
        </Button>
        {forced && <Button onClick={() => void signOut()}>Sign out</Button>}
      </div>
    </form>
  );

  if (forced) {
    return (
      <main className="mx-auto min-h-dvh max-w-lg px-4 py-10">
        <h1 className="text-2xl font-semibold text-navy-900">Choose your own password</h1>
        <p className="mb-5 mt-1 text-muted">You signed in with a temporary password. Replace it to open the portal.</p>
        {form}
      </main>
    );
  }
  return (
    <>
      <PageHeader
        title="Change password"
        crumbs={[{ label: "Home", to: "/" }, { label: "Change password" }]}
        description="You will be signed out on any other device."
      />
      {form}
    </>
  );
}
