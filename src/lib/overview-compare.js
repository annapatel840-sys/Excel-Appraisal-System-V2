// "Compare with" on the Dashboard Overview: previous appraisal cycles (Annual
// and Exceptional alike), same people only. Nothing here runs until a person picks a year.
//
//  - useCompareCycles()        the cycles that can be picked (Closed /
//                              archived, for the selected location).
//  - usePreviousCycleData()    each employee's own history (the same
//                              appraisalhistoryapi read the Detailed Screen
//                              uses), loaded a few at a time and cached.
//  - warmPreviousCycleData()   starts that same loading in the background
//                              (no screen needed), so a tab that needs it
//                              later finds it already read.
import { useEffect, useRef, useState } from "react";

import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import {
  cycleLocationOf,
  isAllLocations,
  matchesCycleLocation,
  useSelectedLocation,
} from "@/lib/location-store";
import { bareCycleName, cycleKeyOf } from "@/lib/dashboard-overview";
import { cycleNameWithoutLocation } from "@/lib/cycle-name";
import { prefetchDetailHistory } from "@/components/appraisal/DetailScreenPage";
import { fetchEmployeeHistoryBulk, HISTORY_BULK_SIZE } from "@/lib/employee-history";

const isTruthy = (v) =>
  v === true || v === 1 || ["true", "1", "yes"].includes(String(v ?? "").trim().toLowerCase());

const nameOf = (c) => String(c?.name ?? c?.cycle_name ?? c?.appraisal_cycle_name ?? "").trim();
const yearOf = (name) => Number((String(name).match(/(\d{4})/) || [])[1]) || 0;
const isExceptionalName = (name) => /^exceptional\b/i.test(cycleNameWithoutLocation(name));
// When the cycle took effect (ISO text); used to tell which Exceptional cycles came after an Annual one.
const whenOf = (c) =>
  String(c?.effective ?? c?.effective_date ?? c?.end ?? c?.end_date ?? c?.close_date ?? c?.start ?? c?.start_date ?? "").slice(0, 10);

// Closed cycles per location, kept for the page so a tab that opens later has them at once.
const CYCLE_CACHE = new Map();
const locKey = (loc) => {
  try {
    return JSON.stringify(loc ?? "");
  } catch {
    return String(loc);
  }
};

