/* ============================================================
   Signed-in user's location selection.

   One Location Master value (name or code) is shared by every screen for the
   current user. It is persisted per account and per browser tab
   (sessionStorage, with localStorage as a new tab's start) and every mounted
   component is notified when it changes.

   The list of locations is never hard-coded. LocationMasterControl
   loads Location Master and registers it here (registerLocations),
   so a location added in Location Master works everywhere at once.
   ============================================================ */
import { useSyncExternalStore } from "react";
import { cycleNameLocation } from "./cycle-name";
import { setActiveCurrency } from "./currency-format";
import { forgetCycleTypeUser, restoreCycleTypeForUser } from "./cycle-type-store";

export const ALL_LOCATIONS = "All";
const STORAGE_KEY_PREFIX = "appraisal.selectedLocation.v2:";
const HOME_KEY_PREFIX = "appraisal.homeLocation.v1:";
const EVENT_NAME = "appraisal:location-changed";

const norm = (value) => String(value ?? "").trim().toLowerCase();

const storageKeyForUser = (userKey) =>
  STORAGE_KEY_PREFIX + encodeURIComponent(norm(userKey) || "anonymous");

// Two tabs can show different choices (e.g. Annual in one, Exceptional in
// the other). Each tab keeps its own copy in sessionStorage, which survives a
// refresh of that tab only; localStorage keeps the last choice made in any
// tab, which a NEW tab starts from. Reads prefer this tab's copy.
const readTabFirst = (key) => {
  try {
    if (typeof window === "undefined") return null;
    const own = window.sessionStorage.getItem(key);
    if (own !== null) return own;
  } catch (_) {
    /* storage is optional */
  }
  try {
    return window.localStorage.getItem(key);
  } catch (_) {
    return null;
  }
};
const writeBoth = (key, value) => {
  try {
    window.sessionStorage.setItem(key, value);
  } catch (_) {
    /* storage is optional */
  }
  try {
    window.localStorage.setItem(key, value);
  } catch (_) {
    /* storage is optional */
  }
};
const readStored = (userKey) => readTabFirst(storageKeyForUser(userKey));

const homeKeyForUser = (userKey) =>
  HOME_KEY_PREFIX + encodeURIComponent(norm(userKey) || "anonymous");

const readStoredHome = (userKey) => {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(homeKeyForUser(userKey));
  } catch (_) {
    return null;
  }
};

let activeUserKey = "";
let selected = ALL_LOCATIONS;
// Location Master rows registered by the dropdown: [{ name, code }]
let registry = [];
const listeners = new Set();
const emit = () => {
  syncActiveCurrency();
  listeners.forEach((fn) => fn());
};

// The selected location decides the currency type + display format used by every amount in the app.
// "All Locations" (or a location with nothing saved yet) falls back to INR / Default.
function syncActiveCurrency() {
  const key = norm(selected);
  const hit = isAllLocations(selected)
    ? null
    : registry.find((x) => norm(x.name) === key || norm(x.code) === key);
  setActiveCurrency({
    currency_code: hit?.currency_code || "",
    currency_display_format: hit?.currency_display_format || "",
  });
}

export const isAllLocations = (value) => {
  const v = norm(value);
  return !v || v === "all" || v === "all locations";
};

export function getSelectedLocation() {
  return selected;
}

export function setSelectedLocation(value) {
  const next = isAllLocations(value) ? ALL_LOCATIONS : String(value).trim();
  const key = storageKeyForUser(activeUserKey);
  if (next === selected) {
    writeBoth(key, next);
    return;
  }
  selected = next;
  writeBoth(key, next);
  emit();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
  }
}

