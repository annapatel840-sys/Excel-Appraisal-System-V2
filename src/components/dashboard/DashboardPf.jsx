import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useViewAs } from "@/lib/view-as-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useSelectedLocation } from "@/lib/location-store";
import { useCurrentCycleInfo } from "@/lib/current-cycle";
import { useBudget } from "@/lib/budget-store";
import { allocationFor, cycleKeyOf, num, storedPercentage } from "@/lib/dashboard-overview";
import { toPfPeople } from "@/lib/dashboard-people";
import { createDashSettingsSaver, hydrateDashSettings } from "@/lib/dash-settings-api";
import { useCompareCyclesLoaded, usePreviousCycleData } from "@/lib/overview-compare";
import { useScopedRows } from "./useScopedRows";
import { mountPf } from "./pf/mountPf";

import "./pf/pf.css";

/* The "Dashboard" tab, replaced by the approved Home mock (v125, "Review checks").
   The mock's markup, styles and script live in ./pf (see pf/README.md) and run
   inside this one container, so nothing leaks into the other screens.

   The people are the real Appraisal rows (same scope as the other Dashboard tabs:
   Active + Eligible, selected location, signed-in / "View as" login). Previous
   cycles come from each person's own history; a cycle with no record counts as 0.
   When there are no real rows for the location, the screen says so (no sample people).

   Opening is instant: the current cycle is already in the Appraisal store, so the screen is built
   from it straight away. Previous cycles are read in the background (they usually already started
   while Overview was open) and swapped in without rebuilding the screen, so nothing jumps and no
   loading message is shown. */

const SHELL = `
<div id="tip"></div>
<select id="viewAs" hidden aria-hidden="true"></select><span id="roleBadge" hidden></span>
<div class="gutter" id="gut"><div class="pane main"><div class="body" id="home"></div></div>
  <aside class="rp" id="side" hidden aria-label="Right panel">
    <div class="rp-grip" id="rpGrip" title="Drag to resize"></div>
    <div class="rp-head"><div class="rp-who" id="rpWho"></div><button class="rp-ic" id="rpExpand" type="button" title="Expand">⤢</button><button class="rp-ic" id="sideX" type="button" title="Close" aria-label="Close panel">✕</button></div>
    <div class="rp-tabs" id="rpTabs"></div>
    <div class="rp-body" id="rpBody"></div>
  </aside>
</div>
<button class="flap" id="panelBtn" type="button" aria-label="Open panel">Quick check ›</button>
<div class="toast" id="toast"></div>`;

const ROLE_LABEL = { hr: "HR", teched: "Tech ED", compmanager: "Comp Manager" };

/* The budget % for the guideline, from the Budget Master: the % typed for the organisation, for each Tech ED
   (Budget Distribution) and for each Comp Manager. Where no % was typed, the allocation as a % of the base pay
   of the people it covers. Keys are the same labels the people carry (cm / te). */
function budgetPercents(rows, budgetCtx) {
  const label = (v) => String(v ?? "").trim() || "Unassigned";
  const groups = (field) => {
    const by = new Map();
    (rows || []).forEach((r) => {
      const k = label(r[field]);
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(r);
    });
    return by;
  };
  const one = (level, field) => {
    const out = {};
    groups(field).forEach((list, k) => {
      if (k === "Unassigned") return;
      const al = allocationFor(level, k, budgetCtx);
      const bs = list.reduce((sum, r) => sum + num(r.currentAnnualBasePay), 0);
      const v = storedPercentage(level, k, budgetCtx) ?? (al > 0 && bs > 0 ? (al / bs) * 100 : null);
      if (v !== null && Number.isFinite(v)) out[k] = v;
    });
    return out;
  };
  return { org: storedPercentage("org", "", budgetCtx), te: one("te", "appraiserTechED"), cm: one("cm", "compManager") };
}

