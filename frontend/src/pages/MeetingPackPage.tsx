// The distraction-free meeting pack reader: agenda outline on the left, the
// paper in the middle, details and notes on the right, previous/next at the top.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, Info, ListOrdered, X } from "lucide-react";
import { useApp, useUser } from "../app/AppContext";
import { Button, EmptyState, ErrorBlock, FileIcon, LoadingBlock, StatusBadge } from "../components/ui";
import { DocumentActions, DocumentViewer, useFileUrls } from "../features/documents/DocumentViewer";
import { DocumentSidePanel } from "../features/documents/DocumentSidePanel";
import { FreshnessBadge } from "../features/shared";
import { markRead } from "../lib/personal";
import { useAsync } from "../lib/useAsync";
import type { AgendaItem, CouncilDocument } from "../types";

const GENERAL_ORDER = ["Meeting notice", "Agenda", "Previous minutes"];

/** Papers in reading order: notice and agenda first, then by agenda item. */
export function packOrder(agenda: AgendaItem[], documents: CouncilDocument[]): CouncilDocument[] {
  const current = documents.filter((d) => d.status !== "Superseded");
  const itemNumber = new Map(agenda.map((a) => [a.id, a.number]));
  const rank = (d: CouncilDocument) => {
    if (!d.agendaItemId || !itemNumber.has(d.agendaItemId)) {
      const g = GENERAL_ORDER.indexOf(d.category);
      return g === -1 ? GENERAL_ORDER.length : g;
    }
    return 100 + itemNumber.get(d.agendaItemId)!;
  };
  return [...current].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

export function MeetingPackPage() {
  const { meetingId = "" } = useParams();
  const { api, council } = useApp();
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const state = useAsync(() => api.getMeeting(meetingId), [api, meetingId]);

  const ordered = useMemo(() => (state.data ? packOrder(state.data.agenda, state.data.documents) : []), [state.data]);
  const requested = params.get("doc");
  const doc = state.data?.documents.find((d) => d.id === requested) ?? ordered[0];
  const index = doc ? ordered.findIndex((d) => d.id === doc.id) : -1;
  const urls = useFileUrls(doc);

  useEffect(() => {
    if (doc) markRead(user.id, doc.id);
    setOutlineOpen(false);
    setDetailsOpen(false);
  }, [doc, user.id]);

  useEffect(() => {
    document.title = `${doc?.title ?? "Meeting pack"} · CouncilConnect`;
  }, [doc]);

  const go = (d: CouncilDocument | undefined) => d && setParams({ doc: d.id });
  const linkFor = (d: CouncilDocument) => `/meetings/${meetingId}/pack?doc=${d.id}`;

  if (state.loading) {
    return (
      <div className="p-6">
        <LoadingBlock rows={6} />
      </div>
    );
  }
  if (state.error || !state.data) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <ErrorBlock message={state.error === "Not found." ? "This meeting does not exist or is not yet published." : (state.error ?? "")} onRetry={state.reload} />
        <Link to="/meetings" className="mt-4 inline-block font-semibold text-navy-900 underline">
          Back to meetings
        </Link>
      </div>
    );
  }

  const { meeting, agenda } = state.data;
  const agendaItem = doc?.agendaItemId ? agenda.find((a) => a.id === doc.agendaItemId) : undefined;
  const general = ordered.filter((d) => !d.agendaItemId || !agenda.some((a) => a.id === d.agendaItemId));

  const outline = (
    <nav aria-label="Meeting pack contents" className="p-3">
      {general.length > 0 && (
        <>
          <p className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Meeting papers</p>
          <ul className="space-y-1">
            {general.map((d) => (
              <OutlineDoc key={d.id} doc={d} active={d.id === doc?.id} to={linkFor(d)} meetingDate={meeting.date} />
            ))}
          </ul>
        </>
      )}
      <p className="px-2 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted">Agenda</p>
      <ol className="space-y-2">
        {agenda.map((item) => {
          const papers = ordered.filter((d) => d.agendaItemId === item.id);
          return (
            <li key={item.id}>
              <div className="flex items-start gap-2 px-2 py-1">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">{item.number}</span>
                <span className="text-[0.95rem] font-semibold leading-snug text-ink">{item.title}</span>
              </div>
              {item.status !== "Published" && (
                <div className="ml-10">
                  <StatusBadge status={item.status} />
                </div>
              )}
              {papers.length > 0 ? (
                <ul className="ml-6 mt-1 space-y-1">
                  {papers.map((d) => (
                    <OutlineDoc key={d.id} doc={d} active={d.id === doc?.id} to={linkFor(d)} meetingDate={meeting.date} />
                  ))}
                </ul>
              ) : (
                <p className="ml-10 text-sm text-muted">No papers</p>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );

  return (
    <div className="flex h-dvh flex-col bg-canvas">
      {/* Top bar */}
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-2 py-2 sm:px-4">
        <Link
          to={`/meetings/${meeting.id}?tab=agenda`}
          className="tap inline-flex items-center gap-1.5 rounded-lg px-2 font-semibold text-navy-900 hover:bg-navy-50"
        >
          <ArrowLeft aria-hidden className="size-5" /> <span className="hidden sm:inline">Back to meeting</span>
          <span className="sr-only sm:hidden">Back to meeting</span>
        </Link>
        <Button variant="secondary" className="lg:hidden" onClick={() => setOutlineOpen(true)} icon={<ListOrdered aria-hidden className="size-5" />}>
          Contents
        </Button>
        <div className="order-last w-full min-w-0 px-2 xl:order-none xl:w-auto xl:flex-1">
          <p className="truncate text-sm text-muted">
            {meeting.title} · {meeting.reference}
          </p>
          <p className="truncate font-bold text-navy-900">{doc?.title ?? "No papers yet"}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => go(ordered[index - 1])} disabled={index <= 0} icon={<ChevronLeft aria-hidden className="size-5" />} aria-label="Previous paper">
            <span className="hidden md:inline">Previous</span>
          </Button>
          <span className="hidden text-sm text-muted sm:inline">{index >= 0 ? `${index + 1} of ${ordered.length}` : ""}</span>
          <Button onClick={() => go(ordered[index + 1])} disabled={index < 0 || index >= ordered.length - 1} aria-label="Next paper">
            <span className="hidden md:inline">Next</span>
            <ChevronRight aria-hidden className="size-5" />
          </Button>
          {doc && <DocumentActions doc={doc} viewUrl={urls.view} downloadUrl={urls.download} />}
          {doc && (
            <Button className="xl:hidden" onClick={() => setDetailsOpen(true)} icon={<Info aria-hidden className="size-5" />} aria-label="Details and notes" />
          )}
        </div>
      </header>

      {doc && index === -1 && (
        <div className="border-b border-line bg-warn-50 px-4 py-2 text-[0.95rem] text-warn-800">
          You are viewing version {doc.version}, which has been {doc.status.toLowerCase()}.{" "}
          {(() => {
            const latest = ordered.find((d) => d.versionGroupId === doc.versionGroupId);
            return latest ? (
              <Link to={linkFor(latest)} className="font-semibold underline">
                Open the current version
              </Link>
            ) : null;
          })()}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-80 shrink-0 overflow-y-auto border-r border-line bg-white lg:block">{outline}</aside>
        <main className="min-w-0 flex-1 overflow-auto">
          {doc ? (
            <DocumentViewer doc={doc} />
          ) : (
            <div className="p-6">
              <EmptyState title="No papers have been published for this meeting yet">The {council.head} will publish papers before the meeting.</EmptyState>
            </div>
          )}
        </main>
        {doc && (
          <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-line bg-white xl:block">
            <DocumentSidePanel doc={doc} agendaItem={agendaItem} linkFor={linkFor} />
          </aside>
        )}
      </div>

      {outlineOpen && (
        <Drawer side="left" title="Meeting pack contents" onClose={() => setOutlineOpen(false)}>
          {outline}
        </Drawer>
      )}
      {detailsOpen && doc && (
        <Drawer side="right" title="Details and notes" onClose={() => setDetailsOpen(false)}>
          <DocumentSidePanel doc={doc} agendaItem={agendaItem} linkFor={linkFor} />
        </Drawer>
      )}
    </div>
  );
}

function OutlineDoc({ doc, active, to, meetingDate }: { doc: CouncilDocument; active: boolean; to: string; meetingDate: string }) {
  return (
    <li>
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={`tap flex items-start gap-2 rounded-lg px-2 py-2 text-[0.95rem] ${active ? "bg-navy-900 text-white" : "text-ink hover:bg-navy-50"}`}
      >
        <FileIcon kind={doc.fileKind} className="mt-0.5 size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug">{doc.title}</span>
          <span className="mt-1 flex flex-wrap gap-1">
            <FreshnessBadge doc={doc} meetingDate={meetingDate} />
            {doc.version > 1 && !active && <span className="text-xs text-muted">v{doc.version}</span>}
            {doc.status !== "Published" && <StatusBadge status={doc.status} />}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Drawer({ side, title, onClose, children }: { side: "left" | "right"; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-navy-950/45" onClick={onClose} />
      <div className={`absolute inset-y-0 ${side === "left" ? "left-0" : "right-0"} flex w-[22rem] max-w-[90%] flex-col bg-white shadow-xl`}>
        <div className="flex items-center justify-between border-b border-line px-4 py-2">
          <p className="font-semibold text-navy-900">{title}</p>
          <Button variant="ghost" aria-label="Close" onClick={onClose} icon={<X className="size-5" />} />
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
