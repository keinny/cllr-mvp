// Shows one paper. PDFs use the browser's own PDF viewer in an iframe (no PDF.js
// worker to configure, so nothing breaks in Vite/Netlify builds). Files a browser
// cannot show inline (Word, Excel, PowerPoint) get a clear card with a download.

import { useEffect, useState } from "react";
import { Download, ExternalLink, ZoomIn } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { Button, ErrorBlock, FILE_KIND_LABEL, FileIcon, Skeleton } from "../../components/ui";
import { formatBytes } from "../../lib/format";
import type { CouncilDocument } from "../../types";

// PDF "open parameters" understood by Chrome, Edge, Safari and Firefox viewers.
type Zoom = "view=FitH" | "zoom=100" | "zoom=150";
const ZOOMS: { id: Zoom; label: string }[] = [
  { id: "view=FitH", label: "Fit width" },
  { id: "zoom=100", label: "100%" },
  { id: "zoom=150", label: "150%" },
];

export function useFileUrls(doc: CouncilDocument | undefined) {
  const { api } = useApp();
  const [urls, setUrls] = useState<{ view: string | null; download: string | null; loading: boolean }>({ view: null, download: null, loading: true });

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    const created: string[] = [];
    setUrls({ view: null, download: null, loading: true });
    Promise.all([api.fileUrl(doc, true), api.fileUrl(doc, false)])
      .then(([view, download]) => {
        [view, download].forEach((u) => u?.startsWith("blob:") && created.push(u));
        if (!cancelled) setUrls({ view, download, loading: false });
      })
      .catch(() => !cancelled && setUrls({ view: null, download: null, loading: false }));
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [api, doc]);

  return urls;
}

export function DocumentActions({ doc, viewUrl, downloadUrl }: { doc: CouncilDocument; viewUrl: string | null; downloadUrl: string | null }) {
  return (
    <>
      {viewUrl && (doc.fileKind === "pdf" || doc.fileKind === "image") && (
        <a
          href={viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tap inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 font-semibold text-navy-900 hover:bg-navy-50"
        >
          <ExternalLink aria-hidden className="size-5" />
          <span className="hidden sm:inline">Open in new tab</span>
          <span className="sr-only sm:hidden">Open in new tab</span>
        </a>
      )}
      {downloadUrl && (
        <a
          href={downloadUrl}
          download={doc.fileName}
          className="tap inline-flex items-center gap-2 rounded-lg bg-navy-900 px-3 py-2 font-semibold text-white hover:bg-navy-800"
        >
          <Download aria-hidden className="size-5" />
          <span>Download</span>
        </a>
      )}
    </>
  );
}

export function DocumentViewer({ doc }: { doc: CouncilDocument }) {
  const { view, download, loading } = useFileUrls(doc);
  const [zoom, setZoom] = useState<Zoom>("view=FitH");

  if (loading) return <Skeleton className="h-full min-h-[60vh] w-full" />;
  if (!view || !download) {
    return (
      <ErrorBlock message="This file is not available on this device. In demo mode, uploaded files are kept only in the browser that uploaded them." />
    );
  }

  if (doc.fileKind === "pdf") {
    return (
      <div className="flex h-full min-h-[60vh] flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2">
          <ZoomIn aria-hidden className="size-5 text-muted" />
          <span className="sr-only">Zoom</span>
          {ZOOMS.map((z) => (
            <Button key={z.id} variant={zoom === z.id ? "primary" : "secondary"} onClick={() => setZoom(z.id)} aria-pressed={zoom === z.id} className="px-3">
              {z.label}
            </Button>
          ))}
          <span className="ml-auto hidden text-sm text-muted md:inline">You can also pinch to zoom, or use the viewer's own controls.</span>
        </div>
        {/* key forces a reload so the zoom hint is applied */}
        <iframe key={`${doc.id}-${zoom}`} src={`${view}#${zoom}`} title={doc.title} className="w-full flex-1 bg-navy-50" style={{ minHeight: "60vh" }} />
        <p className="border-t border-line bg-white px-3 py-2 text-sm text-muted">
          Paper not showing? Some tablets cannot display PDFs inside a page.{" "}
          <a href={view} target="_blank" rel="noopener noreferrer" className="font-semibold text-navy-900 underline">
            Open it in a new tab
          </a>{" "}
          or{" "}
          <a href={download} download={doc.fileName} className="font-semibold text-navy-900 underline">
            download it
          </a>
          .
        </p>
      </div>
    );
  }

  if (doc.fileKind === "image") {
    return (
      <div className="flex h-full min-h-[60vh] items-center justify-center overflow-auto bg-navy-50 p-4">
        <img src={view} alt={doc.title} className="max-h-full max-w-full rounded-lg shadow" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[50vh] items-center justify-center bg-navy-50 p-6">
      <div className="card max-w-md p-6 text-center">
        <span className="mx-auto mb-3 flex size-16 items-center justify-center rounded-2xl bg-info-50 text-info-700">
          <FileIcon kind={doc.fileKind} className="size-9" />
        </span>
        <h2 className="text-lg font-bold text-navy-900">{FILE_KIND_LABEL[doc.fileKind]}</h2>
        <p className="mt-1 text-muted">
          This {FILE_KIND_LABEL[doc.fileKind].toLowerCase()} cannot be shown inside CouncilConnect. Download it to open it in{" "}
          {doc.fileKind === "docx" ? "Word" : doc.fileKind === "xlsx" ? "Excel" : "PowerPoint"} or a compatible app on your tablet.
        </p>
        {doc.fileKind === "docx" && (
          <p className="mt-2 text-sm text-muted">This is an editable Word source. The official version for reading is normally the PDF.</p>
        )}
        <p className="mt-2 text-sm text-muted">
          {doc.fileName} · {formatBytes(doc.sizeBytes)}
        </p>
        <a
          href={download}
          download={doc.fileName}
          className="tap mt-4 inline-flex items-center gap-2 rounded-lg bg-navy-900 px-5 py-3 font-semibold text-white hover:bg-navy-800"
        >
          <Download aria-hidden className="size-5" /> Download / Open
        </a>
      </div>
    </div>
  );
}
