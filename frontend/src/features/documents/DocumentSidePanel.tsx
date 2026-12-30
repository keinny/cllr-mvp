import { useEffect, useState } from "react";
import { Link } from "react-router";
import { History, NotebookPen } from "lucide-react";
import { useApp, useUser } from "../../app/AppContext";
import { Badge, StatusBadge } from "../../components/ui";
import { formatDateTime } from "../../lib/format";
import { loadNote, saveNote } from "../../lib/personal";
import type { AgendaItem, CouncilDocument } from "../../types";

/** Details, version history and private notes for the paper being read. */
export function DocumentSidePanel({ doc, agendaItem, linkFor }: { doc: CouncilDocument; agendaItem?: AgendaItem; linkFor: (doc: CouncilDocument) => string }) {
  const { api, council } = useApp();
  const user = useUser();
  const [versions, setVersions] = useState<CouncilDocument[]>([]);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    api.documentVersions(doc.id).then((v) => live && setVersions(v)).catch(() => live && setVersions([]));
    setNote(loadNote(user.id, doc.versionGroupId));
    setSaved(false);
    return () => {
      live = false;
    };
  }, [api, doc.id, doc.versionGroupId, user.id]);

  return (
    <div className="space-y-5 p-4">
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">About this paper</h2>
        <dl className="mt-2 space-y-2 text-[0.95rem]">
          <div>
            <dt className="text-sm text-muted">Category</dt>
            <dd>{doc.category}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Status</dt>
            <dd>
              <StatusBadge status={doc.status} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Uploaded</dt>
            <dd>
              {formatDateTime(doc.uploadedAt)} by {doc.uploadedBy}
            </dd>
          </div>
          {agendaItem && (
            <div>
              <dt className="text-sm text-muted">Supports agenda item</dt>
              <dd>
                <Link to={`/meetings/${agendaItem.meetingId}/agenda/${agendaItem.id}`} className="font-semibold text-navy-900 underline">
                  {agendaItem.number}. {agendaItem.title}
                </Link>
              </dd>
            </div>
          )}
          {doc.description && (
            <div>
              <dt className="text-sm text-muted">Note from the {council.head}</dt>
              <dd>{doc.description}</dd>
            </div>
          )}
        </dl>
      </section>

      {versions.length > 1 && (
        <section>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted">
            <History aria-hidden className="size-4" /> Version history
          </h2>
          <ul className="mt-2 space-y-1">
            {versions.map((v) => (
              <li key={v.id}>
                <Link
                  to={linkFor(v)}
                  aria-current={v.id === doc.id ? "true" : undefined}
                  className={`tap flex items-center justify-between gap-2 rounded-lg px-3 py-2 ${v.id === doc.id ? "bg-navy-50 font-semibold" : "hover:bg-navy-50"}`}
                >
                  <span>Version {v.version}</span>
                  {v.status === "Superseded" ? <Badge>Superseded</Badge> : <StatusBadge status={v.status} />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted">
          <NotebookPen aria-hidden className="size-4" /> My notes
        </h2>
        <label htmlFor="my-note" className="sr-only">
          My private notes on this paper
        </label>
        <textarea
          id="my-note"
          rows={5}
          className="field mt-2"
          value={note}
          maxLength={4000}
          placeholder="Private reading notes for this paper"
          onChange={(e) => {
            setNote(e.target.value);
            setSaved(false);
          }}
          onBlur={() => {
            saveNote(user.id, doc.versionGroupId, note);
            setSaved(true);
          }}
        />
        <p className="hint">{saved ? "Saved on this device." : "Notes are saved on this tablet only and are not shared."}</p>
      </section>
    </div>
  );
}
