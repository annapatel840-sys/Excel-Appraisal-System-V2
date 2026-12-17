"use strict";

/* ACCESS CONTROL: ./accessCore.js is a byte-for-byte copy of
   functions/accessapi/accessCore.js and MUST stay identical to it
   (every Catalyst function deploys separately). Edit the accessapi copy,
   then copy it here. See docs/ACCESS_SPEC.md. */

const zlib = require("zlib");
const express = require("express");
const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");

const app = express();

const DEFAULT_LIMIT = 20;
// The Appraisal Sheet roster is loaded as one bounded response. Avoid splitting
// an HR roster of 2,000+ employees into multiple requests because every page
// repeats the same full Data Store reads and enrichment work.
const MAX_LIMIT = 5000;
const DATASTORE_PAGE_SIZE = 200;
// How long into a roster GET the payroll-derived lookups may still be written
// back to Appraisal_Sheet. Catalyst ends a request after ~30 s (408).
const ROSTER_WRITE_BUDGET_MS = 18000;

// Appraisal_Sheet inputs a save checks for a concurrent change (body.expected):
// the columns people type into that the grid shows exactly as stored. Values
// the roster derives or rewrites on load (base pay, ratings, RR%, months,
// target criteria, ...) are not checked - the grid's value for them is not the
// stored one, so every save would look like a conflict.
const CONFLICT_COLUMNS = {
  hike_amount: "number",
  hike_pct: "number",
  allocated_pb_amount: "number",
  pb_installment: "number",
  new_pb_to_be_offered: "number",
  new_pb_installment: "number",
  new_rb: "number",
  target_pb_next_year: "number",
  eligible_for_promotion: "text",
  new_title: "text",
  at_risk: "text",
  comp_manager_remarks: "text",
};
const CONFLICT_LABELS = {
  hike_amount: "Hike Amount",
  hike_pct: "Hike %",
  allocated_pb_amount: "Allocated PB Amount",
  pb_installment: "PB Installment",
  new_pb_to_be_offered: "New PB to be Offered",
  new_pb_installment: "New PB Installment",
  new_rb: "New RB",
  target_pb_next_year: "Target PB for Next Year",
  eligible_for_promotion: "Eligible for Promotion",
  new_title: "New Title",
  at_risk: "At Risk",
  comp_manager_remarks: "Comp Manager Remarks",
};

// Columns whose stored value differs from the value the browser showed
// before the edit. Empty and 0 are the same number, as the grid shows an empty
// number as 0; text is compared trimmed. Returns [{ column, expected, current }].
function findSaveConflicts(storedRow, expected, columns) {
  if (!expected || typeof expected !== "object") return [];
  const asNumber = function (value) {
    const n = Number(String(value ?? "").replace(/[₹,\s]/g, ""));
    return Number.isFinite(n) ? n : NaN;
  };
  const asText = function (value) {
    return value === null || value === undefined ? "" : String(value).trim();
  };
  // Roster reads display an unset promotion flag as "No". Match that display
  // default to the stored empty value for conflict checks only.
  const asComparableText = function (column, value) {
    const text = asText(value);
    if (column === "eligible_for_promotion" && text === "") return "No";
    return text;
  };
  return columns
    .filter(function (column) {
      const kind = CONFLICT_COLUMNS[column];
      if (!kind || !Object.prototype.hasOwnProperty.call(expected, column))
        return false;
      if (kind === "number") {
        const stored = asNumber(
          asText(storedRow[column]) === "" ? 0 : storedRow[column],
        );
        const shown = asNumber(
          asText(expected[column]) === "" ? 0 : expected[column],
        );
        if (Number.isNaN(stored) || Number.isNaN(shown))
          return asText(storedRow[column]) !== asText(expected[column]);
        return Math.abs(stored - shown) > 0.005;
      }
      return (
        asComparableText(column, storedRow[column]) !==
        asComparableText(column, expected[column])
      );
    })
    .map(function (column) {
      return {
        column: column,
        expected: expected[column],
        current: asText(storedRow[column]),
      };
    });
}

const EMPLOYEES_TABLE_ID = "74008000000039094";
const EMPLOYEE_MASTER_TABLE_ID = "74008000000035727";
const PAYROLL_DATA_TABLE_ID = "74008000000035326";
const FEEDBACK_RATING_TABLE_ID = "74008000000022041";
const APPRAISAL_CYCLE_TABLE_ID = "74008000000034190";
const ELIGIBILITY_TABLE_ID = "74008000000057046";
const DELEGATION_TABLE_ID = "74008000000036124";
// COMP_MANAGER_TRANSFER START
const COMP_MANAGER_TRANSFER_HISTORY_TABLE_ID = "74008000000462004";
// COMP_MANAGER_TRANSFER END
// Past cycles' Delegation, loaded through Historical Import.
const PREVIOUS_DELEGATION_TABLE_ID = "74008000000096255";

/* ============================================================
   EXPRESS JSON BODY PARSER
   ============================================================ */

app.use(express.json());

/* ============================================================
   CORS
   ============================================================ */

const corsHeaders = {
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Requested-With",
};

app.use(function (req, res, next) {
  Object.entries(corsHeaders).forEach(function ([key, value]) {
    res.setHeader(key, value);
  });

  next();
});

/* ============================================================
   JSON RESPONSE
   ============================================================ */

// Responses over this size are gzipped when the caller asks for it (gz=1)
// and the browser accepts gzip. The 2,000-row roster is ~5 MB of JSON and
// ~0.5 MB gzipped; level 1 compresses it in tens of milliseconds.
const GZIP_MIN_BYTES = 32 * 1024;

function sendJson(res, statusCode, body) {
  const req = res.req;
  const wantsGzip =
    req &&
    req.query &&
    req.query.gz === "1" &&
    /\bgzip\b/i.test(String(req.headers["accept-encoding"] || ""));
  if (wantsGzip) {
    const text = JSON.stringify(body);
    if (Buffer.byteLength(text) >= GZIP_MIN_BYTES) {
      res.status(statusCode);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      return res.end(zlib.gzipSync(text, { level: 1 }));
    }
  }
  return res.status(statusCode).json(body);
}

/* ============================================================
   OPTIONS / PREFLIGHT
   ============================================================ */

app.use(function (req, res, next) {
  if (req.method === "OPTIONS") {
    return sendJson(res, 200, {
      success: true,
    });
  }

  next();
});

/* ============================================================
   ACCESS CONTROL (docs/ACCESS_SPEC.md)

   Dry run (ACCESS_ENFORCE != 'true'): the legacy behaviour below is kept
   unchanged; refusals are only logged ("ACCESS dry-run: would deny ...").
   Enforced: the access object is the single source of truth (the legacy
   isHRUser / employeeBelongsToCurrentUser scoping is not used).
   ============================================================ */

// Screens whose pages read Appraisal_Sheet rows through this function.
const READ_SCREENS = [
  "dashboard",
  "appraisalSheet",
  "detailScreen",
  "budgetAllocation",
  "budgetDistribution",
  "teamChanges",
  "delegation",
  "employeeMaster",
];
const EDIT_SCREENS = ["appraisalSheet", "detailScreen"];

// Field kind (input / pair / master / upload / calc) by field key.
const FIELD_KIND = Object.fromEntries(
  access.START_CATALOG.filter(function (c) {
    return c.type === "field";
  }).map(function (c) {
    return [c.key, c.kind];
  }),
);

// Appraisal Sheet input columns that must remain editable by assigned Tech-Ed
// and Comp Manager users even when an older deployed access catalogue has not
// yet learned their field-key mapping. Screen permission and employee scope
// are still enforced before any update.
const APPRAISAL_INPUT_COLUMNS = new Set([
  "allocated_pb_amount",
  "pb_installment",
  "new_pb_to_be_offered",
  "new_pb_installment",
  "new_rb",
  "hike_amount",
  "hike_pct",
  "target_pb_next_year",
  "target_PB_criteria",
  "comp_manager_remarks",
  "eligible_for_promotion",
  "new_title",
  "at_risk",
]);

// Columns whose change alters the hierarchy / identity used by access.
const HIERARCHY_COLUMNS = new Set([
  "status",
  "eligible_status",
  "reporting_manager",
  "manager",
  "comp_manager",
  "appraiser_tech_ed",
  "manager_email_id",
  "super_man_email_id",
  "name",
  "designation",
]);

async function checkAccess(req) {
  const userApp = catalyst.initialize(req);
  const adminApp = catalyst.initialize(req, { scope: "admin" });

  try {
    return await access.check(userApp, adminApp);
  } catch (error) {
    if (access.isEnforced()) throw error;
    // Dry run must never change legacy behaviour, even if access data is unreadable.
    console.log("ACCESS dry-run: access check failed:", error && error.message);
    return { dryRun: true, enforced: false, denied: error };
  }
}

// Employees whose Exceptional appraisal has reached a level where this person is
// an Approval Matrix approver. They may view those employees, whatever their role.
async function approvalEmpIds(req, a) {
  const ids = new Set();
  const email = String(a?.user?.email || "").trim().toLowerCase();
  if (!email) return ids;
  try {
    const rows = await catalyst.initialize(req, { scope: "admin" }).zcql().executeZCQLQuery(
      "SELECT emp_id, request_data FROM Exceptional_Appraisal_Requests ORDER BY ROWID DESC LIMIT 0, 300",
    );
    rows.forEach((item) => {
      const row = item.Exceptional_Appraisal_Requests || item;
      let approval;
      try { approval = JSON.parse(row.request_data || "{}").approval; } catch (_) { return; }
      if (!approval?.approvers) return;
      const upTo = approval.current ? approval.stages.indexOf(approval.current) : (approval.decisions || []).length - 1;
      if (approval.stages.slice(0, upTo + 1).some((key) => approval.approvers[key]?.includes(email)))
        ids.add(String(row.emp_id || "").trim().toLowerCase());
    });
  } catch (error) {
    console.warn("Approval employees not read:", error.message);
  }
  return ids;
}

// The Access screen matrix can grant a screen level for one System Location
// only (req.access.locationScreens). The app applies it when that location is
// selected in the top bar, so the roster request must honour it too; otherwise
// a role that has the Appraisal Sheet for "India" only (e.g. Finance Controller)
// is shown the screen but refused its data ("You do not have access to this screen").
function withLocationScreens(a, location) {
  const wanted = String(location || "").trim().toLowerCase();
  if (!a || !a.locationScreens || !wanted || wanted === "all" || wanted === "all locations") return a;
  const merged = Object.assign({}, a.screens);
  Object.keys(a.locationScreens).forEach(function (loc) {
    const name = String(loc || "").trim().toLowerCase();
    if (name === wanted) Object.assign(merged, a.locationScreens[loc]);
  });
  return Object.assign({}, a, { screens: merged });
}

function requireAnyScreen(a, keys, level) {
  const ok = keys.some(function (key) {
    try {
      access.requireScreen(a, key, level);
      return true;
    } catch (error) {
      if (error instanceof access.HttpError) return false;
      throw error;
    }
  });

  if (!ok) {
    throw new access.HttpError(403, "You do not have access to this screen.");
  }
}

// owned: emp_ids (lower-case) the signed-in Tech-ED owns by Employee_Master
// ROWID (see techEdOwnedEmpIds) — the same rule the list (GET) uses, so a
// Tech-ED can save every row they can see even without Delegation rows.
function requireInScope(a, empIds, owned) {
  const outside = empIds.filter(function (empId) {
    if (
      owned &&
      owned.has(
        String(empId || "")
          .trim()
          .toLowerCase(),
      )
    )
      return false;
    return !access.inScope(a, empId);
  });

  if (outside.length) {
    throw new access.HttpError(
      403,
      "You do not have access to employee(s): " + outside.join(", ") + ".",
    );
  }
}

/*
 * Appraisal_Sheet columns a user may change:
 *   - input / pair fields  → the field must be 'edit' for the user;
 *   - master / upload fields and every non-field column (status,
 *     eligible_status, manager_email_id, department, joining_date…)
 *     → HR master data: edit on the employeeMaster screen.
 */
function isMasterColumn(column) {
  const key = access.fieldOfColumn(column);
  // Known appraisal input columns are not Employee_Master fields. This
  // fallback is important during a staged deployment when employeesapi and
  // accessCore may not yet have the same field catalogue version.
  if (!key) return !APPRAISAL_INPUT_COLUMNS.has(column);
  const kind = FIELD_KIND[key];
  return kind === "master" || kind === "upload";
}

function requireEditableColumns(a, columns) {
  const masterColumns = columns.filter(isMasterColumn);
  const fieldColumns = columns.filter(function (c) {
    return !isMasterColumn(c);
  });

  if (masterColumns.length) {
    try {
      access.requireScreen(a, "employeeMaster", "edit");
    } catch (error) {
      if (!(error instanceof access.HttpError)) throw error;
      throw new access.HttpError(
        403,
        "Only HR (Employee Master edit) can change: " +
          masterColumns.join(", ") +
          ".",
      );
    }
  }

  access.requireEditColumns(a, fieldColumns);
}

// Hidden columns removed; orgExp mirrors wissen_experience so it goes too.
function shapeEmployee(a, row) {
  const out = access.shapeRowByColumns(a, row);

  if (a.fields && a.fields.wissenExperience === "hidden") {
    delete out.orgExp;
    delete out.wissen_experience;
  }

  return out;
}

async function bumpAccessVersion(req, a, why) {
  try {
    await access.bumpVersion(
      catalyst.initialize(req, { scope: "admin" }),
      (a && a.user && a.user.email) || "",
      why,
    );
  } catch (error) {
    console.error("ACCESS bumpVersion failed:", error && error.message);
  }
}

function sendAccessError(res, error) {
  return sendJson(res, error.status || 403, {
    success: false,
    message: error.message,
    enforced: true,
  });
}

app.use(async function (req, res, next) {
  try {
    req.access = await checkAccess(req);
  } catch (error) {
    if (error instanceof access.HttpError) return sendAccessError(res, error);

    console.error("employeesapi ACCESS ERROR:", error);
    return sendJson(res, 500, {
      success: false,
      message:
        error && error.message ? error.message : "Internal server error.",
    });
  }

  next();
});

/* ============================================================
   HELPERS
   ============================================================ */

function getQueryParams(req) {
  return req.queryParams || req.query || {};
}

function getPositiveInteger(value, fallback) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.max(1, Math.floor(number));
}

function normalizeStatus(value) {
  const status = String(value || "")
    .trim()
    .toLowerCase();

  if (status === "active") {
    return "Active";
  }

  if (status === "inactive") {
    return "Inactive";
  }

  return "";
}

/* ============================================================
   HR UNIVERSAL ACCESS
   HR users are not restricted by appraisal status/eligibility.
   ============================================================ */

function isHRUser(user) {
  const role = String(user?.role_details?.role_name || user?.role_name || "")
    .trim()
    .toLowerCase();

  return role === "hr" || role === "global hr";
}

/* ============================================================
   TECHED ACCESS
   Non-HR users see only employees assigned to them in
   Employees.appraiser_tech_ed.
   The assignment may contain EMP ID + name, so compare against
   the signed-in user's id, email, and display/name variants.
   ============================================================ */

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function getCurrentUserMatchValues(user) {
  const firstName = user?.first_name || "";
  const lastName = user?.last_name || "";

  return [
    user?.user_id,
    user?.empId,
    user?.email_id,
    user?.email,
    user?.display_name,
    user?.name,
    firstName,
    lastName,
    [firstName, lastName].filter(Boolean).join(" "),
  ]
    .map(normalizeText)
    .filter(Boolean);
}

// ROWID of the Active, non-archived appraisal cycle ("" when none).
// Pass an admin-scoped datastore: app roles (HR, Tech-Ed, Comp. Manager) have
// no permission on Appraisal_Cycle_Master. A read failure is thrown, never
// treated as "no Active cycle", so a save cannot fall back to another row.
// One employee's rows of Appraisal_Sheet or Employee_Master, through a single
// ZCQL query instead of reading the whole table (ZCQL "=" ignores case, like
// the emp_id comparisons below). Returns null when the query can't be used -
// an ID with unexpected characters, no ZCQL, an error, or a full page - and
// the caller then reads the whole table.
async function zcqlRowsByEmpId(app, tableName, empId) {
  const id = String(empId || "").trim();
  if (!/^[A-Za-z0-9 _.-]+$/.test(id) || !app || typeof app.zcql !== "function")
    return null;
  try {
    const result = await withDataStoreRetry(
      () =>
        app
          .zcql()
          .executeZCQLQuery(
            "SELECT * FROM " +
              tableName +
              " WHERE emp_id = '" +
              id +
              "' ORDER BY ROWID ASC LIMIT 300",
          ),
      tableName + " rows of " + id,
    );
    const rows = (result || []).map(function (item) {
      return (item && (item[tableName] || Object.values(item)[0])) || {};
    });
    return rows.length < 300 ? rows : null;
  } catch (error) {
    console.warn(
      "ZCQL lookup of " +
        tableName +
        " for " +
        id +
        " failed; reading the table:",
      error?.message || error,
    );
    return null;
  }
}

// Which Active cycle a location's sheet uses. A cycle set up for exactly that
// location always wins over a cycle with no location / "All"; among equals an
// Annual cycle wins over New Joiner / Mid-Year, then the later start date.
// (Taking the first match let an old location-less cycle with the same start
// date open instead of "<Location> - Annual 2027".)
function pickCycleForLocation(cycles, location, locationOf) {
  const isAll = function (v) {
    return !v || ["all", "all locations", "alllocations"].includes(v);
  };
  const rank = function (cycle) {
    const loc = locationOf(cycle);
    const process = String(cycle?.process ?? cycle?.cycle_process ?? "")
      .trim()
      .toLowerCase();
    const type = String(cycle?.type ?? cycle?.cycle_type ?? "")
      .trim()
      .toLowerCase();
    return [
      location && loc === location ? 0 : 1,
      process === "annual" || type === "annual" ? 0 : 1,
    ];
  };
  const startOf = function (cycle) {
    const t = Date.parse(
      cycle?.start_date ?? cycle?.startDate ?? cycle?.start ?? "",
    );
    return Number.isFinite(t) ? t : 0;
  };
  return cycles
    .filter(function (cycle) {
      const loc = locationOf(cycle);
      return !location || isAll(loc) || loc === location;
    })
    .sort(function (a, b) {
      const ra = rank(a),
        rb = rank(b);
      return ra[0] - rb[0] || ra[1] - rb[1] || startOf(b) - startOf(a);
    })[0];
}

async function activeCycleRecord(
  datastore,
  requestedCycleId = "",
  requestedLocation = "",
) {
  const cycles = await readAllDataStoreRows(
    datastore.table(APPRAISAL_CYCLE_TABLE_ID),
  );
  const requested = String(requestedCycleId || "")
    .trim()
    .toLowerCase();
  const location = String(requestedLocation || "")
    .trim()
    .toLowerCase();
  const available = cycles.filter(function (cycle) {
    const status = String(
      cycle?.status ?? cycle?.cycle_status ?? cycle?.appraisal_status ?? "",
    )
      .trim()
      .toLowerCase();
    const archived = ["true", "1", "yes"].includes(
      String(cycle?.archived ?? "")
        .trim()
        .toLowerCase(),
    );
    const hidden = ["true", "1", "yes"].includes(
      String(cycle?.hidden ?? "")
        .trim()
        .toLowerCase(),
    );
    return ["active", "closed"].includes(status) && !archived && !hidden;
  });
  const aliasesFor = function (cycle) {
    const name = String(
      cycle?.cycle_name ??
        cycle?.cycleName ??
        cycle?.name ??
        cycle?.appraisal_year ??
        "",
    ).trim();
    const cycleLocation = String(
      cycle?.location ?? cycle?.cycle_location ?? cycle?.cycleLocation ?? "",
    ).trim();
    return [
      cycle?.ROWID,
      cycle?.rowid,
      cycle?.id,
      cycle?.ID,
      cycle?.cycle_id,
      cycle?.appraisal_cycle_id,
      cycle?.cycleId,
      cycle?.appraisalCycleId,
      name,
      cycle?.appraisal_year,
      cycle?.appraisalYear,
      cycleLocation && name ? cycleLocation + " - " + name : "",
    ]
      .map(historyReference)
      .filter(Boolean)
      .map(function (value) {
        return value.toLowerCase();
      });
  };
  const locationOf = function (cycle) {
    return String(
      cycle?.location ?? cycle?.cycle_location ?? cycle?.cycleLocation ?? "",
    )
      .trim()
      .toLowerCase();
  };
  const active = requested
    ? available.find(function (cycle) {
        return aliasesFor(cycle).includes(requested);
      })
    : pickCycleForLocation(
        available.filter(
          (cycle) =>
            String(
              cycle?.status ??
                cycle?.cycle_status ??
                cycle?.appraisal_status ??
                "",
            )
              .trim()
              .toLowerCase() === "active",
        ),
        location,
        locationOf,
      ) ||
      pickCycleForLocation(
        available.filter(
          (cycle) =>
            String(
              cycle?.status ??
                cycle?.cycle_status ??
                cycle?.appraisal_status ??
                "",
            )
              .trim()
              .toLowerCase() === "closed",
        ),
        location,
        locationOf,
      );
  return active || null;
}

// ROWIDs of every Active cycle (one per location).
async function activeCycleRowIds(datastore) {
  const cycles = await readAllDataStoreRows(
    datastore.table(APPRAISAL_CYCLE_TABLE_ID),
  );
  const ids = new Set();
  cycles.forEach(function (cycle) {
    const status = String(
      cycle?.status ?? cycle?.cycle_status ?? cycle?.appraisal_status ?? "",
    )
      .trim()
      .toLowerCase();
    const archived = ["true", "1", "yes"].includes(
      String(cycle?.archived ?? "")
        .trim()
        .toLowerCase(),
    );
    const hidden = ["true", "1", "yes"].includes(
      String(cycle?.hidden ?? "")
        .trim()
        .toLowerCase(),
    );
    const id = String(
      cycle?.ROWID ?? cycle?.rowid ?? cycle?.id ?? cycle?.ID ?? "",
    ).trim();
    if (status === "active" && !archived && !hidden && id) ids.add(id);
  });
  return ids;
}

async function activeCycleRowId(datastore, requestedCycleId = "") {
  const active = await activeCycleRecord(datastore, requestedCycleId);
  return active
    ? String(
        active.ROWID ?? active.rowid ?? active.id ?? active.ID ?? "",
      ).trim()
    : "";
}

// Employee_Master ROWID for a Delegation value: a ROWID, an employee ID, or
// "EMP002 - Ashok Kumar".
function masterRowIdFor(value, masterRows) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const rowIdOf = function (row) {
    return String(row.ROWID || row.rowid || "").trim();
  };
  const exact = (masterRows || []).find(function (row) {
    return rowIdOf(row) === raw;
  });
  if (exact) return rowIdOf(exact);
  const empId = raw
    .split(/\s+-\s+/)[0]
    .trim()
    .toLowerCase();
  const byEmpId = (masterRows || []).find(function (row) {
    return (
      String(row.emp_id || "")
        .trim()
        .toLowerCase() === empId
    );
  });
  return byEmpId ? rowIdOf(byEmpId) : "";
}

// onlyEmpIds (with app): the check is only needed for these employees, so only
// their Appraisal_Sheet rows are read. Each row is judged on its own, so the
// answer for them is the same as from the whole sheet. Employee_Master is still
// read in full: the signed-in user and the Tech-ED / Comp Manager lookups can
// be any row.
async function techEdOwnedEmpIds(datastore, a, onlyEmpIds, app) {
  const owned = new Set();
  if (!a || !a.enforced || (a.scope && a.scope.all) || a.role !== "techEd")
    return owned;
  const readSheetRows = async function () {
    if (!onlyEmpIds || !onlyEmpIds.length) return getAllEmployees(datastore);
    const found = [];
    for (const empId of onlyEmpIds) {
      const rows = await zcqlRowsByEmpId(app, "Appraisal_Sheet", empId);
      if (!rows) {
        const wanted = new Set(
          onlyEmpIds.map(function (id) {
            return String(id || "")
              .trim()
              .toLowerCase();
          }),
        );
        return (await getAllEmployees(datastore)).filter(function (row) {
          return wanted.has(
            String(row.emp_id || "")
              .trim()
              .toLowerCase(),
          );
        });
      }
      found.push(...rows.map(normalizeEmployeeResponse));
    }
    return found;
  };
  const [appraisalRows, masterRows] = await Promise.all([
    readSheetRows(),
    getAllEmployeeMaster(datastore),
  ]);
  const masterMap = buildEmployeeMasterMap(masterRows);
  const myRowId = currentUserMasterRowId(a.user, masterRows);
  mergeEmployeeMasterIntoAppraisal(appraisalRows, masterMap).forEach(
    function (employee) {
      if (employeeBelongsToCurrentUser(employee, a.user, myRowId)) {
        owned.add(
          String(employee.emp_id || "")
            .trim()
            .toLowerCase(),
        );
      }
    },
  );
  return owned;
}