function DashboardPfInner() {
  const host = useRef(null);
  const api = useRef(null);
  const { effectiveId } = useViewAs();
  const { rows, loading: rowsLoading, showingSaved } = useScopedRows();
  const [selectedLocation] = useSelectedLocation();
  const user = useCatalystUser();
  // The signed-in login (not the "View as" role): Dashboard settings are saved per location and per login.
  const login = String(user?.email_id || user?.email || "").trim().toLowerCase();
  const { name: cycleName, info: cycleInfo, loaded: cycleLoaded } = useCurrentCycleInfo();
  const { cycles: compareCycles, loaded: cyclesLoaded } = useCompareCyclesLoaded();
  // Earlier cycles are always read in the background: flags such as "Hike below own past", "Total reward
  // reduced", the promotion gap and last year's target need them, and used to show 0 until Compare was ticked.
  const [, setCompareOn] = useState(false);
  const prev = usePreviousCycleData(rows, true);
  const budgetCtx = useBudget();
  const budget = useMemo(() => budgetPercents(rows, budgetCtx), [rows, budgetCtx]);
  const locKey = String(selectedLocation || "All");
  const currentKey = cycleKeyOf(cycleName);
  // The last 3 finished cycles of any type (Annual, Exceptional, Mid-year ...), newest first.
  // The menu above the table lists these by name; each person's history is read per cycle.
  const cycles = useMemo(() => {
    const t = (c) => (c.when ? new Date(`${c.when}T00:00:00`).getTime() || 0 : 0);
    return compareCycles
      .filter((c) => c.key !== currentKey)
      .map((c, i) => ({ c, i }))
      .sort((a, b) => t(b.c) - t(a.c) || a.i - b.i)
      .map((x) => x.c)
      .slice(0, 3);
  }, [compareCycles, currentKey]);
  const excCycles = useMemo(
    () => compareCycles.filter((c) => c.exceptional && c.key !== currentKey),
    [compareCycles, currentKey],
  );
  // Still reading earlier cycles? (The screen shows "…" on the counts that need them until this is done.)
  const busy = prev.loading || !cyclesLoaded;
  // The people carry the current cycle only until everything is read (no made-up zeros).
  const withHistory = !busy;
  // "Last promoted" looks through the whole history, so it needs every finished cycle's effective date
  // (the Payroll Master cycle list) and the year of the cycle being appraised now.
  const currentCycle = useMemo(() => {
    const when = String(cycleInfo?.effective || cycleInfo?.end || "").slice(0, 10);
    return {
      key: currentKey,
      name: cycleName,
      when: String(cycleInfo?.effective || "").slice(0, 10),
      year: Number((when.match(/^\d{4}/) || [])[0]) || new Date().getFullYear(),
    };
  }, [cycleInfo, currentKey, cycleName]);
  const people = useMemo(
    () =>
      toPfPeople(rows, {
        historyOf: withHistory ? prev.historyOf : null,
        cycles: withHistory ? cycles : [],
        excCycles: withHistory ? excCycles : [],
        allCycles: compareCycles,
        currentCycle,
        currentKey,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, cycles, excCycles, compareCycles, currentCycle, withHistory, currentKey],
  );
  const cycleNames = useMemo(() => cycles.map((c) => c.name), [cycles]);
  const cycleDates = useMemo(() => cycles.map((c) => c.when || ""), [cycles]);
  const role = ROLE_LABEL[effectiveId] || "HR";

  // Latest values for the effects below (which only re-run when the people on screen change).
  const latest = useRef({});
  latest.current = { people, cycleNames, cycleDates, busy, role, budget, cycleName, cycleInfo, location: locKey, login };
  const shown = useRef({ people: null, busy: null });
  const saverRef = useRef(null);
  // The screen opens as soon as the current cycle's people are there. Previous cycles are read in the
  // background and handed to the open screen by the effect below (the "Compare with previous cycles"
  // box stays disabled until they arrive), so this never waits on those reads.
  // Open only once this location's fresh roster and its cycle name have both arrived: the saved copy shown
  // while loading has fewer people, and the cycle name is empty until read (the screen would show a made-up year).
  // After that, background refreshes redraw in place and never bring the loading message back.
  const fresh = !rowsLoading && !showingSaved && cycleLoaded;
  const freshRef = useRef(false);
  freshRef.current = fresh;
  const [readyKey, setReadyKey] = useState("");
  useEffect(() => {
    if (!fresh) return undefined;
    // one tick later, so a load that starts in the same commit (location just changed) is seen first
    const t = setTimeout(() => { if (freshRef.current) setReadyKey(locKey); }, 0);
    return () => clearTimeout(t);
  }, [fresh, locKey]);
  // This login's Dashboard settings come from the server first (so the same login sees the same settings on any
  // browser or computer); the screen reads them synchronously, so it opens only once they are in.
  const settingsKey = `${locKey}|${login}`;
  const [settingsFor, setSettingsFor] = useState("");
  useEffect(() => {
    let live = true;
    hydrateDashSettings(locKey, login).finally(() => {
      if (live) setSettingsFor(settingsKey);
    });
    return () => {
      live = false;
    };
  }, [settingsKey, locKey, login]);
  const settingsReady = settingsFor === settingsKey;
  const waitingForRows = readyKey !== locKey || !settingsReady;

  // A layout effect, so the screen is drawn before the first paint (no empty frame).
  // The shell is put in here, not through dangerouslySetInnerHTML: React 19 rewrites that HTML on every
  // re-render, which would wipe the table and the styles the screen adds to its own container.
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || waitingForRows) return undefined;
    el.innerHTML = SHELL;
    setCompareOn(false); // a freshly built screen starts with Compare unticked
    const now = latest.current;
    shown.current = { people: now.people, busy: now.busy };
    // Every settings change is sent to the server a moment later (and straight away when the screen is left).
    const saver = createDashSettingsSaver(now.location, now.login);
    saverRef.current = saver;
    api.current = mountPf(el, {
      onSave: (name, value) => saver.save(name, value),
      // Always the real people (even none): the screen never falls back to its built-in sample people.
      people: now.people,
      cycleNames: now.cycleNames.length ? now.cycleNames : undefined,
      loading: now.busy,
      onCompare: (on) => setCompareOn(on), // the screen tells us when Compare is ticked / cleared
      location: now.location, // settings are saved per location
      login: now.login, // ... and per login
      budget: now.budget,
      cycle: { name: now.cycleName, status: now.cycleInfo?.status, close: now.cycleInfo?.end },
      cycleDates: now.cycleDates,
    });
    api.current.setRole(now.role);

    // The side panel is fixed to the window: keep it just under the tab row.
    const place = () => {
      const bar = document.querySelector(".dhx-tabrow");
      const top = bar ? Math.max(12, Math.round(bar.getBoundingClientRect().bottom + 8)) : 116;
      el.style.setProperty("--pfx-rp-top", `${top}px`);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      saverRef.current?.flush();
      saverRef.current = null;
      api.current?.destroy();
      api.current = null;
    };
  }, [rows, currentKey, waitingForRows]);

  // Previous cycles arrived: hand them to the screen that is already open.
  useEffect(() => {
    if (!api.current) return;
    if (shown.current.people === people && shown.current.busy === busy) return;
    shown.current = { people, busy };
    api.current.update(people, cycleNames, busy);
  }, [people, busy, cycleNames]);

  // The Budget Master finished loading (or changed): hand the new % to the screen that is already open.
  // Compared by content, so a store refresh that changes nothing does not redraw the screen.
  const budgetKey = useMemo(() => JSON.stringify(budget), [budget]);
  const budgetShown = useRef(budgetKey);
  useEffect(() => {
    if (!api.current || budgetShown.current === budgetKey) return;
    budgetShown.current = budgetKey;
    api.current.setBudget(latest.current.budget);
  }, [budgetKey]);

  useEffect(() => {
    api.current?.setRole(role);
  }, [role]);

  if (waitingForRows) {
    return (
      <div className="pfx" style={{ padding: 24 }}>
        Loading the cycle data…
      </div>
    );
  }
  // No one in this location: the screen still opens, with every count at 0 (like the Overview).
  // Previous cycles are read quietly in the background: nothing about it is shown on screen.
  return <div className="pfx" ref={host} />;
}

export const DashboardPf = memo(DashboardPfInner);