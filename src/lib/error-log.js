/* Error log for HR Operations > Error Screen.
   Every failed server call (HTTP 400 and up, or no answer at all) and every uncaught
   browser error is sent to payrollcycleapi (resource=errors), which stores it in the
   Error_Screen table. The server adds the login e-mail from the signed-in session.

   Nothing here may ever break the app: every step is wrapped, a failed report is
   dropped, and the report call itself is never logged (no loops). */

import { catalystFetch, catalystFunctionUrl, onCatalystHttpError } from "./catalyst-api";
import { getSelectedLocation } from "./location-store";

const REPORT_QUERY = "resource=errors";
const SAME_MS = 30 * 1000; // the same message is reported once per 30 s
const MAX_PER_MIN = 20;

// HR Operations tab (?tab=) and top-level path -> the screen name shown in the Error Screen.
const TAB_LABELS = {
  "hr-dashboard": "HR Dashboard",
  roster: "Employee Master",
  eligibility: "Eligibility List",
  "appraisal-cycle": "Appraisal Cycle Master",
  "location-master": "Location Master",
  "budget-master": "Budget Master",
  "payroll-data": "Payroll Master",
  "feedback-rating": "Feedback & Rating Master",
  "designation-master": "Designation Master",
  "payroll-upload": "Upload",
  "historical-import": "Historical Import",
  "team-changes": "Team Changes",
  "change-mismatch": "Change List & Mismatch",
  "budget-distribution": "Budget Distribution",
  delegation: "Delegation",
  letters: "Letters",
  access: "Access",
  "error-screen": "Error Screen",
};
const PATH_LABELS = {
  "/": "Dashboard",
  "/sheet": "Appraisal Sheet",
  "/detail-screen": "Detailed Screen",
  "/bulk-edit": "Bulk Edit",
  "/budget-master": "Budget Master",
  "/budget-distribution": "Budget Distribution",
  "/settings": "Settings",
  "/exceptional-requests": "Exceptional Requests",
  "/exceptional-sheet": "Exceptional Appraisal Sheet",
  "/exceptional-detail": "Exceptional Detailed Screen",
};

const context = { viewAs: "", cycle: "" };
let lastClick = { text: "", at: 0 };
let installed = false;
const seen = new Map();
let rate = { start: 0, count: 0 };

// Set by the app shell: the role the login is viewing as, and the current cycle name.
export function setErrorContext(next) {
  Object.assign(context, next || {});
}

export function currentScreenName() {
  try {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/employee-master") {
      const tab = new URLSearchParams(window.location.search).get("tab") || "";
      return TAB_LABELS[tab] || "HR Operations";
    }
    return PATH_LABELS[path] || path;
  } catch {
    return "";
  }
}

const clean = (value, max) =>
  String(value == null ? "" : value)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function howItOccurred() {
  if (lastClick.text && Date.now() - lastClick.at < 20000) return `Clicked ${lastClick.text}`;
  return "While the screen was loading or running";
}

export async function logError({ message, status, source, how } = {}) {
  try {
    const error = clean(message, 3900);
    if (!error) return;
    const now = Date.now();
    const screen = currentScreenName();
    const key = `${screen}|${error}`;
    if (seen.has(key) && now - seen.get(key) < SAME_MS) return;
    seen.set(key, now);
    if (seen.size > 200) seen.forEach((at, k) => now - at > SAME_MS && seen.delete(k));
    if (now - rate.start > 60000) rate = { start: now, count: 0 };
    if (++rate.count > MAX_PER_MIN) return;

    const url = new URL(catalystFunctionUrl("payrollcycleapi"));
    url.searchParams.set("resource", "errors");
    await catalystFetch(url, {
      method: "POST",
      quiet: true, // a report must not clear the screens' read caches
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        screen,
        how: how || howItOccurred(),
        error,
        location: getSelectedLocation(),
        viewAs: context.viewAs,
        cycle: context.cycle,
        status: status || undefined,
        source: source || "Frontend",
      }),
    });
  } catch {
    /* a report that cannot be sent is dropped */
  }
}

// An error caught by a screen's error boundary (the screen crashed).
export function logScreenCrash(error, componentStack) {
  const name = error?.name || "Error";
  const stack = String(componentStack || "").trim().split("\n")[0] || "";
  logError({
    message: `${name}: ${error?.message || error}`,
    source: "Frontend",
    how: `Screen crashed${stack ? ` (${clean(stack, 80)})` : ""}`,
  });
}

async function httpMessage(info) {
  if (!info.status) return `Network error: ${clean(info.message, 200) || "no response"}`;
  let text = "";
  try {
    const raw = await info.response.text();
    try {
      text = JSON.parse(raw).message || "";
    } catch {
      text = raw.replace(/<[^>]*>/g, " ");
    }
  } catch {
    /* body not readable */
  }
  return `HTTP ${info.status}: ${clean(text, 600) || info.response?.statusText || "The request failed."}`;
}

function sourceOf(info) {
  try {
    const u = new URL(info.url, window.location.href);
    const fn = u.pathname.split("/").filter(Boolean).pop() || "";
    const resource = u.searchParams.get("resource");
    return clean(resource ? `${fn}/${resource}` : fn, 120) || "Server";
  } catch {
    return "Server";
  }
}

export function installErrorLog() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  // What the person clicked last (the button / tab label) = "How It Occurred".
  document.addEventListener(
    "click",
    (event) => {
      try {
        const el = event.target?.closest?.("button, a, [role='tab'], [role='button'], summary");
        if (!el) return;
        const text = clean(el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent, 60);
        if (text) lastClick = { text, at: Date.now() };
      } catch {
        /* ignore */
      }
    },
    true,
  );

  onCatalystHttpError(async (info) => {
    if (String(info.url).includes(REPORT_QUERY)) return;
    if (info.status === 401) return; // a signed-out session, not an app error
    logError({ message: await httpMessage(info), status: info.status, source: sourceOf(info) });
  });

  window.addEventListener("error", (event) => {
    const message = String(event.message || "").replace(/^Uncaught\s+/, "");
    if (!message || /ResizeObserver|^Script error/i.test(message)) return;
    logError({ message: event.error?.name && !message.startsWith(event.error.name) ? `${event.error.name}: ${message}` : message });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const message = String(reason?.message || reason || "");
    // Server errors are already logged with their HTTP status; dropped connections and
    // cancelled calls are not app errors.
    if (!message || reason?.status || reason?.name === "AbortError") return;
    if (/failed to fetch|load failed|networkerror|aborted/i.test(message)) return;
    logError({ message: `${reason?.name || "Error"}: ${message}` });
  });
}