import { catalystFetch, catalystFunctionUrl, onCatalystWrite } from "@/lib/catalyst-api";
import { getSelectedLocation, isAllLocations } from "@/lib/location-store";

const API_URL = catalystFunctionUrl("designationmasterapi");

async function request({ method = "GET", body, params } = {}) {
  const url = new URL(API_URL);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));

  const response = await catalystFetch(url.toString(), {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || result?.success !== true) {
    throw new Error(
      result?.message || `Designation Master request failed (${response.status}).`,
    );
  }

  return result.data;
}

/* Designations are kept per location. Every read asks for one location: the one
   passed in, else the system location selected in the top bar ("All" sends none).
   The server uses that location's own Active cycle. */
const locationParams = (location) => {
  const value = location === undefined ? getSelectedLocation() : location;
  return isAllLocations(value) ? {} : { location: String(value).trim() };
};

/* Shared read. Designation Master and the Eligibility Criteria panel both load
   the same data; a request in flight, or a result under SHARED_READ_MS old, is
   reused instead of calling designationmasterapi again (only for the same
   location). Any save (any non-GET request) and the app's update events clear
   it, and { fresh: true } (the screen's Refresh / Retry buttons) always reads
   from the server. */
const SHARED_READ_MS = 15000;
let sharedLoad = null; // { startedAt, promise }
const copyOf = (data) => (data === undefined ? data : JSON.parse(JSON.stringify(data)));

// Appraisal Sheet "New title" rules, shared the same way (per location, 60 s).
const SHARED_RULES_MS = 60000;
let sharedRules = null; // { startedAt, locationKey, promise }

export function invalidateDesignationMasterRead() {
  sharedLoad = null;
  sharedRules = null;
}

onCatalystWrite(invalidateDesignationMasterRead);
if (typeof window !== "undefined") {
  [
    "appraisal:cycle-updated",
    "appraisal:payroll-data-updated",
    "appraisal:feedback-data-updated",
    "appraisal:budget-data-updated",
  ].forEach((eventName) => window.addEventListener(eventName, invalidateDesignationMasterRead));
}

export function loadDesignationMaster({ fresh = false, location } = {}) {
  const params = locationParams(location);
  const locationKey = params.location || "";
  if (
    !fresh &&
    sharedLoad &&
    sharedLoad.locationKey === locationKey &&
    Date.now() - sharedLoad.startedAt <= SHARED_READ_MS
  ) {
    return sharedLoad.promise.then(copyOf);
  }
  const entry = { startedAt: Date.now(), locationKey, promise: null };
  entry.promise = request({ params }).catch((error) => {
    // A failed read is never shared; the next caller tries again.
    if (sharedLoad === entry) sharedLoad = null;
    throw error;
  });
  sharedLoad = entry;
  return entry.promise.then(copyOf);
}

export function saveDesignationMaster(data) {
  return request({
    method: "POST",
    body: data,
  });
}

/* ------------------------------------------------------------------
   Appraisal Sheet "New title" dropdown.
   loadDesignationRules() once per sheet load, then call newTitleChoices()
   when the user opens the dropdown for a row.
   ------------------------------------------------------------------ */
export function loadDesignationRules(location) {
  const params = { view: "appraisal", ...locationParams(location) };
  const locationKey = params.location || "";
  if (
    sharedRules &&
    sharedRules.locationKey === locationKey &&
    Date.now() - sharedRules.startedAt <= SHARED_RULES_MS
  ) {
    return sharedRules.promise.then(copyOf);
  }
  const entry = { startedAt: Date.now(), locationKey, promise: null };
  entry.promise = request({ params }).catch((error) => {
    if (sharedRules === entry) sharedRules = null;
    throw error;
  });
  sharedRules = entry;
  return entry.promise.then(copyOf);
}

/* -> { ok, options, prefill, message }
   ok === false means: do not open the dropdown, show `message` in the
   Appraisal Sheet's existing error popup. */
export function newTitleChoices(rules, designation) {
  const name = String(designation || "").trim();
  const rule = rules?.rules?.[name.toLowerCase()];
  if (!rule) {
    return {
      ok: false,
      options: [],
      prefill: "",
      message: `${name || "This designation"} is not mapped to a next designation. Ask HR to map it in Designation Master.`,
    };
  }
  if (!rule.mapped) {
    return { ok: false, options: [], prefill: "", message: rule.message };
  }
  return {
    ok: true,
    options: rule.free ? rules.freeOptions || [] : rule.options,
    prefill: rule.prefill || "",
    message: "",
  };
}