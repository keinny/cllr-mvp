// Three-step document upload: 1) where it belongs, 2) the file, 3) details and publish.

import { useEffect, useRef, useState, type DragEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { CheckCircle2, FileUp, Info, UploadCloud } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { Button, ErrorBlock, Field, FileIcon, FILE_KIND_LABEL, LoadingBlock, Notice, PageHeader } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { ACCEPT_ATTRIBUTE, checkFile } from "../../lib/files";
import { formatBytes, formatDate } from "../../lib/format";
import { errorText, useAsync } from "../../lib/useAsync";
import { MAX_UPLOAD_MB } from "../../services";
import { DOCUMENT_CATEGORIES, type CouncilDocument, type DocumentCategory, type FileKind, type UploadInput } from "../../types";

type Step = 1 | 2 | 3;
const STEPS = ["Meeting", "File", "Details"];

/** What a committee clerk uploads; the server refuses anything else. */
export const CLERK_CATEGORIES: DocumentCategory[] = ["Draft minutes", "Confirmed minutes", "Committee report"];

export function UploadPage({ area }: { area: "/desk" | "/clerk" }) {
  const clerk = area === "/clerk";
  const categories = clerk ? CLERK_CATEGORIES : DOCUMENT_CATEGORIES;
  const { api, council } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const replacesId = params.get("replaces");

  const [step, setStep] = useState<Step>(1);
  const [meetingId, setMeetingId] = useState(params.get("meetingId") ?? "");
  const [itemId, setItemId] = useState(params.get("itemId") ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<FileKind | null>(null);
  const [fileError, setFileError] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>(clerk ? "Draft minutes" : "Departmental report");
  const [status, setStatus] = useState<UploadInput["status"]>("Draft");
  const [description, setDescription] = useState("");
  const [titleError, setTitleError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const meetings = useAsync(async () => (await api.listMeetings()).filter((m) => !clerk || m.type === "Committee Meeting"), [api, clerk]);
  const detail = useAsync(() => (meetingId ? api.getMeeting(meetingId) : Promise.resolve(null)), [api, meetingId]);
  const replacing = useAsync<CouncilDocument | null>(() => (replacesId ? api.getDocument(replacesId) : Promise.resolve(null)), [api, replacesId]);

  // A new version keeps the title, category, meeting and agenda item of the paper it replaces.
  useEffect(() => {
    const prev = replacing.data;
    if (!prev) return;
    setTitle(prev.title);
    setCategory(prev.category);
    if (prev.meetingId) setMeetingId(prev.meetingId);
    setItemId(prev.agendaItemId ?? "");
    setStatus("Published");
    setStep(2);
  }, [replacing.data]);

  const choose = async (picked: File | undefined) => {
    if (!picked) return;
    setFileError("");
    const check = await checkFile(picked, MAX_UPLOAD_MB);
    if (!check.ok) {
      setFile(null);
      setKind(null);
      setFileError(check.message ?? "This file cannot be used.");
      return;
    }
    setFile(picked);
    setKind(check.kind);
    if (!title) setTitle(picked.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
    if (check.kind === "docx" && status === "Published") setStatus("Draft");
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void choose(e.dataTransfer.files[0]);
  };

  const submit = async () => {
    if (!file) return;
    if (!title.trim()) {
      setTitleError("Enter a clear title, as councillors will see it.");
      return;
    }
    setProgress(0);
    try {
      const doc = await api.uploadDocument(
        { file, title: title.trim(), category, status, meetingId: meetingId || null, agendaItemId: itemId || null, description, replacesId },
        setProgress,
      );
      toast(
        status === "Published"
          ? `"${doc.title}" is published${doc.version > 1 ? ` as version ${doc.version}` : ""}.`
          : `"${doc.title}" is saved as ${status.toLowerCase()}. Councillors cannot see it yet.`,
      );
      navigate(meetingId ? `${area}/meetings/${meetingId}?tab=papers` : area);
    } catch (e) {
      setProgress(null);
      toast(errorText(e), "error");
    }
  };

  if (meetings.loading || replacing.loading) return <LoadingBlock rows={3} />;
  if (meetings.error) return <ErrorBlock message={meetings.error} onRetry={meetings.reload} />;
  const meeting = meetings.data?.find((m) => m.id === meetingId);

  return (
    <>
      <PageHeader
        title={replacing.data ? `Upload a new version of "${replacing.data.title}"` : clerk ? "Upload minutes" : "Upload document"}
        crumbs={[
          { label: clerk ? "Committee Clerk" : `${council.head}’s Desk`, to: area },
          ...(meeting ? [{ label: meeting.reference, to: `${area}/meetings/${meeting.id}?tab=papers` }] : []),
          { label: "Upload" },
        ]}
      />

      <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((label, i) => {
          const n = (i + 1) as Step;
          const done = n < step;
          return (
            <li
              key={label}
              aria-current={n === step ? "step" : undefined}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${n === step ? "border-navy-900 bg-white" : "border-line bg-navy-50"}`}
            >
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${done || n === step ? "bg-navy-900 text-white" : "bg-white text-muted"}`}>
                {done ? <CheckCircle2 aria-hidden className="size-4" /> : n}
              </span>
              <span className="truncate font-semibold">{label}</span>
            </li>
          );
        })}
      </ol>

      <div className="card max-w-3xl p-5 sm:p-6">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-navy-900">Which meeting is this for?</h2>
            <Field label="Meeting" htmlFor="up-meeting">
              <select
                id="up-meeting"
                className="field"
                value={meetingId}
                onChange={(e) => {
                  setMeetingId(e.target.value);
                  setItemId("");
                }}
              >
                <option value="">Choose a meeting…</option>
                {meetings.data?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatDate(m.date)}: {m.title} ({m.status})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Agenda item" htmlFor="up-item" hint="Optional. Leave blank for general papers such as the notice or the agenda itself.">
              <select id="up-item" className="field" value={itemId} onChange={(e) => setItemId(e.target.value)} disabled={!meetingId || detail.loading}>
                <option value="">General meeting paper</option>
                {detail.data?.agenda.map((a) => (
                  <option key={a.id} value={a.id}>
                    Item {a.number}: {a.title}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex justify-end">
              <Button variant="primary" size="lg" disabled={!meetingId} onClick={() => setStep(2)}>
                Next: choose file
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-navy-900">Choose the file</h2>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center ${dragging ? "border-navy-700 bg-navy-50" : "border-line"}`}
            >
              <UploadCloud aria-hidden className="mb-2 size-10 text-navy-700" />
              <p className="font-semibold">Drag the file here, or</p>
              <Button variant="primary" className="mt-3" onClick={() => input.current?.click()} icon={<FileUp aria-hidden className="size-5" />}>
                Browse files
              </Button>
              <input
                ref={input}
                type="file"
                accept={ACCEPT_ATTRIBUTE}
                className="sr-only"
                aria-label="Choose a file to upload"
                onChange={(e) => void choose(e.target.files?.[0])}
              />
              <p className="mt-3 text-sm text-muted">PDF (preferred for publishing), Word .docx, Excel .xlsx, PowerPoint .pptx, PNG or JPG · up to {MAX_UPLOAD_MB} MB</p>
            </div>
            {fileError && (
              <p role="alert" className="rounded-lg bg-danger-50 p-3 font-medium text-danger-700">
                {fileError}
              </p>
            )}
            {file && kind && (
              <div className="flex items-center gap-3 rounded-lg border border-line p-3">
                <FileIcon kind={kind} className="size-7 text-navy-700" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{file.name}</p>
                  <p className="text-sm text-muted">
                    {FILE_KIND_LABEL[kind]} · {formatBytes(file.size)}
                  </p>
                </div>
                <CheckCircle2 aria-label="File accepted" className="size-6 text-ok-700" />
              </div>
            )}
            {kind === "docx" && (
              <Notice tone="amber" title="Tip: publish a PDF for councillors">
                Word files cannot be shown inside CouncilConnect, so councillors would have to download it. CouncilConnect does not convert Word to PDF. In Word,
                choose <strong>File → Save As → PDF</strong> and upload that PDF for publishing. You can still keep this Word file as the editable source.
              </Notice>
            )}
            <div className="flex justify-between">
              <Button size="lg" onClick={() => setStep(1)} disabled={Boolean(replacing.data)}>
                Back
              </Button>
              <Button variant="primary" size="lg" disabled={!file} onClick={() => setStep(3)}>
                Next: details
              </Button>
            </div>
          </div>
        )}

        {step === 3 && file && kind && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-navy-900">Describe and publish</h2>
            <Field label="Title" htmlFor="up-title" error={titleError} hint={`As councillors will see it, e.g. ${clerk ? "Minutes of the Audit Committee, 26 November 2026" : "Engineering Services Quarterly Report"}`}>
              <input
                id="up-title"
                className="field"
                maxLength={200}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleError("");
                }}
              />
            </Field>
            <Field label="Category" htmlFor="up-category">
              <select id="up-category" className="field" value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)} disabled={Boolean(replacing.data)}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Note for readers" htmlFor="up-desc" hint="Optional, e.g. Revised: corrected the table on page 2.">
              <textarea id="up-desc" className="field" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <fieldset>
              <legend className="label">Status</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ["Draft", `Only the ${council.head}’s office can see it.`],
                    ["Awaiting review", "Ready for checking; still hidden."],
                    ["Published", "Councillors can read it now."],
                  ] as const
                ).map(([value, help]) => (
                  <label key={value} className={`tap flex cursor-pointer gap-2 rounded-lg border p-3 ${status === value ? "border-navy-900 bg-navy-50" : "border-line"}`}>
                    <input type="radio" name="up-status" className="mt-1 size-5" checked={status === value} onChange={() => setStatus(value)} />
                    <span>
                      <span className="block font-semibold">{value}</span>
                      <span className="block text-sm text-muted">{help}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {replacing.data && (
              <Notice>
                <Info aria-hidden className="mr-1 inline size-4" />
                This will become version {replacing.data.version + 1}. When published, version {replacing.data.version} is marked as superseded and stays visible in
                the version history.
              </Notice>
            )}
            {kind === "docx" && status === "Published" && (
              <Notice tone="amber">You are publishing a Word file. Councillors will need to download it to read it. A PDF is recommended.</Notice>
            )}
            <div className="rounded-lg bg-navy-50 p-4 text-[0.95rem]">
              <p className="font-semibold">Summary</p>
              <p>
                {file.name} → {meeting?.title ?? "No meeting"}
                {itemId && detail.data ? `, item ${detail.data.agenda.find((a) => a.id === itemId)?.number}` : ""}, as <strong>{status}</strong>.
              </p>
            </div>
            {progress !== null && (
              <div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-navy-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                  <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-sm text-muted">Uploading… {progress}%</p>
              </div>
            )}
            <div className="flex justify-between">
              <Button size="lg" onClick={() => setStep(2)} disabled={progress !== null}>
                Back
              </Button>
              <Button variant="primary" size="lg" onClick={submit} disabled={progress !== null}>
                {status === "Published" ? "Upload and publish" : "Upload"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
