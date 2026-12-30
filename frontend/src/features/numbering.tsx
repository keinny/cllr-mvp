// Settings, Numbering: how meetings, minutes and resolutions get their reference numbers. ICT only.

import { useState, type ReactNode } from "react";
import { ListOrdered, Pencil } from "lucide-react";
import { useApp } from "../app/AppContext";
import { useToast } from "../components/Toast";
import { Badge, Button, ErrorBlock, Field, LoadingBlock, Notice } from "../components/ui";
import { formatDate, formatDateTime, todayIso } from "../lib/format";
import { NUMBER_PARTS, numberingProblem, renderReference } from "../lib/numbering";
import { useAsync } from "../lib/useAsync";
import { NUMBERED_RECORDS, type NumberedRecord, type Numbering, type NumberingRule, type NumberingSequence } from "../types";
import { FormDialog } from "./settings";

const RECORDS: Record<NumberedRecord, { title: string; when: string }> = {
  Meeting: { title: "Meetings", when: "Given when the meeting is made." },
  Minutes: { title: "Minutes", when: "Given when the minutes are first sent to members." },
  Resolution: { title: "Resolutions and recommendations", when: "Given when each one is written." },
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const restarts = (rule: NumberingRule) =>
  rule.reset === "Never" ? "Numbers never start again" : rule.reset === "Meeting" ? "Starts again at each meeting" : `Starts again every ${MONTHS[rule.resetMonth - 1]}`;

const example = (rule: NumberingRule, council: string, number = 1) =>
  renderReference(rule, { council, code: rule.series || "FIN", number, day: todayIso(), meeting: "01" });

type Editing = { kind: "rule"; rule: NumberingRule; name: string; own: boolean } | { kind: "next"; sequence: NumberingSequence } | { kind: "code" };

export function NumberingPanel() {
  const { api } = useApp();
  const toast = useToast();
  const state = useAsync(() => api.numbering(), [api]);
  const [record, setRecord] = useState<NumberedRecord>("Meeting");
  const [editing, setEditing] = useState<Editing | null>(null);

  if (state.error) return <ErrorBlock message={state.error} onRetry={state.reload} />;
  if (!state.data) return <LoadingBlock rows={5} />;
  const data = state.data;
  const saved = (next: Numbering) => {
    state.setData(() => next);
    setEditing(null);
    toast("Numbering saved. Numbers already given have not changed.");
  };
  const general = data.rules.find((r) => r.recordType === record && !r.series)!;
  const ruleOf = (series: string) => data.rules.find((r) => r.recordType === record && r.series === series);
  const changes = data.changes.filter((c) => !c.recordType || c.recordType === record);
  const issued = data.issued.filter((n) => n.recordType === record);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">Every committee counts on its own, and a number once given is never used again.</p>
        <Button onClick={() => setEditing({ kind: "code" })} icon={<Pencil aria-hidden className="size-4" />}>
          Council code: {data.councilCode}
        </Button>
      </div>

      <div role="group" aria-label="Kind of record" className="flex flex-wrap gap-2">
        {NUMBERED_RECORDS.map((r) => (
          <Button key={r} variant={r === record ? "primary" : "secondary"} aria-pressed={r === record} onClick={() => setRecord(r)}>
            {RECORDS[r].title}
          </Button>
        ))}
      </div>

      <section className="card space-y-3 p-5" aria-labelledby="general-pattern">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="general-pattern" className="text-lg font-semibold text-navy-900">
              Pattern for everyone
            </h2>
            <p className="font-mono text-lg">{example(general, data.councilCode)}</p>
            <p className="text-sm text-muted">
              {restarts(general)}. {RECORDS[record].when}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => setEditing({ kind: "rule", rule: general, name: "Everyone", own: false })}
            aria-label="Change the pattern for everyone"
            icon={<Pencil aria-hidden className="size-4" />}
          >
            Change
          </Button>
        </div>
        {general.approvedBy ? (
          <p className="text-sm">
            Approved by <strong>{general.approvedBy}</strong>
          </p>
        ) : (
          <Notice tone="amber" title="This is an example">
            The council has not confirmed this pattern yet. Once it has, choose Change and write who approved it.
          </Notice>
        )}
      </section>

      <section aria-labelledby="sequences">
        <h2 id="sequences" className="mb-2 text-lg font-semibold text-navy-900">
          Next numbers
        </h2>
        <ul className="card divide-y divide-line">
          {data.sequences
            .filter((s) => s.recordType === record)
            .map((s) => (
              <li key={s.series} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {s.name} {s.ownRule && <Badge tone="blue">Own pattern</Badge>}
                  </p>
                  {s.periods.map((p) => (
                    <p key={p.label} className="text-sm text-muted">
                      {p.label}: next is <span className="font-mono font-semibold text-ink">{p.reference}</span>
                    </p>
                  ))}
                  {s.periods.length === 0 && <p className="text-sm text-muted">Starts again at each meeting</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.periods.length > 0 && (
                    <Button onClick={() => setEditing({ kind: "next", sequence: s })} aria-label={`Set next number: ${s.name}`} icon={<ListOrdered aria-hidden className="size-4" />}>
                      Next number
                    </Button>
                  )}
                  <Button
                    onClick={() => setEditing({ kind: "rule", rule: ruleOf(s.series) ?? { ...general, series: s.series, approvedBy: "" }, name: s.name, own: s.ownRule })}
                    aria-label={`Pattern: ${s.name}`}
                    icon={<Pencil aria-hidden className="size-4" />}
                  >
                    Pattern
                  </Button>
                </div>
              </li>
            ))}
        </ul>
      </section>

      <Log title="Changes and reasons" empty="Nothing has been changed yet.">
        {changes.map((c) => (
          <li key={c.id} className="py-2">
            <p>{c.change}</p>
            <p className="text-sm text-muted">
              {formatDateTime(c.at)}, {c.by}. Reason: {c.reason}
            </p>
          </li>
        ))}
      </Log>
      <Log title="Numbers given" empty="No numbers given yet.">
        {issued.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
            <span className="flex flex-wrap items-center gap-2">
              <span className={`font-mono ${n.voidedAt ? "text-muted line-through" : ""}`}>{n.reference}</span>
              {n.voidedAt && <Badge tone="amber">Not used</Badge>}
            </span>
            <span className="text-sm text-muted">{n.voidReason ?? `Meeting of ${formatDate(n.date)}`}</span>
          </li>
        ))}
      </Log>

      {editing?.kind === "rule" && <RuleDialog {...editing} council={data.councilCode} onClose={() => setEditing(null)} onSaved={saved} />}
      {editing?.kind === "next" && <NextNumberDialog sequence={editing.sequence} onClose={() => setEditing(null)} onSaved={saved} />}
      {editing?.kind === "code" && <CouncilCodeDialog code={data.councilCode} onClose={() => setEditing(null)} onSaved={saved} />}
    </div>
  );
}

