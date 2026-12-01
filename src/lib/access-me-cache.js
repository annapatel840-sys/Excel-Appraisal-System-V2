import { onCatalystWrite } from "./catalyst-api";

// The sign-in gate and AccessProvider both need the same /me result.
// Share the in-memory response briefly so one page load performs one access
// resolution instead of repeating the same Catalyst role/delegation lookup.
const ACCESS_ME_TTL_MS = 30000;
const cache = new Map();

const keyOf = (identity) =>
  String(identity || "current-session").trim().toLowerCase();

export function primeAccessMe(identity, me) {
  if (!me || me.ok !== true) return;
  cache.set(keyOf(identity), { at: Date.now(), me });
}

export function getPrimedAccessMe(identity) {
  const key = keyOf(identity);
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > ACCESS_ME_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.me;
}

export function clearAccessMeCache() {
  cache.clear();
}

onCatalystWrite(clearAccessMeCache);
