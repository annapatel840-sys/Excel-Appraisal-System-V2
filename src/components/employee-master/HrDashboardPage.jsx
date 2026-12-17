import { money as formatMoney } from "@/lib/currency-format";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./hr-dashboard.css";
import { Filter, Info } from "lucide-react";

import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import {
  invalidatePayrollCycleReads,
  payrollCycleRequest,
} from "@/lib/payroll-cycle-api";
import {
  fetchEligibilityEmployees,
  invalidateEligibilityEmployees,
} from "@/lib/employee-master-data";
import {
  fetchDelegationRoster,
  invalidateDelegationRoster,
} from "@/lib/delegation-roster";
import { loadDesignationMaster } from "@/lib/designation-master-api";
import {
  filterByLocation,
  isAllLocations,
  matchesCycleLocation,
  useSelectedLocation,
} from "@/lib/location-store";
import { matchesCycleType, useSelectedCycleType } from "@/lib/cycle-type-store";
import {
  decisionOf,
  isActionNeededStatus,
  isInactiveStatus,
  statusOf,
} from "@/lib/eligibility-rules";
import { useBudget } from "@/lib/budget-store";
import { useAppraisal } from "@/lib/appraisal-store";
import { partsOf } from "@/lib/dashboard-overview";
import { useLetters } from "@/lib/letters-store";

/*
 * HR Operations -> HR Dashboard.
 *
 * Read-only roll-up of what needs HR's attention, for ONE location (the
 * header's selected location) and that location's cycle. It reads the same
 * sources the other screens read and changes nothing:
 *   Eligibility  -> payrollcycleapi ?resource=eligibility   (same loader as the Eligibility List)
 *   Delegation   -> employeesapi ?view=delegation           (same loader as the Delegation screen)
 *   Requests     -> accessapi  delegation/requests          (Delegation "Pending" approvals)
 *   Budget       -> BudgetProvider (already follows the selected location)
 *   Letters      -> letters store (the Letters screen's own state)
 *   Designation  -> designationmasterapi                    (active designations with no next designation mapped)
 *   No payroll   -> payrollcycleapi ?resource=payroll        (people of this cycle with no payroll history row)
 *   Cycle        -> payrollcycleapi ?resource=cycles
 */

const ACCESS_API_URL = catalystFunctionUrl("accessapi");
const STEPS = ["Upcoming", "Active", "Closed", "Archived"];
const STEP_COLORS = ["#f5b301", "#16a34a", "#dc2626", "#27548a"];
const SCREENS = {
  req: { label: "Requests", tab: "delegation", open: "Delegation" },
  elig: { label: "Eligibility", tab: "eligibility", open: "Eligibility List" },
  del: { label: "Delegation", tab: "delegation", open: "Delegation" },
  bud: {
    label: "Budget not given",
    tab: "budget-distribution",
    open: "Budget Distribution",
  },
  let: { label: "Letters", tab: "letters", open: "Letters" },
  pay: { label: "No payroll", tab: "payroll-upload", open: "Payroll Upload" },
  des: {
    label: "Designation",
    tab: "designation-master",
    open: "Designation Master",
  },
};
const ORDER = ["des", "elig", "pay", "del", "bud", "let", "req"];
const DESIGNATION_TYPES = {
  S: "Single Designation",
  M: "Multiple Designations",
  G: "Group",
  F: "Free Select",
};
// Same rule as the Designation Master screen's "Not Mapped".
const desUnmappedReason = (d, options) => {
  const t = d?.nextType;
  if (!t) return "Next designation is not set";
  if (!options?.[t])
    return `${DESIGNATION_TYPES[t] || t} is switched off in Options`;
  if (t === "S" && !d.singleNextId)
    return "Single Designation: next designation is not set";
  if (t === "M" && !(d.multipleNextIds || []).length)
    return "Multiple Designations: no next designation listed";
  if (t === "G" && !d.groupId) return "Group: no group chosen";
  return "";
};
// What the HR Assistant understands. "ask" examples are clickable (they need no name).
const ASK_HELP = [
  {
    h: "A person",
    t: "Type a name or an employee ID, e.g. EMP105 or Neha Agarwal (the full name). Shows their status, Tech-ED, Comp Manager and everything pending for them. A Tech-ED also shows team size and budget.",
  },
  {
    h: "Why someone is listed",
    t: "e.g. \u201cWhy is EMP105 listed\u201d \u2014 the reason and the screen to fix it in.",
  },
  {
    h: "A Tech-ED's open items",
    t: "e.g. \u201cWhat is pending for Sarmistha Acharya\u201d.",
  },
  {
    h: "Overview",
    ask: ["Pending for each Tech-ED", "Who has the most", "Where to start", "Oldest", "No comp manager"],
  },
  {
    h: "A topic",
    ask: ["No payroll", "Eligibility", "Delegation", "Budget", "Letters", "Designation", "Requests"],
  },
];
const COLS = [
  "Screen",
  "Employee / From",
  "Type",
  "Detail",
  "Tech-ED",
  "Age",
  "Resolve in",
];

/* ---------------- helpers ---------------- */
const norm = (v) =>
  String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
// Tech-ED / manager values are a plain name, an id, or "EMP001 - Name".
const keysOf = (v) => {
  const n = norm(v);
  if (!n) return [];
  const out = new Set([n]);
  // "EMP001 - Name", "Name - EMP001", "Name (EMP001)": every part is a way to name the same person.
  n.split(/\s+-\s+/).forEach((p) => p.trim() && out.add(p.trim()));
  const m = n.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) {
    if (m[1]) out.add(m[1].trim());
    out.add(m[2].trim());
  }
  const dash = n.match(/^(\S+)\s*-\s*(.+)$/);
  if (dash) {
    out.add(dash[1]);
    out.add(dash[2]);
  }
  return [...out];
};
const sameOwner = (a, b) => {
  const kb = keysOf(b);
  return keysOf(a).some((k) => kb.includes(k));
};
const truthy = (v) =>
  v === true || v === 1 || ["true", "1", "yes"].includes(norm(v));
const cycleIdOf = (c) =>
  String(
    c?.id || c?.appraisal_cycle_id || c?.cycle_id || c?.ROWID || "",
  ).trim();
const cycleNameOf = (c) =>
  String(
    c?.name ||
      c?.cycle_name ||
      c?.appraisal_cycle_name ||
      c?.appraisal_year ||
      "",
  ).trim();
const cycleStatusOf = (c) => norm(c?.status ?? c?.cycle_status);

// Same location rule as the header cycle label (current-cycle.js): a cycle with
// no location belongs to "All"; a named location only sees its own cycle.
function cycleMatchesLocation(cycle, selected) {
  return matchesCycleLocation(cycle, selected);
}
function pickCycle(cycles, selected, selectedType) {
  const mine = (Array.isArray(cycles) ? cycles : []).filter(
    (c) =>
      !truthy(c?.hidden) &&
      cycleMatchesLocation(c, selected) &&
      matchesCycleType(c, selectedType),
  );
  return (
    mine.find((c) => cycleStatusOf(c) === "active" && !truthy(c.archived)) ||
    mine.find((c) => cycleStatusOf(c) === "upcoming") ||
    mine[0] ||
    null
  );
}
function stepOf(cycle) {
  if (!cycle) return -1;
  if (truthy(cycle.archived)) return 3;
  const i = STEPS.findIndex((s) => s.toLowerCase() === cycleStatusOf(cycle));
  return i;
}
function ageDays(value) {
  const t = Date.parse(String(value || "").replace(" ", "T"));
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}
const escHtml = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
const inr = (n) => formatMoney(Number(n || 0), { maxDecimals: 3 });
const pct = (n) => Number(n || 0).toFixed(2);
const locOf = (e) =>
  e?.location ||
  e?.rawEmployee?.location ||
  e?.rawEmployee?.work_location ||
  e?.work_location ||
  "";
