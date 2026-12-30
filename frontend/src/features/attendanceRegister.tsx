// The attendance register: who attended a meeting, with the contact details on
// their accounts. The server gives it to the Secretary and Administrator only.

import { ErrorBlock, LoadingBlock } from "../components/ui";
import { useApp } from "../app/AppContext";
import { formatDateTime, seatLabel } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import type { MeetingDetail } from "../types";
import { SignatureImage } from "./signIn";

const COLUMNS = ["Name", "Ward", "Phone number", "Email", "Signature"];
const CELL = "block py-0.5 lg:table-cell lg:px-4 lg:py-3 lg:align-middle";
const NOT_ON_FILE = <span className="text-muted">Not on file</span>;

export function AttendanceRegister({ detail }: { detail: MeetingDetail }) {
  const { api, council } = useApp();
  // Load again when attendance changes on this page.
  const state = useAsync(() => api.attendanceRegister(detail.meeting.id), [api, detail.meeting.id, detail.attendance]);
  if (state.error) return <ErrorBlock message={state.error} onRetry={state.reload} />;
  if (!state.data) return <LoadingBlock rows={3} />;
  const entries = state.data;

  return (
    <section aria-labelledby="register-title" className="card">
      <div className="border-b border-line p-4">
        <h2 id="register-title" className="text-lg font-semibold text-navy-900">
          Attendance register ({entries.length})
        </h2>
        <p className="text-sm text-muted">
          Contact details come from each councillor's account. Only the {council.head} and the ICT Officer can see this list.
        </p>
      </div>
      {entries.length === 0 ? (
        <p className="p-4 text-muted">Nobody is marked present yet. Names appear here as members sign in or the {council.head} marks them present.</p>
      ) : (
        <table className="block w-full text-left lg:table">
          <thead className="hidden border-b border-line bg-navy-50 text-sm text-muted lg:table-header-group">
            <tr>
              {COLUMNS.map((c) => (
                <th key={c} scope="col" className="px-4 py-3 font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block divide-y divide-line lg:table-row-group">
            {entries.map((e) => (
              <tr key={e.councillorId} className="block px-4 py-3 lg:table-row">
                <td className={`${CELL} font-medium`}>{e.name}</td>
                <td className={`${CELL} text-muted`}>{seatLabel(e)}</td>
                <td className={`${CELL} whitespace-nowrap`}>
                  {e.phone ? (
                    <a href={`tel:${e.phone.replace(/\s/g, "")}`} className="text-brand hover:underline">
                      {e.phone}
                    </a>
                  ) : (
                    NOT_ON_FILE
                  )}
                </td>
                <td className={`${CELL} break-words`}>
                  {e.email ? (
                    <a href={`mailto:${e.email}`} className="text-brand hover:underline">
                      {e.email}
                    </a>
                  ) : (
                    NOT_ON_FILE
                  )}
                </td>
                <td className={CELL}>
                  {e.signature && <SignatureImage signature={e.signature} name={e.name} />}
                  <span className="block text-sm text-muted">{e.signedAt ? formatDateTime(e.signedAt) : `Marked present by the ${council.head}`}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
