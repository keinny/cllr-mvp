// Agenda item detail, stand-alone document page, search results and not-found.

import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft, CalendarDays, FileText, Gavel, ListOrdered, Search } from "lucide-react";
import { useApp, useUser } from "../app/AppContext";
import { ButtonLink, EmptyState, ErrorBlock, LoadingBlock, PageHeader, StatusBadge } from "../components/ui";
import { DocumentActions, DocumentViewer, useFileUrls } from "../features/documents/DocumentViewer";
import { DocumentSidePanel } from "../features/documents/DocumentSidePanel";
import { DocumentRow, ResolutionRow } from "../features/shared";
import { formatDate } from "../lib/format";
import { markRead } from "../lib/personal";
import { useAsync } from "../lib/useAsync";
import { useEffect } from "react";
import type { SearchHit } from "../types";

export function AgendaItemPage() {
  const { meetingId = "", itemId = "" } = useParams();
  const { api, council } = useApp();
  const state = useAsync(async () => {
    const detail = await api.getMeeting(meetingId);
    const item = detail.agenda.find((a) => a.id === itemId);
    // Related decisions may come from earlier meetings, so fetch them individually.
    const related = item ? await Promise.all(item.relatedResolutionIds.map((id) => api.getResolution(id).catch(() => null))) : [];
    return { detail, item, related: related.filter((r) => r !== null) };
  }, [api, meetingId, itemId]);

  if (state.loading) return <LoadingBlock rows={4} />;
  if (state.error || !state.data?.item) {
    return <ErrorBlock message={state.error ?? "This agenda item could not be found."} onRetry={state.reload} />;
  }
  const { detail, item, related } = state.data;
  const papers = detail.documents.filter((d) => d.agendaItemId === item.id && d.status !== "Superseded");
  return (
    <>
      <PageHeader
        title={`Item ${item.number}: ${item.title}`}
        crumbs={[
          { label: "Meetings & Archive", to: "/meetings" },
          { label: detail.meeting.reference, to: `/meetings/${detail.meeting.id}?tab=agenda` },
          { label: `Item ${item.number}` },
        ]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status} /> {council.words(item.department)}
            {item.presenter && <> · Presenter: {item.presenter}</>}
          </span>
        }
        actions={
          <ButtonLink to={`/meetings/${detail.meeting.id}?tab=agenda`} icon={<ListOrdered aria-hidden className="size-5" />}>
            Full agenda
          </ButtonLink>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-3 lg:col-span-2">
          <div className="card p-5">
            <h2 className="mb-1 font-bold text-navy-900">Description</h2>
            <p>{item.description || "No description provided."}</p>
          </div>
          <h2 className="font-bold text-navy-900">Supporting papers</h2>
          {papers.length ? (
            papers.map((d) => <DocumentRow key={d.id} doc={d} to={`/meetings/${detail.meeting.id}/pack?doc=${d.id}`} meetingDate={detail.meeting.date} />)
          ) : (
            <EmptyState icon={<FileText />} title="No papers for this item" />
          )}
        </section>
        <section className="space-y-3">
          <h2 className="font-bold text-navy-900">Related decisions</h2>
          {related.length ? (
            related.map((r) => <ResolutionRow key={r.id} res={r} />)
          ) : (
            <EmptyState icon={<Gavel />} title="No related resolutions" />
          )}
        </section>
      </div>
    </>
  );
}

/** A paper opened outside a meeting pack, e.g. from Budgets or search. */
export function DocumentPage() {
  const { documentId = "" } = useParams();
  const { api } = useApp();
  const user = useUser();
  const state = useAsync(() => api.getDocument(documentId), [api, documentId]);
  const urls = useFileUrls(state.data);

  useEffect(() => {
    if (state.data) markRead(user.id, state.data.id);
  }, [state.data, user.id]);

  if (state.loading) return <LoadingBlock rows={4} />;
  if (state.error || !state.data) return <ErrorBlock message={state.error === "Not found." ? "This paper does not exist or is not published." : (state.error ?? "")} />;
  const doc = state.data;
  return (
    <>
      <PageHeader
        title={doc.title}
        crumbs={[{ label: "Home", to: "/" }, { label: doc.category }]}
        actions={
          <>
            {doc.meetingId && (
              <ButtonLink to={`/meetings/${doc.meetingId}/pack?doc=${doc.id}`} icon={<CalendarDays aria-hidden className="size-5" />}>
                Open in meeting pack
              </ButtonLink>
            )}
            <DocumentActions doc={doc} viewUrl={urls.view} downloadUrl={urls.download} />
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className="card h-[75vh] overflow-hidden">
          <DocumentViewer doc={doc} />
        </div>
        <aside className="card">
          <DocumentSidePanel doc={doc} linkFor={(d) => `/documents/${d.id}`} />
        </aside>
      </div>
    </>
  );
}

const KIND_LABEL: Record<SearchHit["kind"], string> = {
  meeting: "Meeting",
  document: "Paper",
  agenda: "Agenda item",
  resolution: "Resolution",
};

function hitLink(hit: SearchHit): string {
  switch (hit.kind) {
    case "meeting":
      return `/meetings/${hit.id}`;
    case "document":
      return hit.meetingId ? `/meetings/${hit.meetingId}/pack?doc=${hit.id}` : `/documents/${hit.id}`;
    case "agenda":
      return `/meetings/${hit.meetingId}/agenda/${hit.id}`;
    case "resolution":
      return `/resolutions/${hit.id}`;
  }
}

export function SearchPage() {
  const { api } = useApp();
  const [params] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const state = useAsync(() => (q.length >= 2 ? api.search(q) : Promise.resolve([])), [api, q]);
  return (
    <>
      <PageHeader
        title={q ? `Search results for “${q}”` : "Search"}
        crumbs={[{ label: "Home", to: "/" }, { label: "Search" }]}
        description="Searches meeting titles, paper titles and categories, departments, agenda items and resolution wording. It does not search the text inside PDF files."
      />
      {q.length < 2 && <EmptyState icon={<Search />} title="Type at least two letters in the search box above" />}
      {state.loading && q.length >= 2 && <LoadingBlock rows={4} />}
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {state.data && q.length >= 2 && state.data.length === 0 && (
        <EmptyState icon={<Search />} title="No matches">
          Try a shorter word, such as “budget”, “roads” or “minutes”.
        </EmptyState>
      )}
      {state.data && state.data.length > 0 && (
        <ul className="space-y-2">
          {state.data.map((hit) => (
            <li key={`${hit.kind}-${hit.id}`}>
              <Link to={hitLink(hit)} className="card flex flex-col gap-1 p-4 hover:border-brand sm:flex-row sm:items-center sm:gap-3">
                <span className="shrink-0 text-sm sm:w-28 font-semibold text-muted">{KIND_LABEL[hit.kind]}</span>
                <span className="min-w-0 sm:flex-1">
                  <span className="block font-semibold text-navy-900">{hit.title}</span>
                  <span className="block text-sm text-muted">{hit.subtitle}</span>
                </span>
                {hit.date && <span className="text-sm text-muted">{formatDate(hit.date)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      action={
        <ButtonLink to="/" variant="primary" icon={<ArrowLeft aria-hidden className="size-5" />}>
          Back to Home
        </ButtonLink>
      }
    >
      The page may have moved, or the link may be incomplete.
    </EmptyState>
  );
}
