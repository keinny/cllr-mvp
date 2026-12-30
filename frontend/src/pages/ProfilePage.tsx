// A councillor's profile: committees, motions proposed and seconded, and the
// decisions of meetings they attended. /profile is the signed-in councillor's
// own page; /councillors/:id shows any councillor.

import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ChevronRight, Gavel, Hand, MapPin, TabletSmartphone, ThumbsUp, UserRound, UsersRound } from "lucide-react";
import { useApp, useUser } from "../app/AppContext";
import { ButtonLink, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "../components/ui";
import { EquipmentDetails } from "../features/equipment";
import { ResolutionStatusBadges } from "../features/shared";
import { formatDate, seatLabel } from "../lib/format";
import { useAsync } from "../lib/useAsync";
import type { Resolution } from "../types";

export function ProfilePage() {
  const { councillorId } = useParams();
  const user = useUser();
  const id = councillorId ?? user.councillorId;
  if (!id) {
    return (
      <EmptyState icon={<UserRound />} title="Only councillors have a profile" action={<ButtonLink to="/resolutions">See resolutions</ButtonLink>}>
        Open a resolution and tap the proposer or seconder to see that councillor.
      </EmptyState>
    );
  }
  return <Profile key={id} id={id} own={id === user.councillorId} />;
}

function Profile({ id, own }: { id: string; own: boolean }) {
  const { api } = useApp();
  const state = useAsync(() => api.councillorProfile(id), [api, id]);

  if (state.loading && !state.data) return <LoadingBlock rows={5} />;
  if (state.error || !state.data) return <ErrorBlock message={state.error ?? ""} onRetry={state.reload} />;
  const { councillor, equipment, proposed, seconded, decisions } = state.data;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={councillor.name} crumbs={[{ label: "Home", to: "/" }, { label: own ? "My profile" : "Councillor" }]} />
      <p className="-mt-3 mb-5 flex items-center gap-2 text-lg text-muted">
        <MapPin aria-hidden className="size-5 shrink-0" />
        <span>
          {seatLabel(councillor)}
          {councillor.prCategory && ` · ${councillor.prCategory}`}
        </span>
      </p>

      <nav aria-label="On this page" className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
        <Count href="#proposed" n={proposed.length} label="Proposed" />
        <Count href="#seconded" n={seconded.length} label="Seconded" />
        <Count href="#decisions" n={decisions.length} label="Resolutions" />
      </nav>

      <div className="space-y-8">
        <section aria-labelledby="committees">
          <Heading id="committees" icon={<UsersRound />}>
            {own ? "My committees" : "Committees"}
          </Heading>
          {councillor.committees.length ? (
            <ul className="space-y-2">
              {councillor.committees.map((c) => (
                <li key={c.name}>
                  <Link
                    to={`/meetings?committee=${encodeURIComponent(c.name)}`}
                    className="card flex min-h-16 items-center gap-3 p-4 transition hover:border-brand active:bg-navy-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-semibold text-navy-900">{c.name}</span>
                      <span className="block text-base text-muted">{c.role} · See meetings</span>
                    </span>
                    <ChevronRight aria-hidden className="size-6 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <None>Not on a committee.</None>
          )}
        </section>

        {equipment && (
          <section aria-labelledby="equipment">
            <Heading id="equipment" icon={<TabletSmartphone />}>
              {own ? "Council equipment I have" : "Council equipment"}
            </Heading>
            {equipment.length ? (
              <ul className="card divide-y divide-line">
                {equipment.map((e) => (
                  <li key={e.id} className="p-4">
                    <EquipmentDetails item={e} />
                  </li>
                ))}
              </ul>
            ) : (
              <None>No council equipment.</None>
            )}
          </section>
        )}

        <ResolutionSection id="proposed" icon={<Hand />} title={own ? "Motions I proposed" : "Motions proposed"} items={proposed} none="No motions proposed yet." />
        <ResolutionSection id="seconded" icon={<ThumbsUp />} title={own ? "Motions I seconded" : "Motions seconded"} items={seconded} none="No motions seconded yet." />
        <ResolutionSection
          id="decisions"
          icon={<Gavel />}
          title="Council resolutions"
          text={own ? "Made in meetings you attended." : "Made in meetings this councillor attended."}
          items={decisions}
          none="No resolutions yet."
        />
      </div>
    </div>
  );
}

function Count({ href, n, label }: { href: string; n: number; label: string }) {
  return (
    <a href={href} className="card flex min-h-20 flex-col items-center justify-center p-2 text-center hover:border-brand active:bg-navy-50">
      <span className="text-2xl font-bold text-navy-900">{n}</span>
      <span className="text-sm font-semibold text-muted sm:text-base">{label}</span>
    </a>
  );
}

function Heading({ id, icon, children }: { id: string; icon: ReactNode; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-3 flex scroll-mt-40 items-center gap-2 text-xl font-bold text-navy-900 [&_svg]:size-6">
      <span aria-hidden>{icon}</span> {children}
    </h2>
  );
}

function None({ children }: { children: ReactNode }) {
  return <p className="card p-4 text-lg text-muted">{children}</p>;
}

function ResolutionSection({ id, icon, title, text, items, none }: { id: string; icon: ReactNode; title: string; text?: string; items: Resolution[]; none: string }) {
  return (
    <section aria-labelledby={id}>
      <Heading id={id} icon={icon}>
        {title}
      </Heading>
      {text && <p className="-mt-2 mb-3 text-base text-muted">{text}</p>}
      {items.length ? (
        <ul className="space-y-2">
          {items.map((r) => (
            <li key={r.id}>
              <Link to={`/resolutions/${r.id}`} className="card flex min-h-16 items-center gap-3 p-4 transition hover:border-brand active:bg-navy-50">
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold leading-snug text-navy-900">{r.subject}</span>
                  <span className="mb-1.5 block text-base text-muted">{r.dateAdopted ? formatDate(r.dateAdopted) : "Not yet adopted"}</span>
                  <ResolutionStatusBadges res={r} />
                </span>
                <ChevronRight aria-hidden className="size-6 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <None>{none}</None>
      )}
    </section>
  );
}
