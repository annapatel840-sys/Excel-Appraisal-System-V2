import { Component, useEffect, useState } from "react";

import { prefetchEmployeeFeedback } from "@/lib/employee-feedback";
import { AppraisalProvider } from "@/lib/appraisal-store";
import { BudgetProvider } from "@/lib/budget-store";
import { Dashboard } from "@/routes/index";
import { SheetPage } from "@/routes/sheet";
import { EmployeeMaster } from "@/pages/EmployeeMaster";
import { SettingsPage } from "@/pages/SettingsPage";
import { ExceptionalSheetPage } from "@/components/exceptional/ExceptionalSheetPage";
import { ExceptionalDetailPage } from "@/components/exceptional/ExceptionalDetailPage";
import {
  isExceptionalPath,
  screenForCycle,
  useExceptionalCycleRouting,
} from "@/components/exceptional/exceptional-routes";

//this might be remove later (detailscreen)
import { DetailScreenPage, prefetchDetailHistory } from "@/components/appraisal/DetailScreenPage";
import { AppShell } from "./components/appraisal/AppShell";
import { BudgetMasterPage } from "@/components/employee-master/BudgetMasterPage";
import { BudgetDistributionPage } from "@/components/employee-master/BudgetDistributionPage";
import BulkEditScreen from "@/components/appraisal/BulkEditScreen";
import { CatalystAuthGate, useCatalystUser } from "@/lib/catalyst-auth";
import { SettingsProvider } from "@/lib/settings-store";
import {
  AccessProvider,
  HR_TAB_SCREENS,
  NoAccessPage,
  PATH_SCREENS,
  useAccess,
} from "@/lib/access-store";
import {
  appraisalRosterSettled,
  prefetchAppraisalRoster,
} from "@/lib/employee-roster";
import { clearSignedInUserData } from "@/lib/roster-snapshot";
import { getViewAsSelected, roleLabelOf, useViewAs } from "@/lib/view-as-store";
import { getSelectedLocation } from "@/lib/location-store";
import { logScreenCrash, setErrorContext } from "@/lib/error-log";
import { useCurrentCycleName } from "@/lib/current-cycle";
import { getSelectedCycleType, useSelectedCycleType } from "@/lib/cycle-type-store";
import { useCurrencyConfig } from "@/lib/currency-format";
import { getSelectedEmpId } from "@/lib/selected-employee";
import { prefetchEligibilityEmployees } from "@/lib/employee-master-data";
import {
  prefetchDelegationRoster,
  scheduleDelegationPrefetch,
} from "@/lib/delegation-roster";

const TECH_ED_PATHS = [
  "/",
  "/sheet",
  "/detail-screen",
  "/exceptional-sheet",
  "/exceptional-detail",
  "/bulk-edit",
  "/budget-master",
  "/budget-distribution",
  "/settings",
  "/employee-master",
];

// Screens that show Appraisal Sheet data. Opening one of them starts the
// roster request as soon as sign-in is confirmed, instead of after the
// session, access rules and the screen itself have loaded.
const ROSTER_PATHS = [
  "/",
  "/sheet",
  "/detail-screen",
  "/exceptional-sheet",
  "/exceptional-detail",
  "/bulk-edit",
  "/budget-distribution",
];

// The roster depends on the selected location, which is only known once the
// session has loaded (saved / home location applied). Starting it earlier
// fetched the full "All" roster and then the location roster again.
function prefetchRosterForCurrentScreen(session) {
  if (ROSTER_PATHS.includes(window.location.pathname)) {
    prefetchAppraisalRoster({
      viewAs: getViewAsSelected(),
      location: getSelectedLocation(),
      cycleType: getSelectedCycleType(),
      cacheScope: session?.email || session?.id || "current-session",
    });
  }
}

function prefetchForCurrentScreen() {
  if (["/detail-screen", "/exceptional-detail"].includes(window.location.pathname)) {
    // Start independent right-panel requests at sign-in, in parallel with
    // the Appraisal Sheet roster request and before access/screen rendering.
    prefetchEmployeeFeedback();
    prefetchDetailHistory(getSelectedEmpId()).catch(() => {});
  }
  if (
    window.location.pathname === "/employee-master" &&
    ["eligibility", "change-mismatch"].includes(
      new URLSearchParams(window.location.search).get("tab") || "",
    )
  ) {
    prefetchEligibilityEmployees();
  }
  // Landing straight on the Delegation tab: start its roster request now.
  if (
    window.location.pathname === "/employee-master" &&
    new URLSearchParams(window.location.search).get("tab") === "delegation"
  ) {
    prefetchDelegationRoster();
  }
}

