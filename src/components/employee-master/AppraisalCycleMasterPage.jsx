import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useAccess } from "@/lib/access-store";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import {
  LETTERS_DEMO,
  clearLettersForCycle,
  generateLettersForCycle,
  syncLetterState,
  useLettersStats,
} from "@/lib/letters-store";
import { useAppraisal } from "@/lib/appraisal-store";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { LocationMasterControl } from "@/components/employee-master/LocationMasterControl";
import { matchesLocation } from "@/lib/location-store";
import {
  FilterStatus,
  FilterTh,
  ResizableCols,
  filterTableCss,
  resizableTableStyle,
  useColumnResize,
  useTableFilters,
} from "./FilterableTable";
import {
  cycleNameLocation,
  cycleNameWithoutLocation,
  withCycleLocation,
} from "@/lib/cycle-name";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/* ============================================================
   CONFIG  (Appraisal_Cycle_v15 reference)
   ============================================================ */

const TYPES = ["Annual", "Mid-Year", "Exceptional", "New Joiner"];
// HR Config: default process per cycle type. HR can change it at set up.
const DEFAULT_PROCESS = {
  Annual: "Annual",
  "Mid-Year": "Annual",
  Exceptional: "Exceptional",
  "New Joiner": "None",
};
const PROCESSES = [
  ["Annual", "Annual"],
  ["Exceptional", "Exceptional"],
  ["None", "No process"],
];
// A location can have only one unarchived Annual-process cycle at a time.
// Right panel width (px): default, limits, and the step used by the + / - buttons.
const PANEL_DEFAULT = 320;
const PANEL_MIN = 260;
const PANEL_MAX = 380;
const PANEL_STEP = 60;

// Closing is not enough; the previous cycle must be archived first.
// Cancelled cycles are terminal and cannot be archived, so they do not block.
// Exceptional and New Joiner cycles have no such limit.
const ENFORCE_ONE_OPEN_ANNUAL = true;
const OPEN_CYCLE_STATUSES = ["Upcoming", "Active", "Closed"];

// The setup form's All option creates one separate cycle for every active
// Location Master location. The existing global Annual cycle remains separate.
const ALL_CYCLE_LOCATIONS = "All";
const isAllCycleLocation = (value) => {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  return !v || v === "all" || v === "all locations";
};
const locationLabel = (value) =>
  isAllCycleLocation(value) ? "All Locations" : String(value).trim();
// A legacy All Locations cycle covers every location. Otherwise only
// cycles for the same named location share a validation scope.
const sameLocationScope = (a, b) =>
  isAllCycleLocation(a) ||
  isAllCycleLocation(b) ||
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

const MON = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const formatDate = (value) => {
  if (!value) return "—";
  const p = String(value).slice(0, 10).split("-");
  if (p.length < 3) return value;
  return `${p[2]} ${MON[Number(p[1]) - 1]} ${p[0]}`;
};

// Return the full month name from an ISO date without timezone shifts.
const monthFromDate = (value) => {
  if (!value) return "";
  const [year, month] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || month < 1 || month > 12) return "";
  return new Date(year, month - 1, 1).toLocaleString("en-US", {
    month: "long",
  });
};

// The type starts the name, after any "<Location> - " prefix.
const typeOf = (name) =>
  TYPES.find((t) =>
    cycleNameWithoutLocation(name).toLowerCase().startsWith(t.toLowerCase()),
  ) || "Annual";
/* Cycle grid columns: header filter (same as Employee Master) + drag-to-resize. */
const CYCLE_COLS = [
  { key: "id", label: "ID", kind: "text", get: (c) => String(c.id ?? "") },
  {
    key: "name",
    label: "Cycle",
    kind: "text",
    get: (c) => cycleNameWithoutLocation(c.name),
  },
  {
    key: "process",
    label: "Process",
    kind: "text",
    get: (c) => procLabel(c.process),
  },
  {
    key: "effective",
    label: "Effective Date",
    kind: "text",
    get: (c) => formatDate(c.effective),
    sort: (c) => String(c.effective || ""),
  },
  {
    key: "start",
    label: "Start Date",
    kind: "text",
    get: (c) => formatDate(c.start),
    sort: (c) => String(c.start || ""),
  },
  {
    key: "end",
    label: "Close Date",
    kind: "text",
    get: (c) => formatDate(c.end),
    sort: (c) => String(c.end || ""),
  },
  {
    key: "status",
    label: "Status",
    kind: "text",
    get: (c) => String(statusOf(c) ?? ""),
  },
  {
    key: "next",
    label: "Next",
    kind: "text",
    get: (c) =>
      nextBtns(c)
        .map((b) => b.name)
        .join(" / ") || (c.archived ? "Done" : "—"),
  },
];
const CYCLE_COL_KEYS = [
  "id",
  "name",
  "process",
  "effective",
  "start",
  "end",
  "status",
  "next",
  "actions",
];
const CYCLE_COL_W = {
  id: 70,
  name: 150,
  process: 110,
  effective: 110,
  start: 110,
  end: 110,
  status: 100,
  next: 110,
  actions: 110,
};

const procLabel = (p) => (p === "None" ? "No process" : p);

const SDESC = {
  Upcoming:
    "Cycle is set up. Update the Employee Master and upload payroll, then press Activate when ready.",
  Active:
    "Cycle is running. Do the steps in any order and as often as needed; press Close when the cycle is finished.",
  Closed:
    "Cycle is finished. HR can still correct data, with a reason, until the cutoff date set in HR Config; press Archive when done.",
  "Tech-ED Closed":
    "Tech-ED has finished. HR can still work on the cycle. Press Close Cycle when HR is finished, or Reopen For Correction to let Tech-ED correct something.",
};
const EDESC = {
  Upcoming:
    "Cycle is set up on the Exceptional process. HR moves it manually; none of the Annual steps apply.",
  Active:
    "Cycle is running. Rows are worked on the Exceptional grid; press Close when it is finished.",
  Closed:
    "Cycle is finished. Press Archive when done; the employees are released when it is archived.",
};
const BDESC = {
  activate:
    "Starts the cycle and triggers the Eligibility List. Needs the Employee Master updated and payroll differences resolved or ignored. From now on Employee Master changes go to the Change list.",
  techclose:
    "Optional first close. Marks the cycle as finished for Tech-ED; the cycle stays Active for HR. You can close the cycle directly without this step.",
  techreopen:
    "Takes the cycle back from Tech-ED Closed so Tech-ED can correct something. The cycle stays Active.",
  reopencycle:
    "Switches this Closed cycle back to Active. Only the read-only lock is lifted; nothing else changes.",
  close:
    "Closes the cycle (Active → Closed). A window shows what is still pending; you choose Close anyway or Don't close yet.",
  archive:
    "The final Appraisal Sheet values move into Payroll Data for this cycle (used as last year's values next cycle) and the cycle is cleared from the Appraisal Sheet and Detail screen. The cycle becomes read-only and cannot be reopened. A window shows what is still pending first.",
  generate:
    "One row per eligible employee; feeds the Detail screen. Comp Manager defaults to the Tech-ED of each employee; Delegation can change it later. Runs once; after it, any change goes to the Change list. Nothing blocks this step.",
};
const BTN = {
  Upcoming: { k: "activate", name: "Activate", to: "Active" },
  Active: { k: "close", name: "Close Cycle", to: "Closed" },
  Closed: { k: "archive", name: "Archive", to: "Archived" },
};
const BTN_TECH_CLOSE = {
  k: "techclose",
  name: "Close For Tech-ED",
  to: "Tech-ED Closed",
};
const BTN_TECH_REOPEN = {
  k: "techreopen",
  name: "Reopen For Correction",
  to: "Active",
};
const BTN_REOPEN = { k: "reopen", name: "Reopen Cycle", to: "Active" };

// Step / pending buttons -> tab key passed to onNavigate (EmployeeMaster decides what exists).
const NAV_TAB = {
  "go-em": "roster",
  "go-up-em": "payroll-upload",
  "go-pay": "payroll-data",
  "go-up-pay": "payroll-upload",
  "go-el": "eligibility",
  "go-dl": "delegation",
  "go-cl": "team-changes",
  "go-mm": "team-changes",
  "go-ap": "appraisal-sheet",
  "go-lt": "letters",
  "go-up-fr": "payroll-upload",
};
const PEND_NAV = {
  rt: "go-ap",
  lt: "go-lt",
  co: "go-ap",
  cl: "go-cl",
  mm: "go-mm",
  el: "go-el",
};

/* ============================================================
   PURE HELPERS
   ============================================================ */

const statusOf = (c) => (c.archived ? "Archived" : c.status);
const isOpenCycle = (c) =>
  ["Upcoming", "Active", "Closed", "Open"].includes(statusOf(c));
const isHidden = (c) => c.status === "Cancelled" || c.status === "Deleted";
// New Joiner cycles intentionally use "No process", but still need the same
// data-setup workflow and lifecycle as Annual cycles.
const isNewJoinerWorkflow = (c) =>
  c?.type === "New Joiner" && c?.process === "None";
const isExceptionalWorkflow = (c) => c?.process === "Exceptional";
const hasSetupWorkflow = (c) =>
  c?.process === "Annual" || isNewJoinerWorkflow(c) || isExceptionalWorkflow(c);
// Active Annual cycle that Tech-ED has finished (the cycle itself stays Active).
const isTechEdClosed = (c) =>
  !!c &&
  c.status === "Active" &&
  !c.archived &&
  c.process === "Annual" &&
  !!c.techEdClosed;
// What the person sees as the status: Active splits into Active / Tech-ED Closed.
const shownStatus = (c) => (isTechEdClosed(c) ? "Tech-ED Closed" : statusOf(c));
// The buttons that move a cycle on (first one is the main one).
//   Active:          Close For Tech-ED (optional)  |  Close Cycle
//   Tech-ED Closed:  Close Cycle                   |  Reopen For Correction
//   Closed:          Archive                       |  Reopen Cycle
const nextBtns = (c) => {
  if (
    !c ||
    c.archived ||
    (!hasSetupWorkflow(c) && c.process === "None") ||
    isHidden(c)
  )
    return [];
  if (c.status === "Active" && c.process === "Annual")
    return isTechEdClosed(c)
      ? [BTN.Active, BTN_TECH_REOPEN]
      : [BTN_TECH_CLOSE, BTN.Active];
  if (c.status === "Closed") return [BTN.Closed, BTN_REOPEN];
  return BTN[c.status] ? [BTN[c.status]] : [];
};
const nextBtn = (c) => nextBtns(c)[0] || null;

const rule = (label, ok, txt, act = "") => ({
  label,
  ok,
  txt,
  kind: ok ? "ok" : "no",
  act,
});
const allOk = (rs) => rs.every((x) => x.ok);
const missingPay = (w) =>
  Math.max(0, (w.emCount || 0) - (w.payHave || 0) - (w.payIgnored || 0));

function Modal({ title, onClose, children, footer, error, wideModal }) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div
      className="acx-ov"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="acx-md" style={wideModal ? { width: 560 } : undefined}>
        <div className="mh">
          <b>{title}</b>
          <button type="button" className="x" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="mb">{children}</div>
        {error && <div className="acx-err">{error}</div>}
        <div className="mf">{footer}</div>
      </div>
    </div>
  );
}

/* ============================================================
   COMPONENT

   Optional props (all safe to omit):
   - onNavigate(tabKey)       open another screen / tab
   - pendingItems             [{k,label,n,sub}] for the selected cycle
   - cycleStats               { [cycleId]: { emUpdated, emCount, emNew, emChanged,
                                payHave, payIgnored, notIncluded, eligible,
                                sheetGenerated, sheetRows,
                                letters:{gen,toSend,sent,dropped} } }
   - onGenerateSheet(cycle)   async; called by "Generate Appraisal Sheet"
   - defaultProcess           { Annual, "Mid-Year", Exceptional, "New Joiner" } from HR Config
   ============================================================ */

