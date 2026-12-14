/*
 * Storage seam for HR Operations › Exceptional settings.
 *
 * Every Exceptional tab reads and writes through readStore / writeStore.
 * They use this browser's localStorage today; to move the settings to
 * Catalyst, replace these two functions (and keep the keys as record names).
 */

export const STORE_KEYS = {
  config: "exceptional-config-v1", // Configuration tab
  matrix: "exceptional-matrix-v1", // Approval matrix tab
  alerts: "exceptional-alerts-v1", // Alerts tab
  population: "exceptional-population-v1", // Who is counted tab
  process: "exceptional-matrix-process", // process opened on the Approval matrix
};

export function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: the screen still works for this visit */
  }
}

export const stamp = () =>
  new Date().toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

// Title Case for display (small words stay lower-case unless first).
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "vs"]);
export const titleCase = (text) =>
  String(text ?? "")
    .split(/(\s+|\/|-)/)
    .map((part, i) => {
      if (!/[a-z]/i.test(part) || /^\s+$/.test(part)) return part;
      const w = part.toLowerCase();
      return i > 0 && SMALL.has(w) ? w : part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("");

export const clone = (value) => JSON.parse(JSON.stringify(value));

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/* ---------------- Approval matrix defaults ---------------- */

export const TH_ON = [
  ["delta", "Delta"],
  ["hk", "Hike Amount"],
  ["pb", "PB for This Year"],
  ["rb", "RB for This Year"],
  ["tpn", "Target PB for Next Year"],
];

// Roles that come from each employee's own row (not configured here).
export const ROW_ROLES = ["Comp. Manager", "Appraiser Tech-ED"];

export const TRIGGERS = {
  send: "When the Tech-ED clicks Send for approval",
  input: "As soon as the request is created (on input)",
};

export const TX_NAMES = {
  send: "Send for Approval",
  approve: "Approve",
  back: "Send Back",
  resend: "Resend",
  reject: "Reject",
  withdraw: "Withdraw",
};

export const TX_DEFAULT = {
  send: { eff: true, just: true, emailNext: true, reserve: true },
  approve: { remark: false, emailNext: true, emailTE: true },
  back: { remark: true, emailTE: true },
  resend: { eff: true, just: false, emailNext: true },
  reject: { reason: true, emailTE: true, release: true },
  withdraw: { reason: true, emailNext: true, release: true },
};

let nextId = 1;
export const newLevelId = () => `lv${Date.now().toString(36)}${nextId++}`;

export function makeLevel(label, role, extra = {}) {
  return {
    id: newLevelId(),
    who: "role",
    role,
    label,
    name: "",
    email: "",
    acts: { approve: true, reject: true, back: true, remove: false },
    th: false,
    on: "delta",
    type: "amt",
    val: 0,
    ...extra,
  };
}

export const DEFAULT_MATRIX = {
  roles: [
    { role: "HR Partner", name: "Prabhuprasad", email: "hr.approver@company.com" },
    { role: "Finance Controller", name: "Ramesh K", email: "finance.approver@company.com" },
    { role: "HR Head", name: "Sunita R", email: "hr.head@company.com" },
  ],
  flows: {
    "Counter Offer": {
      trigger: "send",
      levels: [
        makeLevel("HR", "HR Partner"),
        makeLevel("Finance", "Finance Controller", { th: true, val: 300000 }),
        makeLevel("HR Head", "", { who: "named", name: "Sunita R", email: "hr.head@company.com", th: true, val: 50000 }),
      ],
      tx: clone(TX_DEFAULT),
    },
  },
  log: [],
};

export const defaultFlow = () => ({
  trigger: "input",
  levels: [makeLevel("HR", "HR Partner")],
  tx: clone(TX_DEFAULT),
});

export function loadMatrix() {
  const saved = readStore(STORE_KEYS.matrix, null);
  return saved && saved.flows && saved.roles ? saved : clone(DEFAULT_MATRIX);
}

/* ---------------- Request types (Configuration tab) ---------------- */

export const DEFAULT_RTYPES = ["Counter Offer", "Delegation", "Other"];

// "Screen Access" was removed as a request type; drop it from settings saved earlier.
export const isRemovedRequestType = (name) => String(name ?? "").trim().toLowerCase() === "screen access";

export function requestTypeNames() {
  const cfg = readStore(STORE_KEYS.config, null);
  const names = Array.isArray(cfg?.rtypes) ? cfg.rtypes.map((t) => t.name).filter((n) => !isRemovedRequestType(n)) : DEFAULT_RTYPES;
  return names.length ? names : DEFAULT_RTYPES;
}

// How many approval levels a request type has (for the Configuration tab).
export function levelsFor(name) {
  const matrix = loadMatrix();
  return (matrix.flows[name] || (name === "Counter Offer" ? DEFAULT_MATRIX.flows[name] : defaultFlow())).levels.length;
}

/* ---------------- Alerts defaults ---------------- */

export const DEFAULT_ALERTS = [
  { key: "wait", label: "Request Waiting at My Level", to: "Current approver", on: true },
  { key: "back", label: "Request Sent Back", to: "Tech-ED", on: true },
  { key: "rejected", label: "Request Rejected", to: "Tech-ED", on: true },
  { key: "approved", label: "Request Approved (Final)", to: "Tech-ED", on: true },
  { key: "draft", label: "Draft Not Sent", to: "Tech-ED", on: true },
  { key: "budget", label: "Pool Used Above (%)", to: "HR Partner", on: true, param: 70 },
  { key: "over", label: "Tech-ED Over Allocation", to: "HR Partner", on: true },
  { key: "closing", label: "Cycle Closes Within (Days)", to: "HR Partner", on: true, param: 120 },
];

/* ---------------- Population defaults ---------------- */

export const MFIELDS = [
  ["et", "Emp Type", ["employeeType", "employee_type", "empType", "emp_type", "Employee_Type", "Emp_Type"]],
  ["dept", "Department", ["department", "Department", "organization", "orgtn"]],
  ["loc", "Location", ["location", "Location", "work_location", "workLocation"]],
  ["band", "Band", ["band", "Band"]],
  ["skill", "Skill Type", ["skillType", "Skill_Type", "skill_type", "skill"]],
  ["src", "Source of Hire", ["sourceOfHire", "source_of_hire", "Source_Of_Hire"]],
];

export const DEFAULT_POPULATION = { rules: {}, ids: [] };

// First non-empty value among the aliases a record may use.
export function pick(record, aliases) {
  for (const key of aliases) {
    const v = record?.[key];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
}

export const STATUS_ALIASES = ["employeeStatus", "employee_status", "Employee_Status", "status", "Status"];
export const ID_ALIASES = ["empId", "emp_id", "employeeId", "employee_id", "Emp_Id", "id"];

export const isInactive = (record) => {
  const s = pick(record, STATUS_ALIASES).toLowerCase();
  return s === "inactive" || s === "exited" || s === "resigned";
};