import { useEffect, useState, type ComponentType } from "react";
import type { PageId, State } from "./types";
import { ConfirmHost, MobileNav, Sidebar, Skeleton, Toasts, useHashRoute, type NavItem } from "./ui";
import { StoreProvider, useStore, type Mode } from "./state/store";
import { ApiError, api, type Me } from "./api/client";
import { loadState } from "./api/sync";
import { createSampleState } from "./data/sample";
import { SignIn } from "./pages/SignIn";
import { Sprig } from "./components/art";
import { TopBar } from "./components/TopBar";
import { NotificationCenter, useNotifications } from "./components/NotificationCenter";
import { PanelHost } from "./components/forms";
import { Overview } from "./pages/Overview";
import { Medication } from "./pages/Medication";
import { Appointments } from "./pages/Appointments";
import { Circle } from "./pages/Circle";
import { Activity } from "./pages/Activity";
import { Settings } from "./pages/Settings";
import { Summary } from "./pages/Summary";

const NAV: NavItem<PageId>[] = [
  { id: "overview", label: "Overview", short: "Today", icon: "home" },
  { id: "medication", label: "Medication", short: "Meds", icon: "pill" },
  { id: "appointments", label: "Appointments", short: "Visits", icon: "calendar" },
  { id: "circle", label: "Care Circle", short: "Circle", icon: "people" },
  { id: "activity", label: "Activity History", short: "History", icon: "history" },
  { id: "preferences", label: "Settings", short: "Settings", icon: "sliders", desktopOnly: true },
];

const PAGES: Record<PageId, ComponentType> = {
  overview: Overview,
  medication: Medication,
  appointments: Appointments,
  circle: Circle,
  activity: Activity,
  preferences: Settings,
  summary: Summary,
};

/** Pages reachable by address but not listed in the navigation. */
const ROUTES: PageId[] = [...NAV.map((n) => n.id), "summary"];

function Shell() {
  const [page] = useHashRoute(ROUTES);
  const [bellOpen, setBellOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toasts, dismissToast, confirm, askConfirm } = useStore();
  const unread = useNotifications().filter((n) => !n.read).length;

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 650);
    return () => clearTimeout(t);
  }, []);

  const Page = PAGES[page];
  return (
    <div className="app">
      <button type="button" className="skip" onClick={() => document.getElementById("main-content")?.focus()}>
        Skip to content
      </button>
      <Sidebar
        items={NAV}
        page={page}
        brand={
          <>
            <Sprig className="brand__sprig" />
            <span className="brand__name">Everwell</span>
          </>
        }
        tagline={
          <>
            A little care,
            <br />
            every day.
          </>
        }
      />
      <div className="app__col">
        <TopBar onBell={() => setBellOpen(true)} unread={unread} />
        <main id="main-content" className="main" tabIndex={-1}>
          {loading ? (
            <Skeleton label="Loading today's care" />
          ) : (
            <div key={page} className="enter">
              <Page />
            </div>
          )}
        </main>
      </div>
      <MobileNav items={NAV} page={page} />
      <NotificationCenter open={bellOpen} onClose={() => setBellOpen(false)} />
      <PanelHost />
      <ConfirmHost request={confirm} onClose={() => askConfirm(null)} />
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

type Boot =
  | { stage: "checking" }
  | { stage: "signin"; offline: boolean }
  | { stage: "ready"; mode: Mode; state: State };

/**
 * Start-up: if a session cookie is valid, load the circle from the API ("live").
 * Otherwise show sign-in, which also offers the sample family ("demo").
 */
export function App() {
  const [boot, setBoot] = useState<Boot>({ stage: "checking" });

  const enterLive = async (me: Me) => {
    const circle = me.circles[0];
    if (!circle) {
      setBoot({ stage: "signin", offline: false });
      return;
    }
    setBoot({ stage: "ready", mode: "live", state: await loadState(circle.id) });
  };

  useEffect(() => {
    api<Me>("GET", "/auth/me")
      .then(enterLive)
      .catch((err: ApiError) => setBoot({ stage: "signin", offline: err.status === 0 || err.status >= 500 }));
  }, []);

  const signOut = async () => {
    await api("POST", "/auth/logout").catch(() => undefined);
    setBoot({ stage: "signin", offline: false });
  };

  if (boot.stage === "checking") return <Skeleton label="Opening Everwell" />;
  if (boot.stage === "signin")
    return (
      <SignIn
        offline={boot.offline}
        onSignedIn={(me) => enterLive(me).catch(() => setBoot({ stage: "signin", offline: true }))}
        onDemo={() => setBoot({ stage: "ready", mode: "demo", state: createSampleState() })}
      />
    );
  return (
    <StoreProvider key={boot.mode + (boot.state.circleId ?? "")} initial={boot.state} mode={boot.mode} onSignOut={signOut}>
      <Shell />
    </StoreProvider>
  );
}
