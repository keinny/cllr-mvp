// The kind of council. It decides the council's name and its principal officer's title across the app.

import { useState } from "react";
import { headOf, useApp } from "../app/AppContext";
import { Button } from "../components/ui";
import { useToast } from "../components/Toast";
import { errorText } from "../lib/useAsync";
import { COUNCIL_TYPES } from "../types";

export function CouncilPanel() {
  const { council, setCouncilType } = useApp();
  const toast = useToast();
  const [type, setType] = useState(council.type);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await setCouncilType(type);
      toast(`Saved. The app now says ${headOf(type)}.`);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card max-w-3xl space-y-4 p-5">
      <fieldset>
        <legend className="mb-1 text-lg font-semibold text-navy-900">What kind of council is this?</legend>
        <p className="mb-3 text-muted">
          Now: <strong className="text-ink">{council.name}</strong>. Your choice changes the council’s name and the principal officer’s title everywhere in the app. What each person can do stays the same.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {COUNCIL_TYPES.map((t) => (
            <label key={t} className={`tap flex cursor-pointer gap-3 rounded-lg border p-4 ${type === t ? "border-navy-900 bg-navy-50" : "border-line"}`}>
              <input type="radio" name="council-type" className="mt-1 size-5 shrink-0" checked={type === t} onChange={() => setType(t)} />
              <span>
                <span className="block font-semibold">{t} council</span>
                <span className="block text-sm text-muted">Has a {headOf(t)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-muted">Papers already uploaded, and names typed into past meetings, are not changed.</p>
      <Button variant="primary" onClick={save} disabled={busy || type === council.type}>
        {busy ? "Saving…" : "Save"}
      </Button>
    </section>
  );
}