function useCompareCyclesState() {
  const [selectedLocation] = useSelectedLocation();
  const key = locKey(selectedLocation);
  const [state, setState] = useState(() => ({ cycles: CYCLE_CACHE.get(key) || [], loaded: CYCLE_CACHE.has(key) }));

  useEffect(() => {
    let live = true;
    if (CYCLE_CACHE.has(key)) setState({ cycles: CYCLE_CACHE.get(key), loaded: true });
    else setState({ cycles: [], loaded: false });
    payrollCycleRequest("cycles")
      .then((data) => {
        const seen = new Map();
        (Array.isArray(data) ? data : []).forEach((c) => {
          const name = nameOf(c);
          const status = String(c?.status ?? c?.cycle_status ?? "").trim().toLowerCase();
          const closed = status === "closed" || isTruthy(c?.archived);
          // Every finished cycle can be compared: Annual, Mid-year, Exceptional...
          if (!name || !closed) return;
          // This location's cycles, plus org-wide ones.
          const own = matchesCycleLocation(c, selectedLocation);
          if (!own && !isAllLocations(cycleLocationOf(c))) return;
          const k = cycleKeyOf(name);
          // The location's own cycle wins over an org-wide cycle of the same name.
          if (!seen.has(k) || own) {
            seen.set(k, {
              key: k,
              name: bareCycleName(name),
              own,
              exceptional: isExceptionalName(name),
              when: whenOf(c),
            });
          }
        });
        const list = Array.from(seen.values()).sort(
          (a, b) => yearOf(b.name) - yearOf(a.name) || b.name.localeCompare(a.name),
        );
        CYCLE_CACHE.set(key, list);
        if (live) setState({ cycles: list, loaded: true });
      })
      .catch(() => {
        // Keep what was read before; otherwise there are simply no cycles to compare.
        if (live) setState((s) => ({ cycles: s.cycles, loaded: true }));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}

export function useCompareCycles() {
  return useCompareCyclesState().cycles;
}

// Same list, plus whether the first answer has arrived (so "no cycles" can be told from "not read yet").
export function useCompareCyclesLoaded() {
  return useCompareCyclesState();
}

// empId -> [history records] (or null once a request failed). Lives for the page.
const HISTORY = new Map();
const POOL = 6;
const QUEUE = [];
const QUEUED = new Set(); // waiting or being read right now
const LISTENERS = new Set();
let ACTIVE = 0;
let timer = null;

// Screens are told about progress at most once a second, and at once when everything is read.
function notify(final) {
  if (final) {
    if (timer) clearTimeout(timer);
    timer = null;
    LISTENERS.forEach((fn) => fn());
    return;
  }
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    LISTENERS.forEach((fn) => fn());
  }, 1000);
}

// People are read HISTORY_BULK_SIZE at a time in one request (appraisalhistoryapi ?emp_ids=).
// If that request fails (e.g. an older server without it), this page goes back to one
// request per person (pumpSingles), as before.
const BULK_POOL = 2;
let bulkWorks = true;

function pump() {
  if (!bulkWorks) {
    pumpSingles();
    return;
  }
  while (ACTIVE < BULK_POOL && QUEUE.length) {
    const batch = QUEUE.splice(0, HISTORY_BULK_SIZE);
    ACTIVE += 1;
    fetchEmployeeHistoryBulk(batch)
      .then(({ data }) =>
        Promise.all(
          batch.map((id) => {
            // Not returned = outside this login's scope or unreadable: same as a failed single read.
            if (!Array.isArray(data[id])) {
              HISTORY.set(id, null);
              return null;
            }
            // Served from the cache the bulk read just filled; shaped as the Detailed Screen shapes it.
            return prefetchDetailHistory(id, { background: true, fast: true }).then(
              (records) => HISTORY.set(id, records),
              () => HISTORY.set(id, null),
            );
          }),
        ).then(() => batch.forEach((id) => QUEUED.delete(id))),
      )
      .catch(() => {
        bulkWorks = false;
        QUEUE.unshift(...batch);
      })
      .finally(() => {
        ACTIVE -= 1;
        notify(!QUEUE.length && ACTIVE === 0);
        pump();
      });
  }
}

function pumpSingles() {
  while (ACTIVE < POOL && QUEUE.length) {
    const id = QUEUE.shift();
    ACTIVE += 1;
    prefetchDetailHistory(id, { background: true, fast: true })
      .then(
        (records) => HISTORY.set(id, records),
        () => HISTORY.set(id, null),
      )
      .finally(() => {
        QUEUED.delete(id);
        ACTIVE -= 1;
        notify(!QUEUE.length && ACTIVE === 0);
        pump();
      });
  }
}

const idsOf = (rows) =>
  Array.from(new Set((rows || []).map((r) => String(r.empId || "").trim()).filter(Boolean)));

// Reads each person's history in the background, a few at a time. Safe to call again and again:
// people already read or already waiting are skipped. replace = true drops people still waiting
// that are not in this list (a new location / login).
export function warmPreviousCycleData(rows, { replace = false } = {}) {
  if (replace) {
    QUEUE.forEach((id) => QUEUED.delete(id));
    QUEUE.length = 0;
  }
  idsOf(rows).forEach((id) => {
    if (!HISTORY.has(id) && !QUEUED.has(id)) {
      QUEUED.add(id);
      QUEUE.push(id);
    }
  });
  pump();
}

export function usePreviousCycleData(rows, enabled) {
  const [, bump] = useState(0);

  // Only the people on screen are needed; a new location / login is a new list.
  const ids = idsOf(rows);
  const idsKey = ids.join("|");

  useEffect(() => {
    if (!enabled) return undefined;
    const fn = () => bump((n) => n + 1);
    LISTENERS.add(fn);
    warmPreviousCycleData(rows);
    return () => {
      LISTENERS.delete(fn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, idsKey]);

  const total = ids.length;
  const done = enabled ? ids.filter((id) => HISTORY.has(id)).length : 0;
  return {
    historyOf: (empId) => HISTORY.get(String(empId || "").trim()) || null,
    loading: enabled && done < total,
    progress: { done, total },
  };
}