export function AppraisalCycleMasterPage({
  onNavigate,
  canNavigate,
  pendingItems = [],
  cycleStats = null,
  onGenerateSheet,
  defaultProcess = null,
}) {
  const user = useCatalystUser();
  const access = useAccess();
  // Cycle Master has its own All Locations inventory filter, independent of
  // the universal header location used by operational screens.
  const [selectedCycleLocation, setSelectedCycleLocation] =
    useState(ALL_CYCLE_LOCATIONS);
  const canManageCycles =
    (access.role === "hr" || access.role === "locationHr") &&
    access.canScreen("cycleMaster", "edit");
  const canAudit = access.canAction("viewAudit");
  const DPROC = useMemo(
    () => ({ ...DEFAULT_PROCESS, ...(defaultProcess || {}) }),
    [defaultProcess],
  );

  const [rawCycles, setCycles] = useState([]);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);
  const [genBusy, setGenBusy] = useState(false); // letters are being generated (automatically, when a cycle is closed)
  const [genBusyCycle, setGenBusyCycle] = useState(""); // the cycle those letters are for
  const autoLettersTried = useRef(new Set()); // cycles already tried in this visit: never loops
  const lettersRef = useRef({}); // latest letters stats, read by the effect below
  const bannerRef = useRef(null);
  const [canReuseExistingCycleData, setCanReuseExistingCycleData] =
    useState(false);

  // screen state
  const [sel, setSel] = useState(null);
  const [type, setType] = useState("Annual");
  const [q, setQ] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(5);

  // panel state
  const [tab, setTab] = useState("chg");
  const [pk, setPk] = useState({ chg: "all", aud: "all" });
  const [notes, setNotes] = useState(false);
  const [noteText, setNoteText] = useState(() => {
    try {
      return localStorage.getItem("cycle_notes") || "";
    } catch {
      return "";
    }
  });
  const [fold, setFold] = useState(() => {
    try {
      return localStorage.getItem("cycle_panel_fold") === "1";
    } catch {
      return false;
    }
  });
  const [panelW, setPanelW] = useState(() => {
    try {
      return Math.max(
        PANEL_MIN,
        Math.min(PANEL_MAX, Number(localStorage.getItem("cycle_panel_w_v2")) || PANEL_DEFAULT),
      );
    } catch {
      return PANEL_DEFAULT;
    }
  });
  const dragRef = useRef(null);

  // modals
  const [editCycle, setEditCycle] = useState(null);
  const [editForm, setEditForm] = useState({
    process: "Annual",
    effective: "",
    start: "",
    end: "",
    location: ALL_CYCLE_LOCATIONS,
  });
  // Active Location Master locations for the cycle's Location field.
  const [cycleLocations, setCycleLocations] = useState([]);
  const [cycleLocationsError, setCycleLocationsError] = useState("");
  useEffect(() => {
    let alive = true;
    payrollCycleRequest("locations")
      .then((rows) => {
        if (!alive) return;
        const names = (Array.isArray(rows) ? rows : [])
          .filter(
            (row) =>
              String(row.status || "Active").toLowerCase() !== "inactive",
          )
          .map((row) => String(row.location_name || "").trim())
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b));
        setCycleLocations(names);
        setCycleLocationsError("");
      })
      .catch((error) => {
        if (alive)
          setCycleLocationsError(
            error?.message || "Could not load Location Master.",
          );
      });
    return () => {
      alive = false;
    };
  }, []);
  const [remarksCycle, setRemarksCycle] = useState(null);
  const [remarksText, setRemarksText] = useState("");
  const [cancelCycle, setCancelCycle] = useState(null);
  const [cancelText, setCancelText] = useState("");
  const [newCycleOpen, setNewCycleOpen] = useState(false);
  const thisYear = new Date().getFullYear();
  const blankNew = {
    type: "Annual",
    year: thisYear,
    past: false,
    process: "Annual",
    effective: "",
    start: "",
    end: "",
    remarks: "",
    // One logical cycle setup applies to every active location. The
    // location-specific cycle IDs remain internal so existing eligibility,
    // delegation, appraisal and budget records keep their foreign-key links.
    location: "",
  };
  const [newForm, setNewForm] = useState(blankNew);
  const [confirm, setConfirm] = useState(null); // { kind, cycle }
  const [confirmRemark, setConfirmRemark] = useState("");
  const [modalError, setModalError] = useState("");
  const [generatedByCycle, setGeneratedByCycle] = useState({});
  const { rows: sheetRows } = useAppraisal();

  const showBanner = (title, body, error = false) =>
    setBanner({ title, body, error });
  // The banner sits at the top of the screen: bring it into view so a result or
  // error is not missed when the person clicked a button further down.
  useEffect(() => {
    if (
      banner &&
      bannerRef.current &&
      typeof bannerRef.current.scrollIntoView === "function"
    ) {
      bannerRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [banner]);

  /* ---------------- data ---------------- */

  const loadData = useCallback(async () => {
    const [cycleResult, auditResult] = await Promise.allSettled([
      payrollCycleRequest("cycles"),
      payrollCycleRequest("audit"),
    ]);
    if (cycleResult.status === "rejected") throw cycleResult.reason;
    const cycleRows = cycleResult.value;
    // Audit needs payroll access; without it the cycles still show.
    const auditRows =
      auditResult.status === "fulfilled" ? auditResult.value : [];
    setCycles(cycleRows);
    setAudit(
      auditRows.map((e) => ({
        id: e.id,
        cycleId: e.cycleId,
        cycle: e.cycle,
        action: e.field,
        changedBy: e.user,
        changedAt: e.time,
        details: e.details,
        remarks: e.remarks,
      })),
    );
    setLoadError("");
    setRefreshError("");
  }, []);

  useEffect(() => {
    let mounted = true;
    loadData()
      .catch((error) => mounted && setLoadError(error.message))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [loadData]);

  // Use backend values when present, otherwise derive them from the name.
  const cycles = useMemo(
    () =>
      rawCycles.map((c) => {
        const t = c.type || typeOf(c.name);
        return {
          ...c,
          type: t,
          process: c.process || DPROC[t],
          effective: c.effective || c.start || "",
          cancelReason: c.cancelReason || "",
        };
      }),
    [rawCycles, DPROC],
  );

  const current = useMemo(
    () => cycles.find((c) => c.id === sel) || null,
    [cycles, sel],
  );
  // Letters already generated (by anyone) are kept on the server. Only the
  // selected cycle's copy is loaded (one small file), never every location's.
  useEffect(() => {
    if (
      current &&
      !current.archived &&
      (current.status === "Active" || current.status === "Closed")
    )
      syncLetterState({
        cycles: [{ id: current.id, location: current.location }],
      });
  }, [current?.id, current?.status, current?.archived, current?.location]);
  const statsFor = (c) => (c && cycleStats && cycleStats[c.id]) || null;
  // Letters step: live counts from the shared Letters store (the same state the
  // Letters screen under Operation shows). A cycleStats prop still wins if given.
  const lettersByCycle = useLettersStats();
  lettersRef.current = lettersByCycle;
  const NO_LETTERS = {
    gen: false,
    toSend: 0,
    sent: 0,
    dropped: 0,
    outOfDate: 0,
    missing: 0,
    total: 0,
  };
  const lettersOf = (c) =>
    statsFor(c)?.letters || (c && lettersByCycle[String(c.id)]) || NO_LETTERS;

  /* Whether the selected Active cycle's Eligibility List and Delegation list
     are generated, so each step shows "Generate" until it is and "Open"
     after. setupStatus[cycleId] = { eligibility, delegation }:
       eligibility: { generated, total } (generated = Apply Criteria has run,
                    which is how the list is created, once per cycle)
       delegation:  number of saved Delegation rows
     Either is null when it could not be read (the step then keeps its "Open"
     button). A cycle with no entry yet is still being checked. */
  const [setupStatus, setSetupStatus] = useState({});
  const [setupBusy, setSetupBusy] = useState(""); // "gen-dl" | ""
  const isActiveSetupCycle = (c) => !!c && c.status === "Active" && !c.archived;

  const loadSetupStatus = useCallback(async (cycleId) => {
    if (!cycleId) return;
    const [eligibility, delegation, sheet] = await Promise.all([
      // _ts keeps this read out of the shared 15 s read cache, so returning
      // from the Eligibility screen always shows the current state.
      payrollCycleRequest("eligibility", {
        query: { cycleId, count: 1, _ts: Date.now() },
      })
        .then((data) =>
          data && typeof data.criteriaApplied === "boolean"
            ? {
                generated: data.criteriaApplied,
                total: Number(data.total) || 0,
              }
            : null,
        )
        .catch(() => null),
      // Saved on the server: is the Appraisal Sheet already generated?
      payrollCycleRequest("sheet-status", {
        query: { cycleId, _ts: Date.now() },
      })
        .then((data) =>
          data && typeof data.generated === "boolean"
            ? { generated: data.generated, rows: Number(data.rows) || 0 }
            : null,
        )
        .catch(() => null),
      catalystFetch(
        catalystFunctionUrl("accessapi") +
          "delegation?cycle=" +
          encodeURIComponent(cycleId),
        { method: "GET", cache: "no-store" },
      )
        .then((response) => response.json())
        .then((payload) =>
          payload && payload.ok && Array.isArray(payload.rows)
            ? payload.rows.length
            : null,
        )
        .catch(() => null),
    ]);
    setSetupStatus((previous) => ({
      ...previous,
      [cycleId]: { eligibility, delegation, sheet },
    }));
  }, []);

  const currentSetupCycleId = isActiveSetupCycle(current) ? current.id : "";
  useEffect(() => {
    if (!currentSetupCycleId) return undefined;
    loadSetupStatus(currentSetupCycleId);
    const refresh = () => loadSetupStatus(currentSetupCycleId);
    window.addEventListener("appraisal:cycle-updated", refresh);
    return () => window.removeEventListener("appraisal:cycle-updated", refresh);
  }, [currentSetupCycleId, loadSetupStatus]);

  // Letters are made by themselves when a cycle is CLOSED (there is no Generate
  // button): the people and their values (PB, RB, hike ...) come from the cycle's
  // Appraisal Sheet. This covers a cycle closed before this existed, or a run that
  // failed: a Closed cycle with no letters is tried once each time this screen is
  // opened. A cycle that never had a sheet is skipped silently.
  useEffect(() => {
    const c = current;
    if (!c || c.status !== "Closed" || c.archived || c.process !== "Annual")
      return undefined;
    const id = String(c.id);
    if (autoLettersTried.current.has(id)) return undefined;
    let cancelled = false;
    (async () => {
      // Load this cycle's saved letters first, so existing letters are not mistaken for none.
      await Promise.race([
        syncLetterState({ cycles: [{ id: c.id, location: c.location }] }),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (cancelled || autoLettersTried.current.has(id)) return;
      const L = lettersRef.current[id];
      if (L && L.gen && L.total > 0) return;
      autoLettersTried.current.add(id);
      generateLetters(c, true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    current?.id,
    current?.status,
    current?.process,
    current?.archived,
    current?.location,
  ]);

  // Pending items: use the prop when given, otherwise derive from cycleStats.
  const pendingList = (() => {
    if (pendingItems.length) return pendingItems;
    const c = current;
    if (!c || c.process !== "Annual" || c.archived || c.status === "Upcoming")
      return [];
    const w = statsFor(c);
    const out = [];
    if (w && w.emUpdated && !sourceCycleFor(c)) {
      const np = missingPay(w);
      const ni = w.notIncluded || 0;
      out.push({
        k: "mm",
        label: "Mismatch",
        n: np + ni,
        sub:
          np + ni
            ? `${np} with no payroll data · ${ni} not included (open Exceptional cycle)`
            : "None — all clear",
      });
    }
    const L = lettersOf(c);
    if (L.gen)
      out.push({
        k: "lt",
        label: "Letters to Send",
        n: L.toSend,
        sub: `${L.toSend} To send · ${L.sent} Sent · ${L.dropped} Dropped${L.outOfDate ? ` · ${L.outOfDate} Out of date` : ""}`,
      });
    return out;
  })();

  // All Locations shows every cycle (legacy global and location-scoped).
  // A concrete location shows only cycles created for that location.
  const locationCycles = useMemo(() => {
    if (isAllCycleLocation(selectedCycleLocation)) return cycles;
    return cycles.filter(
      (cycle) =>
        !isAllCycleLocation(cycle.location) &&
        matchesLocation(cycle.location, selectedCycleLocation),
    );
  }, [cycles, selectedCycleLocation]);

  const sourceCycleFor = (cycle) => {
    if (!cycle || isAllCycleLocation(cycle.location)) return null;
    const sourceName = cycleNameWithoutLocation(cycle.name)
      .trim()
      .toLowerCase();
    return (
      cycles.find(
        (candidate) =>
          candidate.id !== cycle.id &&
          isAllCycleLocation(candidate.location) &&
          String(statusOf(candidate) || "")
            .trim()
            .toLowerCase() === "archived" &&
          cycleNameWithoutLocation(candidate.name).trim().toLowerCase() ===
            sourceName,
      ) || null
    );
  };

  const baseRows = useMemo(() => {
    const s = q.toLowerCase();
    return locationCycles
      .filter((c) => c.type === type)
      .filter((c) => showHidden || !isHidden(c))
      .filter(
        (c) =>
          !s ||
          `${c.name} ${c.id} ${c.process} ${statusOf(c)}`
            .toLowerCase()
            .includes(s),
      )
      .sort(
        (a, b) =>
          (isOpenCycle(a) ? 0 : 1) - (isOpenCycle(b) ? 0 : 1) ||
          String(b.start || "").localeCompare(String(a.start || "")),
      );
  }, [locationCycles, type, showHidden, q]);
  const tf = useTableFilters(baseRows, CYCLE_COLS);
  const rz = useColumnResize(CYCLE_COL_W);
  const gridRows = tf.rows;

  // Keep the selected cycle inside the currently visible location scope.
  // Changing the System Location (including back to All Locations) always
  // re-picks the cycle shown in the side panel for that scope; otherwise the
  // previously chosen location's cycle stayed selected because it is also
  // part of the All Locations list.
  const lastLocationRef = useRef(selectedCycleLocation);
  useEffect(() => {
    if (!locationCycles.length) {
      setSel(null);
      return;
    }
    const locationChanged = lastLocationRef.current !== selectedCycleLocation;
    lastLocationRef.current = selectedCycleLocation;
    if (
      locationChanged ||
      !current ||
      current.type !== type ||
      !locationCycles.some((c) => c.id === sel)
    ) {
      const ofType = locationCycles.filter((c) => c.type === type);
      const first =
        // All Locations: prefer the cycle that covers every location.
        (isAllCycleLocation(selectedCycleLocation)
          ? ofType.find(
              (c) => isAllCycleLocation(c.location) && isOpenCycle(c),
            ) ||
            ofType.find((c) => isAllCycleLocation(c.location) && !isHidden(c))
          : null) ||
        ofType.find((c) => isOpenCycle(c)) ||
        ofType.find((c) => !isHidden(c));
      setSel(first?.id || null);
    }
  }, [locationCycles, type, current, sel, selectedCycleLocation]);

  const pages = Math.max(1, Math.ceil(gridRows.length / size));
  const safePage = Math.min(page, pages);
  const pageRows = gridRows.slice((safePage - 1) * size, safePage * size);

  const typeCount = (t) => {
    const a = locationCycles.filter(
      (c) => c.type === t && c.status !== "Deleted",
    );
    return { open: a.filter(isOpenCycle).length, total: a.length };
  };

  const remarksHistory = useMemo(
    () =>
      audit
        .filter(
          (e) =>
            e.cycleId === remarksCycle?.id &&
            (e.action === "Remarks changed" || e.action === "Created cycle"),
        )
        .map((e) => ({
          remarks: e.remarks || "",
          changedBy: e.changedBy,
          changedAt: e.changedAt,
        }))
        .reverse(),
    [audit, remarksCycle],
  );

  /* ---------------- rules ---------------- */

  // Only another Active cycle in the same location scope blocks this cycle.
  const otherActive = (c) =>
    cycles.find(
      (x) =>
        x.id !== c.id &&
        x.status === "Active" &&
        !x.archived &&
        // Cycles of different types (Annual, Exceptional ...) may be Active together.
        (x.type || "Annual") === (c.type || "Annual") &&
        sameLocationScope(x.location, c.location) &&
        !(
          isAllCycleLocation(x.location) !== isAllCycleLocation(c.location) &&
          cycleNameWithoutLocation(x.name).trim().toLowerCase() ===
            cycleNameWithoutLocation(c.name).trim().toLowerCase()
        ),
    );

  // Activate: Employee Master updated + payroll resolved (Annual process, when
  // data is supplied) + no other Annual cycle running + dates set.
  const activateRules = (c) => {
    const r = [];
    const w = statsFor(c);
    if (c.process === "Annual") {
      if (w) {
        const m = missingPay(w);
        r.push(
          rule(
            "Employee Master updated for this cycle",
            !!w.emUpdated,
            w.emUpdated
              ? `${w.emCount} employees · ${w.emNew} new · ${w.emChanged} changed`
              : "Not met: update the Employee Master for this cycle",
            w.emUpdated ? "" : "go-em",
          ),
        );
        if (!sourceCycleFor(c)) {
          r.push(
            rule(
              "Payroll differences resolved or ignored",
              !!w.emUpdated && m === 0,
              !w.emUpdated
                ? "Not met: update the Employee Master first"
                : m === 0
                  ? w.payIgnored
                    ? `All clear · ${w.payIgnored} ignored in Change list & Mismatch`
                    : `All ${w.emCount} employees have payroll data`
                  : `Not met: ${m} employees have no payroll data — resolve or ignore them in Change list & Mismatch`,
              w.emUpdated && m > 0 ? "go-mm" : "",
            ),
          );
        }
      }
    }
    const other = otherActive(c);
    r.push(
      rule(
        "No other cycle active",
        !other,
        other
          ? `Not met: close or archive ${other.name} first. Only one cycle of the same type per location scope can be Active at a time.`
          : "Met",
      ),
    );
    // Cycles on "No process" need only the effective date.
    const dOk =
      c.process === "None"
        ? !!c.effective
        : !!(c.effective && c.start && c.end && c.end > c.start);
    r.push(
      rule(
        "Dates set",
        dOk,
        dOk
          ? c.process === "None"
            ? `Effective ${formatDate(c.effective)}`
            : `Effective ${formatDate(c.effective)} · Start ${formatDate(c.start)} · Close ${formatDate(c.end)}`
          : c.process === "None"
            ? "The effective date is required"
            : "Effective, start and close dates are required; close must be after start",
      ),
    );
    return r;
  };

  /* ---------------- mutations (existing API) ---------------- */

  const mutateCycle = async (resource, body, successTitle, successMessage) => {
    if (!canManageCycles) {
      showBanner(
        "Permission denied",
        "HR role is required to administer appraisal cycles.",
        true,
      );
      return false;
    }
    setSaving(true);
    try {
      await payrollCycleRequest(resource, { method: "POST", body });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("appraisal:cycle-updated"));
      }
    } catch (error) {
      showBanner("Unable to save appraisal cycle", error.message, true);
      setSaving(false);
      return false;
    }
    try {
      await loadData();
    } catch (error) {
      setRefreshError(
        `The change was saved, but the latest data could not be refreshed: ${error.message}`,
      );
    }
    setSaving(false);
    showBanner(successTitle, successMessage);
    return true;
  };

  const snapshot = (items) => items.map((x) => `${x.label} ${x.n}`).join(", ");

  const runStep = async (c, kind, remark, pendingSnap) => {
    let ok = false;
    // Saved with the step in the same request; the server adds "Activate: …" etc.
    const stepRemark = [
      pendingSnap ? `Pending at that time: ${pendingSnap}` : "",
      remark ? `Remark: ${remark}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    if (kind === "activate")
      ok = await mutateCycle(
        `cycles/status/${c.id}`,
        { status: "Active", remark: stepRemark },
        "Cycle activated",
        `${c.name} is now Active.`,
      );
    else if (kind === "close")
      ok = await mutateCycle(
        `cycles/status/${c.id}`,
        { status: "Closed", remark: stepRemark },
        "Cycle closed",
        `${c.name} is now Closed.`,
      );
    else if (kind === "techclose")
      ok = await mutateCycle(
        `cycles/teched/${c.id}`,
        { techEdClosed: true, remark: stepRemark },
        "Closed for Tech-ED",
        `${c.name} is closed for Tech-ED. It is still Active for HR.`,
      );
    else if (kind === "techreopen")
      ok = await mutateCycle(
        `cycles/teched/${c.id}`,
        { techEdClosed: false, remark: stepRemark },
        "Reopened for correction",
        `${c.name} is open for Tech-ED again.`,
      );
    else if (kind === "reopen")
      ok = await mutateCycle(
        `cycles/status/${c.id}`,
        { status: "Active", remark: stepRemark },
        "Cycle reopened",
        `${c.name} is Active again.`,
      );
    else if (kind === "archive")
      ok = await mutateCycle(
        `cycles/archive/${c.id}`,
        { archived: true, remark: stepRemark },
        "Cycle archived",
        `${c.name} was archived.`,
      );
    else if (kind === "delete")
      ok = await mutateCycle(
        `cycles/delete/${c.id}`,
        {},
        "Cycle deleted",
        `${c.name} was deleted.`,
      );

    return ok;
  };

  const openConfirm = (kind, cycle) => {
    setConfirmRemark("");
    setModalError("");
    setConfirm({ kind, cycle });
  };

  const submitConfirm = async (reuseExistingCycleData = false) => {
    const { kind, cycle } = confirm;
    if (kind === "activate" && !allOk(activateRules(cycle))) {
      setModalError("These checks are not met.");
      return;
    }
    if (kind === "generate") {
      if (!onGenerateSheet) {
        setModalError("Generate Appraisal Sheet is not connected yet.");
        return;
      }
      setSaving(true);
      try {
        const result = await onGenerateSheet(cycle, { reuseExistingCycleData });
        setGeneratedByCycle((previous) => ({
          ...previous,
          [cycle.id]: result?.data || result || { eligible: 0 },
        }));
        loadSetupStatus(cycle.id); // saved state: still "generated" after a reload
        showBanner(
          "Appraisal Sheet Generated",
          `${cycle.name}: ${result?.data?.eligible ?? result?.eligible ?? "eligible"} eligible employee(s) processed.`,
        );
        setConfirm(null);
      } catch (error) {
        setCanReuseExistingCycleData(
          error?.code === "EXISTING_CYCLE_DATA_AVAILABLE",
        );
        setModalError(error?.message || "Unable to generate the sheet.");
      } finally {
        setSaving(false);
      }
      return;
    }
    const items =
      (kind === "close" || kind === "archive" || kind === "techclose") &&
      cycle.process === "Annual"
        ? pendingList.filter((x) => x.n > 0)
        : [];
    const ok = await runStep(
      cycle,
      kind,
      confirmRemark.trim(),
      snapshot(items),
    );
    if (ok) {
      setConfirm(null);
      // Archiving clears the cycle's letters data (the stored copy is deleted too).
      if (kind === "archive") {
        autoLettersTried.current.add(String(cycle.id));
        clearLettersForCycle(
          { id: cycle.id, location: cycle.location },
          user?.name || "HR",
        ).catch((error) =>
          showBanner(
            "Letters not cleared",
            error?.message || "The letters of this cycle could not be cleared.",
            true,
          ),
        );
      }
      // The cycle is Closed: its location's letters are made from its Appraisal Sheet.
      if (kind === "close" && cycle.process === "Annual") {
        autoLettersTried.current.add(String(cycle.id));
        setTimeout(() => generateLetters(cycle, true), 0);
      }
    }
  };

  const onNextClick = (b = nextBtn(current)) => {
    if (b) openConfirm(b.k, current);
  };

  const openEditCycle = (c) => {
    setModalError("");
    setEditCycle(c);
    setEditForm({
      process: c.process,
      effective: c.effective || "",
      start: c.start || "",
      end: c.end || "",
      location: isAllCycleLocation(c.location)
        ? ALL_CYCLE_LOCATIONS
        : c.location,
    });
  };

  const saveEditCycle = async () => {
    const f = editForm;
    if (f.process !== "None") {
      if (!f.effective || !f.start || !f.end)
        return setModalError("All three dates are required.");
      if (f.end <= f.start)
        return setModalError("The close date must be after the start date.");
    } else if (!f.effective) {
      return setModalError("The effective date is required.");
    }
    const locationChanged =
      String(f.location || "").toLowerCase() !==
      String(
        isAllCycleLocation(editCycle.location)
          ? ALL_CYCLE_LOCATIONS
          : editCycle.location,
      ).toLowerCase();
    if (
      f.process === editCycle.process &&
      f.effective === editCycle.effective &&
      f.start === editCycle.start &&
      f.end === editCycle.end &&
      !locationChanged
    )
      return setModalError("Nothing changed.");
    if (
      f.process === "Annual" &&
      (f.process !== editCycle.process || locationChanged)
    ) {
      const o = cycles.find(
        (x) =>
          x.id !== editCycle.id &&
          x.process === "Annual" &&
          OPEN_CYCLE_STATUSES.includes(x.status) &&
          !x.archived &&
          !isHidden(x) &&
          sameLocationScope(x.location, f.location),
      );
      if (o)
        return setModalError(
          `${o.name} (${locationLabel(o.location)}) is an open Annual cycle. Close it first.`,
        );
    }
    // Keep the name's "<Location> - " prefix in step with the location.
    const editedName = locationChanged
      ? withCycleLocation(
          cycleNameWithoutLocation(editCycle.name),
          f.location,
          isAllCycleLocation(f.location),
        )
      : editCycle.name;
    const saved = await mutateCycle(
      `cycles/update/${editCycle.id}`,
      {
        name: editedName,
        process: f.process,
        effective: f.effective,
        start: f.start,
        end: f.end,
        // The location can be changed only while the cycle is Upcoming.
        ...(editCycle.status === "Upcoming" &&
        !isAllCycleLocation(editCycle.location)
          ? { location: f.location }
          : {}),
      },
      "Cycle updated",
      `${editedName} was updated successfully.`,
    );
    if (saved) setEditCycle(null);
  };

  const openRemarks = (c) => {
    setModalError("");
    setRemarksCycle(c);
    setRemarksText("");
  };

  const saveRemarks = async () => {
    const remarks = remarksText.trim();
    if (!remarks) return setModalError("Enter a remark.");
    if (remarks.length > 10000)
      return setModalError("Remarks cannot exceed 10,000 characters.");
    const saved = await mutateCycle(
      `cycles/remarks/${remarksCycle.id}`,
      { remark: remarks },
      "Remark added",
      `Your remark was added to ${remarksCycle.name}.`,
    );
    if (saved) setRemarksCycle(null);
  };

  const openCancel = (c) => {
    setModalError("");
    setCancelText("");
    setCancelCycle(c);
  };

  const saveCancel = async () => {
    const reason = cancelText.trim();
    if (!reason) return setModalError("A reason is required.");
    const saved = await mutateCycle(
      `cycles/cancel/${cancelCycle.id}`,
      { reason },
      "Cycle cancelled",
      `${cancelCycle.name} was cancelled.`,
    );
    if (saved) setCancelCycle(null);
  };

  const newName = (f) => {
    const exceptionalMonth =
      f.type === "Exceptional" ? monthFromDate(f.effective) : "";
    const base =
      f.type === "Exceptional" && exceptionalMonth
        ? `${f.type} ${exceptionalMonth} ${f.year}`
        : `${f.type} ${f.year}`;
    // Names are unique, so a location cycle starts with its location:
    // "Dubai - Annual 2027". The existing global cycle remains unprefixed.
    const allLocations = !f.location || isAllCycleLocation(f.location);
    const sameLocation = (x) =>
      allLocations
        ? !cycleNameLocation(x.name)
        : cycleNameLocation(x.name).toLowerCase() ===
          String(f.location).trim().toLowerCase();
    // Cancelled cycles keep their name (names are unique), so count them too.
    const same = cycles.filter((x) => {
      if (x.status === "Deleted" || !sameLocation(x)) return false;
      const core = cycleNameWithoutLocation(x.name);
      return core === base || core.startsWith(`${base} (`);
    });
    const name =
      f.type === "Exceptional" && same.length
        ? `${base} (${same.length + 1})`
        : base;
    return withCycleLocation(name, f.location, allLocations);
  };

  const createCycle = async () => {
    const f = newForm;
    if (!f.location) {
      return setModalError("Select the location this appraisal cycle is for.");
    }
    if (!f.effective) {
      return setModalError("The effective date is required.");
    }
    if (f.process !== "None") {
      if (!f.start || !f.end)
        return setModalError("Start and close dates are required.");
      if (f.end <= f.start)
        return setModalError("The close date must be after the start date.");
    }
    if (f.remarks.length > 10000)
      return setModalError("Remarks cannot exceed 10,000 characters.");
    // A past cycle only holds previous-year data for Historical Import.
    const todayIso = new Date().toLocaleDateString("en-CA");
    if (f.past && (f.end || f.effective) >= todayIso)
      return setModalError("A past cycle must have ended before today.");

    // All Locations creates a separate cycle for each active Location Master
    // location; it does not create another global cycle.
    const targets = isAllCycleLocation(f.location)
      ? cycleLocations
      : [f.location];
    if (!targets.length) {
      return setModalError(
        cycleLocationsError
          ? `Could not load Location Master: ${cycleLocationsError}`
          : "There are no active locations in Location Master.",
      );
    }
    const plan = targets.map((location) => ({
      location,
      name: newName({ ...f, location }),
    }));

    // Check every location before saving any, so nothing is half set up.
    const problems = [];
    plan.forEach(({ location, name }) => {
      if (f.type !== "Exceptional") {
        const dup = cycles.find(
          (x) =>
            x.name.toLowerCase() === name.toLowerCase() &&
            x.status !== "Deleted",
        );
        if (dup) {
          problems.push(
            dup.status === "Cancelled"
              ? `${name} was used by a cancelled cycle (ID ${dup.id}); the name cannot be reused.`
              : `${name} already exists (ID ${dup.id}).`,
          );
          return;
        }
      }
      if (ENFORCE_ONE_OPEN_ANNUAL && f.process === "Annual" && !f.past) {
        // One open Annual cycle per location; an older All Locations cycle covers every location.
        const prev = cycles.find(
          (c) =>
            c.process === "Annual" &&
            OPEN_CYCLE_STATUSES.includes(c.status) &&
            !c.archived &&
            c.status !== "Cancelled" &&
            c.status !== "Deleted" &&
            sameLocationScope(c.location, location) &&
            !(
              isAllCycleLocation(c.location) &&
              cycleNameWithoutLocation(c.name).trim().toLowerCase() ===
                cycleNameWithoutLocation(name).trim().toLowerCase()
            ),
        );
        if (prev)
          problems.push(
            `${location}: close ${prev.name} (${locationLabel(prev.location)}) first. A new Annual cycle for ${location} can be set up once it is Closed.`,
          );
      }
    });
    if (problems.length) {
      const unique = [...new Set(problems)];
      return setModalError(
        unique.length > 3
          ? `${unique.slice(0, 3).join(" ")} (and ${unique.length - 3} more)`
          : unique.join(" "),
      );
    }

    if (plan.length === 1) {
      const { name, location } = plan[0];
      const saved = await mutateCycle(
        "cycles/create",
        {
          name,
          type: f.type,
          process: f.process,
          effective: f.effective,
          start: f.start,
          end: f.end,
          location,
          remarks: f.remarks.trim(),
          ...(f.past ? { past: true } : {}),
        },
        f.past ? "Past cycle created" : "Cycle created",
        f.past
          ? `${name} was saved as Closed and archived. Import its data in HR Operations → Historical Import.`
          : `${name} was set up (${procLabel(f.process)}).`,
      );
      if (saved) {
        setType(f.type);
        setNewCycleOpen(false);
        setNewForm(blankNew);
      }
      return;
    }

    // Save each location cycle one after another.
    if (!canManageCycles) {
      showBanner(
        "Permission denied",
        "HR role is required to administer appraisal cycles.",
        true,
      );
      return;
    }
    setSaving(true);
    const created = [];
    const failed = [];
    for (const { name, location } of plan) {
      try {
        await payrollCycleRequest("cycles/create", {
          method: "POST",
          body: {
            name,
            type: f.type,
            process: f.process,
            effective: f.effective,
            start: f.start,
            end: f.end,
            location,
            remarks: f.remarks.trim(),
            ...(f.past ? { past: true } : {}),
          },
        });
        created.push(name);
      } catch (error) {
        failed.push(`${name}: ${error?.message || "could not be saved"}`);
      }
    }
    if (created.length && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("appraisal:cycle-updated"));
    }
    try {
      await loadData();
    } catch (error) {
      setRefreshError(
        `The cycles were saved, but the latest data could not be refreshed: ${error.message}`,
      );
    }
    setSaving(false);
    if (failed.length) {
      showBanner(
        created.length
          ? "Some cycles were not set up"
          : "Unable to set up the cycles",
        `${created.length ? `Set up ${created.length}: ${created.join(", ")}. ` : ""}Not set up: ${failed.join("; ")}`,
        true,
      );
      // Keep the form open only when nothing was saved, so HR can fix and retry.
      if (!created.length) return;
    } else {
      showBanner(
        f.past ? "Past cycles created" : "Cycles created",
        `${created.length} cycles were set up, one per location: ${created.join(", ")}.`,
      );
    }
    setType(f.type);
    setNewCycleOpen(false);
    setNewForm(blankNew);
  };

  /* ---------------- navigation ---------------- */

  // A link is shown only when its screen can be opened from here.
  const canGo = (id) => {
    const tabKey = NAV_TAB[id];
    if (!onNavigate) return false;
    // Payroll Upload is an explicit setup action on the Payroll step. Keep it
    // visible even when the generic tab-visibility check hides the Upload tab;
    // the payroll upload screen and API still enforce edit permissions.
    if (id === "go-up-pay" || id === "go-up-fr") return true;
    // Appraisal Sheet is a separate route, not an Employee Master tab,
    // but it still respects the caller's screen permission.
    if (!tabKey) return false;
    return canNavigate ? !!canNavigate(tabKey) : true;
  };

  const navTo = (id, cycle) => {
    const tabKey = NAV_TAB[id];
    const uploadScreen =
      id === "go-up-em"
        ? "emp"
        : id === "go-up-pay"
          ? "pay"
          : id === "go-up-fr"
            ? "fb"
            : undefined;

    if (id === "go-ap") {
      if (onNavigate) return onNavigate("appraisal-sheet", undefined, cycle);
      window.location.assign("/sheet");
      return;
    }
    if (tabKey && onNavigate) return onNavigate(tabKey, uploadScreen, cycle);
    showBanner("Not connected", "This step is not linked to a screen yet.");
  };

  // Runs by itself when an Annual cycle is closed (see submitConfirm and the
  // effect above). Safe to repeat: it adds letters for employees who have none
  // and replaces unsent Out-of-date ones; Reviewed and Sent letters are never
  // touched.
  const generateLetters = async (c, auto = false) => {
    if (genBusy) return;
    setSaving(true);
    setGenBusy(true);
    setGenBusyCycle(String(c.id));
    if (!auto) setBanner(null);
    try {
      // No rows are passed: lettersapi reads this cycle's people from the
      // Appraisal_Sheet table, filtered by the cycle's location.
      const result = await generateLettersForCycle(
        {
          id: c.id,
          name: c.name,
          effective: c.effective,
          start: c.start,
          location: c.location,
        },
        user?.name || "HR",
      );
      const why =
        result.total === 0
          ? ` ${result.people ?? 0} employees checked: ${result.noRule ?? 0} matched no Letter Rule (no hike / PB / RB / target PB value on their row), ${result.noTemplate ?? 0} have no active template for their location.`
          : "";
      const unsaved =
        result.saved === false
          ? ` They are NOT saved on the server yet (${result.saveError || "no answer"}), so only this computer shows them.`
          : "";
      showBanner(
        auto ? "Letters generated automatically" : "Letters generated",
        `${c.name}${c.location ? ` (${c.location})` : ""}: ${result.created} new, ${result.regenerated} regenerated, ${result.kept} unchanged.${why}${unsaved}`,
        result.total === 0 || result.saved === false,
      );
    } catch (error) {
      // A closed cycle that never had an Appraisal Sheet simply has no letters: say nothing.
      if (
        !(auto && /No Appraisal Sheet rows/i.test(String(error?.message || "")))
      ) {
        showBanner(
          auto
            ? "Letters not generated automatically"
            : "Letters not generated",
          `${error?.message || "Unable to generate the letters."}${auto ? " They are tried again the next time this screen is opened." : ""}`,
          true,
        );
      }
    } finally {
      setSaving(false);
      setGenBusy(false);
      setGenBusyCycle("");
    }
  };

  const checkAct = (id, c) => {
    if (id === "gen") return openConfirm("generate", c);
    if (id === "gen-lt") return generateLetters(c);
    if (id === "gen-el") return navTo("go-el", c);
    if (id === "gen-dl") return navTo("go-el", c);
    navTo(id, c);
  };

  /* ---------------- steps ---------------- */

  const stepRows = (c) => {
    const w = statsFor(c);
    const act = c.status === "Active" || c.status === "Closed" || c.archived;
    const closed = c.status === "Closed" || c.archived;
    // Row counts for the Active cycle (undefined while checking, null when
    // unknown). Closed/archived cycles always offer "Open".
    const setup = isActiveSetupCycle(c)
      ? setupStatus[c.id]
      : { eligibility: null, delegation: null };
    const elSetup = setup ? setup.eligibility : undefined;
    const dlSetup = setup ? setup.delegation : undefined;
    const generatedResult = generatedByCycle[c.id];
    // The Appraisal Sheet rows already loaded in the browser are proof too:
    // the roster only holds rows of the Active cycle's generated sheet.
    const loadedSheet =
      c.process !== "Exceptional" &&
      c.status === "Active" &&
      !c.archived &&
      Array.isArray(sheetRows) &&
      sheetRows.length > 0;
    const gen =
      !!w?.sheetGenerated ||
      !!generatedResult ||
      !!setup?.sheet?.generated ||
      loadedSheet;
    const generatedRowCount =
      w?.sheetRows ??
      generatedResult?.eligible ??
      (setup?.sheet?.generated ? setup.sheet.rows : undefined) ??
      (loadedSheet ? sheetRows.length : undefined);
    const m = w ? missingPay(w) : 0;
    const L = lettersOf(c);
    const canMakeLetters = c.status === "Active" && c.process === "Annual";
    const letterTodo = (L.outOfDate || 0) + (L.missing || 0);
    // Once letters exist the step stays open even if this session has not seen the sheet generated.
    const lettersOpen = closed || L.gen; // letters exist once the cycle is closed
    const row = (g, id, title, sub, state, acts = []) => ({
      g,
      id,
      title,
      sub,
      state,
      acts,
    });

    if (isExceptionalWorkflow(c)) {
      return [
        row(
          "Active",
          "el",
          "Eligibility List",
          elSetup?.generated
            ? `${elSetup.total || 0} employees selected`
            : "Select employees directly from Employee Master",
          act ? "ok" : "lk",
          act ? [{ l: "Open ›", id: "go-el" }] : [],
        ),
        row(
          "Active",
          "dl",
          "Delegation",
          dlSetup === undefined
            ? "Checking Delegation…"
            : dlSetup > 0
              ? "Generated · open to review assignments"
              : "Not generated",
          !act
            ? "lk"
            : dlSetup === undefined
              ? "pd"
              : dlSetup > 0
                ? "ok"
                : "wn",
          act
            ? [
                {
                  l: dlSetup > 0 ? "Open ›" : "Open Eligibility ›",
                  id: dlSetup > 0 ? "go-dl" : "go-el",
                },
              ]
            : [],
        ),
        row(
          "Active",
          "gn",
          "Generate Appraisal Sheet",
          gen
            ? `${generatedRowCount ?? ""} rows generated`
            : "Uses Annual payroll and feedback for the same year",
          gen ? "ok" : act ? "wn" : "lk",
          act && !gen ? [{ l: "Generate", id: "gen" }] : [],
        ),
        row(
          "Active",
          "ap",
          "Appraisal",
          gen
            ? "Exceptional Appraisal Sheet · Detail screen"
            : "Available after Generate",
          gen ? "pd" : "lk",
          gen ? [{ l: "Open ›", id: "go-ap" }] : [],
        ),
      ];
    }

    const emSub = w
      ? w.emUpdated
        ? `${w.emCount} employees · ${w.emNew} new · ${w.emChanged} changed`
        : "Not updated for this cycle"
      : "Update the Employee Master for this cycle";
    const sharedSource = sourceCycleFor(c);
    const paySub = sharedSource
      ? `Uses existing payroll from ${sharedSource.name}; no new upload is needed`
      : w
        ? w.emUpdated
          ? `${(w.payHave || 0) + (w.payIgnored || 0)} of ${w.emCount} employees${m ? ` · ${m} without payroll data` : ""}${w.payIgnored ? ` · ${w.payIgnored} ignored` : ""}`
          : "Update the Employee Master first"
        : "Upload payroll data and resolve differences";

    return [
      row(
        "Upcoming",
        "su",
        "Set Up Cycle",
        isNewJoinerWorkflow(c)
          ? `${c.name} · effective ${formatDate(c.effective)} · no start/close dates required`
          : `${c.name} · effective ${formatDate(c.effective)} · start ${formatDate(c.start)} · close ${formatDate(c.end)}`,
        "ok",
      ),
      row(
        "Upcoming",
        "em",
        "Employee Master",
        emSub,
        w ? (w.emUpdated ? "ok" : "wn") : "pd",
        [
          { l: "Open differences ›", id: "go-cl" },
          { l: "Upload ›", id: "go-up-em" },
        ],
      ),
      row(
        "Upcoming",
        "pay",
        "Payroll",
        paySub,
        sharedSource ? "ok" : w ? (!w.emUpdated || m ? "wn" : "ok") : "pd",
        sharedSource
          ? [{ l: "Upload ›", id: "go-up-pay" }]
          : [
              { l: "Open Mismatch ›", id: "go-mm", link: true },
              { l: "Upload ›", id: "go-up-pay" },
            ],
      ),
      row(
        "Active",
        "el",
        "Eligibility",
        !act
          ? "Runs when the cycle is activated"
          : elSetup === undefined
            ? "Checking the Eligibility List…"
            : elSetup && !elSetup.generated
              ? "Not generated · Generate opens the Eligibility List to apply the criteria"
              : w?.eligible != null
                ? `${w.eligible} eligible of ${w.emCount} · New and Changed flagged`
                : elSetup
                  ? `Generated · ${elSetup.total} employees on the Eligibility List`
                  : "Eligibility List runs when the cycle is activated",
        !act
          ? "lk"
          : elSetup === undefined
            ? "pd"
            : elSetup && !elSetup.generated
              ? "wn"
              : "ok",
        !act || elSetup === undefined
          ? []
          : elSetup && !elSetup.generated
            ? [{ l: "Generate", id: "gen-el" }]
            : [{ l: "Open ›", id: "go-el" }],
      ),
      row(
        "Active",
        "dl",
        "Delegation",
        !act
          ? "Available after Activate"
          : dlSetup === undefined
            ? "Checking Delegation…"
            : dlSetup === 0
              ? "Not generated · Apply Eligibility Criteria, then use Generate Delegation in the Eligibility List"
              : "Generated · Default Tech-ED assignment is saved; open Delegation to review",
        !act
          ? "lk"
          : dlSetup === undefined
            ? "pd"
            : dlSetup === 0
              ? "wn"
              : "ok",
        !act || dlSetup === undefined
          ? []
          : dlSetup === 0
            ? [{ l: "Open Eligibility ›", id: "go-el" }]
            : [{ l: "Open ›", id: "go-dl" }],
      ),
      row(
        "Active",
        "fr",
        "Feedback and Rating",
        sharedSource
          ? `Uses existing feedback and rating from ${sharedSource.name}; do not upload again`
          : act
            ? "Upload as the data comes in · repeat any time · not required for any other step"
            : "Available after Activate",
        sharedSource ? "ok" : act ? "pd" : "lk",
        // Keep the upload action visible like Payroll, even when shared/history
        // data exists; HR may still need to upload corrections for this cycle.
        [{ l: "Upload ›", id: "go-up-fr" }],
      ),
      row(
        "Active",
        "gn",
        "Generate Appraisal Sheet",
        gen
          ? `${generatedRowCount ?? ""} rows generated`
          : act
            ? "Not generated · nothing blocks this step"
            : "Available after Activate",
        gen ? "ok" : act ? "wn" : "lk",
        act && !gen ? [{ l: "Generate", id: "gen" }] : [],
      ),
      row(
        "Active",
        "ap",
        "Appraisal",
        gen ? "Appraisal Sheet · Detail screen" : "Available after Generate",
        gen ? "pd" : "lk",
        gen ? [{ l: "Open ›", id: "go-ap" }] : [],
      ),
      row(
        "Active",
        "lt",
        "Letters",
        !lettersOpen
          ? "Available after Close"
          : genBusy && genBusyCycle === String(c.id)
            ? `Generating the letters for ${c.location || "this cycle"}…`
            : !L.gen || (L.total === 0 && canMakeLetters)
              ? "Letters are generated automatically from the Appraisal Sheet when the cycle is closed"
              : `${L.toSend} To send · ${L.sent} Sent · ${L.dropped} Dropped${L.outOfDate ? ` · ${L.outOfDate} Out of date` : ""}${L.missing ? ` · ${L.missing} still to generate` : ""}`,
        !lettersOpen
          ? "lk"
          : L.gen && L.total > 0 && L.toSend === 0 && !letterTodo
            ? "ok"
            : "wn",
        lettersOpen ? [{ l: "Open ›", id: "go-lt" }] : [],
      ),
      row(
        "Closed",
        "cr",
        "Corrections",
        closed
          ? "Open until the cutoff date set in HR Config · reason required · audited"
          : "Available after Close",
        closed ? "pd" : "lk",
        closed ? [{ l: "Open ›", id: "go-ap" }] : [],
      ),
    ];
  };
  const ICON = { ok: "✓", wn: "!", lk: "🔒", pd: "●" };

  /* ---------------- panel helpers ---------------- */

  const setPW = (w) => setPanelW(Math.max(PANEL_MIN, Math.min(PANEL_MAX, w)));
  const savePW = (w) => {
    try {
      localStorage.setItem("cycle_panel_w_v2", String(w));
    } catch {
      /* ignore */
    }
  };
  const widenPanel = () => {
    const w = Math.min(PANEL_MAX, panelW + PANEL_STEP);
    setPanelW(w);
    savePW(w);
  };
  const narrowPanel = () => {
    const w = Math.max(PANEL_MIN, panelW - PANEL_STEP);
    setPanelW(w);
    savePW(w);
  };

  const startResize = (e) => {
    e.preventDefault();
    dragRef.current = { x: e.clientX, w: panelW };
    const move = (ev) => {
      if (!dragRef.current) return;
      setPW(dragRef.current.w + (dragRef.current.x - ev.clientX));
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      setPanelW((w) => {
        savePW(w);
        return w;
      });
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const toggleFold = (f) => {
    setFold(f);
    try {
      localStorage.setItem("cycle_panel_fold", f ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const onNotes = (v) => {
    setNoteText(v);
    try {
      localStorage.setItem("cycle_notes", v);
    } catch {
      /* ignore */
    }
  };

  const cycleAudit = useMemo(
    () => audit.filter((a) => a.cycleId === sel),
    [audit, sel],
  );
  const isStep = (a) =>
    /(activ|clos|archiv|reopen|status|generat|tech-ed)/i.test(a.action || "");

  /* ---------------- render pieces ---------------- */

  const stTagClass = (c) =>
    ({
      Active: "g1",
      "Tech-ED Closed": "a",
      Upcoming: "i",
      Open: "i",
      Closed: "a",
      Archived: "v",
    })[shownStatus(c)] || "gr";

  const ruleRows = (rs) =>
    rs.map((x, i) => (
      <div key={i} className={`acx-vr ${x.kind}`}>
        <span className="lb">{x.label}</span>
        <span className="rs">
          {x.kind === "ok" ? "✓ " : "✗ "}
          {x.txt}
        </span>
        {x.act && !x.ok && canGo(x.act) && (
          <button
            type="button"
            className="acx-btn link"
            onClick={() => navTo(x.act)}
          >
            Open ›
          </button>
        )}
      </div>
    ));

  const renderMenu = (c) => {
    const st = statusOf(c);
    const w = statsFor(c);
    const editable = ["Upcoming", "Active", "Closed", "Open"].includes(st);
    const canCancel =
      ["Upcoming", "Active", "Open"].includes(st) && !lettersOf(c).gen;
    // Keep Delete available for Upcoming cycles. The backend remains the
    // source of truth and rejects deletion after the start date or when
    // cycle payroll records exist.
    const canDel = !["Deleted", "Cancelled", "Archived"].includes(
      String(st || "").trim(),
    );
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="acx-btn sm"
            disabled={saving}
            onClick={() => setSel(c.id)}
          >
            Actions ▾
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[200px]">
          <DropdownMenuItem
            disabled={saving || !editable}
            onSelect={() => openEditCycle(c)}
          >
            Edit dates
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={saving || st === "Deleted"}
            onSelect={() => openRemarks(c)}
          >
            Remarks
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={saving || !canCancel}
            onSelect={() => openCancel(c)}
          >
            Cancel cycle
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={saving}
            className="text-red-600 focus:text-red-600"
            onSelect={() => openConfirm("delete", c)}
          >
            Delete cycle
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={
              saving ||
              !(st === "Active" && c.process === "Annual" && !c.techEdClosed)
            }
            onSelect={() => openConfirm("techclose", c)}
          >
            Close For Tech-ED
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={saving || !isTechEdClosed(c)}
            onSelect={() => openConfirm("techreopen", c)}
          >
            Reopen For Correction
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={saving || st !== "Closed"}
            onSelect={() => openConfirm("reopen", c)}
          >
            Reopen Cycle (Closed → Active)
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={saving || st !== "Closed"}
            onSelect={() => openConfirm("archive", c)}
          >
            Archive
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderGrid = () => (
    <>
      <FilterStatus tf={tf} noun="cycles" />
      <div className="acx-gwrap">
        <table
          className="acx-g"
          style={resizableTableStyle(rz, CYCLE_COL_KEYS)}
        >
          <ResizableCols rz={rz} keys={CYCLE_COL_KEYS} />
          <thead>
            <tr>
              {CYCLE_COLS.map((col) => (
                <FilterTh key={col.key} tf={tf} col={col} rz={rz} closeOnScroll />
              ))}
              <FilterTh
                tf={tf}
                col={{ key: "actions", label: "Actions" }}
                rz={rz}
                noFilter
              />
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={9}>
                  <div className="acx-empty">No {type} cycles match.</div>
                </td>
              </tr>
            )}
            {pageRows.map((c) => {
              const nb = nextBtn(c);
              return (
                <tr
                  key={c.id}
                  className={`${c.id === sel ? "cur " : ""}${isHidden(c) ? "dim" : ""}`}
                  onClick={() => setSel(c.id)}
                >
                  <td className="rl" title={String(c.id)}>
                    {c.id}
                  </td>
                  <td title={c.name}>{cycleNameWithoutLocation(c.name)}</td>
                  <td>
                    <span className="acx-tag pr">{procLabel(c.process)}</span>
                  </td>
                  <td>{formatDate(c.effective)}</td>
                  <td>{formatDate(c.start)}</td>
                  <td>{formatDate(c.end)}</td>
                  <td>
                    <span className={`acx-tag ${stTagClass(c)}`}>
                      {shownStatus(c)}
                    </span>
                  </td>
                  <td>
                    {nb ? (
                      <b>
                        {nextBtns(c)
                          .map((b) => b.name)
                          .join(" / ")}
                      </b>
                    ) : c.archived ? (
                      <span className="acx-mut">Done</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {canManageCycles ? renderMenu(c) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="acx-pg">
        <span>Rows per page</span>
        <select
          value={size}
          onChange={(e) => {
            setSize(Number(e.target.value));
            setPage(1);
          }}
        >
          {[5, 10, 20].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <span>
          {gridRows.length ? (safePage - 1) * size + 1 : 0}–
          {Math.min(gridRows.length, safePage * size)} of {gridRows.length}
        </span>
        <button
          type="button"
          className="acx-btn sm"
          disabled={safePage <= 1}
          onClick={() => setPage(safePage - 1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="acx-btn sm"
          disabled={safePage >= pages}
          onClick={() => setPage(safePage + 1)}
        >
          ›
        </button>
      </div>
    </>
  );

  const renderCards = (c) => {
    if (!c) return null;
    const nb = nextBtn(c);
    const st = statusOf(c);
    const stline = (
      <div className="acx-stl">
        {(c.process === "Annual"
          ? ["Upcoming", "Active", "Tech-ED Closed", "Closed", "Archived"]
          : ["Upcoming", "Active", "Closed", "Archived"]
        ).map((s, i, a) => {
          const idx = a.indexOf(shownStatus(c));
          const cls =
            shownStatus(c) === s ? "s on" : idx > -1 && i < idx ? "s dn" : "s";
          return (
            <span key={s}>
              <span className={cls}>{s}</span>
              {i < a.length - 1 && <span className="ar"> → </span>}
            </span>
          );
        })}
      </div>
    );

    let left;
    if (st === "Cancelled") {
      left = (
        <>
          <div className="top">
            <span className="sl">Cycle</span>
          </div>
          <div className="big" style={{ color: "var(--muted)" }}>
            Cancelled
          </div>
          <div className="mut2">
            Stopped with the reason: <b>{c.cancelReason || "—"}</b>. Data is
            kept; the cycle is never archived and cannot be reopened.
          </div>
        </>
      );
    } else if (st === "Deleted") {
      left = (
        <>
          <div className="top">
            <span className="sl">Cycle</span>
          </div>
          <div className="big" style={{ color: "var(--muted)" }}>
            Deleted
          </div>
          <div className="mut2">
            This cycle was removed. Its ID is never reused.
          </div>
        </>
      );
    } else if (c.archived) {
      left = (
        <>
          <div className="top">
            <span className="sl">Status</span>
            <span className="acx-mut">
              {procLabel(c.process)}
              {c.process === "None" ? "" : " process"}
            </span>
          </div>
          <div className="big" style={{ color: "var(--green)" }}>
            Archived
          </div>
          {stline}
          <div className="mut2">
            Final values are in Compensation History. The cycle is read-only and
            cannot be reopened.
          </div>
        </>
      );
    } else if (c.process === "None" && !isNewJoinerWorkflow(c)) {
      left = (
        <>
          <div className="top">
            <span className="sl">Process</span>
          </div>
          <div className="big" style={{ color: "var(--muted)" }}>
            No process
          </div>
          <div className="mut2">
            This cycle is only a label for uploads (for example payroll). It has
            no status line, no steps and no button. It stays Open until it is
            cancelled.
          </div>
        </>
      );
    } else if (nb) {
      const chk = nb.k === "activate" ? activateRules(c) : [];
      const can = allOk(chk);
      left = (
        <>
          <div className="top">
            <span className="sl">Status</span>
            <span className="acx-mut">
              {isNewJoinerWorkflow(c)
                ? "New Joiner · No process"
                : `${c.process} process`}{" "}
              · Next:{" "}
              {nextBtns(c)
                .map((b) => b.name)
                .join(" or ")}
            </span>
          </div>
          <div className="big">{shownStatus(c)}</div>
          <div className="mut2">
            {isNewJoinerWorkflow(c)
              ? "New Joiner setup cycle. Complete the Employee Master and payroll uploads, then use the same Eligibility, Delegation, Feedback and Rating, and Appraisal Sheet steps as the Annual workflow."
              : c.process === "Annual"
                ? SDESC[shownStatus(c)]
                : EDESC[c.status]}
          </div>
          {stline}
          {nextBtns(c).map((b) => (
            <div key={b.k}>
              <div className="h3">{b.name}</div>
              <div className="mut2">
                {BDESC[b.k === "reopen" ? "reopencycle" : b.k]}
              </div>
            </div>
          ))}
          {chk.length > 0 && <div className="acx-vl">{ruleRows(chk)}</div>}
          <div className="foot">
            <span className="tip">
              {chk.length
                ? can
                  ? `All checks are met. The ${nb.name} button is at the top.`
                  : `The ${nb.name} button at the top stays grey until the checks are met.`
                : "Nothing blocks this. Pending items are shown before you confirm. The button is at the top."}
            </span>
          </div>
        </>
      );
    } else {
      left = null;
    }

    let right;
    if (hasSetupWorkflow(c) && !c.archived && !isHidden(c)) {
      let grp = "";
      right = (
        <>
          <div className="top">
            <span className="sl">Steps</span>
            <span className="acx-mut">Any order · repeat any time</span>
          </div>
          {stepRows(c).map((r) => {
            const head = r.g !== grp ? <div className="ckg">{r.g}</div> : null;
            grp = r.g;
            return (
              <div key={r.id}>
                {head}
                <div className={`ck ${r.state}`}>
                  <span className="ic">{ICON[r.state]}</span>
                  <span className="tx">
                    <b>{r.title}</b>
                    <span>{r.sub}</span>
                  </span>
                  <span className="ac">
                    {r.acts
                      .filter(
                        (a) =>
                          a.id === "gen" ||
                          a.id === "gen-lt" ||
                          // Eligibility's Generate opens the Eligibility screen.
                          canGo(a.id === "gen-el" ? "go-el" : a.id),
                      )
                      .map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className={a.link ? "acx-btn link" : "acx-btn sm"}
                          disabled={a.id === "gen-lt" && genBusy}
                          onClick={() =>
                            a.id === "go-ap"
                              ? navTo(a.id, c)
                              : checkAct(a.id, c)
                          }
                        >
                          {a.id === "gen-lt" && genBusy ? "Generating…" : a.l}
                        </button>
                      ))}
                  </span>
                </div>
              </div>
            );
          })}
        </>
      );
    } else if (c.process === "Exceptional" && !c.archived && !isHidden(c)) {
      right = (
        <>
          <div className="top">
            <span className="sl">Exceptional process</span>
          </div>
          <div className="mut2">
            None of the Annual steps apply. HR sets it up here and moves it
            manually through Active, Closed and Archived. The rows are worked on
            the Exceptional grid. An employee is released only when the
            Exceptional cycle is archived.
          </div>
        </>
      );
    } else {
      right = (
        <>
          <div className="top">
            <span className="sl">Steps</span>
          </div>
          <div className="mut2">No steps for this cycle.</div>
        </>
      );
    }
    return (
      <div className="acx-twoc">
        <div className="acx-sc cur">{left}</div>
        <div className="acx-sc chk">{right}</div>
      </div>
    );
  };

  const renderPanel = () => {
    const c = current;
    if (!c) return null;
    const chips = (list, curKey, key) => (
      <div className="acx-pk">
        {list.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={`pc${k === curKey ? " on" : ""}`}
            onClick={() => setPk((p) => ({ ...p, [key]: k }))}
          >
            {l}
          </button>
        ))}
      </div>
    );
    let pick = null,
      ctx = "",
      body = null,
      foot = "Read-only · information only · nothing here changes the cycle";

    if (notes) {
      body = (
        <>
          <div className="ckg">Notes</div>
          <textarea
            className="acx-ta"
            style={{ minHeight: 160 }}
            placeholder="Capture your comments here"
            value={noteText}
            onChange={(e) => onNotes(e.target.value)}
          />
          <div className="acx-hint">
            Not mandatory. Saved in this browser. Press ⓘ again to go back.
          </div>
        </>
      );
      foot = "Notes stay in this browser";
    } else if (tab === "chg") {
      const short = {
        rt: "Ratings",
        lt: "Letters",
        co: "Corrections",
        cl: "Change list",
        mm: "Mismatch",
        el: "Eligibility",
      };
      const items = c.process === "Annual" && !c.archived ? pendingList : [];
      const selKey =
        pk.chg !== "all" && !items.some((x) => x.k === pk.chg) ? "all" : pk.chg;
      const tot = items.reduce((a, x) => a + (x.n || 0), 0);
      const nz = items.filter((x) => x.n).length;
      if (items.length)
        pick = chips(
          [
            ["all", `All ${tot}`],
            ...items.map((x) => [x.k, `${short[x.k] || x.label} ${x.n || 0}`]),
          ],
          selKey,
          "chg",
        );
      ctx = items.length
        ? tot
          ? `${tot} pending across ${nz} ${nz === 1 ? "item" : "items"}`
          : "Nothing pending on this cycle"
        : "Pending items start once the cycle is Active";
      if (!items.length) {
        body = (
          <div className="acx-co in">
            <span className="tg">Pending</span>
            <div className="ln">
              {c.archived
                ? "Cycle is archived"
                : c.process === "Annual"
                  ? "Nothing to show yet"
                  : "Not used on this process"}
            </div>
            <div className="m1">
              {c.process === "Annual" && c.status === "Upcoming"
                ? "Pending items start to show once the Employee Master is updated and the cycle is activated."
                : c.process !== "Annual" && !c.archived
                  ? "Pending items belong to the Annual process."
                  : ""}
            </div>
          </div>
        );
      } else {
        body = (
          <>
            <div className={`acx-co fx ${tot ? "am" : "gn"}`}>
              <div className="cb">
                <span className="tg">{tot ? "Pending" : "All clear"}</span>
                <div className="ln">
                  {tot ? `${tot} to follow up` : "✓ Nothing pending"}
                </div>
                <div className="m1">
                  Information only. Checks exist only at Activate (Employee
                  Master and payroll).
                </div>
              </div>
              {canGo("go-dashboard") && (
                <button
                  type="button"
                  className="acx-btn sm"
                  onClick={() => navTo("go-dashboard")}
                >
                  Open dashboard ›
                </button>
              )}
            </div>
            {items
              .filter((x) => selKey === "all" || x.k === selKey)
              .map((x) => (
                <div key={x.k} className="acx-cd cdr">
                  <div className="cdb">
                    <div className="hd">{x.label}</div>
                    <div className="bg">{x.n ? `${x.n} pending` : "None"}</div>
                    <div className="m1">{x.sub}</div>
                  </div>
                  {canGo(PEND_NAV[x.k]) && (
                    <button
                      type="button"
                      className="acx-btn sm"
                      onClick={() => navTo(PEND_NAV[x.k])}
                    >
                      Open ›
                    </button>
                  )}
                </div>
              ))}
          </>
        );
      }
      if (selKey === "all") {
        const done = cycleAudit.filter(isStep);
        body = (
          <>
            {body}
            <div className="ckg">Done on this cycle</div>
            {done.length ? (
              done.map((a) => (
                <div key={a.id} className="acx-au">
                  <b>{a.action}</b>
                  <div className="m1">
                    {a.changedBy} · {a.changedAt}
                  </div>
                </div>
              ))
            ) : (
              <div className="acx-mut">Nothing done yet.</div>
            )}
          </>
        );
      }
    } else {
      const ns = cycleAudit.filter(isStep).length;
      pick = chips(
        [
          ["all", `All ${cycleAudit.length}`],
          ["steps", `Steps ${ns}`],
          ["other", `Other ${cycleAudit.length - ns}`],
        ],
        pk.aud,
        "aud",
      );
      const list = cycleAudit.filter(
        (a) =>
          pk.aud === "all" || (pk.aud === "steps" ? isStep(a) : !isStep(a)),
      );
      ctx = cycleAudit.length
        ? `${cycleAudit.length} ${cycleAudit.length === 1 ? "action" : "actions"} on this cycle`
        : "No actions yet";
      body = (
        <>
          {cycleAudit.length ? (
            <div className="acx-co in">
              <span className="tg">Latest</span>
              <div className="ln">{cycleAudit[0].action}</div>
              <div className="m1">
                {cycleAudit[0].changedBy} · {cycleAudit[0].changedAt}
              </div>
            </div>
          ) : (
            <div className="acx-co in">
              <span className="tg">Audit</span>
              <div className="ln">No actions yet</div>
              <div className="m1">
                Every step, remark and date change is listed here.
              </div>
            </div>
          )}
          {list.map((a) => (
            <div key={a.id} className="acx-cd">
              <div className="hd">{a.action}</div>
              <div>{a.details || a.remarks || "—"}</div>
              <div className="m1">
                {a.changedBy} · {a.changedAt}
              </div>
            </div>
          ))}
          {!list.length && cycleAudit.length > 0 && (
            <div className="acx-mut">Nothing under this picker.</div>
          )}
        </>
      );
    }

    return (
      <div
        className={`acx-pane acx-panel${tab === "aud" && !notes ? " aud" : ""}`}
        style={{ width: panelW }}
      >
        <div
          className="acx-grip"
          onMouseDown={startResize}
          title="Drag to resize"
        />
        <div className="acx-phw">
          <div className="who">
            <b>{c.name}</b> · {statusOf(c)} · {procLabel(c.process)}
          </div>
          <button
            type="button"
            className="acx-ic2"
            title="Wider"
            aria-label="Make the panel wider"
            disabled={panelW >= PANEL_MAX}
            onClick={widenPanel}
          >
            +
          </button>
          <button
            type="button"
            className="acx-ic2"
            title="Narrower"
            aria-label="Make the panel narrower"
            disabled={panelW <= PANEL_MIN}
            onClick={narrowPanel}
          >
            &minus;
          </button>
          <button
            type="button"
            className="acx-ic2"
            aria-label="Fold the panel"
            title="Fold the panel"
            onClick={() => toggleFold(true)}
          >
            ✕
          </button>
        </div>
        <div className="acx-tabs">
          <button
            type="button"
            className={`tb${!notes && tab === "chg" ? " on" : ""}`}
            onClick={() => {
              setNotes(false);
              setTab("chg");
            }}
          >
            Pending
          </button>
          {canAudit && (
            <button
              type="button"
              className={`tb aud${!notes && tab === "aud" ? " on" : ""}`}
              onClick={() => {
                setNotes(false);
                setTab("aud");
              }}
            >
              Audit
            </button>
          )}
        </div>
        {pick}
        {ctx && <div className="acx-cx">{ctx}</div>}
        <div className="acx-pbody">{body}</div>
        <div className="acx-pfoot">{foot}</div>
      </div>
    );
  };

  /* ---------------- modals ---------------- */

  const renderConfirm = () => {
    if (!confirm) return null;
    const { kind, cycle: c } = confirm;
    const close = () => setConfirm(null);
    const isStepKind =
      kind === "close" || kind === "archive" || kind === "techclose";
    const items =
      isStepKind && c.process === "Annual"
        ? pendingList.filter((x) => x.n > 0)
        : [];
    const has = items.length > 0;
    const verb = {
      activate: "Activate",
      close: "Close Cycle",
      techclose: "Close For Tech-ED",
      techreopen: "Reopen For Correction",
      archive: "Archive",
      reopen: "Reopen Cycle",
      delete: "Delete cycle",
      generate: "Generate",
    }[kind];
    const okLabel = isStepKind && has ? `${verb} anyway` : verb;
    const noLabel =
      isStepKind && has ? `Don't ${verb.toLowerCase()} yet` : "Cancel";
    const intro =
      kind === "reopen"
        ? "Switch this Closed cycle back to Active. Only the read-only lock is lifted; nothing else changes."
        : kind === "delete"
          ? `Delete this cycle? It has nothing in it. The Cycle ID ${c.id} is never reused.`
          : BDESC[kind];
    const title =
      kind === "generate"
        ? `Generate Appraisal Sheet — ${c.name}`
        : `${verb} — ${c.name}`;
    return (
      <Modal
        title={title}
        onClose={close}
        error={modalError}
        footer={
          <>
            <button
              type="button"
              className="acx-btn"
              disabled={saving}
              onClick={close}
            >
              {noLabel}
            </button>
            {kind === "generate" && canReuseExistingCycleData && (
              <button
                type="button"
                className="acx-btn p"
                disabled={saving}
                onClick={() => submitConfirm(true)}
              >
                {saving ? "Checking…" : "Use Existing Annual Data"}
              </button>
            )}
            <button
              type="button"
              className="acx-btn p"
              disabled={saving}
              onClick={() => submitConfirm(false)}
            >
              {saving ? "Saving…" : okLabel}
            </button>
          </>
        }
      >
        <div className="mut2">{intro}</div>
        {kind === "activate" && (
          <div className="acx-vl" style={{ marginTop: 8 }}>
            {ruleRows(activateRules(c))}
          </div>
        )}
        {isStepKind &&
          (has ? (
            <div style={{ marginTop: 8 }}>
              <div className="mut2">
                Still pending. This is for your information; nothing here stops
                you.
              </div>
              {items.map((x) => (
                <div key={x.k} className="acx-pl">
                  <span>
                    <b>{x.label}</b>
                    <div className="m1">{x.sub}</div>
                  </span>
                  <b className="n">{x.n}</b>
                </div>
              ))}
            </div>
          ) : (
            <div className="mut2" style={{ marginTop: 6 }}>
              Nothing is pending.
            </div>
          ))}
        {(isStepKind ||
          kind === "activate" ||
          kind === "reopen" ||
          kind === "techreopen") && (
          <>
            <label className="acx-fl">Remark (optional)</label>
            <textarea
              className="acx-ta"
              value={confirmRemark}
              onChange={(e) => setConfirmRemark(e.target.value)}
            />
            <div className="acx-hint">
              Your choice and the remark are added to the cycle remarks and
              audited.
            </div>
          </>
        )}
      </Modal>
    );
  };

  const setupHint = {
    Annual:
      "Annual process: status line with steps. Only one cycle on this process runs at a time.",
    Exceptional:
      "Exceptional process: HR moves it manually through Active, Closed and Archived; rows go to the Exceptional grid.",
    None: "No process: the cycle is only a label for uploads (for example payroll).",
  };

  /* ---------------- main render ---------------- */

  const nb = nextBtn(current);
  const nextOk = !nb || nb.k !== "activate" || allOk(activateRules(current));
  // Future cycle years: current year + the next 20 years.
  const years = Array.from(
    { length: thisYear + 20 - 2020 + 1 },
    (_, index) => 2020 + index,
  );
  // Past cycles reach further back, up to the current year.
  const pastYears = Array.from(
    { length: thisYear - 2010 + 1 },
    (_, index) => thisYear - index,
  );

  return (
    <div className="acx">
      <style>{CSS}</style>

      {loading && <div className="acx-empty">Loading appraisal cycles…</div>}
      {!loading && loadError && (
        <div className="acx-banner error" role="alert">
          <AlertCircle size={17} />
          <div>
            <strong>Unable to load appraisal cycle data</strong>
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            className="acx-btn"
            onClick={() => {
              setLoading(true);
              loadData()
                .catch((e) => setLoadError(e.message))
                .finally(() => setLoading(false));
            }}
          >
            Retry
          </button>
        </div>
      )}
      {!loading && !loadError && refreshError && (
        <div className="acx-banner error" role="alert">
          <AlertCircle size={17} />
          <div>
            <strong>Data may be out of date</strong>
            <span>{refreshError}</span>
          </div>
          <button
            type="button"
            className="acx-btn"
            onClick={() =>
              loadData().catch((e) =>
                setRefreshError(
                  `The latest data could not be refreshed: ${e.message}`,
                ),
              )
            }
          >
            Retry
          </button>
        </div>
      )}
      {!canManageCycles && !loading && !loadError && (
        <div className="acx-banner">
          <div>
            <strong>Read-only access</strong>
            <span>HR role is required to administer appraisal cycles.</span>
          </div>
        </div>
      )}
      {banner && (
        <div
          ref={bannerRef}
          className={`acx-banner ${banner.error ? "error" : ""}`}
        >
          {banner.error ? (
            <AlertCircle size={17} />
          ) : (
            <CheckCircle2 size={17} />
          )}
          <div>
            <strong>{banner.title}</strong>
            <span>{banner.body}</span>
          </div>
          <button
            type="button"
            className="close"
            onClick={() => setBanner(null)}
          >
            ×
          </button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="acx-work">
          <div
            className="acx-pane"
            style={{
              flex: 1,
              // The wider the right panel, the tighter the cycle tabs, so the two
              // action buttons always stay on the same row as the 4 tabs.
              "--typ": `${Math.round(14 - 6 * Math.min(1, Math.max(0, (panelW - PANEL_MIN) / (PANEL_MAX - PANEL_MIN))))}px`,
              "--typn": `${Math.round(10 - 5 * Math.min(1, Math.max(0, (panelW - PANEL_MIN) / (PANEL_MAX - PANEL_MIN))))}px`,
            }}
          >
            <div className="acx-pb">
              <div className="acx-tbar">
                {canManageCycles && (
                  <button
                    type="button"
                    className="acx-btn p"
                    disabled={saving}
                    onClick={() => {
                      setModalError("");
                      setNewForm({ ...blankNew, type, process: DPROC[type] });
                      setNewCycleOpen(true);
                    }}
                  >
                    + Set Up Cycle
                  </button>
                )}
                <input
                  type="text"
                  className="acx-srch"
                  placeholder="Search cycles"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                />
                <span
                  className="acx-seln"
                  title={
                    current
                      ? `${current.name} · ${shownStatus(current)}`
                      : "No cycle selected"
                  }
                >
                  {current
                    ? `${current.name} · ${shownStatus(current)}`
                    : "No cycle selected"}
                </span>
                {canManageCycles && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        color: "var(--muted)",
                        fontSize: 11.5,
                        fontWeight: 700,
                      }}
                    >
                      System Location
                    </span>
                    <LocationMasterControl
                      value={selectedCycleLocation}
                      onChange={setSelectedCycleLocation}
                      showAllLocations={true}
                      ariaLabel="Filter appraisal cycles by location"
                    />
                  </span>
                )}
                <span
                  className={`acx-swt${showHidden ? " on" : ""}`}
                  role="switch"
                  aria-checked={showHidden}
                  onClick={() => {
                    setShowHidden((v) => !v);
                    setPage(1);
                  }}
                >
                  <span className="sw" />
                  <span>Show Cancelled / Deleted</span>
                </span>
              </div>

              <div className="acx-ttrow">
                <div className="acx-ttabs" role="tablist">
                  {TYPES.map((t) => {
                    const n = typeCount(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        role="tab"
                        data-ty={t}
                        className={`ty${type === t ? " on" : ""}`}
                        title={`${n.open} open of ${n.total} total`}
                        onClick={() => {
                          setType(t);
                          setPage(1);
                        }}
                      >
                        {t}
                        <span className="cnt">
                          {n.open} / {n.total}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {canManageCycles && (
                  <div className="acx-ttbtns">
                    {nextBtns(current).map((b, i) => (
                      <button
                        key={b.k}
                        type="button"
                        className={`acx-btn${i === 0 || b.k === "close" ? " cta" : ""}`}
                        disabled={saving || (b.k === "activate" && !nextOk)}
                        title={
                          b.k === "activate" && !nextOk
                            ? "Checks not met — see the Status card"
                            : BDESC[b.k === "reopen" ? "reopencycle" : b.k]
                        }
                        onClick={() => onNextClick(b)}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {renderGrid()}
              <div className="acx-note">
                Row Actions: Edit dates · Remarks · Cancel (before Letters are
                generated) · Delete (only a cycle with nothing in it) · Reopen
                and Archive (only a Closed cycle). Every cycle is set up here;
                the Process (Annual, Exceptional or No process) is chosen at set
                up and locked at Activate.
              </div>
              {renderCards(current)}
            </div>
          </div>
          {!fold && renderPanel()}
        </div>
      )}
      {fold && (
        <div className="acx-foldtab cursor-pointer" onClick={() => toggleFold(false)}>
          Panel ›
        </div>
      )}

      {renderConfirm()}

      {editCycle && (
        <Modal
          title={`Edit — ${editCycle.name}`}
          onClose={() => setEditCycle(null)}
          error={modalError}
          footer={
            <>
              <button
                type="button"
                className="acx-btn"
                disabled={saving}
                onClick={() => setEditCycle(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="acx-btn p"
                disabled={saving}
                onClick={saveEditCycle}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
          {(() => {
            const locked = !["Upcoming", "Open"].includes(statusOf(editCycle));
            return (
              <>
                <label className="acx-fl">Process</label>
                <select
                  style={{ width: "100%" }}
                  disabled={saving || locked}
                  value={editForm.process}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, process: e.target.value }))
                  }
                >
                  {PROCESSES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                {locked && (
                  <div className="acx-hint">
                    The process is locked once the cycle is activated.
                  </div>
                )}
                <div className="acx-hint">
                  Location scope is managed automatically. Changing the selected
                  location in the app changes the employee and budget data
                  shown, not the appraisal cycle.
                </div>
              </>
            );
          })()}
          <label className="acx-fl">Effective Date</label>
          <input
            type="date"
            style={{ width: "100%" }}
            disabled={saving}
            value={editForm.effective}
            onChange={(e) =>
              setEditForm((f) => ({ ...f, effective: e.target.value }))
            }
          />
          <div className="acx-row2">
            <div>
              <label className="acx-fl">Start Date</label>
              <input
                type="date"
                disabled={saving}
                value={editForm.start}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, start: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="acx-fl">Close Date</label>
              <input
                type="date"
                disabled={saving}
                value={editForm.end}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, end: e.target.value }))
                }
              />
            </div>
          </div>
        </Modal>
      )}

      {remarksCycle && (
        <Modal
          title={`Remarks — ${remarksCycle.name}`}
          onClose={() => setRemarksCycle(null)}
          error={modalError}
          footer={
            <>
              <button
                type="button"
                className="acx-btn"
                disabled={saving}
                onClick={() => setRemarksCycle(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="acx-btn p"
                disabled={saving}
                onClick={saveRemarks}
              >
                {saving ? "Saving…" : "Add remark"}
              </button>
            </>
          }
        >
          <label className="acx-fl">Add remark</label>
          <textarea
            className="acx-ta"
            disabled={saving}
            value={remarksText}
            onChange={(e) => setRemarksText(e.target.value)}
          />
          <div className="acx-hint">
            Remarks are a trail: each one is kept with who and when.
          </div>
          <div className="acx-hist">
            {remarksHistory.map((h, i) => (
              <div key={i} className="h1">
                <div>{h.remarks || "No remarks"}</div>
                <div className="m1">
                  {h.changedBy} · {h.changedAt}
                </div>
              </div>
            ))}
            {!remarksHistory.length && (
              <div className="acx-mut" style={{ padding: "8px 0" }}>
                No remarks yet.
              </div>
            )}
          </div>
        </Modal>
      )}

      {cancelCycle && (
        <Modal
          title={`Cancel ${cancelCycle.name}`}
          onClose={() => setCancelCycle(null)}
          error={modalError}
          footer={
            <>
              <button
                type="button"
                className="acx-btn"
                disabled={saving}
                onClick={() => setCancelCycle(null)}
              >
                Back
              </button>
              <button
                type="button"
                className="acx-btn p"
                disabled={saving}
                onClick={saveCancel}
              >
                {saving ? "Saving…" : "Cancel cycle"}
              </button>
            </>
          }
        >
          <div className="mut2">
            The cycle is stopped. Its data and your reason are kept; it is never
            archived and cannot be reopened.
          </div>
          <label className="acx-fl">Reason (required)</label>
          <textarea
            className="acx-ta"
            disabled={saving}
            value={cancelText}
            onChange={(e) => setCancelText(e.target.value)}
          />
        </Modal>
      )}

      {newCycleOpen && (
        <Modal
          title="Set Up Cycle"
          onClose={() => setNewCycleOpen(false)}
          error={modalError}
          footer={
            <>
              <button
                type="button"
                className="acx-btn"
                disabled={saving}
                onClick={() => setNewCycleOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="acx-btn p"
                disabled={saving}
                onClick={createCycle}
              >
                {saving ? "Creating…" : "Set Up Cycle"}
              </button>
            </>
          }
        >
          <div className="acx-hint">
            Choose All Locations to create a separate cycle for every active
            location, or select one location to create only that location's
            cycle.
            {cycleLocationsError
              ? ` Location list warning: ${cycleLocationsError}`
              : ` ${cycleLocations.length} active locations are available.`}
          </div>
          <div>
            <label className="acx-fl">
              Location <span style={{ color: "#DC2626" }}>*</span>
            </label>

            <select
              required
              disabled={saving}
              value={newForm.location}
              onChange={(e) =>
                setNewForm((f) => ({ ...f, location: e.target.value }))
              }
            >
              <option value="">Select Location</option>
              <option value={ALL_CYCLE_LOCATIONS}>All Locations</option>

              {cycleLocations.map((location) => (
                <option key={location} value={location}>
                  {location}
                </option>
              ))}
            </select>
          </div>
          <div className="acx-row2">
            <div>
              <label className="acx-fl">Cycle Type</label>
              <select
                disabled={saving}
                value={newForm.type}
                onChange={(e) =>
                  setNewForm((f) => ({
                    ...f,
                    type: e.target.value,
                    process: DPROC[e.target.value],
                  }))
                }
              >
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="acx-fl">Year</label>
              <details
                className="acx-year-picker"
                onClick={(e) => {
                  if (e.target === e.currentTarget) e.preventDefault();
                }}
              >
                <summary
                  aria-label="Select cycle year"
                  aria-disabled={saving}
                  onClick={(e) => {
                    if (saving) e.preventDefault();
                  }}
                >
                  <span>{newForm.year}</span>
                  <span className="acx-year-chevron" aria-hidden="true">
                    ▾
                  </span>
                </summary>
                {!saving && (
                  <div
                    className="acx-year-options"
                    role="listbox"
                    aria-label="Available cycle years"
                  >
                    {(newForm.past ? pastYears : years).map((y) => (
                      <button
                        key={y}
                        type="button"
                        role="option"
                        aria-selected={Number(newForm.year) === y}
                        className={Number(newForm.year) === y ? "selected" : ""}
                        onClick={(e) => {
                          setNewForm((f) => ({ ...f, year: y }));
                          const picker = e.currentTarget.closest("details");
                          if (picker) picker.open = false;
                        }}
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                )}
              </details>
            </div>
          </div>
          <div className="acx-row2">
            <div>
              <label className="acx-fl">Process</label>
              <select
                disabled={saving}
                value={newForm.process}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, process: e.target.value }))
                }
              >
                {PROCESSES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="acx-fl">
                {isAllCycleLocation(newForm.location) && newForm.location
                  ? `Cycle Names (${cycleLocations.length})`
                  : "Cycle Name"}
              </label>
              {(() => {
                // All Locations: one location-prefixed cycle per active location.
                const names =
                  isAllCycleLocation(newForm.location) && newForm.location
                    ? cycleLocations.map((location) =>
                        newName({ ...newForm, location }),
                      )
                    : [newName(newForm)];
                return (
                  <input
                    type="text"
                    disabled
                    value={names.join(", ")}
                    title={names.join("\n")}
                  />
                );
              })()}
            </div>
          </div>
          <label
            className="acx-fl"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              disabled={saving}
              checked={!!newForm.past}
              onChange={(e) =>
                setNewForm((f) => ({
                  ...f,
                  past: e.target.checked,
                  year: e.target.checked
                    ? Math.min(f.year, thisYear - 1)
                    : f.year,
                }))
              }
            />
            Past cycle (history import only)
          </label>
          {newForm.past && (
            <div className="acx-hint">
              Saved directly as Closed and archived. No process step runs and it
              never becomes Active. Use it to load previous-year payroll and
              review / feedback in HR Operations → Historical Import.
            </div>
          )}
          <div className="acx-hint">
            {newForm.type === "New Joiner" && newForm.process === "None"
              ? "New Joiner uses No process, but still has the full setup workflow: Employee Master, Payroll, Eligibility, Delegation, Feedback and Rating, and Generate Appraisal Sheet."
              : setupHint[newForm.process]}
          </div>
          {newForm.type === "Exceptional" ? (
            <div className="acx-row2">
              <div>
                <label className="acx-fl">
                  Effective Date{" "}
                  <span
                    style={{ color: "#DC2626", fontWeight: 800 }}
                    aria-hidden="true"
                  >
                    *
                  </span>
                </label>
                <input
                  type="date"
                  style={{ width: "100%" }}
                  required
                  aria-required="true"
                  disabled={saving}
                  value={newForm.effective}
                  onChange={(e) =>
                    setNewForm((f) => ({ ...f, effective: e.target.value }))
                  }
                />
              </div>
              <div>
                <label className="acx-fl">Month</label>
                <input
                  type="text"
                  style={{
                    width: "100%",
                    cursor: "default",
                    pointerEvents: "none",
                  }}
                  disabled
                  value={monthFromDate(newForm.effective)}
                  placeholder="Auto-filled from Effective Date"
                />
              </div>
            </div>
          ) : (
            <>
              <label className="acx-fl">
                Effective Date{" "}
                <span
                  style={{ color: "#DC2626", fontWeight: 800 }}
                  aria-hidden="true"
                >
                  *
                </span>
              </label>
              <input
                type="date"
                style={{ width: "100%" }}
                required
                aria-required="true"
                disabled={saving}
                value={newForm.effective}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, effective: e.target.value }))
                }
              />
            </>
          )}
          <div className="acx-hint">Picked by HR; there is no default.</div>
          <div className="acx-row2">
            <div>
              <label className="acx-fl">Start Date</label>
              <input
                type="date"
                disabled={saving}
                value={newForm.start}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, start: e.target.value }))
                }
              />
            </div>
            <div>
              <label className="acx-fl">Close Date</label>
              <input
                type="date"
                disabled={saving}
                value={newForm.end}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, end: e.target.value }))
                }
              />
            </div>
          </div>
          {newForm.process === "None" && (
            <div className="acx-hint">
              Start and close dates are not needed for a cycle with no process.
            </div>
          )}
          <label className="acx-fl">Remarks</label>
          <textarea
            className="acx-ta"
            disabled={saving}
            placeholder="Optional remarks"
            value={newForm.remarks}
            onChange={(e) =>
              setNewForm((f) => ({ ...f, remarks: e.target.value }))
            }
          />
        </Modal>
      )}
    </div>
  );
}

