// The Dashboard "People" list -> Appraisal Sheet: which employees the sheet should show.
// Kept for the browser session, like the sheet's own column filters.
const KEY = "appraisal.sheetPeople.v1";
const COLUMN_FILTERS_KEY = "appraisal.sheetFilters.v1";

export function savePeopleFilter(rows, label) {
  try {
    const ids = rows.map((r) => String(r.empId || "").trim()).filter(Boolean);
    window.sessionStorage.setItem(KEY, JSON.stringify({ ids, label }));
    // Old column filters would hide some of these people.
    window.sessionStorage.removeItem(COLUMN_FILTERS_KEY);
  } catch {
    // storage unavailable: the sheet opens unfiltered
  }
}

export function readPeopleFilter() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) || "null");
    return saved && Array.isArray(saved.ids) ? saved : null;
  } catch {
    return null;
  }
}

export function clearPeopleFilter() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}