/* Tech-ED ownership by Employee_Master ROWID.
   Appraisal_Sheet.appraiser_tech_ed (lookup) stores the Tech-ED's
   Employee_Master ROWID. Older rows hold "EMPxxxx - Name" text, which is
   resolved to the same ROWID through the employee ID. */
function techEdOwnerRowId(row, master, employeeMasterMap) {
  const candidates = [
    row.appraiser_tech_ed,
    row.appraiser_tech_ed,
    master.appraiser_tech_ed,
    master.appraiser_tech_ed,
  ]
    .map(function (value) {
      return String(value || "").trim();
    })
    .filter(Boolean);
  for (const value of candidates) {
    if (/^[0-9]+$/.test(value)) return value; // already an Employee_Master ROWID
    const empId = value
      .split(/\s+-\s+/)[0]
      .trim()
      .toLowerCase();
    const owner = employeeMasterMap.get(empId);
    const ownerRowId = owner && String(owner.ROWID || owner.rowid || "").trim();
    if (ownerRowId) return ownerRowId;
  }
  return "";
}

// The signed-in user's Employee_Master ROWID (matched by email, else employee ID).
function currentUserMasterRowId(user, employeeMasterRows) {
  if (!user) return "";
  const emails = [user.email_id, user.email]
    .map(function (v) {
      return String(v || "")
        .trim()
        .toLowerCase();
    })
    .filter(Boolean);
  const empId = String(user.empId || user.emp_id || "")
    .trim()
    .toLowerCase();
  const me = (employeeMasterRows || []).find(function (row) {
    const rowEmail = String(row.email_id || row.email || "")
      .trim()
      .toLowerCase();
    const rowEmpId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    return (
      (rowEmail && emails.includes(rowEmail)) || (empId && rowEmpId === empId)
    );
  });
  return me ? String(me.ROWID || me.rowid || "").trim() : "";
}

function employeeBelongsToCurrentUser(employee, user, myRowId) {
  // Row ID comparison is exact and decides whenever both IDs are known.
  const ownerRowId = String(
    employee?.appraiser_tech_ed_owner_row_id || "",
  ).trim();
  if (myRowId && ownerRowId) return ownerRowId === String(myRowId);
  if (/^[0-9]+$/.test(String(employee?.appraiser_tech_ed_row_id || "").trim()))
    return false;

  // Legacy text assignment ("EMPxxxx - Name") with no resolvable row ID.
  const assignedRaw = String(employee?.appraiser_tech_ed || "").trim();
  if (!assignedRaw) return false;

  const assigned = normalizeText(assignedRaw);

  // Direct dynamic matches: user id, email, or complete profile value.
  if (
    getCurrentUserMatchValues(user).some(function (value) {
      return (
        value &&
        (assigned === value ||
          assigned.includes(value) ||
          value.includes(assigned))
      );
    })
  ) {
    return true;
  }

  // Dynamic name match. Catalyst user profiles commonly provide first_name
  // and last_name separately, while the employee assignment can contain
  // "EMPxxxx - First Last". Match the user's name tokens without hardcoding
  // any employee ID or person.
  const firstName = normalizeText(user?.first_name);
  const lastName = normalizeText(user?.last_name);

  if (lastName && !assigned.includes(lastName)) {
    return false;
  }

  if (firstName) {
    const firstNameParts = String(user?.first_name || "")
      .trim()
      .split(/[^A-Za-z0-9]+/)
      .map(normalizeText)
      .filter(Boolean);

    const firstPartMatches = firstNameParts.some(function (part) {
      return part.length >= 3 && assigned.includes(part);
    });

    if (!firstPartMatches) {
      return false;
    }
  }

  return Boolean(lastName || firstName);
}

/* ============================================================
   EMPLOYEE RESPONSE NORMALIZATION
   ============================================================ */

function normalizeEmployeeResponse(employee) {
  const row = employee || {};

  const wissenExperience =
    row.wissen_experience !== undefined && row.wissen_experience !== null
      ? row.wissen_experience
      : row.wissenExperience !== undefined && row.wissenExperience !== null
        ? row.wissenExperience
        : "";

  const orgExp =
    row.orgExp !== undefined && row.orgExp !== null
      ? row.orgExp
      : wissenExperience;

  return {
    ...row,

    wissen_experience: wissenExperience,

    orgExp: orgExp,
  };
}

/* ============================================================
   ALLOWED FIELDS
   ============================================================ */

// Numeric columns editable from the Appraisal Sheet. Catalyst Data Store
// rejects empty strings/null for Double and Int columns, so normalize every
// cleared numeric cell to 0 before either Employee_Master or Appraisal_Sheet writes.
const NUMERIC_EDIT_FIELDS = new Set([
  "wissen_experience",
  "total_experience",
  "manager_rating",
  "interview_count",
  "rr_percent",
  "gross_margin",
  "rb_to_be_paid",
  "month_rb",
  "pb_to_be_paid",
  "month_pb",
  "current_annual_base_pay",
  "target_pb_allocated_for_may",
  "allocated_pb_amount",
  "pb_installment",
  "new_pb_to_be_offered",
  "new_pb_installment",
  "new_rb",
  "hike_amount",
  "hike_pct",
  "target_pb_next_year",
  "rating",
  "joining_bonus",
]);

function normalizeNumericEditValue(field, value) {
  if (!NUMERIC_EDIT_FIELDS.has(field)) return value;
  if (value === null || value === undefined || String(value).trim() === "")
    return 0;
  const numericValue = Number(String(value).replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(numericValue)) {
    throw new access.HttpError(400, field + " must be a valid number.");
  }
  return numericValue;
}

const ALLOWED_FIELDS = [
  "name",
  "designation",
  "reporting_manager",
  "comp_manager",
  "appraiser_tech_ed",
  "department",
  "manager",
  "status",
  "wissen_experience",
  "total_experience",
  "last_appraisal_date",
  "manager_rating",
  "interview_count",
  "rr_percent",
  "gross_margin",
  "rb_to_be_paid",
  "month_rb",
  "pb_to_be_paid",
  "month_pb",
  "current_annual_base_pay",
  "target_pb_allocated_for_may",
  "allocated_pb_amount",
  "pb_installment",
  "new_pb_to_be_offered",
  "new_pb_installment",
  "new_rb",
  "hike_amount",
  "hike_pct",
  "target_pb_next_year",
  "eligible_for_promotion",
  "new_title",
  "at_risk",
  "joining_date",
  "manager_email_id",
  "super_man_email_id",
  "rating",
  "eligible_status",
  "joining_bonus",
  "target_PB_criteria",
  "comp_manager_remarks",
];

function pickAllowedFields(body) {
  const data = {};

  ALLOWED_FIELDS.forEach(function (field) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = body[field];
    }
  });

  return data;
}

/* ============================================================
   GET ALL EMPLOYEES USING DATASTORE PAGINATION
   ============================================================ */

async function getAllEmployees(datastore) {
  const table = datastore.table(EMPLOYEES_TABLE_ID);

  let allRows = [];
  let nextToken = null;
  let moreRecords = true;

  while (moreRecords) {
    const options = {
      maxRows: DATASTORE_PAGE_SIZE,
    };

    if (nextToken) {
      options.nextToken = nextToken;
    }

    const result = await withDataStoreRetry(
      () => table.getPagedRows(options),
      "Appraisal_Sheet page",
    );

    const pageRows = Array.isArray(result.data) ? result.data : [];

    allRows = allRows.concat(
      pageRows.map(function (employee) {
        return normalizeEmployeeResponse(employee);
      }),
    );

    moreRecords = result.more_records === true;
    nextToken = result.next_token || null;

    if (!nextToken) {
      moreRecords = false;
    }
  }

  return allRows;
}

/* ============================================================
   GET ALL EMPLOYEE MASTER RECORDS USING DATASTORE PAGINATION
   ============================================================ */

async function getAllEmployeeMaster(datastore) {
  const table = datastore.table(EMPLOYEE_MASTER_TABLE_ID);

  let allRows = [];
  let nextToken = null;
  let moreRecords = true;

  while (moreRecords) {
    const options = {
      maxRows: DATASTORE_PAGE_SIZE,
    };

    if (nextToken) {
      options.nextToken = nextToken;
    }

    const result = await withDataStoreRetry(
      () => table.getPagedRows(options),
      "Employee_Master page",
    );

    const pageRows = Array.isArray(result.data) ? result.data : [];

    allRows = allRows.concat(pageRows);

    moreRecords = result.more_records === true;
    nextToken = result.next_token || null;

    if (!nextToken) {
      moreRecords = false;
    }
  }

  return allRows;
}

/* ============================================================
   BUILD EMPLOYEE MASTER MAP
   ============================================================ */

function buildEmployeeMasterMap(masterRows) {
  const map = new Map();

  (masterRows || []).forEach(function (row) {
    const empId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    const rowId = String(row.ROWID || row.rowid || row.id || "").trim();

    // Index by both the stable employee ID and Catalyst Row ID. The new
    // Appraisal_Sheet.appraiser_tech_ed lookup stores Employee_Master.ROWID.
    if (empId) map.set(empId, row);
    if (rowId) map.set(rowId, row);
  });

  return map;
}

// Strict person check against Employee_Master (used for the Comp Manager).
// A value counts only when it is a real employee whose NAME ALSO MATCHES
// Employee_Master:
//   - a ROWID or Employee ID that exists;
//   - "EMP002 - Ashok Kumar": the ID exists and the name is that employee's;
//   - a bare name that belongs to exactly one employee.
// It returns "ID - Name" for a match and "" otherwise (never free text).
const personNameKey = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const masterNameIndexCache = new WeakMap();
function masterNameIndex(employeeMasterMap) {
  let index = masterNameIndexCache.get(employeeMasterMap);
  if (index) return index;
  index = new Map();
  const seen = new Set();
  employeeMasterMap.forEach((row) => {
    const id = String(row?.emp_id || "")
      .trim()
      .toLowerCase();
    if (!id || seen.has(id)) return;
    seen.add(id);
    const key = personNameKey(row.emp_name || row.name);
    if (key) index.set(key, index.has(key) ? null : row);
  });
  masterNameIndexCache.set(employeeMasterMap, index);
  return index;
}
function matchMasterPerson(value, employeeMasterMap) {
  const raw = historyReference(value);
  if (!raw) return null;
  const direct =
    employeeMasterMap.get(raw) || employeeMasterMap.get(raw.toLowerCase());
  if (direct) return direct;
  const pair = raw.match(/^\s*(.+?)\s+-\s+(.+?)\s*$/);
  if (pair) {
    const row =
      employeeMasterMap.get(pair[1].trim()) ||
      employeeMasterMap.get(pair[1].trim().toLowerCase());
    if (!row) return null;
    const masterName = personNameKey(row.emp_name || row.name);
    return masterName && personNameKey(pair[2]) === masterName ? row : null;
  }
  return masterNameIndex(employeeMasterMap).get(personNameKey(raw)) || null;
}
function strictPersonLabel(value, employeeMasterMap) {
  const row = matchMasterPerson(value, employeeMasterMap);
  if (!row) return "";
  const id = String(row.emp_id || "").trim();
  const name = String(row.emp_name || row.name || "").trim();
  return id && name ? id + " - " + name : id || name;
}

/* ============================================================
   APPRAISAL_SHEET + EMPLOYEE_MASTER → APPRAISAL API SHAPE

   The new Data Store schema deliberately keeps employee master data
   separate from appraisal values. The UI still consumes one employee
   object, so join the two tables here instead of duplicating columns.
   ============================================================ */

// Catalyst Data Store COMPONENT concurrency is shared across functions. Keep
// reads bounded and retry only transient throttling/timeouts; never retry
// validation, permission, or schema errors.
function isTransientDataStoreError(error) {
  const status = Number(
    error && (error.statusCode || error.status || error.status_code),
  );
  const code = String((error && error.code) || "").toUpperCase();
  const message = String((error && error.message) || "").toLowerCase();
  return (
    [408, 429, 500, 502, 503, 504].includes(status) ||
    ["TOO_MANY_REQUESTS", "COMPONENT", "ETIMEDOUT", "ECONNRESET"].includes(
      code,
    ) ||
    /concurrency limit|too many requests|temporarily unavailable|timed out/.test(
      message,
    )
  );
}

async function withDataStoreRetry(operation, label) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= 3 || !isTransientDataStoreError(error)) throw error;
      const delay = 300 * 2 ** attempt + Math.floor(Math.random() * 200);
      console.warn(
        "Retrying transient Catalyst Data Store operation:",
        label,
        "attempt",
        attempt + 1,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

// Run independent table scans in small batches instead of firing every
// Catalyst COMPONENT request simultaneously. Optional tables retain the
// previous empty-array fallback; required tables still fail the request.
async function readDataStoreRowsInBatches(readers, concurrency = 2) {
  const output = {};
  for (let offset = 0; offset < readers.length; offset += concurrency) {
    const batch = readers.slice(offset, offset + concurrency);
    const results = await Promise.all(
      batch.map(async (reader) => {
        try {
          return [reader.key, await reader.read()];
        } catch (error) {
          if (!reader.optional) throw error;
          if (typeof reader.onError === "function") reader.onError(error);
          return [
            reader.key,
            reader.fallback === undefined ? [] : reader.fallback,
          ];
        }
      }),
    );
    results.forEach(([key, rows]) => {
      output[key] = rows;
    });
  }
  return output;
}

// Same contract as readDataStoreRowsInBatches (optional readers fall back, required
// readers fail the request) but keeps up to `concurrency` table scans in flight at
// all times instead of waiting for the slowest scan of each fixed batch. Each
// table's own pages are still read one after another (the next page token needs
// the previous page), so the total time is set by the largest table, not by the
// sum of several waves. Keep this small: Catalyst shares a COMPONENT concurrency
// limit across functions.
const ROSTER_READ_CONCURRENCY = 2;
async function readDataStoreRowsPooled(
  readers,
  concurrency = ROSTER_READ_CONCURRENCY,
) {
  const output = {};
  let nextIndex = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && nextIndex < readers.length) {
      const reader = readers[nextIndex];
      nextIndex += 1;
      try {
        output[reader.key] = await reader.read();
      } catch (error) {
        if (!reader.optional) {
          failed = true;
          throw error;
        }
        if (typeof reader.onError === "function") reader.onError(error);
        output[reader.key] =
          reader.fallback === undefined ? [] : reader.fallback;
      }
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.max(1, Math.min(concurrency, readers.length)) },
      worker,
    ),
  );
  return output;
}

async function readAllDataStoreRows(table) {
  const rows = [];
  let nextToken = null;
  for (let guard = 0; guard < 10000; guard += 1) {
    const options = { maxRows: DATASTORE_PAGE_SIZE };
    if (nextToken) options.nextToken = nextToken;
    const page = await withDataStoreRetry(
      () => table.getPagedRows(options),
      "Data Store page",
    );
    rows.push(...(Array.isArray(page?.data) ? page.data : []));
    if (page?.more_records !== true || !page?.next_token) break;
    nextToken = page.next_token;
  }
  return rows;
}

/* ============================================================
   UNCHANGED-TABLE READ CACHE (per function instance)

   The roster reads whole Data Store tables 200 rows at a time. Before reusing
   a table's rows from an earlier request, two cheap ZCQL queries check that
   the table is unchanged: its row count and its latest MODIFIEDTIME. A table
   that was inserted into, updated or deleted from since the cached read
   (by this or any other function) has a different fingerprint and is read
   again, so the roster returns exactly what a full read would. If the check
   fails for any reason, the table is simply read as before.
   ============================================================ */
const TABLE_READ_CACHE = new Map(); // table id -> { fingerprint, rows, at }
const TABLE_READ_CACHE_MAX_AGE_MS = 5 * 60 * 1000;

// One query after the other: a table-read slot then holds at most one Data
// Store call, keeping the roster under Catalyst's COMPONENT concurrency limit.
async function tableFingerprint(zcql, tableName) {
  const count = await withDataStoreRetry(
    () => zcql.executeZCQLQuery("SELECT COUNT(ROWID) FROM " + tableName),
    tableName + " row count",
  );
  const latest = await withDataStoreRetry(
    () =>
      zcql.executeZCQLQuery(
        "SELECT ROWID, MODIFIEDTIME FROM " +
          tableName +
          " ORDER BY MODIFIEDTIME DESC LIMIT 1",
      ),
    tableName + " latest change",
  );
  return JSON.stringify([count, latest]);
}

// Wraps a full-table read: same rows as read(), reused while the table is unchanged.
function cachedTableRead(
  zcql,
  tableId,
  tableName,
  read,
  maxAgeMs = TABLE_READ_CACHE_MAX_AGE_MS,
) {
  return async function () {
    let fingerprint = null;
    if (zcql) {
      try {
        fingerprint = await tableFingerprint(zcql, tableName);
      } catch (error) {
        fingerprint = null;
      }
    }
    const hit = TABLE_READ_CACHE.get(tableId);
    if (
      fingerprint &&
      hit &&
      hit.fingerprint === fingerprint &&
      Date.now() - hit.at < maxAgeMs
    ) {
      return hit.rows.map(function (row) {
        return { ...row };
      });
    }
    const rows = await read();
    if (fingerprint) {
      TABLE_READ_CACHE.set(tableId, {
        fingerprint: fingerprint,
        rows: rows.map(function (row) {
          return { ...row };
        }),
        at: Date.now(),
      });
    } else {
      TABLE_READ_CACHE.delete(tableId);
    }
    return rows;
  };
}

/* ============================================================
   PARALLEL TABLE READ (Delegation view only)

   readAllDataStoreRows walks a table 200 rows at a time, each page waiting for
   the previous page's token, so the largest table (Payroll_Data and
   Appraisal_Sheet hold a row per employee per cycle) sets the whole request's
   time. The Delegation view reads the same tables, in the same row order,
   with a few ZCQL "ORDER BY ROWID LIMIT offset, 300" queries running together.

   It is checked before it is trusted: the first 200 rows must be identical to
   what the paged reader returns for them, every query must return its full
   share, and the total must equal the table's row count. If any check fails,
   or any query errors, the table is read exactly as before. A table that fails
   the identity check is not retried this way for a while.
   ============================================================ */
const ZCQL_CHUNK_ROWS = 300;
const ZCQL_READS_IN_FLIGHT = 3;
const ZCQL_BAD_RETRY_MS = 10 * 60 * 1000;
const ZCQL_READ_VERDICT = new Map(); // table name -> { ok, at }
// Delegation rarely changes; an unchanged table (checked by its fingerprint
// above) is reused for this long instead of the default 5 minutes.
const DELEGATION_TABLE_CACHE_MAX_AGE_MS = 30 * 60 * 1000;

function makeLimiter(limit) {
  let active = 0;
  const waiting = [];
  const release = function () {
    active -= 1;
    const next = waiting.shift();
    if (next) next();
  };
  return async function (task) {
    if (active >= limit)
      await new Promise(function (resolve) {
        waiting.push(resolve);
      });
    active += 1;
    try {
      return await task();
    } finally {
      release();
    }
  };
}

function canonicalRowText(row) {
  const out = {};
  Object.keys(row || {})
    .sort()
    .forEach(function (key) {
      const value = row[key];
      out[key] =
        value === null || value === undefined
          ? ""
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
    });
  return JSON.stringify(out);
}

async function readAllRowsParallel(
  zcql,
  table,
  tableName,
  sequentialRead,
  limiter,
  mapRow,
) {
  if (!zcql || typeof zcql.executeZCQLQuery !== "function")
    return sequentialRead();
  const verdict = ZCQL_READ_VERDICT.get(tableName);
  if (verdict && !verdict.ok && Date.now() - verdict.at < ZCQL_BAD_RETRY_MS)
    return sequentialRead();
  try {
    // Every Data Store call of a parallel read (count, sample, chunks) goes
    // through the request's shared limiter.
    const countResult = await limiter(() =>
      withDataStoreRetry(
        () => zcql.executeZCQLQuery("SELECT COUNT(ROWID) FROM " + tableName),
        tableName + " row count",
      ),
    );
    const countCell = Object.values(
      Object.values(
        (Array.isArray(countResult) ? countResult[0] : null) || {},
      )[0] || {},
    )[0];
    const total = Number(countCell);
    // A small table is quicker to read in one or two pages.
    if (!Number.isFinite(total) || total <= 2 * DATASTORE_PAGE_SIZE)
      return sequentialRead();

    const unwrap = function (item) {
      if (item && item[tableName] && typeof item[tableName] === "object")
        return item[tableName];
      const first = item && Object.values(item)[0];
      return first && typeof first === "object" ? first : item;
    };
    const chunkCount = Math.ceil(total / ZCQL_CHUNK_ROWS);
    const readChunk = function (index) {
      const offset = index * ZCQL_CHUNK_ROWS;
      const expected = Math.min(ZCQL_CHUNK_ROWS, total - offset);
      return limiter(async function () {
        const result = await withDataStoreRetry(
          () =>
            zcql.executeZCQLQuery(
              "SELECT * FROM " +
                tableName +
                " ORDER BY ROWID LIMIT " +
                offset +
                ", " +
                ZCQL_CHUNK_ROWS,
            ),
          tableName + " parallel chunk",
        );
        const rows = (Array.isArray(result) ? result : []).map(unwrap);
        if (rows.length !== expected)
          throw new Error(
            tableName +
              " chunk " +
              index +
              " returned " +
              rows.length +
              " of " +
              expected +
              " rows",
          );
        return rows;
      });
    };

    // Identity check on the first chunk before the remaining chunks are spent.
    const [sample, firstChunk] = await Promise.all([
      limiter(() =>
        withDataStoreRetry(
          () => table.getPagedRows({ maxRows: DATASTORE_PAGE_SIZE }),
          tableName + " sample page",
        ),
      ),
      readChunk(0),
    ]);
    const sampleRows = Array.isArray(sample && sample.data) ? sample.data : [];
    const sameAsPaged =
      sampleRows.length > 0 &&
      sampleRows.every(function (row, index) {
        return (
          firstChunk[index] &&
          canonicalRowText(row) === canonicalRowText(firstChunk[index])
        );
      });
    if (!sameAsPaged) {
      ZCQL_READ_VERDICT.set(tableName, { ok: false, at: Date.now() });
      console.warn(
        "[employeesapi] parallel read of " +
          tableName +
          " differs from the paged read; using the paged read.",
      );
      return sequentialRead();
    }
    const rest = await Promise.all(
      Array.from({ length: chunkCount - 1 }, function (_, index) {
        return readChunk(index + 1);
      }),
    );
    const rows = [firstChunk, ...rest].flat();
    if (rows.length !== total)
      throw new Error(
        tableName +
          " parallel read returned " +
          rows.length +
          " of " +
          total +
          " rows",
      );
    ZCQL_READ_VERDICT.set(tableName, { ok: true, at: Date.now() });
    return mapRow ? rows.map(mapRow) : rows;
  } catch (error) {
    console.warn(
      "[employeesapi] parallel read of " +
        tableName +
        " failed; using the paged read:",
      (error && error.message) || error,
    );
    return sequentialRead();
  }
}

function historyReference(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object")
    return String(
      value.ROWID ??
        value.rowid ??
        value.id ??
        value.ID ??
        value.value ??
        value.appraisal_cycle_name ??
        value.cycle_name ??
        "",
    ).trim();
  return String(value).trim();
}

function historyCycleName(cycle) {
  return String(
    cycle?.cycle_name ??
      cycle?.cycleName ??
      cycle?.name ??
      cycle?.appraisal_year ??
      cycle?.appraisalYear ??
      "",
  ).trim();
}

function historyCycleRank(cycle) {
  const date =
    cycle?.start_date ?? cycle?.effective_date ?? cycle?.startDate ?? "";
  if (date) {
    const timestamp = Date.parse(String(date));
    if (Number.isFinite(timestamp)) return timestamp;
  }
  const name = historyCycleName(cycle);
  const monthYear = name.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s,]*(\d{2,4})\b/i,
  );
  if (monthYear) {
    const month = [
      "jan",
      "feb",
      "mar",
      "apr",
      "may",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ].indexOf(monthYear[1].slice(0, 3).toLowerCase());
    let year = Number(monthYear[2]);
    if (year < 100) year += 2000;
    return new Date(year, month, 1).getTime();
  }
  const year = name.match(/(?:19|20)\d{2}/);
  return year ? new Date(Number(year[0]), 0, 1).getTime() : 0;
}