// A crash in one screen shows a message instead of blanking the whole app.
// It is keyed by path, so navigating to another screen clears the error.
class ScreenErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Screen crashed:", error, info?.componentStack);
    logScreenCrash(error, info?.componentStack);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-5 text-sm shadow-sm">
          <p className="font-semibold text-red-700">
            This screen failed to load.
          </p>
          <p className="mt-2 break-words text-muted-foreground">
            {String(this.state.error?.message || this.state.error)}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-[#173b63] px-3 py-1.5 text-xs font-medium text-white"
            >
              Reload
            </button>
            <a
              href="/"
              className="rounded-md border px-3 py-1.5 text-xs font-medium"
            >
              Go to Dashboard
            </a>
          </div>
        </div>
      </div>
    );
  }
}

const FIRST_SCREEN_PATHS = [
  ["dashboard", "/"],
  ["appraisalSheet", "/sheet"],
  ["detailScreen", "/detail-screen"],
  ["budgetDistribution", "/budget-distribution"],
];

// With access rules (/me ok): the path to show, or null when nothing is allowed.
function accessAllowedPath(
  path,
  access,
  isTechEd = false,
  isCompManagerPreview = false,
) {
  const hrTabs = Object.keys(HR_TAB_SCREENS).filter((tab) =>
    access.canScreen(HR_TAB_SCREENS[tab]),
  );
  if (isTechEd && path === "/employee-master") {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (requestedTab === "delegation" && access.canScreen("delegation"))
      return path + "?tab=delegation";
    // Delegation is None for this login: fall through to the first allowed screen.
    const firstAllowed = FIRST_SCREEN_PATHS.find(([key]) => access.canScreen(key));
    return firstAllowed ? firstAllowed[1] : null;
  }
  // A Tech-ED previewing Comp Manager must be able to open the scoped
  // Comp Manager Budget Distribution page even if the Tech-ED role's screen
  // matrix does not separately expose that preview-only navigation item.
  if (isCompManagerPreview && path === "/budget-distribution") return path;
  // Other Tech-ED routes continue to follow the existing access rules.
  if (isTechEd && path !== "/budget-distribution" && TECH_ED_PATHS.includes(path))
    return path;
  const allowed =
    path === "/bulk-edit"
      ? access.canScreen("bulkEditScreen")
      : path === "/employee-master"
        ? hrTabs.length > 0
        : path === "/exceptional-sheet"
            ? access.canScreen("appraisalSheet")
            : path === "/exceptional-detail"
              ? access.canScreen("detailScreen")
              : access.canScreen(PATH_SCREENS[path] || "dashboard");
  if (allowed) return path;
  const first = FIRST_SCREEN_PATHS.find(([key]) => access.canScreen(key));
  if (first) return first[1];
  if (hrTabs.length) return `/employee-master?tab=${hrTabs[0]}`;
  return null;
}

