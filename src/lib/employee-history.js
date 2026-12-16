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
