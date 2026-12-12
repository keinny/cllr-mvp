import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  CalendarDays,
  FolderKanban,
  Gavel,
  Home,
  Landmark,
  LogOut,
  Menu,
  Search,
  Settings2,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { ROLE_LABELS, useApp, useUser } from "../app/AppContext";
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const mainRef = useRef<HTMLElement>(null);

  // Close the drawer and move focus to the page on navigation (helps screen readers).
  useEffect(() => {
    setDrawerOpen(false);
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
              isActive ? "bg-white text-navy-900" : "text-white/85 hover:bg-white/10 hover:text-white"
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
              isActive ? "bg-white text-navy-900" : "text-white/75 hover:bg-white/10 hover:text-white"
            }`
          }
        >
          <Settings2 aria-hidden className="size-5" /> System overview
        </NavLink>
      )}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 px-4 py-4">
      <span className="flex size-10 items-center justify-center rounded-lg bg-white/10">
        <Landmark aria-hidden className="size-6 text-white" />
      </span>
      <div className="leading-tight">
        <p className="font-bold text-white">CouncilConnect</p>
        <p className="text-xs text-white/70">Mwamba Municipal Council</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" className="sr-only z-50 rounded bg-white px-4 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>

      {/* Desktop / tablet-landscape sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy-900 lg:flex">
        {brand}
        {nav}
        <p className="px-4 pb-4 text-xs text-white/55">Demonstration MVP · sample data only</p>
      </aside>

      {/* Drawer for tablet portrait and phones */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-navy-950/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-navy-900 shadow-xl">
            <div className="flex items-center justify-between pr-2">
              {brand}
              <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="tap flex items-center justify-center rounded-lg text-white hover:bg-white/10">
                <X className="size-6" />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        {api.mode === "mock" && (
          <div className="bg-warn-50 px-4 py-1.5 text-center text-sm text-warn-800">
            Demo mode: data is stored only in this browser. Role checks here are for demonstration; the FastAPI server enforces them in a real deployment.
          </div>
        )}
        <div className="flex items-center gap-2 px-3 py-2 sm:px-5">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            className="tap flex items-center justify-center rounded-lg text-navy-900 hover:bg-navy-50 lg:hidden"
          >
            <Menu className="size-6" />
          </button>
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
                  <p className="text-sm text-muted">{user.title}</p>
                </div>
                {user.councillorId && (
                  <Link role="menuitem" to="/profile" onClick={() => setMenuOpen(false)} className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 hover:bg-navy-50">
                    <UserRound aria-hidden className="size-5" /> My profile
                  </Link>
                )}
                <button role="menuitem" type="button" onClick={onSignOut} className="tap mt-1 flex w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-navy-50">
                  <LogOut aria-hidden className="size-5" /> Sign out or switch role
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 outline-none sm:px-6 lg:px-8 lg:pb-6">
        <Outlet />
      </main>

      {/* Phone and tablet-portrait bar: the main sections always one tap away. */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgba(15,41,66,0.06)] lg:hidden"
      >
        <ul className="mx-auto flex max-w-xl">
          {NAV.filter((n) => !n.roles || can(...n.roles)).map((n) => (
            <li key={n.to} className="min-w-0 flex-1">
              <NavLink
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[0.8rem] font-semibold ${
                    isActive ? "text-navy-900" : "text-muted hover:text-navy-900"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`flex h-8 w-14 items-center justify-center rounded-full ${isActive ? "bg-navy-100" : ""}`}>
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