export default AppraisalCycleMasterPage;

/* ============================================================
   STYLES (ported from the reference HTML, scoped under .acx)
   ============================================================ */

const CSS = `
.acx{--navy:#102A43;--active:#27548A;--cta:#2F6FED;--gutter:#D5DFEB;--line:#E5E7EB;--row-line:#F0F1F3;--ink:#111827;--muted:#6B7280;
--hb:#E6EEF8;--hl:#C9D8EC;--odd:#FBFCFE;--even:#F2F5F9;--hover:#EAF2FF;--hi:#DCEBFF;--rowlabel:#EEF3FA;--link:#1559A6;
--green:#15803D;--green-bg:#ECFDF3;--amber:#B7791F;--amber-bg:#FEF6E7;--violet:#5B3FB0;--violet-bg:#ECE7FB;--info:#1D4FA8;--red:#C0392B;--tt:#E8F0FE;
font-family:Inter,"Segoe UI",Arial,sans-serif;font-size:12.5px;color:var(--ink);width:100%}
.acx *{box-sizing:border-box}
.acx button,.acx input,.acx select,.acx textarea{font-family:inherit;font-size:12.5px;color:inherit}
.acx select,.acx input[type=text],.acx input[type=date],.acx textarea{border:1px solid #D1D5DB;border-radius:6px;padding:6px 9px;background:#fff;outline:none}
.acx select:focus,.acx input:focus,.acx textarea:focus{border-color:var(--active)}
.acx input:disabled,.acx select:disabled{background:#F3F4F6;color:#6B7280}
.acx-ta{width:100%;min-height:70px;resize:vertical}
.acx-work{background:var(--gutter);border-radius:14px;padding:12px;display:flex;gap:12px;align-items:stretch}
.acx-pane{background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden;min-width:0;container-type:inline-size}
.acx-ph{background:var(--navy);color:#fff;padding:11px 16px;display:flex;align-items:center;gap:10px}
.acx-ph .tt{font-size:16px;font-weight:800}.acx-ph .nt{margin-left:auto;color:#AAB4C0;font-size:11.5px;font-weight:600}
.acx-pb{padding:14px 16px}
.acx-btn{border:1px solid #D1D5DB;border-radius:6px;padding:6px 12px;background:#fff;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
.acx-btn:hover{background:#F7F9FC}
.acx-btn.p{background:var(--navy);color:#fff;border-color:var(--navy)}.acx-btn.p:hover{background:#1B3A5B}
.acx-btn.cta{background:var(--cta);color:#fff;border-color:var(--cta);font-weight:800;letter-spacing:.03em;text-transform:capitalize;padding:7px 16px}
.acx-btn:disabled{cursor:not-allowed;color:#B6BCC6;border-color:var(--line);background:#FAFAFB}
.acx-btn.cta:disabled{background:#A9C1F2;border-color:#A9C1F2;color:#fff}
.acx-btn.sm{padding:3px 9px;font-size:11.5px}
.acx-btn.link{border:none;background:none;color:var(--link);padding:0;font-weight:700}
.acx-btn.link:disabled{background:none;color:#B6BCC6}
.acx-tbar{display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap}
.acx-srch{width:180px}
.acx-swt{display:inline-flex;align-items:center;gap:7px;color:var(--muted);font-weight:600;cursor:pointer;user-select:none}
.acx-swt .sw{width:30px;height:16px;border-radius:9px;background:#D1D5DB;position:relative;display:inline-block;transition:background .15s}
.acx-swt .sw:after{content:"";position:absolute;left:2px;top:2px;width:12px;height:12px;border-radius:50%;background:#fff;transition:left .15s}
.acx-swt.on .sw{background:#22A06B}.acx-swt.on .sw:after{left:16px}
.acx-seln{color:var(--muted);font-weight:600;font-size:11.5px;flex:1 1 0;min-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* System Location menu: light hover instead of the dark --muted colour used by this screen */
.acx .em-location-menu button:hover,.acx .em-location-menu button:focus-visible{background:#EEF4FB;color:#102A43;outline:none}
.acx-ttrow{display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--line);margin:0 0 10px;flex-wrap:wrap}.acx-ttbtns{margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-bottom:4px}
.acx-ttabs{display:flex;margin:0;overflow:auto;flex:0 1 auto;min-width:0}
.acx-ttabs .ty{--c:#2F6FED;--t:#E8F0FE;--x:#1D4FA8;border:none;background:none;padding:9px var(--typ,12px);font-weight:600;color:var(--muted);cursor:pointer;border-bottom:2px solid transparent;white-space:nowrap;display:flex;align-items:center;gap:7px;font-size:13px}
.acx-ttabs .ty:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
.acx-ttabs .ty .cnt{background:#EEF0F3;color:#4B5563;border-radius:9px;padding:1px 8px;font-size:11px;font-weight:800}
.acx-ttabs .ty.on{color:var(--x);font-weight:800;border-bottom-color:var(--c);background:var(--t)}
.acx-ttabs .ty.on .cnt{background:#fff;color:var(--x);box-shadow:inset 0 0 0 1px var(--c)}
.acx-ttabs .ty[data-ty="Mid-Year"]{--c:#0E8A8A;--t:#E3F5F4;--x:#0B6B6B}
.acx-ttabs .ty[data-ty="Exceptional"]{--c:#6D4FC2;--t:#EFEAFB;--x:#5B3FB0}
.acx-ttabs .ty[data-ty="New Joiner"]{--c:#475569;--t:#EEF1F5;--x:#334155}
.acx-gwrap{border:1px solid var(--hl);border-radius:8px;overflow:auto;max-height:276px}
.acx-g{border-collapse:separate;border-spacing:0;width:100%;min-width:1000px;table-layout:fixed}
.acx-g th{background:var(--hb);color:var(--navy);font-size:11px;font-weight:700;text-align:left;padding:8px;border-bottom:1px solid var(--hl);white-space:nowrap;position:sticky;top:0;z-index:2;overflow:hidden;text-overflow:ellipsis}
.acx-g td{padding:8px;border-bottom:1px solid var(--row-line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.acx-g th.ft-th{overflow:visible}
.acx-g tbody tr{cursor:pointer}
.acx-g tbody tr:nth-child(odd) td{background:var(--odd)}.acx-g tbody tr:nth-child(even) td{background:var(--even)}
.acx-g tbody tr:hover td{background:var(--hover)}
.acx-g td.rl{background:var(--rowlabel)!important;color:var(--navy);font-weight:700;border-right:1px solid var(--hl)}
.acx-g tbody tr.cur td{background:var(--hi)!important}
.acx-g tbody tr.cur td.rl{background:#CFE0F7!important;box-shadow:inset 3px 0 0 var(--cta)}
.acx-g tbody tr.dim td{color:#9AA3B0}
.acx-empty{padding:22px;text-align:center;color:var(--muted)}
.acx-pg{display:flex;align-items:center;gap:10px;justify-content:flex-end;padding:8px 2px 0;color:var(--muted);font-size:11.5px}
.acx-pg select{padding:3px 6px;font-size:11.5px}
.acx-note{color:var(--muted);font-size:11.5px;margin:8px 2px 0}
.acx-mut{color:var(--muted);font-size:11.5px}
.acx-tag{font-size:10.5px;font-weight:800;border-radius:5px;padding:2px 8px;display:inline-block}
.acx-tag.g1{background:var(--green-bg);color:var(--green)}.acx-tag.a{background:var(--amber-bg);color:var(--amber)}.acx-tag.gr{background:#F3F4F6;color:#6B7280}
.acx-tag.v{background:var(--violet-bg);color:var(--violet)}.acx-tag.i{background:var(--hi);color:var(--info)}.acx-tag.pr{background:#F3F4F6;color:#4B5563}
.acx-twoc{display:flex;gap:12px;margin-top:14px;align-items:stretch}
.acx-sc{flex:1;border-radius:12px;padding:16px 18px;display:flex;flex-direction:column;gap:8px;min-width:0}
.acx-sc.cur{border:2px solid var(--cta);background:#F5F8FF}.acx-sc.chk{border:1px solid var(--line);background:#FAFAFB}
.acx-sc .top{display:flex;align-items:center;gap:10px}.acx-sc .top .acx-mut{margin-left:auto}
.acx-sc .sl{display:inline-block;background:var(--hb);color:var(--navy);border:1px solid var(--hl);border-radius:5px;font-size:10px;font-weight:800;letter-spacing:.07em;padding:3px 8px;text-transform:capitalize}
.acx-sc .big{font-size:20px;font-weight:800;color:var(--cta)}.acx-sc .mut2{color:#4B5563}
.acx-sc .h3{font-size:10.5px;font-weight:800;letter-spacing:.06em;color:var(--muted);margin-top:4px;text-transform:capitalize}
.acx-sc .foot{display:flex;align-items:center;gap:8px;margin-top:auto;padding-top:10px;border-top:1px solid var(--line)}
.acx-sc .foot .tip{font-size:11px;color:var(--muted);flex:1}
.acx-stl{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:2px 0 4px}
.acx-stl .s{border:1px solid #D1D5DB;border-radius:16px;padding:5px 14px;background:#fff;font-weight:600;color:#4B5563;display:inline-block}
.acx-stl .s.on{background:var(--active);border-color:var(--active);color:#fff;font-weight:800}
.acx-stl .s.dn{background:var(--green-bg);border-color:#BFE3CB;color:var(--green)}
.acx-stl .ar{color:var(--muted)}
.acx-vl{display:flex;flex-direction:column}
.acx-vr{display:flex;gap:10px;padding:7px 0;border-bottom:1px solid var(--row-line);align-items:flex-start}
.acx-vr:last-child{border-bottom:none}
.acx-vr .lb{flex:0 0 190px;color:#4B5563}.acx-vr .rs{flex:1;font-weight:700}
.acx-vr .acx-btn.link{flex:0 0 auto}
.acx-vr.ok .rs{color:var(--green)}.acx-vr.no .rs{color:var(--red)}
.acx .ckg{font-size:10.5px;font-weight:800;letter-spacing:.07em;color:var(--muted);margin:10px 0 2px;text-transform:capitalize}
.acx .ck{display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid var(--row-line)}
.acx .ck .ic{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex:0 0 22px}
.acx .ck.ok .ic{background:var(--green-bg);color:var(--green)}.acx .ck.wn .ic{background:var(--amber-bg);color:var(--amber)}.acx .ck.lk .ic{background:#F3F4F6;color:#9AA3B0}.acx .ck.pd .ic{background:var(--hi);color:var(--info)}
.acx .ck .tx{flex:1;min-width:0}.acx .ck .tx b{display:block}.acx .ck .tx span{color:var(--muted);font-size:11.5px;display:block}
.acx .ck.lk .tx b,.acx .ck.lk .tx span{color:#9AA3B0}
.acx .ck .ac{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.acx-panel{flex:0 0 auto;display:flex;flex-direction:column;position:relative;--tc:#2F6FED;--tt:#E8F0FE;--tx:#1D4FA8;min-width:260px;max-width:380px}
.acx-panel.aud{--tc:#0E8A8A;--tt:#E3F5F4;--tx:#0B6B6B}
.acx-phw{background:#fff;color:var(--navy);border-bottom:1px solid var(--line);padding:8px 10px 8px 16px;display:flex;align-items:center;gap:8px}
.acx-phw .who{flex:1;min-width:0;font-size:12px;color:#374151;line-height:1.35}.acx-phw .who b{color:var(--navy);font-size:13px}
.acx-ic2{flex:0 0 auto;border:1px solid #D1D5DB;background:#fff;border-radius:6px;height:26px;min-width:26px;padding:0 6px;font-size:13px;color:#374151;cursor:pointer}
.acx-ic2:hover:not(:disabled){border-color:var(--tc);color:var(--tx)}.acx-ic2:disabled{opacity:.35;cursor:not-allowed}
.acx-grip{position:absolute;left:0;top:0;bottom:0;width:8px;cursor:ew-resize;z-index:3}
.acx-grip:after{content:"";position:absolute;left:2px;top:50%;width:4px;height:36px;margin-top:-18px;border-radius:3px;background:#D1D5DB}
.acx-grip:hover:after{background:var(--tc)}
.acx-tabs{display:flex;background:#FAFAFB;border-bottom:1px solid var(--line)}
.acx-tabs .tb{flex:1;padding:10px 0;font-size:13px;font-weight:600;color:var(--muted);cursor:pointer;border:none;background:none;border-bottom:2px solid transparent;display:flex;align-items:center;justify-content:center;gap:6px}
.acx-tabs .tb:before{content:"";width:8px;height:8px;border-radius:50%;background:#2F6FED}
.acx-tabs .tb.aud:before{background:#0E8A8A}
.acx-tabs .tb.on{color:var(--tx);font-weight:800;background:var(--tt);border-bottom-color:var(--tc)}
.acx-pk{display:flex;flex-wrap:wrap;gap:6px;padding:10px 16px 0}
.acx-pk .pc{border:1px solid #D1D5DB;background:#fff;border-radius:14px;font-size:11.5px;padding:3px 10px;cursor:pointer;color:#4B5563}
.acx-pk .pc.on{background:var(--tt);border-color:var(--tc);color:var(--tx);font-weight:700}
.acx-cx{margin:8px 16px 0;background:var(--tt);color:var(--tx);border-radius:8px;padding:6px 10px;font-size:12px}
.acx-pbody{padding:12px 16px;overflow:auto;flex:1;min-height:300px;max-height:640px}
.acx-pfoot{border-top:1px solid var(--line);padding:8px 16px;color:var(--muted);font-size:11px}
.acx-co{border-radius:8px;padding:9px 12px;border:1px solid;margin:6px 0}
.acx-co.fx{display:flex;align-items:center;gap:8px}.acx-co.fx .cb{flex:1;min-width:0}
.acx-co .tg{display:inline-block;background:#fff;font-size:10px;font-weight:800;border-radius:5px;padding:1px 7px;margin-bottom:4px}
.acx-co .ln{font-weight:700}.acx-co .m1{color:#4B5563;font-size:11.5px;margin-top:2px}
.acx-co.in{background:#EEF5FF;border-color:#B9D3F5;border-left:5px solid var(--info)}.acx-co.in .tg{color:var(--info)}
.acx-co.am{background:var(--amber-bg);border-color:#F2D59A;border-left:5px solid var(--amber)}.acx-co.am .tg{color:var(--amber)}
.acx-co.gn{background:var(--green-bg);border-color:#BFE3CB;border-left:5px solid var(--green)}.acx-co.gn .tg{color:var(--green)}
.acx-cd{border:1px solid #E5E7EB;border-radius:10px;padding:9px 12px;margin:8px 0;background:#fff}
.acx-cd.cdr{display:flex;align-items:center;gap:8px}.acx-cd.cdr .cdb{flex:1;min-width:0}
.acx-cd .hd{font-size:10.5px;font-weight:800;text-transform:capitalize;color:var(--muted);display:flex;align-items:center;gap:6px}
.acx-cd .hd:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--tc)}
.acx-cd .bg{font-size:20px;font-weight:800;color:var(--navy);margin-top:2px}.acx-cd .m1{color:#4B5563;font-size:11.5px;margin-top:2px}
.acx-au{padding:8px 0;border-bottom:1px solid var(--row-line)}.acx-au .m1{color:var(--muted);font-size:11px}
.acx-hint{color:var(--muted);font-size:11.5px;margin-top:6px}
.acx-foldtab{position:fixed;right:0;top:50%;transform:translateY(-50%);background:var(--navy);color:#fff;border-radius:8px 0 0 8px;padding:10px 6px;writing-mode:vertical-rl;font-weight:800;cursor:pointer;z-index:20}
.acx-banner{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;margin-bottom:12px;border:1px solid #bbf7d0;background:#f0fdf4;border-radius:8px;font-size:12px}
.acx-banner.error{border-color:#fecaca;background:#fef2f2}
.acx-banner strong{display:block;margin-bottom:2px}.acx-banner span{color:#475569}
.acx-banner .close{margin-left:auto;border:0;background:transparent;cursor:pointer;font-size:18px;line-height:1}
.acx-ov{position:fixed;inset:0;background:rgba(15,25,40,.45);z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px}
.acx-md{background:#fff;border-radius:12px;width:470px;max-width:94vw;max-height:86vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:Inter,"Segoe UI",Arial,sans-serif;font-size:12.5px;color:#111827}
.acx-md *{box-sizing:border-box}
.acx-md input,.acx-md select,.acx-md textarea{font-family:inherit;font-size:12.5px;border:1px solid #D1D5DB;border-radius:6px;padding:6px 9px;background:#fff;outline:none}
.acx-md input:disabled,.acx-md select:disabled{background:#F3F4F6;color:#6B7280}
.acx-md textarea{width:100%;min-height:70px;resize:vertical}
.acx-md .mh{background:#102A43;color:#fff;padding:12px 16px;border-radius:12px 12px 0 0;display:flex;align-items:center}
.acx-md .mh b{font-size:15px}.acx-md .mh .x{margin-left:auto;cursor:pointer;color:#AAB4C0;background:none;border:none}
.acx-md .mb{padding:14px 16px;overflow:auto}.acx-md .mf{padding:12px 16px;border-top:1px solid #E5E7EB;display:flex;justify-content:flex-end;gap:8px}
.acx-md .mut2{color:#4B5563}
.acx-md .acx-btn{border:1px solid #D1D5DB;border-radius:6px;padding:6px 12px;background:#fff;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap}
.acx-md .acx-btn.p{background:#102A43;color:#fff;border-color:#102A43}
.acx-md .acx-btn.link{border:none;background:none;color:#1559A6;padding:0}
.acx-md .acx-btn:disabled{cursor:not-allowed;color:#B6BCC6;border-color:#E5E7EB;background:#FAFAFB}
.acx-md .acx-vl{display:flex;flex-direction:column}
.acx-md .acx-vr{display:flex;gap:10px;padding:7px 0;border-bottom:1px solid #F0F1F3;align-items:flex-start}
.acx-md .acx-vr .lb{flex:0 0 160px;color:#4B5563}.acx-md .acx-vr .rs{flex:1;font-weight:700}
.acx-md .acx-vr.ok .rs{color:#15803D}.acx-md .acx-vr.no .rs{color:#C0392B}
.acx-err{color:#C0392B;font-size:11.5px;padding:0 16px 10px}
.acx-fl{display:block;font-size:11.5px;font-weight:700;margin:10px 0 4px}
.acx-row2{display:flex;gap:10px}.acx-row2>div{flex:1;min-width:0}.acx-row2 input,.acx-row2 select{width:100%}
.acx-year-picker{position:relative;width:100%;z-index:1}
.acx-year-picker[open]{z-index:100}
.acx-year-picker>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:36px;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;background:#fff;cursor:pointer;font:inherit;color:#111827}
.acx-year-picker>summary::-webkit-details-marker{display:none}
.acx-year-picker>summary:focus-visible{outline:2px solid var(--active);outline-offset:2px}
.acx-year-chevron{font-size:12px;color:#64748B}
.acx-year-options{position:absolute;top:calc(100% + 5px);left:0;right:0;z-index:101;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;max-height:156px;overflow-y:auto;overscroll-behavior:contain;padding:7px;margin:0;border:1px solid #D1D5DB;border-radius:7px;background:#fff;box-shadow:0 6px 18px rgba(15,23,42,.16)}
.acx-year-options button{min-height:30px;border:0;border-radius:4px;background:transparent;color:#334155;font:inherit;cursor:pointer}
.acx-year-options button:hover{background:#EEF4FB}
.acx-year-options button.selected{background:#1D5FA7;color:#fff;font-weight:700}
.acx-year-options button:focus-visible{outline:2px solid var(--active);outline-offset:1px}
.acx-md .acx-hint{color:#6B7280;font-size:11.5px;margin-top:6px}
.acx-hist{max-height:200px;overflow:auto;margin-top:10px;border-top:1px solid #E5E7EB}
.acx-hist .h1{padding:7px 0;border-bottom:1px solid #F0F1F3}.acx-hist .h1 .m1{color:#6B7280;font-size:10.5px}
.acx-pl{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid #F0F1F3}
.acx-pl b.n{color:#B7791F}.acx-pl .m1{color:#6B7280;font-size:11px}
@media(max-width:1100px){.acx-work{flex-direction:column}.acx-panel{width:100%!important}.acx-twoc{flex-direction:column}}
${filterTableCss(".acx", ".acx-g")}
.acx .acx-g th.ft-th{position:sticky;top:0;overflow:visible}
/* grid lines */
.acx .acx-g th,.acx .acx-g td{border-right:1px solid var(--hl);border-bottom:1px solid var(--hl)}
.acx .acx-g th:last-child,.acx .acx-g td:last-child{border-right:0}
/* active filter: dark box, white funnel (".acx button{color:inherit}" had turned the funnel dark too) */
.acx .ft-head button[class*="bg-[#102a43]"]{color:#fff}
.acx .ft-head button[class*="bg-[#102a43]"] svg{color:#fff;stroke:#fff;fill:#fff}
/* Narrow screen (left menu open): tighter tabs and buttons so the tab row and its buttons stay on one line */
@container (max-width:1150px){.acx-ttrow{gap:8px}.acx-ttabs .ty{padding:9px var(--typn,8px);gap:4px;font-size:12.5px}.acx-ttabs .ty .cnt{padding:1px 5px}.acx-ttbtns .acx-btn.cta{padding:6px 10px;font-size:11.5px;letter-spacing:.01em}.acx-ttbtns{gap:6px}.acx-srch{width:130px}}
`;