/** Long lists stay closed until asked for. */
function Log({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <details className="card p-5">
      <summary className="tap cursor-pointer font-semibold text-navy-900">
        {title} ({children.length})
      </summary>
      {children.length ? <ul className="mt-2 divide-y divide-line">{children}</ul> : <p className="mt-2 text-muted">{empty}</p>}
    </details>
  );
}

interface DialogProps {
  onClose: () => void;
  onSaved: (next: Numbering) => void;
}

function ReasonField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Field label="Reason for the change" htmlFor="numbering-reason" hint="Kept in the history with your name.">
      <input id="numbering-reason" className="field" required minLength={3} maxLength={500} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function RuleDialog({ rule, name, own, council, onClose, onSaved }: DialogProps & { rule: NumberingRule; name: string; own: boolean; council: string }) {
  const { api } = useApp();
  const [form, setForm] = useState(rule);
  const [reason, setReason] = useState("");
  const [goBack, setGoBack] = useState(false);
  const change = (patch: Partial<NumberingRule>) => setForm((f) => ({ ...f, ...patch }));
  const problem = goBack ? null : numberingProblem(form);
  const parts = Object.entries(NUMBER_PARTS).filter(([part]) => part !== "meeting" || form.recordType === "Resolution");

  const save = async () => {
    if (problem) throw new Error(problem);
    onSaved(goBack ? await api.removeNumberingRule(rule.recordType, rule.series, reason) : await api.setNumberingRule({ ...form, reason }));
  };

  return (
    <FormDialog title={`${RECORDS[rule.recordType].title}: number pattern`} saveLabel="Save pattern" onClose={onClose} onSave={save}>
      <p className="font-semibold">{rule.series ? name : "For every committee and meeting without its own pattern"}</p>
      {own && (
        <label className="tap flex cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0" checked={goBack} onChange={(e) => setGoBack(e.target.checked)} />
          Go back to the pattern for everyone
        </label>
      )}
      <fieldset disabled={goBack} className="min-w-0 space-y-4">
        <Field label="Pattern" htmlFor="numbering-pattern" hint="Type / or - between the parts, and any fixed letters such as MIN.">
          <input
            id="numbering-pattern"
            className="field font-mono"
            required
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            value={form.pattern}
            onChange={(e) => change({ pattern: e.target.value })}
          />
        </Field>
        <div role="group" aria-label="Add a part" className="flex flex-wrap gap-2">
          {parts.map(([part, label]) => (
            <Button key={part} onClick={() => change({ pattern: `${form.pattern}[${part}]` })}>
              + {label}
            </Button>
          ))}
        </div>
        <div aria-live="polite" className="rounded-lg bg-navy-50 p-3">
          {problem ? (
            <p className="text-danger-700">{problem}</p>
          ) : (
            <p>
              Example: <span className="font-mono text-lg font-semibold">{example(form, council)}</span>, then{" "}
              <span className="font-mono font-semibold">{example(form, council, 2)}</span>
            </p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Numbers start again" htmlFor="numbering-reset">
            <select id="numbering-reset" className="field" value={form.reset} onChange={(e) => change({ reset: e.target.value as NumberingRule["reset"] })}>
              <option value="Yearly">Every year</option>
              <option value="Never">Never</option>
              {form.recordType === "Resolution" && <option value="Meeting">At each meeting</option>}
            </select>
          </Field>
          {form.reset === "Yearly" && (
            <Field label="The numbering year starts in" htmlFor="numbering-month">
              <select id="numbering-month" className="field" value={form.resetMonth} onChange={(e) => change({ resetMonth: Number(e.target.value) })}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Digits in the number" htmlFor="numbering-width">
            <select id="numbering-width" className="field" value={form.width} onChange={(e) => change({ width: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {"1".padStart(n, "0")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Approved by" htmlFor="numbering-approved" hint="Leave empty while it is only an example.">
            <input id="numbering-approved" className="field" maxLength={200} value={form.approvedBy} onChange={(e) => change({ approvedBy: e.target.value })} />
          </Field>
        </div>
      </fieldset>
      <ReasonField value={reason} onChange={setReason} />
    </FormDialog>
  );
}

function NextNumberDialog({ sequence, onClose, onSaved }: DialogProps & { sequence: NumberingSequence }) {
  const { api } = useApp();
  const [index, setIndex] = useState(0);
  const period = sequence.periods[index]!;
  const [number, setNumber] = useState(String(period.next));
  const [reason, setReason] = useState("");
  const save = async () =>
    onSaved(await api.setNextNumber({ recordType: sequence.recordType, series: sequence.series, date: period.date, number: Number(number), reason }));

  return (
    <FormDialog title="Set the next number" saveLabel="Save number" onClose={onClose} onSave={save}>
      <p>
        <span className="block font-semibold">{sequence.name}</span>
        <span className="text-sm text-muted">{RECORDS[sequence.recordType].title}. Use this to carry on from a paper register.</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="For" htmlFor="next-period">
          <select
            id="next-period"
            className="field"
            value={index}
            onChange={(e) => {
              const chosen = Number(e.target.value);
              setIndex(chosen);
              setNumber(String(sequence.periods[chosen]!.next));
            }}
          >
            {sequence.periods.map((p, i) => (
              <option key={p.label} value={i}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Next number" htmlFor="next-number" hint={period.last ? `The last one given is ${period.last}.` : "None given yet."}>
          <input
            id="next-number"
            type="number"
            required
            min={period.last + 1}
            max={999999}
            className="field"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </Field>
      </div>
      <ReasonField value={reason} onChange={setReason} />
    </FormDialog>
  );
}

function CouncilCodeDialog({ code: current, onClose, onSaved }: DialogProps & { code: string }) {
  const { api } = useApp();
  const [code, setCode] = useState(current);
  const [reason, setReason] = useState("");
  return (
    <FormDialog title="Council code" saveLabel="Save code" onClose={onClose} onSave={async () => onSaved(await api.setCouncilCode(code.trim().toUpperCase(), reason))}>
      <Field label="Code" htmlFor="council-code" hint="2 to 8 letters. It goes where a pattern says [council].">
        <input
          id="council-code"
          className="field uppercase"
          required
          pattern="[A-Za-z]{2,8}"
          title="2 to 8 letters"
          maxLength={8}
          autoComplete="off"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <ReasonField value={reason} onChange={setReason} />
    </FormDialog>
  );
}
