/* One employee's appraisal history (appraisalhistoryapi), shared by the
   Exceptional Sheet side panel and the Detailed Screen so opening one after
   the other does not read the same employee twice. The raw records are
   cached for the page's lifetime; pass fresh: true to read them again. */

import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";

const HISTORY_URL = catalystFunctionUrl("appraisalhistoryapi");
const cache = new Map();

export function fetchEmployeeHistory(
  empId,
  { cycleName = "", fresh = false, fetchOptions } = {},
) {
  const employeeKey = String(empId || "").trim();
  if (!employeeKey) return Promise.resolve([]);
  const cycle = String(cycleName || "").trim();
  const key = `${employeeKey}::${cycle.toLowerCase()}`;
  if (!fresh && cache.has(key)) return cache.get(key);

  const promise = (async () => {
    const params = new URLSearchParams({ emp_id: employeeKey });
    if (cycle) params.set("cycle_name", cycle);
    const response = await catalystFetch(`${HISTORY_URL}?${params.toString()}`, fetchOptions);
    if (!response.ok) {
      throw new Error(`Unable to load employee appraisal history (${response.status}).`);
    }
    const result = await response.json();
    if (!result?.success) {
      throw new Error(result?.message || "Unable to load employee appraisal history.");
    }
    return Array.isArray(result.data) ? result.data : [];
  })();

  cache.set(key, promise);
  // A failed read is not kept, so the next visit tries again.
  promise.catch(() => {
    if (cache.get(key) === promise) cache.delete(key);
  });
  return promise;
}

// The most employees one bulk request may carry (the server allows 200).
export const HISTORY_BULK_SIZE = 100;

/* Many employees in one request (GET ?emp_ids=A,B,C). Each employee read
   is put in the same cache fetchEmployeeHistory uses, so a later single read
   (Detailed Screen) does not ask again. Returns { data, denied, failed }:
   denied = outside this login's scope, failed = could not be read. Throws if
   the request itself fails (e.g. a server without bulk support), so the
   caller can fall back to single reads. */
export async function fetchEmployeeHistoryBulk(empIds, { cycleName = "", fetchOptions } = {}) {
  const ids = Array.from(new Set((empIds || []).map((id) => String(id || "").trim()).filter(Boolean)));
  if (!ids.length) return { data: {}, denied: [], failed: [] };
  const cycle = String(cycleName || "").trim();
  const params = new URLSearchParams({ emp_ids: ids.join(",") });
  if (cycle) params.set("cycle_name", cycle);
  const response = await catalystFetch(`${HISTORY_URL}?${params.toString()}`, fetchOptions);
  if (!response.ok) {
    throw new Error(`Unable to load employee appraisal history (${response.status}).`);
  }
  const result = await response.json();
  if (!result?.success || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    throw new Error(result?.message || "Unable to load employee appraisal history.");
  }
  Object.entries(result.data).forEach(([empId, records]) => {
    const list = Array.isArray(records) ? records : [];
    result.data[empId] = list;
    const key = `${String(empId).trim()}::${cycle.toLowerCase()}`;
    if (!cache.has(key)) cache.set(key, Promise.resolve(list));
  });
  return {
    data: result.data,
    denied: Array.isArray(result.denied) ? result.denied : [],
    failed: Array.isArray(result.failed) ? result.failed : [],
  };
}