function rowEmployeeKey(raw, employeeMasterMap) {
  const identity = historyReference(raw)
    .split(/\s+-\s+/)[0]
    .trim();
  if (!identity) return "";
  const master =
    employeeMasterMap.get(identity) ||
    employeeMasterMap.get(identity.toLowerCase());
  return String(master?.emp_id || identity)
    .trim()
    .toLowerCase();
}

function ctcFromComponents(row) {
  const fields = [
    "current_annual_base_pay",
    "currentAnnualBasePay",
    "current_base_pay",
    "base_pay",
    "basePay",
    "hike_amount",
    "hikeAmount",
    "current_hike_amount",
    "allocated_pb_amount",
    "allocatedPBAmount",
    "allocated_pb",
    "allocatedPB",
    "target_pb_allocated_for_may",
    "new_pb_to_be_offered",
    "newPBToBeOffered",
    "performance_bonus",
    "total_pb",
    "new_rb",
    "newRB",
    "retention_bonus",
    "joining_bonus",
    "joiningBonus",
  ];
  const hasComponents = fields.some(
    (key) =>
      row?.[key] !== undefined &&
      row?.[key] !== null &&
      String(row[key]).trim() !== "",
  );
  if (!hasComponents) return null;
  const num = (value) => {
    const parsed = Number(String(value ?? 0).replace(/[₹,\s]/g, ""));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const base = num(
    row?.current_annual_base_pay ??
      row?.currentAnnualBasePay ??
      row?.current_base_pay ??
      row?.base_pay ??
      row?.basePay,
  );
  const hike = num(
    row?.hike_amount ?? row?.hikeAmount ?? row?.current_hike_amount,
  );
  const storedTotalPb = row?.total_pb ?? row?.totalPB;
  const pb =
    storedTotalPb !== undefined &&
    storedTotalPb !== null &&
    String(storedTotalPb).trim() !== ""
      ? num(storedTotalPb)
      : num(
          row?.allocated_pb_amount ??
            row?.allocatedPBAmount ??
            row?.allocated_pb ??
            row?.target_pb_allocated_for_may,
        ) +
        num(
          row?.new_pb_to_be_offered ??
            row?.newPBToBeOffered ??
            row?.performance_bonus,
        );
  const retention = num(row?.new_rb ?? row?.newRB ?? row?.retention_bonus);
  const joining = num(row?.joining_bonus ?? row?.joiningBonus);
  return base + hike + pb + retention + joining;
}

function currentTotalCtc(row) {
  const stored =
    row?.total_ctc_with_rewards ??
    row?.total_CTC_with_rewards ??
    row?.totalCTCWithRewards ??
    row?.total_ctc ??
    row?.new_ctc;
  if (stored !== undefined && stored !== null && String(stored).trim() !== "") {
    const parsed = Number(String(stored).replace(/[₹,\s]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  // Same formula as Total CTC with Rewards in the appraisal grid.
  return ctcFromComponents(row) ?? 0;
}

// Data Store datetime text ("YYYY-MM-DD HH:mm:ss", IST). An ISO string is
// rejected by datetime columns.
function dataStoreNow(date = new Date()) {
  return new Date(date.getTime() + 330 * 60 * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);
}

// Employee ID for an assignment value (employee ID, Employee_Master ROWID or
// "EMP001 - Name"); unmatched text is kept as it is.
function assignmentEmployeeId(value, employeeMasterMap) {
  const raw = historyReference(value);
  if (!raw) return "";
  const identity = raw.split(/\s+-\s+/)[0].trim();
  const master =
    employeeMasterMap.get(raw) ||
    employeeMasterMap.get(raw.toLowerCase()) ||
    employeeMasterMap.get(identity) ||
    employeeMasterMap.get(identity.toLowerCase());
  return String(master?.emp_id || raw).trim();
}

// Saves the Delegation screen's roster for the Active cycle: one Delegation
// row per employee that has none yet, holding what the screen shows. Rows
// that exist are the saved assignments (changed only by Delegation save,
// approved requests or the Eligibility "Generate Delegation"), so only their
// blank Previous columns are filled in.
async function saveDelegationRoster(
  datastore,
  employees,
  employeeMasterMap,
  cycleId,
  records,
  actor,
) {
  const activeCycleId = String(cycleId || "").trim();
  if (!activeCycleId) return;
  const table = datastore.table(DELEGATION_TABLE_ID);
  const updatedAt = dataStoreNow();
  const recordByEmployee = new Map();
  records.forEach((record) => {
    if (historyReference(record?.cycle_id) !== activeCycleId) return;
    const key = historyReference(record?.emp_id).toLowerCase();
    if (key && !recordByEmployee.has(key)) recordByEmployee.set(key, record);
  });
  const text = (value) =>
    String(value ?? "")
      .trim()
      .slice(0, 100);
  const inserts = [];
  const updates = [];
  const seen = new Set();
  for (const employee of employees || []) {
    const empId = String(
      employee?.emp_id || employee?.employee_id || "",
    ).trim();
    if (!empId) continue;
    const master = employeeMasterMap.get(empId.toLowerCase()) || {};
    const masterRowId = String(
      master.ROWID ||
        master.rowid ||
        master.id ||
        employee.emp_master_row_id ||
        "",
    ).trim();
    if (!masterRowId || seen.has(masterRowId)) continue;
    seen.add(masterRowId);
    const previousComp = text(employee.previous_comp_manager);
    const previousTechEd = text(employee.previous_appraiser_tech_ed);
    const existing =
      recordByEmployee.get(masterRowId.toLowerCase()) ||
      recordByEmployee.get(empId.toLowerCase());
    if (existing) {
      const patch = {};
      if (!text(existing.previous_comp_manager) && previousComp)
        patch.previous_comp_manager = previousComp;
      if (!text(existing.previous_appraiser_tech_ed) && previousTechEd)
        patch.previous_appraiser_tech_ed = previousTechEd;
      const rowId = String(existing.ROWID || existing.rowid || "").trim();
      if (rowId && Object.keys(patch).length)
        updates.push({ ROWID: rowId, ...patch });
      continue;
    }
    inserts.push({
      cycle_id: activeCycleId,
      emp_id: masterRowId,
      comp_manager: text(
        assignmentEmployeeId(
          employee.delegation_comp_manager,
          employeeMasterMap,
        ),
      ),
      appraiser_tech_ed: text(
        assignmentEmployeeId(employee.appraiser_tech_ed, employeeMasterMap),
      ),
      director: text(master.director || employee.director),
      previous_comp_manager: previousComp,
      previous_appraiser_tech_ed: previousTechEd,
      status: "Active",
      updated_by: actor,
      updated_at: updatedAt,
    });
  }
  for (let index = 0; index < inserts.length; index += 100) {
    await table.insertRows(inserts.slice(index, index + 100));
  }
  for (let index = 0; index < updates.length; index += 100) {
    await table.updateRows(updates.slice(index, index + 100));
  }
}

async function enrichPreviousAppraisalValues(
  datastore,
  employees,
  employeeMasterMap,
  options = {},
) {
  // Reuse source rows already loaded by getEmployees. Only the remaining
  // history tables are fetched here, with at most two concurrent scans.
  let delegationReadOk = true;
  const preloaded = options.preloadedRows || {};
  const readers = [];
  const addReader = (key, tableId, optional = false, onError = null) => {
    if (Array.isArray(preloaded[key])) return;
    readers.push({
      key,
      read: () => readAllDataStoreRows(datastore.table(tableId)),
      optional,
      fallback: [],
      onError,
    });
  };
  addReader("payrollRows", PAYROLL_DATA_TABLE_ID);
  addReader("cycleRows", APPRAISAL_CYCLE_TABLE_ID);
  addReader("eligibilityRows", ELIGIBILITY_TABLE_ID, true);
  addReader("feedbackRows", FEEDBACK_RATING_TABLE_ID, true);
  addReader("appraisalHistoryRows", EMPLOYEES_TABLE_ID, true);
  // COMP_MANAGER_TRANSFER START
  addReader(
    "compManagerTransferRows",
    COMP_MANAGER_TRANSFER_HISTORY_TABLE_ID,
    true,
  );
  // COMP_MANAGER_TRANSFER END
  // Saved current-cycle Delegation snapshots are only consumed by the
  // Delegation view. The normal Appraisal Sheet gets current assignments from
  // Appraisal_Sheet / Employee_Master and must not scan this extra table.
  if (
    String(options.view || "")
      .trim()
      .toLowerCase() === "delegation"
  ) {
    addReader("delegationRows", DELEGATION_TABLE_ID, true, (error) => {
      console.error(
        "Could not read Delegation records:",
        error?.message || error,
      );
      delegationReadOk = false;
    });
  }
  // Previous-cycle assignment history is needed by the Delegation screen only.
  // The Appraisal Sheet does not display those columns, so do not scan the
  // entire historical Delegation table on every ordinary sheet refresh.
  if (
    String(options.view || "")
      .trim()
      .toLowerCase() === "delegation"
  ) {
    addReader(
      "previousDelegationRows",
      PREVIOUS_DELEGATION_TABLE_ID,
      true,
      (error) => {
        console.error(
          "Could not read Previous_Delegation records:",
          error?.message || error,
        );
      },
    );
  }
  const loaded = await readDataStoreRowsInBatches(readers, 2);
  const payrollRows = preloaded.payrollRows || loaded.payrollRows || [];
  const cycleRows = preloaded.cycleRows || loaded.cycleRows || [];
  const eligibilityRows =
    preloaded.eligibilityRows || loaded.eligibilityRows || [];
  const feedbackRows = preloaded.feedbackRows || loaded.feedbackRows || [];
  const appraisalHistoryRows =
    preloaded.appraisalHistoryRows || loaded.appraisalHistoryRows || [];
  // COMP_MANAGER_TRANSFER START
  const compManagerTransferRows = loaded.compManagerTransferRows || [];
  // COMP_MANAGER_TRANSFER END
  const delegationRows =
    preloaded.delegationRows || loaded.delegationRows || [];
  const previousDelegationRows =
    preloaded.previousDelegationRows || loaded.previousDelegationRows || [];
  const cycleIdOf = (cycle) =>
    String(cycle?.ROWID ?? cycle?.rowid ?? cycle?.id ?? cycle?.ID ?? "").trim();
  const cycleStatusOf = (cycle) =>
    String(
      cycle?.status ?? cycle?.cycle_status ?? cycle?.appraisal_status ?? "",
    )
      .trim()
      .toLowerCase();
  // A cycle is historical only after HR explicitly archives it.
  // Closed cycles remain closed operational records, never prior-appraisal data.
  const isArchivedCycle = (cycle) =>
    cycle?.archived === true ||
    ["true", "1", "yes", "archived"].includes(
      String(cycle?.archived ?? "")
        .trim()
        .toLowerCase(),
    ) ||
    cycleStatusOf(cycle) === "archived";
  const cycleById = new Map(
    cycleRows.map((cycle) => [cycleIdOf(cycle), cycle]).filter(([id]) => id),
  );
  const cycleByName = new Map(
    cycleRows
      .map((cycle) => [historyCycleName(cycle).toLowerCase(), cycle])
      .filter(([name]) => name),
  );
  // Use the exact cycle selected by getEmployees (especially important
  // when several location cycles are Active at the same time). Falling back
  // to the first Active cycle can hide freshly generated Delegation rows
  // belonging to another location/cycle.
  const requestedCurrentCycleId = String(
    options.cycleId || options.appraisalCycleId || "",
  ).trim();
  const currentCycle =
    (requestedCurrentCycleId && cycleById.get(requestedCurrentCycleId)) ||
    cycleRows.find(
      (cycle) =>
        cycleStatusOf(cycle) === "active" &&
        cycle.archived !== true &&
        cycle.archived !== "true",
    ) ||
    cycleRows
      .slice()
      .sort((a, b) => historyCycleRank(b) - historyCycleRank(a))[0] ||
    null;
  const currentCycleId = currentCycle ? cycleIdOf(currentCycle) : "";
  const eligibilityByEmployee = new Map();
  eligibilityRows.forEach((record) => {
    // Lookup columns may be returned as foreign-key objects, not plain strings.
    const rawCycle = historyReference(
      record?.appraisal_cycle_id ?? record?.cycle_id ?? record?.cycleId,
    );
    const referencedCycle =
      cycleById.get(rawCycle) || cycleByName.get(rawCycle.toLowerCase());
    const cycleAliases = [
      rawCycle,
      referencedCycle ? cycleIdOf(referencedCycle) : "",
      referencedCycle ? historyCycleName(referencedCycle) : "",
    ]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase());
    if (!cycleAliases.includes(String(currentCycleId).toLowerCase())) return;
    const masterId = historyReference(
      record?.employee_master_id ?? record?.employee_master_row_id,
    ).toLowerCase();
    const empId = rowEmployeeKey(
      record?.emp_id ?? record?.employee_id ?? record?.emp_code,
      employeeMasterMap,
    );
    const status = String(
      record?.eligibility_status ?? record?.eligible_status ?? "",
    )
      .trim()
      .toLowerCase()
      .replace(/[ _-]+/g, "");
    if (!status) return;
    // Only an explicit Eligible decision should enter the Appraisal Sheet.
    // Pending / Awaiting criteria must not fall back to a stale Employee_Master value.
    const normalized = ["eligible", "yes", "true", "1"].includes(status)
      ? "eligible"
      : "not eligible";
    if (masterId)
      eligibilityByEmployee.set("row:" + masterId, {
        status: normalized,
        record,
      });
    if (empId)
      eligibilityByEmployee.set("emp:" + empId, { status: normalized, record });
  });
  const currentRank = currentCycle ? historyCycleRank(currentCycle) : 0;
  // Each employee's Previous_Delegation row from the latest archived cycle
  // before the current one, by Employee_Master ROWID.
  const previousDelegationByEmployee = new Map();
  previousDelegationRows.forEach((record) => {
    const cycle = cycleById.get(historyReference(record?.cycle_id));
    const masterId = historyReference(record?.emp_id).toLowerCase();
    if (!cycle || !masterId || cycleIdOf(cycle) === currentCycleId) return;
    const master = employeeMasterMap.get(masterId) || {};
    const employeeLocations = [
      master.location,
      master.location_name,
      master.location_code,
      master.work_location,
    ]
      .map((value) =>
        String(value || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
    const previousCycleLocation = String(
      cycle.location || cycle.cycle_location || cycle.cycleLocation || "",
    )
      .trim()
      .toLowerCase();
    const currentCycleLocation = String(
      currentCycle?.location ||
        currentCycle?.cycle_location ||
        currentCycle?.cycleLocation ||
        "",
    )
      .trim()
      .toLowerCase();
    const expectedLocations = employeeLocations.length
      ? employeeLocations
      : currentCycleLocation
        ? [currentCycleLocation]
        : [];
    if (
      previousCycleLocation &&
      !["all", "all locations", "alllocations"].includes(
        previousCycleLocation,
      ) &&
      expectedLocations.length &&
      !expectedLocations.includes(previousCycleLocation)
    )
      return;
    const archived = isArchivedCycle(cycle);
    const rank = historyCycleRank(cycle);
    if (!archived || (currentRank > 0 && rank > currentRank)) return;
    const rowTime = String(
      record.MODIFIEDTIME || record.CREATEDTIME || record.ROWID || "",
    );
    const prior = previousDelegationByEmployee.get(masterId);
    if (
      !prior ||
      rank > prior.rank ||
      (rank === prior.rank &&
        rowTime.localeCompare(prior.rowTime, undefined, { numeric: true }) > 0)
    ) {
      previousDelegationByEmployee.set(masterId, {
        row: record,
        rank,
        rowTime,
      });
    }
  });
  const currentCycleName = currentCycle ? historyCycleName(currentCycle) : "";
  const currentFeedbackByEmployee = new Map();
  const feedbackFirstNonEmpty = (record, keys) => {
    for (const key of keys) {
      const actual = Object.keys(record || {}).find(
        (column) => column.toLowerCase() === key.toLowerCase(),
      );
      if (
        actual !== undefined &&
        record[actual] !== null &&
        record[actual] !== undefined &&
        String(record[actual]).trim() !== ""
      ) {
        return record[actual];
      }
    }
    return "";
  };
  const yearMatch = currentCycleName.match(/(?:19|20)\d{2}/);
  const shortYearMatch = currentCycleName.match(
    /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s]*(\d{2})/i,
  );
  const currentYear = yearMatch
    ? yearMatch[0]
    : shortYearMatch
      ? "20" + shortYearMatch[1]
      : currentCycleName || String(new Date().getFullYear());
  const cycleYearOfName = (name) =>
    String(name || "").match(/(?:19|20)\d{2}/)?.[0] || "";
  const canonicalCycleName = (cycle) => {
    const name = historyCycleName(cycle);
    const location = String(
      cycle?.location ?? cycle?.cycle_location ?? cycle?.cycleLocation ?? "",
    ).trim();
    const prefix = location ? location + " - " : "";
    if (prefix && name.toLowerCase().startsWith(prefix.toLowerCase()))
      return name.slice(prefix.length).trim().toLowerCase();
    return name
      .replace(/^All Locations\s+-\s+/i, "")
      .trim()
      .toLowerCase();
  };
  const currentLocation = String(
    currentCycle?.location ??
      currentCycle?.cycle_location ??
      currentCycle?.cycleLocation ??
      "",
  ).trim();
  // Resolve a historical location against Employee_Master first. Only
  // legacy global cycles (All Locations) are shared by every employee.
  const employeeLocationAliasesFor = (employeeKey) => {
    const master =
      employeeMasterMap.get(String(employeeKey || "").trim()) || {};
    const aliases = [
      master.location,
      master.location_name,
      master.location_code,
      master.work_location,
    ]
      .map((value) =>
        String(value || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
    return aliases.length
      ? aliases
      : currentLocation
        ? [currentLocation.toLowerCase()]
        : [];
  };
  const cycleLocationMatchesEmployee = (cycle, employeeKey) => {
    const location = String(
      cycle?.location ?? cycle?.cycle_location ?? cycle?.cycleLocation ?? "",
    )
      .trim()
      .toLowerCase();
    if (
      !location ||
      ["all", "all locations", "alllocations"].includes(location)
    )
      return true;
    return employeeLocationAliasesFor(employeeKey).includes(location);
  };
  const sharedSourceCycle =
    currentCycle &&
    currentLocation &&
    !["all", "all locations", "alllocations"].includes(
      currentLocation.toLowerCase(),
    )
      ? cycleRows.find((candidate) => {
          const location = String(
            candidate?.location ??
              candidate?.cycle_location ??
              candidate?.cycleLocation ??
              "",
          ).trim();
          const unscoped =
            !location ||
            ["all", "all locations", "alllocations"].includes(
              location.toLowerCase(),
            );
          const archived = isArchivedCycle(candidate);
          return (
            unscoped &&
            archived &&
            cycleYearOfName(historyCycleName(candidate)) === currentYear &&
            canonicalCycleName(candidate) === canonicalCycleName(currentCycle)
          );
        }) || null
      : null;
  const sharedSourceCycleId = sharedSourceCycle
    ? cycleIdOf(sharedSourceCycle)
    : "";
  feedbackRows.forEach((record) => {
    const empRaw = feedbackFirstNonEmpty(record, [
      "emp_ID",
      "emp_id",
      "employee_id",
      "emp_code",
    ]);
    const empKey = rowEmployeeKey(empRaw, employeeMasterMap);
    const rawCycle = historyReference(
      feedbackFirstNonEmpty(record, [
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "cycle_id",
        "cycle_name",
      ]),
    );
    const cycle =
      cycleById.get(rawCycle) || cycleByName.get(rawCycle.toLowerCase());
    const feedbackCycleId = cycle ? cycleIdOf(cycle) : "";
    const isCurrentCycleFeedback = feedbackCycleId === currentCycleId;
    const feedbackCycleLocation = String(
      cycle?.location ?? cycle?.cycle_location ?? cycle?.cycleLocation ?? "",
    )
      .trim()
      .toLowerCase();
    const feedbackCycleIsUnscoped =
      !feedbackCycleLocation ||
      ["all", "all locations", "alllocations"].includes(feedbackCycleLocation);
    const feedbackLocationMatches =
      feedbackCycleIsUnscoped || cycleLocationMatchesEmployee(cycle, empKey);
    const feedbackRank = cycle ? historyCycleRank(cycle) : 0;
    const isArchivedHistoryFeedback =
      Boolean(cycle) &&
      isArchivedCycle(cycle) &&
      feedbackLocationMatches &&
      currentRank > 0 &&
      feedbackRank > 0 &&
      (feedbackRank < currentRank || feedbackCycleId === sharedSourceCycleId);
    if (!empKey || (!isCurrentCycleFeedback && !isArchivedHistoryFeedback))
      return;
    const rowTime = String(
      record.MODIFIEDTIME || record.CREATEDTIME || record.ROWID || "",
    );
    const existing = currentFeedbackByEmployee.get(empKey);
    if (
      !existing ||
      (isCurrentCycleFeedback && !existing.isCurrentCycle) ||
      (isCurrentCycleFeedback === existing.isCurrentCycle &&
        (feedbackRank > (existing.rank || 0) ||
          (feedbackRank === (existing.rank || 0) &&
            rowTime.localeCompare(existing.rowTime, undefined, {
              numeric: true,
            }) > 0)))
    ) {
      currentFeedbackByEmployee.set(empKey, {
        row: record,
        rowTime,
        rank: feedbackRank,
        isCurrentCycle: isCurrentCycleFeedback,
      });
    }
  });

  const firstNonEmpty = (row, keys) => {
    for (const key of keys) {
      const actual = Object.keys(row || {}).find(
        (column) => column.toLowerCase() === key.toLowerCase(),
      );
      if (actual === undefined) continue;
      const value = row[actual];
      if (
        value !== undefined &&
        value !== null &&
        String(historyReference(value)).trim() !== ""
      )
        return value;
    }
    return "";
  };
  const readField = (row, ...keys) => firstNonEmpty(row, keys);
  const historyByEmployee = new Map();
  const currentPayrollByEmployee = new Map();
  // Keep cycle-specific payroll rows so a same-year New Joiners upload can be
  // selected per employee without changing the source used for existing staff.
  const payrollByEmployeeAndCycle = new Map();
  const bonusHistoryCandidatesByEmployee = new Map();
  const cycleYearOf = (cycle) => {
    const match = historyCycleName(cycle).match(/(?:19|20)\d{2}/);
    return match ? match[0] : "";
  };
  const isNewJoinerCycle = (cycle) =>
    /new[\s_-]*joiners?/i.test(historyCycleName(cycle));
  const isAnnualCycle = (cycle) => /\bannual\b/i.test(historyCycleName(cycle));
  // Is `cycle` a PREVIOUS cycle of the one being loaded? Normally that means
  // its start date ranks before the current cycle's. An Exceptional cycle is
  // different: it runs after the Annual cycle of its own year, but its own
  // start/effective date can be earlier than that Annual cycle's. Comparing
  // dates alone then skips the just-archived Annual cycle and falls back to an
  // older one (Current Annual Base Pay showed Annual 2027's New Base Pay
  // instead of Annual 2028's). For Exceptional, every Annual cycle of the same
  // or an earlier year (other than the cycle itself) is a previous cycle.
  const currentIsExceptional = Boolean(
    currentCycle && /\bexceptional\b/i.test(historyCycleName(currentCycle)),
  );
  const isPreviousCycle = (cycle, rank = historyCycleRank(cycle)) => {
    if (currentRank <= 0 || rank < currentRank) return true;
    if (!currentIsExceptional || !cycle) return false;
    if (cycleIdOf(cycle) === currentCycleId) return false;
    const year = Number(cycleYearOf(cycle));
    return isAnnualCycle(cycle) && year > 0 && year <= Number(currentYear);
  };
  payrollRows.forEach((record) => {
    const empRaw = firstNonEmpty(record, [
      "emp_id",
      "employee_id",
      "emp_code",
      "empId",
    ]);
    const empKey = rowEmployeeKey(empRaw, employeeMasterMap);
    const rawCycle = historyReference(
      firstNonEmpty(record, [
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "appraisalCycleId",
        "cycle_id",
        "appraisalCycleName",
        "cycle_name",
      ]),
    );
    if (!empKey || !rawCycle) return;
    const cycle =
      cycleById.get(rawCycle) || cycleByName.get(rawCycle.toLowerCase());
    if (!cycle) return;
    const locationMatches = cycleLocationMatchesEmployee(cycle, empKey);
    const rowTime = String(
      record.MODIFIEDTIME || record.CREATEDTIME || record.ROWID || "",
    );
    const payrollCycleKey = cycleIdOf(cycle) || rawCycle;
    const payrollKey = empKey + "::" + payrollCycleKey;
    const priorForCycle = payrollByEmployeeAndCycle.get(payrollKey);
    if (
      !priorForCycle ||
      rowTime.localeCompare(priorForCycle.rowTime, undefined, {
        numeric: true,
      }) > 0
    ) {
      payrollByEmployeeAndCycle.set(payrollKey, {
        row: record,
        rowTime,
        cycle,
        empKey,
        locationMatches,
      });
    }
    // Keep the active-cycle row as a compatibility fallback, but select the
    // employee-specific source below (same-year New Joiners first, then Annual).
    if (cycleIdOf(cycle) === currentCycleId) {
      const current = currentPayrollByEmployee.get(empKey);
      if (
        !current ||
        rowTime.localeCompare(current.rowTime, undefined, { numeric: true }) > 0
      )
        currentPayrollByEmployee.set(empKey, { row: record, rowTime });
      return;
    }
    if (!locationMatches) return;
    const rank = historyCycleRank(cycle);
    const archived = isArchivedCycle(cycle);
    if (!archived) return;
    const sameYearNewJoinerCycle =
      isNewJoinerCycle(cycle) &&
      cycleYearOf(cycle) !== "" &&
      cycleYearOf(cycle) === currentYear;
    // Only archived payroll cycles are eligible history sources:
    // same-year archived New Joiner wins; otherwise use the latest applicable
    // previous cycle, whether Annual or Exceptional. Do not prefer an older
    // Annual cycle over a newer Exceptional cycle.
    if (isPreviousCycle(cycle, rank) || sameYearNewJoinerCycle) {
      const candidates = bonusHistoryCandidatesByEmployee.get(empKey) || [];
      candidates.push({
        cycle,
        rank,
        row: record,
        rowTime,
        sameYearNewJoinerCycle,
      });
      bonusHistoryCandidatesByEmployee.set(empKey, candidates);
    }
    // General previous-appraisal/CTC data remains strictly before the active
    // cycle. Same-year New Joiner payroll is used only for PB/RB mapping.
    if (!isPreviousCycle(cycle, rank)) return;
    const storedValue = firstNonEmpty(record, [
      "total_ctc_with_rewards",
      "total_CTC_with_rewards",
      "totalCTCWithRewards",
      "total_ctc",
      "new_ctc",
      "newCTC",
    ]);
    const parsedRaw =
      storedValue !== ""
        ? Number(String(storedValue).replace(/[₹,\s]/g, ""))
        : ctcFromComponents(record);
    const parsedValue = Number.isFinite(parsedRaw) ? parsedRaw : null;
    const item = { cycle, rank, value: parsedValue, row: record, rowTime };
    const current = historyByEmployee.get(empKey);
    if (
      !current ||
      item.rank > current.rank ||
      (item.rank === current.rank &&
        item.rowTime.localeCompare(current.rowTime, undefined, {
          numeric: true,
        }) > 0)
    )
      historyByEmployee.set(empKey, item);
  });
  const bonusPayrollByEmployee = new Map();
  bonusHistoryCandidatesByEmployee.forEach((candidates, empKey) => {
    const sameYearNewJoiner = candidates
      .filter((item) => item.sameYearNewJoinerCycle)
      .sort(
        (a, b) =>
          b.rank - a.rank ||
          b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
      )[0];
    if (sameYearNewJoiner) {
      bonusPayrollByEmployee.set(empKey, sameYearNewJoiner);
      return;
    }
    const priorCycles = candidates.filter((item) =>
      isPreviousCycle(item.cycle, item.rank),
    );
    const latestPrior = priorCycles
      .slice()
      .sort(
        (a, b) =>
          b.rank - a.rank ||
          b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
      )[0];
    // For Exceptional, use the immediately preceding applicable cycle,
    // whether Annual or Exceptional. For Annual, retain the existing
    // preference for the latest prior Annual payroll row, falling back to
    // the latest applicable prior cycle when no Annual row exists.
    const annual = priorCycles
      .filter((item) => isAnnualCycle(item.cycle))
      .sort(
        (a, b) =>
          b.rank - a.rank ||
          b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
      )[0];
    const selected = currentIsExceptional ? latestPrior : annual || latestPrior;
    if (selected) bonusPayrollByEmployee.set(empKey, selected);
  });

  // The per-employee lookups below used to scan every payroll, sheet and
  // Delegation row for each employee (millions of comparisons for a 2,000-row
  // sheet, enough to time the request out). Index them once instead; each
  // list keeps the original row order, so ties are still broken the same way.
  const payrollItemsByEmployee = new Map();
  payrollByEmployeeAndCycle.forEach((item) => {
    const list = payrollItemsByEmployee.get(item.empKey) || [];
    list.push(item);
    payrollItemsByEmployee.set(item.empKey, list);
  });
  // Closed-cycle Appraisal_Sheet rows, with the employee-independent part of
  // the history match worked out once per row.
  const historyByRowEmployee = new Map();
  const historyByRowMasterId = new Map();
  appraisalHistoryRows.forEach((row, index) => {
    const rawCycle = historyReference(
      row?.cycle_id ??
        row?.appraisal_cycle_id ??
        row?.appraisalCycleId ??
        row?.appraisal_cycle ??
        row?.appraisal_cycle_name ??
        row?.cycle_name ??
        row?.appraisal_year,
    );
    const cycle =
      cycleById.get(rawCycle) ||
      cycleByName.get(rawCycle.toLowerCase()) ||
      cycleRows.find((item) => {
        const aliases = [cycleIdOf(item), historyCycleName(item)].map((v) =>
          String(v || "")
            .trim()
            .toLowerCase(),
        );
        return aliases.includes(rawCycle.toLowerCase());
      });
    if (!cycle) return;
    const exceptionalCurrent = /\bexceptional\b/i.test(
      historyCycleName(currentCycle),
    );
    const sameYearAnnualSource =
      exceptionalCurrent &&
      /\bannual\b/i.test(historyCycleName(cycle)) &&
      (historyCycleName(cycle).match(/(?:19|20)\d{2}/) || [])[0] ===
        (historyCycleName(currentCycle).match(/(?:19|20)\d{2}/) || [])[0];
    // An Exceptional cycle keeps the same-year Annual Appraisal Sheet rows
    // visible in employee history even while that Annual cycle is still Active.
    if (!isArchivedCycle(cycle) && !sameYearAnnualSource) return;
    const historyRank = historyCycleRank(cycle);
    if (
      currentRank > 0 &&
      historyRank >= currentRank &&
      cycleIdOf(cycle) !== sharedSourceCycleId &&
      !sameYearAnnualSource
    )
      return;
    const entry = {
      index,
      row,
      cycle,
      cycleId: cycleIdOf(cycle),
      rowTime: String(row.MODIFIEDTIME || row.CREATEDTIME || row.ROWID || ""),
    };
    const rowEmp = rowEmployeeKey(
      row?.emp_id ?? row?.employee_id ?? row?.emp_code ?? row?.empId,
      employeeMasterMap,
    );
    const rowMasterId = historyReference(
      row?.emp_master_row_id ??
        row?.employee_master_id ??
        row?.employee_master_row_id ??
        row?.emp_master_id,
    ).toLowerCase();
    if (rowEmp && cycleLocationMatchesEmployee(cycle, rowEmp))
      historyByRowEmployee.set(rowEmp, [
        ...(historyByRowEmployee.get(rowEmp) || []),
        entry,
      ]);
    if (rowMasterId && cycleLocationMatchesEmployee(cycle, rowMasterId))
      historyByRowMasterId.set(rowMasterId, [
        ...(historyByRowMasterId.get(rowMasterId) || []),
        entry,
      ]);
  });
  // This cycle's saved Delegation rows: the first row for each emp_id value.
  // COMP_MANAGER_TRANSFER START
  // The latest transfer is the current-cycle assignment override; Delegation
  // itself remains untouched so the existing Delegation workflow is preserved.
  const transferredCompManagerByEmployee = new Map();
  compManagerTransferRows
    .filter(
      (row) =>
        historyReference(row?.appraisal_cycle_id).toLowerCase() ===
        String(currentCycleId).toLowerCase(),
    )
    .sort((a, b) =>
      String(a.transferred_at || a.ROWID || "").localeCompare(
        String(b.transferred_at || b.ROWID || ""),
      ),
    )
    .forEach((row) => {
      let ids = [];
      try {
        ids = JSON.parse(String(row.employee_ids || "[]"));
      } catch (_) {}
      const destination = String(row.destination_comp_manager_id || "").trim();
      if (!destination) return;
      (Array.isArray(ids) ? ids : []).forEach((id) => {
        const key = String(id || "")
          .trim()
          .toLowerCase();
        if (key) transferredCompManagerByEmployee.set(key, destination);
      });
    });
  // COMP_MANAGER_TRANSFER END
  const currentDelegationByEmployee = new Map();
  delegationRows.forEach((record, index) => {
    if (
      historyReference(record?.cycle_id).toLowerCase() !==
      String(currentCycleId).toLowerCase()
    )
      return;
    const savedEmployee = historyReference(record?.emp_id).toLowerCase();
    if (!currentDelegationByEmployee.has(savedEmployee))
      currentDelegationByEmployee.set(savedEmployee, { index, record });
  });

  const appraisalTable = datastore.table(EMPLOYEES_TABLE_ID);
  const updatedEmployees = (employees || []).map((employee) => {
    const empRaw = firstNonEmpty(employee, [
      "emp_id",
      "employee_id",
      "emp_code",
      "empId",
    ]);
    const empKey = rowEmployeeKey(empRaw, employeeMasterMap);
    const prior = empKey ? historyByEmployee.get(empKey) : null;
    const currentPayroll = empKey
      ? currentPayrollByEmployee.get(empKey)?.row
      : null;
    const employeePayrollRows = empKey
      ? payrollItemsByEmployee.get(empKey) || []
      : [];
    const sharedSourcePayroll = sharedSourceCycleId
      ? employeePayrollRows
          .filter((item) => cycleIdOf(item.cycle) === sharedSourceCycleId)
          .sort((a, b) =>
            b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
          )[0] || null
      : null;
    const bonusPayrollSelection =
      sharedSourcePayroll ||
      (empKey ? bonusPayrollByEmployee.get(empKey) : null);
    const bonusPayroll = bonusPayrollSelection?.row || null;
    const bonusSourceCycleName = bonusPayrollSelection?.cycle
      ? historyCycleName(bonusPayrollSelection.cycle)
      : "";
    const sameYearNewJoinerPayroll =
      employeePayrollRows
        .filter(
          (item) =>
            item.locationMatches &&
            isNewJoinerCycle(item.cycle) &&
            cycleYearOf(item.cycle) !== "" &&
            cycleYearOf(item.cycle) === currentYear &&
            // New Joiner process=None cycles may remain Active; otherwise
            // their payroll is reusable only after explicit archival.
            isArchivedCycle(item.cycle) &&
            !["cancelled", "canceled"].includes(cycleStatusOf(item.cycle)),
        )
        .sort(
          (a, b) =>
            historyCycleRank(b.cycle) - historyCycleRank(a.cycle) ||
            b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
        )[0] || null;
    const priorAnnualPayroll =
      employeePayrollRows
        .filter(
          (item) =>
            item.locationMatches &&
            isAnnualCycle(item.cycle) &&
            isPreviousCycle(item.cycle) &&
            isArchivedCycle(item.cycle),
        )
        .sort(
          (a, b) =>
            historyCycleRank(b.cycle) - historyCycleRank(a.cycle) ||
            b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
        )[0] || null;
    // A normal (non-Exceptional) cycle starts from the previous year's
    // archived Exceptional cycle when the employee has one, exactly like
    // payrollcycleapi's Generate does. Only Current Annual Base Pay uses this
    // source; everything else keeps the Annual / New Joiner selection.
    const priorExceptionalPayroll = currentIsExceptional
      ? null
      : employeePayrollRows
          .filter(
            (item) =>
              item.locationMatches &&
              /\bexceptional\b/i.test(historyCycleName(item.cycle)) &&
              cycleYearOf(item.cycle) !== "" &&
              Number(cycleYearOf(item.cycle)) === Number(currentYear) - 1 &&
              isArchivedCycle(item.cycle) &&
              !["cancelled", "canceled"].includes(cycleStatusOf(item.cycle)),
          )
          .sort(
            (a, b) =>
              historyCycleRank(b.cycle) - historyCycleRank(a.cycle) ||
              b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
          )[0] || null;
    // Payroll_Data is authoritative for the employee's prior-cycle values.
    // Prefer the employee's own same-year New Joiner row, then the matching
    // location-specific prior Annual row. A shared All Locations row is only
    // a fallback; it must not override a more specific employee payroll row.
    const selectedPayrollSource =
      sameYearNewJoinerPayroll || priorAnnualPayroll || sharedSourcePayroll;
    const selectedPayroll =
      selectedPayrollSource?.row || currentPayroll || null;
    const selectedPayrollCycle = selectedPayrollSource?.cycle || null;
    // This payroll snapshot supplies previous-only assignment display fields;
    // it never assigns or saves the location cycle's current Delegation.
    const previousAssignmentPayroll = selectedPayrollSource?.row || null;
    // Resolve the employee's historical Appraisal_Sheet row directly.
    // Prefer the selected payroll cycle when it matches, but don't require the
    // Payroll_Data cycle reference to be identical to the Appraisal_Sheet one.
    // New employees are identified by having a same-year New Joiners sheet row;
    // everyone else uses the most recent archived Annual sheet row.
    const assignmentCycle = selectedPayrollSource?.cycle || null;
    const assignmentCycleId = assignmentCycle ? cycleIdOf(assignmentCycle) : "";
    const assignmentCycleName = assignmentCycle
      ? historyCycleName(assignmentCycle).toLowerCase()
      : "";
    const assignmentMaster = empKey
      ? employeeMasterMap.get(empKey) ||
        employeeMasterMap.get(
          String(empRaw ?? "")
            .trim()
            .toLowerCase(),
        )
      : null;
    const assignmentMasterIds = new Set(
      [
        assignmentMaster?.ROWID,
        assignmentMaster?.rowid,
        assignmentMaster?.id,
        assignmentMaster?.employee_master_id,
        assignmentMaster?.employee_master_row_id,
      ]
        .map((value) => historyReference(value).toLowerCase())
        .filter(Boolean),
    );
    // Closed-cycle sheet rows of this employee (by employee ID or by any of
    // their Employee_Master row IDs), in the original row order.
    const matchedHistory = new Map();
    [
      ...(empKey ? historyByRowEmployee.get(empKey) || [] : []),
      ...[...assignmentMasterIds].flatMap(
        (id) => historyByRowMasterId.get(id) || [],
      ),
    ].forEach((entry) => matchedHistory.set(entry.index, entry));
    const historicalAssignmentRows = [...matchedHistory.values()]
      .sort((a, b) => a.index - b.index)
      .map(({ row, cycle, cycleId, rowTime }) => ({
        row,
        cycle,
        cycleId,
        rowTime,
        exactSelectedCycle: Boolean(
          (assignmentCycleId && cycleId === assignmentCycleId) ||
          (assignmentCycleName &&
            historyCycleName(cycle).toLowerCase() === assignmentCycleName),
        ),
      }));
    const sameYearJoinerHistory =
      historicalAssignmentRows
        .filter(
          (item) =>
            isNewJoinerCycle(item.cycle) &&
            cycleYearOf(item.cycle) === currentYear,
        )
        .sort(
          (a, b) =>
            historyCycleRank(b.cycle) - historyCycleRank(a.cycle) ||
            b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
        )[0] || null;
    const annualAssignmentHistory =
      historicalAssignmentRows
        .filter(
          (item) => isAnnualCycle(item.cycle) && isPreviousCycle(item.cycle),
        )
        .sort(
          (a, b) =>
            historyCycleRank(b.cycle) - historyCycleRank(a.cycle) ||
            b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
        )[0] || null;
    const exactAssignmentHistory =
      historicalAssignmentRows
        .filter((item) => item.exactSelectedCycle)
        .sort((a, b) =>
          b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
        )[0] || null;
    const assignmentHistoryRow =
      (
        sameYearJoinerHistory ||
        exactAssignmentHistory ||
        annualAssignmentHistory
      )?.row || null;
    const assignmentDisplay = (value) => {
      const raw = historyReference(value);
      if (!raw) return "";
      const direct =
        employeeMasterMap.get(raw) || employeeMasterMap.get(raw.toLowerCase());
      const empId = raw
        .split(/\s+-\s+/)[0]
        .trim()
        .toLowerCase();
      const master = direct || employeeMasterMap.get(empId);
      if (!master) return raw;
      const id = String(master.emp_id || "").trim();
      const name = String(master.emp_name || master.name || "").trim();
      return id && name ? id + " - " + name : name || id || raw;
    };
    const masterRowId = historyReference(
      assignmentMaster?.ROWID ??
        assignmentMaster?.rowid ??
        assignmentMaster?.id,
    ).toLowerCase();
    // The first saved row (in table order) matching either identifier.
    const savedDelegation = [
      currentDelegationByEmployee.get(masterRowId),
      currentDelegationByEmployee.get(String(empKey || "").toLowerCase()),
    ]
      .filter(Boolean)
      // Eligibility edits do not mutate an already-generated Delegation
      // snapshot. It remains visible and unchanged until Generate Delegation
      // explicitly replaces/rebuilds the cycle snapshot. Inactive snapshots
      // remain hidden after Employee_Master reactivation.
      .filter(
        (entry) =>
          String(entry.record?.status || "Active").trim().toLowerCase() ===
          "active",
      )
      .sort((a, b) => a.index - b.index)[0]?.record;
    // Uploaded Previous Delegation first, then the snapshot saved on this
    // cycle's Delegation row, then the prior cycle's sheet / payroll.
    const uploadedPrevious =
      previousDelegationByEmployee.get(masterRowId)?.row || null;
    const previousCompManager =
      assignmentDisplay(uploadedPrevious?.comp_manager) ||
      String(savedDelegation?.previous_comp_manager || "").trim() ||
      assignmentDisplay(
        firstNonEmpty(assignmentHistoryRow || {}, [
          "comp_manager_id",
          "comp_manager",
          "Comp_Manager",
          "comp_manager_name",
          "compManager",
          "compensation_manager",
          "compManagerName",
        ]) ||
          firstNonEmpty(previousAssignmentPayroll || {}, [
            "comp_manager_id",
            "comp_manager",
            "Comp_Manager",
            "comp_manager_name",
            "compManager",
            "compensation_manager",
            "compManagerName",
          ]),
      );
    const previousAppraiserTechEd =
      assignmentDisplay(uploadedPrevious?.appraiser_tech_ed) ||
      String(savedDelegation?.previous_appraiser_tech_ed || "").trim() ||
      assignmentDisplay(
        firstNonEmpty(assignmentHistoryRow || {}, [
          "appraiser_tech_ed_id",
          "appraiser_tech_ed",
          "appraiser_tech_ed",
          "Tech_ED",
          "tech_ed",
          "appraiserTechEd",
          "tech_ed_appraiser",
          "appraiser_tech_ed_name",
          "appraiser_tech_ed_name1",
        ]) ||
          firstNonEmpty(previousAssignmentPayroll || {}, [
            "appraiser_tech_ed_id",
            "appraiser_tech_ed",
            "appraiser_tech_ed",
            "Tech_ED",
            "tech_ed",
            "appraiserTechEd",
            "tech_ed_appraiser",
            "appraiser_tech_ed_name",
            "appraiser_tech_ed_name1",
          ]),
      );
    const currentFeedback = empKey
      ? currentFeedbackByEmployee.get(empKey)?.row
      : null;
    const feedbackValue = (...keys) => {
      for (const key of keys) {
        const actual = Object.keys(currentFeedback || {}).find(
          (column) => column.toLowerCase() === key.toLowerCase(),
        );
        if (
          actual !== undefined &&
          currentFeedback[actual] !== null &&
          currentFeedback[actual] !== undefined &&
          String(currentFeedback[actual]).trim() !== ""
        ) {
          return currentFeedback[actual];
        }
      }
      return undefined;
    };
    const payrollCtcValue = selectedPayroll
      ? firstNonEmpty(selectedPayroll, [
          "total_ctc_with_rewards",
          "total_CTC_with_rewards",
          "totalCTCWithRewards",
          "total_ctc",
          "new_ctc",
          "newCTC",
        ])
      : "";
    // The previous cycle's Total CTC must equal its own parts: new base pay (base + hike)
    // + joining bonus + performance bonus + retention bonus. A stored total that disagrees with
    // those parts (typed or uploaded by hand) is not used for "Previous Total Rewards"; the parts win.
    // Only when the row carries both bonus columns, so a row that holds just a total is left alone.
    const payrollPartsCtc = (() => {
      if (!selectedPayroll) return null;
      const pick = (keys) => firstNonEmpty(selectedPayroll, keys);
      const n = (v) => {
        const x = Number(String(v ?? 0).replace(/[₹,\s]/g, ""));
        return Number.isFinite(x) ? x : 0;
      };
      const totalPbRaw = pick(["total_pb", "totalPB"]);
      const allocatedPbRaw = pick([
        "allocated_pb_amount",
        "allocatedPBAmount",
        "allocated_pb",
        "target_pb_allocated_for_may",
      ]);
      const offeredPbRaw = pick([
        "new_pb_to_be_offered",
        "newPBToBeOffered",
        "performance_bonus",
      ]);
      const rbRaw = pick(["new_rb", "newRB", "retention_bonus"]);
      const joiningRaw = pick(["joining_bonus", "joiningBonus"]);
      const newBaseRaw = pick(["new_base_pay", "newBasePay"]);
      const hikeRaw = pick(["hike_amount", "hikeAmount"]);
      const base = n(pick(["current_annual_base_pay", "base_pay", "basePay"]));
      if (!(base > 0)) return null;
      // Rebuild from the same PB/RB/JB components as ctcFromComponents. A
      // missing PB or RB field is zero; it must not prevent Joining Bonus
      // from refreshing an already-stored historical total.
      const hasRewardComponents = [
        totalPbRaw,
        allocatedPbRaw,
        offeredPbRaw,
        rbRaw,
        joiningRaw,
        newBaseRaw,
        hikeRaw,
      ].some((value) => value !== "" && value !== undefined && value !== null);
      if (!hasRewardComponents) return null;
      const newBase =
        newBaseRaw !== "" && newBaseRaw !== undefined && n(newBaseRaw) > 0
          ? n(newBaseRaw)
          : base + n(hikeRaw);
      const pb =
        totalPbRaw !== "" && totalPbRaw !== undefined
          ? n(totalPbRaw)
          : n(allocatedPbRaw) + n(offeredPbRaw);
      return newBase + pb + n(rbRaw) + n(joiningRaw);
    })();
    // Payroll_Data's stored Total CTC with Rewards is the source of truth.
    // Component reconstruction is only a fallback when that payroll total is
    // genuinely blank/invalid; otherwise it can discard a corrected payroll
    // amount (for example, a manually reconciled bonus component).
    const storedPayrollCtc = payrollCtcValue !== ""
      ? Number(String(payrollCtcValue).replace(/[₹,\s]/g, ""))
      : NaN;
    const payrollCtcParsed =
      Number.isFinite(storedPayrollCtc) && storedPayrollCtc > 0
        ? storedPayrollCtc
        : payrollPartsCtc !== null
          ? payrollPartsCtc
          : ctcFromComponents(selectedPayroll || {});
    // Use the selected authoritative Payroll_Data row for this employee;
    // only fall back to other historical sources when its total is unavailable.
    const previousCtc =
      selectedPayrollSource &&
      Number.isFinite(payrollCtcParsed) &&
      payrollCtcParsed > 0
        ? payrollCtcParsed
        : prior && Number.isFinite(prior.value) && prior.value > 0
          ? prior.value
          : currentTotalCtc(employee);
    const previousCycleName = selectedPayrollCycle
      ? historyCycleName(selectedPayrollCycle)
      : prior
        ? historyCycleName(prior.cycle)
        : "";
    const label = previousCycleName || "New - " + currentYear;
    // For a new joiner, use the matching New Joiners cycle effective date;
    // otherwise use the last closed Annual cycle effective date.
    const cycleBasedLastAppraisalDate = selectedPayrollCycle
      ? String(
          selectedPayrollCycle.effective_date ??
            selectedPayrollCycle.effectiveDate ??
            selectedPayrollCycle.start_date ??
            selectedPayrollCycle.startDate ??
            "",
        ).trim()
      : prior
        ? String(
            prior.cycle?.effective_date ??
              prior.cycle?.effectiveDate ??
              prior.cycle?.start_date ??
              "",
          ).trim()
        : String(
            employee.last_appraisal_date ?? employee.lastAppraisalDate ?? "",
          ).trim();
    // A new joiner has no earlier regular appraisal, so their Last Appraisal
    // date is their date of joining (Employee_Master / Employees joining date).
    // An employee is a new joiner when ANY of these hold:
    //   1. they have a New Joiner payroll row in the current cycle's year;
    //   2. their most recent closed cycle was a "New Joiner <year>" cycle
    //      (e.g. New Joiner 2026 -> now in Annual 2027), so they have not yet
    //      been through a regular Annual appraisal;
    //   3. they have no prior cycle or payroll history at all.
    // Existing staff keep the closed-cycle effective date. If the joining
    // date is missing we fall back to the cycle-based date.
    const previousCycleWasNewJoiner = Boolean(
      prior && isNewJoinerCycle(prior.cycle),
    );
    const isNewJoinerRow =
      Boolean(sameYearNewJoinerPayroll) ||
      previousCycleWasNewJoiner ||
      (!prior && !selectedPayrollSource);
    const joiningDateValue = (() => {
      const master =
        (empKey &&
          (employeeMasterMap.get(empKey) ||
            employeeMasterMap.get(
              String(empRaw ?? "")
                .trim()
                .toLowerCase(),
            ))) ||
        {};
      for (const source of [employee, master]) {
        for (const name of [
          "date_of_join",
          "joining_date",
          "Joining_date",
          "date_of_joining",
          "doj",
        ]) {
          const actual = Object.keys(source).find(
            (key) => key.toLowerCase() === name.toLowerCase(),
          );
          if (
            actual !== undefined &&
            source[actual] !== null &&
            source[actual] !== undefined &&
            String(source[actual]).trim() !== ""
          )
            return String(source[actual]).trim();
        }
      }
      return "";
    })();
    const lastArchivedEffectiveDate =
      isNewJoinerRow && joiningDateValue
        ? joiningDateValue
        : cycleBasedLastAppraisalDate;
    const payrollAmount = (value) => {
      const parsed = Number(String(value ?? 0).replace(/[₹,\s]/g, ""));
      return Number.isFinite(parsed) ? parsed : 0;
    };
    // PB/RB-to-be-paid always come from an archived-cycle Payroll_Data row.
    // New joiners use their same-year archived New Joiner cycle; everyone else
    // uses the latest archived Annual cycle.
    const bonusSource = bonusPayroll || null;
    const payrollPreviousPB = bonusSource
      ? payrollAmount(
          firstNonEmpty(bonusSource, [
            "pb_to_be_paid",
            "performance_bonus",
            "previous_year_performance_bonus",
            "previous_year_pb",
            "previous_pb",
          ]),
        )
      : 0;
    const payrollPreviousRB = bonusSource
      ? payrollAmount(
          firstNonEmpty(bonusSource, [
            "rb_to_be_paid",
            "retention_bonus",
            "previous_year_retention_bonus",
            "previous_year_rb",
            "previous_rb",
          ]),
        )
      : 0;
    const payrollPreviousPBMonth = bonusSource
      ? String(
          firstNonEmpty(bonusSource, [
            "month_pb",
            "pb_month",
            "performance_bonus_month",
            "month_of_pb",
          ]) ?? "",
        ).trim()
      : "";
    const payrollPreviousRBMonth = bonusSource
      ? String(
          firstNonEmpty(bonusSource, [
            "month_rb",
            "rb_month",
            "retention_bonus_month",
            "month_of_rb",
          ]) ?? "",
        ).trim()
      : "";
    // Previous-cycle JB / PB / RB for the Total Bonus Hike and Total Rewards
    // Hike calculations. Same closed Payroll_Data row as PB/RB-to-be-paid above
    // (same-year New Joiner cycle, else latest closed Annual). Returned in the
    // response only; these are never written to Appraisal_Sheet.
    const payrollPreviousJoiningBonus = bonusSource
      ? payrollAmount(
          firstNonEmpty(bonusSource, [
            "joining_bonus",
            "previous_year_joining_bonus",
            "previous_year_jb",
            "previous_joining_bonus",
          ]),
        )
      : 0;
    const payrollPreviousPerformanceBonus = bonusSource
      ? payrollAmount(
          firstNonEmpty(bonusSource, [
            "performance_bonus",
            "previous_year_performance_bonus",
            "previous_year_pb",
            "previous_pb",
            "pb_to_be_paid",
          ]),
        )
      : 0;
    const payrollPreviousRetentionBonus = bonusSource
      ? payrollAmount(
          firstNonEmpty(bonusSource, [
            "retention_bonus",
            "previous_year_retention_bonus",
            "previous_year_rb",
            "previous_rb",
            "rb_to_be_paid",
          ]),
        )
      : 0;
    const feedbackRRRaw = feedbackValue("revenue_released", "rr_percent", "rr");
    const feedbackRRNumber =
      feedbackRRRaw === undefined
        ? undefined
        : Number(String(feedbackRRRaw).replace(/[₹,%\s,]/g, ""));
    const currentTargetPB = selectedPayroll
      ? firstNonEmpty(selectedPayroll, [
          "target_performance_bonus_for_next_year",
          "target_performance_bonus_next_year",
          "target_pb_allocated_for_may",
          "target_pb_allocated",
          "allocated_pb_amount",
        ])
      : "";
    const targetPBForNextYear =
      currentTargetPB !== ""
        ? payrollAmount(currentTargetPB)
        : payrollAmount(
            employee.target_pb_allocated_for_may ??
              employee.target_pb_allocated ??
              0,
          );
    const currentTargetPBCriteria = selectedPayroll
      ? String(
          firstNonEmpty(selectedPayroll, [
            "target_pb_criteria",
            "target_PB_criteria",
            "target_performance_bonus_criteria",
            "target_performance_bonus_for_next_year_criteria",
          ]) ?? "",
        ).trim()
      : String(
          employee.target_pb_criteria ?? employee.target_PB_criteria ?? "",
        ).trim();
    // Current Annual Base Pay for the active cycle is the NEW base pay
    // from the selected prior closed payroll cycle. Same-year New Joiner
    // payroll wins for that employee; otherwise selectedPayroll is the latest
    // closed Annual cycle. Do not use the old current/base-pay field first.
    // Current Annual Base Pay must carry forward the previous cycle's
    // New Base Pay. Exceptional appraisal rows may store that value as
    // new_base_salary, while Payroll_Data normally stores it as new_base_pay.
    // Treat zero/blank values as missing so an empty alias cannot mask a
    // positive New Base Pay field on the same archived payroll row.
    const positivePayrollAmount = (value) => {
      if (value === undefined || value === null || String(value).trim() === "") return 0;
      const amount = payrollAmount(value);
      return Number.isFinite(amount) && amount > 0 ? amount : 0;
    };
    const firstPositivePayrollField = (row, fields) => {
      for (const field of fields) {
        const raw = firstNonEmpty(row, [field]);
        const amount = positivePayrollAmount(raw);
        if (amount > 0) return amount;
      }
      return 0;
    };
    const newBasePayFromCycle = (row) =>
      firstPositivePayrollField(row, [
        "new_base_pay",
        "newBasePay",
        "new_base_salary",
        "newBaseSalary",
      ]);
    const basePaySources = [
      priorExceptionalPayroll?.row,
      selectedPayroll,
    ].filter(Boolean);
    const basePayPayroll =
      basePaySources.find((row) => newBasePayFromCycle(row) > 0) ||
      selectedPayroll;
    const selectedNewBasePay = newBasePayFromCycle(basePayPayroll);
    const payrollAnnualBasePay =
      selectedNewBasePay ||
      firstPositivePayrollField(basePayPayroll, [
        "current_annual_base_pay",
        "currentAnnualBasePay",
        "current_base_pay",
        "base_pay",
        "basePay",
        "annual_base_pay",
        "annualBasePay",
      ]) ||
      positivePayrollAmount(employee.current_annual_base_pay);
    const master = empKey ? employeeMasterMap.get(empKey) : null;
    const masterId = String(master?.ROWID ?? master?.rowid ?? master?.id ?? "")
      .trim()
      .toLowerCase();
    const cycleEligibility =
      (masterId ? eligibilityByEmployee.get("row:" + masterId) : null) ||
      (empKey ? eligibilityByEmployee.get("emp:" + empKey) : null);
    return {
      ...employee,
      ...(cycleEligibility
        ? {
            eligible_status: cycleEligibility.status,
            eligibility_reason: String(
              cycleEligibility.record?.eligibility_reason || "",
            ),
            eligibleReason: String(
              cycleEligibility.record?.eligibility_reason || "",
            ),
            eligibility_source: String(
              cycleEligibility.record?.eligibility_source || "",
            ),
            eligibility_updated_at: String(
              cycleEligibility.record?.eligibility_updated_at || "",
            ),
          }
        : {}),
      previous_appraisal_total_ctc_with_rewards: previousCtc,
      Previous_Appraisal_total_CTC_with_rewards: previousCtc,
      previousAppraisalTotalCtcWithRewards: previousCtc,
      // Previous assignment columns are shown separately on Delegation.
      previous_comp_manager: previousCompManager,
      previous_appraiser_tech_ed: previousAppraiserTechEd,
      previous_tech_ed: previousAppraiserTechEd,
      // The Delegation row is the persisted source for this cycle's current
      // Comp Manager. Default order is the previous-cycle Comp Manager, then
      // the current Director. Do not substitute the employee's Tech-ED.
      // Whether this cycle already had a saved Delegation row for the
      // employee when the request started. The Delegation screen runs its
      // one-time roster fill only while some employee has none.
      delegation_saved: Boolean(savedDelegation),
      // Only a real Employee_Master employee (name matching) counts. If neither
      // previous assignment nor current Director resolves, leave it blank so
      // generation validation can stop and HR can correct the source data.
      // COMP_MANAGER_TRANSFER START
      delegation_comp_manager:
        // The saved cycle Delegation row is the authoritative current
        // assignment. A later HR Save must override an older transfer snapshot.
        strictPersonLabel(savedDelegation?.comp_manager, employeeMasterMap) ||
        strictPersonLabel(
          transferredCompManagerByEmployee.get(
            String(empKey || "").toLowerCase(),
          ),
          employeeMasterMap,
        ) ||
        strictPersonLabel(previousCompManager, employeeMasterMap) ||
        strictPersonLabel(
          master.director || employee.director,
          employeeMasterMap,
        ),
      // Current Appraiser Tech-ED must come from the saved Delegation row,
      // not the stale Employee_Master / Appraisal_Sheet projection.
      delegation_appraiser_tech_ed: strictPersonLabel(
        savedDelegation?.appraiser_tech_ed,
        employeeMasterMap,
      ) || strictPersonLabel(employee.appraiser_tech_ed, employeeMasterMap),
      current_annual_base_pay: payrollAnnualBasePay,
      // The date column is sourced from the archived cycle's effective_date,
      // never from stale demo values or the cycle-name label.
      // Do not substitute a cycle name into the date field.
      last_appraisal_date: lastArchivedEffectiveDate,
      lastAppraisalDate: lastArchivedEffectiveDate,
      last_appraisal_cycle_name: label,
      // Feedback & Rating is optional during the first cycle. Populate these
      // fields from the current cycle when uploaded; otherwise retain any
      // explicitly stored Appraisal_Sheet value (or leave blank/zero).
      manager_rating:
        feedbackValue("manager_rating") ?? employee.manager_rating ?? "",
      interview_count:
        feedbackValue("interview_count", "interviewCount") ??
        employee.interview_count ??
        "",
      // Return all current-cycle Feedback_And_Rating fields in the roster
      // response. The frontend must not make a second full-table feedback API
      // request just to populate these columns.
      CostCenter_Client:
        feedbackValue("CostCenter_Client", "cost_center_client") ?? "",
      manager_feedback: feedbackValue("manager_feedback") ?? "",
      client_manager_feedback: feedbackValue("client_manager_feedback") ?? "",
      client_rating: (() => {
        const value = feedbackValue("client_rating");
        const parsed =
          value === undefined
            ? NaN
            : Number(String(value).replace(/,/g, "").trim());
        return Number.isFinite(parsed) ? parsed : "";
      })(),
      // RR% is sourced from Feedback_And_Rating.revenue_released for the
      // current cycle. Employee_Master RR% remains a fallback for older rows
      // or when feedback has not yet been uploaded for this cycle.
      rr_percent:
        feedbackRRNumber !== undefined && Number.isFinite(feedbackRRNumber)
          ? feedbackRRNumber
          : (employee.rr_percent ?? employee.RR_percent ?? ""),
      gross_margin:
        feedbackValue("gross_margin") ?? employee.gross_margin ?? "",
      pb_to_be_paid: payrollPreviousPB,
      rb_to_be_paid: payrollPreviousRB,
      previous_year_joining_bonus: payrollPreviousJoiningBonus,
      previous_year_performance_bonus: payrollPreviousPerformanceBonus,
      previous_year_retention_bonus: payrollPreviousRetentionBonus,
      bonus_source_cycle_name: bonusSourceCycleName,
      month_pb: payrollPreviousPBMonth,
      month_rb: payrollPreviousRBMonth,
      target_pb_allocated_for_may: targetPBForNextYear,
      target_pb_allocated: targetPBForNextYear,
      previous_target_pb_criteria: currentTargetPBCriteria,
      target_pb_criteria: currentTargetPBCriteria,
    };
  });

  // The Delegation screen's roster is stored in the Delegation table for the
  // Active cycle: missing rows are added with what the screen shows. Only the
  // Delegation view's first page does this, so parallel page reads can't
  // insert the same employee twice. Other reads stay side-effect-free.
  if (options.saveDelegation && delegationReadOk && currentCycleId) {
    try {
      await saveDelegationRoster(
        datastore,
        updatedEmployees,
        employeeMasterMap,
        currentCycleId,
        delegationRows,
        String(options.updatedBy || "Delegation screen").slice(0, 100),
      );
    } catch (error) {
      console.error(
        "Could not save the Delegation roster:",
        error?.message || error,
      );
    }
  }

  // Persist the lookup-derived date and target PB into the current Appraisal_Sheet
  // row so newly generated cycles replace stale demo values in the table itself.
  // The removed pb_to_be_paid/rb_to_be_paid columns are intentionally not written.
  // Persist only one Appraisal_Sheet row at a time. Parallel updateRow calls
  // for every employee exceeded Catalyst's COMPONENT concurrency quota and could
  // make Budget Master fail while it was reading the same sheet.
  //
  // Column names are resolved against the live Appraisal_Sheet schema: one
  // unknown key makes Catalyst reject the whole updateRow, which used to drop
  // the date / target PB / base pay updates on every load. The previous-CTC
  // value is stored in previous_year_CTC_with_rewards and target criteria in
  // target_PB_criteria (live names); missing columns are skipped.
  // Every page request enriches the whole roster, and the grid loads pages 2+
  // in parallel with page 1: only page 1 writes, so the same rows aren't
  // updated by several requests at once.
  if (options.persistLookups === false) return updatedEmployees;
  const liveColumnByKey = new Map();
  try {
    (
      await withDataStoreRetry(
        () => appraisalTable.getAllColumns(),
        "Appraisal_Sheet column metadata",
      )
    ).forEach(function (column) {
      const name = String(column?.column_name || "").trim();
      if (name) liveColumnByKey.set(name.toLowerCase(), name);
    });
  } catch (error) {
    console.error(
      "Could not read Appraisal_Sheet columns; skipping lookup writes:",
      error?.message || error,
    );
    return updatedEmployees;
  }
  const liveColumn = function (...names) {
    for (const name of names) {
      const actual = liveColumnByKey.get(String(name).toLowerCase());
      if (actual) return actual;
    }
    return "";
  };
  // Keep every supported Previous Total Rewards alias in sync. Different
  // Appraisal_Sheet screens/API readers may use different historical names.
  const previousCtcColumns = [
    "Previous_Appraisal_total_CTC_with_rewards",
    "previous_appraisal_total_ctc_with_rewards",
    "previous_year_CTC_with_rewards",
    "previous_year_ctc_with_rewards",
  ]
    .map((name) => liveColumn(name))
    .filter((name, index, all) => name && all.indexOf(name) === index);
  const targetCriteriaColumn = liveColumn(
    "target_PB_criteria",
    "target_pb_criteria",
  );
  const sourceRowById = new Map();
  (appraisalHistoryRows.length
    ? appraisalHistoryRows
    : employees || []
  ).forEach((row) => {
    const id = String(row.ROWID ?? row.rowid ?? "");
    if (!sourceRowById.has(id)) sourceRowById.set(id, row);
  });
  const lookupUpdates = [];
  for (const employee of updatedEmployees) {
    const rowId = String(employee.ROWID ?? employee.rowid ?? "").trim();
    if (!rowId) continue;
    const desiredDate = employee.last_appraisal_date;
    const desiredTargetPB = employee.target_pb_allocated_for_may;
    const desiredBasePay = employee.current_annual_base_pay;
    const desiredTargetCriteria = employee.target_pb_criteria;
    const desiredPreviousCtc =
      employee.previous_appraisal_total_ctc_with_rewards;
    const sourceRow = sourceRowById.get(rowId);
    const existingDate = String(sourceRow?.last_appraisal_date ?? "").trim();
    const existingTargetPB = Number(
      sourceRow?.target_pb_allocated_for_may || 0,
    );
    const existingBasePay = Number(sourceRow?.current_annual_base_pay || 0);
    // Read the stored values from the live column names, so an unchanged value
    // is not rewritten on every load.
    const existingTargetCriteria = String(
      (targetCriteriaColumn && sourceRow?.[targetCriteriaColumn]) ??
        sourceRow?.target_pb_criteria ??
        "",
    ).trim();
    const existingPreviousCtcRaw = firstNonEmpty(
      sourceRow || {},
      [
        ...previousCtcColumns,
        "previousAppraisalTotalCtcWithRewards",
      ].filter(Boolean),
    );
    // Same parsing as payrollAmount in the mapping above (not in scope here).
    const previousCtcNumber = Number(
      String(existingPreviousCtcRaw).replace(/[₹,\s]/g, ""),
    );
    const existingPreviousCtc =
      existingPreviousCtcRaw === ""
        ? null
        : Number.isFinite(previousCtcNumber)
          ? previousCtcNumber
          : 0;
    const update = { ROWID: rowId };
    if (
      existingDate !== String(desiredDate ?? "").trim() &&
      String(desiredDate ?? "").trim()
    ) {
      update.last_appraisal_date = desiredDate;
    }
    if (existingTargetPB !== Number(desiredTargetPB || 0)) {
      update.target_pb_allocated_for_may = desiredTargetPB;
    }
    if (
      existingBasePay !== Number(desiredBasePay || 0) &&
      Number(desiredBasePay || 0) > 0
    ) {
      update.current_annual_base_pay = desiredBasePay;
    }
    if (
      targetCriteriaColumn &&
      existingTargetCriteria !== String(desiredTargetCriteria ?? "").trim() &&
      String(desiredTargetCriteria ?? "").trim()
    ) {
      update[targetCriteriaColumn] = desiredTargetCriteria;
    }
    // Budget Master sums the stored Appraisal_Sheet column, not a separate
    // payroll fallback. Persist the value returned for that column so both
    // screens read the same per-employee number on subsequent requests.
    // previous_year_CTC_with_rewards is a bigint column: store whole rupees.
    if (
      previousCtcColumns.length &&
      Number.isFinite(Number(desiredPreviousCtc)) &&
      Number(desiredPreviousCtc) > 0 &&
      existingPreviousCtc !== Math.round(Number(desiredPreviousCtc))
    ) {
      // Payroll_Data's corrected Total CTC is the canonical value. Update
      // every matching Appraisal_Sheet alias so no screen/budget reader sees
      // an older duplicate column.
      previousCtcColumns.forEach((column) => {
        update[column] = Math.round(Number(desiredPreviousCtc));
      });
    }
    if (Object.keys(update).length > 1) lookupUpdates.push(update);
  }

  // Batch writes to avoid one COMPONENT request per employee on every roster
  // read. Small sequential batches limit contention with payroll/budget calls.
  // A batch Catalyst still rejects is retried row by row so one bad row
  // doesn't drop the others. After a newly generated sheet nearly every row
  // changes, so stop at writeDeadline: the response must leave before
  // Catalyst's ~30 s request limit, and the next load writes the rest.
  const persistRow = async (update) => {
    try {
      await withDataStoreRetry(
        () => appraisalTable.updateRow(update),
        "Appraisal_Sheet payroll-derived lookup",
      );
    } catch (error) {
      console.error(
        "Could not persist payroll-derived appraisal lookup for row",
        update.ROWID,
        error?.message || error,
      );
    }
  };
  for (let offset = 0; offset < lookupUpdates.length; offset += 50) {
    if (options.writeDeadline && Date.now() > options.writeDeadline) {
      console.warn(
        "Appraisal_Sheet lookups: " +
          (lookupUpdates.length - offset) +
          " changed rows left for the next load (time limit).",
      );
      break;
    }
    const batch = lookupUpdates.slice(offset, offset + 50);
    if (typeof appraisalTable.updateRows !== "function") {
      for (const update of batch) await persistRow(update);
      continue;
    }
    try {
      await withDataStoreRetry(
        () => appraisalTable.updateRows(batch),
        "Appraisal_Sheet payroll-derived lookup batch",
      );
    } catch (error) {
      console.error(
        "Could not persist payroll-derived appraisal lookup batch; retrying row by row:",
        error?.message || error,
      );
      for (const update of batch) await persistRow(update);
    }
  }
  return updatedEmployees;
}

function mergeEmployeeMasterIntoAppraisal(appraisalRows, employeeMasterMap) {
  return (appraisalRows || []).map(function (row) {
    const empId = String(row.emp_id || "").trim();
    const master = employeeMasterMap.get(empId.toLowerCase()) || {};
    // Employee_Master uploads can retain Excel/header casing. Resolve aliases
    // case-insensitively so valid source data is not lost due to header casing.
    const masterValue = (...names) => {
      const keys = Object.keys(master);
      for (const name of names) {
        const actual = keys.find(
          (key) => key.toLowerCase() === String(name).toLowerCase(),
        );
        if (
          actual !== undefined &&
          master[actual] !== null &&
          master[actual] !== undefined &&
          String(master[actual]).trim() !== ""
        )
          return master[actual];
      }
      return "";
    };

    const active = normalizeStatus(
      masterValue("emp_status", "status") || "Active",
    );

    return {
      ...row,

      name: String(masterValue("emp_name", "name") || row.name || ""),
      designation: String(
        masterValue("designation", "title") ||
          row.designation ||
          row.title ||
          "",
      ),
      // Expose Employee_Master-only fields on the merged roster response too.
      // Employee Master UI reads these from the Employees API's rawEmployee.
      email_id: String(masterValue("email_id", "email") || row.email_id || ""),
      last_appraisal_month_year: String(
        masterValue("last_appraisal_month_year") ||
          row.last_appraisal_month_year ||
          "",
      ),
      last_appraisal_date: String(
        masterValue(
          "last_appraisal_date",
          "last_appraisal",
          "last_appraisal_effective_date",
        ) ||
          row.last_appraisal_date ||
          "",
      ),
      reporting_manager: String(
        masterValue("repo_manager", "reporting_manager", "manager") ||
          row.reporting_manager ||
          "",
      ),
      // Director is sourced from Employee_Master and shown as a separate
      // read-only hierarchy column on the Delegation screen.
      director: String(
        masterValue(
          "director",
          "director_name",
          "director name",
          "director_full_name",
        ) || "",
      ),
      // Keep the stored Comp Manager key intact for existing matching/writes,
      // and expose a separate resolved label for display in budget screens.
      comp_manager: String(
        row.comp_manager ||
          masterValue("comp_manager", "comp_manager_name", "director") ||
          "",
      ),
      // Shown as "ID - Name" only for a real Employee_Master employee whose
      // name matches; otherwise blank (not assigned).
      comp_manager_display: strictPersonLabel(
        row.comp_manager ||
          masterValue("comp_manager", "comp_manager_name", "director") ||
          "",
        employeeMasterMap,
      ),
      // appraiser_tech_ed is a lookup to Employee_Master.ROWID. Resolve it
      // to the actual Tech-Ed employee identity so the grid displays ID - Name
      // and the backend's Tech-Ed access filter can match the signed-in user.
      // Separate Appraisal_Sheet assignment for budget headcounts. Do not
      // fall back to Employee_Master assignment: that can add an employee to
      // a Tech-Ed count when the current appraisal row is unassigned/different.
      // Keep the real Employee_Master ROWID for identity/authorization matching.
      // The UI must use the resolved label below, never this raw foreign key.
      appraiser_tech_ed_row_id: String(row.appraiser_tech_ed || "").trim(),
      // Tech-ED owner as Employee_Master ROWID (lookup value, or resolved from
      // legacy "EMPxxxx - Name" text). Used for Tech-ED access by row ID.
      appraiser_tech_ed_owner_row_id: techEdOwnerRowId(
        row,
        master,
        employeeMasterMap,
      ),
      appraiser_tech_ed_appraisal_sheet: (() => {
        const techEdLookupId = String(
          row.appraiser_tech_ed || row.appraiser_tech_ed || "",
        ).trim();
        const techEdEmployee = techEdLookupId
          ? employeeMasterMap.get(techEdLookupId) ||
            employeeMasterMap.get(techEdLookupId.toLowerCase())
          : null;
        if (techEdEmployee) {
          const techEdEmpId = String(techEdEmployee.emp_id || "").trim();
          const techEdName = String(
            techEdEmployee.emp_name || techEdEmployee.name || "",
          ).trim();
          return techEdEmpId && techEdName
            ? techEdEmpId + " - " + techEdName
            : techEdName || techEdEmpId || "";
        }
        return techEdLookupId && !/^[0-9]+$/.test(techEdLookupId)
          ? techEdLookupId
          : "";
      })(),
      appraiser_tech_ed: (() => {
        const techEdLookupId = String(
          row.appraiser_tech_ed ||
            row.appraiser_tech_ed ||
            master.appraiser_tech_ed ||
            master.appraiser_tech_ed ||
            "",
        ).trim();
        const techEdEmployee = techEdLookupId
          ? employeeMasterMap.get(techEdLookupId) ||
            employeeMasterMap.get(techEdLookupId.toLowerCase())
          : null;
        if (techEdEmployee) {
          const techEdEmpId = String(techEdEmployee.emp_id || "").trim();
          const techEdName = String(
            techEdEmployee.emp_name || techEdEmployee.name || "",
          ).trim();
          return techEdEmpId && techEdName
            ? techEdEmpId + " - " + techEdName
            : techEdName || techEdEmpId || techEdLookupId;
        }
        // Preserve legacy text assignments, but don't show a numeric FK as a name.
        const legacy = String(
          row.appraiser_tech_ed || master.appraiser_tech_ed || "",
        ).trim();
        if (legacy && !/^[0-9]+$/.test(legacy)) return legacy;
        return "";
      })(),
      department: String(master.department || row.department || ""),
      location: String(
        row.location ||
          row.work_location ||
          masterValue("location", "work_location") ||
          "",
      ),
      source_of_hire: String(
        masterValue("source_of_hire") || row.source_of_hire || "",
      ),
      wissen_experience: Number(
        masterValue(
          "wissen_experience",
          "wissen_exp",
          "org_experience",
          "orgExp",
        ) ||
          row.wissen_experience ||
          0,
      ),
      total_experience: Number(
        masterValue("total_experience", "total_exp", "experience") ||
          row.total_experience ||
          0,
      ),
      joining_date: String(
        masterValue("date_of_join", "joining_date", "joining_date") ||
          row.joining_date ||
          "",
      ),
      rr_percent: Number(
        masterValue("rr_percent", "rr_percent", "rr") || row.rr_percent || 0,
      ),
      status: active,

      // Employee_Master is the eligibility source of truth. Preserve an
      // explicit master decision first, then the Appraisal_Sheet legacy value.
      // Never derive eligibility from Active/Inactive status.
      eligible_status: (() => {
        const rawEligibility = String(
          [
            master.eligibility,
            master.eligible_status,
            master.eligibility_status,
            master.eligible,
            row.eligible_status,
            row.eligibility,
            row.eligibility_status,
            row.eligible,
          ].find(
            (value) =>
              value !== null &&
              value !== undefined &&
              String(value).trim() !== "",
          ) || "",
        )
          .trim()
          .toLowerCase()
          .replace(/[ _-]+/g, "");
        if (["eligible", "yes", "true", "1"].includes(rawEligibility))
          return "eligible";
        if (
          ["noteligible", "no", "false", "0", "ineligible"].includes(
            rawEligibility,
          )
        )
          return "not eligible";
        return active === "Active" ? "eligible" : "not eligible";
      })(),

      // Appraisal_Sheet is the source of truth for the current Apr-26 grid.
      // Do NOT map these fields from Payroll_Data aliases such as base_pay.
      current_annual_base_pay: Number(row.current_annual_base_pay || 0),
      target_pb_allocated_for_may: Number(row.target_pb_allocated_for_may || 0),
      allocated_pb_amount: Number(row.allocated_pb_amount || 0),
      pb_installment: String(row.pb_installment ?? ""),
      pb_to_be_paid: Number(row.pb_to_be_paid || 0),
      rb_to_be_paid: Number(row.rb_to_be_paid || 0),
      previous_year_performance_bonus: Number(
        row.previous_year_performance_bonus ||
          row.previous_year_pb ||
          row.previous_pb ||
          0,
      ),
      previous_year_retention_bonus: Number(
        row.previous_year_retention_bonus ||
          row.previous_year_rb ||
          row.previous_rb ||
          0,
      ),
      previous_year_joining_bonus: Number(
        row.previous_year_joining_bonus ||
          row.previous_year_jb ||
          row.previous_joining_bonus ||
          0,
      ),
      new_pb_to_be_offered: Number(row.new_pb_to_be_offered || 0),
      new_pb_installment: String(row.new_pb_installment ?? ""),
      new_rb: Number(row.new_rb || 0),
      hike_amount: Number(row.hike_amount || 0),
      hike_pct: Number(row.hike_pct || 0),
      target_pb_next_year: Number(row.target_pb_next_year || 0),
      eligible_for_promotion: String(row.eligible_for_promotion || "No"),
      new_title: String(row.new_title || ""),
      at_risk: String(row.at_risk || ""),
      manager_rating: String(row.manager_rating || ""),
      rating: Number(row.rating || 0),
      joining_bonus: Number(row.joining_bonus || 0),
      target_PB_criteria: String(
        row.target_PB_criteria ??
          row.target_pb_criteria ??
          row.target_performance_bonus_criteria ??
          "",
      ),
      comp_manager_remarks: String(row.comp_manager_remarks || ""),
    };
  });
}

/* ============================================================
   CHECK APPRAISAL SHEET ELIGIBILITY
   ============================================================ */

function isAppraisalEligible(employee, employeeMasterMap) {
  const empId = String(employee.emp_id || "")
    .trim()
    .toLowerCase();

  if (!empId) {
    return false;
  }

  const master = employeeMasterMap.get(empId);

  if (!master) {
    return false;
  }

  const masterStatus = normalizeStatus(master.emp_status);

  const eligibility = String(employee.eligible_status || "")
    .trim()
    .toLowerCase();

  // Current Employee_Master schema has no eligible_status column. When it is
  // absent, Active in Employee_Master is the eligibility source of truth.
  const effectiveEligibility =
    eligibility || (masterStatus === "Active" ? "eligible" : "not eligible");

  return masterStatus === "Active" && effectiveEligibility === "eligible";
}

/* ============================================================
   FILTER EMPLOYEES
   ============================================================ */

function filterEmployees(
  employees,
  employeeMasterMap,
  search,
  status,
  eligible,
  view,
  location,
) {
  let filtered = employees;

  /*
   * NORMAL APPRAISAL VIEW
   *
   * Employee_Master = Active
   * AND
   * Employees = Eligible
   *
   * Eligibility view and Master view show all employees.
   */

  if (view !== "eligibility" && view !== "master") {
    filtered = filtered.filter(function (employee) {
      return isAppraisalEligible(employee, employeeMasterMap);
    });
  }

  /* ==========================================================
     SEARCH
     ========================================================== */

  if (search) {
    const searchValue = search.toLowerCase();

    filtered = filtered.filter(function (employee) {
      const empId = String(employee.emp_id || "").toLowerCase();

      const name = String(employee.name || "").toLowerCase();

      const designation = String(employee.designation || "").toLowerCase();

      const organization = String(
        employee.department || employee.organization || "",
      ).toLowerCase();

      return (
        empId.includes(searchValue) ||
        name.includes(searchValue) ||
        designation.includes(searchValue) ||
        organization.includes(searchValue)
      );
    });
  }

  /* ==========================================================
     STATUS FILTER
     ========================================================== */

  if (status) {
    filtered = filtered.filter(function (employee) {
      return (
        String(employee.status || "")
          .trim()
          .toLowerCase() === status.toLowerCase()
      );
    });
  }

  /* ==========================================================
     LOCATION FILTER
     ========================================================== */

  // "All" / "All Locations" (what the header sends by default) means no
  // location filter; treating it as a location name returned 0 employees.
  const locationValue = String(location || "")
    .trim()
    .toLowerCase();
  if (
    locationValue &&
    locationValue !== "all" &&
    locationValue !== "all locations"
  ) {
    filtered = filtered.filter(function (employee) {
      return (
        String(employee.location || employee.work_location || "")
          .trim()
          .toLowerCase() === locationValue
      );
    });
  }

  /* ==========================================================
     ELIGIBILITY FILTER
     ========================================================== */

  if (eligible) {
    filtered = filtered.filter(function (employee) {
      const value = String(employee.eligible_status || "")
        .trim()
        .toLowerCase();

      if (eligible === "eligible") {
        return value === "eligible";
      }

      if (eligible === "not eligible") {
        return value === "not eligible";
      }

      if (eligible === "noteligible") {
        return value === "noteligible";
      }

      return true;
    });
  }

  return filtered;
}

/* ============================================================
   GET EMPLOYEES
   ============================================================ */

async function getEmployees(req, res) {
  const requestStartedAt = Date.now();
  const logRosterStage = (stage, details = {}) => {
    console.info("[employeesapi:getEmployees]", {
      stage,
      elapsedMs: Date.now() - requestStartedAt,
      ...details,
    });
  };
  // Use the server-side admin scope for Data Store reads. The request still
  // passes through accessCore below, which enforces role, screen, row-scope,
  // and hidden-field rules before the response is returned. Using the signed-in
  // user's Data Store scope here can fail with Catalyst's generic
  // "No privileges to perform this action" after sheet generation.
  const appInstance = catalyst.initialize(req);
  const adminInstance = catalyst.initialize(req, { scope: "admin" });
  const datastore = adminInstance.datastore();

  const a = req.access;
  const enforced = Boolean(a && a.enforced);
  const params = getQueryParams(req);

  const requestedView = String(params.view || "")
    .trim()
    .toLowerCase();
  const requestedEmpIds = String(params.emp_id || params.empId || "")
    .split(",")
    .map(function (value) {
      return value.trim();
    })
    .filter(Boolean);

  const requestedOwned = requestedEmpIds.length
    ? await techEdOwnedEmpIds(datastore, a)
    : null;
  const approving = await approvalEmpIds(req, a);
  access.guard(a, function () {
    // An approver with a waiting request may read the roster (filtered below).
    if (!approving.size || ["master", "eligibility", "delegationoptions"].includes(requestedView))
      requireAnyScreen(withLocationScreens(a, params.location), READ_SCREENS, "view");
    // Roster / eligibility views list every employee — HR Operations only.
    if (requestedView === "master" || requestedView === "eligibility") {
      access.requireScreen(a, "employeeMaster", "view");
    }
    if (requestedView === "delegationoptions") {
      if (
        a.enforced &&
        !["view", "edit"].includes(a.screens?.appraisalSheet || "")
      ) {
        access.requireScreen(a, "delegation", "view");
      }
    }
    requireInScope(a, requestedEmpIds, requestedOwned);
  });

  if (requestedView === "delegationoptions") {
    const masterRows = await getAllEmployeeMaster(datastore);
    const byId = new Map();
    const byRowId = new Map();
    const byName = new Map();
    const lookupText = function (value) {
      if (value === null || value === undefined) return "";
      if (typeof value === "object") {
        return String(
          value.ROWID ??
            value.rowid ??
            value.emp_id ??
            value.employee_id ??
            value.id ??
            value.ID ??
            value.value ??
            value.name ??
            value.emp_name ??
            "",
        ).trim();
      }
      return String(value).trim();
    };
    masterRows.forEach(function (row) {
      const empId = String(row.emp_id || row.employee_id || "").trim();
      const name = String(row.emp_name || row.name || "").trim();
      const rowId = String(row.ROWID || row.rowid || row.id || "").trim();
      if (empId) byId.set(empId.toLowerCase(), row);
      if (rowId) byRowId.set(rowId.toLowerCase(), row);
      if (name) byName.set(name.toLowerCase(), row);
    });
    function resolveAssignment(value) {
      const raw = lookupText(value);
      if (!raw) return null;
      const idOrName = raw.split(/\s+-\s+/)[0].trim();
      const row =
        byId.get(idOrName.toLowerCase()) ||
        byRowId.get(raw.toLowerCase()) ||
        byName.get(raw.toLowerCase());
      if (!row) return null;
      const status = String(row.emp_status ?? row.status ?? "")
        .trim()
        .toLowerCase();
      // Only explicitly Active Employee_Master records can be selected.
      if (status !== "active") return null;
      const empId = String(row.emp_id || row.employee_id || "").trim();
      const name = String(row.emp_name || row.name || "").trim();
      if (!empId || !name) return null;
      return { empId: empId, name: name, label: empId + " - " + name };
    }
    function collect(field) {
      const unique = new Map();
      masterRows.forEach(function (row) {
        const target = resolveAssignment(row[field]);
        if (target) unique.set(target.empId.toLowerCase(), target);
      });
      return Array.from(unique.values()).sort(function (left, right) {
        return left.label.localeCompare(right.label);
      });
    }
    const techEd = collect("appraiser_tech_ed");
    const compManagers = collect("comp_manager");
    // Dropdown options must be global across locations, not derived from the
    // currently selected location's appraisal roster.
    const employees = masterRows
      .map((row) => {
        const status = String(row.emp_status ?? row.status ?? "")
          .trim()
          .toLowerCase();
        if (status !== "active") return null;
        const empId = String(row.emp_id || row.employee_id || "").trim();
        const name = String(row.emp_name || row.name || "").trim();
        return empId && name
          ? { empId, name, label: empId + " - " + name }
          : null;
      })
      .filter(Boolean)
      .sort((left, right) => left.label.localeCompare(right.label));
    return sendJson(res, 200, {
      success: true,
      data: {
        techEd: techEd,
        compManagers: compManagers,
        employees: employees,
        counts: {
          employeeMasterRows: masterRows.length,
          techEd: techEd.length,
          compManagers: compManagers.length,
          employees: employees.length,
        },
      },
    });
  }
  let currentUser = null;
  let hrUser = false;

  if (!enforced) {
    try {
      currentUser = await appInstance.userManagement().getCurrentUser();
    } catch (error) {
      console.warn(
        "Unable to resolve current Catalyst user for role filtering:",
        error?.message,
      );
    }

    if (!currentUser || !currentUser.user_id) {
      return sendJson(res, 401, {
        success: false,
        message: "Authentication is required.",
      });
    }

    hrUser = isHRUser(currentUser) || a?.role === "locationHr";
  } else {
    hrUser = Boolean((a.scope && a.scope.all) || a.role === "locationHr");
  }

  const requestedPage = getPositiveInteger(params.page, 1);

  const requestedLimit = getPositiveInteger(params.limit, DEFAULT_LIMIT);

  const limit = Math.min(requestedLimit, MAX_LIMIT);

  const search = String(params.search || "").trim();

  const status = String(params.status || "")
    .trim()
    .toLowerCase();

  const location = String(a?.role === "locationHr" ? (a.scope?.location || "") : (params.location || "")).trim();

  const eligibleParam = String(params.eligible || "")
    .trim()
    .toLowerCase();

  const view = String(params.view || "")
    .trim()
    .toLowerCase();

  /* ==========================================================
     LOAD EMPLOYEES
     ========================================================== */

  // Appraisal_Sheet, the cycle tables and Employee_Master are independent
  // reads: start them together instead of one after another. Employee_Master
  // is read once and reused below. The no-op catches only stop an early
  // failure from being reported as unhandled; each promise is awaited (and
  // throws) where it is used.
  const isCycleView =
    requestedView !== "master" && requestedView !== "eligibility";

  // Load the two core roster tables together, then the cycle/eligibility pair.
  // This caps concurrent COMPONENT reads at two and lets enrichment reuse all
  // four results instead of scanning them again later.
  const delegationRosterView = requestedView === "delegation";
  // Prefetch independent roster tables with a small worker pool. Delegation
  // tables are read only for the Delegation view; other views avoid that cost.
  const rosterZcql =
    typeof adminInstance.zcql === "function" ? adminInstance.zcql() : null;
  const cachedRead = (tableId, tableName, read) =>
    cachedTableRead(
      rosterZcql,
      tableId,
      tableName,
      read,
      delegationRosterView
        ? DELEGATION_TABLE_CACHE_MAX_AGE_MS
        : TABLE_READ_CACHE_MAX_AGE_MS,
    );
  // Delegation view only: read each large table with parallel ZCQL chunks
  // (checked against the paged read, with fallback to it). Other views are
  // unchanged and keep reading page by page.
  const zcqlLimiter = makeLimiter(ZCQL_READS_IN_FLIGHT);
  const tableRead = (tableId, tableName, sequentialRead, mapRow) =>
    delegationRosterView
      ? () =>
          readAllRowsParallel(
            rosterZcql,
            datastore.table(tableId),
            tableName,
            sequentialRead,
            zcqlLimiter,
            mapRow,
          )
      : sequentialRead;
  const roster = await readDataStoreRowsPooled([
    {
      key: "payrollRows",
      read: cachedRead(
        PAYROLL_DATA_TABLE_ID,
        "Payroll_Data",
        tableRead(PAYROLL_DATA_TABLE_ID, "Payroll_Data", () =>
          readAllDataStoreRows(datastore.table(PAYROLL_DATA_TABLE_ID)),
        ),
      ),
      optional: true,
      fallback: null,
    },
    {
      key: "allAppraisalRows",
      read: cachedRead(
        EMPLOYEES_TABLE_ID,
        "Appraisal_Sheet",
        tableRead(
          EMPLOYEES_TABLE_ID,
          "Appraisal_Sheet",
          () => getAllEmployees(datastore),
          normalizeEmployeeResponse,
        ),
      ),
      optional: false,
    },
    {
      key: "employeeMasterRows",
      read: cachedRead(
        EMPLOYEE_MASTER_TABLE_ID,
        "Employee_Master",
        tableRead(EMPLOYEE_MASTER_TABLE_ID, "Employee_Master", () =>
          getAllEmployeeMaster(datastore),
        ),
      ),
      optional: false,
    },
    {
      key: "cycleRows",
      read: () =>
        readAllDataStoreRows(datastore.table(APPRAISAL_CYCLE_TABLE_ID)),
      optional: false,
    },
    {
      key: "cycleEligibilityRows",
      read: cachedRead(
        ELIGIBILITY_TABLE_ID,
        "Eligibility_List",
        tableRead(ELIGIBILITY_TABLE_ID, "Eligibility_List", () =>
          readAllDataStoreRows(datastore.table(ELIGIBILITY_TABLE_ID)),
        ),
      ),
      optional: true,
      fallback: [],
    },
    ...(delegationRosterView
      ? []
      : [
          {
            key: "feedbackRows",
            read: cachedRead(
              FEEDBACK_RATING_TABLE_ID,
              "Feedback_And_Rating",
              () =>
                readAllDataStoreRows(datastore.table(FEEDBACK_RATING_TABLE_ID)),
            ),
            optional: true,
            fallback: null,
          },
        ]),
    ...(delegationRosterView
      ? [
          {
            key: "delegationRows",
            read: cachedRead(
              DELEGATION_TABLE_ID,
              "Delegation",
              tableRead(DELEGATION_TABLE_ID, "Delegation", () =>
                readAllDataStoreRows(datastore.table(DELEGATION_TABLE_ID)),
              ),
            ),
            optional: true,
            fallback: null,
          },
          {
            key: "previousDelegationRows",
            read: cachedRead(
              PREVIOUS_DELEGATION_TABLE_ID,
              "Previous_Delegation",
              tableRead(
                PREVIOUS_DELEGATION_TABLE_ID,
                "Previous_Delegation",
                () =>
                  readAllDataStoreRows(
                    datastore.table(PREVIOUS_DELEGATION_TABLE_ID),
                  ),
              ),
            ),
            optional: true,
            fallback: null,
          },
        ]
      : []),
  ]);
  const {
    employeeMasterRows,
    allAppraisalRows,
    cycleRows,
    cycleEligibilityRows,
  } = roster;
  const prefetchedEnrichmentRows = {};
  [
    "payrollRows",
    "feedbackRows",
    "delegationRows",
    "previousDelegationRows",
  ].forEach((key) => {
    if (Array.isArray(roster[key])) prefetchedEnrichmentRows[key] = roster[key];
  });
  // The Delegation screen does not show Feedback & Rating values, so its roster skips that table scan.
  if (delegationRosterView) prefetchedEnrichmentRows.feedbackRows = [];
  logRosterStage("roster tables loaded", {
    employeeMasterRows: employeeMasterRows.length,
    appraisalSheetRows: allAppraisalRows.length,
    cycleRows: cycleRows.length,
    eligibilityRows: cycleEligibilityRows.length,
    payrollRows: Array.isArray(roster.payrollRows)
      ? roster.payrollRows.length
      : 0,
    feedbackRows: Array.isArray(roster.feedbackRows)
      ? roster.feedbackRows.length
      : 0,
  });
  // Keep the complete historical sheet rows for payroll/previous-CTC mapping.
  // appraisalRows is filtered below to the active cycle for the visible grid.
  let appraisalRows = allAppraisalRows;

  // Share the active-cycle metadata with the frontend so the Appraisal Sheet
  // does not make a second payrollcycleapi request for the same cycle table.
  let responseActiveCycle = null;

  // Appraisal view must be isolated to the one active cycle. Appraisal_Sheet
  // intentionally retains archived cycles, so returning every row here makes
  // old employees leak into a newly generated sheet. Master/eligibility views
  // remain full-roster views and are not cycle-filtered. Eligibility List
  // decisions update matching sheet rows, but an ID mismatch must not remove
  // an otherwise valid generated row from the active sheet.
  if (isCycleView) {
    const selectedLocation = String(params.location || "All").trim();
    const allLocationsSelected =
      !selectedLocation ||
      ["all", "all locations"].includes(selectedLocation.toLowerCase());
    const isAvailableCycle = (cycle) => {
      const status = String(
        cycle?.status ?? cycle?.cycle_status ?? cycle?.appraisal_status ?? "",
      )
        .trim()
        .toLowerCase();
      const archived = ["true", "1", "yes", "archived"].includes(
        String(cycle?.archived ?? "")
          .trim()
          .toLowerCase(),
      );
      const hidden = ["true", "1", "yes"].includes(
        String(cycle?.hidden ?? "")
          .trim()
          .toLowerCase(),
      );
      return ["active", "closed"].includes(status) && !archived && !hidden;
    };
    const cycleLocationMatches = (cycle) => {
      const cycleLocation = String(cycle?.location || "")
        .trim()
        .toLowerCase();
      return allLocationsSelected
        ? !cycleLocation || ["all", "all locations"].includes(cycleLocation)
        : cycleLocation === selectedLocation.toLowerCase();
    };
    const latestClosedCycle = (items) =>
      items
        .filter(
          (cycle) =>
            isAvailableCycle(cycle) &&
            String(
              cycle.status ??
                cycle.cycle_status ??
                cycle.appraisal_status ??
                "",
            )
              .trim()
              .toLowerCase() === "closed",
        )
        .sort((a, b) =>
          String(
            b.end_date ||
              b.close_date ||
              b.effective_date ||
              b.start_date ||
              "",
          ).localeCompare(
            String(
              a.end_date ||
                a.close_date ||
                a.effective_date ||
                a.start_date ||
                "",
            ),
          ),
        )[0] || null;
    // Keep the Active cycle as the normal choice. When it is Closed, show
    // that same cycle and its saved Appraisal_Sheet rows until HR archives it.
    // Archived/hidden cycles are deliberately never selected here.
    const requestedCycleId = String(
      params.cycleId || params.cycle_id || params.appraisal_cycle_id || "",
    ).trim();
    const selectedCycles = cycleRows.filter(isAvailableCycle);
    // Cycle type chosen in the header (Annual, Mid-Year, Exceptional, New
    // Joiner). Only when the request names one are the cycles narrowed to it;
    // other screens send none and keep the old choice.
    const requestedCycleType = String(
      params.cycleType || params.cycle_type || "",
    )
      .trim()
      .toLowerCase();
    const cycleTypeOfCycleRow = (cycle) => {
      const process = String(cycle?.process ?? cycle?.cycle_process ?? "")
        .trim()
        .toLowerCase();
      const explicit = String(cycle?.cycle_type ?? cycle?.type ?? "")
        .trim()
        .toLowerCase();
      // Exceptional is a distinct workflow process even when the cycle's
      // underlying type field is inherited from an Annual setup.
      if (process === "exceptional" || explicit === "exceptional") return "exceptional";
      if (explicit) return explicit;
      const name = historyCycleName(cycle)
        .replace(
          /^.+?\s+-\s+(?=(annual|mid-year|exceptional|new joiner)\b)/i,
          "",
        )
        .toLowerCase();
      const match = name.match(/^(annual|mid-year|exceptional|new joiner)\b/);
      return match ? match[1] : "annual";
    };
    const typedCycles = requestedCycleType
      ? selectedCycles.filter(
          (cycle) => cycleTypeOfCycleRow(cycle) === requestedCycleType,
        )
      : selectedCycles;
    const activeCycle =
      (requestedCycleId &&
        selectedCycles.find(
          (cycle) =>
            String(
              cycle.ROWID ?? cycle.rowid ?? cycle.id ?? cycle.ID ?? "",
            ).trim() === requestedCycleId,
        )) ||
      typedCycles.find(
        (cycle) =>
          String(
            cycle.status ?? cycle.cycle_status ?? cycle.appraisal_status ?? "",
          )
            .trim()
            .toLowerCase() === "active" && cycleLocationMatches(cycle),
      ) ||
      latestClosedCycle(typedCycles.filter(cycleLocationMatches));
    if (activeCycle) {
      responseActiveCycle = {
        id: String(
          activeCycle.ROWID ??
            activeCycle.rowid ??
            activeCycle.id ??
            activeCycle.ID ??
            "",
        ).trim(),
        name: historyCycleName(activeCycle),
        status: String(
          activeCycle.status ?? activeCycle.cycle_status ?? "Active",
        ),
        archived: activeCycle.archived ?? false,
        hidden: activeCycle.hidden ?? false,
        type: cycleTypeOfCycleRow(activeCycle),
      };
      const activeCycleId = String(
        activeCycle.ROWID ??
          activeCycle.rowid ??
          activeCycle.id ??
          activeCycle.ID ??
          "",
      ).trim();
      const activeCycleName = historyCycleName(activeCycle).toLowerCase();
      const eligibilityByMasterId = new Map();
      const eligibilityByEmployeeId = new Map();
      const eligibleRecords = [];

      cycleEligibilityRows.forEach((record) => {
        const rawCycle = historyReference(
          record?.appraisal_cycle_id ??
            record?.appraisal_cycle_name ??
            record?.cycle_id ??
            record?.cycleId,
        );
        const recordCycle = cycleRows.find((candidate) => {
          const candidateId = String(
            candidate.ROWID ??
              candidate.rowid ??
              candidate.id ??
              candidate.ID ??
              "",
          ).trim();
          return (
            candidateId === rawCycle ||
            historyCycleName(candidate).toLowerCase() === rawCycle.toLowerCase()
          );
        });
        const belongsToActiveCycle =
          rawCycle === activeCycleId ||
          (!!activeCycleName && rawCycle.toLowerCase() === activeCycleName) ||
          (!!recordCycle &&
            String(
              recordCycle.ROWID ??
                recordCycle.rowid ??
                recordCycle.id ??
                recordCycle.ID ??
                "",
            ).trim() === activeCycleId);
        const eligibilityStatus = String(
          record?.eligibility_status ??
            record?.eligible_status ??
            record?.eligibility ??
            "",
        )
          .trim()
          .toLowerCase()
          .replace(/[ _-]+/g, "");
        if (!belongsToActiveCycle) return;

        const masterId = historyReference(
          record?.employee_master_id ?? record?.employee_master_row_id,
        ).toLowerCase();
        const empId = String(
          record?.emp_id ?? record?.employee_id ?? record?.emp_code ?? "",
        )
          .trim()
          .toLowerCase();
        const eligible = ["eligible", "yes", "true", "1"].includes(
          eligibilityStatus,
        );
        const decision = {
          eligible,
          status: eligible
            ? "Eligible"
            : String(
                record?.eligibility_status ??
                  record?.eligible_status ??
                  record?.eligibility ??
                  "Not Eligible",
              ).trim() || "Not Eligible",
        };
        if (masterId) eligibilityByMasterId.set(masterId, decision);
        if (empId) eligibilityByEmployeeId.set(empId, decision);
        if (eligible)
          eligibleRecords.push({ masterId: masterId, empId: empId });
      });

      // Appraisal_Sheet is a generated snapshot. Editing Eligibility_List
      // must not change the visible sheet until the explicit Generate
      // Appraisal Sheet action reconciles the snapshot. Employee Master
      // Inactive status remains an immediate operational safety filter.
      const masterRowsForEligibility = employeeMasterRows;
      const masterByRowIdForEligibility = new Map(
        masterRowsForEligibility.map((master) => [
          String(master.ROWID ?? master.rowid ?? master.id ?? "")
            .trim()
            .toLowerCase(),
          master,
        ]),
      );
      const masterByEmpIdForEligibility = new Map(
        masterRowsForEligibility
          .map((master) => [
            String(master.emp_id ?? master.employee_id ?? "")
              .trim()
              .toLowerCase(),
            master,
          ])
          .filter(([empId]) => empId),
      );
      appraisalRows = appraisalRows
        .filter((row) => {
          const rowCycle = historyReference(
            row?.cycle_id ??
              row?.appraisal_cycle_id ??
              row?.appraisalCycleId ??
              row?.appraisal_cycle ??
              row?.appraisal_cycle_name,
          );
          const belongsToActiveCycle =
            rowCycle === activeCycleId ||
            (!!activeCycleName && rowCycle.toLowerCase() === activeCycleName);
          if (!belongsToActiveCycle) return false;

          const masterId = historyReference(
            row?.emp_master_row_id ?? row?.employee_master_id,
          ).toLowerCase();
          const empId = String(row?.emp_id ?? row?.employee_id ?? "")
            .trim()
            .toLowerCase();
          // Do not consult the live Eligibility_List decision here. Its
          // changes become effective on Appraisal_Sheet only after Generate
          // Appraisal Sheet. The generated row's own status is the snapshot.
          const master =
            (masterId && masterByRowIdForEligibility.get(masterId)) ||
            (empId && masterByEmpIdForEligibility.get(empId));
          if (!master) return false;
          const masterStatus = String(
            master.emp_status ?? master.status ?? "Active",
          )
            .trim()
            .toLowerCase();
          if (masterStatus !== "active") return false;

          // Reactivation alone must not reveal the old cycle sheet row.
          // Generate Appraisal Sheet explicitly sets the row back to Active.
          const sheetStatus = String(
            row.status ?? row.employee_status ?? "",
          )
            .trim()
            .toLowerCase();
          if (sheetStatus && sheetStatus !== "active") return false;

          return true;
        })
        .map((row) => {
          const masterId = historyReference(
            row?.emp_master_row_id ?? row?.employee_master_id,
          ).toLowerCase();
          const empId = String(row?.emp_id ?? row?.employee_id ?? "")
            .trim()
            .toLowerCase();
          const decision =
            (masterId && eligibilityByMasterId.get(masterId)) ||
            (empId && eligibilityByEmployeeId.get(empId));
          return {
            ...row,
            eligible_status:
              row.eligible_status || row.eligibility_status || "Eligible",
          };
        });

      // Delegation runs before Generate Appraisal Sheet. Eligible employees
      // without a sheet row yet are listed from Employee_Master (Tech-ED and
      // Comp Manager come from there; Generate copies them into the sheet).
      if (requestedView === "delegation") {
        const onSheet = new Set();
        appraisalRows.forEach(function (row) {
          const masterId = historyReference(
            row?.emp_master_row_id,
          ).toLowerCase();
          const empId = String(row?.emp_id || "")
            .trim()
            .toLowerCase();
          if (masterId) onSheet.add("row:" + masterId);
          if (empId) onSheet.add("emp:" + empId);
        });
        const masterForEligibility = employeeMasterRows;
        const masterByRowId = new Map(
          masterForEligibility.map(function (row) {
            return [
              String(row.ROWID || row.rowid || "")
                .trim()
                .toLowerCase(),
              row,
            ];
          }),
        );
        eligibleRecords.forEach(function (record) {
          const master =
            (record.masterId && masterByRowId.get(record.masterId)) ||
            masterForEligibility.find(function (row) {
              return (
                String(row.emp_id || "")
                  .trim()
                  .toLowerCase() === record.empId
              );
            });
          if (!master) return;
          const masterId = String(master.ROWID || master.rowid || "").trim();
          const empId = String(master.emp_id || "").trim();
          if (
            onSheet.has("row:" + masterId.toLowerCase()) ||
            onSheet.has("emp:" + empId.toLowerCase())
          )
            return;
          onSheet.add("row:" + masterId.toLowerCase());
          onSheet.add("emp:" + empId.toLowerCase());
          appraisalRows.push({
            emp_id: empId,
            emp_master_row_id: masterId,
            cycle_id: activeCycleId,
            eligible_status: "Eligible",
            status: "Active",
            sheet_generated: false,
          });
        });
      }
    } else {
      // No Active cycle means there is no current appraisal sheet to display.
      // Keep archived Appraisal_Sheet rows in storage for history/payroll, but
      // never leak them into the current grid between cycles.
      appraisalRows = [];
    }

    // Defensive de-duplication: one current sheet row per employee, even if
    // older data already contains duplicate records for the same active cycle.
    // Keep the newest record. Budget Master already resolves duplicate
    // Appraisal_Sheet employees this way; keeping the first row here made the
    // Appraisal Sheet and Tech-Ed budget roster disagree when a later duplicate
    // carried the current Tech-Ed assignment.
    const uniqueCurrentRows = new Map();
    const currentRowRank = (row) =>
      String(
        row?.MODIFIEDTIME || row?.CREATEDTIME || row?.ROWID || row?.rowid || "",
      );
    appraisalRows.forEach((row) => {
      const masterId = historyReference(
        row?.emp_master_row_id ?? row?.employee_master_id,
      ).toLowerCase();
      const empId = String(row?.emp_id ?? row?.employee_id ?? "")
        .trim()
        .toLowerCase();
      // Prefer the stable business employee ID: duplicate legacy rows can
      // carry different Employee_Master ROWIDs but still represent one person.
      const key = empId ? "emp:" + empId : masterId ? "master:" + masterId : "";
      if (!key) return;
      const existing = uniqueCurrentRows.get(key);
      if (
        !existing ||
        currentRowRank(row).localeCompare(currentRowRank(existing), undefined, {
          numeric: true,
        }) >= 0
      ) {
        uniqueCurrentRows.set(key, row);
      }
    });
    appraisalRows = [...uniqueCurrentRows.values()];
  }

  /* ==========================================================
     LOAD EMPLOYEE MASTER
     ========================================================== */

  const employeeMasterMap = buildEmployeeMasterMap(employeeMasterRows);

  // Join the current Appraisal_Sheet schema with Employee_Master so the
  // frontend receives one dynamic, consistent employee object.
  const mergedEmployees = mergeEmployeeMasterIntoAppraisal(
    appraisalRows,
    employeeMasterMap,
  );

  // Tech-Ed users only need their assigned employees. Filter the merged active
  // roster before historical/payroll enrichment so a small team does not pay
  // the CPU cost of enriching every HR employee. HR and other roles retain the
  // complete roster and the existing authorization filters below.
  const rosterUser = enforced ? a.user : currentUser;
  const rosterUserMasterRowId = currentUserMasterRowId(
    rosterUser,
    employeeMasterRows,
  );
  const employeesForEnrichment =
    enforced && a.role === "techEd"
      ? mergedEmployees.filter((employee) =>
          employeeBelongsToCurrentUser(
            employee,
            rosterUser,
            rosterUserMasterRowId,
          ),
        )
      : mergedEmployees;

  const historyDatastore = catalyst
    .initialize(req, { scope: "admin" })
    .datastore();
  let allEmployees = await enrichPreviousAppraisalValues(
    historyDatastore,
    employeesForEnrichment,
    employeeMasterMap,
    {
      // Pass the exact cycle selected by the Appraisal roster. Multiple
      // cycle types (Annual + Exceptional) may be Active at one location.
      cycleId: responseActiveCycle?.id || "",
      // A read of the Delegation screen must not create/update saved
      // Delegation rows. Only explicit Generate Delegation and assignment
      // save/approval actions may write this cycle's roster.
      saveDelegation: false,
      updatedBy: (a && a.user && a.user.email) || currentUser?.email_id || "",
      preloadedRows: {
        appraisalHistoryRows: allAppraisalRows,
        cycleRows,
        eligibilityRows: cycleEligibilityRows,
        // Reuse prefetched tables. If an optional prefetch failed, its key is
        // omitted so the enrichment helper performs its existing fallback read.
        ...prefetchedEnrichmentRows,
      },
      // A normal Appraisal Sheet GET must remain read-only and return the
      // already-computed payroll lookup values without waiting for schema
      // metadata and batch updates. Persisting those values belongs to an
      // explicit write/generation workflow, not opening or refreshing the grid.
      // The Delegation screen shows none of these derived values, so opening
      // it must not spend its request on the Appraisal_Sheet column lookup and
      // row-by-row write-back (up to ROSTER_WRITE_BUDGET_MS). Any other load of
      // the sheet roster still persists them exactly as before.
      persistLookups:
        requestedPage === 1 &&
        requestedView !== "appraisal" &&
        requestedView !== "delegation",
      view: requestedView,
      // Keep Delegation enrichment aligned with the cycle selected above,
      // rather than whichever Active cycle happens to be first in Data Store.
      cycleId:
        responseActiveCycle?.id ||
        params.cycleId ||
        params.appraisal_cycle_id ||
        "",
      writeDeadline: requestStartedAt + ROSTER_WRITE_BUDGET_MS,
    },
  );

  logRosterStage("employee enrichment complete", {
    employees: allEmployees.length,
  });

  // Eligibility alone must not make the Delegation screen look generated.
  // Show only employees with a persisted Delegation row for this active cycle;
  // the explicit Generate Delegation action creates those rows.
  if (requestedView === "delegation") {
    allEmployees = allEmployees.filter(
      (employee) => employee.delegation_saved === true,
    );
  }

  /* ==========================================================
     DOJ SOURCE
     
     Employees.joining_date is the source of truth.
     ========================================================== */

  allEmployees.forEach(function (employee) {
    employee.date_of_join =
      employee.Joining_date || employee.joining_date || "";
  });

  /* ==========================================================
     COUNTS
     ========================================================== */

  /* ==========================================================
     FILTER
     ========================================================== */

  /*
   * Scope by the signed-in user's access first.
   * HR sees all employees; non-HR users see only their assigned employees.
   * Counts must use this same scoped set so the dashboard reflects the
   * current user's visible Employee Master records, not the whole table.
   */
  // Enforced: access scope (Delegation of the Active cycle) + hidden columns
  // removed BEFORE counting / searching / paginating.
  // Signed-in user's Employee_Master ROWID: a Tech-ED sees the employees
  // whose Appraiser Tech-ED lookup points to this row.
  const myMasterRowId = rosterUserMasterRowId;

  const viewAsParam = String(params.viewAs || "")
    .trim()
    .toLowerCase();
  const roleKey = String(a.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  // Both a real Comp Manager login and an HR/Tech-Ed Comp Manager preview
  // use the same assignment-based roster rule. A preview keeps the backend
  // caller's scope; a real Comp Manager is matched to their Employee_Master row.
  const asCompMgr =
    enforced &&
    (roleKey === "compmgr" ||
      roleKey === "compmanager" ||
      (viewAsParam === "compmanager" && roleKey === "hr"));
  // HR previewing "View as Tech-ED": same idea as the Comp Manager preview, the
  // roster is narrowed to the employees whose Appraiser Tech-ED is the caller.
  const asTechEdPreview =
    enforced && viewAsParam === "teched" && roleKey === "hr";
  const myMasterRow =
    (employeeMasterRows || []).find(function (row) {
      return (
        String(row.ROWID || row.rowid || "").trim() ===
        String(myMasterRowId || "").trim()
      );
    }) || {};
  const myCompManagerAliases = [
    a.user && (a.user.empId || a.user.emp_id),
    myMasterRow.emp_id,
    myMasterRow.emp_name,
    myMasterRow.name,
    myMasterRow.email_id,
    myMasterRow.email,
    myMasterRowId,
  ]
    .map(function (value) {
      return String(value || "")
        .trim()
        .toLowerCase();
    })
    .filter(Boolean);
  function belongsToCompManager(employee) {
    const rawValue =
      employee.comp_manager ||
      employee.comp_manager_id ||
      employee.comp_manager_name ||
      employee.comp_manager_display ||
      "";
    const raw =
      rawValue && typeof rawValue === "object"
        ? String(
            rawValue.ROWID ||
              rawValue.rowid ||
              rawValue.emp_id ||
              rawValue.employee_id ||
              rawValue.id ||
              rawValue.value ||
              rawValue.name ||
              "",
          )
        : String(rawValue || "");
    if (!raw) return false;
    const parts = raw
      .toLowerCase()
      .split(/\s+-\s+/)
      .map(function (part) {
        return part.trim();
      });
    const master =
      employeeMasterMap.get(raw.toLowerCase()) ||
      employeeMasterMap.get(parts[0]) ||
      (parts[0] ? employeeMasterMap.get(parts[0].toLowerCase()) : null);
    if (master) {
      parts.push(
        String(master.emp_id || "").toLowerCase(),
        String(master.emp_name || master.name || "").toLowerCase(),
        String(master.ROWID || master.rowid || "").toLowerCase(),
      );
    }
    return parts.some(function (part) {
      return myCompManagerAliases.includes(part);
    });
  }

  const scopedEmployees = enforced
    ? allEmployees
        // Tech-Ed and Comp Manager rosters are resolved from current assignment
        // fields, not from stale Delegation rows or a partial access-scope list.
        .filter(function (employee) {
          if (approving.has(String(employee.emp_id || employee.empId || "").trim().toLowerCase())) return true;
          if (asCompMgr) return belongsToCompManager(employee);
          if (asTechEdPreview)
            return employeeBelongsToCurrentUser(
              employee,
              a.user,
              myMasterRowId,
            );

          if (a.scope && a.scope.all) return true;
          if (a.role === "techEd") {
            return employeeBelongsToCurrentUser(
              employee,
              a.user,
              myMasterRowId,
            );
          }
          return access.inScope(a, employee);
        })
        .map(function (employee) {
          return shapeEmployee(a, employee);
        })
    : hrUser
      ? allEmployees
      : allEmployees.filter(function (employee) {
          return employeeBelongsToCurrentUser(
            employee,
            currentUser,
            myMasterRowId,
          );
        });

  // Header location applies to the whole Employee Master/Eligibility roster,
  // including the summary counts, not only to the visible page rows.
  const locationValue = String(location || "")
    .trim()
    .toLowerCase();
  const locationScopedEmployees =
    locationValue && !["all", "all locations"].includes(locationValue)
      ? scopedEmployees.filter(function (employee) {
          if (a?.role === "locationHr") return access.inScope(a, employee);
          return (
            String(employee.location || employee.work_location || "")
              .trim()
              .toLowerCase() === locationValue
          );
        })
      : scopedEmployees;

  const scopedTotalCount = locationScopedEmployees.length;
  const scopedActiveCount = locationScopedEmployees.filter(function (employee) {
    return (
      String(employee.status || "")
        .trim()
        .toLowerCase() === "active"
    );
  }).length;
  const scopedInactiveCount = locationScopedEmployees.filter(
    function (employee) {
      return (
        String(employee.status || "")
          .trim()
          .toLowerCase() === "inactive"
      );
    },
  ).length;

  const filteredEmployees = filterEmployees(
    locationScopedEmployees,
    employeeMasterMap,
    search,
    status === "all" ? "" : status,
    eligibleParam === "all" ? "" : eligibleParam,
    view,
    location,
  );

  const userScopedEmployees = filteredEmployees;

  const filteredCount = userScopedEmployees.length;

  /* ==========================================================
     PAGINATION
     ========================================================== */

  const totalPages = filteredCount === 0 ? 1 : Math.ceil(filteredCount / limit);

  const safePage = Math.min(requestedPage, totalPages);

  const offset = (safePage - 1) * limit;

  const data = userScopedEmployees
    .slice(offset, offset + limit)
    .map(function (employee) {
      const normalized = normalizeEmployeeResponse(employee);
      return enforced ? shapeEmployee(a, normalized) : normalized;
    });

  /* ==========================================================
     RESPONSE
     ========================================================== */

  logRosterStage("response ready", {
    returnedRows: data.length,
    filteredRows: filteredCount,
  });
  return sendJson(res, 200, {
    success: true,

    data: data,

    pagination: {
      page: safePage,
      limit: limit,
      totalCount: filteredCount,
      totalPages: totalPages,
      returnedCount: data.length,
    },

    counts: {
      total: scopedTotalCount,
      active: scopedActiveCount,
      inactive: scopedInactiveCount,
    },

    activeCycle: responseActiveCycle,

    filters: {
      search: search,
      status: status || "all",
      eligible: eligibleParam || "all",
      view: view || "appraisal",
    },
  });
}

/* ============================================================
   CREATE / IMPORT EMPLOYEES
   ============================================================ */

async function createEmployees(req, res) {
  // Bulk upsert of Appraisal_Sheet rows: HR only. Authorized here, then
  // written with the admin scope, so Data Store roles need no table access.
  access.guard(req.access, function () {
    access.requireScreen(req.access, "employeeMaster", "edit");
  });
  const datastore = catalyst.initialize(req, { scope: "admin" }).datastore();

  const body = req.body || {};

  const incoming = Array.isArray(body.employees)
    ? body.employees
    : Array.isArray(body)
      ? body
      : [body];

  if (!incoming.length) {
    return sendJson(res, 400, {
      success: false,
      message: "No employee records were provided.",
    });
  }

  const table = datastore.table(EMPLOYEES_TABLE_ID);
  const masterTable = datastore.table(EMPLOYEE_MASTER_TABLE_ID);

  // Read every row, page by page: getAllRows() returned only the first 200,
  // so an employee further down looked new and was inserted a second time.
  const [existingRows, masterRows, currentCycleId] = await Promise.all([
    readAllDataStoreRows(table),
    readAllDataStoreRows(masterTable),
    activeCycleRowId(datastore),
  ]);
  const masterByEmpId = new Map();
  (masterRows || []).forEach(function (row) {
    const key = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    const rowId = row.ROWID || row.rowid;
    if (key && rowId) masterByEmpId.set(key, String(rowId));
  });

  const existingByEmpId = new Map();

  // An employee has a sheet row per cycle (and one without a cycle from the
  // Employee Master import): update the Active cycle's row when there is one,
  // otherwise the last row, as before.
  (existingRows || []).forEach(function (row) {
    const key = String(row.emp_id || "")
      .trim()
      .toLowerCase();

    if (!key) return;
    const kept = existingByEmpId.get(key);
    const keptIsActive =
      Boolean(currentCycleId) &&
      kept &&
      String(kept.cycle_id || "").trim() === currentCycleId;
    if (!keptIsActive) existingByEmpId.set(key, row);
  });

  const rowsToInsert = [];
  const rowsToUpdate = [];
  const skipped = [];

  incoming.forEach(function (item) {
    const record = item || {};

    const empId = String(record.emp_id || record.empId || "").trim();

    if (!empId) {
      skipped.push({
        emp_id: "",
        reason: "emp_id is missing.",
      });

      return;
    }

    const data = pickAllowedFields(record);
    const masterRowId = masterByEmpId.get(empId.toLowerCase());
    if (masterRowId) data.emp_master_row_id = masterRowId;

    if (data.status !== undefined) {
      const normalizedStatus = normalizeStatus(data.status);

      if (normalizedStatus) {
        data.status = normalizedStatus;
      }
    }

    const existing = existingByEmpId.get(empId.toLowerCase());

    if (existing) {
      const rowId = existing.ROWID || existing.rowid;

      if (!rowId) {
        skipped.push({
          emp_id: empId,
          reason: "Existing row has no ROWID.",
        });

        return;
      }

      rowsToUpdate.push({
        ROWID: rowId,
        ...data,
      });

      return;
    }

    rowsToInsert.push({
      emp_id: empId,
      status: data.status || "Active",
      ...data,
    });
  });

  /* ==========================================================
     ACCESS (checked before anything is written)
     - only appraisal input columns of existing employees
       → importAppraisal + appraisalSheet edit + rows in scope
         + every column editable;
     - roster / master columns or new employees → employeeMaster edit.
     ========================================================== */

  const a = req.access;
  const touchedColumns = new Set();
  const touchedEmpIds = [];

  incoming.forEach(function (item) {
    const record = item || {};
    const empId = String(record.emp_id || record.empId || "").trim();
    if (!empId) return;
    touchedEmpIds.push(empId);
    Object.keys(pickAllowedFields(record)).forEach(function (column) {
      touchedColumns.add(column);
    });
  });

  const columns = Array.from(touchedColumns);
  const masterImport = rowsToInsert.length > 0 || columns.some(isMasterColumn);

  const importOwned = await techEdOwnedEmpIds(datastore, a);
  access.guard(a, function () {
    if (masterImport) {
      access.requireScreen(a, "employeeMaster", "edit");
      if (a.role === "locationHr") requireInScope(a, touchedEmpIds, importOwned);
      return;
    }
    access.requireAction(a, "importAppraisal");
    access.requireScreen(a, "appraisalSheet", "edit");
    requireInScope(a, touchedEmpIds, importOwned);
    requireEditableColumns(a, columns);
  });

  let insertedRows = [];

  if (rowsToInsert.length) {
    insertedRows = await table.insertRows(rowsToInsert);
  }

  let updatedRows = [];

  if (rowsToUpdate.length) {
    updatedRows = await table.updateRows(rowsToUpdate);
  }

  if (
    rowsToInsert.length ||
    columns.some(function (column) {
      return HIERARCHY_COLUMNS.has(column);
    })
  ) {
    await bumpAccessVersion(req, a, "employeesapi import changed the roster");
  }

  return sendJson(res, 200, {
    success: true,

    message:
      "Employee import completed. " +
      rowsToInsert.length +
      " created, " +
      rowsToUpdate.length +
      " updated.",

    data: {
      created: rowsToInsert.length,

      updated: rowsToUpdate.length,

      skipped: skipped.length,

      skippedRecords: skipped,

      insertedRows: insertedRows,

      updatedRows: updatedRows,
    },
  });
}

/* ============================================================
   UPDATE EMPLOYEE
   ============================================================ */

async function updateEmployee(req, res) {
  // Authorized below with req.access; the admin scope does the write, so
  // Data Store roles need no direct table access.
  const datastore = catalyst.initialize(req, { scope: "admin" }).datastore();
  const body = req.body || {};

  const empId = String(body.emp_id || body.empId || "").trim();
  if (!empId) {
    return sendJson(res, 400, {
      success: false,
      message: "emp_id is required.",
    });
  }

  const a = req.access;
  const changedColumns = Object.keys(pickAllowedFields(body));

  // Delegation assignments are changed only from the Delegation screen.
  // Screen-level edit permission is the authorization source here. Requiring
  // the separate delegateApprove action as well caused HR saves to fail when
  // the action matrix was not seeded or had a stale value.
  const isDelegationAssignmentChange =
    changedColumns.length > 0 &&
    changedColumns.every(function (column) {
      return column === "comp_manager" || column === "appraiser_tech_ed";
    });

  const adminApp = catalyst.initialize(req, { scope: "admin" });
  const editOwned = await techEdOwnedEmpIds(datastore, a, [empId], adminApp);
  access.guard(a, function () {
    if (isDelegationAssignmentChange) {
      // HR administrators manage delegation for the whole organization. Their
      // authorization must not depend on employee hierarchy scope or a stale
      // per-screen matrix entry. Non-HR users still need delegation edit access
      // and must remain within their assigned employee scope.
      // Only HR changes an assignment directly. Everyone else raises a
      // Delegation request, which HR approves (accessapi). A direct change
      // would also move salary visibility to whoever is named.
      if (a.role !== "hr" && a.role !== "locationHr") {
        throw new access.HttpError(
          403,
          "Only HR can change Delegation directly. Raise a Delegation request instead.",
        );
      }
      // Location HR may perform the same delegation update, but only for an
      // employee in the location assigned to that Location HR account.
      if (a.role === "locationHr") requireInScope(a, [empId]);
    } else {
      requireAnyScreen(a, EDIT_SCREENS, "edit");
      requireEditableColumns(a, changedColumns);
      requireInScope(a, [empId], editOwned);
    }
  });

  const appraisalTable = datastore.table(EMPLOYEES_TABLE_ID);
  const masterTable = datastore.table(EMPLOYEE_MASTER_TABLE_ID);

  // Only this employee's rows are needed. getAllRows() returned just the first
  // 200 rows of each table, so any employee further down was "not found".
  // A ZCQL query returns this employee's rows; when it can't be used, or finds
  // nothing, the whole table is read page by page. A Tech-ED change resolves
  // the new Tech-ED against all of Employee_Master.
  const empIdKey = empId.toLowerCase();
  const isEmployee = function (row) {
    return (
      String(row.emp_id || "")
        .trim()
        .toLowerCase() === empIdKey
    );
  };
  const readOwnRows = async function (tableName, table) {
    const rows = await zcqlRowsByEmpId(adminApp, tableName, empId);
    if (rows && rows.some(isEmployee)) return rows;
    return readAllDataStoreRows(table);
  };
  const [appraisalRows, masterRows, currentCycle] = await Promise.all([
    readOwnRows("Appraisal_Sheet", appraisalTable),
    changedColumns.includes("appraiser_tech_ed")
      ? readAllDataStoreRows(masterTable)
      : readOwnRows("Employee_Master", masterTable),
    // Resolve the cycle selected by the Appraisal Sheet, including location.
    activeCycleRecord(
      adminApp.datastore(),
      body.cycle_id || body.appraisal_cycle_id || body.appraisal_year,
      body.location,
    ),
  ]);
  const selectedCycleStatus = String(
    currentCycle?.status ??
      currentCycle?.cycle_status ??
      currentCycle?.appraisal_status ??
      "",
  )
    .trim()
    .toLowerCase();
  // Closed cycle: read-only for everyone, HR included (HR reopens it in Appraisal Cycle Master).
  if (selectedCycleStatus === "closed") {
    throw new access.HttpError(
      403,
      "This appraisal cycle is Closed and read-only. Reopen it in Appraisal Cycle Master to make changes.",
    );
  }
  // "Close For Tech-ED" (latest mark in the cycle remarks): Tech-ED and Comp Manager are read-only; HR can still edit.
  if (selectedCycleStatus === "active" && !["hr", "locationHr"].includes(a?.role)) {
    const cycleRemarks = String(currentCycle?.remarks ?? "");
    if (
      cycleRemarks.lastIndexOf("Tech-ED close:") >
      cycleRemarks.lastIndexOf("Tech-ED reopen:")
    ) {
      throw new access.HttpError(
        403,
        "This cycle is closed for Tech-ED and Comp Manager. Only HR can edit until it is reopened for correction.",
      );
    }
  }
  if (
    selectedCycleStatus === "archived" ||
    ["true", "1", "yes"].includes(
      String(currentCycle?.archived ?? "")
        .trim()
        .toLowerCase(),
    ) ||
    ["true", "1", "yes"].includes(
      String(currentCycle?.hidden ?? "")
        .trim()
        .toLowerCase(),
    )
  ) {
    throw new access.HttpError(
      409,
      "Archived appraisal cycles cannot be edited.",
    );
  }
  const currentCycleId = currentCycle
    ? String(
        currentCycle.ROWID ??
          currentCycle.rowid ??
          currentCycle.id ??
          currentCycle.ID ??
          "",
      ).trim()
    : "";
  const currentCycleName = String(
    currentCycle?.cycle_name ??
      currentCycle?.cycleName ??
      currentCycle?.name ??
      currentCycle?.appraisal_year ??
      "",
  ).trim();
  const currentCycleLocation = String(
    currentCycle?.location ??
      currentCycle?.cycle_location ??
      currentCycle?.cycleLocation ??
      body.location ??
      "",
  )
    .trim()
    .toLowerCase();
  // Generated Appraisal_Sheet rows have existed with more than one
  // cycle identifier shape: Catalyst ROWID, the cycle's logical id, or a
  // cycle-name alias. Match every identifier exposed by the selected cycle,
  // not only ROWID, so a valid row is not rejected when those IDs differ.
  const cycleAliases = new Set(
    [
      currentCycle?.ROWID,
      currentCycle?.rowid,
      currentCycle?.id,
      currentCycle?.ID,
      currentCycle?.cycle_id,
      currentCycle?.appraisal_cycle_id,
      currentCycle?.cycleId,
      currentCycle?.appraisalCycleId,
      currentCycle?.appraisal_id,
      currentCycle?.appraisalId,
      currentCycle?.cycle_master_id,
      currentCycle?.appraisal_cycle_master_id,
      currentCycleName,
      currentCycle?.cycle_name,
      currentCycle?.cycleName,
      currentCycle?.appraisal_year,
      currentCycle?.appraisalYear,
    ]
      .map(historyReference)
      .filter(Boolean)
      .map(function (value) {
        return value.trim().toLowerCase();
      }),
  );
  if (currentCycleLocation && currentCycleName) {
    cycleAliases.add(
      (currentCycleLocation + " - " + currentCycleName).toLowerCase(),
    );
  }
  const employeeSheetRows = (appraisalRows || []).filter(function (row) {
    return (
      String(row.emp_id || row.employee_id || row.empId || "")
        .trim()
        .toLowerCase() === empId.toLowerCase()
    );
  });
  // A generated row can carry more than one legacy/current cycle reference.
  // Do not stop at the first non-empty field: it may be an obsolete alias while
  // a later appraisal_cycle_id (or appraisal_id) correctly identifies this cycle.
  const rowCycleReferences = function (row) {
    return [
      row.cycle_id,
      row.appraisal_cycle_id,
      row.appraisalCycleId,
      row.appraisal_cycle_name,
      row.appraisalCycleName,
      row.cycle_name,
      row.appraisal_cycle,
      row.appraisal_year,
      row.appraisal_id,
      row.appraisalId,
      row.cycle_master_id,
      row.appraisal_cycle_master_id,
    ]
      .map(historyReference)
      .filter(Boolean)
      .map(function (value) {
        return value.toLowerCase();
      });
  };
  const requestedAppraisalRowId = String(
    body.appraisal_row_id || body.appraisalRowId || "",
  ).trim();
  const rowIdOf = (row) =>
    String(row?.ROWID ?? row?.rowid ?? row?.id ?? "").trim();
  const requestedRow = requestedAppraisalRowId
    ? employeeSheetRows.find(
        (row) => rowIdOf(row) === requestedAppraisalRowId,
      ) || null
    : null;
  const requestedRowReferences = requestedRow
    ? rowCycleReferences(requestedRow)
    : [];
  const requestedRowMatchesCycle =
    !!requestedRow &&
    (requestedRowReferences.length === 0 ||
      requestedRowReferences.some((reference) => cycleAliases.has(reference)));

  // When the grid supplies a ROWID, never silently fall back to another row
  // for the same employee. A stale/mismatched ID must fail safely so an edit
  // cannot be written to a different cycle's Appraisal_Sheet record.
  if (requestedAppraisalRowId && !requestedRow) {
    return sendJson(res, 404, {
      success: false,
      message:
        "Appraisal Sheet row " +
        requestedAppraisalRowId +
        " for " +
        empId +
        " was not found. Reload the Appraisal Sheet and try again.",
    });
  }
  if (
    requestedAppraisalRowId &&
    requestedRowReferences.length > 0 &&
    !requestedRowMatchesCycle
  ) {
    return sendJson(res, 409, {
      success: false,
      message:
        "Appraisal Sheet row " +
        requestedAppraisalRowId +
        " does not belong to the Active appraisal cycle. Reload the Appraisal Sheet and try again.",
    });
  }

  const exactCycleRows = employeeSheetRows.filter(function (row) {
    return rowCycleReferences(row).some(function (reference) {
      return cycleAliases.has(reference);
    });
  });
  // The budget roster also keeps the last Appraisal_Sheet row per employee
  // when duplicate rows exist. Use the latest matching row here as well.
  const latestRow = function (rows) {
    return (
      rows
        .slice()
        .sort(function (left, right) {
          const leftTime =
            Date.parse(String(left.MODIFIEDTIME || left.CREATEDTIME || "")) ||
            0;
          const rightTime =
            Date.parse(String(right.MODIFIEDTIME || right.CREATEDTIME || "")) ||
            0;
          if (leftTime !== rightTime) return leftTime - rightTime;
          const leftId = String(left.ROWID || left.rowid || "");
          const rightId = String(right.ROWID || right.rowid || "");
          const leftNumber = Number(leftId);
          const rightNumber = Number(rightId);
          if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber))
            return leftNumber - rightNumber;
          return leftId.localeCompare(rightId);
        })
        .slice(-1)[0] || null
    );
  };
  // An employee can have two rows in one cycle: the generated Eligible row the
  // sheet shows, and an older blank row moved into the cycle by a data repair.
  // Always write to the Eligible row(s) when there are any.
  const preferEligible = function (rows) {
    const eligible = rows.filter(function (row) {
      return (
        String(row.eligible_status ?? row.eligibleStatus ?? "")
          .trim()
          .toLowerCase() === "eligible"
      );
    });
    return eligible.length ? eligible : rows;
  };
  // Prefer the exact row ID returned to the grid, while validating employee and cycle.
  let appraisalRow = requestedAppraisalRowId
    ? requestedRow
    : latestRow(preferEligible(exactCycleRows));

  // Older generated Appraisal_Sheet rows may have an empty cycle_id. When an
  // employee has rows for several cycles, do not reject the current row just
  // because the employee has more than one row: use the selected cycle's
  // location to identify the single untagged row. Rows with a non-empty,
  // different cycle reference are never treated as the current cycle.
  if (!appraisalRow && exactCycleRows.length === 0) {
    const untaggedRows = employeeSheetRows.filter(function (row) {
      return rowCycleReferences(row).length === 0;
    });
    if (currentCycleLocation) {
      const locationCandidates = untaggedRows.filter(function (row) {
        const rowLocation = String(row.location ?? row.work_location ?? "")
          .trim()
          .toLowerCase();
        return rowLocation === currentCycleLocation;
      });
      if (locationCandidates.length === 1) {
        appraisalRow = locationCandidates[0];
      }
    }
    // If there is no location on the cycle row, retain the original strict
    // single-row fallback. Never guess between multiple untagged records.
    if (
      !appraisalRow &&
      untaggedRows.length === 1 &&
      employeeSheetRows.length === 1
    ) {
      const rowLocation = String(
        untaggedRows[0].location ?? untaggedRows[0].work_location ?? "",
      )
        .trim()
        .toLowerCase();
      if (
        !currentCycleLocation ||
        !rowLocation ||
        rowLocation === currentCycleLocation
      ) {
        appraisalRow = untaggedRows[0];
      }
    }
  }
  // Each location has its own Active cycle. The sheet may send another
  // location's cycle (after a header switch, or with "All Locations"), so an
  // employee in the Canada cycle was "not found" in the India one. Use the
  // employee's row in an Active cycle: the row the grid sent if it is in one,
  // otherwise their Eligible row, when all their Active-cycle rows are in
  // one cycle (never guess between two locations).
  if (!appraisalRow && employeeSheetRows.length) {
    const activeIds = await activeCycleRowIds(adminApp.datastore());
    const cycleOf = function (row) {
      return String(row.cycle_id ?? row.appraisal_cycle_id ?? "").trim();
    };
    if (requestedRow && activeIds.has(cycleOf(requestedRow))) {
      appraisalRow = requestedRow;
    } else {
      const inActive = employeeSheetRows.filter(function (row) {
        return activeIds.has(cycleOf(row));
      });
      const cycles = new Set(inActive.map(cycleOf));
      if (cycles.size === 1) appraisalRow = latestRow(preferEligible(inActive));
    }
  }
  const masterRow = (masterRows || []).find(function (row) {
    return (
      String(row.emp_id || "")
        .trim()
        .toLowerCase() === empId.toLowerCase()
    );
  });

  // Before Generate Appraisal Sheet, Delegation (Tech-ED / Comp Manager) is
  // saved on Employee_Master; Generate copies it into the sheet.
  const beforeGenerate =
    !appraisalRow && isDelegationAssignmentChange && !!masterRow;
  if (!appraisalRow && !beforeGenerate) {
    return sendJson(res, currentCycleId ? 404 : 409, {
      success: false,
      message: currentCycleId
        ? "Appraisal record " +
          empId +
          " not found in the Active appraisal cycle."
        : "There is no Active appraisal cycle, so " +
          empId +
          " cannot be saved.",
    });
  }
  if (!masterRow) {
    return sendJson(res, 404, {
      success: false,
      message: "Employee Master record " + empId + " not found.",
    });
  }

  // Two people editing the same cell: the browser sends the value it showed
  // before the edit (body.expected). If the stored value has changed since,
  // someone else saved first - refuse instead of silently overwriting them.
  const conflicts = appraisalRow
    ? findSaveConflicts(appraisalRow, body.expected, changedColumns)
    : [];
  if (conflicts.length) {
    return sendJson(res, 409, {
      success: false,
      conflict: true,
      message:
        conflicts
          .map(function (c) {
            return (
              (CONFLICT_LABELS[c.column] || c.column) +
              " was changed by someone else to " +
              (c.current === "" ? "(empty)" : c.current) +
              " after you loaded it."
            );
          })
          .join(" ") + " Your change was not saved.",
      conflicts: conflicts,
    });
  }

  const masterFieldMap = {
    name: "emp_name",
    designation: "designation",
    reporting_manager: "repo_manager",
    appraiser_tech_ed: "appraiser_tech_ed",
    department: "department",
    wissen_experience: "wissen_experience",
    total_experience: "total_experience",
    joining_date: "date_of_join",
  };

  // Every other editable field is an Appraisal_Sheet column of the same name
  // (the names GET reads back). Payroll-style names such as base_pay do not
  // exist on Appraisal_Sheet.
  const appraisalFieldMap = {};
  ALLOWED_FIELDS.forEach(function (field) {
    if (field !== "status" && !masterFieldMap[field])
      appraisalFieldMap[field] = field;
  });

  const masterUpdate = { ROWID: masterRow.ROWID };
  const appraisalUpdate = { ROWID: appraisalRow ? appraisalRow.ROWID : "" };
  // Backfill the active cycle reference on legacy rows during the first
  // successful edit. This keeps subsequent saves deterministic and avoids
  // requiring a separate migration or adding a Data Store column.
  if (
    appraisalRow &&
    rowCycleReferences(appraisalRow).length === 0 &&
    currentCycleId
  ) {
    appraisalUpdate.cycle_id = currentCycleId;
  }

  changedColumns.forEach(function (column) {
    const value = body[column];

    if (column === "status") {
      const normalizedStatus = normalizeStatus(value);
      if (!normalizedStatus) {
        throw new access.HttpError(
          400,
          'status must be either "Active" or "Inactive".',
        );
      }
      masterUpdate.emp_status = normalizedStatus;
      return;
    }

    if (column === "comp_manager" && !appraisalRow) {
      masterUpdate.comp_manager = value;
      return;
    }

    const masterColumn = masterFieldMap[column];
    if (masterColumn) {
      masterUpdate[masterColumn] = normalizeNumericEditValue(column, value);
      // Appraisal_Sheet.appraiser_tech_ed is a lookup to Employee_Master;
      // keep the generated sheet row on the same Tech-ED.
      if (column === "appraiser_tech_ed" && appraisalRow) {
        const techEdRowId = masterRowIdFor(value, masterRows);
        if (!techEdRowId && String(value || "").trim()) {
          throw new access.HttpError(
            422,
            "Tech-ED " + value + " was not found in Employee Master.",
          );
        }
        appraisalUpdate.appraiser_tech_ed = techEdRowId || null;
      }
      return;
    }

    const appraisalColumn = appraisalFieldMap[column];
    if (appraisalColumn) {
      appraisalUpdate[appraisalColumn] = normalizeNumericEditValue(
        column,
        value,
      );
    }
  });

  const masterChanged = Object.keys(masterUpdate).length > 1;
  const appraisalChanged = Object.keys(appraisalUpdate).length > 1;

  if (!masterChanged && !appraisalChanged) {
    return sendJson(res, 400, {
      success: false,
      message: "No fields from the current Data Store schema can be updated.",
    });
  }

  let updatedMaster = masterRow;
  let updatedAppraisal = appraisalRow;

  if (masterChanged) {
    updatedMaster = await masterTable.updateRow(masterUpdate);
  }

  if (appraisalChanged) {
    updatedAppraisal = await appraisalTable.updateRow(appraisalUpdate);
  }

  const merged = mergeEmployeeMasterIntoAppraisal(
    [
      updatedAppraisal || {
        emp_id: empId,
        emp_master_row_id: String(masterRow.ROWID || ""),
        eligible_status: "Eligible",
        sheet_generated: false,
      },
    ],
    new Map([[empId.toLowerCase(), updatedMaster]]),
  )[0];

  if (
    changedColumns.some(function (column) {
      return HIERARCHY_COLUMNS.has(column) || column === "status";
    })
  ) {
    await bumpAccessVersion(
      req,
      a,
      "Employee hierarchy/status changed: " + empId,
    );
  }

  return sendJson(res, 200, {
    success: true,
    message: "Employee updated successfully.",
    data: a && a.enforced ? shapeEmployee(a, merged) : merged,
  });
}

/* ============================================================
   GET
   ============================================================ */

app.get("/", async function (req, res) {
  try {
    await getEmployees(req, res);
  } catch (error) {
    if (error instanceof access.HttpError) return sendAccessError(res, error);

    console.error("employeesapi GET ERROR:", error);

    return sendJson(res, 500, {
      success: false,
      message:
        error && error.message ? error.message : "Internal server error.",
    });
  }
});

/* ============================================================
   POST
   ============================================================ */

app.post("/", async function (req, res) {
  try {
    await createEmployees(req, res);
  } catch (error) {
    if (error instanceof access.HttpError) return sendAccessError(res, error);

    console.error("employeesapi POST ERROR:", error);

    return sendJson(res, 500, {
      success: false,
      message:
        error && error.message ? error.message : "Internal server error.",
    });
  }
});

/* ============================================================
   PUT
   ============================================================ */

app.put("/", async function (req, res) {
  try {
    await updateEmployee(req, res);
  } catch (error) {
    if (error instanceof access.HttpError) return sendAccessError(res, error);

    console.error("employeesapi PUT ERROR:", error);

    return sendJson(res, 500, {
      success: false,
      message:
        error && error.message ? error.message : "Internal server error.",
    });
  }
});

/* ============================================================
   PATCH
   ============================================================ */

app.patch("/", async function (req, res) {
  try {
    await updateEmployee(req, res);
  } catch (error) {
    if (error instanceof access.HttpError) return sendAccessError(res, error);

    console.error("employeesapi PATCH ERROR:", error);

    return sendJson(res, 500, {
      success: false,
      message:
        error && error.message ? error.message : "Internal server error.",
    });
  }
});

/* ============================================================
   METHOD NOT ALLOWED
   ============================================================ */

app.use(function (req, res) {
  return sendJson(res, 405, {
    success: false,
    message: "Method " + req.method + " not allowed.",
  });
});

/* ============================================================
   CATALYST ADVANCED I/O ENTRY
   ============================================================ */

module.exports = function (req, res) {
  app(req, res);
};