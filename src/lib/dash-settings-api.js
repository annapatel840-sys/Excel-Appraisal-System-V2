/* Dashboard tab settings (Cards and flags, Guidelines) saved to the signed-in login on the server
   (payrollcycleapi, resource=dashsettings), so they follow the login to any browser or computer.
   The browser's localStorage stays as a fast local copy: the server copy is read when the Dashboard
   opens and replaces the local one, and every change is sent to the server a moment after it is made. */

import { payrollCycleRequest } from "./payroll-cycle-api";

const dashSettings = (options) => payrollCycleRequest("dashsettings", options);

const GUIDE_PREFIX = "comp_home_guidance_v1:";
const CHECKS_PREFIX = "comp_home_pf_checks_v1:";

// The names the screen's own browser keys are saved under on the server, for one location + login.
export const dashKeys = (location, login) => {
  const loc = String(location || "All").toLowerCase();
  const who = String(login || "").trim().toLowerCase();
  return {
    guide: `${GUIDE_PREFIX}${loc}|${who}`,
    checks: (role) => `${CHECKS_PREFIX}${loc}|${who}:${role}`,
    checksPrefix: `${CHECKS_PREFIX}${loc}|${who}:`,
  };
};

export async function fetchDashSettings(location) {
  const data = await dashSettings({ query: { location: location || "All" } });
  return data && typeof data.settings === "object" && data.settings ? data.settings : {};
}

export async function saveDashSetting(location, name, value) {
  await dashSettings({ method: "POST", body: { action: "save", location: location || "All", name, value } });
}

const lsGet = (k) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k, v) => {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    /* storage is optional */
  }
};

/* Read this login's settings from the server into the local copy, so the screen (which reads
   them synchronously) opens with them. A setting that exists only in this browser (saved before
   settings went to the server) is sent up once. Never throws: on any failure the screen simply
   uses the local copy. */
export async function hydrateDashSettings(location, login) {
  if (!login) return;
  const keys = dashKeys(location, login);
  try {
    const server = await fetchDashSettings(location);
    if (server.guidance) lsSet(keys.guide, server.guidance);
    Object.keys(server).forEach((name) => {
      if (name.startsWith("checks:")) lsSet(keys.checks(name.slice(7)), server[name]);
    });
    // First time on the server: keep what this browser already had.
    if (!server.guidance) {
      const local = lsGet(keys.guide);
      if (local) saveDashSetting(location, "guidance", local).catch(() => {});
    }
    try {
      Object.keys(window.localStorage).forEach((k) => {
        if (!k.startsWith(keys.checksPrefix)) return;
        const role = k.slice(keys.checksPrefix.length);
        if (!server[`checks:${role}`]) saveDashSetting(location, `checks:${role}`, window.localStorage.getItem(k)).catch(() => {});
      });
    } catch {
      /* storage is optional */
    }
  } catch {
    /* the server copy could not be read: use this browser's copy */
  }
}

/* Sends changes to the server a moment after the last one (the screen saves on every click). */
export function createDashSettingsSaver(location, login) {
  const waiting = new Map();
  let timer = null;
  const flush = () => {
    timer = null;
    const batch = Array.from(waiting.entries());
    waiting.clear();
    batch.forEach(([name, value]) => saveDashSetting(location, name, value).catch(() => {}));
  };
  return {
    save(name, value) {
      if (!login) return;
      waiting.set(name, value);
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, 800);
    },
    flush() {
      if (timer) clearTimeout(timer);
      flush();
    },
  };
}