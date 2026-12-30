// Attending a committee meeting. Members can read through the agenda and papers
// at any time; "Attend meeting" stays locked until ICT unlocks it at the start,
// and then a member ticks "present" and signs to open the items and resolutions.

import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { useApp, useUser } from "../app/AppContext";
import { Button, ConfirmDialog, Field } from "../components/ui";
import { useToast } from "../components/Toast";
import { formatDate } from "../lib/format";
import { errorText } from "../lib/useAsync";
import type { MeetingDetail, Signature } from "../types";

// Drawn signatures are lines of x, y, x, y... on this grid. The server checks the same limits.
const PAD = { width: 600, height: 200 };
const MIN_STEP = 3;
const MIN_POINTS = 5;
const MAX_POINTS = 4000;
const MAX_STROKES = 60;

const pointCount = (strokes: number[][]) => strokes.reduce((n, s) => n + s.length / 2, 0);

function pairs(stroke: number[]): string {
  return stroke.reduce((text, value, i) => text + (i === 0 ? "" : i % 2 ? "," : " ") + value, "");
}

function Ink({ strokes }: { strokes: number[][] }) {
  return strokes.map((s, i) => (
    <polyline key={i} points={pairs(s)} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
  ));
}

export function SignatureImage({ signature, name }: { signature: Signature; name: string }) {
  if (signature.typedName) return <span className="italic">{signature.typedName}</span>;
  return (
    <svg role="img" aria-label={`Signature of ${name}`} viewBox={`0 0 ${PAD.width} ${PAD.height}`} className="h-12 w-36 text-navy-900">
      <Ink strokes={signature.strokes} />
    </svg>
  );
}

function SignaturePad({ strokes, onChange }: { strokes: number[][]; onChange: (update: (current: number[][]) => number[][]) => void }) {
  const drawing = useRef<number | null>(null);

  const at = (e: PointerEvent<SVGSVGElement>): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = (value: number, size: number, max: number) => Math.min(max, Math.max(0, Math.round((value / size) * max)));
    return [scale(e.clientX - box.left, box.width, PAD.width), scale(e.clientY - box.top, box.height, PAD.height)];
  };
  const start = (e: PointerEvent<SVGSVGElement>) => {
    if (drawing.current !== null || strokes.length >= MAX_STROKES) return;
    drawing.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const point = at(e);
    onChange((all) => [...all, point]);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (drawing.current !== e.pointerId) return;
    const [x, y] = at(e);
    onChange((all) => {
      const last = all[all.length - 1];
      if (!last || pointCount(all) >= MAX_POINTS || last.length >= MAX_POINTS) return all;
      if (Math.hypot(x - last[last.length - 2]!, y - last[last.length - 1]!) < MIN_STEP) return all;
      return [...all.slice(0, -1), [...last, x, y]];
    });
  };
  const end = (e: PointerEvent<SVGSVGElement>) => {
    if (drawing.current === e.pointerId) drawing.current = null;
  };

  return (
    <svg
      role="img"
      aria-label="Signature box"
      viewBox={`0 0 ${PAD.width} ${PAD.height}`}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className="block w-full cursor-crosshair touch-none select-none rounded-lg border border-line bg-white text-navy-900"
    >
      <line x1={40} x2={PAD.width - 40} y1={155} y2={155} stroke="var(--color-line)" strokeWidth={2} />
      <Ink strokes={strokes} />
    </svg>
  );
}

const UNLOCK_CHECK_MS = 15_000;