// Rendered inside <CatalystAuthGate> so useCatalystUser() sees the signed-in user.
function AppRoutes() {
  // Currency type + display format of the selected location (Location Master). Screens are
  // re-created when it changes so every amount is drawn again in the new format.
  const currency = useCurrencyConfig();
  const [path, setPath] = useState(window.location.pathname);
  const user = useCatalystUser();
  const access = useAccess();
  const { effectiveId, actualId } = useViewAs();
  const role = String(access.role || user?.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  const isCompManagerPreview =
    effectiveId === "compmanager" && actualId === "teched";
  // Access rules replace the hard-coded Tech-ED restriction only when /me answered.
  const targetPath = access.ok
    ? accessAllowedPath(path, access, isTechEd, isCompManagerPreview)
    : isTechEd && !TECH_ED_PATHS.includes(path)
      ? "/"
      : path;
  const effectivePath = targetPath === null ? path : targetPath.split("?")[0];
  const [selectedCycleType] = useSelectedCycleType();

  // Error Screen: who/what the app was showing when an error is reported.
  const errorCycleName = useCurrentCycleName();
  useEffect(() => {
    setErrorContext({ viewAs: roleLabelOf(effectiveId), cycle: errorCycleName });
  }, [effectiveId, errorCycleName]);

  // Exceptional cycle selected -> Exceptional Appraisal Sheet / Detailed Screen
  // (components/exceptional); any other cycle type -> the Annual screens.
  useExceptionalCycleRouting(effectivePath, selectedCycleType);

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname);
    };

    window.addEventListener("popstate", onPopState);
    // useExceptionalCycleRouting (above) runs its first effect before this
    // listener exists. On a refresh of /sheet or /detail-screen while
    // Exceptional is the saved Cycle Type it already moved the URL to the
    // Exceptional screen; without this catch-up the screen stayed on
    // "Loading Exceptional cycle…" for good.
    onPopState();

    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // Warm the Delegation roster for users who can open it, whichever screen
  // they landed on (same idea as the Appraisal Sheet's early roster request).
  useEffect(() => {
    if (access.loading) return;
    const canOpenDelegation = access.ok
      ? access.canScreen("delegation") || isTechEd
      : role.includes("hr") || isTechEd;
    if (canOpenDelegation) scheduleDelegationPrefetch(appraisalRosterSettled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access.loading, access.ok]);

  // Detailed Screen prefetches Feedback & Rating in onSignedIn, alongside
  // the roster request, so the panel is ready as soon as the screen renders.

  useEffect(() => {
    if (access.loading || targetPath === null) return;
    if (effectivePath !== path) {
      window.history.replaceState({}, "", targetPath);
      setPath(effectivePath);
    }
  }, [access.loading, targetPath, effectivePath, path]);

  if (access.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (access.denied) {
    return <NoAccessPage message={access.error} />;
  }

  if (access.ok && targetPath === null) {
    return (
      <NoAccessPage message="You do not have access to any screen. Contact HR if you think this is wrong." />
    );
  }

  // Hold the screen while the route and the Cycle Type catch up with each other.
  const exceptionalSelected = selectedCycleType === "Exceptional";
  if (
    (isExceptionalPath(effectivePath) && !exceptionalSelected) ||
    (exceptionalSelected && !isExceptionalPath(effectivePath) && screenForCycle(effectivePath, true))
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Loading Exceptional cycle…
      </div>
    );
  }

  let page;

  if (effectivePath === "/exceptional-sheet") {
    page = <ExceptionalSheetPage />;
  } else if (effectivePath === "/exceptional-detail") {
    page = <ExceptionalDetailPage />;
  } else if (effectivePath === "/sheet") {
    page = <SheetPage />;
  } else if (effectivePath === "/employee-master") {
    page = <EmployeeMaster />;
  } else if (effectivePath === "/detail-screen") {
    page = (
      <AppShell>
        <DetailScreenPage />
      </AppShell>
    );
  } else if (effectivePath === "/budget-master") {
    page = (
      <AppShell>
        <BudgetMasterPage />
      </AppShell>
    );
  } else if (effectivePath === "/budget-distribution") {
    page = (
      <AppShell>
        <BudgetDistributionPage />
      </AppShell>
    );
  } else if (effectivePath === "/bulk-edit") {
    page = (
      <AppShell>
        <BulkEditScreen />
      </AppShell>
    );
  } else if (effectivePath === "/settings") {
    page = <SettingsPage />;
  } else {
    page = <Dashboard />;
  }

  return (
    <SettingsProvider>
      <AppraisalProvider>
        <BudgetProvider>
          <ScreenErrorBoundary key={`${effectivePath}|${currency.code}|${currency.format}`}>{page}</ScreenErrorBoundary>
        </BudgetProvider>
      </AppraisalProvider>
    </SettingsProvider>
  );
}

export default function App() {
  return (
    <CatalystAuthGate
      onSignedIn={prefetchForCurrentScreen}
      onSessionReady={prefetchRosterForCurrentScreen}
      onSignOut={clearSignedInUserData}
    >
      <AccessProvider>
        <AppRoutes />
      </AccessProvider>
    </CatalystAuthGate>
  );
}