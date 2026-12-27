import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { CalendarDays, FolderKanban, Gavel, Home, KeyRound, LogOut, Search, Settings2, UserRound, Users, Wallet } from "lucide-react";
import { ROLE_LABELS, useApp, useUser } from "../app/AppContext";
import { APP_NAME, COUNCIL_NAME, CouncilEmblem } from "../components/brand";
import { Button } from "../components/ui";
import type { Role } from "../types";

interface NavItem {
  to: string;
  label: string;
  /** Shorter label for the phone bar at the bottom of the screen. */
  short: string;
  icon: typeof Home;
  roles?: Role[];
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: "/", label: "Home", short: "Home", icon: Home, end: true },
  { to: "/meetings", label: "Meetings & Archive", short: "Meetings", icon: CalendarDays },
  { to: "/resolutions", label: "Resolutions", short: "Resolutions", icon: Gavel },
  { to: "/budgets", label: "Budgets", short: "Budgets", icon: Wallet },
  { to: "/desk", label: "Secretary Desk", short: "Desk", icon: FolderKanban, roles: ["secretary", "admin"] },
  { to: "/profile", label: "My profile", short: "Profile", icon: UserRound, roles: ["councillor"] },
];

export function AppShell() {
  const { api, signOut, can } = useApp();
  const user = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const mainRef = useRef<HTMLElement>(null);

  // Close the user menu and move focus to the page on navigation (helps screen readers).
  useEffect(() => {
    setMenuOpen(false);
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (term.length >= 2) navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  const onSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const nav = (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-1 p-3">
      {NAV.filter((n) => !n.roles || can(...n.roles)).map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          className={({ isActive }) =>
            `tap flex items-center gap-3 rounded-lg px-3 py-2.5 font-semibold transition-colors ${
              isActive ? "bg-brand text-white" : "text-white/85 hover:bg-white/10 hover:text-white"
            }`
          }
        >
          <n.icon aria-hidden className="size-5 shrink-0" />
          <span>{n.label}</span>
        </NavLink>
      ))}
      {can("admin") && (
        <NavLink
          to="/admin"
          className={({ isActive }) =>
            `tap mt-auto flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${
              isActive ? "bg-brand text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
            }`
          }
        >
          <Settings2 aria-hidden className="size-5" /> System overview
        </NavLink>
      )}
    </nav>
  );

  const brand = (
    <Link to="/" className="flex items-center gap-3 border-b border-white/15 px-4 py-4 text-white">
      <CouncilEmblem className="size-12" />
      <span className="leading-tight">
        <span className="block font-heading font-semibold">{COUNCIL_NAME}</span>
        <span className="mt-0.5 block text-sm text-white/75">{APP_NAME}</span>
      </span>
    </Link>
  );

  return (
    <div className="min-h-dvh side:pl-64">
      <a href="#main" className="sr-only z-50 rounded bg-white px-4 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>

      {/* Sidebar: computers only. Phones and tablets use the bottom bar. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy-900 side:flex">
        {brand}
        {nav}
        <p className="px-4 pb-4 text-xs text-white/70">Demonstration · sample data only</p>
      </aside>

      <header className="sticky top-0 z-20 border-b border-line bg-white">
        {api.mode === "mock" && (
          <div className="border-b border-line bg-navy-50 px-4 py-1 text-center text-sm text-muted">
            Demonstration with sample data. Changes are saved only in this browser.
          </div>
        )}
        <div className="flex items-center gap-2 px-3 py-2 sm:px-5 md:gap-4">
          <Link to="/" aria-label={`${COUNCIL_NAME}, ${APP_NAME} home`} className="tap flex shrink-0 items-center gap-3 rounded-lg text-navy-900 side:hidden">
            <CouncilEmblem className="size-11" />
            <span className="hidden leading-tight md:block">
              <span className="block font-heading font-semibold">{COUNCIL_NAME}</span>
              <span className="block text-sm text-muted">{APP_NAME}</span>
            </span>
          </Link>
          <form role="search" onSubmit={onSearch} className="relative min-w-0 flex-1 sm:max-w-lg">
            <label htmlFor="global-search" className="sr-only">
              Search meetings, papers, agenda items and resolutions
            </label>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
            <input
              id="global-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search meetings, papers, resolutions…"
              className="field pl-10"
              minLength={2}
            />
          </form>
          <div className="relative ml-auto">
            <Button
              variant="ghost"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              icon={<UserRound aria-hidden className="size-5" />}
              className="max-w-[16rem]"
            >
              <span className="hidden truncate text-left sm:block">
                <span className="block truncate text-sm leading-tight">{user.name}</span>
                <span className="block truncate text-xs font-normal leading-tight text-muted">{ROLE_LABELS[user.role]}</span>
              </span>
            </Button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 z-30 mt-1 w-64 rounded-xl border border-line bg-white p-2 shadow-lg">
                <div className="border-b border-line px-3 pb-2">
                  <p className="font-semibold">{user.name}</p>
                  <p className="text-sm text-muted">{user.title || ROLE_LABELS[user.role]}</p>
                </div>
                {user.councillorId && (
                  <Link
                    role="menuitem"
                    to="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 hover:bg-navy-50"
                  >
                    <UserRound aria-hidden className="size-5" /> My profile
                  </Link>
                )}
                {can("admin") && (
                  <Link
                    role="menuitem"
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 hover:bg-navy-50"
                  >
                    <Settings2 aria-hidden className="size-5" /> System overview
                  </Link>
                )}
                {api.accounts && can("admin") && (
                  <Link
                    role="menuitem"
                    to="/admin/accounts"
                    onClick={() => setMenuOpen(false)}
                    className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 hover:bg-navy-50"
                  >
                    <Users aria-hidden className="size-5" /> Accounts
                  </Link>
                )}
                {user.email && (
                  <Link
                    role="menuitem"
                    to="/password"
                    onClick={() => setMenuOpen(false)}
                    className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 hover:bg-navy-50"
                  >
                    <KeyRound aria-hidden className="size-5" /> Change password
                  </Link>
                )}
                <button
                  role="menuitem"
                  type="button"
                  onClick={onSignOut}
                  className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-navy-50"
                >
                  <LogOut aria-hidden className="size-5" /> {user.email ? "Sign out" : "Sign out or switch role"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 outline-none sm:px-6 lg:px-8 side:pb-6">
        <Outlet />
      </main>

      {/* Phones and tablets: the main sections always one tap away. */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] side:hidden">
        <ul className="mx-auto flex max-w-xl">
          {NAV.filter((n) => !n.roles || can(...n.roles)).map((n) => (
            <li key={n.to} className="min-w-0 flex-1">
              <NavLink
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs font-semibold sm:text-[0.8rem] ${
                    isActive ? "text-navy-700" : "text-muted hover:text-navy-900"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`flex h-8 w-14 items-center justify-center rounded-lg ${isActive ? "bg-navy-100" : ""}`}>
                      <n.icon aria-hidden className="size-6" />
                    </span>
                    <span className="max-w-full truncate">{n.short}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