/** While a member waits for ICT to unlock the meeting, look again every few seconds. */
export function useWaitForUnlock(waitingFor: string | null, onChange: (detail: MeetingDetail) => void) {
  const { api } = useApp();
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => {
    if (!waitingFor) return;
    let active = true;
    const timer = setInterval(() => {
      api.getMeeting(waitingFor).then(
        (detail) => {
          if (active && detail.access.stage !== "closed") changed.current(detail);
        },
        () => {}, // Offline for a moment: the next check tries again.
      );
    }, UNLOCK_CHECK_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [api, waitingFor]);
}

/** For staff: whether members can attend yet. ICT also gets the button that unlocks it. */
export function AttendanceLockCard({ detail, onChange }: { detail: MeetingDetail; onChange: (detail: MeetingDetail) => void }) {
  const { api, can } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { meeting, access } = detail;
  if (access.stage === "finished") return null;
  const open = access.stage === "open";
  const isIct = can("admin");

  const change = async (next: boolean) => {
    setBusy(true);
    try {
      onChange(await api.setAttendanceOpen(meeting.id, next));
      toast(next ? "Attend meeting is unlocked. Members can sign in now." : "Attend meeting is locked.");
      setConfirming(false);
    } catch (e) {
      toast(errorText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const starts = `${meeting.startTime} on ${formatDate(meeting.date)}`;
  const Icon = open ? LockKeyholeOpen : LockKeyhole;
  return (
    <section aria-label="Attend meeting" className="card mb-6 flex flex-wrap items-center gap-3 p-4">
      <Icon aria-hidden className="size-6 shrink-0 text-brand" />
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold text-navy-900">Attend meeting is {open ? "unlocked" : "locked"}</p>
        <p className="text-sm text-muted">
          {open
            ? "Members can tick present and sign to open the items and resolutions."
            : isIct
              ? access.canUnlock
                ? "The meeting time has come. Unlock it so that members can sign in."
                : `You can unlock it when the meeting starts, at ${starts}.`
              : `ICT unlocks it when the meeting starts, at ${starts}.`}
        </p>
      </div>
      {isIct &&
        (open ? (
          <Button onClick={() => setConfirming(true)} disabled={busy}>
            Lock again
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            onClick={() => change(true)}
            disabled={busy || !access.canUnlock}
            icon={<LockKeyholeOpen aria-hidden className="size-5" />}
          >
            Unlock Attend meeting
          </Button>
        ))}
      <ConfirmDialog
        open={confirming}
        title="Lock Attend meeting again?"
        confirmLabel="Lock again"
        busy={busy}
        onConfirm={() => change(false)}
        onCancel={() => setConfirming(false)}
        message="Members who have not signed yet will not be able to sign. Those who have signed stay signed in."
      />
    </section>
  );
}

export function SignInForm({ detail, onSigned }: { detail: MeetingDetail; onSigned: (detail: MeetingDetail) => void }) {
  const { api, council } = useApp();
  const user = useUser();
  const toast = useToast();
  const [present, setPresent] = useState(false);
  const [strokes, setStrokes] = useState<number[][]>([]);
  const [typing, setTyping] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [errors, setErrors] = useState<{ present?: string; signature?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {};
    if (!present) found.present = "Tick the box to say you are present.";
    if (typing ? typedName.trim().length < 2 : pointCount(strokes) < MIN_POINTS) found.signature = typing ? "Type your full name." : "Sign in the box.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const opened = await api.signIn(detail.meeting.id, typing ? { strokes: [], typedName: typedName.trim() } : { strokes, typedName: null });
      toast("You are signed in as present. The items and resolutions are open.");
      onSigned(opened);
    } catch (err) {
      toast(errorText(err), "error");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate aria-labelledby="sign-in-title" className="card mb-6 max-w-2xl p-5">
      <h2 id="sign-in-title" className="text-lg font-semibold text-navy-900">
        Attend meeting
      </h2>
      <p className="mt-1 text-muted">Tick present and sign to open the items and resolutions. Only members who are present can propose or second.</p>

      <label className="tap mt-4 flex cursor-pointer items-center gap-3 rounded-lg border border-line px-4 py-3 font-semibold">
        <input type="checkbox" className="size-6 shrink-0" checked={present} onChange={(e) => setPresent(e.target.checked)} />
        I, {user.name}, am present at this meeting
      </label>
      {errors.present && (
        <p role="alert" className="mt-1 text-sm font-medium text-danger-700">
          {errors.present}
        </p>
      )}

      <div className="mt-4">
        {typing ? (
          <Field label="Type your full name to sign" htmlFor="sign-name" error={errors.signature}>
            <input id="sign-name" className="field" autoComplete="name" maxLength={120} value={typedName} onChange={(e) => setTypedName(e.target.value)} />
          </Field>
        ) : (
          <>
            <p className="label">Your signature</p>
            <SignaturePad strokes={strokes} onChange={setStrokes} />
            {errors.signature ? (
              <p role="alert" className="mt-1 text-sm font-medium text-danger-700">
                {errors.signature}
              </p>
            ) : (
              <p className="hint">Sign with your finger, a pen or the mouse. Only you and the {council.head}’s office can see it.</p>
            )}
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="lg" disabled={busy}>
          {busy ? "Signing in…" : "Sign and open the meeting"}
        </Button>
        {!typing && (
          <Button size="lg" onClick={() => setStrokes([])} disabled={strokes.length === 0}>
            Clear
          </Button>
        )}
        <Button variant="ghost" size="lg" onClick={() => setTyping((t) => !t)}>
          {typing ? "Draw my signature instead" : "Type my name instead"}
        </Button>
      </div>
    </form>
  );
}