// Location selection is persisted per signed-in account so one user's choice
// cannot change another user's view in the same browser.
export function applyHomeLocationOnSignIn(userKey, homeLocation) {
  const who = norm(userKey);
  const employeeHome = String(homeLocation ?? "").trim();
  if (!who) return;
  activeUserKey = who;
  const previousHome = readStoredHome(who);
  // Employee_Master location wins when HR changes the user's assigned location.
  // If no location is recorded yet, first-time users start in India; an existing
  // manually selected location is still preserved on later sign-ins.
  const home = employeeHome || previousHome || "India";
  const homeChanged =
    !!employeeHome && norm(previousHome) !== norm(employeeHome);
  selected = (homeChanged ? employeeHome : readStored(who) || home) || home;
  writeBoth(storageKeyForUser(who), selected);
  try {
    if (employeeHome || !previousHome)
      window.localStorage.setItem(homeKeyForUser(who), home);
  } catch (_) {
    /* storage is optional */
  }
  // Same account, same home location: keep the Cycle Type chosen before the refresh.
  restoreCycleTypeForUser(who, homeChanged);
  emit();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: selected }));
  }
}

// The next authenticated session selects its own saved location namespace.
export function forgetHomeLocationApplied() {
  activeUserKey = "";
  forgetCycleTypeUser();
}

// Called with the rows from Location Master (any casing of the field names).
export function registerLocations(list) {
  registry = (Array.isArray(list) ? list : [])
    .map((x) => ({
      name: String(x?.location_name ?? x?.name ?? "").trim(),
      code: String(x?.location_code ?? x?.code ?? "").trim(),
      currency_code: String(x?.currency_code ?? "").trim(),
      currency_display_format: String(x?.currency_display_format ?? "").trim(),
    }))
    .filter((x) => x.name || x.code);
  const firstLocation = registry[0]?.name || registry[0]?.code || "";
  // All remains a valid filter; only reset selections removed from Location Master.
  if (
    registry.length &&
    !isAllLocations(selected) &&
    !registry.some(
      (x) => norm(x.name) === norm(selected) || norm(x.code) === norm(selected),
    )
  ) {
    setSelectedLocation(firstLocation);
    return;
  }
  emit();
}

// Every spelling (name and code) that identifies the selected Location Master row.
function selectedAliases(sel) {
  const key = norm(sel);
  const hit = registry.find((x) => norm(x.name) === key || norm(x.code) === key);
  return new Set([key, norm(hit?.name), norm(hit?.code)].filter(Boolean));
}

// True when an employee's Employee Master location is in the selected location.
export function matchesLocation(employeeLocation, sel = selected) {
  if (isAllLocations(sel)) return true;
  const loc = norm(employeeLocation);
  if (!loc) return false;
  return selectedAliases(sel).has(loc);
}

export function locationOfRow(row) {
  return row?.location ?? row?.work_location ?? row?.workLocation ?? "";
}

export function cycleLocationOf(cycle) {
  const explicitLocation = String(
    cycle?.location ?? cycle?.cycle_location ?? cycle?.cycleLocation ?? "",
  ).trim();
  return (
    explicitLocation ||
    cycleNameLocation(
      cycle?.name ??
        cycle?.cycle_name ??
        cycle?.appraisal_cycle_name ??
        cycle?.appraisal_year ??
        "",
    )
  );
}

export function matchesCycleLocation(cycle, sel = selected) {
  const cycleLocation = cycleLocationOf(cycle);
  return isAllLocations(sel)
    ? isAllLocations(cycleLocation)
    : matchesLocation(cycleLocation, sel);
}

export function filterByLocation(list, sel = selected, getter = locationOfRow) {
  if (!Array.isArray(list) || isAllLocations(sel)) return list;
  const aliases = selectedAliases(sel);
  return list.filter((row) => aliases.has(norm(getter(row))));
}

const subscribe = (fn) => {
  listeners.add(fn);
  const onStorage = (event) => {
    if (event.key === storageKeyForUser(activeUserKey)) {
      selected = event.newValue || ALL_LOCATIONS;
      syncActiveCurrency();
      fn();
    }
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
};

// [selectedLocation, setSelectedLocation]. Re-renders on change, including
// when Location Master finishes loading (so alias matching refreshes).
const getSnapshot = () => selected;
export function useSelectedLocation() {
  const value = useSyncExternalStore(subscribe, getSnapshot, () => ALL_LOCATIONS);
  return [value, setSelectedLocation];
}