const C = (t, node) => ({
  t: String(t),
  node: node === undefined ? String(t) : node,
});
const T = (c) =>
  c && typeof c === "object" && "t" in c ? c.t : String(c ?? "");
const N = (c) =>
  c && typeof c === "object" && "node" in c ? c.node : String(c ?? "");
const TONE = {
  Delegation: "b",
  Budget: "a",
  Correction: "v",
  Eligibility: "g",
};
const pill = (text, tone) =>
  C(text, <span className={`hrd-pill p-${tone}`}>{text}</span>);

/* ---------------- grid with Excel-style column filters ---------------- */
function Grid({ cols, rows, numCols = [], foot }) {
  const [filt, setFilt] = useState({});
  const [fp, setFp] = useState(null); // { col, x, y }
  const popRef = useRef(null);
  const btnRef = useRef(null); // the filter button the open popup belongs to

  // The popup is position:fixed, so it has to follow its button while the page (or the table's own
  // scroll box) scrolls, and close once the button is no longer on screen.
  const col = fp ? fp.col : null;
  useEffect(() => {
    if (col === null) return undefined;
    const follow = () => {
      const b = btnRef.current;
      if (!b || !b.isConnected) {
        setFp(null);
        return;
      }
      const r = b.getBoundingClientRect();
      if (r.bottom < 64 || r.top > window.innerHeight - 8) {
        setFp(null);
        return;
      } // button left the screen
      const x = Math.max(8, Math.min(r.left, window.innerWidth - 232));
      const y = r.bottom + 4;
      setFp((cur) =>
        cur && (cur.x !== x || cur.y !== y) ? { ...cur, x, y } : cur,
      );
    };
    window.addEventListener("scroll", follow, true); // capture: also fires for inner scroll boxes
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [col]);

  // Clicking in a table whose card only peeks in from the bottom of the screen brings the whole card
  // (title and header row included) up under the app's top bar. Runs on click (capture), before the
  // filter button's own handler, so the popup is placed after the page has moved.
  const bringIntoView = (e) => {
    try {
      const card = e.currentTarget.closest(".hrd-card") || e.currentTarget;
      if (card.getBoundingClientRect().top <= window.innerHeight * 0.4) return; // already well on screen
      const prev = card.style.scrollMarginTop;
      card.style.scrollMarginTop = "72px"; // clear the app's top bar
      card.scrollIntoView({
        block: "start",
        inline: "nearest",
        behavior: "auto",
      });
      setTimeout(() => {
        card.style.scrollMarginTop = prev;
      }, 700);
    } catch (_) {
      /* scrolling is a convenience only */
    }
  };

  useEffect(() => {
    if (!fp) return undefined;
    const off = (e) => {
      if (
        popRef.current &&
        !popRef.current.contains(e.target) &&
        !e.target.closest?.(".hrd-fb")
      )
        setFp(null);
    };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [fp]);

  const visible = rows.filter((r) =>
    Object.keys(filt).every((k) => filt[k].has(T(r[k]))),
  );
  const values = fp ? [...new Set(rows.map((r) => T(r[fp.col])))].sort() : [];

  const setCol = (col, set) => {
    setFilt((f) => {
      const next = { ...f };
      if (set.size === values.length) delete next[col];
      else next[col] = set;
      return next;
    });
  };

  return (
    <>
      <table className="hrd-t" onClickCapture={bringIntoView}>
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={c} className={numCols.includes(i) ? "n" : ""}>
                <div className="hrd-th">
                  <span>{c}</span>
                  <button
                    type="button"
                    className={`hrd-fb${filt[i] ? " act" : ""}`}
                    title={`Filter ${c}`}
                    aria-label={`Filter ${c}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      btnRef.current = e.currentTarget;
                      const r = e.currentTarget.getBoundingClientRect();
                      setFp(
                        fp?.col === i
                          ? null
                          : {
                              col: i,
                              x: Math.max(
                                8,
                                Math.min(r.left, window.innerWidth - 232),
                              ),
                              y: r.bottom + 4,
                            },
                      );
                    }}
                  >
                    <Filter size={13} fill="currentColor" />
                  </button>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, i) => (
                <td key={i} className={numCols.includes(i) ? "n" : ""}>
                  {N(c)}
                </td>
              ))}
            </tr>
          ))}
          {!visible.length && (
            <tr>
              <td
                colSpan={cols.length}
                style={{ textAlign: "center", color: "#6b7280" }}
              >
                {rows.length ? "No rows match the filter" : "Nothing to show"}
              </td>
            </tr>
          )}
        </tbody>
        {foot && (
          <tfoot>
            <tr>
              {foot.map((c, i) => (
                <td key={i} className={numCols.includes(i) ? "n" : ""}>
                  {c}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {fp && (
        <div className="hrd-fp" ref={popRef} style={{ top: fp.y, left: fp.x }}>
          <div className="ac">
            <button
              type="button"
              onClick={() => setCol(fp.col, new Set(values))}
            >
              Select all
            </button>
            <button type="button" onClick={() => setCol(fp.col, new Set())}>
              Clear
            </button>
          </div>
          {values.map((v) => {
            const checked = filt[fp.col] ? filt[fp.col].has(v) : true;
            return (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const cur = new Set(filt[fp.col] || values);
                    if (cur.has(v)) cur.delete(v);
                    else cur.add(v);
                    setCol(fp.col, cur);
                  }}
                />
                {v || "—"}
              </label>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------------- page ---------------- */
export function HrDashboardPage({ onNavigate, canOpen }) {
  const [location] = useSelectedLocation();
  const [selectedCycleType] = useSelectedCycleType();
  const budget = useBudget();
  // The Appraisal Sheet rows, so team size and "Used" here use the same people and sums as the Overview Dashboard.
  let sheetRows = [];
  try {
    sheetRows = useAppraisal().rows || [];
  } catch {
    sheetRows = [];
  }
  const { S: lettersState, version: lettersVersion } = useLetters();

  const [cycle, setCycle] = useState(null);
  const [elig, setElig] = useState(null); // { data, masterEmployees }
  const [roster, setRoster] = useState(null); // raw delegation rows
  const [reqs, setReqs] = useState(null); // raw delegation requests
  const [desMaster, setDesMaster] = useState(null); // Designation Master data
  const [payroll, setPayroll] = useState(null); // Payroll_Data rows (history)
  const [status, setStatus] = useState({}); // key -> { s: "loading"|"ok"|"error", msg }
  const [checkedAt, setCheckedAt] = useState(null);
  const [sel, setSel] = useState("all");
  const [answer, setAnswer] = useState("");
  const [question, setQuestion] = useState("");
  const [sugOpen, setSugOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpRef = useRef(null);
  useEffect(() => {
    if (!helpOpen) return undefined;
    const onDown = (e) => {
      if (helpRef.current && !helpRef.current.contains(e.target)) setHelpOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setHelpOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [helpOpen]);
  const seq = useRef(0);
  const budgetReload = useRef(null);
  budgetReload.current = budget.reload;

  const load = useCallback(
    (fresh) => {
      const mine = ++seq.current;
      const live = () => seq.current === mine;
      // Every load reads from the server. The shared reads (15 s to 90 s) and the saved roster copy are
      // thrown away first, otherwise an item HR has just fixed on another screen is still listed here.
      invalidatePayrollCycleReads();
      invalidateEligibilityEmployees();
      invalidateDelegationRoster();
      try {
        budgetReload.current?.();
      } catch (_) {
        /* budget refreshes on its own when it cannot be reloaded */
      }
      if (!fresh) {
        // A different location must never show the previous location's numbers.
        setCycle(null);
        setElig(null);
        setRoster(null);
        setReqs(null);
        setDesMaster(null);
        setPayroll(null);
      }
      setStatus({
        cycle: { s: "loading" },
        elig: { s: "loading" },
        del: { s: "loading" },
        req: { s: "loading" },
        des: { s: "loading" },
        pay: { s: "loading" },
      });

      const run = (key, task, apply) =>
        task()
          .then((value) => {
            if (!live()) return;
            apply(value);
            setStatus((s) => ({ ...s, [key]: { s: "ok" } }));
          })
          .catch((error) => {
            if (!live()) return;
            setStatus((s) => ({
              ...s,
              [key]: { s: "error", msg: error?.message || "Could not load." },
            }));
          });

      return Promise.all([
        run(
          "cycle",
          () => payrollCycleRequest("cycles", { fresh: true, query: { payrollReadiness: 1, location, cycleType: selectedCycleType } }),
          (list) => setCycle(pickCycle(list, location, selectedCycleType) || { none: true }),
        ),
        run(
          "elig",
          () =>
            fetchEligibilityEmployees({
              page: 1,
              limit: 100000,
              search: "",
              location,
              cycleType: selectedCycleType,
              fresh: true,
            }),
          (r) =>
            setElig({
              data: Array.isArray(r?.data) ? r.data : [],
              masterEmployees: r?.masterEmployees || [],
              meta: r?.cycle || {},
            }),
        ),
        run(
          "del",
          () => fetchDelegationRoster({ fresh: true, location, cycleType: selectedCycleType }),
          (rows) => setRoster(Array.isArray(rows) ? rows : []),
        ),
        run(
          "req",
          async () => {
            const response = await catalystFetch(
              ACCESS_API_URL + "delegation/requests?location=" + encodeURIComponent(location) + "&cycleType=" + encodeURIComponent(selectedCycleType),
              { method: "GET", cache: "no-store" },
            );
            const payload = await response.json().catch(() => ({}));
            if (!response.ok || !payload.ok)
              throw new Error(payload.error || "Unable to load requests.");
            return payload.requests || [];
          },
          (list) => setReqs(list),
        ),
        run(
          "des",
          () => loadDesignationMaster({ fresh: true, location }),
          (d) => setDesMaster(d || { designations: [], options: {} }),
        ),
        run(
          "pay",
          () => payrollCycleRequest("payroll", { fresh: true }),
          (rows) => setPayroll(Array.isArray(rows) ? rows : []),
        ),
      ]).then(() => {
        if (live()) setCheckedAt(new Date());
      });
    },
    [location, selectedCycleType],
  );

  // Reload whenever the selected location changes, and when a cycle changes.
  useEffect(() => {
    load(false);
    const refresh = () => load(true);
    const events = [
      "appraisal:cycle-updated",
      "appraisal:employee-master-updated",
      "appraisal:payroll-data-updated",
      "appraisal:budget-data-updated",
    ];
    events.forEach((name) => window.addEventListener(name, refresh));
    // Re-read from the server every 5 minutes while the tab is open, at once after any
    // save (events above), and when the tab is shown again. (Every minute re-downloaded
    // both employee lists and five other lists, ~420 calls an hour per open tab.)
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, 5 * 60000);
    const onShow = () => {
      if (document.visibilityState === "visible") load(true);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      seq.current += 1; // drop answers still in flight
      events.forEach((name) => window.removeEventListener(name, refresh));
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load]);

  const activeCycle = cycle && !cycle.none ? cycle : null;
  const cycleId = cycleIdOf(activeCycle) || String(elig?.meta?.cycleId || "");
  const cycleName =
    cycleNameOf(activeCycle) || String(elig?.meta?.cycleName || "");
  const step = stepOf(activeCycle);
  const noCycle = status.cycle?.s === "ok" && !activeCycle;

  /* ---- "EMP001 - Name": every person is shown with the employee id ---- */
  const people = useMemo(() => {
    const m = new Map();
    const put = (id, name) => {
      const i = String(id ?? "").trim();
      const n = String(name ?? "").trim();
      if (!i || !n) return;
      const rec = { id: i, name: n };
      [i, n, `${i} - ${n}`].forEach((x) => {
        const k = norm(x);
        if (k && !m.has(k)) m.set(k, rec);
      });
    };
    (elig?.masterEmployees || []).forEach((e) => put(e.empId, e.name));
    (elig?.data || []).forEach((e) => put(e.empId, e.name));
    (roster || []).forEach((r) => put(r.emp_id || r.employee_id, r.name || r.emp_name));
    sheetRows.forEach((r) => put(r.empId, r.name));
    (budget.techEdOwners || []).forEach((o) => put(o?.employee_id, o?.name));
    (budget.locationEmployeeRows || []).forEach((r) =>
      put(r.emp_id || r.employee_id || r.empId, r.emp_name || r.name),
    );
    return m;
  }, [elig, roster, sheetRows, budget.techEdOwners, budget.locationEmployeeRows]);
  // Any value (id, name, "ID - Name") -> "ID - Name" when the person is known, else the value as given.
  const labelOf = (value) => {
    const v = String(value ?? "").trim();
    if (!v || v === "—") return v;
    const hit = keysOf(v).map((k) => people.get(k)).find(Boolean);
    return hit ? `${hit.id} - ${hit.name}` : v;
  };
  // A name together with its id (when the id is known).
  const labelFor = (name, id) => {
    const n = String(name ?? "").trim();
    const i = String(id ?? "").trim();
    if (n && i) return norm(n).includes(norm(i)) ? n : `${i} - ${n}`;
    return labelOf(n || i);
  };

  /* ---- rows per screen ---- */
  const rowsBy = useMemo(() => {
    const out = { req: [], elig: [], del: [], bud: [], let: [], des: [], pay: [] };

    // Employees of this location (for scoping requests): from the delegation roster.
    const rosterIds = new Set(
      (roster || []).map((r) => norm(r.emp_id || r.employee_id)),
    );

    // Current Comp Manager / Appraiser Tech-ED per employee, to spot requests that are already done.
    const rosterBy = new Map();
    (roster || []).forEach((r) => {
      const id = norm(r.emp_id || r.employee_id);
      if (id && !rosterBy.has(id)) rosterBy.set(id, r);
    });
    const seenReq = new Set();
    const scopeIds = new Set(rosterIds);
    filterByLocation(elig?.data || [], location, locOf).forEach((e) => {
      const id = norm(e.empId || e.name);
      if (id) scopeIds.add(id);
    });

    // Requests: Delegation "Pending" approvals, limited to this location's employees.
    // Newest first, so when the same change was requested twice only the latest one is listed.
    [...(reqs || [])]
      .sort((a, b) => (Date.parse(b?.on) || 0) - (Date.parse(a?.on) || 0))
      .forEach((q) => {
      if (norm(q.status) !== "pending") return;
      const emp = norm(q.empId || q.rowId);
      // Scope to the selected location, but only when we know who is in it: an empty or failed roster
      // read must never hide every request (people of the Eligibility List count as in scope too).
      if (!isAllLocations(location) && scopeIds.size && emp && !scopeIds.has(emp))
        return;
      const isScreen =
        norm(q.requestType) === "screen" || norm(q.field) === "screen";
      const isApp = norm(q.field) === "app" || norm(q.field).includes("appraiser");
      const fieldLabel = isApp ? "Appraiser Tech-ED" : "Comp Manager";
      const reqKey = [emp, isScreen ? "screen" : fieldLabel, norm(isScreen ? q.reason : q.newId)].join("|");
      if (seenReq.has(reqKey)) return; // duplicate of a newer request
      seenReq.add(reqKey);
      // A request stays listed until HR approves or rejects it, exactly like the Delegation screen's
      // "Pending approvals" (it is no longer hidden because the roster already shows the requested person).
      out.req.push([
        C("Requests"),
        C(labelFor(q.empName, q.empId) || "—"),
        isScreen ? pill("Screen", "v") : pill("Delegation", TONE.Delegation),
        C(
          isScreen
            ? q.reason || "Screen request"
            : `${fieldLabel}: ${labelOf(q.oldId) || "—"} → ${labelOf(q.newId) || "—"}`,
        ),
        C(labelFor(q.byName, q.byId || q.by_id || q.requestedById) || "—"),
        C(ageDays(q.on) == null ? "—" : `${ageDays(q.on)} d`),
        C(SCREENS.req.open, null),
      ]);
    });

    // Eligibility: people whose status is neither Active nor Inactive (HR decides), for this location,
    // minus Removed rows. Also listed: people newly added after the criteria were edited who are Eligible
    // but have no Delegation row yet (see below).
    const eligRows = filterByLocation(elig?.data || [], location, locOf).filter(
      (e) => String(e.changeTag || e.eligibilityTag || "") !== "Removed",
    );
    const seenElig = new Set();
    eligRows.filter(isActionNeededStatus).forEach((e) => {
      const eid = norm(e.empId || e.name);
      if (eid) {
        if (seenElig.has(eid)) return; // same employee listed twice
        seenElig.add(eid);
      }
      const row = [
        C("Eligibility"),
        C(labelFor(e.name, e.empId) || "—"),
        pill("Action needed", "a"),
        C(`Status is ${statusOf(e)} — HR to decide`),
        C(labelOf(e.appraiser || e.rawEmployee?.appraiser_tech_ed) || "—"),
        C("—"),
        C(SCREENS.elig.open, null),
      ];
      out.elig.push(row);
    });

    // Newly added after editing the criteria: Delegation was already generated for the cycle (the roster
    // only holds people with a saved Delegation row), but this Eligible, newly tagged person has none yet,
    // so HR has to press Generate Delegation again. Not listed before the first Generate Delegation (then
    // everyone is "new" and the cycle step already says so), nor while the Delegation read is empty/failed.
    if ((roster || []).length > 0) {
      eligRows.forEach((e) => {
        if (isActionNeededStatus(e) || isInactiveStatus(e)) return; // listed above / not in the appraisal
        if (String(e.changeTag || e.eligibilityTag || "") !== "New") return;
        if (decisionOf(e) !== "Eligible") return;
        const eid = norm(e.empId || e.name);
        if (!eid || seenElig.has(eid) || rosterIds.has(eid)) return;
        seenElig.add(eid);
        out.elig.push([
          C("Eligibility"),
          C(labelFor(e.name, e.empId) || "—"),
          pill("Delegation not generated", "b"),
          C("Newly added after the criteria edit — Generate Delegation for this employee"),
          C(labelOf(e.appraiser || e.rawEmployee?.appraiser_tech_ed) || "—"),
          C("—"),
          C(SCREENS.elig.open, null),
        ]);
      });
    }

    // Delegation: no Comp Manager, or the Comp Manager is no longer active; and people whose Delegation
    // is saved but whose Appraisal Sheet row has not been generated yet.
    const masters = elig?.masterEmployees || [];
    const statusOfPerson = (value) => {
      const hit = masters.find(
        (m) =>
          sameOwner(value, m.empId) ||
          sameOwner(value, m.name) ||
          sameOwner(value, `${m.empId} - ${m.name}`),
      );
      return hit ? statusOf(hit) : "";
    };
    const seenDel = new Set();
    (roster || []).forEach((r) => {
      const did = norm(r.emp_id || r.employee_id);
      if (did) {
        if (seenDel.has(did)) return; // same employee listed twice
        seenDel.add(did);
      }
      const comp = String(
        r.delegation_comp_manager || r.comp_manager || "",
      ).trim();
      const name = labelFor(r.name || r.emp_name, r.emp_id || r.employee_id) || "—";
      const te = labelOf(r.appraiser_tech_ed) || "—";
      let type = "";
      let detail = "";
      if (!comp) {
        type = "No Comp Manager";
        detail = "Comp Manager cell is blank";
      } else if (isInactiveStatus({ status: statusOfPerson(comp) })) {
        type = "Comp Manager inactive";
        detail = `${labelOf(comp)} is inactive`;
      }
      // The Delegation roster marks an employee with no Appraisal Sheet row as sheet_generated:false.
      const waitingSheet = r.sheet_generated === false;
      if (waitingSheet) {
        if (!type) {
          type = "Awaiting Appraisal Sheet";
          detail = "Delegation generated, waiting for Appraisal Sheet generate";
        } else {
          detail += " · Appraisal Sheet not generated yet";
        }
      }
      if (!type) return;
      const row = [
        C("Delegation"),
        C(name),
        pill(type, type === "Awaiting Appraisal Sheet" ? "b" : "a"),
        C(detail),
        C(te),
        C("—"),
        C(SCREENS.del.open, null),
      ];
      out.del.push(row);
    });

    // Letters: this cycle's letters from the Letters screen's own store.
    if (cycleId) {
      const nameOf = (id) => {
        const r = lettersState.sheet.find((x) => x.id === id);
        return labelFor(r?.name || r?.v?.name, r?.empId || r?.v?.empId) || id;
      };
      lettersState.letters
        .filter((l) => String(l.cycle) === cycleId)
        .filter((l) => !["Replaced", "Dropped"].includes(l.status))
        .forEach((l) => {
          let type = "";
          let detail = "";
          let tone = "";
          if (l.status === "Failed")
            [type, detail, tone] = ["Failed", `${l.family ? l.family + " letter: " : ""}Send failed — resend`, "a"];
          else if (l.status === "Reviewed")
            [type, detail, tone] = [
              "Reviewed",
              `${l.family ? l.family + " letter: " : ""}Reviewed — ready to send`,
              "b",
            ];
          else if (l.status === "Out of date")
            [type, detail, tone] = [
              "Alert",
              `${l.family ? l.family + " letter: " : ""}Appraisal sheet changed after the letter was made`,
              "v",
            ];
          if (!type) return;
          const row = [
            C("Letters"),
            C(nameOf(l.emp)),
            pill(type, tone),
            C(detail),
            C("—"),
            C("—"),
            C(SCREENS.let.open, null),
          ];
          out.let.push(row);
        });
    }

    // Designation: active designations with no next designation mapped (Designation Master > Not Mapped).
    const seenDes = new Set();
    (desMaster?.designations || []).forEach((d) => {
      if (String(d?.status || "") !== "Active") return;
      const dk = norm(`${d?.name}|${d?.department || ""}`);
      if (seenDes.has(dk)) return; // same designation listed twice
      seenDes.add(dk);
      const why = desUnmappedReason(d, desMaster?.options);
      if (!why) return;
      out.des.push([
        C("Designation"),
        C(d.name || "—"),
        pill("Not Mapped", "a"),
        C(`${why}${d.department ? ` · ${d.department}` : ""}`),
        C("—"),
        C("—"),
        C(SCREENS.des.open, null),
      ]);
    });

    // No payroll: people in this cycle's Eligibility List (active, not Not Eligible, not Removed) with no
    // payroll row from any other cycle. The Appraisal Sheet takes Current Annual Base Pay and the last
    // rewards from that history, so without it their sheet row starts empty. Only listed once the payroll
    // read worked: a failed read must never list everyone.
    if (payroll && cycleId) {
      const hasHistory = new Set();
      payroll.forEach((r) => {
        if (String(r.cycleId || "") === cycleId) return;
        const id = norm(r.empId);
        if (id) hasHistory.add(id);
      });
      const seenPay = new Set();
      eligRows.forEach((e) => {
        if (isInactiveStatus(e) || decisionOf(e) === "Not Eligible") return;
        const id = norm(e.empId);
        if (!id || seenPay.has(id) || hasHistory.has(id)) return;
        seenPay.add(id);
        const doj = String(e.doj || e.rawEmployee?.joining_date || e.rawEmployee?.date_of_joining || "").trim();
        out.pay.push([
          C("No payroll"),
          C(labelFor(e.name, e.empId) || "—"),
          pill("No payroll", "a"),
          C(`No payroll history uploaded — the sheet has no base pay to start from${doj ? ` · joined ${doj.slice(0, 10)}` : ""}`),
          C(labelOf(e.appraiser || e.rawEmployee?.appraiser_tech_ed) || "—"),
          C("—"),
          C(SCREENS.pay.open, null),
        ]);
      });
    }

    return out;
  }, [
    reqs,
    roster,
    elig,
    desMaster,
    payroll,
    location,
    cycleId,
    lettersState,
    lettersVersion,
    people,
  ]);

  /* ---- Tech-ED budget table (also feeds "Budget not given") ---- */
  const teRows = useMemo(() => {
    const owners = budget.techEdOwners || [];
    const aliasesOf = (o) =>
      [o?.employee_id, o?.row_id, o?.ROWID, o?.assignment, o?.name, o?.email, o?.email_id].filter(Boolean);
    // One Tech-ED, whatever the value is written as (id, ROWID, name, email, "ID - Name").
    const resolve = (raw) => {
      const v = String(raw ?? "").trim();
      if (!v) return null;
      const hit = owners.find((o) => aliasesOf(o).some((a) => sameOwner(a, v)));
      if (hit) {
        const id = String(hit.employee_id || hit.row_id || hit.ROWID || hit.name || "");
        const person = sheetRows.find((r) => sameOwner(r.empId, id));
        return {
          key: norm(id),
          name: String(hit.name || person?.name || v).trim(),
          empId: String(hit.employee_id || person?.empId || "").trim(),
        };
      }
      const person = sheetRows.find((r) => sameOwner(r.empId, v));
      if (person?.name)
        return { key: norm(person.empId), name: String(person.name).trim(), empId: String(person.empId || "").trim() };
      return { key: norm(v), name: v, empId: "" };
    };
    const wanted = String(budget.activeBudgetCycleId || "");
    const map = new Map();
    const find = (r) => {
      if (map.has(r.key)) return r.key;
      return [...map.keys()].find(
        (k) => sameOwner(map.get(k).name, r.name) || sameOwner(k, r.name) || sameOwner(k, r.key),
      );
    };
    (budget.budgetRows || [])
      .filter((r) => !wanted || String(r.appraisal_cycle_id || "") === wanted)
      .forEach((r) => {
        const who = resolve(r.tech_ed_id);
        if (!who) return;
        const applied = Number(r.applied_budget || r.updated_budget || r.calculated_budget || 0);
        const key = find(who) || who.key;
        const prev = map.get(key);
        if (prev && prev.budget) return;
        map.set(key, {
          name: prev?.name || who.name,
          empId: prev?.empId || who.empId,
          team: Number(budget.employeeCounts?.[r.tech_ed_id] || 0),
          budget: applied > 0 ? applied : null,
          used: applied > 0 ? Number(r.utilization_percentage || 0) : null,
        });
      });
    // A Tech-ED with a team but no budget row at all is also "not given".
    const counts = new Map();
    (budget.locationEmployeeRows || []).forEach((e) => {
      const who = resolve(e.appraiser_tech_ed || e.tech_ed || e.appraiser || "");
      if (!who) return;
      const key = find(who) || who.key;
      counts.set(key, { who, n: (counts.get(key)?.n || 0) + 1 });
    });
    counts.forEach(({ who, n }, key) => {
      if (map.has(key)) {
        const cur = map.get(key);
        if (!cur.team) map.set(key, { ...cur, team: n });
        return;
      }
      map.set(key, { name: who.name, empId: who.empId, team: n, budget: null, used: null });
    });
    let list = [...map.values()];
    // Same people and same sums as the Overview Dashboard: Active + Eligible rows of the Appraisal Sheet.
    const live = sheetRows.filter(
      (r) => norm(r.status) === "active" && norm(r.eligibility) === "eligible",
    );
    if (live.length) {
      list = list.map((t) => {
        const mine = live.filter((r) => sameOwner(t.name, r.appraiserTechED));
        const used = t.budget ? (partsOf(mine).total / t.budget) * 100 : null;
        return { ...t, team: mine.length, used };
      });
    }
    // A Tech-ED with nobody in this location's cycle is not part of this view (no team, so nothing to flag).
    list = list
      .filter((t) => t.team > 0)
      .map((t) => ({ ...t, label: labelFor(t.name, t.empId) }));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [
    budget.budgetRows,
    budget.techEdOwners,
    budget.activeBudgetCycleId,
    budget.employeeCounts,
    budget.locationEmployeeRows,
    sheetRows,
    people,
  ]);

  const budgetReady = !budget.loading && !budget.error;
  const budRows = useMemo(() => {
    if (!budgetReady || noCycle) return [];
    return teRows
      .filter((t) => t.budget == null)
      .map((t) => {
        const row = [
          C("Budget"),
          C(t.label || t.name),
          pill("Budget not given", "a"),
          C(`No budget allocated${cycleName ? ` for ${cycleName}` : ""}`),
          C(t.label || t.name),
          C("—"),
          C(SCREENS.bud.open, null),
        ];
        return row;
      });
  }, [teRows, budgetReady, noCycle, cycleName]);

  const byScreen = { ...rowsBy, bud: budRows };
  const failed = [
    status.elig?.s === "error" && "Eligibility",
    status.del?.s === "error" && "Delegation",
    status.req?.s === "error" && "Requests",
    status.cycle?.s === "error" && "Cycle",
    status.des?.s === "error" && "Designation",
    status.pay?.s === "error" && "Payroll",
    budget.error && "Budget",
  ].filter(Boolean);
  const errored = {
    elig: status.elig?.s === "error",
    del: status.del?.s === "error",
    req: status.req?.s === "error",
    bud: Boolean(budget.error),
    let: false,
    des: status.des?.s === "error",
    pay: status.pay?.s === "error",
  };
  const loading =
    ["cycle", "elig", "del", "req", "des", "pay"].some(
      (k) => status[k]?.s === "loading",
    ) || budget.loading;
  const total = ORDER.reduce((a, k) => a + byScreen[k].length, 0);

  const all = useMemo(
    () => ORDER.flatMap((k) => byScreen[k].map((r) => ({ k, r }))),
    [
      byScreen.req,
      byScreen.elig,
      byScreen.del,
      byScreen.bud,
      byScreen.let,
      byScreen.des,
      byScreen.pay,
    ],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = all.filter((x) => sel === "all" || x.k === sel);

  const openCell = (k) =>
    canOpen && canOpen(SCREENS[k].tab) === false ? null : (
      <button
        type="button"
        className="hrd-btn go"
        onClick={() => onNavigate?.(SCREENS[k].tab)}
        disabled={!onNavigate}
      >
        Open › {SCREENS[k].open}
      </button>
    );
  const gridRows = shown.map(({ k, r }) =>
    r.map((c, i) => (i === 6 ? C(SCREENS[k].open, openCell(k)) : c)),
  );

  /* ---- HR Assistant: type-ahead (Insights + People) and person profile ---- */
  const byScr = (k) => all.filter((x) => x.k === k);
  const directory = useMemo(() => {
    const m = new Map();
    const add = (n) => {
      const v = String(n || "").trim();
      if (v.length > 2 && v !== "—") m.set(v.toLowerCase(), v);
    };
    (elig?.masterEmployees || []).forEach((e) => add(labelFor(e.name, e.empId)));
    (roster || []).forEach((r) =>
      add(labelFor(r.name || r.emp_name, r.emp_id || r.employee_id)),
    );
    all.forEach((x) => {
      add(T(x.r[1]));
      add(T(x.r[4]));
    });
    teRows.forEach((t) => add(t.label || t.name));
    return m;
  }, [elig, roster, all, teRows, people]);
  const findPerson = (q) =>
    [...directory.keys()]
      .map((k) => [
        k,
        Math.max(0, ...keysOf(k).filter((x) => x.length > 2 && q.includes(x)).map((x) => x.length)),
      ])
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  const personLine = (k) => {
    const mine = all.filter((x) => sameOwner(T(x.r[1]), k));
    const team = all.filter(
      (x) => sameOwner(T(x.r[4]), k) && !sameOwner(T(x.r[1]), k),
    );
    const te = teRows.find((t) => sameOwner(t.label || t.name, k));
    const parts = [];
    if (mine.length)
      parts.push(
        `${[...new Set(mine.map((x) => T(x.r[2])))].join(", ")}${T(mine[0].r[5]) !== "—" ? ` · ${T(mine[0].r[5])} old` : ""}`,
      );
    if (te)
      parts.push(
        `Tech-ED · team ${te.team}${te.budget == null ? " · budget not given" : ""}${team.length ? ` · ${team.length} open in team` : ""}`,
      );
    if (!parts.length) parts.push("Nothing pending");
    return parts.join(" · ");
  };
  const topicInsights = (t) => {
    const out = [];
    const is = (word, stem) => word.startsWith(t) || t.startsWith(stem || word);
    if (is("budget")) {
      const b = byScr("bud");
      out.push({
        h: "Budget",
        v: b.length
          ? `${b.length} Tech-ED with no budget given: ${b.map((x) => T(x.r[1])).join(", ")}`
          : "Every Tech-ED has a budget",
      });
    }
    if (is("delegation", "deleg") || t.startsWith("comp m")) {
      const d = byScr("del");
      out.push({
        h: "Delegation",
        v: `${d.length} open: ${d.filter((x) => T(x.r[2]) === "No Comp Manager").length} with no Comp Manager, ${d.filter((x) => T(x.r[2]) === "Comp Manager inactive").length} with an inactive one, ${d.filter((x) => T(x.r[2]) === "Awaiting Appraisal Sheet").length} waiting for the Appraisal Sheet to be generated`,
      });
    }
    if (is("eligibility", "elig"))
      out.push({
        h: "Eligibility",
        v: `${byScreen.elig.length} employees need action in the Eligibility List (${byScreen.elig.filter((x) => T(x.r[2]) === "Delegation not generated").length} newly added, waiting for Delegation)`,
      });
    if (is("letters", "letter")) {
      const l = byScr("let");
      out.push({
        h: "Letters",
        v: `${l.length} need action: ${l.filter((x) => T(x.r[2]) === "Failed").length} failed, ${l.filter((x) => T(x.r[2]) === "Reviewed").length} ready to send`,
      });
    }
    if (is("designation", "design")) {
      const n = byScr("des");
      out.push({
        h: "Designation",
        v: n.length
          ? `${n.length} active designation${n.length === 1 ? "" : "s"} not mapped: ${n
              .slice(0, 3)
              .map((x) => T(x.r[1]))
              .join(", ")}${n.length > 3 ? "…" : ""}`
          : "Every active designation is mapped",
      });
    }
    if (is("payroll", "payr") || t.startsWith("no pay")) {
      const n = byScr("pay");
      out.push({
        h: "No payroll",
        v: n.length
          ? `${n.length} employee${n.length === 1 ? "" : "s"} with no payroll history: ${n
              .slice(0, 3)
              .map((x) => T(x.r[1]))
              .join(", ")}${n.length > 3 ? "…" : ""}`
          : "Everyone in this cycle has payroll history",
      });
    }
    if (is("requests", "request"))
      out.push({
        h: "Requests",
        v: `${byScr("req").length} waiting in the Request screen`,
      });
    return out;
  };
  const term = question.trim().toLowerCase();
  const suggestions =
    term.length < 2
      ? { insights: [], people: [] }
      : {
          insights: topicInsights(term),
          people: [...directory.entries()]
            .filter(
              ([k]) =>
                k.startsWith(term) ||
                k.split(" ").some((w) => w.startsWith(term)),
            )
            .slice(0, 5)
            .map(([k, n]) => ({ name: n, line: personLine(k) })),
        };
  const hasSuggestions =
    suggestions.insights.length + suggestions.people.length > 0;
  const pick = (text) => {
    setQuestion(text);
    setSugOpen(false);
    ask(text);
  };

  const profile = (key) => {
    const name = directory.get(key) || key;
    const master = (elig?.masterEmployees || []).find(
      (e) => sameOwner(labelFor(e.name, e.empId), key),
    );
    const rosterRow = (roster || []).find(
      (r) => sameOwner(labelFor(r.name || r.emp_name, r.emp_id || r.employee_id), key),
    );
    const eligRow = (elig?.data || []).find((e) => sameOwner(labelFor(e.name, e.empId), key));
    const mine = all.filter((x) => sameOwner(T(x.r[1]), key));
    const asTech = all.filter(
      (x) => sameOwner(T(x.r[4]), key) && !sameOwner(T(x.r[1]), key),
    );
    const te = teRows.find((t) => sameOwner(t.label || t.name, key));
    const techName = String(
      rosterRow?.appraiser_tech_ed ||
        master?.appraiser ||
        master?.rawEmployee?.appraiser_tech_ed ||
        "",
    ).trim();
    const sec = (title, body) =>
      `<div style="margin-top:8px"><div style="font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#102a43">${escHtml(title)}</div><div>${body}</div></div>`;
    const none = '<span style="color:#15803d">Nothing pending ✓</span>';
    const items = (k) => {
      const a = mine.filter((x) => x.k === k);
      return a.length
        ? a
            .map(
              (x) =>
                `${escHtml(T(x.r[2]))}: ${escHtml(T(x.r[3]))}${T(x.r[5]) !== "—" ? ` (${escHtml(T(x.r[5]))})` : ""}`,
            )
            .join("<br>")
        : none;
    };
    let h = `<b style="font-size:13px">${escHtml(name)}</b>${master || rosterRow ? "" : ' <span style="color:#6b7280">(not in the employee master)</span>'}`;
    if (master || rosterRow) {
      const des = master?.designation || master?.rawEmployee?.designation || "";
      const st = master ? statusOf(master) : "";
      const loc = master ? locOf(master) : "";
      const comp = rosterRow
        ? String(
            rosterRow.delegation_comp_manager || rosterRow.comp_manager || "",
          ).trim()
        : "";
      h += sec(
        "Employee",
        `${[des, st, loc].filter(Boolean).map(escHtml).join(" · ") || "—"}<br>Tech-ED: ${escHtml(labelOf(techName) || "—")} · Comp Manager: ${escHtml(labelOf(comp) || (rosterRow ? "blank" : "—"))}`,
      );
    }
    if (eligRow)
      h += sec(
        "Eligibility",
        `${escHtml(statusOf(eligRow) || "—")}${mine.some((x) => x.k === "elig") ? `<br>${escHtml(T(mine.find((x) => x.k === "elig").r[3]))}` : ""}`,
      );
    if (mine.some((x) => x.k === "pay")) h += sec("Payroll", items("pay"));
    h += sec("Delegation", items("del"));
    const bt =
      te || (techName ? teRows.find((t) => sameOwner(t.name, techName)) : null);
    let bud = items("bud");
    if (bt)
      bud = `${bt.budget == null ? `<span style="color:#b7791f">Budget not given</span> for ${escHtml(bt.label || bt.name)}` : `Budget ${inr(bt.budget)} for Tech-ED ${escHtml(bt.label || bt.name)}, used ${pct(bt.used)}%`}${bud.includes("Nothing") ? "" : `<br>${bud}`}`;
    h += sec("Budget", bud);
    const reqs = [
      ...mine.filter((x) => x.k === "req"),
      ...asTech.filter((x) => x.k === "req"),
    ];
    h += sec(
      "Requests",
      reqs.length
        ? reqs
            .map((x) => `${escHtml(T(x.r[2]))}: ${escHtml(T(x.r[3]))}`)
            .join("<br>")
        : none,
    );
    h += sec("Letters", items("let"));
    if (te)
      h += sec(
        "As Tech-ED",
        `Team size ${te.team}${asTech.length ? `<br>${asTech.length} open item${asTech.length === 1 ? "" : "s"} in the team` : ""}`,
      );
    return `${h}<div style="margin-top:8px;color:#6b7280;font-size:11px">Read-only.</div>`;
  };

  /* ---- HR Assistant: answers come from the list on the left ---- */
  const ask = (text) => {
    const q = String(text || "").toLowerCase();
    const days = (x) => {
      const n = parseInt(T(x.r[5]), 10);
      return Number.isNaN(n) ? -1 : n;
    };
    const te = (x) => T(x.r[4]);
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    let out = "";
    const personKey = findPerson(q);
    const byName = all.filter(
      (x) => q && keysOf(T(x.r[1])).some((k) => k.length > 2 && q.includes(k)),
    );
    const teName = [...new Set(all.map(te).filter((n) => n && n !== "—"))].find(
      (n) => keysOf(n).some((k) => k.length > 2 && q.includes(k)),
    );
    if (!all.length)
      out = "Nothing needs attention for this location right now.";
    else if (/pending for each|each tech|per tech|by tech/.test(q)) {
      const c = {};
      all.forEach((x) => {
        const t = te(x);
        if (t && t !== "—") c[t] = (c[t] || 0) + 1;
      });
      out = `Open items by Tech-ED: ${Object.keys(c)
        .sort((a, b) => c[b] - c[a])
        .map((t) => `<b>${esc(t)}</b> ${c[t]}`)
        .join(" · ")}.`;
    } else if (
      personKey &&
      !/pending|waiting|open for|who has|\bwhy\b|listed|reason/.test(q)
    ) {
      out = profile(personKey);
    } else if (/pending|waiting|open for/.test(q) && teName) {
      const mine = all.filter((x) => te(x) === teName);
      out = `<b>${esc(teName)}</b> has ${mine.length} open item${mine.length === 1 ? "" : "s"}: ${mine.map((x) => `${esc(T(x.r[1]))} › ${esc(T(x.r[2]))}`).join(", ")}.`;
    } else if (/\bwhy\b|listed|reason/.test(q) && byName.length) {
      out = `<b>${esc(T(byName[0].r[1]))}</b> is listed because: ${byName.map((x) => `${esc(T(x.r[2]))} — ${esc(T(x.r[3]))}`).join("; ")}. Resolve in ${esc(SCREENS[byName[0].k].open)}.`;
    } else if (/no comp manager|without comp|blank/.test(q)) {
      const m = all.filter((x) => T(x.r[2]) === "No Comp Manager");
      out = m.length
        ? `<b>${m.length}</b>: ${m.map((x) => esc(T(x.r[1]))).join(", ")}.`
        : "Everyone in this location has a Comp Manager.";
    } else if (/oldest|old|long/.test(q)) {
      const m = all.slice().sort((a, b) => days(b) - days(a))[0];
      out =
        days(m) < 0
          ? "Only some items carry an age (requests do); the others have none to compare."
          : `Oldest item: <b>${esc(T(m.r[1]))}</b> in ${esc(SCREENS[m.k].label)} (${esc(T(m.r[3]))}), waiting ${esc(T(m.r[5]))}.`;
    } else if (/most|who|tech/.test(q)) {
      const c = {};
      all.forEach((x) => {
        const t = te(x);
        if (t && t !== "—") c[t] = (c[t] || 0) + 1;
      });
      const top = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
      out = top
        ? `<b>${esc(top)}</b> has the most open items: ${c[top]}.`
        : "No open item is linked to a Tech-ED.";
    } else if (/first|priority|attention|start/.test(q)) {
      const lead = ORDER.map((k) => [k, byScreen[k].length])
        .filter(([, n]) => n)
        .sort((a, b) => b[1] - a[1])[0];
      const failedLetters = byScreen.let.filter(
        (r) => T(r[2]) === "Failed",
      ).length;
      out = `Largest pile: <b>${lead[1]} in ${esc(SCREENS[lead[0]].label)}</b>.${failedLetters ? ` Also <b>${failedLetters}</b> failed letter(s) to resend.` : ""}`;
    } else if (/eligib/.test(q)) {
      out = `<b>${byScreen.elig.length}</b> employees need action in Eligibility List › Action needed.`;
    } else if (/deleg/.test(q)) {
      const d = byScreen.del;
      out = `<b>${d.length}</b> in Delegation: ${d.filter((r) => T(r[2]) === "No Comp Manager").length} with no Comp Manager, ${d.filter((r) => T(r[2]) === "Comp Manager inactive").length} with an inactive Comp Manager, ${d.filter((r) => T(r[2]) === "Awaiting Appraisal Sheet").length} waiting for the Appraisal Sheet to be generated.`;
    } else if (/letter/.test(q)) {
      const l = byScreen.let;
      out = `<b>${l.length}</b> letters need action: ${l.filter((r) => T(r[2]) === "Failed").length} failed, ${l.filter((r) => T(r[2]) === "Reviewed").length} reviewed and ready to send, ${l.filter((r) => T(r[2]) === "Alert").length} with the sheet changed after the letter was made.`;
    } else if (/payroll|no pay/.test(q)) {
      const n = byScreen.pay;
      out = n.length
        ? `<b>${n.length}</b> employee${n.length === 1 ? "" : "s"} with no payroll history (upload it in Payroll Upload): ${n.map((r) => esc(T(r[1]))).join(", ")}.`
        : "Everyone in this cycle has payroll history.";
    } else if (/designation/.test(q)) {
      const n = byScreen.des;
      out = n.length
        ? `<b>${n.length}</b> active designation${n.length === 1 ? "" : "s"} not mapped in Designation Master: ${n.map((r) => esc(T(r[1]))).join(", ")}.`
        : "Every active designation is mapped.";
    } else if (/budget/.test(q)) {
      const b = byScreen.bud;
      out = b.length
        ? `<b>${b.length}</b> Tech-ED with no budget given: ${b.map((r) => esc(T(r[1]))).join(", ")}.`
        : "Every Tech-ED has a budget.";
    } else if (/request/.test(q)) {
      out = `<b>${byScreen.req.length}</b> requests are waiting in the Request screen.`;
    } else {
      const sc = ORDER.find((k) =>
        q.includes(SCREENS[k].label.toLowerCase().split(" ")[0]),
      );
      out = sc
        ? `<b>${byScreen[sc].length}</b> open in ${esc(SCREENS[sc].label)}.`
        : "I can answer about a person, oldest items, who has the most, eligibility, no payroll, delegation, letters, budget and requests.";
    }
    setAnswer(out);
  };

  const teTotal = teRows.reduce((a, t) => a + t.team, 0);
  const locLabel = isAllLocations(location) ? "All locations" : location;
  const stateText = loading
    ? "Checking…"
    : checkedAt
      ? `Last Check: ${checkedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }).replace(/\s*([ap])\.?m\.?$/i, (_, x) => ` ${x.toUpperCase()}M`)}`
      : "";

  return (
    <div className="hrd">
      {noCycle && (
        <div className="hrd-warn">
          {locLabel} has no appraisal cycle yet, so there is nothing to track.
          Create or activate one in Appraisal Cycle Master.
        </div>
      )}
      {activeCycle?.payrollError && (
        <div className="hrd-warn" role="alert">
          {activeCycle.payrollError}
        </div>
      )}
      {failed.length > 0 && (
        <div className="hrd-warn">
          Could not load: {failed.join(", ")}. Those counts are left out, not
          shown as zero. Use “Check Again”.
          {[
            status.elig?.s === "error" && `Eligibility: ${status.elig.msg}`,
            status.del?.s === "error" && `Delegation: ${status.del.msg}`,
            status.req?.s === "error" && `Requests: ${status.req.msg}`,
            status.cycle?.s === "error" && `Cycle: ${status.cycle.msg}`,
            status.des?.s === "error" && `Designation: ${status.des.msg}`,
            status.pay?.s === "error" && `Payroll: ${status.pay.msg}`,
            budget.error &&
              `Budget: ${typeof budget.error === "string" ? budget.error : budget.error?.message || "failed"}`,
          ]
            .filter(Boolean)
            .map((m) => (
              <div key={m} style={{ marginTop: 4, fontWeight: 400 }}>
                {m}
              </div>
            ))}
        </div>
      )}

      <div className="hrd-cols">
        <div className="hrd-stack">
          <section className="hrd-card">
            <div className="hrd-ag">
              {activeCycle && (
                <>
                  <span className="hrd-cycname">
                    Appraisal Cycle:<b>{cycleName}</b>
                  </span>
                  <div
                    className={`hrd-stp${step > 0 ? " run" : ""}`}
                    style={{ "--n": step }}
                  >
                    {step > 0 && (
                      <span
                        className="hrd-run shine"
                        style={{
                          width: `${step * 25}%`,
                          "--n": step,
                          background: `linear-gradient(90deg, ${STEP_COLORS.slice(0, step + 1).join(", ")})`,
                        }}
                      />
                    )}
                    {STEPS.map((s, i) => (
                      <div
                        key={s}
                        className={i < step ? "done" : i === step ? "on" : ""}
                      >
                        <i />
                        {s}
                      </div>
                    ))}
                  </div>
                </>
              )}
              <div className="hrd-agr">
                <div className="hrd-agt">{stateText}</div>
                <button
                  type="button"
                  className="hrd-btn"
                  onClick={() => load(true)}
                  disabled={loading}
                >
                  Check Again
                </button>
              </div>
            </div>
            <div className="hrd-cb">
              <div className="hrd-strip">
                <button
                  type="button"
                  className={`hrd-pillb${sel === "all" ? " on" : ""}`}
                  onClick={() => setSel("all")}
                >
                  All <b>{total}</b>
                </button>
                {ORDER.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`hrd-pillb${sel === k ? " on" : ""}${errored[k] ? " e" : byScreen[k].length ? "" : " z"}`}
                    onClick={() => setSel(k)}
                  >
                    {SCREENS[k].label}{" "}
                    <b>{errored[k] ? "!" : byScreen[k].length}</b>
                  </button>
                ))}
              </div>
              <div className="hrd-detail">
                {loading && !all.length ? (
                  <div className="hrd-muted">Loading…</div>
                ) : (
                  <Grid
                    key={`${location}|${sel}`}
                    cols={COLS}
                    rows={gridRows}
                  />
                )}
              </div>
            </div>
          </section>

          {(sel === "all" || sel === "bud") && (
            <section className="hrd-card">
              <div className="hrd-ch">
                <h3>Tech-ED — team and budget</h3>
                <span className="hrd-nt">Budget not given is flagged</span>
              </div>
              {budget.error ? (
                <div className="hrd-muted">
                  Budget could not be loaded. Use “Check Again”.
                </div>
              ) : budget.loading && !teRows.length ? (
                <div className="hrd-muted">Loading…</div>
              ) : !teRows.length ? (
                <div className="hrd-muted">
                  No Tech-ED budget data for {locLabel}.
                </div>
              ) : (
                <Grid
                  key={location}
                  cols={["Tech-ED", "Team size", "Budget", "Used"]}
                  numCols={[1, 2]}
                  rows={teRows.map((t) => [
                    C(t.label || t.name),
                    C(t.team),
                    t.budget == null
                      ? pill("Not given", "a")
                      : C(inr(t.budget)),
                    t.used == null
                      ? C("—")
                      : C(
                          `${pct(t.used)}%`,
                          <>
                            <span className="hrd-sb">
                              <i
                                className={t.used > 90 ? "w" : ""}
                                style={{ width: `${Math.min(t.used, 100)}%` }}
                              />
                            </span>
                            {pct(t.used)}%
                          </>,
                        ),
                  ])}
                  foot={["Total", String(teTotal), "", ""]}
                />
              )}
            </section>
          )}
        </div>

        <div className="hrd-stack">
          <section className="hrd-card hrd-card-ask">
            <div className="hrd-ch">
              <h3>Ask the HR Assistant</h3>
              <span className="hrd-help" ref={helpRef}>
                <button
                  type="button"
                  className="hrd-help-btn"
                  aria-label="What can I ask?"
                  title="What can I ask?"
                  aria-expanded={helpOpen}
                  onClick={() => setHelpOpen((v) => !v)}
                >
                  <Info size={15} />
                </button>
                {helpOpen && (
                  <div className="hrd-help-pop" role="dialog" aria-label="What can I ask?">
                    <div className="hd">What can I ask?</div>
                    <p className="lead">
                      Answers come only from the list on the left, for the selected location and cycle. Nothing is changed.
                    </p>
                    {ASK_HELP.map((g) => (
                      <div key={g.h} className="grp">
                        <b>{g.h}</b>
                        {g.t && <span>{g.t}</span>}
                        {g.ask && (
                          <div className="q">
                            {g.ask.map((x) => (
                              <button
                                key={x}
                                type="button"
                                onClick={() => {
                                  setHelpOpen(false);
                                  setSugOpen(false);
                                  setQuestion(x);
                                  ask(x);
                                }}
                              >
                                {x}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </span>
            </div>
            <div className="hrd-cb hrd-ask">
              <div className="in">
                <input
                  value={question}
                  placeholder="Type a name or a topic, e.g. budget, delegation"
                  autoComplete="off"
                  onChange={(e) => {
                    setQuestion(e.target.value);
                    setSugOpen(true);
                  }}
                  onFocus={() => setSugOpen(true)}
                  onBlur={() => setTimeout(() => setSugOpen(false), 120)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSugOpen(false);
                    if (e.key === "Enter") {
                      setSugOpen(false);
                      ask(question);
                    }
                  }}
                />
                <button
                  type="button"
                  className="hrd-btn go"
                  onClick={() => {
                    setSugOpen(false);
                    ask(question);
                  }}
                >
                  Ask
                </button>
                {sugOpen && hasSuggestions && (
                  <div className="hrd-sg">
                    {suggestions.insights.length > 0 && (
                      <div className="hd">Insights</div>
                    )}
                    {suggestions.insights.map((t) => (
                      <div
                        key={`i-${t.h}`}
                        className="it"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pick(t.h);
                        }}
                      >
                        <b>{t.h}</b>
                        <span>{t.v}</span>
                      </div>
                    ))}
                    {suggestions.people.length > 0 && (
                      <div className="hd">People</div>
                    )}
                    {suggestions.people.map((p) => (
                      <div
                        key={`p-${p.name}`}
                        className="it"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pick(p.name);
                        }}
                      >
                        <b>{p.name}</b>
                        <span>{p.line}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div
                className="hrd-ans"
                dangerouslySetInnerHTML={{
                  __html:
                    answer ||
                    "Type a name or a topic. Answers come from the list on the left. Click \u24D8 to see what you can ask.",
                }}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default HrDashboardPage;