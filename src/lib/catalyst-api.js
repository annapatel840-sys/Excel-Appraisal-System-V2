// Default production functions domain. This project currently deploys only the
// Catalyst Development environment, so the ".development." domain is intended.
// Override per build with VITE_CATALYST_FUNCTIONS_URL (e.g. for Production).
// This repo's main branch builds the live Slate app in the ExcelAppraisalManagement
// project, whose users and functions live here. A deployment in another project
// (e.g. AppraisalPerformanceHike) must set VITE_CATALYST_FUNCTIONS_URL instead of
// changing this default, or the live app loses its server.
const PROJECT_FUNCTIONS_URL =
  "https://excelappraisalmanagement-60090194508.development.catalystserverless.in/server";

const FUNCTIONS_BASE_URL =
  import.meta.env.VITE_CATALYST_FUNCTIONS_URL || PROJECT_FUNCTIONS_URL;

const AUTH_TOKEN_TIMEOUT_MS = 15000;
const SESSION_ENDED_MESSAGE =
  "Your Catalyst session has ended. Reload the page and sign in again.";

// The auth gate listens for this event and returns the user to sign-in.
export const CATALYST_SESSION_EXPIRED_EVENT = "catalyst-session-expired";

export function catalystFunctionUrl(functionName) {
  return `${FUNCTIONS_BASE_URL.replace(/\/+$/, "")}/${functionName}/`;
}

// Read caches (cycle list, eligibility, employee roster) register here and are
// cleared whenever any request other than GET/HEAD is sent through
// catalystFetch, so a read after a save never reuses data from before it.
const writeListeners = new Set();

export function onCatalystWrite(listener) {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}

function notifyWrite() {
  writeListeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error("Read cache invalidation failed:", error);
    }
  });
}

// Error Screen: told about every failed call (HTTP 400+, or no answer at all). See error-log.js.
const httpErrorListeners = new Set();

export function onCatalystHttpError(listener) {
  httpErrorListeners.add(listener);
  return () => httpErrorListeners.delete(listener);
}

function notifyHttpError(info) {
  httpErrorListeners.forEach((listener) => {
    try {
      listener(info);
    } catch {
      /* logging must never break a request */
    }
  });
}

function notifySessionExpired() {
  window.dispatchEvent(new Event(CATALYST_SESSION_EXPIRED_EVENT));
}

// generateAuthToken() never settles when there is no session, so bound it.
function generateAuthTokenWithTimeout(auth) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = window.setTimeout(
      () => reject(new Error(SESSION_ENDED_MESSAGE)),
      AUTH_TOKEN_TIMEOUT_MS,
    );
  });
  return Promise.race([auth.generateAuthToken(), timeout]).finally(() =>
    window.clearTimeout(timer),
  );
}

// Catalyst applies a shared COMPONENT concurrency limit across functions.
// A screen mount can request the roster, cycles, budget, feedback and audit at
// once. Keep browser-originated function calls bounded so those independent
// providers do not overwhelm Catalyst during initial load.
const MAX_CATALYST_REQUESTS = 2;
let activeCatalystRequests = 0;
const catalystRequestQueue = [];

async function acquireCatalystSlot() {
  if (activeCatalystRequests < MAX_CATALYST_REQUESTS) {
    activeCatalystRequests += 1;
    return;
  }
  // A queued caller inherits the slot released by the previous request.
  await new Promise((resolve) => catalystRequestQueue.push(resolve));
}

function releaseCatalystSlot() {
  const next = catalystRequestQueue.shift();
  if (next) {
    next();
    return;
  }
  activeCatalystRequests = Math.max(0, activeCatalystRequests - 1);
}

function retryDelay(response, attempt) {
  const retryAfter = Number(response?.headers?.get("Retry-After"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(retryAfter * 1000, 5000);
  }
  return 400 * 2 ** attempt + Math.floor(Math.random() * 250);
}

export async function catalystFetch(input, options = {}) {
  const auth = window.catalyst?.auth;
  if (!auth?.generateAuthToken) {
    throw new Error(
      "Catalyst authentication is unavailable. Open this app through Slate or run it with catalyst serve.",
    );
  }

  const method = String(options.method || "GET").toUpperCase();
  const isWrite = method !== "GET" && method !== "HEAD";
  if (isWrite && !options.quiet) notifyWrite();

  const canRetryRead = !isWrite && !options.signal?.aborted;
  // A small read the user is waiting on (e.g. one employee's history) may skip
  // the 2-request queue instead of waiting seconds behind the roster/budget
  // loads. Writes always queue. A throttled (429) read is still retried below.
  const skipQueue = !isWrite && options.priority === "high";
  let response;
  try {
    if (!skipQueue) await acquireCatalystSlot();
    try {
      // Generate the token only after obtaining a request slot. Previously it
      // was generated before queueing, so a busy initial page load could leave
      // queued requests holding an expired token and produce avoidable 401s.
      let authResponse;
      try {
        authResponse = await generateAuthTokenWithTimeout(auth);
      } catch (error) {
        if (error?.message === SESSION_ENDED_MESSAGE) notifySessionExpired();
        throw error;
      }
      if (!authResponse?.access_token) {
        throw new Error("Catalyst did not return an authentication token.");
      }
      const headers = new Headers(options.headers);
      headers.set("Authorization", authResponse.access_token);

      for (let attempt = 0; ; attempt += 1) {
        try {
          response = await fetch(input, {
            ...options,
            credentials: "include",
            headers,
          });
        } catch (error) {
          // No answer at all ("Load failed" in Safari, "Failed to fetch" in
          // Chrome): a dropped connection, or Catalyst turning the call away
          // without CORS headers. Reads are safe to try again; writes are not
          // (the first one may have landed), and a cancelled call stays cancelled.
          const aborted =
            error?.name === "AbortError" || options.signal?.aborted;
          if (!canRetryRead || aborted || attempt >= 2) {
            if (!aborted) {
              notifyHttpError({ url: String(input), method, status: 0, message: String(error?.message || "") });
            }
            throw error;
          }
          console.warn(
            "Catalyst read got no response; retrying:",
            String(input),
            "attempt",
            attempt + 1,
          );
          await new Promise((resolve) =>
            window.setTimeout(resolve, retryDelay(null, attempt)),
          );
          continue;
        }
        const retryable =
          canRetryRead && [408, 429, 502, 503, 504].includes(response.status);
        if (!retryable || attempt >= 3 || options.signal?.aborted) break;
        const delay = retryDelay(response, attempt);
        console.warn(
          "Catalyst read throttled; retrying after backoff:",
          response.status,
          String(input),
          "attempt",
          attempt + 1,
        );
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }
    } finally {
      if (!skipQueue) releaseCatalystSlot();
    }
  } finally {
    // Clear again once the write has landed: a read that started during the
    // write must not be shared with callers that come after it.
    if (isWrite && !options.quiet) notifyWrite();
  }

  if (response.status === 401) notifySessionExpired();

  if (!response.ok) {
    try {
      notifyHttpError({ url: String(input), method, status: response.status, response: response.clone() });
    } catch {
      /* ignore */
    }
  }

  return response;
}