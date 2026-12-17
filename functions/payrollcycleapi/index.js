// Every Data Store error says which query or table failed (Catalyst's message does not).
(function nameFailingTable() {
  const wrap = (proto, method, describe) => {
    const original = proto && proto[method];
    if (typeof original !== "function") return;
    proto[method] = async function (...args) {
      try {
        return await original.apply(this, args);
      } catch (error) {
        const where = describe(this, args);
        console.error("Data Store failure:", where, error && error.message);
        if (error && !String(error.message).includes(" [at ")) error.message += " [at " + where + "]";
        throw error;
      }
    };
  };
  try {
    const { ZCQL } = require("zcatalyst-sdk-node/lib/zcql/zcql");
    wrap(ZCQL.prototype, "executeZCQLQuery", (_, args) => "query: " + String(args[0]).slice(0, 120));
    const { Table } = require("zcatalyst-sdk-node/lib/datastore/table");
    ["getPagedRows", "getAllRows", "getRow", "insertRow", "updateRow", "getAllColumns"].forEach((method) =>
      wrap(Table.prototype, method, (table) => "table " + table.identifier + " " + method));
  } catch (error) {
    console.warn("Table naming not available:", error.message);
  }
})();

// "use strict";

// /* ACCESS CONTROL: ./accessCore.js is a byte-for-byte copy of
//    functions/accessapi/accessCore.js and MUST stay identical to it
//    (every Catalyst function deploys separately). Edit the accessapi copy,
//    then copy it here. See docs/ACCESS_SPEC.md. */

// const catalyst = require("zcatalyst-sdk-node");
// const access = require("./accessCore");

// /* CORS: Catalyst adds the CORS headers itself for the Authorized Domains
//    (Authentication > Authorized Domains). Do not set them here: two
//    Access-Control-Allow-Origin headers make the browser reject the response
//    ("Failed to fetch"). */

// const TABLES = {
//   employees: "74008000000039094",
//   employeeMaster: "74008000000035727",
//   payroll: "74008000000035326",
//   cycles: "74008000000034190",
//   audit: "74008000000034940",
//   feedback: "74008000000022041",
//   eligibility: "74008000000057046",
//   locations: "74008000000022481",
//   delegation: "74008000000036124",
//   previousDelegation: "74008000000096255",
//   // LastEdit_MyNotes: Tech-Ed "My notes" (Dashboard + Detailed Screen) and the
//   // Appraisal Sheet "Last Edited" marker (one employee, or a whole bulk edit).
//   lastEditNotes: "74008000000495355",
//   // Catalyst Console > Data Store > Error_Screen > Table ID. Errors shown on HR Operations > Error Screen.
//   errorScreen: "74008000000668445",
//   // Catalyst Console > Data Store > Exceptional_Appraisal_Requests > Table ID.
//   exceptionalRequests: "74008000000663238", // Exceptional request workflow.
//   exceptionalAppraisalSheet: "74008000000658549", // Catalyst Console > Data Store > Exceptional_Appraisal_Sheet > Table ID.
//   exceptionalBonusDetails: "74008000000658951", // Catalyst Console > Data Store > Bonus_Details > Table ID.

// };
// const PAGE_SIZE = 200;

// /* ---------- Appraisal cycles ---------- */
// const CYCLE_TYPES = ["Annual", "Mid-Year", "Exceptional", "New Joiner"];
// const CYCLE_PROCESSES = ["Annual", "Exceptional", "None"];
// // Default process when a cycle has none stored (same defaults as HR Config).
// const DEFAULT_CYCLE_PROCESS = {
//   Annual: "Annual",
//   "Mid-Year": "Annual",
//   Exceptional: "Exceptional",
//   "New Joiner": "None",
// };
// // Status moves HR may make: activate, close, reopen.
// const CYCLE_MOVES = {
//   Upcoming: ["Active"],
//   Active: ["Closed"],
//   Closed: ["Active"],
// };
// // Optional Appraisal_Cycle_Master columns. Values are saved only when the
// // column exists, so the function works before and after they are added.
// const OPTIONAL_CYCLE_COLUMNS = [
//   "cycle_type",
//   "process",
//   "effective_date",
//   "cancel_reason",
//   "location",
// ];
// const BUSINESS_TZ = "Asia/Kolkata";

// // A cycle belongs to one Location Master location, or to every location
// // ("All"). Cycles saved before locations existed have no value and count as All.
// const ALL_LOCATIONS = "All";
// // Location Master -> Display Format (same list as the Zoho Creator currency field). Stored as the sample text.
// const DEFAULT_CURRENCY_FORMAT = "Default";
// const CURRENCY_DISPLAY_FORMATS = [
//   "Default",
//   "1,234,567.89",
//   "12,34,567.89",
//   "1 234 567,89",
//   "1.234.567,89",
// ];
// const normalizedLocationValue = (value) =>
//   String(value || "")
//     .trim()
//     .toLowerCase();
// const cycleLocationKey = (cycle) => {
//   const value = String((cycle && cycle.location) || "").trim();
//   return !value ||
//     value.toLowerCase() === ALL_LOCATIONS.toLowerCase() ||
//     value.toLowerCase() === "all locations"
//     ? ""
//     : value.toLowerCase();
// };
// const rawEmployeeLocation = (master) => {
//   const value =
//     master &&
//     (master.location ||
//       master.work_location ||
//       master.location_name ||
//       master.office_location ||
//       master.base_location ||
//       master.system_location ||
//       master.emp_location ||
//       master.location_code ||
//       master.location_id);
//   const keys = [
//     "location_name",
//     "name",
//     "location_code",
//     "code",
//     "ROWID",
//     "rowid",
//     "id",
//     "value",
//     "display_value",
//   ];
//   if (value && typeof value === "object") {
//     for (const key of keys)
//       if (
//         value[key] !== undefined &&
//         value[key] !== null &&
//         String(value[key]).trim()
//       )
//         return String(value[key]).trim();
//     return "";
//   }
//   return String(value || "").trim();
// };
// const employeeLocationKey = (master) =>
//   rawEmployeeLocation(master).toLowerCase();
// const employeeLocationName = (master, locations = []) => {
//   const raw = rawEmployeeLocation(master);
//   if (!raw) return "";
//   const key = raw.toLowerCase();
//   const match = locations.find((item) =>
//     [
//       item.location_name,
//       item.name,
//       item.location_code,
//       item.code,
//       item.ROWID,
//       item.rowid,
//     ].some(
//       (value) =>
//         String(value || "")
//           .trim()
//           .toLowerCase() === key,
//     ),
//   );
//   return String(match?.location_name || match?.name || raw).trim();
// };
// const locationAliases = (value, locations = []) => {
//   const key = normalizedLocationValue(value);
//   const match = locations.find((location) =>
//     [
//       location.location_name,
//       location.name,
//       location.location_code,
//       location.code,
//       location.ROWID,
//       location.rowid,
//     ].some((candidate) => normalizedLocationValue(candidate) === key),
//   );
//   return new Set(
//     [
//       key,
//       normalizedLocationValue(match?.location_name || match?.name),
//       normalizedLocationValue(match?.location_code || match?.code),
//     ].filter(Boolean),
//   );
// };
// // True when the employee belongs to the cycle's location (always true for an All cycle).
// const inCycleLocation = (cycle, master, locations = []) => {
//   const key = cycleLocationKey(cycle);
//   return (
//     !key || locationAliases(key, locations).has(employeeLocationKey(master))
//   );
// };

// function lookupReferenceValues(value) {
//   if (value === null || value === undefined || value === "") return [];
//   if (typeof value !== "object") return [String(value).trim()].filter(Boolean);
//   const keys = [
//     "ROWID",
//     "rowid",
//     "id",
//     "ID",
//     "value",
//     "display_value",
//     "displayValue",
//     "name",
//     "emp_id",
//     "employee_id",
//     "emp_code",
//     "employee_code",
//     "emp_master_row_id",
//     "employee_master_row_id",
//     "employee_master_rowid",
//     "cycle_id",
//     "appraisal_cycle_id",
//     "cycle_name",
//     "appraisal_cycle_name",
//     "appraisal_year",
//   ];
//   const values = Object.entries(value)
//     .filter(([key]) =>
//       keys.some((candidate) => candidate.toLowerCase() === key.toLowerCase()),
//     )
//     .map(([, item]) => item)
//     .filter(
//       (item) => item !== null && item !== undefined && typeof item !== "object",
//     )
//     .map((item) => String(item).trim())
//     .filter(Boolean);
//   return [...new Set(values)];
// }

// // Normalize Catalyst lookup/reference columns consistently across eligibility
// // reads and writes. Keep this at module scope because multiple handlers use it.
// function referenceId(value) {
//   return lookupReferenceValues(value)[0] || String(value || "").trim();
// }

// function sheetFieldValues(sheet, ...names) {
//   const keys = Object.keys(sheet || {});
//   return names.flatMap((name) => {
//     const actual = keys.find(
//       (key) => key.toLowerCase() === String(name).toLowerCase(),
//     );
//     return actual === undefined ? [] : lookupReferenceValues(sheet[actual]);
//   });
// }
// function sheetBelongsToCycle(sheet, cycle) {
//   const values = sheetFieldValues(
//     sheet,
//     "cycle_id",
//     "appraisal_cycle_id",
//     "appraisal_cycle",
//     "appraisal_cycle_name",
//     "cycle_name",
//     "appraisal_year",
//   ).map((value) => value.toLowerCase());
//   const expected = [cycle?.id, cycle?.sourceRowId, cycle?.name]
//     .map((value) =>
//       String(value || "")
//         .trim()
//         .toLowerCase(),
//     )
//     .filter(Boolean);
//   return values.some((value) => expected.includes(value));
// }
// function sheetEmployeeMaster(sheet, masterByEmpId, masterByRowId) {
//   // Appraisal_Sheet references can be plain IDs or Catalyst lookup objects.
//   // Resolve both the Employee_Master ROWID and the business Employee ID.
//   const values = sheetFieldValues(
//     sheet,
//     "emp_master_row_id",
//     "employee_master_row_id",
//     "employee_master_rowid",
//     "employee_master_id",
//     "emp_master_id",
//     "emp_id",
//     "employee_id",
//     "emp_code",
//     "employee_code",
//   );
//   for (const value of values) {
//     const master =
//       masterByRowId.get(value) || masterByEmpId.get(value.toLowerCase());
//     if (master) return master;
//   }
//   return null;
// }

// // "YYYY-MM-DD HH:mm:ss" in the project's time zone (IST), not UTC.
// function nowLocal(date = new Date()) {
//   const p = Object.fromEntries(
//     new Intl.DateTimeFormat("en-GB", {
//       timeZone: BUSINESS_TZ,
//       year: "numeric",
//       month: "2-digit",
//       day: "2-digit",
//       hour: "2-digit",
//       minute: "2-digit",
//       second: "2-digit",
//       hourCycle: "h23",
//     })
//       .formatToParts(date)
//       .map((x) => [x.type, x.value]),
//   );
//   return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
// }
// const todayLocal = () => nowLocal().slice(0, 10);

// // A location cycle is named "<Location> - <Type> <Year>" ("Dubai - Annual 2027");
// // org-wide cycles stay "<Type> <Year>". Same rule as src/lib/cycle-name.js.
// function cycleNameWithoutLocation(name) {
//   const text = String(name || "").trim();
//   const match = text.match(/^(.+?)\s+-\s+(.+)$/);
//   return match && /^(annual|mid-year|exceptional|new joiner)\b/i.test(match[2])
//     ? match[2]
//     : text;
// }
// function cycleTypeOf(name) {
//   const lower = cycleNameWithoutLocation(name).toLowerCase();
//   return (
//     CYCLE_TYPES.find((type) => lower.startsWith(type.toLowerCase())) || "Annual"
//   );
// }
// // Shared cycle-year parser used by cycle activation, duplicate checks and sheet generation.
// const cycleYear = (item) => {
//   const match = String(item?.name || "").match(/(?:19|20)\d{2}/);
//   return match ? match[0] : "";
// };
// const cycleProcessOf = (cycle) =>
//   cycle.process ||
//   DEFAULT_CYCLE_PROCESS[cycle.type || cycleTypeOf(cycle.name)] ||
//   "Annual";

// let cycleColumnCache = { at: 0, names: null };
// async function cycleColumns(table) {
//   if (
//     cycleColumnCache.names &&
//     Date.now() - cycleColumnCache.at < 5 * 60 * 1000
//   )
//     return cycleColumnCache.names;
//   try {
//     const columns = await table.getAllColumns();
//     cycleColumnCache = {
//       at: Date.now(),
//       names: new Set(columns.map((c) => c.column_name)),
//     };
//   } catch (error) {
//     console.error(
//       "Appraisal_Cycle_Master columns could not be read:",
//       error && error.message,
//     );
//     return new Set();
//   }
//   return cycleColumnCache.names;
// }
// function withOptionalColumns(columns, row, values) {
//   OPTIONAL_CYCLE_COLUMNS.forEach((key) => {
//     if (columns.has(key) && values[key] !== undefined) row[key] = values[key];
//   });
//   return row;
// }
// const MAX_UPLOAD_ROWS = 5000;

// const SCHEMA_SYSTEM_COLUMNS = new Set([
//   "ROWID",
//   "CREATORID",
//   "CREATEDTIME",
//   "MODIFIEDTIME",
// ]);

// function schemaLabel(name) {
//   return String(name || "")
//     .replace(/_/g, " ")
//     .replace(/([a-z])([A-Z])/g, "$1 $2")
//     .replace(/\s+/g, " ")
//     .trim()
//     .replace(/\b\w/g, (c) => c.toUpperCase());
// }

// function normalizeSchemaTable(table) {
//   const columns = Array.isArray(table?.column_details)
//     ? table.column_details
//         .filter(
//           (column) =>
//             !SCHEMA_SYSTEM_COLUMNS.has(
//               String(column.column_name || "").toUpperCase(),
//             ),
//         )
//         .sort(
//           (a, b) =>
//             Number(a.column_sequence || 0) - Number(b.column_sequence || 0),
//         )
//         .map((column) => ({
//           name: String(column.column_name || ""),
//           label: schemaLabel(column.column_name),
//           type: String(column.data_type || "varchar").toLowerCase(),
//           mandatory: Boolean(column.is_mandatory),
//           unique: Boolean(column.is_unique),
//           maxLength:
//             column.max_length == null ? null : Number(column.max_length),
//           decimalDigits:
//             column.decimal_digits == null
//               ? null
//               : Number(column.decimal_digits),
//         }))
//     : [];
//   return {
//     id: String(table.table_id || table.id || ""),
//     name: String(table.table_name || table.name || ""),
//     modifiedTime: table.modified_time || "",
//     columns,
//   };
// }

// async function getProjectSchema(adminApp) {
//   // Keep schema metadata stable even when a payroll column is blank in every row.
//   // PayrollDataPage/UploadPage intentionally expose only pay entry/calculation fields.
//   const tables = [
//     { name: "Employees", id: TABLES.employees },
//     { name: "Employee_Master", id: TABLES.employeeMaster },
//     { name: "payroll", id: TABLES.payroll },
//     { name: "Feedback_And_Rating", id: TABLES.feedback },
//     { name: "Appraisal_Cycle", id: TABLES.cycles },
//     { name: "Eligibility_List", id: TABLES.eligibility },
//     { name: "Appraisal_Audit", id: TABLES.audit },
//   ];
//   const datastore = adminApp.datastore();
//   const payrollColumns = [
//     ["appraisal_year", "Cycle", "text"],
//     ["emp_id", "Employee ID", "text"],
//     ["hike_pct", "Hike %", "number"],
//     ["total_bonus", "Total Bonus", "number"],
//     ["total_pb", "Total PB", "number"],
//     ["new_base_pay", "New Base Pay", "number"],
//     ["total_ctc", "Total CTC", "number"],
//     ["base_pay", "Current Annual Base Pay", "number"],
//     ["joining_bonus", "Joining Bonus", "number"],
//     ["target_pb", "Target PB Allocated for May", "number"],
//     ["rb_paid", "RB to be Paid", "number"],
//     ["pb_paid", "PB to be Paid", "number"],
//     ["alloc_pb", "Allocated PB Amount", "number"],
//     ["alloc_inst", "Inst. (Allocated PB)", "number"],
//     ["new_pb", "New PB to be Offered", "number"],
//     ["new_pb_inst", "Inst. (New PB)", "number"],
//     ["new_rb", "New RB", "number"],
//     ["hike_amt", "Hike Amount", "number"],
//     ["target_pb_next_year", "Target PB for Next Year", "number"],
//   ];

//   return Promise.all(
//     tables.map(async (meta) => {
//       if (meta.name === "payroll") {
//         return {
//           id: String(meta.id),
//           name: meta.name,
//           columns: payrollColumns.map(([name, label, type]) => ({
//             name,
//             label,
//             type,
//             mandatory: name === "emp_id",
//           })),
//         };
//       }
//       const table = datastore.table(meta.id);
//       const result = await table.getPagedRows({ maxRows: 1 });
//       const row =
//         Array.isArray(result?.data) && result.data.length ? result.data[0] : {};
//       const columns = Object.keys(row)
//         .filter(
//           (name) => !SCHEMA_SYSTEM_COLUMNS.has(String(name).toUpperCase()),
//         )
//         .map((name) => {
//           const value = row[name];
//           let type = "text";
//           if (typeof value === "number") type = "number";
//           else if (typeof value === "boolean") type = "boolean";
//           else if (value instanceof Date) type = "date";
//           return { name, label: schemaLabel(name), type, mandatory: false };
//         });
//       return { id: String(meta.id), name: meta.name, columns };
//     }),
//   );
// }

// class ApiError extends Error {
//   constructor(message, status = 400, code = "") {
//     super(message);
//     this.status = status;
//     this.code = code;
//   }
// }

// const PAYROLL_FIELDS = {
//   empName: "emp_name",
//   fyYear: "fy_year",
//   basePay: "current_annual_base_pay",
//   joiningBonus: "joining_bonus",
//   performanceBonus: "performance_bonus",
//   retentionBonus: "retention_bonus",
//   hikePct: "hike_pct",
//   hikeAmt: "hike_amount",
//   totalCtcRewards: "total_CTC_with_rewards",
//   totalRewardHikeAmt: "total_rewards_hike_amount",
//   totalRewardHikePct: "total_reward_hike_pct",
//   totalBonus: "total_bonus",
//   newBasePay: "new_base_pay",
//   targetPbNextYear: "target_performance_bonus_for_next_year",
//   targetPbCriteria: "target_pb_criteria",
//   rbPaid: "rb_to_be_paid",
//   rbMonth: "month_rb",
//   pbPaid: "pb_to_be_paid",
//   pbMonth: "month_pb",
//   tbPaid: "tb_to_be_paid",
//   tbMonth: "month_tb",
// };
// const NUMERIC_FIELDS = new Set([
//   "basePay",
//   "joiningBonus",
//   "performanceBonus",
//   "retentionBonus",
//   "hikePct",
//   "hikeAmt",
//   "totalCtcRewards",
//   "totalRewardHikeAmt",
//   "totalRewardHikePct",
//   "totalBonus",
//   "newBasePay",
//   "rbPaid",
//   "pbPaid",
//   "tbPaid",
//   "targetPbNextYear",
// ]);
// const MAX_TEXT_LENGTH = {
//   empName: 100,
//   fyYear: 20,
//   rbMonth: 30,
//   pbMonth: 30,
//   tbMonth: 30,
//   targetPbCriteria: 255,
// };

// function sendJson(res, status, body, req = null) {
//   const serialized = JSON.stringify(body);
//   const wantsGzip =
//     req &&
//     String(getQuery(req).gz || "") === "1" &&
//     /\bgzip\b/i.test(String(req.headers?.["accept-encoding"] || ""));
//   if (wantsGzip && Buffer.byteLength(serialized) >= 32 * 1024) {
//     const compressed = require("zlib").gzipSync(serialized, { level: 1 });
//     res.writeHead(status, {
//       "Content-Type": "application/json; charset=utf-8",
//       "Content-Encoding": "gzip",
//       "Content-Length": compressed.length,
//       Vary: "Accept-Encoding",
//     });
//     return res.end(compressed);
//   }
//   res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
//   res.end(serialized);
// }

// /* ============================================================
//    ACCESS CONTROL (docs/ACCESS_SPEC.md)

//    session, cycles (GET)                      → any signed-in user with a role
//    payroll / audit / history (GET)            → view on 'payroll'  (HR only)
//    validate / commit / undo (POST)            → edit on 'payroll'  (HR only)
//    cycles/<action>/<id> (POST)                → edit on 'cycleMaster' (HR only)
//    Dry run (ACCESS_ENFORCE != 'true'): legacy role checks (isHR /
//    canAccessPayroll / Tech-Ed read-only) apply; refusals only logged.
//    Enforced: the access object replaces those legacy checks.
//    ============================================================ */

// async function checkAccess(req) {
//   const userApp = catalyst.initialize(req);
//   const adminApp = catalyst.initialize(req, { scope: "admin" });

//   try {
//     const params = req.queryParams || req.query || {};
//     const body = req.body && typeof req.body === "object" ? req.body : {};
//     const urlParams = new URL(String(req.url || "/"), "http://local")
//       .searchParams;
//     const context = {
//       cycleId:
//         body.cycleId ||
//         body.cycle_id ||
//         body.appraisal_cycle_id ||
//         params.cycleId ||
//         params.cycle_id ||
//         urlParams.get("cycleId") ||
//         urlParams.get("cycle_id") ||
//         "",
//     };
//     return await access.check(userApp, adminApp, context);
//   } catch (error) {
//     if (access.isEnforced()) throw error;
//     // Dry run must never change legacy behaviour, even if access data is unreadable.
//     console.log("ACCESS dry-run: access check failed:", error && error.message);
//     return { dryRun: true, enforced: false, denied: error };
//   }
// }

// function requirePayrollAccess(a, resource, method) {
//   if (resource === "session") return;
//   // Tech-Ed's own notes / last-edit marker: handleMyNotes checks the role and
//   // only ever reads or writes rows owned by the signed-in employee.
//   if (resource === "mynotes") return;
//   // Dashboard settings of the signed-in login: handleDashSettings only ever reads or
//   // writes rows owned by that login's e-mail.
//   if (resource === "dashsettings") return;
//   // Error Screen: any signed-in login may REPORT an error (POST, always for its own
//   // e-mail); only logins with the Error Screen (HR Operations) may READ the list.
//   if (resource === "errors") {
//     if (method === "GET") access.requireScreen(a, "errorScreen", "view");
//     return;
//   }
//   // Bulk Edit History + Scenarios of a cycle: anyone who can open the Bulk Edit
//   // screen may read them; saving needs the same rights as applying a bulk edit.
//   if (resource === "bulkstate") {
//     access.requireScreen(a, "bulkEditScreen", "view");
//     if (method !== "GET") {
//       access.requireScreen(a, "bulkEditScreen", "edit");
//       access.requireAction(a, "bulkEdit");
//     }
//     return;
//   }
//   if (
//     (resource === "cycles" ||
//       resource === "schema" ||
//       resource === "locations") &&
//     method === "GET"
//   )
//     return;
//   if (resource === "locations" && method === "POST") {
//     access.requireScreen(a, "locationMaster", "edit");
//     return;
//   }
//   if (resource.startsWith("cycles/")) {
//     access.requireScreen(a, "cycleMaster", "edit");
//     return;
//   }
//   if (resource === "feedback" && method === "GET") {
//     // Employee Master is HR-only, but the Feedback panel on the Appraisal Sheet and
//     // Detailed Screen is shown to every login that can open those screens (Tech ED,
//     // Comp Manager). Allow the read for any of the three; routeRequest narrows the
//     // rows to the caller's own team so non-HR logins never see anyone else's feedback.
//     const open = ["employeeMaster", "appraisalSheet", "detailScreen"].some(
//       (key) => {
//         const level = a && a.screens ? a.screens[key] : "none";
//         return level === "view" || level === "edit";
//       },
//     );
//     if (open) return;
//     access.requireScreen(a, "employeeMaster", "view");
//     return;
//   }
//   if (["payroll", "audit", "history"].includes(resource) && method === "GET") {
//     access.requireScreen(a, "payroll", "view");
//     return;
//   }
//   if (resource === "sheet-status" && method === "GET") {
//     access.requireScreen(a, "cycleMaster", "view");
//     return;
//   }
//   if (resource === "eligibility" && method === "GET") {
//     access.requireScreen(a, "employeeMaster", "view");
//     return;
//   }
//   if (resource === "eligibility" && method === "POST") {
//     access.requireScreen(a, "employeeMaster", "edit");
//     return;
//   }
//   if (resource === "generate-sheet" && method === "POST") {
//     access.requireScreen(a, "cycleMaster", "edit");
//     return;
//   }
//   // import: the Upload screen's Payroll / Review and Feedback upload.
//   if (
//     ["validate", "commit", "undo", "import"].includes(resource) &&
//     method === "POST"
//   ) {
//     access.requireScreen(a, "payroll", "edit");
//   }
// }

// // The Active cycle decides everyone's Delegation-based access.
// async function bumpAccessVersion(req, a, why) {
//   try {
//     await access.bumpVersion(
//       catalyst.initialize(req, { scope: "admin" }),
//       (a && a.user && a.user.email) || "",
//       why,
//     );
//   } catch (error) {
//     console.error("ACCESS bumpVersion failed:", error && error.message);
//   }
// }

// function getQuery(req) {
//   const url = new URL(req.url || "/", "http://localhost");
//   const query = Object.fromEntries(url.searchParams.entries());
//   return { ...query, ...(req.queryParams || {}) };
// }

// function readBody(req) {
//   if (req.body && typeof req.body === "object")
//     return Promise.resolve(req.body);
//   if (typeof req.body === "string") {
//     try {
//       return Promise.resolve(JSON.parse(req.body));
//     } catch {
//       return Promise.reject(new ApiError("Invalid JSON request body."));
//     }
//   }

//   return new Promise((resolve, reject) => {
//     let body = "";
//     req.on("data", (chunk) => {
//       body += chunk.toString();
//       if (body.length > 5_000_000) {
//         reject(new ApiError("Request body exceeds the 5 MB limit.", 413));
//         req.destroy();
//       }
//     });
//     req.on("end", () => {
//       if (!body.trim()) return resolve({});
//       try {
//         resolve(JSON.parse(body));
//       } catch {
//         reject(new ApiError("Invalid JSON request body."));
//       }
//     });
//     req.on("error", reject);
//   });
// }

// function rowId(row) {
//   return String(row.ROWID || row.rowid || "");
// }

// // Bound Data Store page reads across this warm function instance.
// // Independent table scans can overlap, but only two Catalyst COMPONENT reads
// // are allowed at once to avoid the concurrency errors seen with large bursts.
// const DATASTORE_READ_CONCURRENCY = 2;
// let activeDataStoreReads = 0;
// const dataStoreReadWaiters = [];

// async function acquireDataStoreRead() {
//   if (activeDataStoreReads < DATASTORE_READ_CONCURRENCY) {
//     activeDataStoreReads += 1;
//     return;
//   }
//   await new Promise((resolve) => dataStoreReadWaiters.push(resolve));
// }

// function releaseDataStoreRead() {
//   const next = dataStoreReadWaiters.shift();
//   if (next) next();
//   else activeDataStoreReads = Math.max(0, activeDataStoreReads - 1);
// }

// async function readDataStorePage(table, options, label) {
//   await acquireDataStoreRead();
//   try {
//     for (let attempt = 0; ; attempt += 1) {
//       try {
//         return await table.getPagedRows(options);
//       } catch (error) {
//         const status = Number(
//           error && (error.statusCode || error.status || error.status_code),
//         );
//         const code = String((error && error.code) || "").toUpperCase();
//         const message = String((error && error.message) || "").toLowerCase();
//         const transient =
//           [408, 429, 500, 502, 503, 504].includes(status) ||
//           [
//             "TOO_MANY_REQUESTS",
//             "COMPONENT",
//             "ETIMEDOUT",
//             "ECONNRESET",
//           ].includes(code) ||
//           /concurrency limit|too many requests|temporarily unavailable|timed out/.test(
//             message,
//           );
//         if (!transient || attempt >= 3) throw error;
//         const delay = 300 * 2 ** attempt + Math.floor(Math.random() * 200);
//         console.warn(
//           "Retrying transient Catalyst Data Store read:",
//           label,
//           "attempt",
//           attempt + 1,
//         );
//         await new Promise((resolve) => setTimeout(resolve, delay));
//       }
//     }
//   } finally {
//     releaseDataStoreRead();
//   }
// }

// async function getAllRows(table) {
//   const rows = [];
//   let nextToken;
//   let moreRecords = true;
//   while (moreRecords) {
//     const options = { maxRows: PAGE_SIZE };
//     if (nextToken) options.nextToken = nextToken;
//     const result = await readDataStorePage(
//       table,
//       options,
//       "payrollcycleapi table page",
//     );
//     rows.push(...(Array.isArray(result.data) ? result.data : []));
//     nextToken = result.next_token || null;
//     moreRecords = result.more_records === true && Boolean(nextToken);
//   }
//   return rows;
// }

// /* ============================================================
//    FAST READS FOR THE READ-ONLY MASTER SCREENS
//    (Payroll Master, Feedback & Rating Master - GET payroll / audit / feedback)

//    Same approach as the Appraisal Sheet roster in employeesapi:
//    1. Unchanged-table cache. Two cheap ZCQL queries (row count + latest
//       MODIFIEDTIME) fingerprint a table; while the fingerprint is the same as
//       at the cached read, the rows are reused instead of being read again. Any
//       insert, update or delete by any function changes the fingerprint, so a
//       screen always shows what a full read would. If the check fails for any
//       reason the table is simply read as before.
//    2. Parallel chunk read. A big table is read as several ZCQL
//       "ORDER BY ROWID LIMIT offset, 300" queries together instead of 200-row
//       pages one after another. The first chunk is compared with the paged
//       reader's first page and the total must match the row count; if anything
//       differs or fails, the table is read page by page exactly as before.
//    Only GET handlers use this. Uploads, undo, generate and every other write
//    path keep reading with getAllRows.
//    ============================================================ */
// const FAST_READ_TABLE_NAMES = {
//   payroll: "Payroll_Data",
//   audit: "Appraisal_Audit",
//   feedback: "Feedback_And_Rating",
//   employeeMaster: "Employee_Master",
//   cycles: "Appraisal_Cycle_Master",
// };
// const FAST_READ_CACHE = new Map(); // table key -> { fingerprint, rows, at }
// const FAST_READ_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
// const FAST_READ_CHUNK_ROWS = 300;
// const FAST_READ_IN_FLIGHT = 4;
// const FAST_READ_BAD_RETRY_MS = 10 * 60 * 1000;
// const FAST_READ_VERDICT = new Map(); // table key -> { ok, at }

// function makeReadLimiter(limit) {
//   let active = 0;
//   const waiting = [];
//   return async function (task) {
//     if (active >= limit) await new Promise((resolve) => waiting.push(resolve));
//     active += 1;
//     try {
//       return await task();
//     } finally {
//       active -= 1;
//       const next = waiting.shift();
//       if (next) next();
//     }
//   };
// }
// const fastReadLimiter = makeReadLimiter(FAST_READ_IN_FLIGHT);

// function isTransientReadError(error) {
//   const status = Number(
//     error && (error.statusCode || error.status || error.status_code),
//   );
//   const code = String((error && error.code) || "").toUpperCase();
//   const message = String((error && error.message) || "").toLowerCase();
//   return (
//     [408, 429, 500, 502, 503, 504].includes(status) ||
//     ["TOO_MANY_REQUESTS", "COMPONENT", "ETIMEDOUT", "ECONNRESET"].includes(
//       code,
//     ) ||
//     /concurrency limit|too many requests|temporarily unavailable|timed out/.test(
//       message,
//     )
//   );
// }

// async function fastReadQuery(zcql, query, label) {
//   return fastReadLimiter(async () => {
//     for (let attempt = 0; ; attempt += 1) {
//       try {
//         return await zcql.executeZCQLQuery(query);
//       } catch (error) {
//         if (!isTransientReadError(error) || attempt >= 3) throw error;
//         const delay = 300 * 2 ** attempt + Math.floor(Math.random() * 200);
//         console.warn(
//           "Retrying transient Catalyst ZCQL read:",
//           label,
//           "attempt",
//           attempt + 1,
//         );
//         await new Promise((resolve) => setTimeout(resolve, delay));
//       }
//     }
//   });
// }

// function unwrapZcqlRow(item, tableName) {
//   if (item && item[tableName] && typeof item[tableName] === "object")
//     return item[tableName];
//   const first = item && Object.values(item)[0];
//   return first && typeof first === "object" ? first : item;
// }

// function canonicalReadRowText(row) {
//   const out = {};
//   Object.keys(row || {})
//     .sort()
//     .forEach((key) => {
//       const value = row[key];
//       out[key] =
//         value === null || value === undefined
//           ? ""
//           : typeof value === "object"
//             ? JSON.stringify(value)
//             : String(value);
//     });
//   return JSON.stringify(out);
// }

// async function readTableFingerprint(zcql, tableName) {
//   const [count, latest] = await Promise.all([
//     fastReadQuery(
//       zcql,
//       "SELECT COUNT(ROWID) FROM " + tableName,
//       tableName + " row count",
//     ),
//     fastReadQuery(
//       zcql,
//       "SELECT ROWID, MODIFIEDTIME FROM " +
//         tableName +
//         " ORDER BY MODIFIEDTIME DESC LIMIT 1",
//       tableName + " latest change",
//     ),
//   ]);
//   const countCell = Object.values(
//     Object.values((Array.isArray(count) ? count[0] : null) || {})[0] || {},
//   )[0];
//   return {
//     total: Number(countCell),
//     fingerprint: JSON.stringify([count, latest]),
//   };
// }

// async function readChunksInParallel(tables, key, tableName, total) {
//   const zcql = tables.zcql;
//   const chunkCount = Math.ceil(total / FAST_READ_CHUNK_ROWS);
//   const readChunk = async (index) => {
//     const offset = index * FAST_READ_CHUNK_ROWS;
//     const expected = Math.min(FAST_READ_CHUNK_ROWS, total - offset);
//     const result = await fastReadQuery(
//       zcql,
//       "SELECT * FROM " +
//         tableName +
//         " ORDER BY ROWID LIMIT " +
//         offset +
//         ", " +
//         FAST_READ_CHUNK_ROWS,
//       tableName + " parallel chunk",
//     );
//     const rows = (Array.isArray(result) ? result : []).map((item) =>
//       unwrapZcqlRow(item, tableName),
//     );
//     if (rows.length !== expected) {
//       throw new Error(
//         tableName +
//           " chunk " +
//           index +
//           " returned " +
//           rows.length +
//           " of " +
//           expected +
//           " rows",
//       );
//     }
//     return rows;
//   };
//   // Identity check on the first chunk before the other chunks are spent.
//   const [sample, firstChunk] = await Promise.all([
//     readDataStorePage(
//       tables[key],
//       { maxRows: PAGE_SIZE },
//       "payrollcycleapi sample page",
//     ),
//     readChunk(0),
//   ]);
//   const sampleRows = Array.isArray(sample && sample.data) ? sample.data : [];
//   const sameAsPaged =
//     sampleRows.length > 0 &&
//     sampleRows.every(
//       (row, index) =>
//         firstChunk[index] &&
//         canonicalReadRowText(row) === canonicalReadRowText(firstChunk[index]),
//     );
//   if (!sameAsPaged) {
//     FAST_READ_VERDICT.set(key, { ok: false, at: Date.now() });
//     console.warn(
//       "[payrollcycleapi] parallel read of " +
//         tableName +
//         " differs from the paged read; using the paged read.",
//     );
//     return null;
//   }
//   const rest = await Promise.all(
//     Array.from({ length: chunkCount - 1 }, (_, index) => readChunk(index + 1)),
//   );
//   const rows = [firstChunk, ...rest].flat();
//   if (rows.length !== total) {
//     throw new Error(
//       tableName +
//         " parallel read returned " +
//         rows.length +
//         " of " +
//         total +
//         " rows",
//     );
//   }
//   FAST_READ_VERDICT.set(key, { ok: true, at: Date.now() });
//   return rows;
// }

// // Same rows as getAllRows(tables[key]); never throws where getAllRows would not.
// async function readTableFast(tables, key) {
//   const tableName = FAST_READ_TABLE_NAMES[key];
//   if (
//     !tableName ||
//     !tables.zcql ||
//     typeof tables.zcql.executeZCQLQuery !== "function"
//   ) {
//     return getAllRows(tables[key]);
//   }
//   let state = null;
//   try {
//     state = await readTableFingerprint(tables.zcql, tableName);
//   } catch (error) {
//     state = null;
//   }
//   if (!state) {
//     FAST_READ_CACHE.delete(key);
//     return getAllRows(tables[key]);
//   }
//   const hit = FAST_READ_CACHE.get(key);
//   if (
//     hit &&
//     hit.fingerprint === state.fingerprint &&
//     Date.now() - hit.at < FAST_READ_CACHE_MAX_AGE_MS
//   ) {
//     return hit.rows.map((row) => ({ ...row }));
//   }

//   let rows = null;
//   const verdict = FAST_READ_VERDICT.get(key);
//   const parallelAllowed = !(
//     verdict &&
//     !verdict.ok &&
//     Date.now() - verdict.at < FAST_READ_BAD_RETRY_MS
//   );
//   // A small table is quicker to read in one or two pages.
//   if (
//     parallelAllowed &&
//     Number.isFinite(state.total) &&
//     state.total > 2 * PAGE_SIZE
//   ) {
//     try {
//       rows = await readChunksInParallel(tables, key, tableName, state.total);
//     } catch (error) {
//       console.warn(
//         "[payrollcycleapi] parallel read of " +
//           tableName +
//           " failed; using the paged read:",
//         (error && error.message) || error,
//       );
//       rows = null;
//     }
//   }
//   if (!rows) rows = await getAllRows(tables[key]);
//   // The fingerprint was taken before the read, so a write during the read makes
//   // the next request's fingerprint differ and the table is read again.
//   FAST_READ_CACHE.set(key, {
//     fingerprint: state.fingerprint,
//     rows: rows.map((row) => ({ ...row })),
//     at: Date.now(),
//   });
//   return rows;
// }

// // Appraisal_Audit rows of one source only (the feedback upload batches). The
// // filter runs inside ZCQL so the whole audit table is not downloaded; any
// // problem falls back to the full read the caller used before.
// async function readAuditBySource(tables, source) {
//   if (
//     !tables.zcql ||
//     typeof tables.zcql.executeZCQLQuery !== "function" ||
//     !/^[A-Za-z0-9_]+$/.test(source)
//   ) {
//     return (await getAllRows(tables.audit)).filter(
//       (row) => row.source === source,
//     );
//   }
//   try {
//     const tableName = FAST_READ_TABLE_NAMES.audit;
//     const rows = [];
//     let last = "0";
//     for (let guard = 0; guard < 5000; guard += 1) {
//       const result = await fastReadQuery(
//         tables.zcql,
//         "SELECT * FROM " +
//           tableName +
//           " WHERE ROWID > " +
//           last +
//           " AND source = '" +
//           source +
//           "' ORDER BY ROWID ASC LIMIT " +
//           FAST_READ_CHUNK_ROWS,
//         tableName + " by source",
//       );
//       const page = (Array.isArray(result) ? result : []).map((item) =>
//         unwrapZcqlRow(item, tableName),
//       );
//       rows.push(...page);
//       if (page.length < FAST_READ_CHUNK_ROWS) break;
//       last = rowId(page[page.length - 1]);
//       if (!last) break;
//     }
//     return rows;
//   } catch (error) {
//     console.warn(
//       "[payrollcycleapi] audit read by source failed; using the full read:",
//       (error && error.message) || error,
//     );
//     return (await getAllRows(tables.audit)).filter(
//       (row) => row.source === source,
//     );
//   }
// }

// // Catalyst ends a request after ~30 s (408) and the browser then sends the
// // same POST again on its own, so a long upload ran several times at once and
// // inserted its rows two or three times. Writes stop this long into a request;
// // the caller reports what was not saved and the browser sends it again.
// const WRITE_TIME_LIMIT_MS = 20000;

// // Writes rows 100 per call instead of one call per row. A batch Catalyst
// // rejects is written row by row, so one bad row doesn't fail the others.
// // Returns one { ok, error, row } per input, in order; rows not attempted
// // because the deadline passed come back as { ok: false, skipped: true }.
// async function writeRowsInBatches(table, rows, kind, deadline) {
//   const results = [];
//   for (let index = 0; index < rows.length; index += 100) {
//     const batch = rows.slice(index, index + 100);
//     if (deadline && Date.now() > deadline) {
//       batch.forEach(() => results.push({ ok: false, skipped: true }));
//       continue;
//     }
//     try {
//       const saved =
//         kind === "insert"
//           ? await table.insertRows(batch)
//           : await table.updateRows(batch);
//       batch.forEach((_, i) =>
//         results.push({
//           ok: true,
//           row: Array.isArray(saved) ? saved[i] : undefined,
//         }),
//       );
//     } catch (batchError) {
//       console.warn(
//         "Batch " + kind + " failed; writing the rows one by one:",
//         batchError?.message || batchError,
//       );
//       for (let rowIndex = 0; rowIndex < batch.length; rowIndex += 1) {
//         if (deadline && Date.now() > deadline) {
//           for (
//             let skippedIndex = rowIndex;
//             skippedIndex < batch.length;
//             skippedIndex += 1
//           ) {
//             results.push({ ok: false, skipped: true });
//           }
//           break;
//         }
//         try {
//           const row = batch[rowIndex];
//           const saved =
//             kind === "insert"
//               ? await table.insertRow(row)
//               : await table.updateRow(row);
//           results.push({ ok: true, row: saved });
//         } catch (error) {
//           results.push({ ok: false, error });
//         }
//       }
//     }
//   }
//   return results;
// }

// const NOT_SAVED_TIME_LIMIT =
//   "Not saved: the upload ran out of time. Upload this row again.";

// // "Close For Tech-ED" is an optional step inside an Active Annual cycle. The
// // cycle stays Active (every other rule keeps working); the step is recorded in
// // the remarks log and the latest of the two entries decides the state.
// const TECHED_CLOSE_MARK = "Tech-ED close:";
// const TECHED_REOPEN_MARK = "Tech-ED reopen:";
// function techEdClosedFromRemarks(remarks) {
//   const text = String(remarks || "");
//   return (
//     text.lastIndexOf(TECHED_CLOSE_MARK) > text.lastIndexOf(TECHED_REOPEN_MARK)
//   );
// }

// // Without a cancel_reason column the reason is kept in the remarks.
// function cancelReasonFromRemarks(row) {
//   if (String(row.status || "") !== "Cancelled") return "";
//   const match = String(row.remarks || "").match(/(?:^|\| )Cancelled: ([^|]*)$/);
//   return match ? match[1].trim() : "";
// }

// function normalizeCycle(row) {
//   const sourceRowId = row.ROWID ?? row.rowid ?? row.id ?? row.ID ?? "";
//   const id = String(sourceRowId).trim();
//   const name = String(
//     row.cycle_name ||
//       row.cycleName ||
//       row.name ||
//       row.appraisal_year ||
//       row.appraisalYear ||
//       "",
//   ).trim();
//   const rawStatus = String(row.status || "Upcoming").trim();
//   const statusKey = rawStatus.toLowerCase();
//   const status =
//     statusKey === "active"
//       ? "Active"
//       : statusKey === "closed"
//         ? "Closed"
//         : statusKey === "upcoming"
//           ? "Upcoming"
//           : rawStatus;
//   const isTruthyFlag = (value) =>
//     [true, 1, "true", "1", "yes"].includes(
//       typeof value === "string" ? value.trim().toLowerCase() : value,
//     );
//   const rawLocation = row.location ?? row.location_name ?? row.cycle_location;
//   const location =
//     rawLocation && typeof rawLocation === "object"
//       ? rawLocation.location_name ||
//         rawLocation.location_code ||
//         rawLocation.name ||
//         rawLocation.display_value ||
//         rawLocation.value ||
//         rawLocation.ROWID ||
//         rawLocation.rowid ||
//         rawLocation.id ||
//         ""
//       : rawLocation;
//   return {
//     id,
//     sourceRowId,
//     name,
//     effective: row.effective_date || row.effectiveDate || "",
//     start: row.start_date || row.startDate || "",
//     end: row.end_date || row.endDate || "",
//     status,
//     remarks: row.remarks || "",
//     changedBy: row.changed_by || "",
//     changedAt: row.changed_at || "",
//     archived: isTruthyFlag(row.archived),
//     techEdClosed: techEdClosedFromRemarks(row.remarks),
//     hidden: isTruthyFlag(row.hidden),
//     type: row.cycle_type || "",
//     process: row.process || "",
//     cancelReason: row.cancel_reason || cancelReasonFromRemarks(row),
//     // "" (saved before locations existed) is shown and treated as All Locations.
//     location: String(location || "").trim() || ALL_LOCATIONS,
//   };
// }

// function displayName(user) {
//   return (
//     user.display_name ||
//     [user.first_name, user.last_name].filter(Boolean).join(" ") ||
//     user.email_id ||
//     ""
//   );
// }

// function roleName(user) {
//   return String(user.role_details?.role_name || user.role_name || "")
//     .trim()
//     .toLowerCase();
// }

// function isHR(user) {
//   return roleName(user) === "hr" || roleName(user) === "global hr";
// }

// function isTechEd(user) {
//   return roleName(user)
//     .replace(/[^a-z0-9]/g, "")
//     .includes("teched");
// }

// function canAccessPayroll(user) {
//   return (
//     isHR(user) ||
//     roleName(user) === "location hr" ||
//     roleName(user) === "comp. manager" ||
//     isTechEd(user)
//   );
// }

// function getCurrentUserMatchValues(user) {
//   const firstName = user?.first_name || "";
//   const lastName = user?.last_name || "";
//   return [
//     user?.user_id,
//     user?.email_id,
//     user?.email,
//     user?.display_name,
//     user?.name,
//     firstName,
//     lastName,
//     [firstName, lastName].filter(Boolean).join(" "),
//   ]
//     .map((value) =>
//       String(value || "")
//         .trim()
//         .toLowerCase(),
//     )
//     .filter(Boolean);
// }

// function employeeBelongsToCurrentUser(employee, user) {
//   const assigned = String(employee?.appraiser_tech_ed || "")
//     .trim()
//     .toLowerCase();
//   if (!assigned) return false;

//   if (
//     getCurrentUserMatchValues(user).some(
//       (value) =>
//         assigned === value ||
//         assigned.includes(value) ||
//         value.includes(assigned),
//     )
//   ) {
//     return true;
//   }

//   const firstName = String(user?.first_name || "")
//     .trim()
//     .toLowerCase();
//   const lastName = String(user?.last_name || "")
//     .trim()
//     .toLowerCase();

//   if (lastName && !assigned.includes(lastName)) return false;
//   if (firstName && !assigned.includes(firstName)) return false;

//   return Boolean(firstName || lastName);
// }

// function normalizeText(value, key) {
//   if (value === undefined || value === null || value === "") return "";
//   const text = String(value).trim();
//   if (text.length > MAX_TEXT_LENGTH[key]) {
//     throw new ApiError(`${key} exceeds ${MAX_TEXT_LENGTH[key]} characters.`);
//   }
//   return text;
// }

// function normalizeNumber(value, key) {
//   if (value === undefined || value === null || value === "") return 0;
//   const number =
//     typeof value === "number"
//       ? value
//       : Number(String(value).replace(/,/g, "").replace(/[₹$%]/g, "").trim());
//   // Payroll values can legitimately be negative (for example, a negative hike amount).
//   // Validate numeric input and magnitude, not its sign.
//   if (!Number.isFinite(number) || Math.abs(number) > Number.MAX_SAFE_INTEGER) {
//     throw new ApiError(`${key} must be a valid number.`);
//   }
//   return number;
// }
// function toPayrollRow(input, cycle, master, batchId, fileName) {
//   const empId = String(input.empId || "").trim();
//   if (!empId) throw new ApiError("Employee ID is required.");
//   if (empId.length > 50)
//     throw new ApiError("Employee ID must be 50 characters or fewer.");
//   // These two payroll columns are BIGINT/foreign-key fields. Preserve the
//   // native Catalyst ROWID value instead of converting it to a string.
//   const employeeRowId = master?.ROWID ?? master?.rowid ?? "";
//   const cycleRowId = cycle?.sourceRowId ?? cycle?.id ?? "";
//   if (!employeeRowId)
//     throw new ApiError(`Employee ${empId} has no valid Employee Master ROWID.`);
//   if (!cycleRowId)
//     throw new ApiError("The selected appraisal cycle has no valid ROWID.");
//   // emp_id, emp_name and appraisal_cycle_name are BIGINT lookup/FK fields.
//   // The Excel Employee ID is only the business key used to find the master row.
//   const row = {
//     emp_id: employeeRowId,
//     emp_name: employeeRowId,
//     appraisal_cycle_name: cycleRowId,
//   };
//   Object.entries(PAYROLL_FIELDS).forEach(([key, column]) => {
//     row[column] = NUMERIC_FIELDS.has(key)
//       ? normalizeNumber(input[key], key)
//       : normalizeText(input[key], key);
//   });
//   return row;
// }

// function auditDetails(row) {
//   try {
//     return row.details ? JSON.parse(row.details) : {};
//   } catch {
//     return {};
//   }
// }

// async function writeAudit(
//   auditTable,
//   {
//     actor,
//     source,
//     batchId = "",
//     cycle,
//     action,
//     details,
//     empId = "",
//     employeeName = "",
//     fieldName = "",
//     oldValue = "",
//     newValue = "",
//   },
// ) {
//   await auditTable.insertRow({
//     emp_id: empId || "CYCLE",
//     employee_name: employeeName || cycle?.name || "",
//     field_name: fieldName || action,
//     old_value: String(oldValue).slice(0, 50),
//     new_value: String(newValue).slice(0, 50),
//     changed_by: actor,
//     changed_at: nowLocal(),
//     source,
//     batch_id: batchId || cycle?.id || "",
//     appraisal_year: cycle?.name || "",
//     details: JSON.stringify(details || {}),
//   });
// }

// async function requireIdentity(req, { includeEmployeeProfile = true } = {}) {
//   const userApp = catalyst.initialize(req);
//   const user = await userApp.userManagement().getCurrentUser();
//   if (!user || !user.user_id) return null;
//   const email = String(user.email_id || user.email || "")
//     .trim()
//     .toLowerCase();
//   let employeeLocation = "";
//   let employeeEmpId = "";
//   // The session endpoint only needs Catalyst's authenticated user
//   // identity. Avoid a second database round-trip on every app mount; the
//   // Employee_Master profile is resolved lazily by endpoints that need it.
//   if (email && includeEmployeeProfile) {
//     try {
//       const adminApp = catalyst.initialize(req, { scope: "admin" });
//       const zcql = typeof adminApp.zcql === "function" ? adminApp.zcql() : null;
//       if (zcql && typeof zcql.executeZCQLQuery === "function") {
//         const escapedEmail = email.replace(/'/g, "''");
//         let matches = [];
//         for (const column of ["email_id", "email"]) {
//           try {
//             const result = await fastReadQuery(
//               zcql,
//               "SELECT * FROM Employee_Master WHERE " +
//                 column +
//                 " = '" +
//                 escapedEmail +
//                 "' LIMIT 10",
//               "Employee_Master by signed-in email",
//             );
//             matches = (Array.isArray(result) ? result : []).map((item) =>
//               unwrapZcqlRow(item, "Employee_Master"),
//             );
//             if (matches.length) break;
//           } catch (queryError) {
//             if (column === "email") throw queryError;
//           }
//         }
//         const selected =
//           matches.find(
//             (row) =>
//               String(row.emp_status || row.status || "Active")
//                 .trim()
//                 .toLowerCase() === "active",
//           ) || matches[0];
//         employeeEmpId = String(
//           selected?.emp_id || selected?.employee_id || selected?.emp_code || "",
//         ).trim();
//         employeeLocation = employeeLocationName(selected, []);
//       }
//     } catch (error) {
//       console.warn(
//         "[payrollcycleapi] Employee_Master profile lookup failed:",
//         error?.message || error,
//       );
//     }
//   }
//   return {
//     id: String(user.user_id),
//     name: displayName(user),
//     email: user.email_id || "",
//     role: user.role_details?.role_name || user.role_name || "",
//     location: employeeLocation,
//     empId: employeeEmpId,
//     user,
//   };
// }

// async function requirePayrollTables(adminApp) {
//   const datastore = adminApp.datastore();
//   return {
//     datastore,
//     employees: datastore.table(TABLES.employees),
//     appraisalSheet: datastore.table(TABLES.employees),
//     employeeMaster: datastore.table(TABLES.employeeMaster),
//     payroll: datastore.table(TABLES.payroll),
//     cycles: datastore.table(TABLES.cycles),
//     audit: datastore.table(TABLES.audit),
//     feedback: datastore.table(TABLES.feedback),
//     eligibility: datastore.table(TABLES.eligibility),
//     locations: datastore.table(TABLES.locations),
//     delegation: datastore.table(TABLES.delegation),
//     previousDelegation: datastore.table(TABLES.previousDelegation),
//     // Designation Master tables are addressed by their Catalyst table names.
//     // The primary Designations table is resolved with a legacy-name fallback
//     // during generation; no new Data Store columns or tables are created.
//     designations: datastore.table("Designations"),
//     designationFallback: datastore.table("Designation"),
//     designationNext: datastore.table("Designation_Next"),
//     designationGroups: datastore.table("Designation_Groups"),
//     designationGroupMembers: datastore.table("Designation_Group_Members"),
//     designationConfig: datastore.table("Designation_Config"),
//     lastEditNotes: datastore.table(TABLES.lastEditNotes),
//     errorScreen: datastore.table(TABLES.errorScreen),
//     exceptionalRequests: datastore.table(TABLES.exceptionalRequests),
//     exceptionalAppraisalSheet: datastore.table(TABLES.exceptionalAppraisalSheet),
//     exceptionalBonusDetails: datastore.table(TABLES.exceptionalBonusDetails),
//     // Catalyst Console > Data Store > Location_HR_DetailsTable > Table ID.
//     locationHrDetails: datastore.table("74008000000568347"),
//     // Used only by the fast read-only GET paths (readTableFast); null when the
//     // SDK instance has no ZCQL, in which case those reads use the paged reader.
//     zcql: typeof adminApp.zcql === "function" ? adminApp.zcql() : null,
//   };
// }

// // readBack (optional): receives the Employee_Master and Eligibility_List rows
// // this sync read, plus whether it wrote anything, so a caller can reuse them
// // instead of reading both tables again when nothing changed.
// async function syncEligibilityRows(tables, cycle, actor = "", readBack = null) {
//   if (!cycle?.id)
//     throw new ApiError(
//       "Select an appraisal cycle before loading eligibility.",
//       400,
//     );

//   const [masterRows, existingRows, locations] = await Promise.all([
//     getAllRows(tables.employeeMaster),
//     getAllRows(tables.eligibility),
//     getAllRows(tables.locations),
//   ]);
//   const cycleRows = existingRows.filter(
//     (row) => referenceId(row.appraisal_cycle_id) === String(cycle.id),
//   );
//   // Older versions seeded all active employees with System rows on first
//   // page load. If this cycle has never had criteria applied, remove those
//   // automatic placeholders while preserving explicit Manual rows.
//   const criteriaAlreadyApplied = await eligibilityCriteriaWasApplied(
//     tables,
//     cycle.id,
//     cycleRows,
//   );
//   const unqualifiedSeedRows = criteriaAlreadyApplied
//     ? []
//     : cycleRows.filter(
//         (row) =>
//           String(row.eligibility_source || "")
//             .trim()
//             .toLowerCase() === "system",
//       );
//   const masterByRowId = new Map(
//     masterRows.map((row) => [String(row.ROWID || row.rowid || ""), row]),
//   );
//   const masterByEmpId = new Map(
//     masterRows
//       .map((row) => [
//         String(row.emp_id || "")
//           .trim()
//           .toLowerCase(),
//         row,
//       ])
//       .filter(([empId]) => empId),
//   );
//   const existingByMasterId = new Map(
//     cycleRows.map((row) => [String(row.employee_master_id || ""), row]),
//   );
//   const existingByEmpId = new Map(
//     cycleRows.map((row) => [
//       String(row.emp_id || "")
//         .trim()
//         .toLowerCase(),
//       row,
//     ]),
//   );

//   // Keep inactive employees already on this cycle's list so HR can see why
//   // they no longer qualify. Truly orphaned rows and rows from other cycles
//   // are still removed; inactive rows are retained and marked Not Eligible.
//   let repairedReferences = 0;
//   let inactiveMarked = 0;
//   let rowsUpdated = 0;
//   const outOfLocationRows = [];
//   for (const row of cycleRows) {
//     const linkedMasterId = String(row.employee_master_id || "");
//     const empId = String(row.emp_id || "")
//       .trim()
//       .toLowerCase();
//     const master =
//       masterByRowId.get(linkedMasterId) || masterByEmpId.get(empId);
//     if (!master) continue;
//     // A cycle roster is constrained by the employee's CURRENT Employee_Master
//     // location. Old rows created before location-scoped cycles (or left behind
//     // after a transfer) must not leak into this cycle's Eligibility List.
//     if (!inCycleLocation(cycle, master, locations)) {
//       outOfLocationRows.push(row);
//       continue;
//     }
//     const actualMasterId = String(master.ROWID || master.rowid || "");
//     const inactive =
//       String(master.emp_status || master.status || "Active")
//         .trim()
//         .toLowerCase() !== "active";
//     const patch = { ROWID: rowId(row) };
//     if (actualMasterId && linkedMasterId !== actualMasterId) {
//       patch.employee_master_id = actualMasterId;
//       patch.emp_id = String(master.emp_id || row.emp_id || "").trim();
//       repairedReferences += 1;
//     }
//     if (inactive && eligibilityStatusOf(row) !== "Not Eligible") {
//       patch.eligibility_status = "Not Eligible";
//       patch.eligibility_reason = "Employee inactive";
//       patch.eligibility_source = "System";
//       patch.change_tag = "Changed";
//       patch.evaluated_at = nowLocal();
//       patch.updated_by = String(actor || "System").slice(0, 60);
//       patch.eligibility_updated_at = nowLocal();
//       inactiveMarked += 1;
//     } else if (!inactive && eligibilityStatusOf(row) === "Pending") {
//       // Repair legacy/partially-created rows: first-time status is Eligible,
//       // never Pending. Apply Criteria will set the final decision afterward.
//       patch.eligibility_status = "Eligible";
//       patch.eligibility_reason = "";
//       patch.eligibility_source = "System";
//       patch.evaluated_at = nowLocal();
//       patch.updated_by = String(actor || "System").slice(0, 60);
//       patch.eligibility_updated_at = nowLocal();
//     }
//     if (Object.keys(patch).length > 1) {
//       await tables.eligibility.updateRow(patch);
//       rowsUpdated += 1;
//     }
//   }

//   // Eligibility_List is shared by every location cycle. Never delete rows
//   // belonging to another cycle while reading or repairing the selected cycle.
//   // Only orphaned rows and obsolete auto-seed placeholders for THIS cycle may
//   // be removed; all other location-cycle rows must remain untouched.
//   const staleRows = [];
//   const orphanRows = cycleRows.filter((row) => {
//     const empId = String(row.emp_id || "")
//       .trim()
//       .toLowerCase();
//     return (
//       !masterByRowId.has(String(row.employee_master_id || "")) &&
//       !masterByEmpId.has(empId)
//     );
//   });
//   const toDelete = [
//     ...orphanRows,
//     ...unqualifiedSeedRows,
//     ...outOfLocationRows,
//   ];
//   await deleteEligibilityRowsById(tables, [
//     ...new Set(toDelete.map((row) => rowId(row)).filter(Boolean)),
//   ]);

//   // Do not reconstruct Eligibility_List from Appraisal_Sheet during activation
//   // or page loads. Only Apply Criteria / explicit manual actions may create rows.
//   const restoredFromSheet = 0;

//   if (readBack) {
//     readBack.masterRows = masterRows;
//     readBack.eligibilityRows = existingRows;
//     readBack.changed =
//       rowsUpdated > 0 || toDelete.length > 0 || restoredFromSheet > 0;
//     // Reuse the marker lookup already performed during this sync; the GET
//     // route must not scan the full Appraisal_Audit table a second time.
//     readBack.criteriaApplied = criteriaAlreadyApplied;
//   }

//   return {
//     created: 0,
//     removed: orphanRows.length,
//     staleRemoved: staleRows.length,
//     unqualifiedSeedRowsRemoved: unqualifiedSeedRows.length,
//     repairedReferences,
//     inactiveMarked,
//     restoredFromSheet,
//     activeEmployees: masterRows.filter(
//       (row) =>
//         String(row.emp_status || row.status || "Active")
//           .trim()
//           .toLowerCase() === "active",
//     ).length,
//   };
// }

// // Normalises a date to "yyyy-mm-dd" for the joining-date cutoff comparison.
// function isoDateOf(value) {
//   const text = String(value ?? "").trim();
//   if (!text) return "";
//   const pad = (n) => String(n).padStart(2, "0");
//   const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
//   if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
//   const dmy = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
//   if (dmy) return `${dmy[3]}-${pad(dmy[2])}-${pad(dmy[1])}`;
//   const date = new Date(text);
//   if (Number.isNaN(date.getTime())) return "";
//   return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
// }

// // "Apply Criteria": evaluates the Active cycle's roster from Employee_Master.
// // Every employee remains visible; each active non-manual row is updated to
// // Eligible or Not Eligible. Manual decisions are preserved.
// async function eligibilityCriteriaWasApplied(
//   tables,
//   cycleId,
//   eligibilityRows = null,
// ) {
//   // The audit marker survives closing/archiving, when Eligibility_List rows
//   // are intentionally cleared. The row-source check also locks cycles where
//   // Apply Criteria was completed before this marker was introduced.
//   // Only the "eligibility_criteria" audit rows are read (filtered in ZCQL);
//   // reading the whole Appraisal_Audit table here made the Eligibility List
//   // take ~9 s once the audit trail reached ~18,000 rows.
//   const [auditRows, rows] = await Promise.all([
//     readAuditBySource(tables, "eligibility_criteria"),
//     eligibilityRows
//       ? Promise.resolve(eligibilityRows)
//       : getAllRows(tables.eligibility),
//   ]);
//   const hasAuditMarker = auditRows.some(
//     (row) =>
//       String(row.source || "")
//         .trim()
//         .toLowerCase() === "eligibility_criteria" &&
//       String(row.batch_id || "") === String(cycleId),
//   );
//   const hasCriteriaRows = rows.some(
//     (row) =>
//       String(row.appraisal_cycle_id || "") === String(cycleId) &&
//       String(row.eligibility_source || "")
//         .trim()
//         .toLowerCase() === "criteria",
//   );
//   return hasAuditMarker || hasCriteriaRows;
// }

// /* ---------- Eligibility criteria: saved with every Apply Criteria ----------
//  * The criteria of each Apply are stored in the details of the cycle's
//  * "eligibility_criteria" audit row, so the last Apply is always what the screen
//  * shows again (and what Edit Criteria starts from). Older rows without criteria
//  * are ignored. */
// const CRITERIA_LISTS = [
//   "departments",
//   "designations",
//   "statuses",
//   "excludedEmployees",
// ];

// function cleanCriteria(body) {
//   const list = (value) => [
//     ...new Set(
//       (Array.isArray(value) ? value : [])
//         .map((item) => String(item ?? "").trim())
//         .filter(Boolean),
//     ),
//   ];
//   const extra = (
//     Array.isArray(body.extraParameters) ? body.extraParameters : []
//   )
//     .filter((p) => p && typeof p === "object" && p.field)
//     .map((p) => ({
//       id: String(p.id || "").slice(0, 60),
//       master: String(p.master || "EM").slice(0, 10),
//       field: String(p.field || "").slice(0, 80),
//       label: String(p.label || "").slice(0, 80),
//       type: ["list", "number", "date"].includes(p.type) ? p.type : "list",
//       values: list(p.values),
//       op: p.op === "before" ? "before" : "after",
//       value: p.value == null ? "" : String(p.value).slice(0, 40),
//     }));
//   return {
//     departments: list(body.departments),
//     designations: list(body.designations),
//     statuses: list(body.statuses),
//     excludedEmployees: list(body.excludedEmployees),
//     cutoffDate: isoDateOf(body.cutoffDate) || "",
//     extraParameters: extra,
//   };
// }

// // What changed between the previous Apply and this one (shown on the Audit tab).
// function criteriaChanges(prev, next) {
//   const changes = [];
//   CRITERIA_LISTS.forEach((field) => {
//     const before = (prev && prev[field]) || [];
//     const after = next[field] || [];
//     const added = after.filter((v) => !before.includes(v));
//     const removed = before.filter((v) => !after.includes(v));
//     if (added.length || removed.length) changes.push({ field, added, removed });
//   });
//   if (((prev && prev.cutoffDate) || "") !== (next.cutoffDate || "")) {
//     changes.push({
//       field: "cutoffDate",
//       from: (prev && prev.cutoffDate) || "",
//       to: next.cutoffDate || "",
//     });
//   }
//   const sig = (c) => JSON.stringify((c && c.extraParameters) || []);
//   if (sig(prev) !== sig(next)) changes.push({ field: "extraParameters" });
//   return changes;
// }

// // Latest criteria and history for this exact appraisal cycle ID only.
// async function readEligibilityCriteriaMeta(tables, cycle, auditRows = null) {
//   const rows =
//     auditRows || (await readAuditBySource(tables, "eligibility_criteria"));
//   const applies = rows
//     .filter(
//       (row) =>
//         String(row.source || "")
//           .trim()
//           .toLowerCase() === "eligibility_criteria",
//     )
//     .map((row) => ({ row, details: auditDetails(row) }))
//     .filter(({ details }) => details && details.criteria);
//   const sortByTime = (a, b) =>
//     String(a.row.changed_at || a.row.CREATEDTIME || "").localeCompare(
//       String(b.row.changed_at || b.row.CREATEDTIME || ""),
//     );
//   const own = applies
//     .filter(({ row }) => String(row.batch_id || "") === String(cycle.id))
//     .sort(sortByTime);
//   const criteriaHistory = own.map(({ row, details }, index) => ({
//     at: row.changed_at || "",
//     by: row.changed_by || "",
//     first: index === 0,
//     criteria: details.criteria,
//     changes: Array.isArray(details.changes) ? details.changes : [],
//   }));
//   if (own.length) {
//     return {
//       criteria: own[own.length - 1].details.criteria,
//       criteriaHistory,
//       inherited: false,
//     };
//   }
//   // Criteria belong to one appraisal cycle ID only. A different location
//   // configuration creates a different cycle and must start with its own
//   // criteria; never inherit from a same-name, same-year, or org-wide cycle.
//   return { criteria: null, criteriaHistory, inherited: false };
// }

// // Validate payroll readiness with the same source-cycle/history rules as
// // Appraisal Sheet generation. Payroll_Data.appraisal_cycle_name stores the
// // source cycle ROWID, not an arbitrary historical cycle label.
// async function validatePayrollBeforeEligibility(tables, cycle, criteria = {}) {
//   // Payroll history is optional for Annual cycles; do not block eligibility.
//   return;
//   const [masters, payrollRows, cycleRows, locations] = await Promise.all([
//     getAllRows(tables.employeeMaster),
//     getAllRows(tables.payroll),
//     getAllRows(tables.cycles),
//     getAllRows(tables.locations),
//   ]);
//   const allCycles = cycleRows.map(normalizeCycle);
//   const lower = (value) =>
//     String(value ?? "")
//       .trim()
//       .toLowerCase();
//   const ref = (value) =>
//     value && typeof value === "object"
//       ? String(
//           value.ROWID ??
//             value.rowid ??
//             value.id ??
//             value.ID ??
//             value.value ??
//             value.emp_id ??
//             value.employee_id ??
//             value.cycle_name ??
//             value.appraisal_cycle_name ??
//             "",
//         ).trim()
//       : String(value ?? "").trim();
//   const field = (row, ...names) => {
//     const keys = Object.keys(row || {});
//     for (const name of names) {
//       const key = keys.find(
//         (item) => item.toLowerCase() === name.toLowerCase(),
//       );
//       if (key !== undefined && row[key] !== null && row[key] !== undefined)
//         return row[key];
//     }
//     return undefined;
//   };
//   const currentYear = cycleYear(cycle);
//   const departments = new Set((criteria.departments || []).map(lower));
//   const designations = new Set((criteria.designations || []).map(lower));
//   const excludedEmployees = new Set(
//     (criteria.excludedEmployees || []).map(lower),
//   );
//   const statuses = new Set((criteria.statuses || []).map(lower));
//   const cutoff = isoDateOf(criteria.cutoffDate);
//   const candidates = masters.filter((master) => {
//     if (!inCycleLocation(cycle, master, locations)) return false;
//     if (lower(field(master, "emp_status", "status") || "Active") !== "active")
//       return false;
//     const empId = lower(field(master, "emp_id", "employee_id", "emp_code"));
//     if (
//       !empId ||
//       departments.has(lower(field(master, "department", "organization"))) ||
//       designations.has(lower(field(master, "designation"))) ||
//       excludedEmployees.has(empId) ||
//       statuses.has(lower(field(master, "emp_status", "status") || "Active"))
//     )
//       return false;
//     if (
//       (criteria.extraParameters || []).some((param) =>
//         failsCriteriaParam(param, master),
//       )
//     )
//       return false;
//     if (cutoff) {
//       const doj = isoDateOf(
//         field(master, "joining_date", "date_of_join", "date_of_joining", "doj"),
//       );
//       if (!doj || doj > cutoff) return false;
//     }
//     return true;
//   });
//   if (!candidates.length) return;
//   const masterByKey = new Map();
//   candidates.forEach((master) => {
//     [
//       ref(master.ROWID ?? master.rowid),
//       field(master, "emp_id", "employee_id", "emp_code"),
//     ]
//       .map(lower)
//       .filter(Boolean)
//       .forEach((key) => masterByKey.set(key, master));
//   });
//   const cycleByReference = new Map();
//   allCycles.forEach((item) =>
//     [item.id, item.sourceRowId, item.name]
//       .map(lower)
//       .filter(Boolean)
//       .forEach((key) => cycleByReference.set(key, item)),
//   );
//   const isCancelled = (item) =>
//     ["cancelled", "canceled"].includes(lower(item?.status));
//   const isNewJoiner = (item) =>
//     /new[\s_-]*joiners?/i.test(String(item?.name || ""));
//   const isAnnual = (item) => /\bannual\b/i.test(String(item?.name || ""));
//   const isBeforeCurrent = (item) => {
//     const itemYear = Number(cycleYear(item)) || 0;
//     const current = Number(currentYear) || 0;
//     const itemDate = String(item.effective || item.end || item.start || "");
//     const currentDate = String(
//       cycle.effective || cycle.end || cycle.start || "",
//     );
//     if (!current)
//       return Boolean(itemDate && currentDate && itemDate < currentDate);
//     return (
//       itemYear < current ||
//       (itemYear === current &&
//         itemDate &&
//         currentDate &&
//         itemDate < currentDate)
//     );
//   };
//   const canonicalName = cycleNameWithoutLocation(cycle.name)
//     .trim()
//     .toLowerCase();
//   const sharedSource = cycleLocationKey(cycle)
//     ? allCycles.find(
//         (item) =>
//           String(item.id) !== String(cycle.id) &&
//           !cycleLocationKey(item) &&
//           !isCancelled(item) &&
//           cycleNameWithoutLocation(item.name).trim().toLowerCase() ===
//             canonicalName &&
//           cycleYear(item) === currentYear &&
//           cycleTypeOf(item.name) === cycleTypeOf(cycle.name),
//       )
//     : null;
//   const usableHistoryCycle = (item) =>
//     !!item &&
//     !isCancelled(item) &&
//     (String(item.id) === String(cycle.id) ||
//       (sharedSource && String(item.id) === String(sharedSource.id)) ||
//       (isNewJoiner(item) &&
//         cycleYear(item) === currentYear &&
//         (Boolean(item.archived) ||
//           String(item.status || "")
//             .trim()
//             .toLowerCase() === "archived")) ||
//       (isAnnual(item) && isBeforeCurrent(item)));
//   const payrollReady = new Set();
//   payrollRows.forEach((row) => {
//     const rawCycle = ref(
//       field(
//         row,
//         "appraisal_cycle_name",
//         "appraisal_cycle_id",
//         "cycle_id",
//         "cycle_name",
//         "appraisal_year",
//       ),
//     );
//     const matchedCycle = cycleByReference.get(lower(rawCycle));
//     if (!usableHistoryCycle(matchedCycle)) return;
//     const rawEmployee = lower(
//       ref(
//         field(row, "emp_id", "employee_master_id", "employee_id", "emp_code"),
//       ),
//     );
//     const master = masterByKey.get(rawEmployee);
//     if (!master) return;
//     const employeeHasLocation = Boolean(employeeLocationKey(master));
//     const sameLocation =
//       cycleLocationKey(matchedCycle) === cycleLocationKey(cycle);
//     const locationMatches =
//       inCycleLocation(matchedCycle, master, locations) ||
//       (!employeeHasLocation &&
//         (!cycleLocationKey(matchedCycle) || sameLocation));
//     if (!locationMatches) return;
//     payrollReady.add(lower(ref(master.ROWID ?? master.rowid)));
//     payrollReady.add(lower(field(master, "emp_id", "employee_id", "emp_code")));
//   });
//   const missing = candidates.filter((master) => {
//     const masterId = lower(ref(master.ROWID ?? master.rowid));
//     const empId = lower(field(master, "emp_id", "employee_id", "emp_code"));
//     if (payrollReady.has(masterId) || payrollReady.has(empId)) return false;
//     const doj = isoDateOf(
//       field(master, "joining_date", "date_of_join", "date_of_joining", "doj"),
//     );
//     const joiningYear = (doj.match(/(?:19|20)\d{2}/) || [])[0] || "";
//     return !(currentYear && joiningYear === currentYear);
//   });
//   if (!missing.length) return;
//   const names = missing
//     .map((master) => {
//       const id = String(
//         field(master, "emp_id", "employee_id", "emp_code") || "",
//       ).trim();
//       const name = String(field(master, "emp_name", "name") || "").trim();
//       return name ? `${id} - ${name}` : id;
//     })
//     .filter(Boolean);
//   throw new ApiError(
//     `Payroll data is not uploaded or updated for ${missing.length} employee(s) in ${cycle.name}. Eligibility List cannot be generated and the cycle cannot be activated until the missing payroll data is uploaded. Missing employees: ${names.join(", ")}.`,
//     409,
//     "ELIGIBILITY_PAYROLL_MISSING",
//   );
// }

// async function applyEligibilityCriteria(tables, body, actor) {
//   const cycleId = String(body.cycleId || body.appraisal_cycle_id || "").trim();
//   if (!cycleId) throw new ApiError("Appraisal cycle is required.", 400);

//   const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//   const cycle = cycles.find((item) => item.id === cycleId);
//   if (!cycle)
//     throw new ApiError("The selected appraisal cycle was not found.", 404);
//   // Check payroll before the status gate and before any Eligibility_List or
//   // audit writes, so every entry point reports the same prerequisite error.
//   const criteria = cleanCriteria(body);
//   await validatePayrollBeforeEligibility(tables, cycle, criteria);
//   if (
//     String(cycle.status || "")
//       .trim()
//       .toLowerCase() !== "active" ||
//     cycle.archived ||
//     cycle.hidden
//   ) {
//     throw new ApiError(
//       "Eligibility can be changed only for the Active appraisal cycle.",
//       409,
//     );
//   }
//   // Apply Criteria can be run again for the Active cycle (Edit Criteria → Apply):
//   // rows are re-evaluated against the new criteria and manual decisions are kept.

//   // Ensure all active employees have an initial Eligible row and retain
//   // existing inactive employees as visible Not Eligible rows.
//   await syncEligibilityRows(tables, cycle, actor);

//   const lowerList = (value) =>
//     (Array.isArray(value) ? value : [])
//       .map((item) =>
//         String(item ?? "")
//           .trim()
//           .toLowerCase(),
//       )
//       .filter(Boolean);
//   const departments = lowerList(body.departments);
//   const designations = lowerList(body.designations);
//   const excludedEmployees = lowerList(body.excludedEmployees);
//   const cutoff = isoDateOf(body.cutoffDate);
//   const statuses = lowerList(criteria.statuses);
//   const extraParameters = criteria.extraParameters;

//   const [masters, allEligibility, locations] = await Promise.all([
//     getAllRows(tables.employeeMaster),
//     getAllRows(tables.eligibility),
//     getAllRows(tables.locations),
//   ]);
//   const existingByMasterId = new Map(
//     allEligibility
//       .filter((row) => String(row.appraisal_cycle_id || "") === cycleId)
//       .map((row) => [String(row.employee_master_id || ""), row]),
//   );

//   const now = nowLocal();
//   const toInsert = [];
//   const toUpdate = [];
//   const added = [];
//   const updated = [];
//   const removedRows = [];
//   let evaluated = 0;
//   let excluded = 0;
//   let manualKept = 0;

//   for (const master of masters) {
//     const masterId = String(master.ROWID || master.rowid || "");
//     const empId = String(master.emp_id || "").trim();
//     if (!masterId || !empId) continue;
//     // A location cycle lists only that location's employees.
//     if (!inCycleLocation(cycle, master, locations)) continue;
//     const existing = existingByMasterId.get(masterId);
//     const active =
//       String(master.emp_status || master.status || "Active")
//         .trim()
//         .toLowerCase() === "active";

//     // Keep existing cycle rows for employees who became inactive after setup.
//     if (!active) {
//       if (existing && eligibilityStatusOf(existing) !== "Not Eligible") {
//         toUpdate.push({
//           ROWID: rowId(existing),
//           eligibility_status: "Not Eligible",
//           eligibility_reason: "Employee inactive",
//           eligibility_source: "System",
//           change_tag: "Changed",
//           evaluated_at: now,
//           updated_by: String(actor || "System").slice(0, 60),
//           eligibility_updated_at: now,
//         });
//         updated.push({
//           empId,
//           name: String(master.emp_name || master.name || ""),
//           oldStatus: eligibilityStatusOf(existing),
//           newStatus: "Not Eligible",
//         });
//       }
//       continue;
//     }

//     evaluated += 1;
//     if (
//       existing &&
//       String(existing.eligibility_source || "")
//         .trim()
//         .toLowerCase() === "manual"
//     ) {
//       manualKept += 1;
//       continue;
//     }

//     const reasons = [];
//     if (
//       departments.length &&
//       departments.includes(
//         String(master.department || master.organization || "")
//           .trim()
//           .toLowerCase(),
//       )
//     ) {
//       reasons.push("Department excluded");
//     }
//     if (
//       designations.length &&
//       designations.includes(
//         String(master.designation || "")
//           .trim()
//           .toLowerCase(),
//       )
//     ) {
//       reasons.push("Designation excluded");
//     }
//     if (excludedEmployees.includes(empId.toLowerCase()))
//       reasons.push("Employee excluded");
//     if (
//       statuses.length &&
//       statuses.includes(
//         String(master.emp_status || master.status || "Active")
//           .trim()
//           .toLowerCase(),
//       )
//     ) {
//       reasons.push("Status excluded");
//     }
//     for (const param of extraParameters) {
//       if (failsCriteriaParam(param, master)) {
//         reasons.push(`${param.label || param.field} excluded`);
//         break;
//       }
//     }
//     if (cutoff) {
//       const doj = isoDateOf(master.joining_date || master.date_of_join);
//       if (!doj) reasons.push("Missing DOJ");
//       else if (doj > cutoff) reasons.push("Joined after cutoff date");
//     }

//     const name = String(master.emp_name || master.name || "");
//     const decision = reasons.length ? "Not Eligible" : "Eligible";
//     if (reasons.length) {
//       excluded += 1;
//       // Employees who fail setup criteria must not be inserted into the
//       // Eligibility List. Remove legacy/system/criteria rows for them, but
//       // preserve deliberate manual inclusions.
//       if (
//         existing &&
//         String(existing.eligibility_source || "")
//           .trim()
//           .toLowerCase() !== "manual"
//       ) {
//         await deleteEligibilityRowsById(tables, [rowId(existing)]);
//         existingByMasterId.delete(masterId);
//         removedRows.push({ empId, name });
//       }
//       continue;
//     }
//     const values = {
//       appraisal_cycle_id: cycleId,
//       employee_master_id: masterId,
//       emp_id: empId,
//       eligibility_status: decision,
//       eligibility_reason: reasons.join(", ").slice(0, 50),
//       eligibility_source: "Criteria",
//       change_tag: existing ? "Changed" : "New",
//       evaluated_at: now,
//       updated_by: String(actor || "System").slice(0, 60),
//       eligibility_updated_at: now,
//     };
//     if (existing) {
//       if (
//         eligibilityStatusOf(existing) !== decision ||
//         String(existing.eligibility_reason || "") !==
//           values.eligibility_reason ||
//         String(existing.eligibility_source || "").toLowerCase() !== "criteria"
//       ) {
//         toUpdate.push({ ROWID: rowId(existing), ...values });
//         updated.push({
//           empId,
//           name,
//           oldStatus: eligibilityStatusOf(existing),
//           newStatus: decision,
//         });
//       }
//     } else {
//       toInsert.push(values);
//       added.push({ empId, name });
//     }
//   }

//   for (let index = 0; index < toUpdate.length; index += 1) {
//     await tables.eligibility.updateRow(toUpdate[index]);
//   }
//   for (let index = 0; index < toInsert.length; index += 100) {
//     await tables.eligibility.insertRows(toInsert.slice(index, index + 100));
//   }
//   // Persist a cycle-specific marker so the lock survives refreshes and
//   // remains associated with this cycle after its eligibility rows are cleared.
//   const previousCriteria = await readEligibilityCriteriaMeta(
//     tables,
//     cycle,
//   ).catch(() => null);
//   const previousOwn =
//     previousCriteria && !previousCriteria.inherited
//       ? previousCriteria.criteria
//       : null;
//   const auditDetailsBase = {
//     kind: "eligibility-criteria-applied",
//     action: "Apply Criteria completed",
//     cycleId,
//     cycleName: cycle.name,
//     evaluated,
//     added: added.length,
//     excluded,
//     removed: removedRows.length,
//   };
//   try {
//     await writeAudit(tables.audit, {
//       actor,
//       source: "eligibility_criteria",
//       batchId: cycleId,
//       cycle,
//       action: "Apply Criteria completed",
//       details: {
//         ...auditDetailsBase,
//         criteria,
//         changes: criteriaChanges(previousOwn, criteria),
//       },
//     });
//   } catch (criteriaSaveError) {
//     // The rows are already written: never fail the Apply because the criteria
//     // copy did not fit. Keep the lock marker without it.
//     console.error("Could not store the applied criteria:", criteriaSaveError);
//     await writeAudit(tables.audit, {
//       actor,
//       source: "eligibility_criteria",
//       batchId: cycleId,
//       cycle,
//       action: "Apply Criteria completed",
//       details: auditDetailsBase,
//     });
//   }
//   return {
//     cycleId,
//     cycleName: cycle.name,
//     criteriaApplied: true,
//     evaluated,
//     added: added.length,
//     updated: updated.length,
//     excluded,
//     kept: Math.max(0, evaluated - added.length - updated.length - manualKept),
//     manualKept,
//     addedRows: added,
//     updatedRows: updated,
//     removed: removedRows.length,
//     removedRows,
//   };
// }

// async function deleteEligibilityRowsById(tables, ids) {
//   const clean = ids.filter(Boolean);
//   for (let index = 0; index < clean.length; index += 100) {
//     await tables.eligibility.deleteRows(clean.slice(index, index + 100));
//   }
//   return clean.length;
// }

// // Explicit deletion is reserved for workflows that intentionally discard
// // eligibility data. Closing a cycle must never clear its Eligibility_List rows.
// async function clearEligibilityRows(tables, cycleId) {
//   const rows = await getAllRows(tables.eligibility);
//   const mine = rows.filter(
//     (row) => String(row.appraisal_cycle_id || "") === String(cycleId),
//   );
//   return deleteEligibilityRowsById(
//     tables,
//     mine.map((row) => rowId(row)),
//   );
// }

// function eligibilityStatusOf(row) {
//   // Empty primary aliases must not mask a populated legacy field.
//   const raw = String(
//     [row?.eligibility_status, row?.eligible_status, row?.eligibility].find(
//       (value) =>
//         value !== undefined && value !== null && String(value).trim() !== "",
//     ) ?? "",
//   )
//     .trim()
//     .toLowerCase()
//     .replace(/[ _-]+/g, "");
//   if (["eligible", "yes", "true", "1"].includes(raw)) return "Eligible";
//   if (["noteligible", "no", "false", "0", "ineligible"].includes(raw))
//     return "Not Eligible";
//   // An absent/unknown decision is not the same as an explicit Eligible choice.
//   return "Pending";
// }

// function shapeEligibilityRow(row, master, locations = []) {
//   const eligibilityStatus = eligibilityStatusOf(row);
//   return {
//     ...master,
//     ...row,
//     emp_id: String(master.emp_id || row.emp_id || ""),
//     empId: String(master.emp_id || row.emp_id || ""),
//     name: String(master.emp_name || master.name || ""),
//     designation: String(master.designation || ""),
//     // Eligibility_List rows can contain a blank/stale location field. Always
//     // display the canonical location from the linked Employee_Master record.
//     location: employeeLocationName(master, locations),
//     department: String(master.department || ""),
//     organization: String(master.department || ""),
//     doj: master.joining_date || master.date_of_join || "",
//     joining_date: master.joining_date || "",
//     status: String(master.emp_status || master.status || "Active"),
//         workStatus: String(master.work_status || master.employment_status || master.employee_status || ""),
//         workStatus: String(master.work_status || master.employment_status || master.employee_status || ""),
//     eligibility_status: eligibilityStatus,
//     eligible_status: eligibilityStatus,
//     eligibleReason: String(row.eligibility_reason || ""),
//     eligible_reason: String(row.eligibility_reason || ""),
//     eligibilitySource: String(row.eligibility_source || "Criteria"),
//     changeTag: String(row.change_tag || ""),
//     eligibilityUpdatedAt: row.eligibility_updated_at || row.MODIFIEDTIME || "",
//     manualOverride:
//       String(row.eligibility_source || "").toLowerCase() === "manual",
//     eligibilityRowId: rowId(row),
//     employeeMasterRowId: String(master.ROWID || master.rowid || ""),
//     appraisalCycleId: String(row.appraisal_cycle_id || ""),
//   };
// }

// // Eligibility records are never reconstructed from audit or Appraisal_Sheet.
// // Apply Criteria is the explicit operation that creates cycle roster rows.

// async function getEligibilityRows(tables, cycle, actor = "") {
//   const synced = {};
//   if (
//     String(cycle.status || "")
//       .trim()
//       .toLowerCase() === "active" &&
//     !cycle.archived
//   ) {
//     await syncEligibilityRows(tables, cycle, actor, synced);
//   }
//   // When the sync wrote nothing, the rows it read are still current.
//   const [masterRows, eligibilityRows, locations] =
//     synced.masterRows && !synced.changed
//       ? [
//           synced.masterRows,
//           synced.eligibilityRows,
//           await getAllRows(tables.locations),
//         ]
//       : await Promise.all([
//           getAllRows(tables.employeeMaster),
//           getAllRows(tables.eligibility),
//           getAllRows(tables.locations),
//         ]);
//   const masterById = new Map(
//     masterRows.map((row) => [String(row.ROWID || row.rowid || ""), row]),
//   );
//   const masterByEmpId = new Map(
//     masterRows
//       .map((row) => [
//         String(row.emp_id || "")
//           .trim()
//           .toLowerCase(),
//         row,
//       ])
//       .filter(([empId]) => empId),
//   );
//   // Eligibility_List is the source of truth for the selected cycle.
//   // Never repopulate it from audit criteria or Appraisal_Sheet on GET.
//   const rowsForDisplay = eligibilityRows;
//   const records = rowsForDisplay
//     .filter((row) => referenceId(row.appraisal_cycle_id) === String(cycle.id))
//     .map((row) => {
//       const master =
//         masterById.get(String(row.employee_master_id || "")) ||
//         masterByEmpId.get(
//           String(row.emp_id || "")
//             .trim()
//             .toLowerCase(),
//         );
//       // Defence in depth: never display a row whose linked Employee_Master
//       // record belongs to a different location than the selected cycle.
//       return master && inCycleLocation(cycle, master, locations)
//         ? shapeEligibilityRow(row, master, locations)
//         : null;
//     })
//     .filter(Boolean);
//   return {
//     records,
//     // The criteria panel / Add Employee picker must use the same location
//     // roster as this cycle, not the complete global Employee_Master table.
//     masterRecords: masterRows.filter((master) =>
//       inCycleLocation(cycle, master, locations),
//     ),
//     // Closed cycles do not run the Active-cycle sync. Read the persisted
//     // Apply marker / Criteria-sourced rows instead of reporting false and
//     // prompting HR to generate a list that already exists.
//     criteriaApplied:
//       records.length > 0 ||
//       (await eligibilityCriteriaWasApplied(tables, cycle.id, rowsForDisplay)),
//   };
// }

// async function saveEligibilityRow(tables, body, actor) {
//   const cycleId = String(body.cycleId || body.appraisal_cycle_id || "").trim();
//   const empId = String(body.empId || body.emp_id || "").trim();
//   if (!cycleId || !empId)
//     throw new ApiError("Appraisal cycle and employee ID are required.", 400);

//   const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//   const cycle = cycles.find((item) => item.id === cycleId);
//   if (!cycle)
//     throw new ApiError("The selected appraisal cycle was not found.", 404);
//   if (
//     String(cycle.status || "")
//       .trim()
//       .toLowerCase() !== "active" ||
//     cycle.archived ||
//     cycle.hidden
//   ) {
//     throw new ApiError(
//       "Eligibility can be changed only for the Active appraisal cycle.",
//       409,
//     );
//   }

//   const [masters, locations] = await Promise.all([
//     getAllRows(tables.employeeMaster),
//     getAllRows(tables.locations),
//   ]);
//   const master = masters.find(
//     (row) =>
//       String(row.emp_id || "")
//         .trim()
//         .toLowerCase() === empId.toLowerCase(),
//   );
//   if (!master)
//     throw new ApiError(
//       `Employee ${empId} was not found in Employee Master.`,
//       404,
//     );
//   if (
//     String(master.emp_status || master.status || "Active")
//       .trim()
//       .toLowerCase() !== "active"
//   ) {
//     throw new ApiError(
//       "Only Active employees can be saved in Eligibility List.",
//       409,
//     );
//   }

//   const masterId = String(master.ROWID || master.rowid || "");
//   const rows = await getAllRows(tables.eligibility);
//   const existing = rows.find(
//     (row) =>
//       referenceId(row.appraisal_cycle_id) === cycleId &&
//       lookupReferenceValues(row.employee_master_id).includes(String(masterId)),
//   );
//   if (!existing && !inCycleLocation(cycle, master, locations)) {
//     throw new ApiError(
//       `${empId} works in ${String(master.location || master.work_location || "another location").trim()}; this cycle is for ${cycle.location}.`,
//       409,
//     );
//   }
//   const rawEligible = String(body.eligible_status || body.eligible || "")
//     .trim()
//     .toLowerCase();
//   const eligible = ["eligible", "yes", "true"].includes(rawEligible)
//     ? "Eligible"
//     : ["not eligible", "noteligible", "no", "false"].includes(rawEligible)
//       ? "Not Eligible"
//       : "";
//   if (!eligible)
//     throw new ApiError("Eligibility must be Eligible or Not Eligible.", 400);

//   const source =
//     String(body.source || body.eligibility_source || "Manual")
//       .trim()
//       .toLowerCase() === "criteria"
//       ? "Criteria"
//       : "Manual";
//   const now = nowLocal();
//   const row = {
//     ...(existing ? { ROWID: rowId(existing) } : {}),
//     appraisal_cycle_id: cycleId,
//     employee_master_id: masterId,
//     emp_id: empId,
//     eligibility_status: eligible,
//     eligibility_reason: String(body.reason || body.eligibility_reason || "")
//       .trim()
//       .slice(0, 50),
//     eligibility_source: source,
//     change_tag: existing ? "Changed" : "New",
//     evaluated_at: now,
//     updated_by: String(actor || "Unknown user").slice(0, 60),
//     eligibility_updated_at: now,
//   };
//   const saved = existing
//     ? await tables.eligibility.updateRow(row)
//     : await tables.eligibility.insertRow(row);
//   return shapeEligibilityRow({ ...row, ...(saved || {}) }, master);
// }

// async function saveEligibilityRowsBatch(tables, body, actor) {
//   const cycleId = String(body.cycleId || body.appraisal_cycle_id || "").trim();
//   const records = Array.isArray(body.records) ? body.records : [];
//   if (!cycleId || !records.length)
//     throw new ApiError(
//       "Appraisal cycle and eligibility records are required.",
//       400,
//     );

//   const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//   const cycle = cycles.find((item) => item.id === cycleId);
//   if (!cycle)
//     throw new ApiError("The selected appraisal cycle was not found.", 404);
//   if (
//     String(cycle.status || "")
//       .trim()
//       .toLowerCase() !== "active" ||
//     cycle.archived ||
//     cycle.hidden
//   ) {
//     throw new ApiError(
//       "Eligibility can be changed only for the Active appraisal cycle.",
//       409,
//     );
//   }

//   const [masters, allEligibility, locations] = await Promise.all([
//     getAllRows(tables.employeeMaster),
//     getAllRows(tables.eligibility),
//     getAllRows(tables.locations),
//   ]);
//   const masterByEmpId = new Map(
//     masters.map((row) => [
//       String(row.emp_id || "")
//         .trim()
//         .toLowerCase(),
//       row,
//     ]),
//   );
//   const existingByMasterId = new Map(
//     allEligibility
//       .filter((row) => String(row.appraisal_cycle_id || "") === cycleId)
//       .map((row) => [String(row.employee_master_id || ""), row]),
//   );
//   const results = new Array(records.length);
//   const inserts = [];
//   const updates = [];

//   records.forEach((record, index) => {
//     const empId = String(record.empId || record.emp_id || "").trim();
//     try {
//       if (!empId) throw new ApiError("Employee ID is required.", 400);
//       const master = masterByEmpId.get(empId.toLowerCase());
//       if (!master)
//         throw new ApiError(
//           `Employee ${empId} was not found in Employee Master.`,
//           404,
//         );
//       if (
//         String(master.emp_status || master.status || "Active")
//           .trim()
//           .toLowerCase() !== "active"
//       ) {
//         throw new ApiError(
//           "Only Active employees can be saved in Eligibility List.",
//           409,
//         );
//       }
//       if (
//         !existingByMasterId.has(String(master.ROWID || master.rowid || "")) &&
//         !inCycleLocation(cycle, master, locations)
//       ) {
//         throw new ApiError(
//           `${empId} works in ${String(master.location || master.work_location || "another location").trim()}; this cycle is for ${cycle.location}.`,
//           409,
//         );
//       }
//       const rawEligible = String(
//         record.eligible_status || record.eligible || "",
//       )
//         .trim()
//         .toLowerCase();
//       const eligible = ["eligible", "yes", "true"].includes(rawEligible)
//         ? "Eligible"
//         : ["not eligible", "noteligible", "no", "false"].includes(rawEligible)
//           ? "Not Eligible"
//           : "";
//       if (!eligible)
//         throw new ApiError(
//           "Eligibility must be Eligible or Not Eligible.",
//           400,
//         );

//       const masterId = String(master.ROWID || master.rowid || "");
//       const existing = existingByMasterId.get(masterId);
//       const sourceValue = String(record.source || body.source || "Manual")
//         .trim()
//         .toLowerCase();
//       const source =
//         sourceValue === "criteria"
//           ? "Criteria"
//           : sourceValue === "system"
//             ? "System"
//             : "Manual";
//       const now = nowLocal();
//       const row = {
//         ...(existing ? { ROWID: rowId(existing) } : {}),
//         appraisal_cycle_id: cycleId,
//         employee_master_id: masterId,
//         emp_id: empId,
//         eligibility_status: eligible,
//         eligibility_reason: String(
//           record.reason || record.eligibility_reason || "",
//         )
//           .trim()
//           .slice(0, 50),
//         eligibility_source: source,
//         change_tag: existing ? "Changed" : "New",
//         evaluated_at: now,
//         updated_by: String(actor || "Unknown user").slice(0, 60),
//         eligibility_updated_at: now,
//       };
//       const item = { index, empId, master, row, existing };
//       if (existing) updates.push(item);
//       else inserts.push(item);
//     } catch (error) {
//       results[index] = {
//         empId,
//         ok: false,
//         reason: error?.message || "Eligibility save failed.",
//       };
//     }
//   });

//   const writeBatches = async (items, mode) => {
//     // Eligibility updates are cycle-critical. Write each row individually so
//     // a partially accepted Data Store batch cannot silently leave some rows
//     // Pending while the UI believes the entire batch succeeded.
//     for (const item of items) {
//       try {
//         const stored =
//           mode === "update"
//             ? await tables.eligibility.updateRow(item.row)
//             : await tables.eligibility.insertRow(item.row);
//         results[item.index] = {
//           empId: item.empId,
//           ok: true,
//           data: shapeEligibilityRow(
//             { ...item.row, ...(stored || {}) },
//             item.master,
//           ),
//         };
//       } catch (error) {
//         results[item.index] = {
//           empId: item.empId,
//           ok: false,
//           reason: error?.message || "Eligibility save failed.",
//         };
//       }
//     }
//   };

//   await writeBatches(inserts, "insert");
//   await writeBatches(updates, "update");
//   const rows = results.map(
//     (row, index) =>
//       row || {
//         empId: String(records[index]?.empId || records[index]?.emp_id || ""),
//         ok: false,
//         reason: "Eligibility record was not processed.",
//       },
//   );
//   const saved = rows.filter((row) => row.ok).length;
//   return {
//     cycleId,
//     saved,
//     failed: rows.length - saved,
//     total: rows.length,
//     rows,
//   };
// }

// function toCatalystDate(value) {
//   if (value === null || value === undefined || value === "") return "";
//   if (value instanceof Date && !Number.isNaN(value.getTime())) {
//     return value.toISOString().slice(0, 10);
//   }
//   const raw = String(value).trim();
//   if (!raw) return "";

//   // Catalyst Date columns expect YYYY-MM-DD, not an empty string or timestamp.
//   const iso = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/);
//   if (iso) return iso[1];

//   const dmy = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
//   if (dmy) {
//     const day = Number(dmy[1]);
//     const month = Number(dmy[2]);
//     const year = Number(dmy[3]);
//     const date = new Date(Date.UTC(year, month - 1, day));
//     if (
//       date.getUTCFullYear() === year &&
//       date.getUTCMonth() === month - 1 &&
//       date.getUTCDate() === day
//     ) {
//       return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
//     }
//   }

//   const parsed = new Date(raw);
//   return Number.isNaN(parsed.getTime())
//     ? ""
//     : parsed.toISOString().slice(0, 10);
// }

// function normalizePersonKey(value) {
//   return String(value || "")
//     .trim()
//     .toLowerCase()
//     .replace(/\s+/g, " ");
// }

// // Returns a function that turns any reference to an employee - Employee_Master
// // ROWID, "EMP002 - Ashok Kumar", "EMP002", or a name / email - into their
// // Employee ID ("EMP002"), or "" when it matches no one. A name or email only
// // counts when exactly one employee has it, so an ambiguous name never picks
// // the wrong person. The lookups are built once for a whole Generate run.
// function employeeIdResolver(masterRows) {
//   const byRowId = new Map();
//   const byEmpId = new Map();
//   const byOther = new Map();
//   masterRows.forEach((row) => {
//     const empId = String(row.emp_id || "").trim();
//     if (!empId) return;
//     const rowIdValue = String(row.ROWID || row.rowid || "");
//     if (rowIdValue) byRowId.set(rowIdValue, empId);
//     const idKey = normalizePersonKey(empId);
//     if (!byEmpId.has(idKey)) byEmpId.set(idKey, empId);
//     new Set(
//       [row.name, row.emp_name, row.full_name, row.email_id, row.email]
//         .map(normalizePersonKey)
//         .filter(Boolean),
//     ).forEach((key) => {
//       byOther.set(
//         key,
//         byOther.has(key) && byOther.get(key) !== empId ? null : empId,
//       );
//     });
//   });
//   return (value) => {
//     const raw = String(value ?? "").trim();
//     if (!raw) return "";
//     return (
//       byRowId.get(raw) ||
//       byEmpId.get(normalizePersonKey(raw.split(/\s+-\s+/)[0])) ||
//       byOther.get(normalizePersonKey(raw)) ||
//       ""
//     );
//   };
// }

// // STRICT version of employeeIdResolver, used for the Comp Manager. A person
// // counts only when they really exist in Employee_Master:
// //   - an Employee_Master ROWID or an Employee ID ("EMP002") that exists;
// //   - "EMP002 - Ashok Kumar": the ID must exist AND the name must be the same
// //     as that employee's name in Employee_Master (otherwise it is not them);
// //   - a bare name / email that belongs to exactly one employee.
// // Anything else returns "" (not assigned). Nothing is ever kept as free text.
// function strictEmployeeIdResolver(masterRows) {
//   const nameKey = (v) =>
//     String(v || "")
//       .toLowerCase()
//       .replace(/[^a-z0-9]/g, "");
//   const byRowId = new Map();
//   const byEmpId = new Map();
//   const nameOfId = new Map();
//   const byOther = new Map();
//   masterRows.forEach((row) => {
//     const empId = String(row.emp_id || "").trim();
//     if (!empId) return;
//     const rowIdValue = String(row.ROWID || row.rowid || "");
//     if (rowIdValue) byRowId.set(rowIdValue, empId);
//     const idKey = normalizePersonKey(empId);
//     if (!byEmpId.has(idKey)) {
//       byEmpId.set(idKey, empId);
//       nameOfId.set(idKey, nameKey(row.emp_name || row.name || row.full_name));
//     }
//     new Set(
//       [row.name, row.emp_name, row.full_name, row.email_id, row.email]
//         .map(nameKey)
//         .filter(Boolean),
//     ).forEach((key) => {
//       byOther.set(
//         key,
//         byOther.has(key) && byOther.get(key) !== empId ? null : empId,
//       );
//     });
//   });
//   return (value) => {
//     const raw = String(value ?? "").trim();
//     if (!raw) return "";
//     if (byRowId.has(raw)) return byRowId.get(raw);
//     const pair = raw.match(/^\s*(.+?)\s+-\s+(.+?)\s*$/);
//     if (pair) {
//       const idKey = normalizePersonKey(pair[1]);
//       const id = byEmpId.get(idKey);
//       const masterName = nameOfId.get(idKey);
//       return id && masterName && nameKey(pair[2]) === masterName ? id : "";
//     }
//     return (
//       byEmpId.get(normalizePersonKey(raw)) || byOther.get(nameKey(raw)) || ""
//     );
//   };
// }

// function resolveEmployeeReference(value, masterRows) {
//   const raw = String(value ?? "").trim();
//   if (!raw) return "";
//   const exactRowId = masterRows.find(
//     (row) => String(row.ROWID || row.rowid || "") === raw,
//   );
//   if (exactRowId) return String(exactRowId.ROWID || exactRowId.rowid);

//   const key = normalizePersonKey(raw);
//   // Delegation values are "EMP002 - Ashok Kumar": match the employee ID part.
//   const empIdKey = normalizePersonKey(raw.split(/\s+-\s+/)[0]);
//   const byEmpId = masterRows.find(
//     (row) => normalizePersonKey(row.emp_id) === empIdKey,
//   );
//   if (byEmpId) return String(byEmpId.ROWID || byEmpId.rowid || "");
//   const matched = masterRows.find((row) => {
//     const candidates = [
//       row.emp_id,
//       row.employee_id,
//       row.name,
//       row.emp_name,
//       row.full_name,
//       row.email_id,
//       row.email,
//       row.appraiser_tech_ed,
//     ];
//     return candidates.some(
//       (candidate) => normalizePersonKey(candidate) === key,
//     );
//   });
//   return matched ? String(matched.ROWID || matched.rowid || "") : "";
// }

// /* ---------- Archive: Appraisal Sheet -> Payroll Data ----------
//    Archiving a cycle moves its final Appraisal Sheet values into that cycle's
//    Payroll_Data row per employee (upsert on employee + cycle), keeps a full
//    copy of every sheet row in Appraisal_Audit (source "sheet_archive"), then
//    removes the cycle's Appraisal_Sheet rows. The next cycle reads its previous
//    values (PB / RB to be paid, target PB, previous CTC) from this payroll row.
//    Nothing is removed unless every row was written to Payroll_Data first. */
// const SHEET_ARCHIVE_SOURCE = "sheet_archive";
// // ---- Hike % <-> Hike Amount (same rule as src/lib/hike-math.js) ----
// function roundHikePct(value) {
//   const n = Number(value);
//   if (!Number.isFinite(n)) return 0;
//   return (
//     (Math.sign(n) * Math.round(Number((Math.abs(n) * 100).toFixed(6)))) / 100
//   );
// }
// function hikePctFromAmount(base, amount) {
//   const b = Number(base) || 0;
//   return b ? roundHikePct(((Number(amount) || 0) / b) * 100) : 0;
// }
// // Typed Hike %: amount = base x % / 100, rounded to the nearest 100 (half rounds up).
// function hikeAmountFromPct(base, pct) {
//   const hundreds = Number(
//     (((Number(base) || 0) * (Number(pct) || 0)) / 100 / 100).toFixed(8),
//   );
//   return Math.round(hundreds) * 100;
// }

// const SHEET_ARCHIVE_MARK = "Appraisal Sheet moved to Payroll Data";

// function sheetNumber(row, column) {
//   const raw = row[column];
//   if (raw === undefined || raw === null || String(raw).trim() === "")
//     return null;
//   const value = Number(String(raw).replace(/[₹,%\s]/g, ""));
//   return Number.isFinite(value) ? value : null;
// }

// // Catalyst BIGINT money columns store whole rupees. Excel may provide
// // values as decimal strings (for example "12,331,203.00"), and arithmetic
// // can introduce tiny floating-point fractions. Normalize to the nearest rupee
// // before sending the value to Catalyst.
// function bigintMoneyValue(raw, fieldName) {
//   if (raw === undefined || raw === null || String(raw).trim() === "")
//     return null;
//   const cleaned = String(raw).replace(/[₹,\s]/g, "").trim();
//   const value = Number(cleaned);
//   if (!Number.isFinite(value)) {
//     throw new ApiError(
//       `${fieldName} must be a valid numeric amount.`,
//       400,
//     );
//   }
//   const wholeRupees = Math.round(value);
//   if (!Number.isSafeInteger(wholeRupees)) {
//     throw new ApiError(
//       `${fieldName} exceeds the supported integer range.`,
//       400,
//     );
//   }
//   return wholeRupees;
// }

// // Appraisal_Sheet columns -> Payroll_Data columns for one employee.
// function payrollValuesFromSheet(row) {
//   const base = sheetNumber(row, "current_annual_base_pay");
//   const hikeAmount = sheetNumber(row, "hike_amount");
//   const hikePct = sheetNumber(row, "hike_pct");
//   const pb = sheetNumber(row, "allocated_pb_amount");
//   const rb = sheetNumber(row, "new_rb");
//   const joining = sheetNumber(row, "joining_bonus");
//   const targetNext = sheetNumber(row, "target_pb_next_year");
//   const criteria = String(
//     row.target_PB_criteria ?? row.target_pb_criteria ?? "",
//   ).trim();
//   const values = {};
//   if (base !== null) values.current_annual_base_pay = base;
//   if (hikeAmount !== null) values.hike_amount = Math.round(hikeAmount);
//   if (hikePct !== null) values.hike_pct = hikePct;
//   const newBase = base !== null ? base + (hikeAmount || 0) : null;
//   if (newBase !== null) values.new_base_pay = newBase;
//   // PB / RB decided in this cycle are what the next cycle shows as "to be paid".
//   if (pb !== null) {
//     values.performance_bonus = Math.round(pb);
//     values.pb_to_be_paid = pb;
//   }
//   if (rb !== null) {
//     values.retention_bonus = Math.round(rb);
//     values.rb_to_be_paid = rb;
//   }
//   if (joining !== null) values.joining_bonus = Math.round(joining);
//   if (pb !== null || rb !== null || joining !== null) {
//     values.total_bonus = Math.round((pb || 0) + (rb || 0) + (joining || 0));
//   }
//   if (newBase !== null)
//     values.total_CTC_with_rewards = newBase + (pb || 0) + (rb || 0);
//   if (targetNext !== null)
//     values.target_performance_bonus_for_next_year = targetNext;
//   if (criteria) values.target_pb_criteria = criteria.slice(0, 100);
//   const name = String(row.name || "").trim();
//   if (name) values.emp_name = name.slice(0, 100);
//   return values;
// }

// // Copies a cycle's Delegation (Comp Manager / Appraiser Tech ED per employee)
// // into Previous_Delegation, where the next cycle's Delegation screen reads its
// // Previous columns. Upsert on employee + cycle, so archiving again or an
// // earlier Historical Import never duplicates rows. Delegation is kept.
// async function copyDelegationToHistory(tables, cycle, actor) {
//   const ref = (value) =>
//     String(
//       value && typeof value === "object"
//         ? (value.ROWID ?? value.rowid ?? value.id ?? "")
//         : (value ?? ""),
//     ).trim();
//   const cycleId = String(cycle.id);
//   const [delegationRows, historyRows] = await Promise.all([
//     getAllRows(tables.delegation),
//     getAllRows(tables.previousDelegation),
//   ]);
//   // Newest Delegation row per employee wins when duplicates exist.
//   const latest = new Map();
//   delegationRows
//     .filter((row) => ref(row.cycle_id) === cycleId && ref(row.emp_id))
//     .sort((a, b) =>
//       String(a.MODIFIEDTIME || "").localeCompare(String(b.MODIFIEDTIME || "")),
//     )
//     .forEach((row) => latest.set(ref(row.emp_id), row));
//   if (!latest.size) return { copied: 0, inserted: 0, updated: 0 };

//   const historyByMaster = new Map();
//   historyRows
//     .filter((row) => ref(row.cycle_id) === cycleId)
//     .forEach((row) => historyByMaster.set(ref(row.emp_id), row));
//   const now = nowLocal();
//   const inserts = [];
//   const updates = [];
//   latest.forEach((row, masterId) => {
//     const values = {
//       cycle_id: cycleId,
//       emp_id: masterId,
//       comp_manager: String(row.comp_manager || "")
//         .trim()
//         .slice(0, 100),
//       appraiser_tech_ed: String(row.appraiser_tech_ed || "")
//         .trim()
//         .slice(0, 100),
//       updated_by: String(actor || "").slice(0, 100),
//       updated_at: now,
//     };
//     const existing = historyByMaster.get(masterId);
//     if (existing) updates.push({ ROWID: rowId(existing), ...values });
//     else inserts.push(values);
//   });
//   for (let index = 0; index < updates.length; index += 100) {
//     await tables.previousDelegation.updateRows(
//       updates.slice(index, index + 100),
//     );
//   }
//   for (let index = 0; index < inserts.length; index += 100) {
//     await tables.previousDelegation.insertRows(
//       inserts.slice(index, index + 100),
//     );
//   }
//   return {
//     copied: latest.size,
//     inserted: inserts.length,
//     updated: updates.length,
//   };
// }

// // beforeWrite (optional) runs once the sheet has passed its checks and
// // before anything is written, so a failed check still changes nothing.
// async function moveSheetToPayroll(tables, cycle, actor, beforeWrite = null) {
//   const ref = (value) =>
//     String(
//       value && typeof value === "object"
//         ? (value.ROWID ?? value.rowid ?? value.id ?? "")
//         : (value ?? ""),
//     ).trim();
//   const [sheetRows, payrollRows, masterRows] = await Promise.all([
//     getAllRows(tables.employees),
//     getAllRows(tables.payroll),
//     getAllRows(tables.employeeMaster),
//   ]);
//   const cycleRows = sheetRows.filter(
//     (row) => ref(row.cycle_id) === String(cycle.id),
//   );
//   if (!cycleRows.length)
//     return { moved: 0, inserted: 0, updated: 0, removed: 0 };

//   const masterIdByEmpId = new Map(
//     masterRows.map((row) => [
//       String(row.emp_id || "")
//         .trim()
//         .toLowerCase(),
//       rowId(row),
//     ]),
//   );
//   const payrollByMaster = new Map();
//   payrollRows
//     .filter((row) => ref(row.appraisal_cycle_name) === String(cycle.id))
//     .forEach((row) => payrollByMaster.set(ref(row.emp_id), row));

//   const missing = [];
//   const inserts = [];
//   const updates = [];
//   const seen = new Set();
//   for (const row of cycleRows) {
//     const masterId =
//       ref(row.emp_master_row_id) ||
//       masterIdByEmpId.get(
//         String(row.emp_id || "")
//           .trim()
//           .toLowerCase(),
//       ) ||
//       "";
//     if (!masterId) {
//       missing.push(String(row.emp_id || rowId(row)));
//       continue;
//     }
//     // Duplicate sheet rows for one employee: the first one written wins.
//     if (seen.has(masterId)) continue;
//     seen.add(masterId);
//     const values = {
//       ...payrollValuesFromSheet(row),
//       // Payroll_Data stores the appraisal year in fy_year; History reads
//       // appraisal_year first and falls back to this existing column.
//       fy_year: String(cycle.name || "").slice(0, 20),
//       emp_id: masterId,
//       appraisal_cycle_name: String(cycle.id),
//     };
//     const existing = payrollByMaster.get(masterId);
//     if (existing) updates.push({ ROWID: rowId(existing), ...values });
//     else inserts.push(values);
//   }
//   if (missing.length) {
//     throw new ApiError(
//       `Cannot archive ${cycle.name}: ${missing.length} Appraisal Sheet row(s) have no Employee Master record (${missing.slice(0, 10).join(", ")}). Nothing was changed.`,
//       409,
//     );
//   }
//   if (beforeWrite) await beforeWrite();

//   // 1. Full copy of every sheet row, so nothing on the sheet is lost.
//   const now = nowLocal();
//   const snapshots = cycleRows.map((row) => ({
//     emp_id: String(row.emp_id || "").slice(0, 10),
//     employee_name: String(row.name || "").slice(0, 30),
//     field_name: "Sheet archived",
//     old_value: "",
//     new_value: "",
//     changed_by: String(actor || "").slice(0, 50),
//     changed_at: now,
//     source: SHEET_ARCHIVE_SOURCE,
//     batch_id: String(cycle.id),
//     appraisal_year: String(cycle.name || "").slice(0, 30),
//     details: JSON.stringify({
//       kind: "sheet-archive",
//       cycleId: cycle.id,
//       cycleName: cycle.name,
//       row,
//     }).slice(0, 10000),
//   }));
//   for (let index = 0; index < snapshots.length; index += 100) {
//     await tables.audit.insertRows(snapshots.slice(index, index + 100));
//   }

//   // 2. Final values into Payroll_Data (upsert on employee + cycle).
//   for (let index = 0; index < updates.length; index += 100) {
//     await tables.payroll.updateRows(updates.slice(index, index + 100));
//   }
//   for (let index = 0; index < inserts.length; index += 100) {
//     await tables.payroll.insertRows(inserts.slice(index, index + 100));
//   }

//   // 3. Remove the cycle's rows from the Appraisal Sheet.
//   const ids = cycleRows.map(rowId).filter(Boolean);
//   for (let index = 0; index < ids.length; index += 100) {
//     await tables.employees.deleteRows(ids.slice(index, index + 100));
//   }
//   return {
//     moved: cycleRows.length,
//     inserted: inserts.length,
//     updated: updates.length,
//     removed: ids.length,
//   };
// }

// // Delegation can hold more than one row for an employee and cycle. Every
// // reader in Generate must use the same one: the most recently saved row
// // (updated_at / MODIFIEDTIME, then the later ROWID).
// function delegationTime(value) {
//   // Catalyst system times look like "2026-12-03 10:15:30:123"; updated_at is
//   // written by different functions in different shapes. Normalise to ms.
//   const text = String(value ?? "").trim();
//   if (!text) return 0;
//   const m = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
//   const parsed = Date.parse(m ? m[1] + "T" + m[2] + "Z" : text);
//   return Number.isFinite(parsed) ? parsed : 0;
// }
// function delegationRecency(row) {
//   return (
//     delegationTime(row?.MODIFIEDTIME ?? row?.modifiedtime) ||
//     delegationTime(row?.updated_at) ||
//     delegationTime(row?.CREATEDTIME ?? row?.createdtime)
//   );
// }
// function isNewerDelegationRow(candidate, current) {
//   if (!current) return true;
//   const a = delegationRecency(candidate);
//   const b = delegationRecency(current);
//   if (a !== b) return a > b;
//   return (
//     Number(candidate?.ROWID || candidate?.rowid || 0) >=
//     Number(current?.ROWID || current?.rowid || 0)
//   );
// }

// // Compare a value already stored on a sheet row with the value generation
// // would write, ignoring type/format noise (number vs text, date vs date-time).
// function sameSheetValue(stored, next) {
//   const a =
//     stored === undefined || stored === null ? "" : String(stored).trim();
//   const b = next === undefined || next === null ? "" : String(next).trim();
//   if (a === b) return true;
//   if (
//     a !== "" &&
//     b !== "" &&
//     Number.isFinite(Number(a)) &&
//     Number.isFinite(Number(b))
//   ) {
//     // Whole numbers of 16+ digits (for example the 17-digit Employee_Master
//     // ROWID stored in Appraiser Tech-ED) cannot be compared as numbers: two
//     // different IDs that are close together round to the same number, so a
//     // changed Tech-ED looked "unchanged" and Generate said "up to date".
//     // The values already differ as text, so treat them as different.
//     if (/^[+-]?\d{16,}$/.test(a) || /^[+-]?\d{16,}$/.test(b)) return false;
//     return Number(a) === Number(b);
//   }
//   if (/^\d{4}-\d{2}-\d{2}/.test(a) && /^\d{4}-\d{2}-\d{2}/.test(b)) {
//     return a.slice(0, 10) === b.slice(0, 10);
//   }
//   return false;
// }

// /* Validate Designation Master before any Appraisal_Sheet writes.
//    Mirrors designationmasterapi's read-only appraisal rules: S/M/G require
//    active mapped next designations; F (Free Select) is complete by definition. */
// async function validateGenerationDesignations(
//   tables,
//   cycle,
//   eligibleRows,
//   employeeMasterById,
// ) {
//   let designationRows;
//   try {
//     designationRows = await getAllRows(tables.designations);
//   } catch (primaryError) {
//     try {
//       designationRows = await getAllRows(tables.designationFallback);
//     } catch (fallbackError) {
//       throw new ApiError(
//         "Designation Master could not be checked. Verify that its Designations table is available before generating the Appraisal Sheet.",
//         409,
//       );
//     }
//   }
//   const [nextRows, groupRows, memberRows, configRows] = await Promise.all([
//     getAllRows(tables.designationNext),
//     getAllRows(tables.designationGroups),
//     getAllRows(tables.designationGroupMembers),
//     getAllRows(tables.designationConfig),
//   ]);
//   // Exceptional cycles reuse the same-year Annual designation rules.
//   // Designation Master auto-sync can create blank rows for a new Exceptional
//   // cycle; those rows are not a second set of HR-configured promotion rules.
//   let designationCycleId = String(cycle.id);
//   if (cycleTypeOf(cycle.name) === "Exceptional") {
//     const cycleRows = (await getAllRows(tables.cycles)).map(normalizeCycle);
//     const annualSource = cycleRows
//       .filter(
//         (candidate) =>
//           cycleTypeOf(candidate.name) === "Annual" &&
//           cycleYear(candidate) === cycleYear(cycle) &&
//           cycleLocationKey(candidate) === cycleLocationKey(cycle) &&
//           !candidate.archived &&
//           !candidate.hidden,
//       )
//       .sort(
//         (a, b) => Number(b.status === "Active") - Number(a.status === "Active"),
//       )[0];
//     if (annualSource?.id) designationCycleId = String(annualSource.id);
//   }
//   const cycleId = designationCycleId;
//   const inCycle = designationRows.filter(
//     (row) => String(row.cycle_id || "") === cycleId,
//   );
//   const active = (row) =>
//     !["inactive", "false", "0", "no"].includes(
//       String(row.status ?? "Active")
//         .trim()
//         .toLowerCase(),
//     );
//   const ref = (value) => {
//     if (value && typeof value === "object")
//       return String(
//         value.ROWID ?? value.rowid ?? value.id ?? value.value ?? "",
//       ).trim();
//     return String(value ?? "").trim();
//   };
//   const options = { S: false, M: false, G: false, F: false };
//   configRows.forEach((row) => {
//     const type = String(row.type || "")
//       .trim()
//       .toUpperCase();
//     if (Object.prototype.hasOwnProperty.call(options, type)) {
//       options[type] = active(row);
//     }
//   });
//   if (!configRows.length)
//     Object.keys(options).forEach((type) => {
//       options[type] = true;
//     });

//   const byName = new Map();
//   const byId = new Map(
//     inCycle.map((row) => [String(row.ROWID || row.rowid || ""), row]),
//   );
//   inCycle.forEach((row) => {
//     const name = String(row.name || "")
//       .trim()
//       .toLowerCase();
//     if (name && !byName.has(name)) byName.set(name, row);
//   });
//   const groupMembers = new Map();
//   memberRows.forEach((row) => {
//     const groupId = ref(row.group_id);
//     if (!groupMembers.has(groupId)) groupMembers.set(groupId, []);
//     groupMembers.get(groupId).push(ref(row.des_id));
//   });
//   const missing = [];
//   eligibleRows.forEach((employee) => {
//     const masterId = String(employee.employeeMasterRowId || "");
//     const master = employeeMasterById.get(masterId);
//     const designation = String(
//       employee.designation || master?.designation || "",
//     ).trim();
//     const row = byName.get(designation.toLowerCase());
//     if (!designation || !row || !active(row)) {
//       missing.push({
//         empId: String(employee.empId || ""),
//         designation,
//         reason: "not present as an active designation in Designation Master",
//       });
//       return;
//     }
//     const type = String(row.next_type || "")
//       .trim()
//       .toUpperCase();
//     if (!type || !options[type]) {
//       missing.push({
//         empId: String(employee.empId || ""),
//         designation,
//         reason: "next designation type is not configured or enabled",
//       });
//       return;
//     }
//     if (type === "F") return;
//     let nextIds = [];
//     if (type === "S") {
//       const id = ref(row.single_next_designation);
//       if (id) nextIds = [id];
//     } else if (type === "M") {
//       nextIds = nextRows
//         .filter(
//           (item) =>
//             ref(item.designation_id) === String(row.ROWID || row.rowid || ""),
//         )
//         .map((item) => ref(item.next_id));
//     } else if (type === "G") {
//       const groupId = ref(row.group_id);
//       const groupExists = groupRows.some(
//         (item) =>
//           String(item.ROWID || item.rowid || "") === groupId && active(item),
//       );
//       if (groupExists) nextIds = groupMembers.get(groupId) || [];
//     }
//     const hasActiveNext = nextIds.some((id) => {
//       const next = byId.get(id);
//       return Boolean(next && active(next));
//     });
//     if (!hasActiveNext) {
//       missing.push({
//         empId: String(employee.empId || ""),
//         designation,
//         reason:
//           "no active next designation is mapped (or the mapped designation is inactive)",
//       });
//     }
//   });
//   if (missing.length) {
//     const details = missing
//       .slice(0, 30)
//       .map(
//         (item) =>
//           `${item.empId || "Unknown employee"} — ${item.designation || "Blank designation"} (${item.reason})`,
//       );
//     throw new ApiError(
//       `Designation Master validation failed for ${missing.length} eligible employee(s): ${details.join("; ")}${missing.length > 30 ? "; ..." : ""}. Update Designation Master and map a next designation or choose Free Select.`,
//       409,
//     );
//   }
// }

// async function generateAppraisalSheet(
//   tables,
//   cycle,
//   actor,
//   writeDeadline = 0,
//   options = {},
// ) {
//   if (!cycle?.id)
//     throw new ApiError(
//       "Select an appraisal cycle before generating the sheet.",
//       400,
//     );
//   if (
//     String(cycle.status || "")
//       .trim()
//       .toLowerCase() !== "active" ||
//     cycle.archived ||
//     cycle.hidden
//   ) {
//     throw new ApiError(
//       "Generate the Appraisal Sheet only for the Active appraisal cycle.",
//       409,
//     );
//   }

//   const eligibilityResult = await getEligibilityRows(tables, cycle, actor);
//   const cycleEligibilityRows = eligibilityResult.records;
//   // Only employees whose decision is still Pending should block generation.
//   // Explicit Not Eligible decisions are valid and are intentionally excluded
//   // from the generated sheet; legacy eligible_status/eligibility aliases are
//   // normalized by eligibilityStatusOf() as well.
//   const pendingRows = cycleEligibilityRows.filter(
//     (row) => eligibilityStatusOf(row) === "Pending",
//   );
//   if (pendingRows.length) {
//     const pendingIds = pendingRows
//       .map((row) => String(row.empId || row.emp_id || "").trim())
//       .filter(Boolean);
//     const sample = pendingIds.length
//       ? ` Pending employee IDs: ${pendingIds.slice(0, 20).join(", ")}${pendingIds.length > 20 ? ", ..." : ""}.`
//       : "";
//     throw new ApiError(
//       `Apply eligibility criteria for this cycle before generating the Appraisal Sheet. ${pendingRows.length} active employee(s) still need evaluation.${sample}`,
//       409,
//     );
//   }
//   const eligibleRows = cycleEligibilityRows.filter(
//     (row) => eligibilityStatusOf(row) === "Eligible",
//   );
//   if (!eligibleRows.length) {
//     throw new ApiError(
//       "No eligible active employees were found for this cycle. Check the Eligibility List and criteria.",
//       409,
//     );
//   }
//   // Eligibility sync already loaded the complete Employee_Master roster.
//   // The route also loaded the cycle master to resolve this cycle. Reuse both
//   // snapshots instead of scanning those large tables a second time.
//   const employeeMasterRows = Array.isArray(eligibilityResult.masterRecords)
//     ? eligibilityResult.masterRecords
//     : await getAllRows(tables.employeeMaster);
//   const allCycles = Array.isArray(options.allCycles)
//     ? options.allCycles
//     : (await getAllRows(tables.cycles)).map(normalizeCycle);
//   const [sheetRows, payrollRows, feedbackRows, delegationRows, locationRows] =
//     await Promise.all([
//       getAllRows(tables.employees),
//       getAllRows(tables.payroll),
//       getAllRows(tables.feedback),
//       getAllRows(tables.delegation),
//       getAllRows(tables.locations),
//     ]);

//   // Check saved Tech-ED Delegation before payroll/feedback validation so that
//   // an incomplete Delegation is reported directly instead of being masked by
//   // a separate missing-feedback error. Employee_Master defaults are not proof
//   // that the current cycle's Delegation assignment was saved.
//   const readDelegationField = (row, ...names) => {
//     const keys = Object.keys(row || {});
//     for (const name of names) {
//       const actual = keys.find(
//         (key) => key.toLowerCase() === String(name).toLowerCase(),
//       );
//       if (
//         actual !== undefined &&
//         row[actual] !== null &&
//         row[actual] !== undefined
//       ) {
//         return row[actual];
//       }
//     }
//     return "";
//   };
//   const normalizeDelegationKey = (value) =>
//     String(value ?? "")
//       .trim()
//       .toLowerCase();
//   const masterByEmpId = new Map();
//   employeeMasterRows.forEach((row) => {
//     const id = readDelegationField(row, "emp_id", "employee_id");
//     if (id) masterByEmpId.set(normalizeDelegationKey(id), row);
//   });
//   const currentCycleDelegations = delegationRows.filter(
//     (row) =>
//       normalizeDelegationKey(
//         readDelegationField(row, "cycle_id", "appraisal_cycle_id"),
//       ) === normalizeDelegationKey(cycle.id),
//   );
//   const missingSavedTechEd = [];
//   eligibleRows.forEach((employee) => {
//     const empId = String(employee.empId || employee.emp_id || "").trim();
//     const master = masterByEmpId.get(normalizeDelegationKey(empId));
//     const masterId = normalizeDelegationKey(
//       employee.employeeMasterRowId ||
//         employee.employee_master_row_id ||
//         master?.ROWID ||
//         master?.rowid,
//     );
//     const employeeKey = normalizeDelegationKey(empId);
//     const saved = currentCycleDelegations
//       .filter((row) => {
//         const employeeKeys = [
//           readDelegationField(row, "emp_id"),
//           readDelegationField(row, "employee_id"),
//           readDelegationField(row, "emp_master_row_id"),
//           readDelegationField(row, "employee_master_row_id"),
//         ]
//           .map(normalizeDelegationKey)
//           .filter(Boolean);
//         return (
//           (masterId && employeeKeys.includes(masterId)) ||
//           (employeeKey && employeeKeys.includes(employeeKey))
//         );
//       })
//       .reduce(
//         (latest, row) => (isNewerDelegationRow(row, latest) ? row : latest),
//         undefined,
//       );
//     const techEd = readDelegationField(
//       saved,
//       "appraiser_tech_ed",
//       "appraiser_tech_ed_id",
//     );
//     // Delegation stores the selected Tech-ED as Employee ID/name text. Resolve
//     // it against Employee_Master, but never fall back to a previous cycle.
//     if (!saved || !resolveEmployeeReference(techEd, employeeMasterRows)) {
//       const employeeName = String(
//         employee.name ||
//           employee.emp_name ||
//           master?.emp_name ||
//           master?.name ||
//           "",
//       ).trim();
//       missingSavedTechEd.push(
//         employeeName
//           ? `${empId} - ${employeeName}`
//           : empId || "Unknown employee",
//       );
//     }
//   });
//   if (missingSavedTechEd.length) {
//     throw new ApiError(
//       `Appraisal Sheet cannot be generated. Appraiser Tech-ED is missing or invalid in the current cycle's Delegation for: ${missingSavedTechEd.slice(0, 30).join(", ")}${missingSavedTechEd.length > 30 ? ", ..." : ""}. Save a valid Appraiser Tech-ED assignment in Delegation for every eligible employee.`,
//       409,
//     );
//   }
//   const cycleKeys = new Set(
//     [cycle.id, cycle.name]
//       .map((value) =>
//         String(value || "")
//           .trim()
//           .toLowerCase(),
//       )
//       .filter(Boolean),
//   );
//   const referenceText = (value) => {
//     if (value && typeof value === "object") {
//       return String(
//         value.ROWID ??
//           value.rowid ??
//           value.id ??
//           value.ID ??
//           value.value ??
//           value.emp_id ??
//           value.employee_id ??
//           value.cycle_name ??
//           value.appraisal_cycle_name ??
//           "",
//       ).trim();
//     }
//     return String(value ?? "").trim();
//   };
//   // Catalyst field names can preserve Excel header casing (emp_ID,
//   // CostCenter_Client). Match aliases case-insensitively.
//   const fieldValue = (row, ...names) => {
//     const keys = Object.keys(row || {});
//     for (const name of names) {
//       const actual = keys.find(
//         (key) => key.toLowerCase() === String(name).toLowerCase(),
//       );
//       if (
//         actual !== undefined &&
//         row[actual] !== null &&
//         row[actual] !== undefined
//       ) {
//         return row[actual];
//       }
//     }
//     return undefined;
//   };
//   const payrollByMasterId = new Map();
//   const payrollBaseSourceByMasterId = new Map();
//   const payrollBaseSourceCycleByMasterId = new Map();
//   const normalizedCycles = allCycles;
//   const cycleByReference = new Map();
//   normalizedCycles.forEach((item) => {
//     if (item.id) cycleByReference.set(item.id.toLowerCase(), item);
//     if (item.name) cycleByReference.set(item.name.toLowerCase(), item);
//   });
//   const cycleYear = (item) => {
//     const match = String(item?.name || "").match(/(?:19|20)\d{2}/);
//     return match ? match[0] : "";
//   };
//   const isNewJoinerCycle = (item) =>
//     /new[\s_-]*joiners?/i.test(String(item?.name || ""));
//   const isAnnualCycle = (item) => /\bannual\b/i.test(String(item?.name || ""));
//   const isArchivedCycle = (item) =>
//     Boolean(item?.archived) ||
//     String(item?.status || "")
//       .trim()
//       .toLowerCase() === "archived";
//   // A matching global cycle may supply the uploads already used when the
//   // location-specific cycles were created. Prefer Archived, but also allow
//   // the legacy global cycle when it is Closed (not Archived). This exception
//   // is limited below to the same cycle type/year and is never used to populate
//   // archived-history panels.
//   const isClosedSharedSourceCycle = (item) =>
//     String(item?.status || "")
//       .trim()
//       .toLowerCase() === "closed" && !item?.archived;
//   const isAvailableSourceCycle = (item) =>
//     !["cancelled", "canceled"].includes(
//       String(item?.status || "")
//         .trim()
//         .toLowerCase(),
//     );
//   const cycleOrder = (item) => {
//     const date = String(item?.effective || item?.end || item?.start || "");
//     const year = Number(cycleYear(item)) || 0;
//     return [year, date];
//   };
//   const isBeforeCurrentCycle = (item) => {
//     const [itemYear, itemDate] = cycleOrder(item);
//     const [currentYear, currentDate] = cycleOrder(cycle);
//     return (
//       itemYear < currentYear ||
//       (itemYear === currentYear &&
//         itemDate &&
//         currentDate &&
//         itemDate < currentDate)
//     );
//   };
//   const currentYear = cycleYear(cycle);
//   const canonicalCycleName = cycleNameWithoutLocation(cycle.name)
//     .trim()
//     .toLowerCase();
//   const exceptionalCycle = cycleProcessOf(cycle) === "Exceptional";
//   // Exceptional cycles reuse the latest finalized (Archived) Annual
//   // cycle for the same location, not an Annual cycle that is still Active.
//   // This means Exceptional 2027 uses Annual 2026 while Annual 2027 is Active,
//   // and Exceptional 2028 uses Annual 2028 once Annual 2028 is Archived.
//   // They never require a separate Payroll or Feedback upload.
//   const matchingAnnualSourceCycles = exceptionalCycle
//     ? normalizedCycles.filter(
//         (item) =>
//           String(item.id) !== String(cycle.id) &&
//           isAnnualCycle(item) &&
//           Number(cycleYear(item)) <= Number(currentYear) &&
//           isArchivedCycle(item) &&
//           cycleLocationKey(item) === cycleLocationKey(cycle) &&
//           isAvailableSourceCycle(item),
//       )
//     : [];
//   const matchingSharedSourceCycles =
//     !exceptionalCycle && cycleLocationKey(cycle)
//       ? normalizedCycles.filter(
//           (item) =>
//             String(item.id) !== String(cycle.id) &&
//             !cycleLocationKey(item) &&
//             isAvailableSourceCycle(item) &&
//             cycleNameWithoutLocation(item.name).trim().toLowerCase() ===
//               canonicalCycleName &&
//             cycleYear(item) === currentYear &&
//             cycleTypeOf(item.name) === cycleTypeOf(cycle.name),
//         )
//       : [];
//   // Payroll uploads are table history, not lifecycle-owned data. Exceptional
//   // selects the newest Archived Annual cycle at or before its own year for
//   // the same location. Active Annual cycles are deliberately never sources.
//   // Normal cycles preserve their existing same-type shared-source behavior.
//   const sourceCycle =
//     (exceptionalCycle ? matchingAnnualSourceCycles : matchingSharedSourceCycles)
//       .slice()
//       .sort((a, b) => {
//         if (exceptionalCycle) {
//           const yearDifference = Number(cycleYear(b)) - Number(cycleYear(a));
//           if (yearDifference) return yearDifference;
//           const aDate = String(a.effective || a.end || a.start || "");
//           const bDate = String(b.effective || b.end || b.start || "");
//           return bDate.localeCompare(aDate);
//         }
//         const statusRank = (item) =>
//           isArchivedCycle(item)
//             ? 3
//             : isClosedSharedSourceCycle(item)
//               ? 2
//               : String(item.status || "")
//                     .trim()
//                     .toLowerCase() === "active"
//                 ? 1
//                 : 0;
//         return statusRank(b) - statusRank(a);
//       })[0] || null;
//   // Matching location cycles share the legacy source data. Keep the
//   // explicit option for older callers, but do not require a separate upload
//   // or confirmation for the location cycle.
//   const reuseExistingCycleData =
//     options.reuseExistingCycleData === true || Boolean(sourceCycle);
//   const sourceCycleKeys = new Set(
//     sourceCycle
//       ? [sourceCycle.id, sourceCycle.sourceRowId, sourceCycle.name]
//           .map((value) => referenceText(value).toLowerCase())
//           .filter(Boolean)
//       : [],
//   );
//   const firstNonEmptyField = (row, ...names) => {
//     for (const name of names) {
//       const value = fieldValue(row, name);
//       const text = referenceText(value);
//       if (text) return value;
//     }
//     return "";
//   };
//   const payrollRowsWithCycle = payrollRows.map((row) => {
//     const rawCycle = referenceText(
//       firstNonEmptyField(
//         row,
//         "appraisal_cycle_name",
//         "appraisal_cycle_id",
//         "cycle_id",
//         "cycle_name",
//         "appraisal_year",
//       ),
//     );
//     const normalizedCycleKey = rawCycle.toLowerCase();
//     const matchedCycle =
//       cycleByReference.get(normalizedCycleKey) ||
//       normalizedCycles.find((item) =>
//         [item.id, item.sourceRowId, item.name].some(
//           (value) => referenceText(value).toLowerCase() === normalizedCycleKey,
//         ),
//       ) ||
//       null;
//     return { row, rawCycle, cycle: matchedCycle };
//   });

//   // Payroll prerequisite follows the same per-employee history order as the
//   // Appraisal Sheet: this cycle/shared source first, same-year New Joiner
//   // payroll where applicable, then the latest earlier Archived Annual payroll.
//   // A location cycle must not require a duplicate upload when its source history
//   // already exists under the original Annual cycle.
//   const sourceHasPayroll = Boolean(
//     sourceCycle &&
//     payrollRowsWithCycle.some(
//       ({ cycle: rowCycle }) =>
//         rowCycle && String(rowCycle.id) === String(sourceCycle.id),
//     ),
//   );
//   const eligibleMasterKeys = new Set();
//   eligibleRows.forEach((employee) => {
//     const masterKey = referenceText(
//       employee.employeeMasterRowId || "",
//     ).toLowerCase();
//     const businessKey = String(employee.empId || employee.emp_id || "")
//       .trim()
//       .toLowerCase();
//     if (masterKey) eligibleMasterKeys.add(masterKey);
//     if (businessKey) eligibleMasterKeys.add(businessKey);
//   });
//   const eligibleMasterByAnyKey = new Map();
//   employeeMasterRows.forEach((master) => {
//     const keys = [
//       referenceText(master.ROWID ?? master.rowid ?? master.id).toLowerCase(),
//       String(
//         fieldValue(
//           master,
//           "emp_id",
//           "employee_id",
//           "emp_code",
//           "employee_code",
//         ) || "",
//       )
//         .trim()
//         .toLowerCase(),
//     ].filter(Boolean);
//     if (keys.some((key) => eligibleMasterKeys.has(key))) {
//       keys.forEach((key) => eligibleMasterByAnyKey.set(key, master));
//     }
//   });

//   const isCancelledPayrollCycle = (item) =>
//     ["cancelled", "canceled"].includes(
//       String(item?.status || "")
//         .trim()
//         .toLowerCase(),
//     );

//   // Resolve the source per employee, not only from the globally selected
//   // Annual cycle. Prefer the selected Archived Annual source when that
//   // employee has a row; otherwise search their latest earlier cycle history
//   // (Annual, Exceptional, New Joiner, or another appraisal cycle). This
//   // includes earlier-year cycles even when their status is still Active,
//   // because the employee may have a valid generated Appraisal_Sheet/Payroll
//   // row there. Never use another employee or another location's row.
//   const exceptionalSourceCycles = exceptionalCycle
//     ? normalizedCycles
//         .filter((item) => {
//           if (
//             !item ||
//             String(item.id) === String(cycle.id) ||
//             isCancelledPayrollCycle(item)
//           )
//             return false;
//           const locationKey = cycleLocationKey(item);
//           if (locationKey && locationKey !== cycleLocationKey(cycle))
//             return false;
//           if (String(item.id) === String(sourceCycle?.id || "")) return true;
//           const itemYear = Number(cycleYear(item));
//           const targetYear = Number(currentYear);
//           if (!itemYear || !targetYear || itemYear > targetYear) return false;
//           // For the same year, only use a cycle that precedes this Exceptional
//           // cycle, except New Joiner data which is an allowed same-year source.
//           return (
//             itemYear < targetYear ||
//             isBeforeCurrentCycle(item) ||
//             (isNewJoinerCycle(item) && itemYear === targetYear)
//           );
//         })
//         .sort((a, b) => {
//           const aIsSelected = String(a.id) === String(sourceCycle?.id);
//           const bIsSelected = String(b.id) === String(sourceCycle?.id);
//           if (aIsSelected !== bIsSelected) return aIsSelected ? -1 : 1;
//           const yearDifference = Number(cycleYear(b)) - Number(cycleYear(a));
//           if (yearDifference) return yearDifference;
//           const aDate = String(a.effective || a.end || a.start || "");
//           const bDate = String(b.effective || b.end || b.start || "");
//           return bDate.localeCompare(aDate);
//         })
//     : [];
//   const annualMasterByEmpId = new Map();
//   const masterByRowId = new Map();
//   employeeMasterRows.forEach((master) => {
//     const masterId = referenceText(master.ROWID ?? master.rowid ?? master.id);
//     const empId = String(
//       fieldValue(
//         master,
//         "emp_id",
//         "employee_id",
//         "emp_code",
//         "employee_code",
//       ) || "",
//     )
//       .trim()
//       .toLowerCase();
//     if (masterId) masterByRowId.set(masterId, master);
//     if (empId) annualMasterByEmpId.set(empId, master);
//   });
//   const exceptionalSourceRowsByMasterId = new Map();
//   const exceptionalSourceRowsByEmpId = new Map();
//   if (exceptionalCycle) {
//     const candidateIds = new Set(
//       exceptionalSourceCycles.map((item) => String(item.id)),
//     );
//     // Keep the resolved cycle alongside each source row. Live Appraisal_Sheet
//     // rows identify their cycle through sheetBelongsToCycle; archived rows have
//     // already been resolved reliably by payrollRowsWithCycle above. Rechecking
//     // an archived Payroll_Data row's raw appraisal_cycle_name can reject it
//     // when Catalyst returns a lookup representation that differs from the
//     // normalized cycle reference, causing fallback to an older Annual row.
//     const annualSourceEntries = [
//       ...sheetRows
//         .map((row) => ({
//           row,
//           cycle: exceptionalSourceCycles.find((item) =>
//             sheetBelongsToCycle(row, item),
//           ),
//         }))
//         .filter(
//           ({ cycle: rowCycle }) =>
//             rowCycle && candidateIds.has(String(rowCycle.id)),
//         ),
//       ...payrollRowsWithCycle
//         .filter(
//           ({ cycle: rowCycle }) =>
//             rowCycle && candidateIds.has(String(rowCycle.id)),
//         )
//         .map(({ row, cycle: rowCycle }) => ({ row, cycle: rowCycle })),
//     ];
//     annualSourceEntries.forEach(({ row: sheet, cycle: matchedCycle }) => {
//       const master = sheetEmployeeMaster(
//         sheet,
//         annualMasterByEmpId,
//         masterByRowId,
//       );
//       const masterIdValues = sheetFieldValues(
//         sheet,
//         "emp_master_row_id",
//         "employee_master_row_id",
//         "employee_master_rowid",
//         "employee_master_id",
//         "emp_master_id",
//       );
//       const employeeIdValues = sheetFieldValues(
//         sheet,
//         "emp_id",
//         "employee_id",
//         "emp_code",
//         "employee_code",
//       );
//       const masterId =
//         (master
//           ? [
//               referenceText(master.ROWID ?? master.rowid ?? master.id),
//               ...masterIdValues,
//             ]
//           : masterIdValues
//         )
//           .map((value) =>
//             String(value || "")
//               .trim()
//               .toLowerCase(),
//           )
//           .find(Boolean) || "";
//       const empId =
//         (master
//           ? [
//               fieldValue(master, "emp_id", "employee_id", "emp_code"),
//               ...employeeIdValues,
//             ]
//           : employeeIdValues
//         )
//           .map((value) =>
//             String(value || "")
//               .trim()
//               .toLowerCase(),
//           )
//           .find(Boolean) || "";
//       const entry = { row: sheet, cycle: matchedCycle };
//       if (masterId) {
//         const list = exceptionalSourceRowsByMasterId.get(masterId) || [];
//         list.push(entry);
//         exceptionalSourceRowsByMasterId.set(masterId, list);
//       }
//       if (empId) {
//         const list = exceptionalSourceRowsByEmpId.get(empId) || [];
//         list.push(entry);
//         exceptionalSourceRowsByEmpId.set(empId, list);
//       }
//     });
//   }
//   const hasPositiveBasePay = (row) =>
//     [
//       "current_annual_base_pay",
//       "current_base_pay",
//       "base_pay",
//       "new_base_pay",
//     ].some((field) => {
//       const value = fieldValue(row, field);
//       const amount = Number(
//         String(value ?? "")
//           .replace(/[,₹\\s]/g, "")
//           .trim(),
//       );
//       return Number.isFinite(amount) && amount > 0;
//     });
//   const selectExceptionalSourceRow = (entries) => {
//     if (!entries?.length) return null;
//     const ordered = entries.slice().sort((a, b) => {
//       const aIsSelected = String(a.cycle.id) === String(sourceCycle?.id);
//       const bIsSelected = String(b.cycle.id) === String(sourceCycle?.id);
//       if (aIsSelected !== bIsSelected) return aIsSelected ? -1 : 1;
//       const yearDifference =
//         Number(cycleYear(b.cycle)) - Number(cycleYear(a.cycle));
//       if (yearDifference) return yearDifference;
//       const aDate = String(
//         a.cycle.effective || a.cycle.end || a.cycle.start || "",
//       );
//       const bDate = String(
//         b.cycle.effective || b.cycle.end || b.cycle.start || "",
//       );
//       return bDate.localeCompare(aDate);
//     });
//     return (
//       ordered.find((item) => hasPositiveBasePay(item.row))?.row ||
//       ordered[0].row
//     );
//   };
//   const annualSheetForEmployee = (employee) => {
//     const masterId = referenceText(
//       employee.employeeMasterRowId || "",
//     ).toLowerCase();
//     const empId = String(employee.empId || employee.emp_id || "")
//       .trim()
//       .toLowerCase();
//     return (
//       selectExceptionalSourceRow(
//         exceptionalSourceRowsByMasterId.get(masterId),
//       ) ||
//       selectExceptionalSourceRow(exceptionalSourceRowsByEmpId.get(empId)) ||
//       null
//     );
//   };
//   const isUsableHistoryCycle = (item) => {
//     if (!item || isCancelledPayrollCycle(item)) return false;
//     if (String(item.id) === String(cycle.id)) return true;
//     if (sourceCycle && String(item.id) === String(sourceCycle.id)) return true;
//     // Exceptional may use same-year New Joiner payroll and feedback for
//     // employees who have no row in the same-year Annual Appraisal Sheet.
//     // The New Joiner cycle can still be Active; its status does not invalidate
//     // uploaded employee payroll/feedback history.
//     if (exceptionalCycle) {
//       return isNewJoinerCycle(item) && cycleYear(item) === currentYear;
//     }
//     // Payroll_Data is historical source data. Do not hide valid employee
//     // payroll because its source cycle is still Upcoming, Active, or Closed.
//     if (isNewJoinerCycle(item))
//       return (
//         cycleYear(item) === currentYear &&
//         (Boolean(item.archived) ||
//           String(item.status || "")
//             .trim()
//             .toLowerCase() === "archived")
//       );
//     return isAnnualCycle(item) && isBeforeCurrentCycle(item);
//   };
//   const payrollEmployeesWithHistory = new Set();
//   const payrollEmployeesWithNewJoinerHistory = new Set();
//   payrollRowsWithCycle.forEach(({ row, cycle: rowCycle }) => {
//     if (!rowCycle || !isUsableHistoryCycle(rowCycle)) return;
//     const rawEmployee = referenceText(
//       fieldValue(
//         row,
//         "emp_id",
//         "employee_master_id",
//         "employee_id",
//         "emp_code",
//       ),
//     ).toLowerCase();
//     if (!rawEmployee) return;
//     const master = eligibleMasterByAnyKey.get(rawEmployee);
//     if (!master) return;
//     const employeeHasLocation = Boolean(employeeLocationKey(master));
//     const sameAsCurrentLocation =
//       cycleLocationKey(rowCycle) === cycleLocationKey(cycle);
//     // Employee_Master location is authoritative when populated. For legacy
//     // rows without a location value, only allow the shared unscoped source or
//     // an archived cycle explicitly matching the selected cycle's location.
//     const locationMatches =
//       inCycleLocation(rowCycle, master, locationRows) ||
//       (!employeeHasLocation &&
//         (!cycleLocationKey(rowCycle) || sameAsCurrentLocation));
//     if (!locationMatches) return;
//     const masterId = referenceText(
//       master.ROWID ?? master.rowid ?? master.id,
//     ).toLowerCase();
//     const empId = String(
//       fieldValue(master, "emp_id", "employee_id", "emp_code") || "",
//     )
//       .trim()
//       .toLowerCase();
//     if (masterId) payrollEmployeesWithHistory.add(masterId);
//     if (empId) payrollEmployeesWithHistory.add(empId);
//     if (isNewJoinerCycle(rowCycle) && cycleYear(rowCycle) === currentYear) {
//       if (masterId) payrollEmployeesWithNewJoinerHistory.add(masterId);
//       if (empId) payrollEmployeesWithNewJoinerHistory.add(empId);
//     }
//   });

//   // Exceptional cycles use the same-year Annual Appraisal_Sheet as their
//   // resolved source of truth. Require a matching Annual row with a usable
//   // current base-pay value; merely finding a row must not bypass compensation
//   // validation when that row is incomplete.
//   const missingExceptionalAnnualSourceEmployees = exceptionalCycle
//     ? eligibleRows.filter((employee) => {
//         const masterId = referenceText(
//           employee.employeeMasterRowId || "",
//         ).toLowerCase();
//         const empId = String(employee.empId || employee.emp_id || "")
//           .trim()
//           .toLowerCase();
//         const master =
//           eligibleMasterByAnyKey.get(masterId) ||
//           eligibleMasterByAnyKey.get(empId);
//         const canonicalMasterId = referenceText(
//           master?.ROWID ?? master?.rowid ?? master?.id,
//         ).toLowerCase();
//         const canonicalEmpId = String(
//           fieldValue(master || {}, "emp_id", "employee_id", "emp_code") || "",
//         )
//           .trim()
//           .toLowerCase();
//         const hasSameYearNewJoinerPayroll = [
//           masterId,
//           empId,
//           canonicalMasterId,
//           canonicalEmpId,
//         ].some((key) => key && payrollEmployeesWithNewJoinerHistory.has(key));
//         // Annual Appraisal Sheet is preferred, but current-year New Joiner
//         // payroll is a valid per-employee fallback when the Annual row is absent.
//         if (hasSameYearNewJoinerPayroll) return false;
//         const annualRow = annualSheetForEmployee(employee);
//         if (!annualRow) return true;
//         // Some existing Annual rows retain a zero/blank legacy
//         // current_annual_base_pay field while the resolved value is present
//         // in new_base_pay (or another supported base-pay alias). Do not stop
//         // at the first non-null field; select the first positive amount.
//         const basePay = [
//           "current_annual_base_pay",
//           "current_base_pay",
//           "base_pay",
//           "new_base_pay",
//         ]
//           .map((field) => fieldValue(annualRow, field))
//           .find((value) => {
//             const amount = Number(
//               String(value ?? "")
//                 .replace(/[,₹\s]/g, "")
//                 .trim(),
//             );
//             return Number.isFinite(amount) && amount > 0;
//           });
//         return basePay === undefined;
//       })
//     : [];
//   if (missingExceptionalAnnualSourceEmployees.length) {
//     const labels = missingExceptionalAnnualSourceEmployees.map((employee) => {
//       const masterId = referenceText(
//         employee.employeeMasterRowId || "",
//       ).toLowerCase();
//       const empId = String(employee.empId || employee.emp_id || "").trim();
//       const master =
//         eligibleMasterByAnyKey.get(masterId) ||
//         eligibleMasterByAnyKey.get(empId.toLowerCase()) ||
//         {};
//       const id = String(
//         fieldValue(master, "emp_id", "employee_id", "emp_code") || empId,
//       );
//       const name = String(
//         fieldValue(master, "emp_name", "name") || employee.name || "",
//       ).trim();
//       const annualRow = annualSheetForEmployee(employee);
//       if (!annualRow) {
//         return `${id} - ${name || "Unknown"} [NO_MATCHING_ANNUAL_SHEET_ROW]`;
//       }
//       const basePayFields = Object.keys(annualRow)
//         .filter((key) => /base.?pay|salary|ctc/i.test(key))
//         .map((key) => `${key}=${String(annualRow[key] ?? "").slice(0, 80)}`);
//       return `${id} - ${name || "Unknown"} [ANNUAL_ROW_FOUND; ${basePayFields.length ? basePayFields.join(" | ") : "NO_BASE_PAY_COLUMNS_FOUND"}]`;
//     });
//     throw new ApiError(
//       `Exceptional could not resolve Current Annual Base Pay from ${sourceCycle?.name || "the same-year Annual source"} for ${labels.length} eligible employee(s) in ${cycle.name}. Employee diagnostics: ${labels.join("; ")}. NO_MATCHING_ANNUAL_SHEET_ROW means the Annual row/employee reference is not matching. ANNUAL_ROW_FOUND means inspect the listed source field values; the valid base-pay amount is missing or stored under a different field.`,
//       409,
//     );
//   }

//   // Validate each eligible employee, not the roster as a whole. A single
//   // employee's payroll row must never make the entire cycle look complete.
//   // Employees who joined in the current cycle year do not need prior-cycle
//   // payroll history; Exceptional instead relies on the Annual sheet above.
//   const missingPayrollEmployees = eligibleRows.filter((employee) => {
//     const masterId = referenceText(
//       employee.employeeMasterRowId || "",
//     ).toLowerCase();
//     const empId = String(employee.empId || employee.emp_id || "")
//       .trim()
//       .toLowerCase();
//     if (
//       (masterId && payrollEmployeesWithHistory.has(masterId)) ||
//       (empId && payrollEmployeesWithHistory.has(empId)) ||
//       (exceptionalCycle && annualSheetForEmployee(employee))
//     )
//       return false;
//     const master =
//       eligibleMasterByAnyKey.get(masterId) || eligibleMasterByAnyKey.get(empId);
//     const joiningDate = referenceText(
//       fieldValue(
//         master || {},
//         "joining_date",
//         "date_of_join",
//         "date_of_joining",
//         "doj",
//       ),
//     );
//     const joiningYear = (joiningDate.match(/(?:19|20)\d{2}/) || [])[0] || "";
//     return !(currentYear && joiningYear === currentYear);
//   });

//   // Payroll history is optional. When present, the source-selection logic below
//   // uses the best matching shared, New Joiner, or previous Annual record.
//   // Missing payroll rows must not block Appraisal Sheet generation.

//   // Archived payroll/feedback uploads are shared history. Match feedback to
//   // eligible employees through Employee_Master and accept only the selected
//   // cycle, its shared source, same-year New Joiner data, or an earlier
//   // archived Annual cycle. Employee_Master location is authoritative because
//   // older upload tables/cycles may not contain location columns.
//   const eligibleFeedbackRows = feedbackRows.filter((row) => {
//     const rawEmployee = referenceText(
//       fieldValue(
//         row,
//         "emp_ID",
//         "emp_id",
//         "employee_master_id",
//         "employee_master_row_id",
//         "employee_id",
//         "emp_code",
//       ),
//     ).toLowerCase();
//     const master = eligibleMasterByAnyKey.get(rawEmployee);
//     if (!master) return false;
//     const rawCycle = referenceText(
//       fieldValue(
//         row,
//         "appraisal_cycle_name",
//         "appraisal_cycle_id",
//         "cycle_id",
//         "cycle_name",
//         "appraisal_year",
//       ),
//     ).toLowerCase();
//     const feedbackCycle = cycleByReference.get(rawCycle);
//     return Boolean(
//       feedbackCycle &&
//       isUsableHistoryCycle(feedbackCycle) &&
//       inCycleLocation(feedbackCycle, master, locationRows),
//     );
//   });
//   // Validate feedback AND rating for every eligible employee individually.
//   // A single employee's upload must not make the whole cycle appear complete.
//   const feedbackCompletenessByMaster = new Map();
//   eligibleFeedbackRows.forEach((row) => {
//     const rawEmployee = referenceText(
//       fieldValue(
//         row,
//         "emp_ID",
//         "emp_id",
//         "employee_master_id",
//         "employee_master_row_id",
//         "employee_id",
//         "emp_code",
//       ),
//     ).toLowerCase();
//     const master = eligibleMasterByAnyKey.get(rawEmployee);
//     if (!master) return;
//     const masterId = referenceText(master.ROWID ?? master.rowid ?? master.id);
//     if (!masterId) return;
//     const state = feedbackCompletenessByMaster.get(masterId) || {
//       feedback: false,
//       rating: false,
//     };
//     state.feedback =
//       state.feedback ||
//       ["manager_feedback", "client_manager_feedback", "client_feedback"].some(
//         (field) => {
//           const value = fieldValue(row, field);
//           return (
//             value !== undefined && value !== null && String(value).trim() !== ""
//           );
//         },
//       );
//     state.rating =
//       state.rating ||
//       ["manager_rating", "client_rating"].some((field) => {
//         const value = fieldValue(row, field);
//         return (
//           value !== undefined && value !== null && String(value).trim() !== ""
//         );
//       });
//     feedbackCompletenessByMaster.set(masterId, state);
//   });
//   const missingFeedbackEmployees = [];
//   const missingRatingEmployees = [];
//   eligibleRows.forEach((employee) => {
//     const masterId = referenceText(employee.employeeMasterRowId || "");
//     const state = feedbackCompletenessByMaster.get(masterId) || {
//       feedback: false,
//       rating: false,
//     };
//     const label = `${String(employee.empId || "").trim()}${employee.name ? " - " + employee.name : ""}`;
//     if (!state.feedback) missingFeedbackEmployees.push(label);
//     if (!state.rating) missingRatingEmployees.push(label);
//   });
//   // Feedback and Rating are optional inputs. Matching records are indexed below
//   // and applied when present; missing records leave the corresponding fields blank.
//   payrollRowsWithCycle.forEach(({ row, rawCycle }) => {
//     const rawEmployee = referenceText(
//       fieldValue(
//         row,
//         "emp_id",
//         "employee_master_id",
//         "employee_id",
//         "emp_code",
//       ),
//     ).toLowerCase();
//     if (!rawEmployee) return;
//     const master = eligibleMasterByAnyKey.get(rawEmployee);
//     if (!master) return;
//     const masterId = referenceText(master.ROWID ?? master.rowid ?? master.id);
//     if (
//       masterId &&
//       (cycleKeys.has(rawCycle.toLowerCase()) ||
//         (reuseExistingCycleData && sourceCycleKeys.has(rawCycle.toLowerCase())))
//     ) {
//       payrollByMasterId.set(masterId, row);
//     }
//   });
//   // Current Annual Base Pay comes from the matching shared source when
//   // present; otherwise prefer previous-year Annual, then New Joiner, then
//   // the newest older Annual record. Exceptional is intentionally excluded.
//   const masterIdToEmpId = new Map(
//     employeeMasterRows
//       .map((row) => [
//         referenceText(row.ROWID ?? row.rowid ?? row.id),
//         String(fieldValue(row, "emp_id", "employee_id", "emp_code") || "")
//           .trim()
//           .toLowerCase(),
//       ])
//       .filter(([id]) => id),
//   );
//   // Resolve payroll references in O(1). Repeated Array.find() calls here
//   // made generation quadratic for large payroll and Employee_Master tables.
//   const employeeMasterByBusinessId = new Map(
//     employeeMasterRows
//       .map((row) => [
//         String(fieldValue(row, "emp_id", "employee_id", "emp_code") || "")
//           .trim()
//           .toLowerCase(),
//         row,
//       ])
//       .filter(([id]) => id),
//   );
//   const employeeMasterByRowId = new Map(
//     employeeMasterRows
//       .map((row) => [
//         referenceText(row.ROWID ?? row.rowid ?? row.id).toLowerCase(),
//         row,
//       ])
//       .filter(([id]) => id),
//   );
//   const basePayrollCandidatesByEmployee = new Map();
//   // Keep the same-year New Joiner cycle tied to its employee. Its feedback
//   // and rating must come from that employee's New Joiner cycle, not the shared
//   // Annual source cycle used for existing employees.
//   const newJoinerCycleKeysByEmployee = new Map();
//   payrollRowsWithCycle.forEach(({ row, cycle: candidateCycle }) => {
//     if (!candidateCycle) return;
//     const sourceYear = cycleYear(candidateCycle);
//     // Payroll_Data may store either Employee_Master.ROWID or the business
//     // employee ID in its employee reference. Resolve both before grouping
//     // candidates so the same employee's Annual/New Joiner history is matched.
//     const rawEmployee = referenceText(
//       fieldValue(
//         row,
//         "emp_id",
//         "employee_master_id",
//         "employee_master_row_id",
//         "employee_id",
//         "emp_code",
//         "employee_code",
//       ),
//     ).toLowerCase();
//     if (!rawEmployee) return;
//     const directMaster =
//       employeeMasterByBusinessId.get(rawEmployee) ||
//       employeeMasterByRowId.get(rawEmployee);
//     const masterId = referenceText(
//       directMaster?.ROWID ??
//         directMaster?.rowid ??
//         directMaster?.id ??
//         rawEmployee,
//     ).toLowerCase();
//     const empId =
//       masterIdToEmpId.get(masterId) ||
//       String(
//         fieldValue(directMaster || {}, "emp_id", "employee_id", "emp_code") ||
//           "",
//       )
//         .trim()
//         .toLowerCase() ||
//       String(fieldValue(row, "employee_code", "emp_code") || "")
//         .trim()
//         .toLowerCase() ||
//       (directMaster ? "" : rawEmployee);
//     if (!empId) return;
//     const matchingSharedSource =
//       sourceCycle && String(candidateCycle.id) === String(sourceCycle.id);
//     // Exceptional can fall back to this employee's latest earlier
//     // cycle record of any process type when no row exists in the selected
//     // same-year Archived Annual source. Include prior-year Active cycles too:
//     // their generated employee records remain valid history for this lookup.
//     const exceptionalHistoricalFallback =
//       exceptionalCycle &&
//       Number(sourceYear) > 0 &&
//       Number(sourceYear) <= Number(currentYear) &&
//       (Number(sourceYear) < Number(currentYear) ||
//         isBeforeCurrentCycle(candidateCycle) ||
//         (isNewJoinerCycle(candidateCycle) && sourceYear === currentYear)) &&
//       !isCancelledPayrollCycle(candidateCycle);
//     // Any earlier-year Exceptional cycle, not only last year's: an
//     // Exceptional raise two years back can still be the employee's latest
//     // finalized base pay (for example Exceptional 2027 -> Annual 2029 when
//     // the employee had no 2028 cycle).
//     const priorExceptional =
//       cycleTypeOf(candidateCycle.name) === "Exceptional" &&
//       Number(sourceYear) > 0 &&
//       Number(sourceYear) < Number(currentYear) &&
//       !isCancelledPayrollCycle(candidateCycle);
//     const sameYearNewJoiner =
//       isNewJoinerCycle(candidateCycle) &&
//       sourceYear &&
//       (sourceYear === currentYear ||
//         Number(sourceYear) === Number(currentYear) - 1);
//     // A New Joiner cycle older than last year is still the only payroll record
//     // for someone who joined then; keep it as a last-resort base-pay source.
//     const earlierNewJoiner =
//       isNewJoinerCycle(candidateCycle) &&
//       Number(sourceYear) > 0 &&
//       Number(sourceYear) < Number(currentYear) - 1 &&
//       !isCancelledPayrollCycle(candidateCycle);
//     const priorAnnual =
//       isAnnualCycle(candidateCycle) &&
//       Number(sourceYear) < Number(currentYear) &&
//       !isCancelledPayrollCycle(candidateCycle);
//     const matchingCurrentCycle = String(candidateCycle.id) === String(cycle.id);
//     if (
//       !inCycleLocation(candidateCycle, directMaster, locationRows) ||
//       (!matchingSharedSource &&
//         !matchingCurrentCycle &&
//         !priorExceptional &&
//         !sameYearNewJoiner &&
//         !earlierNewJoiner &&
//         !priorAnnual &&
//         !exceptionalHistoricalFallback)
//     )
//       return;
//     const candidate = {
//       row,
//       cycle: candidateCycle,
//       matchingSharedSource,
//       priorExceptional,
//       sameYearNewJoiner,
//       earlierNewJoiner,
//       exceptionalHistoricalFallback,
//       rowTime: String(row.MODIFIEDTIME || row.CREATEDTIME || row.ROWID || ""),
//     };
//     const list = basePayrollCandidatesByEmployee.get(empId) || [];
//     list.push(candidate);
//     basePayrollCandidatesByEmployee.set(empId, list);
//   });
//   basePayrollCandidatesByEmployee.forEach((candidates, empId) => {
//     const compareNewest = (a, b) => {
//       const ay = Number(cycleYear(a.cycle)) || 0;
//       const by = Number(cycleYear(b.cycle)) || 0;
//       const ad = String(
//         a.cycle.effective || a.cycle.end || a.cycle.start || "",
//       );
//       const bd = String(
//         b.cycle.effective || b.cycle.end || b.cycle.start || "",
//       );
//       return (
//         by - ay ||
//         bd.localeCompare(ad) ||
//         b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true })
//       );
//     };
//     const sharedSource = candidates
//       .filter((item) => item.matchingSharedSource)
//       .sort((a, b) =>
//         b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
//       )[0];
//     const previousAnnual = candidates
//       .filter(
//         (item) =>
//           isAnnualCycle(item.cycle) &&
//           Number(cycleYear(item.cycle)) === Number(currentYear) - 1,
//       )
//       .sort(compareNewest)[0];
//     const newJoiner = candidates
//       .filter((item) => item.sameYearNewJoiner)
//       .sort((a, b) => {
//         const previousYear = Number(currentYear) - 1;
//         const aPrevious = Number(cycleYear(a.cycle)) === previousYear ? 0 : 1;
//         const bPrevious = Number(cycleYear(b.cycle)) === previousYear ? 0 : 1;
//         return aPrevious - bPrevious || compareNewest(a, b);
//       })[0];
//     const olderAnnual = candidates
//       .filter(
//         (item) =>
//           isAnnualCycle(item.cycle) &&
//           Number(cycleYear(item.cycle)) < Number(currentYear) - 1,
//       )
//       .sort(compareNewest)[0];
//     const currentCyclePayroll = candidates.find(
//       (item) => String(item.cycle.id) === String(cycle.id),
//     );
//     const previousExceptional = candidates
//       .filter((item) => item.priorExceptional)
//       .sort(compareNewest)[0];
//     const exceptionalHistory = exceptionalCycle
//       ? candidates
//           .filter((item) => item.exceptionalHistoricalFallback)
//           .sort(compareNewest)[0]
//       : null;
//     const earlierNewJoiner = candidates
//       .filter((item) => item.earlierNewJoiner)
//       .sort(compareNewest)[0];
//     // Non-Exceptional cycles: the employee's most recently finalized earlier
//     // cycle wins, whatever its type (Annual, Exceptional, New Joiner). Order by
//     // the cycle-name year, then by when the cycle was last changed (an
//     // archived cycle's last change is its Archive), then effective date, then
//     // the payroll row time. Using the name year first keeps a later Historical
//     // Import of an old cycle from looking "newest".
//     const finalizedOrder = (a, b) => {
//       const ay = Number(cycleYear(a.cycle)) || 0;
//       const by = Number(cycleYear(b.cycle)) || 0;
//       return (
//         by - ay ||
//         String(b.cycle.changedAt || "").localeCompare(
//           String(a.cycle.changedAt || ""),
//         ) ||
//         String(
//           b.cycle.effective || b.cycle.end || b.cycle.start || "",
//         ).localeCompare(
//           String(a.cycle.effective || a.cycle.end || a.cycle.start || ""),
//         ) ||
//         b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true })
//       );
//     };
//     const priorHistory = [
//       previousExceptional,
//       previousAnnual,
//       newJoiner,
//       olderAnnual,
//       earlierNewJoiner,
//       ...candidates.filter((item) => item.priorExceptional),
//     ]
//       .filter(Boolean)
//       .filter((item, index, list) => list.indexOf(item) === index)
//       .sort(finalizedOrder);
//     // A same-name shared (global) cycle upload keeps its place ahead of older
//     // Annual / New Joiner history, but a later Exceptional raise still wins,
//     // as before.
//     const latestIsExceptional =
//       priorHistory[0] && priorHistory[0].priorExceptional;
//     const orderedSources = exceptionalCycle
//       ? [sharedSource, exceptionalHistory, currentCyclePayroll]
//       : latestIsExceptional
//         ? [priorHistory[0], sharedSource, ...priorHistory, currentCyclePayroll]
//         : [sharedSource, ...priorHistory, currentCyclePayroll];
//     // A higher-priority row that has no usable New Base Pay (for example a
//     // placeholder row in another cycle) must not hide a valid row further down
//     // the order, such as the employee's New Joiner payroll. Keep the original
//     // first-match choice only when no candidate carries a usable base pay.
//     const hasUsableNewBasePay = (item) => {
//       const raw = fieldValue(item.row, "new_base_pay", "newBasePay");
//       const amount = Number(
//         String(raw ?? "")
//           .replace(/[,₹\\s]/g, "")
//           .trim(),
//       );
//       return Number.isFinite(amount) && amount > 0;
//     };
//     const present = orderedSources.filter(Boolean);
//     const selected = present.find(hasUsableNewBasePay) || present[0];
//     if (!selected) return;
//     if (selected.sameYearNewJoiner) {
//       newJoinerCycleKeysByEmployee.set(
//         empId,
//         new Set(
//           [selected.cycle.id, selected.cycle.sourceRowId, selected.cycle.name]
//             .map((value) => referenceText(value).toLowerCase())
//             .filter(Boolean),
//         ),
//       );
//     }
//     // This loop is grouped by the business employee ID, so resolve its
//     // Employee_Master ROWID here (the earlier payroll-row callback has ended).
//     const sourceMaster = employeeMasterByBusinessId.get(empId);
//     const sourceMasterId = referenceText(
//       sourceMaster?.ROWID ?? sourceMaster?.rowid ?? sourceMaster?.id,
//     );
//     if (sourceMasterId) {
//       payrollBaseSourceByMasterId.set(sourceMasterId, selected.row);
//       payrollBaseSourceCycleByMasterId.set(sourceMasterId, selected.cycle);
//       // If this employee has no row in the active/shared cycle, use the
//       // selected archived Annual or same-year New Joiner row as the payroll
//       // source for generation too (not merely as a prerequisite check).
//       if (!payrollByMasterId.has(sourceMasterId))
//         payrollByMasterId.set(sourceMasterId, selected.row);
//     }
//     // Also index by actual Employee_Master ROWID when payroll emp_id stores
//     // the business employee ID instead of a lookup reference.
//     const master = employeeMasterByBusinessId.get(empId);
//     const actualMasterId = referenceText(
//       master?.ROWID ?? master?.rowid ?? master?.id,
//     );
//     if (actualMasterId) {
//       payrollBaseSourceByMasterId.set(actualMasterId, selected.row);
//       payrollBaseSourceCycleByMasterId.set(actualMasterId, selected.cycle);
//       if (!payrollByMasterId.has(actualMasterId))
//         payrollByMasterId.set(actualMasterId, selected.row);
//     }
//   });

//   // Annual Appraisal Sheet generation requires a usable current base-pay
//   // value for every eligible employee. Historical payroll is optional, but
//   // the selected source row must contain the new base pay used to seed the
//   // current_annual_base_pay field. New Joiners can satisfy this from their
//   // same-year New Joiner payroll row; employees without it must be corrected
//   // in Payroll Data before generation.
//   if (isAnnualCycle(cycle) && !exceptionalCycle) {
//     const missingCurrentBasePay = eligibleRows.filter((employee) => {
//       const masterId = referenceText(employee.employeeMasterRowId || "");
//       const empId = String(employee.empId || employee.emp_id || "").trim();
//       const source =
//         payrollBaseSourceByMasterId.get(masterId) ||
//         payrollBaseSourceByMasterId.get(empId) ||
//         null;
//       const value = source
//         ? fieldValue(source, "new_base_pay", "newBasePay")
//         : undefined;
//       const amount = Number(
//         String(value ?? "")
//           .replace(/[,₹\\s]/g, "")
//           .trim(),
//       );
//       return !Number.isFinite(amount) || amount <= 0;
//     });
//     if (missingCurrentBasePay.length) {
//       const labels = missingCurrentBasePay.map((employee) => {
//         const empId = String(employee.empId || employee.emp_id || "").trim();
//         const masterId = referenceText(employee.employeeMasterRowId || "");
//         const master =
//           eligibleMasterByAnyKey.get(masterId.toLowerCase()) ||
//           eligibleMasterByAnyKey.get(empId.toLowerCase()) ||
//           {};
//         const name = String(
//           fieldValue(master, "emp_name", "name") || employee.name || "",
//         ).trim();
//         return name ? `${empId} - ${name}` : empId || "Unknown employee";
//       });
//       throw new ApiError(
//         `Current payroll/base pay is missing or invalid for ${labels.length} eligible employee(s): ${labels.slice(0, 30).join(", ")}${labels.length > 30 ? ", ..." : ""}. Upload or correct the current Payroll Data (New Base Pay) for these employees before generating the Appraisal Sheet.`,
//         409,
//       );
//     }
//   }

//   // Feedback_And_Rating stores emp_ID and appraisal_cycle_name as Employee_Master
//   // and Appraisal_Cycle_Master ROWIDs. Resolve both keys so generation reads only
//   // the feedback uploaded for this exact cycle, not a previous/closed cycle.
//   const feedbackByMasterId = new Map();
//   const feedbackByEmpId = new Map();
//   const employeeMasterById = new Map(
//     employeeMasterRows
//       .map((row) => [referenceText(row.ROWID ?? row.rowid ?? row.id), row])
//       .filter(([id]) => id),
//   );
//   const employeeMasterByEmpId = new Map(
//     employeeMasterRows
//       .map((row) => [
//         String(fieldValue(row, "emp_id", "employee_id", "emp_code") || "")
//           .trim()
//           .toLowerCase(),
//         row,
//       ])
//       .filter(([id]) => id),
//   );
//   const eligibleFeedbackRowSet = new Set(eligibleFeedbackRows);
//   const feedbackRowTime = (row) =>
//     String(fieldValue(row, "MODIFIEDTIME", "CREATEDTIME", "ROWID") || "");
//   feedbackRows.forEach((row) => {
//     if (!eligibleFeedbackRowSet.has(row)) return;
//     const rawEmployee = referenceText(
//       fieldValue(
//         row,
//         "emp_ID",
//         "emp_id",
//         "employee_master_id",
//         "employee_master_row_id",
//         "employee_id",
//         "emp_code",
//       ),
//     );
//     const feedbackCycle = referenceText(
//       fieldValue(
//         row,
//         "appraisal_cycle_name",
//         "appraisal_cycle_id",
//         "cycle_id",
//         "cycle_name",
//         "appraisal_year",
//       ),
//     ).toLowerCase();
//     if (!rawEmployee) return;

//     // emp_ID is a lookup to Employee_Master.ROWID in current uploads, but
//     // older records may contain the employee's business ID instead.
//     const master =
//       employeeMasterById.get(rawEmployee) ||
//       employeeMasterByEmpId.get(rawEmployee.toLowerCase());
//     const masterId = master
//       ? referenceText(master.ROWID ?? master.rowid ?? master.id)
//       : rawEmployee;
//     const empId = master
//       ? String(fieldValue(master, "emp_id", "employee_id", "emp_code") || "")
//           .trim()
//           .toLowerCase()
//       : rawEmployee.toLowerCase();
//     const previousMaster = feedbackByMasterId.get(masterId);
//     if (
//       !previousMaster ||
//       feedbackRowTime(row).localeCompare(
//         feedbackRowTime(previousMaster),
//         undefined,
//         { numeric: true },
//       ) >= 0
//     ) {
//       feedbackByMasterId.set(masterId, row);
//     }
//     const previousEmp = feedbackByEmpId.get(empId);
//     if (
//       empId &&
//       (!previousEmp ||
//         feedbackRowTime(row).localeCompare(
//           feedbackRowTime(previousEmp),
//           undefined,
//           { numeric: true },
//         ) >= 0)
//     ) {
//       feedbackByEmpId.set(empId, row);
//     }
//   });
//   // Saved Delegation values are applied only inside this explicit generation flow.
//   const delegationReferenceId = (value) => {
//     if (value && typeof value === "object") {
//       return String(
//         value.ROWID ??
//           value.rowid ??
//           value.id ??
//           value.ID ??
//           value.value ??
//           value.emp_id ??
//           value.employee_id ??
//           "",
//       ).trim();
//     }
//     return String(value ?? "").trim();
//   };
//   const delegationByEmployee = new Map();
//   delegationRows.forEach((row) => {
//     // Delegation employee and cycle columns may be expanded Catalyst lookup
//     // objects. Resolve both to ROWIDs so saved assignments are actually used.
//     if (delegationReferenceId(row.cycle_id) !== String(cycle.id).trim()) {
//       return;
//     }
//     const key = delegationReferenceId(row.emp_id);
//     if (key && isNewerDelegationRow(row, delegationByEmployee.get(key)))
//       delegationByEmployee.set(key, row);
//   });
//   // One lookup for the pre-check's matching rules (case-insensitive master
//   // ROWID or Employee ID); when both forms exist the newest row wins.
//   const delegationByLowerKey = new Map();
//   delegationByEmployee.forEach((row, key) => {
//     const lower = String(key).toLowerCase();
//     if (isNewerDelegationRow(row, delegationByLowerKey.get(lower)))
//       delegationByLowerKey.set(lower, row);
//   });
//   const savedDelegationFor = (masterId, empId) => {
//     const byMaster = delegationByLowerKey.get(
//       String(masterId || "").toLowerCase(),
//     );
//     const byEmp = delegationByLowerKey.get(String(empId || "").toLowerCase());
//     return byMaster && byEmp
//       ? isNewerDelegationRow(byEmp, byMaster)
//         ? byEmp
//         : byMaster
//       : byMaster || byEmp;
//   };

//   // All generation prerequisites are checked before preparing or writing rows.
//   const managerIdOf = strictEmployeeIdResolver(employeeMasterRows);
//   const missingManagers = [];
//   const hierarchyProblems = [];
//   // Effective Appraiser Tech-ED / Comp. Manager per employee (lower-case
//   // Employee ID -> Employee ID), used to find loops such as A > B > C > A.
//   const techEffective = new Map();
//   const compEffective = new Map();
//   eligibleRows.forEach((employee) => {
//     const masterId = String(employee.employeeMasterRowId || "");
//     const master = employeeMasterById.get(masterId);
//     const empId = String(employee.empId || "").trim();
//     const saved = savedDelegationFor(masterId, empId);
//     // Generation requires the current-cycle Delegation assignment itself.
//     // Employee_Master's default Tech-ED is displayed as a starting value in
//     // Delegation, but must be saved there before Appraisal Sheet generation.
//     const previousSource =
//       payrollBaseSourceByMasterId.get(masterId) ||
//       payrollBaseSourceByMasterId.get(empId);
//     const previousManager =
//       String(saved?.previous_comp_manager || "").trim() ||
//       (previousSource
//         ? String(
//             fieldValue(
//               previousSource,
//               "Comp_Manager",
//               "comp_manager",
//               "comp_manager_name",
//               "compManager",
//               "compensation_manager",
//             ) || "",
//           ).trim()
//         : "");
//     const director = fieldValue(
//       master || {},
//       "director",
//       "director_name",
//       "current_director",
//       "director_emp_id",
//     );
//     const existing = sheetRows.find(
//       (row) =>
//         String(row.cycle_id || "") === String(cycle.id) &&
//         (String(row.emp_master_row_id || "") === masterId ||
//           String(row.emp_id || "")
//             .trim()
//             .toLowerCase() === empId.toLowerCase()),
//     );
//     const assigned = String(
//       saved?.comp_manager || existing?.comp_manager || "",
//     ).trim();
//     const defaultManager =
//       managerIdOf(assigned) ||
//       managerIdOf(previousManager) ||
//       managerIdOf(director);
//     if (!defaultManager) missingManagers.push(empId);
//     // Hierarchy rule: the Appraiser Tech-ED sits above the Comp. Manager. If A
//     // is the Appraiser Tech-ED of B, nobody under B (anyone whose Appraiser
//     // Tech-ED is B) can have A as Comp. Manager. The top of the chain (a person
//     // who is their own Appraiser Tech-ED) is ignored.
//     const techId = managerIdOf(saved?.appraiser_tech_ed);
//     if (techId) techEffective.set(normalizeDelegationKey(empId), techId);
//     if (defaultManager)
//       compEffective.set(normalizeDelegationKey(empId), defaultManager);
//     if (
//       techId &&
//       normalizeDelegationKey(techId) === normalizeDelegationKey(empId)
//     )
//       hierarchyProblems.push(
//         `${empId} (cannot be their own Appraiser Tech-ED)`,
//       );
//     if (
//       defaultManager &&
//       normalizeDelegationKey(defaultManager) === normalizeDelegationKey(empId)
//     )
//       hierarchyProblems.push(`${empId} (cannot be their own Comp. Manager)`);
//     if (defaultManager && techId) {
//       const techRow = masterByEmpId.get(normalizeDelegationKey(techId));
//       const techsTechId =
//         managerIdOf(delegationByEmployee.get(techId)?.appraiser_tech_ed) ||
//         managerIdOf(techRow?.appraiser_tech_ed);
//       const same = (a, b) =>
//         normalizeDelegationKey(a) === normalizeDelegationKey(b);
//       if (
//         techsTechId &&
//         !same(techsTechId, techId) &&
//         same(techsTechId, defaultManager)
//       ) {
//         hierarchyProblems.push(
//           `${empId} (Comp. Manager ${defaultManager} is the Appraiser Tech-ED of ${techId}, who is this employee's Appraiser Tech-ED)`,
//         );
//       }
//     }
//   });
//   if (missingManagers.length) {
//     throw new ApiError(
//       `Appraisal Sheet cannot be generated. Comp Manager is missing for: ${missingManagers.slice(0, 30).join(", ")}${missingManagers.length > 30 ? ", ..." : ""}. Set the previous year's Comp Manager or the current Director in Employee Master / Delegation for every listed employee.`,
//       409,
//     );
//   }
//   // People outside the eligible list still sit in the chains: use their saved
//   // Delegation values for the loop check.
//   delegationByEmployee.forEach((row, empKey) => {
//     const key = normalizeDelegationKey(empKey);
//     const t = managerIdOf(row?.appraiser_tech_ed);
//     const c = managerIdOf(row?.comp_manager);
//     if (t && !techEffective.has(key)) techEffective.set(key, t);
//     if (c && !compEffective.has(key)) compEffective.set(key, c);
//   });
//   const findIdLoops = (map) => {
//     const lowered = new Map(
//       [...map].map(([k, v]) => [k, normalizeDelegationKey(v)]),
//     );
//     const done = new Set();
//     const loops = [];
//     for (const start of lowered.keys()) {
//       const path = [];
//       let x = start;
//       while (x && lowered.has(x) && !path.includes(x) && !done.has(x)) {
//         path.push(x);
//         x = lowered.get(x);
//       }
//       if (x && path.includes(x)) {
//         const loop = path.slice(path.indexOf(x));
//         if (loop.length > 1) loops.push(loop);
//       }
//       path.forEach((p) => done.add(p));
//     }
//     return loops;
//   };
//   findIdLoops(techEffective).forEach((loop) =>
//     hierarchyProblems.push(
//       `Appraiser Tech-ED loop: ${[...loop, loop[0]].join(" > ")}`,
//     ),
//   );
//   findIdLoops(compEffective).forEach((loop) =>
//     hierarchyProblems.push(
//       `Comp. Manager loop: ${[...loop, loop[0]].join(" > ")}`,
//     ),
//   );
//   if (hierarchyProblems.length) {
//     throw new ApiError(
//       `Appraisal Sheet cannot be generated. Delegation rules: nobody can be their own Appraiser Tech-ED or Comp. Manager, there can be no loops (A > B > C > A) in either chain, and nobody under an Appraiser Tech-ED can have that Tech-ED's own Appraiser Tech-ED as Comp. Manager. Fix these in Delegation: ${hierarchyProblems.slice(0, 30).join("; ")}${hierarchyProblems.length > 30 ? `; and ${hierarchyProblems.length - 30} more` : ""}.`,
//       409,
//     );
//   }
//   // Designation progression is not required to generate the Appraisal Sheet.
//   // It is validated later when HR selects/saves a New Title for an employee.

//   const byKey = new Map();
//   sheetRows.forEach((row) => {
//     const rowCycle = String(row.cycle_id || "");
//     const rowMaster = String(row.emp_master_row_id || "");
//     const rowEmpId = String(row.emp_id || "")
//       .trim()
//       .toLowerCase();
//     if (rowCycle === String(cycle.id)) {
//       if (rowMaster) byKey.set(`master:${rowMaster}`, row);
//       if (rowEmpId) byKey.set(`emp:${rowEmpId}`, row);
//     }
//   });

//   // Appraisal_Sheet schemas can differ between deployed Catalyst projects.
//   // Resolve real columns once and never send optional payroll fields that do
//   // not exist in this table (for example performance_bonus or
//   // total_reward_hike_pct). Core fields remain explicit below.
//   let appraisalSheetColumns = null;
//   let appraisalSheetColumnByLower = null;
//   try {
//     const actualColumns = await tables.employees.getAllColumns();
//     appraisalSheetColumns = new Set(
//       (actualColumns || [])
//         .map((column) => String(column.column_name || "").trim())
//         .filter(Boolean),
//     );
//     appraisalSheetColumnByLower = new Map(
//       [...appraisalSheetColumns].map((name) => [name.toLowerCase(), name]),
//     );
//   } catch (error) {
//     console.warn(
//       "Could not inspect Appraisal_Sheet columns; using standard generation mapping:",
//       error?.message || error,
//     );
//   }
//   // Location is optional on legacy Appraisal_Sheet tables. Location is still
//   // enforced against Employee_Master before generation; do not require a new
//   // Data Store column just to generate an otherwise valid cycle.

//   let created = 0;
//   let updated = 0;
//   let unchanged = 0;
//   // Existing rows whose Appraiser Tech-ED or Comp. Manager is being changed.
//   let assignmentsUpdated = 0;
//   const sheetInserts = [];
//   const sheetUpdates = [];
//   const compManagerEmployeeId = strictEmployeeIdResolver(employeeMasterRows);
//   // Employees whose Comp Manager ended up blank (reported back to Delegation).
//   const compManagerMissing = [];
//   // Did this cycle already have an Appraisal Sheet before this run?
//   const alreadyGenerated = sheetRows.some(
//     (row) => String(row.cycle_id || "") === String(cycle.id),
//   );
//   const eligibleMasterIds = new Set(
//     eligibleRows
//       .map((employee) => String(employee.employeeMasterRowId || ""))
//       .filter(Boolean),
//   );
//   const eligibleEmpIds = new Set(
//     eligibleRows
//       .map((employee) =>
//         String(employee.empId || "")
//           .trim()
//           .toLowerCase(),
//       )
//       .filter(Boolean),
//   );

//   for (const employee of eligibleRows) {
//     const masterId = String(employee.employeeMasterRowId || "");
//     const empId = String(employee.empId || "").trim();
//     const existing =
//       byKey.get(`master:${masterId}`) ||
//       byKey.get(`emp:${empId.toLowerCase()}`);
//     const savedDelegation = savedDelegationFor(masterId, empId);
//     const delegatedAppraiser = String(
//       savedDelegation?.appraiser_tech_ed || "",
//     ).trim();
//     const delegatedCompManager = String(
//       savedDelegation?.comp_manager || "",
//     ).trim();
//     const payload = {
//       ...(existing ? { ROWID: rowId(existing) } : {}),
//       emp_id: empId,
//       name: String(employee.name || ""),
//       designation: String(employee.designation || ""),
//       department: String(employee.department || ""),
//       emp_master_row_id: masterId,
//       cycle_id: String(cycle.id),
//       status: "Active",
//       eligible_status: "Eligible",
//     };

//     const masterForLocation = employeeMasterById.get(masterId);
//     const cycleLocation = String(cycle.location || "").trim();
//     const generatedLocation = String(
//       employee.location ||
//         employee.work_location ||
//         (masterForLocation &&
//           (masterForLocation.location || masterForLocation.work_location)) ||
//         (!["all", "all locations"].includes(cycleLocation.toLowerCase())
//           ? cycleLocation
//           : "") ||
//         "",
//     ).trim();
//     if (
//       generatedLocation &&
//       (!appraisalSheetColumns || appraisalSheetColumns.has("location"))
//     )
//       payload.location = generatedLocation;
//     // Feedback_And_Rating is the source of the three client columns. Refresh
//     // them from the current cycle's uploaded data whenever the sheet is generated.
//     const exceptionalAnnualSheet = exceptionalCycle
//       ? annualSheetForEmployee(employee)
//       : null;
//     const feedback =
//       exceptionalAnnualSheet ||
//       feedbackByMasterId.get(masterId) ||
//       feedbackByEmpId.get(empId.toLowerCase());
//     if (feedback) {
//       const feedbackFieldMap = [
//         {
//           destinationAliases: ["manager_rating", "managerRating"],
//           sourceAliases: ["manager_rating", "managerRating"],
//         },
//         {
//           destinationAliases: ["rr_percent", "rr", "revenue_released"],
//           sourceAliases: ["rr_percent", "revenue_released", "rr"],
//         },
//         {
//           destinationAliases: ["gross_margin", "grossMargin"],
//           sourceAliases: ["gross_margin", "grossMargin"],
//         },
//         {
//           destinationAliases: [
//             "CostCenter_Client",
//             "cost_center_client",
//             "costcenter_client",
//           ],
//           sourceAliases: [
//             "CostCenter_Client",
//             "cost_center_client",
//             "costcenter_client",
//           ],
//         },
//         {
//           destinationAliases: [
//             "client_manager_feedback",
//             "clientManagerFeedback",
//           ],
//           sourceAliases: ["client_manager_feedback", "clientManagerFeedback"],
//         },
//         {
//           destinationAliases: ["client_rating", "clientRating"],
//           sourceAliases: ["client_rating", "clientRating"],
//         },
//       ];
//       feedbackFieldMap.forEach(({ destinationAliases, sourceAliases }) => {
//         const destination = appraisalSheetColumnByLower
//           ? destinationAliases
//               .map((name) =>
//                 appraisalSheetColumnByLower.get(name.toLowerCase()),
//               )
//               .find(Boolean)
//           : destinationAliases[0];
//         if (appraisalSheetColumns && !destination) return;
//         const value = sourceAliases
//           .map((name) => fieldValue(feedback, name))
//           .find(
//             (candidate) =>
//               candidate !== undefined &&
//               candidate !== null &&
//               String(candidate).trim() !== "",
//           );
//         if (value === undefined) return;

//         const targetField = destination || destinationAliases[0];
//         if (String(targetField).toLowerCase() === "gross_margin") {
//           // Appraisal_Sheet.gross_margin is a Catalyst bigint column. Feedback
//           // uploads may contain decimal numbers or comma-formatted numeric
//           // strings, so normalize to a safe whole number before writing.
//           const rawGrossMargin =
//             typeof value === "number"
//               ? value
//               : Number(String(value).replace(/,/g, "").trim());
//           const grossMargin = Math.round(rawGrossMargin);
//           if (
//             !Number.isFinite(rawGrossMargin) ||
//             !Number.isSafeInteger(grossMargin)
//           ) {
//             throw new ApiError(
//               `Invalid Gross Margin for ${empId || "an employee"}: expected a valid numeric value that can be stored as a whole number.`,
//               400,
//             );
//           }
//           payload[targetField] = grossMargin;
//         } else {
//           payload[targetField] = value;
//         }
//       });

//       // Feedback table versions differ: RR may be stored as revenue_released,
//       // while YoE ratio is calculated from Employee_Master if no uploaded
//       // yoe_ratio column exists in the feedback table.
//       const yoeDestination = appraisalSheetColumnByLower
//         ? ["yoe_ratio", "yoeRatio"]
//             .map((name) => appraisalSheetColumnByLower.get(name.toLowerCase()))
//             .find(Boolean)
//         : "yoe_ratio";
//       if (
//         yoeDestination &&
//         (!appraisalSheetColumns || appraisalSheetColumns.has(yoeDestination))
//       ) {
//         const uploadedYoE = fieldValue(feedback, "yoe_ratio", "yoeRatio");
//         const basePay =
//           Number(
//             fieldValue(
//               employeeMasterById.get(masterId),
//               "current_annual_base_pay",
//               "base_pay",
//               "current_salary",
//             ),
//           ) || 0;
//         const experience =
//           Number(
//             fieldValue(
//               employeeMasterById.get(masterId),
//               "total_experience",
//               "total_exp",
//               "experience",
//             ),
//           ) || 0;
//         const yoe =
//           uploadedYoE !== undefined
//             ? uploadedYoE
//             : basePay > 0 && experience > 0
//               ? Math.round((basePay / 100000 / experience) * 100) / 100
//               : undefined;
//         if (yoe !== undefined && yoe !== null && String(yoe).trim() !== "")
//           payload[yoeDestination] = yoe;
//       }
//     }

//     // Payroll_Data is the source for payroll-derived appraisal fields. Only
//     // copy non-empty values and only these source-owned columns: a rerun must
//     // not reset editable appraisal inputs already saved on Appraisal_Sheet.
//     const payroll = payrollByMasterId.get(masterId);
//     const previousPayrollBaseSource =
//       payrollBaseSourceByMasterId.get(masterId) ||
//       payrollBaseSourceByMasterId.get(String(employee.empId || "").trim());
//     const previousPayrollBaseSourceCycle =
//       payrollBaseSourceCycleByMasterId.get(masterId) ||
//       payrollBaseSourceCycleByMasterId.get(String(employee.empId || "").trim());
//     // A prior cycle contributes only its finalized new_base_pay to the next
//     // cycle. Do not seed editable/decision fields from an archived payroll row.
//     // Same-cycle payroll uploads and same-year shared Annual uploads retain
//     // their existing mapping behaviour.
//     const payrollIsCarryForwardSource = Boolean(
//       payroll &&
//       previousPayrollBaseSource &&
//       payroll === previousPayrollBaseSource &&
//       previousPayrollBaseSourceCycle &&
//       (exceptionalCycle ||
//         Number(cycleYear(previousPayrollBaseSourceCycle)) <
//           Number(currentYear) ||
//         cycleTypeOf(previousPayrollBaseSourceCycle.name) === "Exceptional"),
//     );
//     // Hike Amount / Hike % are decisions for the new appraisal cycle,
//     // never carry-forward payroll inputs. If an existing generated row still
//     // contains exactly the historical payroll value, clear that stale default.
//     // A different value is treated as a deliberate current-cycle edit.
//     if (existing && previousPayrollBaseSource) {
//       [
//         ["hike_amount", ["hike_amount", "hikeAmt"]],
//         ["hike_pct", ["hike_pct", "hike", "hikePct"]],
//       ].forEach(([field, aliases]) => {
//         const destination = appraisalSheetColumnByLower
//           ? appraisalSheetColumnByLower.get(field)
//           : field;
//         if (appraisalSheetColumns && !destination) return;
//         const oldValue = fieldValue(existing, ...aliases);
//         const historicalValue = fieldValue(
//           previousPayrollBaseSource,
//           ...aliases,
//         );
//         if (
//           oldValue !== undefined &&
//           oldValue !== null &&
//           historicalValue !== undefined &&
//           historicalValue !== null &&
//           String(oldValue).trim() !== "" &&
//           String(historicalValue).trim() !== "" &&
//           Number(String(oldValue).replace(/[,₹%\\s]/g, "")) ===
//             Number(String(historicalValue).replace(/[,₹%\\s]/g, ""))
//         ) {
//           payload[destination || field] = null;
//         }
//       });
//     }
//     const previousNewBasePay = previousPayrollBaseSource
//       ? fieldValue(previousPayrollBaseSource, "new_base_pay", "newBasePay")
//       : undefined;
//     const currentBasePayColumn = appraisalSheetColumnByLower
//       ? appraisalSheetColumnByLower.get("current_annual_base_pay")
//       : "current_annual_base_pay";
//     if (
//       previousNewBasePay !== undefined &&
//       previousNewBasePay !== null &&
//       String(previousNewBasePay).trim() !== "" &&
//       (!appraisalSheetColumns || currentBasePayColumn)
//     ) {
//       // This source-owned field must override stale / zero values on an existing
//       // sheet row as well as seed a new row. Use the live column casing.
//       payload[currentBasePayColumn || "current_annual_base_pay"] =
//         bigintMoneyValue(previousNewBasePay, "current_annual_base_pay");
//     }
//     // Prior-cycle carry-forward is intentionally limited to
//     // current_annual_base_pay; previous-cycle total rewards are not copied.

//     if (payroll && !payrollIsCarryForwardSource) {
//       const payrollFieldMap = {
//         current_annual_base_pay: ["current_annual_base_pay", "base_pay"],
//         joining_bonus: ["joining_bonus"],
//         performance_bonus: ["performance_bonus"],
//         retention_bonus: ["retention_bonus"],
//         total_ctc_with_rewards: [
//           "total_CTC_with_rewards",
//           "total_ctc_with_rewards",
//           "total_ctc",
//         ],
//         total_rewards_hike_amount: ["total_rewards_hike_amount"],
//         total_bonus: ["total_bonus"],
//         new_base_pay: ["new_base_pay"],
//         target_pb_allocated_for_may: [
//           "target_performance_bonus_for_next_year",
//           "target_performance_bonus_next_year",
//         ],
//         target_pb_criteria: [
//           "target_pb_criteria",
//           "target_performance_bonus_criteria",
//         ],
//       };
//       Object.entries(payrollFieldMap).forEach(([sheetField, payrollFields]) => {
//         // Resolve destination columns case-insensitively because Catalyst
//         // schemas may retain Excel-style casing (for example total_CTC_with_rewards).
//         const destination = appraisalSheetColumnByLower
//           ? appraisalSheetColumnByLower.get(sheetField.toLowerCase())
//           : sheetField;
//         if (appraisalSheetColumns && !destination) return;
//         const value = payrollFields
//           .map((field) => fieldValue(payroll, field))
//           .find(
//             (candidate) =>
//               candidate !== undefined &&
//               candidate !== null &&
//               String(candidate).trim() !== "",
//           );
//         if (value === undefined) return;
//         // Current Annual Base Pay is governed by the selected previous payroll
//         // row's new_base_pay above. Do not let a different payroll field replace it.
//         if (sheetField === "current_annual_base_pay") return;
//         // Preserve manually populated non-zero values, but repair zeros left by
//         // an earlier generation when payroll was missing or mapped incorrectly.
//         const existingValue = fieldValue(existing || {}, sheetField);
//         const existingNumber = Number(
//           String(existingValue ?? "")
//             .replace(/,/g, "")
//             .trim(),
//         );
//         const sourceNumber = Number(String(value).replace(/,/g, "").trim());
//         const existingIsEmptyOrZero =
//           existingValue === undefined ||
//           existingValue === null ||
//           String(existingValue).trim() === "" ||
//           (Number.isFinite(existingNumber) &&
//             existingNumber === 0 &&
//             Number.isFinite(sourceNumber) &&
//             sourceNumber !== 0);
//         if (!existing || existingIsEmptyOrZero) {
//           payload[destination || sheetField] = value;
//         }
//       });
//     }

//     // Exceptional reuses Annual feedback/rating above, but does not copy
//     // prior-cycle editable appraisal fields. Current Annual Base Pay is set
//     // exclusively from the selected Payroll_Data.new_base_pay source above.

//     const joiningDate = toCatalystDate(
//       employee.joining_date ||
//         employee.date_of_join ||
//         employee.date_of_joining ||
//         employee.doj,
//     );
//     // Don't send "" to Catalyst Date columns; it rejects empty strings as invalid dates.
//     // Omitting an absent/invalid optional date also preserves the existing value on updates.
//     if (
//       joiningDate &&
//       (!appraisalSheetColumns || appraisalSheetColumns.has("joining_date"))
//     ) {
//       payload.joining_date = joiningDate;
//     }
//     // Appraisal_Sheet.appraiser_tech_ed is a bigint lookup/reference, not a display name.
//     // Resolve imported names/employee IDs to the matching Employee_Master ROWID.
//     // Catalyst may preserve Excel-style column casing (for example Appraiser_Tech_ED),
//     // so always resolve the actual destination column case-insensitively.
//     const appraiserReference = resolveEmployeeReference(
//       delegatedAppraiser || employee.appraiser_tech_ed,
//       employeeMasterRows,
//     );
//     const appraiserSheetColumn = appraisalSheetColumnByLower
//       ? appraisalSheetColumnByLower.get("appraiser_tech_ed")
//       : "appraiser_tech_ed";
//     if (
//       appraiserReference &&
//       /^\d+$/.test(appraiserReference) &&
//       (!appraisalSheetColumns || appraiserSheetColumn)
//     ) {
//       payload[appraiserSheetColumn || "appraiser_tech_ed"] = appraiserReference;
//     }
//     // Default Comp Manager: preserve an explicit Delegation / existing valid
//     // assignment; otherwise use the previous year's Comp Manager, then the
//     // current Director. Do not silently substitute the Tech-ED or Employee
//     // Master's unrelated Comp Manager field.
//     const previousPayrollCompManager =
//       String(savedDelegation?.previous_comp_manager || "").trim() ||
//       (previousPayrollBaseSource
//         ? String(
//             fieldValue(
//               previousPayrollBaseSource,
//               "Comp_Manager",
//               "comp_manager",
//               "comp_manager_name",
//               "compManager",
//               "compensation_manager",
//             ) ?? "",
//           ).trim()
//         : "");
//     const currentDirector = String(
//       fieldValue(
//         employeeMasterById.get(masterId) || {},
//         "director",
//         "director_name",
//         "current_director",
//         "director_emp_id",
//       ) ?? "",
//     ).trim();
//     // Read existing values case-insensitively and unwrap Catalyst lookup refs.
//     // The table may expose Comp_Manager rather than comp_manager.
//     const compManagerSheetColumn = appraisalSheetColumnByLower
//       ? appraisalSheetColumnByLower.get("comp_manager")
//       : "comp_manager";
//     const storedCompManager = delegationReferenceId(
//       fieldValue(existing || {}, "comp_manager"),
//     );
//     const delegatedId = compManagerEmployeeId(delegatedCompManager);
//     const storedId = compManagerEmployeeId(storedCompManager);
//     const previousManagerId = compManagerEmployeeId(previousPayrollCompManager);
//     const directorId = compManagerEmployeeId(currentDirector);
//     const finalCompManager =
//       delegatedId || storedId || previousManagerId || directorId || "";
//     if (!appraisalSheetColumns || compManagerSheetColumn) {
//       // Write when it differs (this also blanks an old free-text value).
//       if (
//         finalCompManager !== storedId &&
//         (finalCompManager || storedId)
//       ) {
//         payload[compManagerSheetColumn || "comp_manager"] =
//           finalCompManager.slice(0, 30);
//       }
//     }
//     if (!finalCompManager) compManagerMissing.push(empId);
//     if (existing) {
//       // Only touch rows where something differs from what is already stored.
//       // A lookup column can come back as an object; compare its row ID.
//       const storedValue = (key) => {
//         const value = fieldValue(existing, key);
//         const lower = String(key).toLowerCase();
//         if (lower === "appraiser_tech_ed")
//           return delegationReferenceId(value);
//         if (lower === "comp_manager")
//           return compManagerEmployeeId(delegationReferenceId(value));
//         return value;
//       };
//       const comparableNextValue = (key, value) => {
//         const lower = String(key).toLowerCase();
//         if (lower === "appraiser_tech_ed")
//           return delegationReferenceId(value);
//         if (lower === "comp_manager")
//           return compManagerEmployeeId(delegationReferenceId(value));
//         return value;
//       };
//       const differs = Object.keys(payload).some(
//         (key) =>
//           key !== "ROWID" &&
//           !sameSheetValue(storedValue(key), comparableNextValue(key, payload[key])),
//       );
//       if (differs) {
//         const nextCompManager = Object.keys(payload).find(
//           (key) => key.toLowerCase() === "comp_manager",
//         );
//         const nextAppraiser = Object.keys(payload).find(
//           (key) => key.toLowerCase() === "appraiser_tech_ed",
//         );
//         if (
//           (nextCompManager &&
//             !sameSheetValue(
//               storedValue(nextCompManager),
//               comparableNextValue(nextCompManager, payload[nextCompManager]),
//             )) ||
//           (nextAppraiser &&
//             !sameSheetValue(
//               storedValue(nextAppraiser),
//               comparableNextValue(nextAppraiser, payload[nextAppraiser]),
//             ))
//         )
//           assignmentsUpdated += 1;
//         sheetUpdates.push(payload);
//       } else {
//         unchanged += 1;
//       }
//     } else {
//       sheetInserts.push(payload);
//     }
//   }

//   // Written 100 rows per call (one call per employee took ~80 ms each, so a
//   // 2,000-employee sheet ran past Catalyst's request limit and the browser's
//   // automatic resend generated it again). Rows left at writeDeadline are
//   // reported as remaining; the next Generate adds them, as a rerun only writes
//   // what is missing or different.
//   let remaining = 0;
//   for (const [list, kind] of [
//     [sheetUpdates, "update"],
//     [sheetInserts, "insert"],
//   ]) {
//     const outcomes = await writeRowsInBatches(
//       tables.employees,
//       list,
//       kind,
//       writeDeadline,
//     );
//     outcomes.forEach((outcome) => {
//       if (outcome.ok) {
//         if (kind === "insert") created += 1;
//         else updated += 1;
//       } else if (outcome.skipped) {
//         remaining += 1;
//       } else {
//         throw outcome.error;
//       }
//     });
//   }

//   // Appraisal_Sheet must be an exact projection of this cycle's
//   // Eligibility_List. Remove stale rows when an employee is no longer
//   // present as Eligible, without touching rows from other cycles.
//   const eligibleSheetRowsToRemove = sheetRows.filter((row) => {
//     if (String(row.cycle_id || "") !== String(cycle.id)) return false;
//     const rowMasterId = String(row.emp_master_row_id || "").trim();
//     const rowEmpId = String(row.emp_id || "")
//       .trim()
//       .toLowerCase();
//     const isStillEligible =
//       (rowMasterId && eligibleMasterIds.has(rowMasterId)) ||
//       (rowEmpId && eligibleEmpIds.has(rowEmpId));
//     return !isStillEligible;
//   });
//   const staleSheetRowIds = eligibleSheetRowsToRemove
//     .map((row) => rowId(row))
//     .filter(Boolean);
//   for (let index = 0; index < staleSheetRowIds.length; index += 100) {
//     await tables.employees.deleteRows(
//       staleSheetRowIds.slice(index, index + 100),
//     );
//   }

//   const upToDate =
//     created === 0 &&
//     updated === 0 &&
//     assignmentsUpdated === 0 &&
//     staleSheetRowIds.length === 0 &&
//     remaining === 0;
//   // A run that changed nothing is not worth an audit entry.
//   if (!upToDate || !alreadyGenerated) {
//     await writeAudit(tables.audit, {
//       actor,
//       source: "cycle",
//       cycle,
//       action: alreadyGenerated
//         ? "Appraisal Sheet updated"
//         : "Appraisal Sheet generated",
//       details: {
//         kind: "cycle",
//         action: alreadyGenerated
//           ? "Appraisal Sheet updated"
//           : "Appraisal Sheet generated",
//         message: `Added ${created} new and updated ${updated} existing Appraisal Sheet rows from Eligibility List (${unchanged} already up to date).`,
//         cycleName: cycle.name,
//         created,
//         updated,
//         unchanged,
//         removedStaleRows: staleSheetRowIds.length,
//         eligible: eligibleRows.length,
//         ...(remaining ? { remaining } : {}),
//       },
//     });
//   }
//   return {
//     cycleId: cycle.id,
//     cycleName: cycle.name,
//     created,
//     updated,
//     unchanged,
//     // Same numbers under the names the Delegation screen shows.
//     inserted: created,
//     skipped: unchanged,
//     assignmentsUpdated,
//     removedStaleRows: staleSheetRowIds.length,
//     eligible: eligibleRows.length,
//     // Employees left without a Comp Manager (not set, or not found in
//     // Employee Master). Delegation shows an alert asking HR to set them.
//     compManagerMissing: compManagerMissing.length,
//     compManagerMissingIds: compManagerMissing.slice(0, 50),
//     alreadyGenerated,
//     upToDate: alreadyGenerated && upToDate,
//     // Rows not written before the time limit: Generate again to add them.
//     remaining,
//     partial: remaining > 0,
//   };
// }

// // Payroll Master fields (Access > Fields) -> the keys that carry each value in a payroll record.
// // A field set to Hidden for the caller is removed from the record before it is sent.
// const PAYROLL_FIELD_KEYS = {
//   payrollMaster_effective_date: ["effectiveDate", "effective_date"],
//   payrollMaster_fy_year: ["fyYear", "fy_year"],
//   payrollMaster_current_annual_base_pay: ["basePay", "current_annual_base_pay"],
//   payrollMaster_joining_bonus: ["joiningBonus", "joining_bonus"],
//   payrollMaster_performance_bonus: ["performanceBonus", "performance_bonus"],
//   payrollMaster_retention_bonus: ["retentionBonus", "retention_bonus"],
//   payrollMaster_hike: ["hikePct", "hike_pct"],
//   payrollMaster_hike_amount: ["hikeAmt", "hike_amount"],
//   payrollMaster_total_ctc_with_rewards: [
//     "totalCtcRewards",
//     "total_CTC_with_rewards",
//   ],
//   payrollMaster_total_reward_hike_amount: [
//     "totalRewardHikeAmt",
//     "total_rewards_hike_amount",
//   ],
//   payrollMaster_total_reward_hike: [
//     "totalRewardHikePct",
//     "total_reward_hike_pct",
//   ],
//   payrollMaster_target_performance_bonus_for_next_year: [
//     "targetPbNextYear",
//     "target_performance_bonus_for_next_year",
//   ],
//   payrollMaster_target_pb_criteria: ["targetPbCriteria", "target_pb_criteria"],
//   payrollMaster_total_bonus: ["totalBonus", "total_bonus"],
//   payrollMaster_new_base_pay: ["newBasePay", "new_base_pay"],
//   payrollMaster_rb_to_be_paid: ["rbPaid", "rb_to_be_paid"],
//   payrollMaster_month_rb: ["rbMonth", "month_rb"],
//   payrollMaster_pb_to_be_paid: ["pbPaid", "pb_to_be_paid"],
//   payrollMaster_month_pb: ["pbMonth", "month_pb"],
//   payrollMaster_tb_to_be_paid: ["tbPaid", "tb_to_be_paid"],
//   payrollMaster_month_tb: ["tbMonth", "month_tb"],
// };
// function stripHiddenPayrollFields(a, record) {
//   const out = { ...record };
//   Object.entries(PAYROLL_FIELD_KEYS).forEach(([fieldKey, keys]) => {
//     if (a && a.fields && a.fields[fieldKey] === "hidden")
//       keys.forEach((k) => delete out[k]);
//   });
//   return out;
// }

// function mapPayroll(
//   row,
//   cycleByName,
//   cycleById,
//   employeeById = new Map(),
//   locations = [],
// ) {
//   const rawCycleValue =
//     row.appraisal_cycle_name ?? row.appraisal_cycle_id ?? row.cycle_id ?? "";
//   const cycleKey =
//     rawCycleValue && typeof rawCycleValue === "object"
//       ? String(
//           rawCycleValue.ROWID ??
//             rawCycleValue.rowid ??
//             rawCycleValue.id ??
//             rawCycleValue.cycle_name ??
//             rawCycleValue.value ??
//             "",
//         ).trim()
//       : String(rawCycleValue || "").trim();
//   // Legacy payroll rows may store either the cycle name or Appraisal_Cycle_Master ROWID.
//   // Resolve by name first, then by ROWID, and normalize the displayed value back to the cycle name.
//   const cycle =
//     cycleByName.get(cycleKey.toLowerCase()) || cycleById.get(cycleKey);
//   const employeeReference =
//     row.emp_id && typeof row.emp_id === "object"
//       ? String(
//           row.emp_id.ROWID ??
//             row.emp_id.rowid ??
//             row.emp_id.id ??
//             row.emp_id.emp_id ??
//             "",
//         )
//       : String(row.emp_id || "").trim();
//   const employee = employeeById.get(employeeReference.toLowerCase());
//   const businessEmpId = employee?.emp_id ?? "";
//   const employeeName = employee?.emp_name || employee?.name || "";
//   const num = (key) =>
//     row[key] === undefined || row[key] === null || row[key] === ""
//       ? 0
//       : Number(row[key]) || 0;
//   const text = (key) =>
//     row[key] === undefined || row[key] === null ? "" : String(row[key]);
//   const locationColumn = Object.keys(employee || {}).find((key) =>
//     [
//       "location",
//       "work_location",
//       "location_name",
//       "office_location",
//       "base_location",
//     ].includes(key.toLowerCase()),
//   );
//   return {
//     ...row,
//     id: rowId(row),
//     location: employeeLocationName(employee, locations),
//     // Payroll stores the Employee Master ROWID as the foreign key. Expose
//     // the human/business Employee ID to the UI instead of the internal ROWID.
//     emp_id: businessEmpId || text("emp_id"),
//     emp_name: employeeName || text("emp_name"),
//     appraisal_cycle_name: cycle?.name || text("appraisal_cycle_name"),
//     empId: businessEmpId || text("emp_id"),
//     empName: employeeName || text("emp_name"),
//     appraisalCycleName: cycle?.name || text("appraisal_cycle_name"),
//     effectiveDate: cycle?.effective || "",
//     fyYear: text("fy_year"),
//     basePay: num("current_annual_base_pay"),
//     joiningBonus: num("joining_bonus"),
//     performanceBonus: num("performance_bonus"),
//     retentionBonus: num("retention_bonus"),
//     hikePct: num("hike_pct"),
//     hikeAmt: num("hike_amount"),
//     totalCtcRewards: num("total_CTC_with_rewards"),
//     totalRewardHikeAmt: num("total_rewards_hike_amount"),
//     totalRewardHikePct: num("total_reward_hike_pct"),
//     totalBonus: num("total_bonus"),
//     newBasePay: num("new_base_pay"),
//     rbPaid: num("rb_to_be_paid"),
//     rbMonth: text("month_rb"),
//     pbPaid: num("pb_to_be_paid"),
//     pbMonth: text("month_pb"),
//     tbPaid: num("tb_to_be_paid"),
//     tbMonth: text("month_tb"),
//     cycleId: cycle?.id || "",
//     createdTime: text("CREATEDTIME"),
//     targetPbNextYear: num("target_performance_bonus_for_next_year"),
//     targetPbCriteria: text("target_pb_criteria"),
//   };
// }

// async function validateUpload(tables, body, accessContext = null) {
//   const selectedCycleId = String(body.cycleId || "").trim();
//   const sourceBatch = String(body.batchId || "").trim();
//   const sourceFile = String(body.fileName || "");
//   const records = body.records;
//   if (!selectedCycleId) throw new ApiError("An appraisal cycle is required.");
//   if (!sourceBatch || sourceBatch.length > 80)
//     throw new ApiError("A valid upload batch ID is required.");
//   if (
//     !Array.isArray(records) ||
//     records.length === 0 ||
//     records.length > MAX_UPLOAD_ROWS
//   ) {
//     throw new ApiError(
//       `Upload must contain between 1 and ${MAX_UPLOAD_ROWS} rows.`,
//     );
//   }
//   if (sourceFile.length > 255)
//     throw new ApiError("The file name exceeds 255 characters.");

//   const [cycleRows, masterRows, payrollRows] = await Promise.all([
//     getAllRows(tables.cycles),
//     getAllRows(tables.employeeMaster),
//     getAllRows(tables.payroll),
//   ]);
//   const cycles = cycleRows.map(normalizeCycle);
//   const selectedCycle = cycles.find((item) => item.id === selectedCycleId);
//   if (!selectedCycle)
//     throw new ApiError("The selected appraisal cycle no longer exists.", 404);

//   const cycleById = new Map(cycles.map((item) => [item.id, item]));
//   const cycleByName = new Map(
//     cycles.map((item) => [item.name.toLowerCase(), item]),
//   );
//   const masterByEmpId = new Map();
//   masterRows.forEach((row) => {
//     const key = String(row.emp_id || "")
//       .trim()
//       .toLowerCase();
//     if (key) masterByEmpId.set(key, row);
//   });

//   const existingByKey = new Map();
//   const masterRowIdByEmpId = new Map(
//     masterRows
//       .map((row) => [
//         String(row.emp_id || "")
//           .trim()
//           .toLowerCase(),
//         String(row.ROWID ?? row.rowid ?? "").trim(),
//       ])
//       .filter(([empId, rowIdValue]) => empId && rowIdValue),
//   );
//   const referenceValue = (value) => {
//     if (value && typeof value === "object") {
//       return String(
//         value.ROWID ??
//           value.rowid ??
//           value.id ??
//           value.ID ??
//           value.value ??
//           value.emp_id ??
//           value.employee_id ??
//           value.cycle_name ??
//           value.appraisal_cycle_name ??
//           "",
//       ).trim();
//     }
//     return String(value ?? "").trim();
//   };
//   const employeeKey = (value) => {
//     const raw = referenceValue(value).toLowerCase();
//     return masterRowIdByEmpId.get(raw) || raw;
//   };
//   const cycleKey = (value) => {
//     const raw = referenceValue(value);
//     const matched = cycleById.get(raw) || cycleByName.get(raw.toLowerCase());
//     return matched?.id || raw;
//   };
//   payrollRows.forEach((row) => {
//     const key = `${employeeKey(row.emp_id)}|${cycleKey(row.appraisal_cycle_name)}`;
//     existingByKey.set(key, row);
//   });

//   const seen = new Set();
//   const validated = records.map((record, index) => {
//     const input =
//       record && typeof record === "object" && !Array.isArray(record)
//         ? record
//         : {};
//     const rowNumber = Number(input.row) || index + 2;
//     const empId = String(input.empId || "").trim();
//     const requestedCycle = String(input.appraisalCycleName || "").trim();
//     const rowCycle = requestedCycle
//       ? cycleById.get(requestedCycle) ||
//         cycleByName.get(requestedCycle.toLowerCase()) ||
//         null
//       : selectedCycle;
//     const errors = [];

//     if (!record || typeof record !== "object" || Array.isArray(record)) {
//       errors.push("Row data must be an object.");
//     }
//     if (!empId) {
//       errors.push("Employee ID is required.");
//     } else if (!masterByEmpId.has(empId.toLowerCase())) {
//       errors.push("Employee ID not found in Employee Master.");
//     }
//     if (requestedCycle && !rowCycle) {
//       errors.push(
//         `Appraisal Cycle Name "${requestedCycle}" was not found. Create this cycle before uploading payroll.`,
//       );
//     }

//     const master = masterByEmpId.get(empId.toLowerCase());
//     if (accessContext?.role === "locationHr") {
//       const assignedLocation = String(accessContext.scope?.location || "")
//         .trim()
//         .toLowerCase();
//       if (!master || !access.inScope(accessContext, empId))
//         errors.push("Employee is outside your assigned location.");
//       if (
//         !rowCycle ||
//         !assignedLocation ||
//         String(rowCycle.location || "")
//           .trim()
//           .toLowerCase() !== assignedLocation
//       )
//         errors.push(
//           "Payroll can be uploaded only into an appraisal cycle for your assigned location.",
//         );
//     }
//     const masterRowId = String(master?.ROWID ?? master?.rowid ?? "").trim();
//     const key = `${masterRowId || empId.toLowerCase()}|${rowCycle?.id || ""}`;
//     if (seen.has(key))
//       errors.push(
//         "Duplicate Employee ID within this file for the same appraisal cycle.",
//       );
//     seen.add(key);

//     let payrollRow;
//     try {
//       if (!rowCycle) throw new ApiError("A valid appraisal cycle is required.");
//       payrollRow = toPayrollRow(
//         input,
//         rowCycle,
//         master,
//         sourceBatch,
//         sourceFile,
//       );
//     } catch (error) {
//       errors.push(error.message);
//     }

//     return {
//       row: rowNumber,
//       ok: errors.length === 0,
//       reason: errors.join(" "),
//       badFields: errors.length
//         ? Array.from(
//             new Set(
//               errors.flatMap((message) => {
//                 if (
//                   message.startsWith("Employee ID") ||
//                   message.startsWith("Duplicate Employee ID")
//                 )
//                   return ["empId"];
//                 if (message.startsWith("Appraisal Cycle Name"))
//                   return ["appraisalCycleName"];
//                 return Object.keys(PAYROLL_FIELDS).filter(
//                   (field) =>
//                     message.startsWith(`${field} `) ||
//                     message.startsWith(`${field} exceeds`),
//                 );
//               }),
//             ),
//           )
//         : [],
//       payrollRow,
//       operation: existingByKey.has(key) ? "update" : "insert",
//       cycleId: rowCycle?.id || "",
//       cycleName: rowCycle?.name || "",
//     };
//   });
//   // The rows read here are passed on so commit doesn't read them again.
//   return { cycle: selectedCycle, rows: validated, masterRows, payrollRows };
// }
// async function getImportColumnSet(table) {
//   const result = await table.getPagedRows({ maxRows: 1 });
//   const row =
//     Array.isArray(result?.data) && result.data.length ? result.data[0] : {};
//   return new Set(
//     Object.keys(row).filter(
//       (name) => !SCHEMA_SYSTEM_COLUMNS.has(String(name).toUpperCase()),
//     ),
//   );
// }

// const IMPORT_FIELD_MAP = {
//   fb: {
//     empId: "emp_ID",
//     empName: "emp_name",
//     designation: "designation",
//     lastAppraisalDate: "last_appraisal_date",
//     lastAppraisal: "last_appraisal_date", // legacy upload key
//     rrPercent: "revenue_released",
//     revenueReleased: "revenue_released",
//     grossMargin: "gross_margin",
//     managerFeedback: "manager_feedback",
//     managerRating: "manager_rating",
//     clientManager: "client_manager_feedback",
//     clientFeedback: "client_feedback",
//     clientRating: "client_rating",
//     interviewCount: "interview_count",
//     atRisk: "at_risk",
//     department: "Department",
//     band: "Band",
//     effectiveDate: "Effective_Date",
//     costCenterClient: "CostCenter_Client",
//     clientManagerName: "Client_Manager",
//     compManagerName: "Comp_Manager",
//     techEd: "Tech_ED",
//     promo: "eligible_for_promotion",
//     newTitle: "new_title",
//     remarks: "remarks",
//     fyYear: "fy_year",
//     appraisalCycleName: "appraisal_cycle_name",
//   },
//   sheet: {
//     empId: "emp_id",
//     newRB: "retention_bonus",
//     rbMonth: "rb_month",
//     newPB: "performance_bonus",
//     pbMonth: "pb_month",
//     newPBInst: "performance_bonus_installment",
//     hikeAmt: "hike_amount",
//     hikePct: "hike_pct",
//     tpbNext: "target_performance_bonus",
//     promo: "promotion",
//     newTitle: "title",
//     remarks: "remarks",
//     criteria: "target_pb_criteria",
//   },
// };

// const IMPORT_NUMERIC_FIELDS = new Set([
//   "rrPercent",
//   "revenueReleased",
//   "grossMargin",
//   "managerRating",
//   "interviewCount",
//   "fyYear",
//   "newRB",
//   "newPB",
//   "newPBInst",
//   "hikeAmt",
//   "hikePct",
//   "tpbNext",
// ]);

// function normalizeImportValue(key, value) {
//   if (value === undefined || value === null || value === "") return "";
//   if (IMPORT_NUMERIC_FIELDS.has(key)) {
//     const number = Number(
//       String(value).replace(/,/g, "").replace(/[%$]/g, "").trim(),
//     );
//     if (!Number.isFinite(number) || number < 0) {
//       throw new ApiError(key + " must be a non-negative number.");
//     }
//     if (key === "fyYear" && !Number.isInteger(number)) {
//       throw new ApiError("FY Year must be a whole number.");
//     }
//     if (key === "interviewCount" && !Number.isInteger(number)) {
//       throw new ApiError("Interview Count must be a whole number.");
//     }
//     return number;
//   }
//   return String(value).trim();
// }

// // options.onlyEmpIds (lower-case Employee IDs): refresh only these employees'
// // sheet rows - the ones an upload changed - instead of every row of the cycle.
// // options.deadline: stop writing then; the rest is refreshed by the next
// // upload or Generate.
// async function syncFeedbackToAppraisalSheet(
//   tables,
//   cycle,
//   actor = "",
//   uploadedValuesByEmpId = new Map(),
//   options = {},
// ) {
//   if (!cycle?.id) return { updated: 0, matched: 0, skipped: 0 };

//   const [feedbackRows, masterRows, sheetRows, sheetColumnsRaw] =
//     await Promise.all([
//       getAllRows(tables.feedback),
//       getAllRows(tables.employeeMaster),
//       getAllRows(tables.employees),
//       tables.employees.getAllColumns(),
//     ]);
//   const sheetColumns = new Map(
//     (sheetColumnsRaw || [])
//       .map((column) => String(column.column_name || "").trim())
//       .filter(Boolean)
//       .map((name) => [name.toLowerCase(), name]),
//   );
//   const valueOf = (row, ...aliases) => {
//     if (!row) return undefined;
//     const keys = Object.keys(row);
//     for (const alias of aliases) {
//       const actual = keys.find(
//         (key) => key.toLowerCase() === String(alias).toLowerCase(),
//       );
//       if (
//         actual !== undefined &&
//         row[actual] !== null &&
//         row[actual] !== undefined &&
//         String(row[actual]).trim() !== ""
//       ) {
//         return row[actual];
//       }
//     }
//     return undefined;
//   };
//   // Catalyst lookup columns can arrive as objects instead of plain ROWID
//   // strings. Unwrap them before matching employee and cycle records; String(obj)
//   // becomes "[object Object]" and silently prevents all three fields syncing.
//   const referenceText = (value) => {
//     if (value && typeof value === "object") {
//       return String(
//         value.ROWID ??
//           value.rowid ??
//           value.id ??
//           value.ID ??
//           value.value ??
//           value.emp_id ??
//           value.employee_id ??
//           value.cycle_name ??
//           value.appraisal_cycle_name ??
//           "",
//       ).trim();
//     }
//     return String(value ?? "").trim();
//   };
//   const idOf = (row) =>
//     referenceText(row?.ROWID ?? row?.rowid ?? row?.id ?? row?.ID ?? "");
//   const cycleIds = new Set(
//     [cycle.id, cycle.sourceRowId, cycle.name]
//       .map((value) => referenceText(value).toLowerCase())
//       .filter(Boolean),
//   );
//   const masterByRowId = new Map(
//     masterRows.map((row) => [idOf(row), row]).filter(([id]) => id),
//   );
//   const masterByEmpId = new Map(
//     masterRows
//       .map((row) => [
//         String(valueOf(row, "emp_id", "employee_id", "emp_code") || "")
//           .trim()
//           .toLowerCase(),
//         row,
//       ])
//       .filter(([id]) => id),
//   );
//   const feedbackByMasterId = new Map();
//   const feedbackByEmpId = new Map();
//   const feedbackTime = (row) =>
//     String(valueOf(row, "MODIFIEDTIME", "CREATEDTIME", "ROWID") || "");
//   feedbackRows.forEach((row) => {
//     const feedbackCycleId = referenceText(
//       valueOf(
//         row,
//         "appraisal_cycle_name",
//         "appraisal_cycle_id",
//         "cycle_id",
//         "cycle_name",
//         "appraisal_year",
//       ),
//     );
//     if (!cycleIds.has(feedbackCycleId.toLowerCase())) return;
//     const rawEmployee = referenceText(
//       valueOf(
//         row,
//         "emp_ID",
//         "emp_id",
//         "employee_master_row_id",
//         "employee_id",
//         "emp_code",
//       ),
//     );
//     if (!rawEmployee) return;
//     const master =
//       masterByRowId.get(rawEmployee) ||
//       masterByEmpId.get(rawEmployee.toLowerCase());
//     const masterId = master ? idOf(master) : rawEmployee;
//     const empId = String(
//       valueOf(master, "emp_id", "employee_id", "emp_code") || rawEmployee,
//     )
//       .trim()
//       .toLowerCase();
//     const previousMaster = feedbackByMasterId.get(masterId);
//     if (
//       !previousMaster ||
//       feedbackTime(row).localeCompare(feedbackTime(previousMaster), undefined, {
//         numeric: true,
//       }) >= 0
//     ) {
//       feedbackByMasterId.set(masterId, row);
//     }
//     const previousEmp = feedbackByEmpId.get(empId);
//     if (
//       empId &&
//       (!previousEmp ||
//         feedbackTime(row).localeCompare(feedbackTime(previousEmp), undefined, {
//           numeric: true,
//         }) >= 0)
//     ) {
//       feedbackByEmpId.set(empId, row);
//     }
//   });

//   const sourceMappings = [
//     { destination: ["manager_rating"], source: ["manager_rating"] },
//     {
//       destination: ["rr_percent", "rr", "revenue_released"],
//       source: ["rr_percent", "revenue_released", "rr"],
//     },
//     { destination: ["gross_margin"], source: ["gross_margin"] },
//     { destination: ["yoe_ratio"], source: ["yoe_ratio"] },
//     {
//       destination: [
//         "CostCenter_Client",
//         "cost_center_client",
//         "costcenter_client",
//       ],
//       source: ["CostCenter_Client", "cost_center_client", "costcenter_client"],
//     },
//     {
//       destination: ["client_manager_feedback", "clientManagerFeedback"],
//       source: ["client_manager_feedback", "clientManagerFeedback"],
//     },
//     {
//       destination: ["client_rating", "clientRating"],
//       source: ["client_rating", "clientRating"],
//     },
//   ];
//   let updated = 0;
//   let matched = 0;
//   let skipped = 0;
//   const pendingUpdates = [];
//   for (const sheetRow of sheetRows) {
//     const sheetCycleId = referenceText(
//       valueOf(
//         sheetRow,
//         "cycle_id",
//         "appraisal_cycle_id",
//         "appraisal_cycle_name",
//       ),
//     );
//     if (!cycleIds.has(sheetCycleId.toLowerCase())) continue;
//     const masterId = referenceText(
//       valueOf(sheetRow, "emp_master_row_id", "employee_master_id"),
//     );
//     const empId = referenceText(
//       valueOf(sheetRow, "emp_id", "employee_id"),
//     ).toLowerCase();
//     if (options.onlyEmpIds && !options.onlyEmpIds.has(empId)) continue;
//     const master = masterByRowId.get(masterId) || masterByEmpId.get(empId);
//     const resolvedMasterId = master ? idOf(master) : masterId;
//     const feedback =
//       feedbackByMasterId.get(resolvedMasterId) || feedbackByEmpId.get(empId);
//     if (!feedback) continue;
//     matched += 1;
//     const uploaded = uploadedValuesByEmpId.get(empId) || {};
//     const payload = { ROWID: idOf(sheetRow) };
//     for (const mapping of sourceMappings) {
//       const destination = mapping.destination
//         .map((name) => sheetColumns.get(name.toLowerCase()))
//         .find(Boolean);
//       if (!destination) continue;
//       let value;
//       if (
//         mapping.destination.some((name) =>
//           ["rr_percent", "rr"].includes(name.toLowerCase()),
//         ) &&
//         uploaded.rrPercent !== undefined &&
//         uploaded.rrPercent !== null &&
//         String(uploaded.rrPercent).trim() !== ""
//       ) {
//         value = uploaded.rrPercent;
//       } else if (
//         mapping.destination.some(
//           (name) => name.toLowerCase() === "yoe_ratio",
//         ) &&
//         uploaded.yoeRatio !== undefined &&
//         uploaded.yoeRatio !== null &&
//         String(uploaded.yoeRatio).trim() !== ""
//       ) {
//         value = uploaded.yoeRatio;
//       } else {
//         value = mapping.source
//           .map((name) => valueOf(feedback, name))
//           .find((candidate) => candidate !== undefined);
//       }
//       if (
//         value === undefined &&
//         mapping.destination.some((name) => name.toLowerCase() === "yoe_ratio")
//       ) {
//         const basePay =
//           Number(
//             valueOf(
//               master,
//               "current_annual_base_pay",
//               "base_pay",
//               "current_salary",
//             ),
//           ) || 0;
//         const experience =
//           Number(
//             valueOf(master, "total_experience", "total_exp", "experience"),
//           ) || 0;
//         if (basePay > 0 && experience > 0)
//           value = Math.round((basePay / 100000 / experience) * 100) / 100;
//       }
//       // A value already stored is not written again: a feedback upload used
//       // to rewrite every sheet row of the cycle, one call per row.
//       if (
//         value !== undefined &&
//         value !== null &&
//         String(value).trim() !== "" &&
//         !sameSheetValue(sheetRow[destination], value)
//       )
//         payload[destination] = value;
//     }
//     if (Object.keys(payload).length === 1) {
//       skipped += 1;
//       continue;
//     }
//     pendingUpdates.push(payload);
//   }
//   const outcomes = await writeRowsInBatches(
//     tables.employees,
//     pendingUpdates,
//     "update",
//     options.deadline,
//   );
//   const notRefreshed = outcomes.filter((outcome) => outcome.skipped).length;
//   outcomes.forEach((outcome) => {
//     if (outcome.ok) updated += 1;
//     else if (!outcome.skipped)
//       console.error(
//         "Appraisal Sheet feedback refresh failed:",
//         outcome.error?.message || outcome.error,
//       );
//   });

//   if (updated > 0) {
//     await writeAudit(tables.audit, {
//       actor: actor || "System",
//       source: "feedback_upload",
//       cycle,
//       action: "Appraisal Sheet feedback refreshed",
//       details: {
//         kind: "upload",
//         action: "Appraisal Sheet feedback refreshed",
//         message: `Refreshed feedback/rating fields for ${updated} existing Appraisal Sheet row(s).`,
//         cycleId: cycle.id,
//         cycleName: cycle.name,
//         updated,
//         matched,
//         skipped,
//       },
//     });
//   }
//   return {
//     updated,
//     matched,
//     skipped,
//     ...(notRefreshed ? { notRefreshed } : {}),
//   };
// }

// async function importRows(
//   tables,
//   body,
//   actor = "",
//   writeDeadline = 0,
//   accessContext = null,
// ) {
//   const screen = String(body.screen || "")
//     .trim()
//     .toLowerCase();
//   if (!["fb", "sheet"].includes(screen))
//     throw new ApiError("Unsupported upload type.");
//   let cycleId = String(body.cycleId || "").trim();
//   const cycleRows = await getAllRows(tables.cycles);
//   const normalizedCycles = cycleRows.map(normalizeCycle);
//   let cycle = cycleId
//     ? normalizedCycles.find((item) => item.id === cycleId)
//     : null;

//   // Feedback uploads may carry the cycle name from the CSV instead of the
//   // selected ROWID. Resolve that name to the Appraisal Cycle ROWID.
//   if (screen === "fb" && !cycle) {
//     const requestedCycleName = String(
//       body.appraisalCycleName || body.cycleName || cycleId || "",
//     )
//       .trim()
//       .toLowerCase();
//     if (requestedCycleName) {
//       cycle =
//         normalizedCycles.find(
//           (item) =>
//             String(item.name || "")
//               .trim()
//               .toLowerCase() === requestedCycleName ||
//             String(item.id || "")
//               .trim()
//               .toLowerCase() === requestedCycleName,
//         ) || null;
//       if (cycle) cycleId = cycle.id;
//     }
//   }
//   if (screen === "sheet" && !cycle) {
//     throw new ApiError("The selected appraisal cycle no longer exists.", 404);
//   }
//   if (cycle?.archived)
//     throw new ApiError("The selected cycle is archived.", 409);
//   if (accessContext?.role === "locationHr") {
//     const locationRows = await getAllRows(tables.locations);
//     const assignedAliases = locationAliases(
//       accessContext.scope?.location || "",
//       locationRows,
//     );
//     const cycleAliases = cycle
//       ? locationAliases(cycle.location || "", locationRows)
//       : new Set();
//     if (
//       !cycle ||
//       ![...assignedAliases].some((alias) => cycleAliases.has(alias))
//     )
//       throw new access.HttpError(
//         403,
//         "You can import only into a cycle in your assigned location.",
//       );
//   }
//   if (
//     ["fb", "sheet"].includes(screen) &&
//     (!cycle ||
//       String(cycle.status || "")
//         .trim()
//         .toLowerCase() !== "active")
//   ) {
//     throw new ApiError(
//       screen === "fb"
//         ? "Feedback & Rating uploads are allowed only for the Active appraisal cycle."
//         : "Appraisal Sheet uploads are allowed only for the Active appraisal cycle.",
//       409,
//     );
//   }

//   const targetTable = screen === "fb" ? tables.feedback : tables.payroll;
//   // Read the real schema even when Feedback_And_Rating is empty. This table
//   // uses mixed-case names such as Department and CostCenter_Client.
//   const columns =
//     screen === "fb"
//       ? await (async () => {
//           try {
//             const actual = await targetTable.getAllColumns();
//             const names = (actual || [])
//               .map((column) => String(column.column_name || "").trim())
//               .filter(Boolean);
//             if (names.length) return new Set(names);
//           } catch (error) {
//             console.warn(
//               "Could not inspect Feedback_And_Rating columns:",
//               error?.message || error,
//             );
//           }
//           return new Set([
//             "emp_ID",
//             "emp_name",
//             "designation",
//             "last_appraisal_date",
//             "revenue_released",
//             "gross_margin",
//             "manager_feedback",
//             "manager_rating",
//             "client_manager_feedback",
//             "client_feedback",
//             "client_rating",
//             "interview_count",
//             "at_risk",
//             "eligible_for_promotion",
//             "new_title",
//             "remarks",
//             "fy_year",
//             "appraisal_cycle_name",
//             "Department",
//             "Band",
//             "Effective_Date",
//             "CostCenter_Client",
//             "Client_Manager",
//             "Comp_Manager",
//             "Tech_ED",
//             "Upload_Batch",
//           ]);
//         })()
//       : await getImportColumnSet(targetTable);
//   const columnByLower = new Map(
//     [...columns].map((name) => [String(name).toLowerCase(), name]),
//   );
//   const fieldMap = IMPORT_FIELD_MAP[screen];
//   const records = Array.isArray(body.records) ? body.records : [];
//   if (!records.length || records.length > MAX_UPLOAD_ROWS)
//     throw new ApiError(
//       "Upload must contain between 1 and " + MAX_UPLOAD_ROWS + " rows.",
//     );

//   const employeeRows = await getAllRows(tables.employeeMaster);
//   if (accessContext?.role === "locationHr") {
//     const outside = records
//       .map((record) =>
//         String(
//           record?.empId || record?.emp_id || record?.employee_id || "",
//         ).trim(),
//       )
//       .filter((empId) => empId && !access.inScope(accessContext, empId));
//     if (outside.length)
//       throw new access.HttpError(
//         403,
//         "You can import only employees in your assigned location: " +
//           [...new Set(outside)].join(", ") +
//           ".",
//       );
//   }
//   const employeeIds = new Set(
//     employeeRows
//       .map((row) =>
//         String(row.emp_id || "")
//           .trim()
//           .toLowerCase(),
//       )
//       .filter(Boolean),
//   );
//   const existingRows = await getAllRows(targetTable);
//   const storedReference = (value) => {
//     if (value && typeof value === "object") {
//       return String(
//         value.ROWID ??
//           value.rowid ??
//           value.id ??
//           value.ID ??
//           value.value ??
//           value.emp_id ??
//           value.employee_id ??
//           value.cycle_name ??
//           value.appraisal_cycle_name ??
//           "",
//       ).trim();
//     }
//     return String(value ?? "").trim();
//   };
//   // Looked up once per row below; each map keeps the first match, as the
//   // per-row searches over the whole table did.
//   const masterByEmpId = new Map();
//   employeeRows.forEach((row) => {
//     const key = String(row.emp_id || "")
//       .trim()
//       .toLowerCase();
//     if (!masterByEmpId.has(key)) masterByEmpId.set(key, row);
//   });
//   const masterByRowId = new Map(
//     employeeRows.map((row) => [storedReference(row.ROWID ?? row.rowid), row]),
//   );
//   const canonicalEmployeeRef = (value) => {
//     const raw = storedReference(value);
//     const master =
//       masterByRowId.get(raw) || masterByEmpId.get(raw.toLowerCase());
//     return master ? storedReference(master.ROWID ?? master.rowid) : raw;
//   };
//   const canonicalCycleRef = (value) => {
//     const raw = storedReference(value);
//     const match = normalizedCycles.find(
//       (item) =>
//         item.id === raw ||
//         String(item.name || "")
//           .trim()
//           .toLowerCase() === raw.toLowerCase(),
//     );
//     return match?.id || raw;
//   };
//   const feedbackByKey = new Map();
//   if (screen === "fb") {
//     existingRows.forEach((row) => {
//       const key =
//         canonicalEmployeeRef(row.emp_ID ?? row.emp_id ?? "") +
//         "|" +
//         canonicalCycleRef(row.appraisal_cycle_name);
//       if (!feedbackByKey.has(key)) feedbackByKey.set(key, row);
//     });
//   }
//   // One Feedback row per employee and cycle: a second row for the same pair in
//   // one upload used to be inserted as a duplicate.
//   const seenInUpload = new Set();

//   let succeeded = 0;
//   let failed = 0;
//   let insertedCount = 0;
//   let updatedCount = 0;
//   let firstEffective = "";
//   const rows = [];
//   const pendingWrites = [];

//   for (const input of records) {
//     const rowNumber = Number(input?.row) || rows.length + 2;
//     const empId = String(input?.empId || "").trim();
//     const errors = [];
//     if (!empId) errors.push("Employee ID is required.");
//     else if (!employeeIds.has(empId.toLowerCase()))
//       errors.push("Employee ID not found in Employee Master.");

//     // Feedback files can contain historical records for different cycles in
//     // the same upload. Resolve the cycle from each row's business name/ID,
//     // rather than trusting the selected UI cycle ROWID.
//     const requestedRowCycle = String(input?.appraisalCycleName || "").trim();
//     const rowCycle =
//       screen === "fb"
//         ? normalizedCycles.find(
//             (item) =>
//               String(item.id || "").trim() === requestedRowCycle ||
//               String(item.name || "")
//                 .trim()
//                 .toLowerCase() === requestedRowCycle.toLowerCase(),
//           ) || cycle
//         : cycle;

//     const payload = {};
//     const master =
//       screen === "fb" ? masterByEmpId.get(empId.toLowerCase()) : null;
//     if (screen === "fb" && !master)
//       errors.push("Employee ID not found in Employee Master.");
//     if (!errors.length) {
//       for (const [key, column] of Object.entries(fieldMap)) {
//         if (input[key] === undefined) continue;
//         const actualColumn =
//           columnByLower.get(String(column).toLowerCase()) ||
//           (key === "rrPercent"
//             ? columnByLower.get("rr_percent") ||
//               columnByLower.get("revenue_released")
//             : null);
//         if (!actualColumn) {
//           // YoE ratio is calculated from Employee_Master in deployments where
//           // Feedback_And_Rating has no yoe_ratio column. Keep the uploaded
//           // value in the sync payload for Appraisal_Sheet, but don't reject
//           // an otherwise valid feedback row for this optional derived field.
//           if (screen === "fb" && ["yoeRatio", "rrPercent"].includes(key))
//             continue;
//           if (key !== "empId")
//             errors.push(
//               "Database column " +
//                 column +
//                 " is not available for this upload.",
//             );
//           continue;
//         }
//         try {
//           // Excel serial dates are not valid Catalyst date values. Skip an
//           // invalid last-appraisal value instead of rejecting the whole row.
//           if (
//             screen === "fb" &&
//             ["lastAppraisal", "lastAppraisalDate", "effectiveDate"].includes(
//               key,
//             ) &&
//             (typeof input[key] === "number" ||
//               !/^\d{4}-\d{2}-\d{2}$/.test(String(input[key]).trim()))
//           ) {
//             continue;
//           }
//           payload[actualColumn] = normalizeImportValue(key, input[key]);
//         } catch (error) {
//           errors.push(error.message);
//         }
//       }
//       if (screen === "fb") {
//         // Feedback foreign-key columns require native Catalyst ROWID values.
//         // Do not stringify the BIGINT ROWIDs before insert/update.
//         const masterRowId = master?.ROWID ?? master?.rowid ?? "";
//         if (!masterRowId) {
//           errors.push("Employee Master ROWID is missing for " + empId + ".");
//         }
//         if (columns.has("emp_ID")) payload.emp_ID = masterRowId;
//         if (columns.has("emp_name")) payload.emp_name = masterRowId;
//         // designation is a plain text column: keep the uploaded text, else use the master's.
//         if (
//           columns.has("designation") &&
//           !payload.designation &&
//           master?.designation
//         )
//           payload.designation = String(master.designation);
//         if (columns.has("Upload_Batch"))
//           payload.Upload_Batch = String(body.batchId || "").slice(0, 80);
//         if (!rowCycle) {
//           errors.push(
//             requestedRowCycle
//               ? `Appraisal Cycle Name "${requestedRowCycle}" was not found.`
//               : "Appraisal Cycle is required for Feedback & Rating upload.",
//           );
//         } else if (columns.has("appraisal_cycle_name")) {
//           const cycleRowId = rowCycle.sourceRowId ?? rowCycle.id ?? "";
//           if (!cycleRowId) {
//             errors.push(
//               "A valid Appraisal Cycle ROWID is required for Feedback & Rating upload.",
//             );
//           } else {
//             payload.appraisal_cycle_name = cycleRowId;
//           }
//         }
//       } else if (columns.has("emp_id")) payload.emp_id = empId;
//       if (screen === "sheet") {
//         if (columns.has("appraisal_year")) payload.appraisal_year = cycle.name;
//         if (columns.has("appraisal_cycle_name"))
//           payload.appraisal_cycle_name = cycle.id;
//         if (columns.has("total_pb"))
//           payload.total_pb =
//             (Number(payload.performance_bonus) || 0) +
//             (Number(input.allocatedPBAmount) || 0);
//         if (columns.has("total_bonus"))
//           payload.total_bonus =
//             (Number(payload.total_pb) || 0) +
//             (Number(payload.retention_bonus) || 0);
//         if (
//           columns.has("hike_pct") &&
//           columns.has("hike_amount") &&
//           (payload.hike_amount !== undefined || payload.hike_pct !== undefined)
//         ) {
//           // Hike % <-> Hike Amount: only the field that was supplied drives the other.
//           //  - amount supplied (alone, or with a %): the amount is kept exactly;
//           //    the % is worked out from it, rounded to 2 decimals.
//           //  - only a % supplied: the % is rounded to 2 decimals and the amount is
//           //    base x % / 100 rounded to the nearest 100 (half rounds up).
//           // The amount is never rebuilt from a stored or rounded %.
//           const master = employeeRows.find(
//             (row) =>
//               String(row.emp_id || "")
//                 .trim()
//                 .toLowerCase() === empId.toLowerCase(),
//           );
//           const base = Number(master?.current_salary || master?.base_pay || 0);
//           const hasAmount =
//             payload.hike_amount !== undefined && payload.hike_amount !== "";
//           if (hasAmount) {
//             payload.hike_pct =
//               base > 0
//                 ? hikePctFromAmount(base, payload.hike_amount)
//                 : Number(payload.hike_pct || 0);
//           } else if (
//             payload.hike_pct !== undefined &&
//             payload.hike_pct !== "" &&
//             base > 0
//           ) {
//             payload.hike_pct = roundHikePct(payload.hike_pct);
//             payload.hike_amount = hikeAmountFromPct(base, payload.hike_pct);
//           }
//         }
//         if (
//           columns.has("new_ctc") &&
//           (payload.hike_amount !== undefined ||
//             payload.total_bonus !== undefined)
//         ) {
//           const master = employeeRows.find(
//             (row) =>
//               String(row.emp_id || "")
//                 .trim()
//                 .toLowerCase() === empId.toLowerCase(),
//           );
//           const base = Number(master?.current_salary || master?.base_pay || 0);
//           payload.new_ctc =
//             base +
//             (Number(payload.hike_amount) || 0) +
//             (Number(payload.total_bonus) || 0);
//         }
//       }
//     }

//     if (errors.length) {
//       failed += 1;
//       rows.push({
//         row: rowNumber,
//         ok: false,
//         reason: errors.join(" "),
//         badFields: [],
//       });
//       continue;
//     }

//     let existing;
//     if (screen === "fb") {
//       const targetCycleId = String(
//         rowCycle?.id || rowCycle?.sourceRowId || cycleId || "",
//       ).trim();
//       const key =
//         String(master ? rowId(master) : "").trim() + "|" + targetCycleId;
//       if (seenInUpload.has(key)) {
//         failed += 1;
//         rows.push({
//           row: rowNumber,
//           ok: false,
//           reason:
//             "Duplicate Employee ID within this file for the same appraisal cycle.",
//           badFields: ["empId"],
//         });
//         continue;
//       }
//       seenInUpload.add(key);
//       existing = feedbackByKey.get(key);
//     } else {
//       existing = existingRows.find((row) => {
//         const storedEmpKey = storedReference(row.emp_ID ?? row.emp_id ?? "");
//         if (storedEmpKey.toLowerCase() !== empId.toLowerCase()) return false;
//         if (screen !== "sheet") return true;
//         return (
//           !columns.has("appraisal_year") ||
//           String(row.appraisal_year || "").trim() === cycle.name
//         );
//       });
//     }

//     const entry = { row: rowNumber, ok: false, reason: "", badFields: [] };
//     rows.push(entry);
//     pendingWrites.push({
//       entry,
//       empId,
//       payload,
//       kind: existing ? "update" : "insert",
//       data: existing ? { ROWID: rowId(existing), ...payload } : payload,
//     });
//   }

//   for (const kind of ["update", "insert"]) {
//     const list = pendingWrites.filter((write) => write.kind === kind);
//     const outcomes = await writeRowsInBatches(
//       targetTable,
//       list.map((write) => write.data),
//       kind,
//       writeDeadline,
//     );
//     outcomes.forEach((outcome, index) => {
//       const { entry, empId, payload } = list[index];
//       if (outcome.ok) {
//         entry.ok = true;
//         succeeded += 1;
//         if (kind === "insert") insertedCount += 1;
//         else updatedCount += 1;
//         if (!firstEffective && payload.Effective_Date)
//           firstEffective = String(payload.Effective_Date);
//         return;
//       }
//       failed += 1;
//       entry.reason = outcome.skipped
//         ? NOT_SAVED_TIME_LIMIT
//         : outcome.error?.message || "Feedback & Rating row could not be saved.";
//       if (!outcome.skipped)
//         console.error("Import row failed:", {
//           screen,
//           row: entry.row,
//           empId,
//           reason: entry.reason,
//         });
//     });
//   }

//   let appraisalSheetSync = null;
//   const isTemporaryDemoImport =
//     screen === "fb" &&
//     records.some((input) =>
//       String(input?.remarks || "").startsWith("TEMP_IMPORT_TEST:"),
//     ) &&
//     String(body.fileName || "").includes("TEMP_IMPORT_TEST_");

//   if (screen === "fb" && succeeded > 0 && cycle && !isTemporaryDemoImport) {
//     try {
//       // Uploading feedback after sheet generation must update the already
//       // generated rows immediately; generation is not required to be repeated.
//       const uploadedValuesByEmpId = new Map();
//       const successfulUploadRows = new Set(
//         rows.filter((row) => row.ok).map((row) => Number(row.row)),
//       );
//       for (const input of records) {
//         if (!successfulUploadRows.has(Number(input?.row))) continue;
//         const rowCycleName = String(input?.appraisalCycleName || "")
//           .trim()
//           .toLowerCase();
//         // A file may contain rows for multiple cycles. Only override the
//         // current sheet with uploaded RR/YoE values belonging to this cycle.
//         if (
//           rowCycleName &&
//           rowCycleName !==
//             String(cycle.id || "")
//               .trim()
//               .toLowerCase() &&
//           rowCycleName !==
//             String(cycle.name || "")
//               .trim()
//               .toLowerCase()
//         )
//           continue;
//         const empId = String(input?.empId || "")
//           .trim()
//           .toLowerCase();
//         if (empId) uploadedValuesByEmpId.set(empId, input);
//       }
//       appraisalSheetSync = await syncFeedbackToAppraisalSheet(
//         tables,
//         cycle,
//         actor,
//         uploadedValuesByEmpId,
//         // Only the employees this upload saved for the cycle. Other sheet rows
//         // keep their values (they used to be rewritten from Feedback too).
//         {
//           onlyEmpIds: new Set(uploadedValuesByEmpId.keys()),
//           deadline: writeDeadline,
//         },
//       );
//     } catch (syncError) {
//       console.error(
//         "Feedback upload succeeded but Appraisal Sheet sync failed:",
//         syncError?.message || syncError,
//       );
//       appraisalSheetSync = {
//         updated: 0,
//         error: syncError?.message || "Appraisal Sheet synchronization failed.",
//       };
//     }
//   }

//   if (screen === "fb" && succeeded > 0) {
//     try {
//       await writeAudit(tables.audit, {
//         actor: actor || "System",
//         source: "feedback_upload",
//         batchId: String(body.batchId || ""),
//         cycle: { id: String(body.batchId || ""), name: cycle?.name || "" },
//         action: "Feedback upload",
//         details: {
//           kind: "upload",
//           action: "Feedback upload",
//           message: "Feedback & Rating file uploaded.",
//           fileName: String(body.fileName || ""),
//           cycleId: String(cycle?.id || cycleId || ""),
//           cycleName: cycle?.name || "",
//           effectiveDate: firstEffective,
//           total: records.length,
//           succeeded,
//           failed,
//           inserted: insertedCount,
//           updated: updatedCount,
//         },
//       });
//     } catch (auditError) {
//       console.error(
//         "Feedback upload audit failed:",
//         auditError && auditError.message,
//       );
//     }
//   }

//   return {
//     succeeded,
//     failed,
//     total: records.length,
//     batchId: String(body.batchId || ""),
//     rows,
//     ...(appraisalSheetSync ? { appraisalSheetSync } : {}),
//   };
// }

// /* ---------- Feedback & Rating screen ---------- */
// const fbText = (v) => {
//   if (v === undefined || v === null) return "";
//   if (typeof v === "object") {
//     return String(
//       v.ROWID ?? v.rowid ?? v.id ?? v.value ?? v.emp_id ?? v.cycle_name ?? "",
//     ).trim();
//   }
//   return String(v).trim();
// };
// const fbNum = (v) => {
//   if (v === undefined || v === null || v === "") return 0;
//   const n = Number(String(v).replace(/,/g, "").replace(/[%₹$]/g, "").trim());
//   return Number.isFinite(n) ? n : 0;
// };
// const fbDate = (v) => {
//   const s = fbText(v);
//   return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
// };

// // Case-insensitive column lookup (the table mixes emp_ID, Department, Tech_ED ...)
// function fbCol(row, ...names) {
//   if (!row) return undefined;
//   const keys = Object.keys(row);
//   for (const name of names) {
//     const key = keys.find((k) => k.toLowerCase() === name.toLowerCase());
//     if (
//       key !== undefined &&
//       row[key] !== null &&
//       row[key] !== undefined &&
//       row[key] !== ""
//     )
//       return row[key];
//   }
//   return undefined;
// }

// function shapeFeedbackCycle(cycle) {
//   return {
//     id: cycle.id,
//     name: cycle.name,
//     type: cycle.type || cycleTypeOf(cycle.name),
//     status: cycle.archived ? "Archived" : cycle.status || "Upcoming",
//     effective: fbDate(cycle.effective || cycle.start),
//     location: cycle.location || "",
//   };
// }

// function shapeFeedbackRow(
//   row,
//   masterByRowId,
//   masterByEmpId,
//   cycleById,
//   locations = [],
// ) {
//   const empKey = fbText(fbCol(row, "emp_ID"));
//   const master =
//     masterByRowId.get(empKey) || masterByEmpId.get(empKey.toLowerCase()) || {};
//   const rawCycleId = fbText(fbCol(row, "appraisal_cycle_name"));
//   const cycle = cycleById.get(rawCycleId.toLowerCase());
//   const cycleId = cycle?.id || rawCycleId;
//   const yesNo = fbText(fbCol(row, "at_risk")).toLowerCase();

//   const basePay = fbNum(
//     fbCol(master, "current_annual_base_pay", "base_pay", "current_salary"),
//   );
//   const experience = fbNum(
//     fbCol(master, "total_experience", "total_exp", "experience"),
//   );
//   const yoe =
//     basePay > 0 && experience > 0
//       ? Math.round((basePay / 100000 / experience) * 100) / 100
//       : 0;

//   return {
//     rowId: rowId(row),
//     cid: cycleId,
//     location: employeeLocationName(master, locations),
//     id: fbText(master.emp_id) || empKey,
//     name: fbText(master.emp_name || master.name),
//     desig: fbText(fbCol(row, "designation")) || fbText(master.designation),
//     dept: fbText(fbCol(row, "Department")) || fbText(master.department),
//     band: fbText(fbCol(row, "Band")) || fbText(master.band),
//     eff: fbDate(fbCol(row, "Effective_Date")) || (cycle ? cycle.effective : ""),
//     lastAppraisalDate: fbDate(fbCol(row, "last_appraisal_date")),
//     fyYear: fbNum(fbCol(row, "fy_year")),
//     mr: fbNum(fbCol(row, "manager_rating")),
//     mf: fbText(fbCol(row, "manager_feedback")),
//     rr: fbNum(fbCol(row, "revenue_released", "rr_percent")),
//     yoe,
//     ic: fbNum(fbCol(row, "interview_count")),
//     gm: fbNum(fbCol(row, "gross_margin")),
//     client: fbText(fbCol(row, "CostCenter_Client")),
//     cm: fbText(fbCol(row, "Client_Manager")),
//     cmf: fbText(fbCol(row, "client_manager_feedback")),
//     cr: fbNum(fbCol(row, "client_rating")),
//     cf: fbText(fbCol(row, "client_feedback")),
//     risk: ["yes", "y", "true", "1"].includes(yesNo) ? "Yes" : "No",
//     promo: fbText(fbCol(row, "eligible_for_promotion")),
//     newTitle: fbText(fbCol(row, "new_title")),
//     remarks: fbText(fbCol(row, "remarks")),
//     ccm: fbText(fbCol(row, "Comp_Manager")) || fbText(master.comp_manager),
//     te: fbText(fbCol(row, "Tech_ED")) || fbText(master.appraiser_tech_ed),
//     batch: fbText(fbCol(row, "Upload_Batch")),
//   };
// }

// function shapeFeedbackBatches(auditRows) {
//   return auditRows
//     .filter((row) => row.source === "feedback_upload")
//     .map((row) => {
//       const d = auditDetails(row);
//       return {
//         id: fbText(row.batch_id),
//         cid: fbText(d.cycleId),
//         file: fbText(d.fileName),
//         by: fbText(row.changed_by),
//         at: fbText(row.changed_at || row.CREATEDTIME),
//         rows: Number(d.total) || 0,
//         nw: Number(d.inserted) || 0,
//         rep: Number(d.updated) || 0,
//         eff: fbDate(d.effectiveDate),
//       };
//     })
//     .sort((a, b) => String(b.at).localeCompare(String(a.at)));
// }

// /* Rows of one table whose `column` is one of `values`, read in batches of IDs
//    (ZCQL IN list) and pages of 300 by ROWID. Batches run through the shared
//    read limiter. `numeric` writes the values unquoted (ROWID columns). */
// const SCOPED_IN_BATCH = 150;
// async function readRowsWhereIn(
//   tables,
//   tableName,
//   column,
//   values,
//   numeric = false,
// ) {
//   const clean = [
//     ...new Set(
//       (values || []).map((v) => String(v ?? "").trim()).filter(Boolean),
//     ),
//   ].filter((v) => (numeric ? /^\d{1,30}$/.test(v) : !/['\\]/.test(v)));
//   const batches = [];
//   for (let i = 0; i < clean.length; i += SCOPED_IN_BATCH)
//     batches.push(clean.slice(i, i + SCOPED_IN_BATCH));
//   const pages = await Promise.all(
//     batches.map(async (batch) => {
//       const list = batch.map((v) => (numeric ? v : "'" + v + "'")).join(",");
//       const rows = [];
//       let last = "0";
//       for (let guard = 0; guard < 100; guard += 1) {
//         const result = await fastReadQuery(
//           tables.zcql,
//           "SELECT * FROM " +
//             tableName +
//             " WHERE " +
//             column +
//             " IN (" +
//             list +
//             ") AND ROWID > " +
//             last +
//             " ORDER BY ROWID ASC LIMIT 300",
//           tableName + " scoped read",
//         );
//         const page = (result || [])
//           .map((item) => unwrapZcqlRow(item, tableName))
//           .filter(Boolean);
//         rows.push(...page);
//         if (page.length < 300) break;
//         const next = String(page[page.length - 1].ROWID || "");
//         if (!next || next === last) break;
//         last = next;
//       }
//       return rows;
//     }),
//   );
//   const seen = new Set();
//   return pages.flat().filter((row) => {
//     const id = String(row.ROWID || "");
//     if (!id || seen.has(id)) return false;
//     seen.add(id);
//     return true;
//   });
// }

// /* Feedback for a team-scoped login (Tech ED / Comp Manager): the same rows and
//    shape as getFeedbackData, but only the team's Employee_Master rows and their
//    Feedback_And_Rating rows are read. The caller still applies access.inScope. */
// /* A team's finished feedback result is kept for a short while and reused only
//    while Feedback_And_Rating, Employee_Master and Appraisal_Cycle_Master are all
//    unchanged (row count + latest change, two tiny queries per table). Any
//    change, or a failed check, means a fresh read. Per server instance. */
// const SCOPED_FEEDBACK_CACHE = new Map(); // team key -> { fingerprint, at, data }
// const SCOPED_FEEDBACK_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
// const SCOPED_FEEDBACK_CACHE_MAX_ENTRIES = 200;
// const SCOPED_FEEDBACK_TABLES = [
//   "Feedback_And_Rating",
//   "Employee_Master",
//   "Appraisal_Cycle_Master",
// ];

// async function getScopedFeedbackData(tables, query, scope) {
//   if (!tables.zcql || typeof tables.zcql.executeZCQLQuery !== "function")
//     return null;
//   const rowIds = (scope.rowIds || [])
//     .map((v) => String(v).trim())
//     .filter(Boolean);
//   const empIds = (scope.empIds || [])
//     .map((v) => String(v).trim())
//     .filter(Boolean);
//   const teamKey = require("crypto")
//     .createHash("sha1")
//     .update(
//       [...rowIds].sort().join(",") +
//         "|" +
//         [...empIds].sort().join(",") +
//         "|" +
//         fbText(query.cycleId || query.cycle_id),
//     )
//     .digest("hex");
//   let fingerprint = null;
//   try {
//     const states = await Promise.all(
//       SCOPED_FEEDBACK_TABLES.map((name) =>
//         readTableFingerprint(tables.zcql, name),
//       ),
//     );
//     fingerprint = JSON.stringify(
//       states.map((state) => state && state.fingerprint),
//     );
//   } catch (error) {
//     fingerprint = null;
//   }
//   const hit = fingerprint && SCOPED_FEEDBACK_CACHE.get(teamKey);
//   if (
//     hit &&
//     hit.fingerprint === fingerprint &&
//     Date.now() - hit.at < SCOPED_FEEDBACK_CACHE_MAX_AGE_MS
//   ) {
//     return {
//       cycles: hit.data.cycles.slice(),
//       rows: hit.data.rows.slice(),
//       batches: [],
//     };
//   }
//   const data = await readScopedFeedback(tables, query, rowIds, empIds);
//   if (fingerprint && data) {
//     if (SCOPED_FEEDBACK_CACHE.size >= SCOPED_FEEDBACK_CACHE_MAX_ENTRIES) {
//       SCOPED_FEEDBACK_CACHE.delete(SCOPED_FEEDBACK_CACHE.keys().next().value);
//     }
//     SCOPED_FEEDBACK_CACHE.set(teamKey, { fingerprint, at: Date.now(), data });
//   }
//   return data
//     ? { cycles: data.cycles.slice(), rows: data.rows.slice(), batches: [] }
//     : null;
// }

// async function readScopedFeedback(tables, query, rowIds, empIds) {
//   const [cycleRows, mastersByRowId, locationRows] = await Promise.all([
//     readTableFast(tables, "cycles"),
//     readRowsWhereIn(tables, "Employee_Master", "ROWID", rowIds, true),
//     getAllRows(tables.locations),
//   ]);
//   // Team members the scope names only by employee code (no ROWID): look those up too.
//   const foundCodes = new Set(
//     mastersByRowId.map((row) => fbText(row.emp_id).toLowerCase()),
//   );
//   const missingCodes = empIds.filter(
//     (code) => !foundCodes.has(code.toLowerCase()),
//   );
//   const mastersByEmpId = missingCodes.length
//     ? await readRowsWhereIn(tables, "Employee_Master", "emp_id", missingCodes)
//     : [];
//   const masterRows = [...mastersByRowId, ...mastersByEmpId];
//   // Feedback_And_Rating.emp_ID is a bigint column holding the Employee_Master ROWID.
//   const feedbackKeys = [
//     ...new Set([...masterRows.map((row) => rowId(row)), ...rowIds]),
//   ];
//   const feedbackRows = await readRowsWhereIn(
//     tables,
//     "Feedback_And_Rating",
//     "emp_ID",
//     feedbackKeys,
//     true,
//   );

//   const masterByRowId = new Map();
//   const masterByEmpId = new Map();
//   masterRows.forEach((row) => {
//     if (rowId(row)) masterByRowId.set(rowId(row), row);
//     const business = fbText(row.emp_id).toLowerCase();
//     if (business) masterByEmpId.set(business, row);
//   });
//   const cycles = cycleRows
//     .map(normalizeCycle)
//     .filter((c) => c.status !== "Cancelled")
//     .map(shapeFeedbackCycle);
//   const cycleById = new Map(cycles.map((c) => [c.id, c]));
//   const onlyCycle = fbText(query.cycleId || query.cycle_id);
//   const rows = feedbackRows
//     .sort((x, y) =>
//       BigInt(String(x.ROWID || 0)) < BigInt(String(y.ROWID || 0)) ? -1 : 1,
//     )
//     .map((row) =>
//       shapeFeedbackRow(
//         row,
//         masterByRowId,
//         masterByEmpId,
//         cycleById,
//         locationRows,
//       ),
//     )
//     .filter((row) => row.cid && (!onlyCycle || row.cid === onlyCycle));
//   return { cycles, rows, batches: [] };
// }

// async function getFeedbackData(tables, query, includeBatches = true) {
//   // The independent tables are read together (bounded by the shared read
//   // limits) through the unchanged-table cache instead of one after another.
//   // Upload batches only need the feedback_upload audit rows, so those are
//   // filtered inside ZCQL rather than downloading the whole audit table.
//   const [feedbackRows, cycleRows, masterRows, locationRows, auditRows] =
//     await Promise.all([
//       readTableFast(tables, "feedback"),
//       readTableFast(tables, "cycles"),
//       readTableFast(tables, "employeeMaster"),
//       getAllRows(tables.locations),
//       includeBatches
//         ? readAuditBySource(tables, "feedback_upload")
//         : Promise.resolve([]),
//     ]);

//   const masterByRowId = new Map();
//   const masterByEmpId = new Map();
//   (feedbackRows.length ? masterRows : []).forEach((row) => {
//     if (rowId(row)) masterByRowId.set(rowId(row), row);
//     const business = fbText(row.emp_id).toLowerCase();
//     if (business) masterByEmpId.set(business, row);
//   });
//   const cycles = cycleRows
//     .map(normalizeCycle)
//     .filter((c) => c.status !== "Cancelled")
//     .map(shapeFeedbackCycle);
//   const cycleById = new Map();
//   cycles.forEach((cycle) => {
//     if (cycle.id) cycleById.set(String(cycle.id).toLowerCase(), cycle);
//     if (cycle.name) cycleById.set(String(cycle.name).toLowerCase(), cycle);
//   });
//   const onlyCycle = fbText(query.cycleId || query.cycle_id);
//   const rows = feedbackRows
//     .map((row) =>
//       shapeFeedbackRow(
//         row,
//         masterByRowId,
//         masterByEmpId,
//         cycleById,
//         locationRows,
//       ),
//     )
//     .filter((row) => row.cid && (!onlyCycle || row.cid === onlyCycle));

//   // Upload-batch history is only returned to HR/global-scope users.
//   // Team-scoped Appraisal Sheet / Detailed Screen reads do not need Audit rows.
//   const batches = shapeFeedbackBatches(auditRows).filter(
//     (b) => !onlyCycle || b.cid === onlyCycle,
//   );
//   return { cycles, rows, batches };
// }

// /* ============================================================
//    TECH-ED "MY NOTES" + APPRAISAL SHEET "LAST EDITED"
//    Table: LastEdit_MyNotes (one shared table, three kinds of row)

//    Record_Type = NOTE      Screen = DASHBOARD  one row per owner + location.
//                                                Note_Text is the whole note box.
//                            Screen = DETAIL     one row per saved note.
//                                                Note_Text = the note, Emp_IDs = the
//                                                employee it mentions (blank if none).
//    Record_Type = LAST_EDIT Screen = SHEET      one row per owner + location + cycle.
//                                                Edit_Source = SHEET (one inline edit:
//                                                Emp_IDs is that one employee) or BULK
//                                                (a Bulk Edit apply: Emp_IDs is every
//                                                employee in it, Batch_ID is the batch).
//                                                Every save replaces the row, so the
//                                                row always describes the most recent
//                                                edit - whichever screen it came from.

//    Owner_Emp_ID is always the signed-in Tech-Ed's own employee ID, so nobody
//    reads or changes anyone else's rows. Edited_At is business time (IST).
//    ============================================================ */
// const MYNOTES_NOTE = "NOTE";
// const MYNOTES_LAST_EDIT = "LAST_EDIT";
// const MYNOTES_SCREENS = ["DASHBOARD", "DETAIL"];
// const MYNOTES_TEXT_LIMIT = 5000;
// // Emp_IDs is a text column: keep the list comfortably inside its size limit.
// const MYNOTES_IDS_LIMIT = 9000;

// const myNotesLocation = (value) =>
//   String(value || "")
//     .trim()
//     .slice(0, 200) || "All";
// const myNotesSame = (a, b) =>
//   String(a || "")
//     .trim()
//     .toLowerCase() ===
//   String(b || "")
//     .trim()
//     .toLowerCase();
// const myNotesShort = (value) =>
//   String(value || "")
//     .trim()
//     .slice(0, 250);

// // "2026-11-20 14:05:09" (optionally with :mmm) is business time, IST (+05:30, no DST).
// function myNotesTimeMs(value) {
//   const m = String(value || "")
//     .trim()
//     .match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
//   if (!m) return 0;
//   const ms = Date.parse(`${m[1]}T${m[2]}+05:30`);
//   return Number.isFinite(ms) ? ms : 0;
// }

// function myNotesIds(list) {
//   const seen = new Set();
//   (Array.isArray(list) ? list : String(list || "").split(","))
//     .map((id) => String(id || "").trim())
//     .filter(Boolean)
//     .forEach((id) => seen.add(id));
//   return [...seen];
// }

// function shapeMyNote(row) {
//   return {
//     id: rowId(row),
//     text: String(row.Note_Text || ""),
//     ctx: String(row.Emp_IDs || ""),
//     editedAtMs: myNotesTimeMs(row.Edited_At),
//     editedAt: String(row.Edited_At || ""),
//   };
// }

// function shapeLastEdit(row) {
//   if (!row) return null;
//   const empIds = myNotesIds(row.Emp_IDs);
//   if (!empIds.length) return null;
//   return {
//     source:
//       String(row.Edit_Source || "SHEET").toUpperCase() === "BULK"
//         ? "BULK"
//         : "SHEET",
//     empIds,
//     count: Number(row.Emp_Count) || empIds.length,
//     batchId: String(row.Batch_ID || ""),
//     editedAtMs: myNotesTimeMs(row.Edited_At),
//     editedAt: String(row.Edited_At || ""),
//   };
// }

// async function handleMyNotes(req, res, identity, tables) {
//   if (!isTechEd(identity.user)) {
//     return sendJson(res, 403, {
//       success: false,
//       message:
//         "My notes and Last Edited are saved to the account for Tech-Ed logins only.",
//     });
//   }
//   const owner = myNotesShort(identity.empId);
//   if (!owner) {
//     return sendJson(res, 409, {
//       success: false,
//       code: "NO_EMP_ID",
//       message:
//         "This login is not linked to an Employee Master record, so notes cannot be saved to the account.",
//     });
//   }
//   const table = tables.lastEditNotes;
//   const mine = async () =>
//     (await getAllRows(table)).filter((row) =>
//       myNotesSame(row.Owner_Emp_ID, owner),
//     );
//   const method = String(req.method || "GET").toUpperCase();

//   if (method === "GET") {
//     const query = getQuery(req);
//     const type = String(query.type || "").toLowerCase();
//     const location = myNotesLocation(query.location);
//     const rows = await mine();

//     if (type === "notes") {
//       const screen = String(query.screen || "").toUpperCase();
//       if (!MYNOTES_SCREENS.includes(screen))
//         return sendJson(res, 400, {
//           success: false,
//           message: "screen must be DASHBOARD or DETAIL.",
//         });
//       const notes = rows
//         .filter(
//           (row) =>
//             row.Record_Type === MYNOTES_NOTE &&
//             row.Screen === screen &&
//             myNotesSame(row.Location, location),
//         )
//         .map(shapeMyNote)
//         .sort((x, y) => x.editedAtMs - y.editedAtMs);
//       return sendJson(res, 200, { success: true, data: { notes } }, req);
//     }

//     if (type === "last_edit") {
//       const cycle = String(query.cycle || "").trim();
//       const latest = rows
//         .filter(
//           (row) =>
//             row.Record_Type === MYNOTES_LAST_EDIT &&
//             myNotesSame(row.Location, location) &&
//             myNotesSame(row.App_Cycle, cycle),
//         )
//         .sort(
//           (x, y) => myNotesTimeMs(y.Edited_At) - myNotesTimeMs(x.Edited_At),
//         )[0];
//       return sendJson(
//         res,
//         200,
//         { success: true, data: { lastEdit: shapeLastEdit(latest) } },
//         req,
//       );
//     }

//     return sendJson(res, 400, {
//       success: false,
//       message: "type must be notes or last_edit.",
//     });
//   }

//   if (method !== "POST") {
//     return sendJson(res, 405, {
//       success: false,
//       message: "Method not allowed.",
//     });
//   }

//   const body = await readBody(req);
//   const action = String(body.action || "");
//   const location = myNotesLocation(body.location);
//   const now = nowLocal();

//   if (action === "save_note") {
//     const screen = String(body.screen || "").toUpperCase();
//     if (!MYNOTES_SCREENS.includes(screen))
//       return sendJson(res, 400, {
//         success: false,
//         message: "screen must be DASHBOARD or DETAIL.",
//       });
//     const text = String(body.text == null ? "" : body.text).slice(
//       0,
//       MYNOTES_TEXT_LIMIT,
//     );
//     const base = {
//       Location: location,
//       App_Cycle: myNotesShort(body.cycle),
//       Record_Type: MYNOTES_NOTE,
//       Owner_Emp_ID: owner,
//       Screen: screen,
//       Note_Text: text,
//       Edited_At: now,
//     };

//     if (screen === "DASHBOARD") {
//       // The Dashboard has one note box: update the same row every time.
//       const rows = (await mine()).filter(
//         (row) =>
//           row.Record_Type === MYNOTES_NOTE &&
//           row.Screen === "DASHBOARD" &&
//           myNotesSame(row.Location, location),
//       );
//       if (rows.length) {
//         const saved = await table.updateRow({ ROWID: rowId(rows[0]), ...base });
//         return sendJson(res, 200, {
//           success: true,
//           data: { note: shapeMyNote({ ...rows[0], ...saved, ...base }) },
//         });
//       }
//       if (!text.trim())
//         return sendJson(res, 200, { success: true, data: { note: null } });
//       const saved = await table.insertRow(base);
//       return sendJson(res, 200, {
//         success: true,
//         data: { note: shapeMyNote({ ...base, ...saved }) },
//       });
//     }

//     // Detailed Screen: every saved note is its own row.
//     if (!text.trim())
//       return sendJson(res, 400, {
//         success: false,
//         message: "The note is empty.",
//       });
//     const saved = await table.insertRow({
//       ...base,
//       Note_Text: text.trim(),
//       Emp_IDs: String(body.ctx || "")
//         .trim()
//         .slice(0, 500),
//     });
//     return sendJson(res, 200, {
//       success: true,
//       data: {
//         note: shapeMyNote({
//           ...base,
//           Emp_IDs: String(body.ctx || "").trim(),
//           ...saved,
//         }),
//       },
//     });
//   }

//   if (action === "delete_note") {
//     const id = String(body.id || "").trim();
//     const row = (await mine()).find(
//       (item) => rowId(item) === id && item.Record_Type === MYNOTES_NOTE,
//     );
//     if (!row)
//       return sendJson(res, 404, {
//         success: false,
//         message: "That note was not found.",
//       });
//     await table.deleteRow(id);
//     return sendJson(res, 200, { success: true, data: { id } });
//   }

//   if (action === "save_last_edit") {
//     const cycle = myNotesShort(body.cycle);
//     const source =
//       String(body.source || "").toUpperCase() === "BULK" ? "BULK" : "SHEET";
//     const batchId = source === "BULK" ? myNotesShort(body.batchId) : "";
//     let empIds = myNotesIds(body.empIds);
//     if (!empIds.length)
//       return sendJson(res, 400, {
//         success: false,
//         message: "empIds is required.",
//       });

//     const existing = (await mine())
//       .filter(
//         (row) =>
//           row.Record_Type === MYNOTES_LAST_EDIT &&
//           myNotesSame(row.Location, location) &&
//           myNotesSame(row.App_Cycle, cycle),
//       )
//       .sort((x, y) => myNotesTimeMs(y.Edited_At) - myNotesTimeMs(x.Edited_At));
//     const keep = existing[0];

//     // One Bulk Edit apply saves in several steps (one per field). Steps of the
//     // same batch add their employees to the row instead of replacing them.
//     if (
//       source === "BULK" &&
//       body.merge === true &&
//       keep &&
//       batchId &&
//       keep.Batch_ID === batchId
//     ) {
//       empIds = myNotesIds([...myNotesIds(keep.Emp_IDs), ...empIds]);
//     }
//     const total = empIds.length;
//     let joined = empIds.join(",");
//     if (joined.length > MYNOTES_IDS_LIMIT) {
//       joined = joined.slice(0, MYNOTES_IDS_LIMIT);
//       joined = joined.slice(0, joined.lastIndexOf(","));
//     }

//     const record = {
//       Location: location,
//       App_Cycle: cycle,
//       Record_Type: MYNOTES_LAST_EDIT,
//       Owner_Emp_ID: owner,
//       Screen: "SHEET",
//       Edit_Source: source,
//       Emp_IDs: joined,
//       Emp_Count: total,
//       Batch_ID: batchId,
//       Edited_At: now,
//     };
//     let saved;
//     if (keep) {
//       saved = await table.updateRow({ ROWID: rowId(keep), ...record });
//       // A race can leave a second row for the same owner/location/cycle: drop it.
//       for (const extra of existing.slice(1)) {
//         await table.deleteRow(rowId(extra)).catch(() => {});
//       }
//     } else {
//       saved = await table.insertRow(record);
//     }
//     return sendJson(res, 200, {
//       success: true,
//       data: {
//         lastEdit: shapeLastEdit({ ...record, ...saved, Emp_IDs: joined }),
//       },
//     });
//   }

//   return sendJson(res, 400, {
//     success: false,
//     message: "Unknown my-notes action.",
//   });
// }

// /* ============================================================
//    DASHBOARD SETTINGS (Dashboard tab: Cards and flags, Guidelines)
//    Table: LastEdit_MyNotes (same table as above, one more kind of row)

//    Record_Type = DASH_SETTING   one saved setting of one login.
//                                 Owner_Emp_ID = the login's e-mail (lower case),
//                                 Location = the location the setting belongs to,
//                                 Batch_ID = the setting's name, Screen = "DASHBOARD".
//    The setting is a JSON text kept in Note_Text; a big one is cut into pieces of
//    DASHSET_CHUNK characters: Emp_Count = piece number (0, 1, ...), Emp_IDs =
//    "<piece>/<pieces>". Saving a setting replaces all its pieces.

//    Each login reads and writes only its own rows, so the settings follow the login
//    to any browser or computer.
//    ============================================================ */
// const DASHSET_KIND = "DASH_SETTING";
// const DASHSET_CHUNK = 4000;
// const DASHSET_MAX_CHARS = 1000000;

// const dashSetName = (value) =>
//   String(value || "")
//     .trim()
//     .replace(/[^A-Za-z0-9_.: -]/g, "")
//     .slice(0, 100);

// async function handleDashSettings(req, res, identity, tables) {
//   const owner = myNotesShort(identity.email).toLowerCase();
//   if (!owner) {
//     return sendJson(res, 409, {
//       success: false,
//       code: "NO_LOGIN",
//       message: "This login has no e-mail, so settings cannot be saved to the account.",
//     });
//   }
//   const table = tables.lastEditNotes;
//   const method = String(req.method || "GET").toUpperCase();
//   const mine = async (location) =>
//     (await getAllRows(table)).filter(
//       (row) =>
//         row.Record_Type === DASHSET_KIND &&
//         myNotesSame(row.Owner_Emp_ID, owner) &&
//         myNotesSame(row.Location, location),
//     );

//   if (method === "GET") {
//     const location = myNotesLocation(getQuery(req).location);
//     const byName = new Map();
//     (await mine(location)).forEach((row) => {
//       const name = String(row.Batch_ID || "");
//       if (!name) return;
//       if (!byName.has(name)) byName.set(name, []);
//       byName.get(name).push(row);
//     });
//     const settings = {};
//     byName.forEach((pieces, name) => {
//       pieces.sort(
//         (x, y) => (Number(x.Emp_Count) || 0) - (Number(y.Emp_Count) || 0),
//       );
//       const wanted =
//         Number(String(pieces[0].Emp_IDs || "").split("/")[1]) || pieces.length;
//       // A save that stopped half way is skipped, not shown broken.
//       if (pieces.length < wanted) return;
//       settings[name] = pieces.map((piece) => String(piece.Note_Text || "")).join("");
//     });
//     return sendJson(res, 200, { success: true, data: { settings } }, req);
//   }

//   if (method !== "POST")
//     return sendJson(res, 405, { success: false, message: "Method not allowed." });

//   const body = await readBody(req);
//   if (String(body.action || "") !== "save") {
//     return sendJson(res, 400, { success: false, message: "Unknown dashboard settings action." });
//   }
//   const name = dashSetName(body.name);
//   const location = myNotesLocation(body.location);
//   const text = String(body.value == null ? "" : body.value);
//   if (!name)
//     return sendJson(res, 400, { success: false, message: "name is required." });
//   if (text.length > DASHSET_MAX_CHARS)
//     return sendJson(res, 413, { success: false, message: "This setting is too large to save." });

//   const pieces = [];
//   for (let at = 0; at < text.length; at += DASHSET_CHUNK)
//     pieces.push(text.slice(at, at + DASHSET_CHUNK));
//   if (!pieces.length) pieces.push("");
//   const now = nowLocal();
//   const old = (await mine(location)).filter(
//     (row) => String(row.Batch_ID || "") === name,
//   );
//   // Write the new pieces first, then drop the old ones: a failure never loses the setting.
//   const records = pieces.map((piece, index) => ({
//     Location: location,
//     App_Cycle: "",
//     Record_Type: DASHSET_KIND,
//     Owner_Emp_ID: owner,
//     Screen: "DASHBOARD",
//     Note_Text: piece,
//     Emp_Count: index,
//     Emp_IDs: index + "/" + pieces.length,
//     Batch_ID: name,
//     Edited_At: now,
//   }));
//   const results = await writeRowsInBatches(table, records, "insert", null);
//   const failed = results.find((result) => !result.ok);
//   if (failed) throw failed.error || new Error("Could not save the setting.");
//   for (const row of old) await table.deleteRow(rowId(row)).catch(() => {});
//   return sendJson(res, 200, { success: true, data: { name } });
// }

// /* ============================================================
//    ERROR SCREEN (HR Operations > Error Screen)
//    Table: Error_Screen (Data Store). Columns: Screen_Name, How_It_Occurred,
//    Error_Message, Login_Email, Location, View_As, Cycle_Name, Status_Code, Source
//    (+ CREATEDTIME, which is the "Date & Time" of the screen).

//    GET  resource=errors            newest first (up to ERRORLOG_MAX_ROWS). Needs the
//                                     Error Screen (view). A Location HR login only gets
//                                     the errors of its assigned location (routeRequest
//                                     sets query.location).
//    POST resource=errors            the app reports an error. The login e-mail is taken
//                                     from the signed-in session, never from the request.
//    ============================================================ */
// const ERRORLOG_MAX_ROWS = 1000;
// const ERRORLOG_PAGE = 300; // ZCQL returns at most 300 rows per query
// const ERRORLOG_TEXT_MAX = 4000;
// const ERRORLOG_SAME_MS = 60 * 1000; // the same error from the same login is stored once a minute
// const ERRORLOG_PER_MIN = 30; // one login cannot flood the table
// const errorLogSeen = new Map(); // "email|screen|message" -> time
// const errorLogRate = new Map(); // email -> { start, count }

// const errorLogText = (value, max) =>
//   String(value == null ? "" : value)
//     .replace(/\s+/g, " ")
//     .trim()
//     .slice(0, max);

// function errorLogRowOut(row) {
//   const time = String(row.CREATEDTIME || "").replace("T", " ");
//   return {
//     id: String(row.ROWID || ""),
//     time: time.slice(0, 19),
//     screen: String(row.Screen_Name || ""),
//     how: String(row.How_It_Occurred || ""),
//     error: String(row.Error_Message || ""),
//     login: String(row.Login_Email || ""),
//     location: String(row.Location || ""),
//     viewAs: String(row.View_As || ""),
//     cycle: String(row.Cycle_Name || ""),
//     status: row.Status_Code == null || row.Status_Code === "" ? null : Number(row.Status_Code),
//     source: String(row.Source || ""),
//   };
// }

// async function readErrorLogRows(tables) {
//   const zcql = tables.zcql;
//   if (zcql && typeof zcql.executeZCQLQuery === "function") {
//     try {
//       const rows = [];
//       for (let offset = 0; offset < ERRORLOG_MAX_ROWS; offset += ERRORLOG_PAGE) {
//         const page = await fastReadQuery(
//           zcql,
//           "SELECT * FROM Error_Screen ORDER BY CREATEDTIME DESC LIMIT " +
//             offset +
//             ", " +
//             ERRORLOG_PAGE,
//           "Error_Screen page",
//         );
//         const list = Array.isArray(page) ? page : [];
//         list.forEach((item) => rows.push(item.Error_Screen || item));
//         if (list.length < ERRORLOG_PAGE) break;
//       }
//       return rows;
//     } catch (error) {
//       console.warn("Error_Screen ZCQL read failed, reading the table instead:", error?.message || error);
//     }
//   }
//   const all = await getAllRows(tables.errorScreen);
//   return all
//     .sort((x, y) => String(y.CREATEDTIME || "").localeCompare(String(x.CREATEDTIME || "")))
//     .slice(0, ERRORLOG_MAX_ROWS);
// }

// async function handleErrors(req, res, identity, tables, query) {
//   const method = String(req.method || "GET").toUpperCase();

//   if (method === "GET") {
//     const wanted = String((query && query.location) || "").trim().toLowerCase();
//     const rows = (await readErrorLogRows(tables))
//       .map(errorLogRowOut)
//       .filter((row) => !wanted || wanted === "all" || row.location.toLowerCase() === wanted);
//     return sendJson(res, 200, { success: true, data: { errors: rows } }, req);
//   }

//   if (method !== "POST")
//     return sendJson(res, 405, { success: false, message: "Method not allowed." });

//   const email = errorLogText(identity.email, 255).toLowerCase();
//   const body = await readBody(req);
//   const message = errorLogText(body.error, ERRORLOG_TEXT_MAX);
//   if (!message)
//     return sendJson(res, 400, { success: false, message: "error is required." });

//   const now = Date.now();
//   const rate = errorLogRate.get(email);
//   if (!rate || now - rate.start > 60000) errorLogRate.set(email, { start: now, count: 1 });
//   else if (++rate.count > ERRORLOG_PER_MIN)
//     return sendJson(res, 200, { success: true, data: { stored: false, reason: "rate-limited" } });

//   const screen = errorLogText(body.screen, 255);
//   const key = email + "|" + screen + "|" + message;
//   const last = errorLogSeen.get(key);
//   if (last && now - last < ERRORLOG_SAME_MS)
//     return sendJson(res, 200, { success: true, data: { stored: false, reason: "duplicate" } });
//   errorLogSeen.set(key, now);
//   if (errorLogSeen.size > 500) {
//     errorLogSeen.forEach((at, k) => {
//       if (now - at > ERRORLOG_SAME_MS) errorLogSeen.delete(k);
//     });
//   }

//   const record = {
//     Screen_Name: screen,
//     How_It_Occurred: errorLogText(body.how, ERRORLOG_TEXT_MAX),
//     Error_Message: message,
//     Login_Email: email,
//     Location: errorLogText(body.location, 255),
//     View_As: errorLogText(body.viewAs, 255),
//     Cycle_Name: errorLogText(body.cycle, 255),
//     Source: errorLogText(body.source, 255),
//   };
//   const status = Number(body.status);
//   if (Number.isFinite(status) && status > 0) record.Status_Code = Math.round(status);
//   await tables.errorScreen.insertRow(record);
//   return sendJson(res, 200, { success: true, data: { stored: true } });
// }

// /* ============================================================
//    BULK EDIT "HISTORY" + "SCENARIOS" (saved per appraisal cycle)
//    Table: LastEdit_MyNotes (same table as above, two more kinds of row)

//    Record_Type = BULK_BATCH     one Bulk Edit apply / restore of a cycle.
//    Record_Type = BULK_SCENARIO  one saved Scenario of a cycle.
//    Both: App_Cycle = cycle id, Owner_Emp_ID = "BULK" (never a real employee, so
//    the Tech-Ed notes above never see these rows), Screen = "BULK", Batch_ID = the
//    item id. The item is a JSON text kept in Note_Text; a big one is cut into
//    pieces of BULKSTATE_CHUNK characters: Emp_Count = piece number (0, 1, ...),
//    Emp_IDs = "<piece>/<pieces>". Saving an item replaces all its pieces.

//    Everyone with Bulk Edit access sees the same history and scenarios of a cycle.
//    ============================================================ */
// const BULKSTATE_KINDS = { batches: "BULK_BATCH", scenarios: "BULK_SCENARIO" };
// const BULKSTATE_OWNER = "BULK";
// const BULKSTATE_CHUNK = 4000;
// const BULKSTATE_MAX_ITEM_CHARS = 2000000;
// const BULKSTATE_MAX_BATCHES = 200;

// const bulkStateId = (value) =>
//   String(value || "")
//     .trim()
//     .replace(/[^A-Za-z0-9_.-]/g, "")
//     .slice(0, 100);

// async function bulkStateRows(tables, kind, cycle) {
//   return (await getAllRows(tables.lastEditNotes)).filter(
//     (row) =>
//       row.Record_Type === kind &&
//       row.Owner_Emp_ID === BULKSTATE_OWNER &&
//       String(row.App_Cycle || "").trim() === cycle,
//   );
// }

// // Pieces of every item, joined back into { id, data, editedAtMs }, oldest first.
// function bulkStateItems(rows) {
//   const byId = new Map();
//   rows.forEach((row) => {
//     const id = String(row.Batch_ID || "");
//     if (!id) return;
//     if (!byId.has(id)) byId.set(id, []);
//     byId.get(id).push(row);
//   });
//   const items = [];
//   byId.forEach((pieces, id) => {
//     pieces.sort(
//       (x, y) => (Number(x.Emp_Count) || 0) - (Number(y.Emp_Count) || 0),
//     );
//     const wanted =
//       Number(String(pieces[0].Emp_IDs || "").split("/")[1]) || pieces.length;
//     // An incomplete item (a save that stopped half way) is skipped, not shown broken.
//     if (pieces.length < wanted) return;
//     try {
//       const data = JSON.parse(
//         pieces.map((piece) => String(piece.Note_Text || "")).join(""),
//       );
//       items.push({
//         id,
//         data,
//         editedAtMs: Math.max(
//           ...pieces.map((piece) => myNotesTimeMs(piece.Edited_At)),
//         ),
//       });
//     } catch (error) {
//       /* unreadable item: skip */
//     }
//   });
//   return items.sort((x, y) => x.editedAtMs - y.editedAtMs);
// }

// async function bulkStateSave(tables, kind, cycle, id, data, location) {
//   const json = JSON.stringify(data);
//   if (json.length > BULKSTATE_MAX_ITEM_CHARS) {
//     throw new ApiError(413, "This is too large to save to the cycle.");
//   }
//   const pieces = [];
//   for (let at = 0; at < json.length; at += BULKSTATE_CHUNK)
//     pieces.push(json.slice(at, at + BULKSTATE_CHUNK));
//   const now = nowLocal();
//   const table = tables.lastEditNotes;
//   const old = (await bulkStateRows(tables, kind, cycle)).filter(
//     (row) => String(row.Batch_ID || "") === id,
//   );
//   // Write the new pieces first, then drop the old ones: a failure never loses the item.
//   const records = pieces.map((text, index) => ({
//     Location: location,
//     App_Cycle: cycle,
//     Record_Type: kind,
//     Owner_Emp_ID: BULKSTATE_OWNER,
//     Screen: "BULK",
//     Note_Text: text,
//     Emp_Count: index,
//     Emp_IDs: index + "/" + pieces.length,
//     Batch_ID: id,
//     Edited_At: now,
//   }));
//   await writeRowsInBatches(table, records, "insert", null).then((results) => {
//     const failed = results.find((result) => !result.ok);
//     if (failed) throw failed.error || new Error("Could not save to the cycle.");
//   });
//   for (const row of old) await table.deleteRow(rowId(row)).catch(() => {});
// }

// async function bulkStateDelete(tables, kind, cycle, id) {
//   const rows = (await bulkStateRows(tables, kind, cycle)).filter(
//     (row) => String(row.Batch_ID || "") === id,
//   );
//   for (const row of rows) await tables.lastEditNotes.deleteRow(rowId(row));
//   return rows.length;
// }

// async function handleBulkState(req, res, identity, tables) {
//   const method = String(req.method || "GET").toUpperCase();
//   const location = myNotesLocation(identity.location);

//   if (method === "GET") {
//     const query = getQuery(req);
//     const cycle = myNotesShort(query.cycle);
//     const type = String(query.type || "").toLowerCase();
//     if (!cycle)
//       return sendJson(res, 400, {
//         success: false,
//         message: "cycle is required.",
//       });
//     if (!BULKSTATE_KINDS[type])
//       return sendJson(res, 400, {
//         success: false,
//         message: "type must be batches or scenarios.",
//       });
//     const items = bulkStateItems(
//       await bulkStateRows(tables, BULKSTATE_KINDS[type], cycle),
//     );
//     const list = items.map((item) => ({
//       ...item.data,
//       id: item.data && item.data.id != null ? item.data.id : item.id,
//     }));
//     return sendJson(res, 200, { success: true, data: { [type]: list } }, req);
//   }
//   if (method !== "POST")
//     return sendJson(res, 405, {
//       success: false,
//       message: "Method not allowed.",
//     });

//   const body = await readBody(req);
//   const action = String(body.action || "");
//   const cycle = myNotesShort(body.cycle);
//   if (!cycle)
//     return sendJson(res, 400, {
//       success: false,
//       message: "cycle is required.",
//     });

//   if (action === "save_batch" || action === "save_scenario") {
//     const isBatch = action === "save_batch";
//     const item = isBatch ? body.batch : body.scenario;
//     const id = bulkStateId(item && item.id);
//     if (!item || typeof item !== "object" || !id) {
//       return sendJson(res, 400, {
//         success: false,
//         message: (isBatch ? "batch" : "scenario") + " with an id is required.",
//       });
//     }
//     const kind = isBatch ? BULKSTATE_KINDS.batches : BULKSTATE_KINDS.scenarios;
//     await bulkStateSave(tables, kind, cycle, id, { ...item, id }, location);
//     if (isBatch) {
//       // Keep the history to the most recent batches of the cycle.
//       const all = bulkStateItems(await bulkStateRows(tables, kind, cycle));
//       for (const extra of all.slice(
//         0,
//         Math.max(0, all.length - BULKSTATE_MAX_BATCHES),
//       )) {
//         await bulkStateDelete(tables, kind, cycle, extra.id).catch(() => {});
//       }
//     }
//     return sendJson(res, 200, { success: true, data: { id } });
//   }

//   if (action === "delete_scenario") {
//     const id = bulkStateId(body.id);
//     if (!id)
//       return sendJson(res, 400, { success: false, message: "id is required." });
//     await bulkStateDelete(tables, BULKSTATE_KINDS.scenarios, cycle, id);
//     return sendJson(res, 200, { success: true, data: { id } });
//   }

//   return sendJson(res, 400, {
//     success: false,
//     message: "Unknown bulk state action.",
//   });
// }

// async function routeRequest(req, res, identity, resource, a) {
//   const writeDeadline = Date.now() + WRITE_TIME_LIMIT_MS;
//   const enforced = Boolean(a && a.enforced);
//   // Location Master writes are checked against the caller's assigned row below.
//   if (!resource.startsWith("exceptional-")) {
//     access.guard(a, () => requirePayrollAccess(a, resource, req.method));
//   }

//   const isCycleWrite = resource.startsWith("cycles/") && req.method !== "GET";
//   if (
//     !enforced &&
//     isCycleWrite &&
//     !isHR(identity.user) &&
//     roleName(identity.user) !== "location hr"
//   ) {
//     return sendJson(res, 403, {
//       success: false,
//       message: "HR role is required to administer appraisal cycles.",
//     });
//   }
//   if (resource === "session") {
//     return sendJson(res, 200, {
//       success: true,
//       data: {
//         id: identity.id,
//         name: identity.name,
//         email: identity.email,
//         role: identity.role,
//         location: identity.location || "",
//         empId: identity.empId || "",
//       },
//     });
//   }
//   const techEdUser = !enforced && isTechEd(identity.user);
//   // Location, cycle and schema metadata are needed by every authenticated app
//   // account, including Catalyst "App User" accounts with an application role
//   // assigned through AccessOverride. Do not apply the legacy Catalyst-role gate
//   // to these read-only dropdown/bootstrap requests.
//   const isMetadataRead =
//     req.method === "GET" && ["schema", "locations"].includes(resource);

//   if (
//     !enforced &&
//     !canAccessPayroll(identity.user) &&
//     !resource.startsWith("cycles") &&
//     !isMetadataRead &&
//     !resource.startsWith("exceptional-") &&
//     !(resource === "errors" && req.method === "POST")
//   ) {
//     return sendJson(res, 403, {
//       success: false,
//       message:
//         "HR, Comp. Manager, or Tech-Ed role is required for payroll access.",
//     });
//   }

//   if (
//     techEdUser &&
//     req.method !== "GET" &&
//     resource !== "session" &&
//     resource !== "mynotes" &&
//     resource !== "exceptional-employees" &&
//     resource !== "exceptional-data" &&
//     !resource.startsWith("exceptional-requests") &&
//     resource !== "dashsettings" &&
//     resource !== "errors"
//   ) {
//     return sendJson(res, 403, {
//       success: false,
//       message: "Tech-Ed users have read-only payroll access.",
//     });
//   }

//   const adminApp = catalyst.initialize(req, { scope: "admin" });
//   const tables = await requirePayrollTables(adminApp);
//   const query = getQuery(req);
//   if (a && a.role === "locationHr") {
//     const assigned = String(
//       a.assignedLocation || a.scope?.location || "",
//     ).trim();
//     if (!assigned)
//       throw new access.HttpError(
//         403,
//         "No location is assigned to your Location HR account.",
//       );
//     const requested = String(query.location || "").trim();
//     if (requested && requested.toLowerCase() !== assigned.toLowerCase())
//       throw new access.HttpError(
//         403,
//         "You can access only your assigned location: " + assigned + ".",
//       );
//     query.location = assigned;
//   }
//   const actor = identity.name || identity.email;

//   // Exceptional appraisal and bonus data live in their dedicated tables.
//   // These operations are always scoped to one active Exceptional cycle.
//   if (resource === "exceptional-data" && (req.method === "GET" || req.method === "POST")) {
//     const body = req.method === "POST" ? await readBody(req) : {};
//     const cycleId = String(query.cycleId || query.cycle_id || body.cycleId || body.cycle_id || "").trim();
//     if (!cycleId) throw new ApiError("Exceptional cycle ID is required.", 400);

//     const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//     const cycle = cycles.find((item) => String(item.id) === cycleId);
//     if (!cycle || String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional" || cycle.archived || cycle.hidden) {
//       throw new ApiError("The selected cycle is not an available Exceptional cycle.", 409);
//     }
//     if (req.method === "POST" && String(cycle.status || "").toLowerCase() !== "active") {
//       throw new ApiError("Only an active Exceptional cycle can be edited.", 409);
//     }

//     const isGlobalHr = a?.role === "hr" || isHR(identity.user);
//     const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
//     const isTechEd = a?.role === "techEd" || techEdUser;
//     if (!isGlobalHr && !isLocationHr && !isTechEd) {
//       throw new access.HttpError(403, "Only Global HR, assigned Location HR, or the assigned Tech-Ed can access Exceptional appraisal data.");
//     }

//     const [appraisalRows, bonusRows, masters, locations] = await Promise.all([
//       getAllRows(tables.exceptionalAppraisalSheet),
//       getAllRows(tables.exceptionalBonusDetails),
//       getAllRows(tables.employeeMaster),
//       getAllRows(tables.locations),
//     ]);
//     const cycleRef = String(cycle.sourceRowId || cycle.id);
//     const cycleMatches = (row) => referenceId(row.appraisal_cycle_id) === cycleRef || referenceId(row.appraisal_cycle_id) === String(cycle.id);
//     const visibleMasters = masters.filter((master) =>
//       inCycleLocation(cycle, master, locations) &&
//       (isGlobalHr ||
//         (isLocationHr && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations)
//           .has(normalizedLocationValue(employeeLocationName(master, locations)))) ||
//         (isTechEd && (employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))))
//     );
//     const visibleEmpIds = new Set(visibleMasters.map((master) => String(master.emp_id || master.employee_id || "").trim().toLowerCase()));
//     const visibleMasterIds = new Set(visibleMasters.map((master) => String(master.ROWID || master.rowid || "").trim()));
//     const inVisibleScope = (row) => {
//       const empId = String(row.emp_id || "").trim().toLowerCase();
//       const employeeId = referenceId(row.employee_id);
//       return visibleEmpIds.has(empId) || visibleMasterIds.has(employeeId);
//     };

//     if (req.method === "GET") {
//       return sendJson(res, 200, {
//         success: true,
//         data: {
//           appraisal: appraisalRows.filter((row) => cycleMatches(row) && inVisibleScope(row)),
//           bonuses: bonusRows.filter((row) => cycleMatches(row) && inVisibleScope(row)),
//         },
//       });
//     }

//     const recordType = String(body.recordType || body.record_type || "").trim().toUpperCase();
//     const incoming = Array.isArray(body.records) ? body.records : body.record ? [body.record] : [];
//     if (!["APPRAISAL", "BONUS"].includes(recordType)) {
//       throw new ApiError("recordType must be APPRAISAL or BONUS.", 400);
//     }
//     if (!incoming.length || incoming.length > 200) {
//       throw new ApiError("Provide between 1 and 200 records to save.", 400);
//     }

//     const table = recordType === "APPRAISAL" ? tables.exceptionalAppraisalSheet : tables.exceptionalBonusDetails;
//     const existingRows = recordType === "APPRAISAL" ? appraisalRows : bonusRows;
//     const columns = await table.getAllColumns();
//     const availableColumns = new Set((columns || []).map((column) => String(column.column_name || "").trim()).filter(Boolean));
//     const allowedAppraisal = new Set([
//       "emp_id", "employee_name", "designation", "reason", "offer_ctc", "hike_amount",
//       "hike_percentage", "effective_date", "new_base_salary", "target_pb_next_year",
//       "new_title", "appraisal_status", "created_by", "updated_by",
//     ]);
//     const allowedBonus = new Set([
//       "emp_id", "pb_committed_this_fy", "pb_annual_amount", "pb_paid_amount", "pb_due_amount",
//       "pb_new_amount", "pb_delta", "rb_committed_this_fy", "rb_annual_amount", "rb_paid_amount",
//       "rb_due_amount", "rb_new_amount", "rb_delta", "total_to_be_paid_this_fy",
//       "total_paid_amount", "total_new_bonus", "total_bonus_delta", "hike_amount", "budget_delta",
//       "record_type", "bonus_type", "source", "eligible_amount", "committed_amount",
//       "annual_amount", "paid_amount", "due_amount", "new_request_amount", "delta_amount",
//       "installment_no", "payment_month", "installment_amount", "payment_status", "paid_date",
//       "retention_period_months", "repay_if_leaves", "remarks",
//     ]);
//     const allowed = recordType === "APPRAISAL" ? allowedAppraisal : allowedBonus;
//     const masterByEmpId = new Map(masters.map((master) => [String(master.emp_id || master.employee_id || "").trim().toLowerCase(), master]));
//     const masterByRowId = new Map(masters.map((master) => [String(master.ROWID || master.rowid || "").trim(), master]));
//     const numberFields = recordType === "APPRAISAL"
//       ? ["offer_ctc", "hike_amount", "hike_percentage", "new_base_salary", "target_pb_next_year",
//         "last_archived_pb_to_be_paid", "pb_for_this_year", "current_annual_base_pay",
//         "total_ctc_with_rewards", "new_pb", "new_rb"]
//       : [...allowedBonus].filter((key) => !["record_type", "bonus_type", "source", "payment_month", "payment_status", "paid_date", "repay_if_leaves", "remarks", "emp_id"].includes(key) && !["installment_no", "retention_period_months"].includes(key));
//     const integerFields = ["installment_no", "retention_period_months"];
//     const booleanFields = ["repay_if_leaves"];
//     const dateFields = recordType === "APPRAISAL" ? ["effective_date"] : ["paid_date"];
//     const saved = [];

//     for (const source of incoming) {
//       const empId = String(source.emp_id || source.empId || "").trim();
//       const master = masterByEmpId.get(empId.toLowerCase()) || masterByRowId.get(String(source.employee_id || "").trim());
//       if (!master) throw new ApiError("Employee " + (empId || "(unknown)") + " was not found in Employee Master.", 404);
//       if (String(master.emp_status || master.status || "").trim().toLowerCase() !== "active") {
//         throw new ApiError("Employee " + (master.emp_id || empId) + " is no longer Active in Employee Master.", 409);
//       }
//       if (!inCycleLocation(cycle, master, locations)) {
//         throw new ApiError("Employee " + (master.emp_id || empId) + " does not belong to this Exceptional cycle location.", 403);
//       }
//       if (isLocationHr) {
//         const assigned = locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations);
//         const employeeAliases = locationAliases(employeeLocationName(master, locations), locations);
//         if (![...assigned].some((key) => employeeAliases.has(key))) {
//           throw new access.HttpError(403, "You can edit only employees in your assigned location.");
//         }
//       }
//       if (isTechEd && !(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))) {
//         throw new access.HttpError(403, "You can edit only employees assigned to your Tech-Ed team.");
//       }

//       const employeeId = String(master.ROWID || master.rowid || "");
//       const values = {};
//       for (const [key, raw] of Object.entries(source)) {
//         if (!allowed.has(key) || !availableColumns.has(key)) continue;
//         if (numberFields.includes(key)) {
//           if (raw === "" || raw === null || raw === undefined) values[key] = null;
//           else {
//             const numeric = Number(raw);
//             if (!Number.isFinite(numeric)) throw new ApiError("Invalid numeric value for " + key + ".", 400);
//             values[key] = numeric;
//           }
//         } else if (integerFields.includes(key)) {
//           if (raw === "" || raw === null || raw === undefined) values[key] = null;
//           else {
//             const numeric = Number(raw);
//             if (!Number.isInteger(numeric)) throw new ApiError("Invalid integer value for " + key + ".", 400);
//             values[key] = numeric;
//           }
//         } else if (booleanFields.includes(key)) {
//           values[key] = raw === true || String(raw).toLowerCase() === "true";
//         } else if (dateFields.includes(key)) {
//           const dateText = String(raw || "").trim();
//           if (!dateText) values[key] = null;
//           else if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
//             throw new ApiError("Invalid date value for " + key + ". Use YYYY-MM-DD.", 400);
//           } else values[key] = dateText;
//         } else if (typeof raw === "string") {
//           values[key] = raw.trim();
//         } else if (raw !== undefined) {
//           values[key] = raw;
//         }
//       }
//       values.appraisal_cycle_id = cycle.sourceRowId || cycle.id;
//       values.employee_id = employeeId;
//       values.emp_id = String(master.emp_id || empId).trim();
//       if (recordType === "APPRAISAL") {
//         values.employee_name = values.employee_name || String(master.emp_name || master.employee_name || master.name || "");
//         values.designation = values.designation || String(master.designation || "");
//         values.updated_by = String(actor).slice(0, 50);
//       } else {
//         values.record_type = String(source.record_type || recordType).trim().toUpperCase();
//         if (!["CONSOLIDATED", "PB", "RB"].includes(values.record_type)) {
//           throw new ApiError("Bonus record_type must be CONSOLIDATED, PB, or RB.", 400);
//         }
//         values.bonus_type = String(source.bonus_type || (values.record_type === "PB" ? "PB" : values.record_type === "RB" ? "RB" : "")).trim().toUpperCase();
//       }

//       const sameEmployee = (row) => cycleMatches(row) &&
//         referenceId(row.employee_id) === employeeId;
//       let existing;
//       if (recordType === "APPRAISAL") {
//         existing = existingRows.find(sameEmployee);
//       } else {
//         const type = values.record_type;
//         const bonusType = values.bonus_type || "";
//         const sourceKey = String(values.source || "").trim().toLowerCase();
//         const installment = values.installment_no === null || values.installment_no === undefined ? "" : String(values.installment_no);
//         existing = existingRows.find((row) =>
//           sameEmployee(row) &&
//           String(row.record_type || "").trim().toUpperCase() === type &&
//           (type === "CONSOLIDATED" ||
//             (String(row.bonus_type || "").trim().toUpperCase() === bonusType &&
//              String(row.source || "").trim().toLowerCase() === sourceKey &&
//              String(row.installment_no ?? "") === installment))
//         );
//       }
//       const payload = { ...values };
//       if (existing?.ROWID || existing?.rowid) {
//         payload.ROWID = existing.ROWID || existing.rowid;
//         await table.updateRow(payload);
//         saved.push({ ...existing, ...payload });
//       } else {
//         if (availableColumns.has("created_by")) payload.created_by = String(actor).slice(0, 50);
//         const result = await table.insertRow(payload);
//         saved.push({ ...payload, ROWID: result?.ROWID || result?.rowid || "" });
//       }
//     }
//     return sendJson(res, 200, { success: true, data: saved });
//   }

//   if (resource === "exceptional-employees" && req.method === "GET") {
//     const cycleId = String(query.cycleId || query.cycle_id || "").trim();
//     if (!cycleId) throw new ApiError("Exceptional cycle ID is required.", 400);
//     const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//     const cycle = cycles.find((item) => item.id === cycleId);
//     if (!cycle || String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional" || cycle.status.toLowerCase() !== "active" || cycle.archived || cycle.hidden)
//       throw new ApiError("Select an active, open Exceptional cycle.", 409);
//     const isGlobalHr = a?.role === "hr" || isHR(identity.user);
//     const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
//     const isTechEd = a?.role === "techEd" || techEdUser;
//     if (!isTechEd && !isGlobalHr && !isLocationHr)
//       throw new access.HttpError(403, "Only Tech-Ed, Location HR, or Global HR can access Exceptional employee selection.");
    
//     const [masters, locations, exceptionalRequests, eligibilityRows, sheetRows] = await Promise.all([
//       getAllRows(tables.employeeMaster),
//       getAllRows(tables.locations),
//       getAllRows(tables.exceptionalRequests),
//       getAllRows(tables.eligibility),
//       getAllRows(tables.employees),
//     ]);
//     const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
//     const alreadyOnThisCycle = (master) => {
//       const empId = String(master.emp_id || master.employee_id || "").trim().toLowerCase();
//       const masterId = String(master.ROWID || master.rowid || "").trim();
//       const eligibilityMatch = eligibilityRows.some((row) =>
//         referenceId(row.appraisal_cycle_id || row.cycle_id) === String(cycle.id) &&
//         (
//           String(row.emp_id || row.emp_ID || row.employee_id || "").trim().toLowerCase() === empId ||
//           lookupReferenceValues(row.employee_master_id).includes(masterId)
//         )
//       );
//       const sheetMatch = sheetRows.some((row) =>
//         sheetBelongsToCycle(row, cycle) &&
//         sheetFieldValues(row, "emp_master_row_id", "employee_master_row_id", "employee_master_id", "emp_master_id", "emp_id", "employee_id", "emp_code")
//           .some((value) => [empId, masterId.toLowerCase()].includes(String(value).trim().toLowerCase()))
//       );
//       return eligibilityMatch || sheetMatch;
//     };
//     const hasOtherOpenExceptionalRequest = (master) => exceptionalRequests.some((request) => {
//       if (String(request.emp_id || "").trim().toLowerCase() !== String(master.emp_id || master.employee_id || "").trim().toLowerCase()) return false;
//       if (referenceId(request.appraisal_cycle_id) === String(cycle.id)) return false;
//       if (["rejected", "withdrawn", "cancelled"].includes(String(request.request_status || "").toLowerCase())) return false;
//       const otherCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
//       return otherCycle && String(cycleProcessOf(otherCycle)).toLowerCase() === "exceptional" &&
//         otherCycle.status.toLowerCase() === "active" && !otherCycle.archived && !otherCycle.hidden;
//     });
//     const visible = masters.filter((master) =>
//       String(master.emp_status || master.status || "").trim().toLowerCase() === "active" &&
//       inCycleLocation(cycle, master, locations) &&
//       !alreadyOnThisCycle(master) &&
//       !hasOtherOpenExceptionalRequest(master) &&
//       (isGlobalHr ||
//         (isLocationHr && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations)
//           .has(normalizedLocationValue(employeeLocationName(master, locations)))) ||
//         (isTechEd && (employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))))
//     );
//     visible.sort((left, right) => String(left.emp_name || left.name || "").localeCompare(String(right.emp_name || right.name || "")));
//     return sendJson(res, 200, {
//       success: true,
//       data: visible.map((master) => ({
//         masterRowId: String(master.ROWID || master.rowid || ""),
//         empId: String(master.emp_id || master.employee_id || ""),
//         name: String(master.emp_name || master.name || ""),
//         designation: String(master.designation || ""),
//         location: employeeLocationName(master, locations),
//         doj: String(master.joining_date || master.date_of_join || master.doj || ""),
//         status: String(master.emp_status || master.status || "Active"),
//         workStatus: String(master.work_status || master.employment_status || master.employee_status || ""),
//       })),
//     });
//   }

//   if (resource === "exceptional-employees" && req.method === "POST") {
//     const body = await readBody(req);
//     const cycleId = String(body.cycleId || body.cycle_id || "").trim();
//     const requestedIds = Array.isArray(body.employeeIds)
//       ? [...new Set(body.employeeIds.map((value) => String(value || "").trim()).filter(Boolean))]
//       : [];
//     if (!cycleId) throw new ApiError("Exceptional cycle ID is required.", 400);
//     if (!requestedIds.length) throw new ApiError("Select at least one employee.", 400);
//     if (requestedIds.length > 100) throw new ApiError("Add no more than 100 employees at a time.", 400);

//     const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//     const cycle = cycles.find((item) => item.id === cycleId);
//     if (
//       !cycle ||
//       String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional" ||
//       cycle.status.toLowerCase() !== "active" ||
//       cycle.archived ||
//       cycle.hidden
//     ) throw new ApiError("Select an active, open Exceptional cycle.", 409);

//     const isGlobalHr = a?.role === "hr" || isHR(identity.user);
//     const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
//     const isTechEd = a?.role === "techEd" || techEdUser;
//     if (!isGlobalHr && !isLocationHr && !isTechEd) throw new access.HttpError(403, "Only Global HR, assigned Location HR, or Tech-Ed can add employees to an Exceptional Appraisal Sheet.");

//     const [masters, locations, exceptionalRows, exceptionalColumns] = await Promise.all([
//       getAllRows(tables.employeeMaster),
//       getAllRows(tables.locations),
//       getAllRows(tables.exceptionalAppraisalSheet),
//       tables.exceptionalAppraisalSheet.getAllColumns(),
//     ]);
//     const masterByEmpId = new Map(
//       masters.map((master) => [
//         String(master.emp_id || master.employee_id || "").trim().toLowerCase(),
//         master,
//       ]).filter(([id]) => id),
//     );
//     const availableColumns = new Set(
//       (exceptionalColumns || []).map((column) => String(column.column_name || "").trim()).filter(Boolean),
//     );
//     const requiredColumns = ["appraisal_cycle_id", "employee_id", "emp_id"];
//     const missingColumns = requiredColumns.filter((name) => !availableColumns.has(name));
//     if (missingColumns.length) throw new ApiError("Exceptional_Appraisal_Sheet is missing required columns: " + missingColumns.join(", "), 500);
//     const cycleRef = String(cycle.sourceRowId || cycle.id);
//     const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
//     const alreadyAdded = [];
//     const unavailable = [];
//     const inserts = [];
//     for (const empId of requestedIds) {
//       const master = masterByEmpId.get(empId.toLowerCase());
//       if (!master) { unavailable.push(empId); continue; }
//       const active = String(master.emp_status || master.status || "").trim().toLowerCase() === "active";
//       const inLocation = inCycleLocation(cycle, master, locations);
//       const inRoleScope = isGlobalHr ||
//         (isLocationHr && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations)
//           .has(normalizedLocationValue(employeeLocationName(master, locations)))) ||
//         (isTechEd && (employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master))));
//       if (!active || !inLocation || !inRoleScope) { unavailable.push(empId); continue; }
//       const masterId = String(master.ROWID || master.rowid || "").trim();
//       const exists = exceptionalRows.some((row) =>
//         referenceId(row.appraisal_cycle_id) === cycleRef &&
//         (referenceId(row.employee_id) === masterId ||
//           String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase())
//       );
//       if (exists) { alreadyAdded.push(empId); continue; }
//       const values = {
//         appraisal_cycle_id: cycleRef,
//         employee_id: masterId,
//         emp_id: String(master.emp_id || empId),
//         employee_name: String(master.emp_name || master.employee_name || master.name || ""),
//         designation: String(master.designation || ""),
//         reason: "",
//         offer_ctc: null,
//         hike_amount: 0,
//         hike_percentage: 0,
//         effective_date: null,
//         new_base_salary: 0,
//         target_pb_next_year: 0,
//         new_title: "",
//         appraisal_status: "Draft",
//         created_by: String(actor).slice(0, 50),
//         updated_by: String(actor).slice(0, 50),
//       };
//       const payload = Object.fromEntries(Object.entries(values)
//         .filter(([key, value]) => availableColumns.has(key) && value !== undefined && value !== null));
//       inserts.push(payload);
//     }
//     if (unavailable.length) throw new ApiError("These employees are inactive, outside your assigned location/team, or unavailable: " + unavailable.join(", "), 403);
//     for (let index = 0; index < inserts.length; index += 100) {
//       await tables.exceptionalAppraisalSheet.insertRows(inserts.slice(index, index + 100));
//     }
//     const added = inserts.map((row) => row.emp_id);
//     return sendJson(res, 200, {
//       success: true,
//       data: {
//         added,
//         alreadyAdded,
//         message: inserts.length
//           ? inserts.length + " employee(s) added to the Exceptional Appraisal Sheet."
//           : "All selected employees are already on this Exceptional Appraisal Sheet.",
//       },
//     });
//   }

//   // Exceptional requests are stored independently from Annual payroll data.
//   if (resource === "exceptional-requests" && req.method === "GET") {
//     const cycleId = String(query.cycleId || query.cycle_id || "").trim();
//     const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
//     const [rows, cycleRows, locationRows, masters] = await Promise.all([
//       getAllRows(tables.exceptionalRequests),
//       getAllRows(tables.cycles),
//       getAllRows(tables.locations),
//       getAllRows(tables.employeeMaster),
//     ]);
//     const cycles = cycleRows.map(normalizeCycle);
//     const cycleById = new Map(cycles.map((item) => [String(item.id), item]));
//     const isGlobalHr = a?.role === "hr" || isHR(identity.user);
//     const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
//     const isTechEd = a?.role === "techEd" || techEdUser;
//     const actorEmpId = String(a?.user?.empId || identity.empId || "").trim().toLowerCase();
//     const actorEmail = String(identity.email || "").trim().toLowerCase();
//     const actorMaster = masters.find((row) => String(row.emp_id || "").trim().toLowerCase() === actorEmpId) ||
//       masters.find((row) => String(row.email_id || row.email || "").trim().toLowerCase() === actorEmail);
//     const actorApprovalKeys = new Set([actorEmpId, actorMaster?.emp_id, actorMaster?.ROWID, actorMaster?.rowid]
//       .map((value) => String(value || "").trim().toLowerCase()).filter(Boolean));
//     if (!isGlobalHr && !isLocationHr && !isTechEd)
//       throw new access.HttpError(403, "Only Tech-Ed, Location HR, or Global HR can access Exceptional requests.");
//     let visible = rows.filter((row) => {
//       if (cycleId && referenceId(row.appraisal_cycle_id) !== cycleId) return false;
//       const cycle = cycleById.get(referenceId(row.appraisal_cycle_id));
//       return cycle && String(cycleProcessOf(cycle)).toLowerCase() === "exceptional";
//     });
//     if (isLocationHr && !isGlobalHr) {
//       const assigned = String(a?.assignedLocation || a?.scope?.location || identity.location || "").trim();
//       if (!assigned) throw new access.HttpError(403, "No location is assigned to your Location HR account.");
//       const aliases = locationAliases(assigned, locationRows);
//       visible = visible.filter((row) => {
//         const cycle = cycleById.get(referenceId(row.appraisal_cycle_id));
//         const sameLocation = [...locationAliases(cycle?.location || "", locationRows)].some((key) => aliases.has(key));
//         const designated = String(row.approval_chain || "").trim();
//         return sameLocation && designated.toUpperCase() !== "GLOBAL_HR" &&
//           actorApprovalKeys.has(designated.toLowerCase());
//       });
//     } else if (isGlobalHr) {
//       visible = visible.filter((row) => String(row.approval_chain || "").trim() === "GLOBAL_HR");
//     } else if (isTechEd && !isGlobalHr && !isLocationHr) {
//       const email = actorEmail;
//       const actorId = actorEmpId;
//       visible = visible.filter((row) => {
//         let requestData = {};
//         try { requestData = JSON.parse(row.request_data || "{}"); } catch (_) {}
//         const submittedByEmpId = String(requestData.techEdEmpId || "").trim().toLowerCase();
//         return submittedByEmpId
//           ? submittedByEmpId === actorId
//           : String(row.created_by || "").trim().toLowerCase() === email;
//       });
//     }
//     const masterByEmpId = new Map(masters.map((row) => [String(row.emp_id || "").trim().toLowerCase(), row]));
//     visible = visible.map((row) => {
//       const master = masterByEmpId.get(String(row.emp_id || "").trim().toLowerCase());
//       let requestData = {};
//       try { requestData = JSON.parse(row.request_data || "{}"); } catch (_) {}
//       const approvalKey = String(row.approval_chain || "").trim().toLowerCase();
//       const approver = approvalKey && approvalKey !== "global_hr"
//         ? masters.find((candidate) => [candidate.emp_id, candidate.employee_id, candidate.ROWID, candidate.rowid]
//             .some((value) => String(value || "").trim().toLowerCase() === approvalKey))
//         : null;
//       return {
//         ...row,
//         employee_name: master?.emp_name || master?.name || row.emp_id || "",
//         submitted_by_name: String(requestData.techEdName || "").trim(),
//         approval_assignee_name: approvalKey === "global_hr"
//           ? "Global HR"
//           : String(approver?.emp_name || approver?.name || "").trim(),
//       };
//     });
//     visible.sort((x, y) => String(y.created_at || y.CREATEDTIME || "").localeCompare(String(x.created_at || x.CREATEDTIME || "")));
//     return sendJson(res, 200, { success: true, data: visible });
//   }

//   if (resource === "exceptional-requests" && req.method === "POST") {
//     const body = await readBody(req);
//     const action = String(body.action || "create").trim().toLowerCase();
//     const isGlobalHr = a?.role === "hr" || isHR(identity.user);
//     const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
//     const isTechEd = a?.role === "techEd" || techEdUser;
//     const now = nowLocal();
//     const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
//     const jsonText = (value) => JSON.stringify(value || {});
//     const parseJson = (value) => { try { return typeof value === "string" ? JSON.parse(value || "[]") : value || []; } catch (_) { return []; } };
//     const [cycleRows, masters, requests, locations] = await Promise.all([
//       getAllRows(tables.cycles), getAllRows(tables.employeeMaster),
//       getAllRows(tables.exceptionalRequests), getAllRows(tables.locations),
//     ]);
//     const cycles = cycleRows.map(normalizeCycle);
//     const masterByEmp = new Map(masters.map((row) => [String(row.emp_id || row.employee_id || "").trim().toLowerCase(), row]));
//     const resolveMaster = (value) => {
//       const raw = String(value || "").trim();
//       return masters.find((row) =>
//         [row.emp_id, row.employee_id, row.ROWID, row.rowid].some((v) => String(v || "").trim() === raw)
//       );
//     };
//     const cycle = cycles.find((item) => String(item.id) === String(body.cycleId || body.appraisal_cycle_id || ""));
//     const isActiveExceptional = (item) => item && String(cycleProcessOf(item)).toLowerCase() === "exceptional" &&
//       item.status.toLowerCase() === "active" && !item.archived && !item.hidden;
//     const actorEmail = String(identity.email || "").trim().toLowerCase();
//     const actorId = String(a?.user?.empId || identity.empId || "").trim();
//     const actorMaster = masters.find((row) => String(row.emp_id || "").trim().toLowerCase() === actorId.toLowerCase()) ||
//       masters.find((row) => String(row.email_id || row.email || "").trim().toLowerCase() === actorEmail);
//     const actorApprovalKeys = new Set([actorId, actorMaster?.emp_id, actorMaster?.ROWID, actorMaster?.rowid]
//       .map((value) => String(value || "").trim().toLowerCase()).filter(Boolean));

//     if (action === "submit_appraisal") {
//       if (!isTechEd || isGlobalHr || isLocationHr) {
//         throw new access.HttpError(403, "Only the assigned Tech-Ed can submit an Exceptional appraisal for approval.");
//       }
//       if (!isActiveExceptional(cycle)) throw new ApiError("Select an active, open Exceptional cycle.", 409);
//       const empId = String(body.empId || body.emp_id || "").trim();
//       const master = masterByEmp.get(empId.toLowerCase()) || resolveMaster(empId);
//       if (!master || String(master.emp_status || master.status || "").trim().toLowerCase() !== "active") {
//         throw new ApiError("The employee must be Active in Employee Master.", 409);
//       }
//       if (!inCycleLocation(cycle, master, locations)) throw new ApiError("The employee does not belong to this Exceptional cycle location.", 403);
//       if (!(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))) {
//         throw new access.HttpError(403, "You can submit only employees assigned to your Tech-Ed team.");
//       }
//       const masterId = String(master.ROWID || master.rowid || "");
//       const request = requests.find((row) =>
//         referenceId(row.appraisal_cycle_id) === String(cycle.id) &&
//         String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase()
//       );
//       if (!request) throw new ApiError("The employee has no existing approved Exceptional request to submit for appraisal approval.", 409);
//       if (!["approved", "sent back"].includes(String(request.request_status || "").trim().toLowerCase())) {
//         throw new ApiError("Only an approved or sent-back Exceptional request can be submitted for appraisal approval.", 409);
//       }
//       const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
//       const appraisal = appraisalRows.find((row) =>
//         referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id) &&
//         referenceId(row.employee_id) === masterId
//       );
//       if (!appraisal) throw new ApiError("Generate the Exceptional Appraisal Sheet and save the employee appraisal before sending it for approval.", 409);
//       const bonusRows = await getAllRows(tables.exceptionalBonusDetails);
//       const snapshot = {
//         approvalType: "APPRAISAL",
//         sheetStatus: "Pending Appraisal Approval",
//         techEdEmpId: actorId,
//         techEdEmail: actorEmail,
//         techEdName: actor,
//         appraisal: { ...appraisal },
//         bonuses: bonusRows.filter((row) =>
//           referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id) &&
//           referenceId(row.employee_id) === masterId
//         ),
//       };
//       const history = parseJson(request.history);
//       history.push({ action: "Appraisal submitted for approval", by: actor, at: now, status: "In approval" });
//       const approvalChain = String(request.approval_chain || "").trim();
//       const updated = {
//         ROWID: rowId(request),
//         request_status: "In approval",
//         approval_step: approvalChain.toUpperCase() === "GLOBAL_HR" ? "Global HR Appraisal Review" : "Location HR Appraisal Review",
//         request_data: jsonText(snapshot),
//         history: jsonText(history),
//         updated_by: actorEmail.slice(0, 255),
//         updated_at: now,
//       };
//       await tables.exceptionalRequests.updateRow(updated);
//       await tables.exceptionalAppraisalSheet.updateRow({
//         ROWID: appraisal.ROWID || appraisal.rowid,
//         appraisal_status: "Pending Approval",
//         updated_by: String(actor).slice(0, 50),
//       });
//       try {
//         await writeAudit(tables.audit, {
//           actor, source: "Exceptional Appraisal", cycle,
//           action: "Exceptional appraisal sent for approval",
//           details: { requestId: rowId(request), approvalStep: updated.approval_step },
//           empId, employeeName: master.emp_name || master.name || "",
//           oldValue: appraisal.appraisal_status || "Draft", newValue: "Pending Approval",
//         });
//       } catch (auditError) {
//         console.warn("[Exceptional] Appraisal submission audit write failed:", auditError?.message || auditError);
//       }
//       return sendJson(res, 200, { success: true, data: { ...request, ...updated } });
//     }

//     if (action === "withdraw") {
//       if (!isInitiator) throw new access.HttpError(403, "Only the submitting Tech-Ed (or Approval Matrix trigger) can withdraw an Exceptional request.");
//       const requestId = String(body.requestId || body.id || "").trim();
//       const request = requests.find((row) => rowId(row) === requestId);
//       if (!request) throw new ApiError("Exceptional request was not found.", 404);
//       if (!["in approval", "sent back"].includes(String(request.request_status || "").trim().toLowerCase()))
//         throw new ApiError("Only requests In approval or Sent back can be withdrawn.", 409);
//       const requestData = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
//       const submittedByEmpId = String(requestData.techEdEmpId || "").trim().toLowerCase();
//       if (submittedByEmpId
//         ? submittedByEmpId !== actorId.toLowerCase()
//         : String(request.created_by || "").trim().toLowerCase() !== actorEmail)
//         throw new access.HttpError(403, "You can withdraw only your own Exceptional requests.");
//       const requestCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
//       if (!isActiveExceptional(requestCycle))
//         throw new ApiError("The linked Exceptional cycle is not active and open.", 409);
//       const history = parseJson(request.history);
//       history.push({ action: "Withdrawn", by: actor, at: now, status: "Withdrawn", remarks: String(body.remarks || "").trim().slice(0, 255) });
//       requestData.sheetStatus = "Withdrawn";
//       if (String(requestData.approvalType || "").toUpperCase() === "APPRAISAL") {
//         const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
//         const employeeMasterId = referenceId(request.employee_master_id);
//         const appraisal = appraisalRows.find((row) =>
//           referenceId(row.appraisal_cycle_id) === String(requestCycle.sourceRowId || requestCycle.id) &&
//           referenceId(row.employee_id) === employeeMasterId
//         );
//         if (appraisal) await tables.exceptionalAppraisalSheet.updateRow({
//           ROWID: appraisal.ROWID || appraisal.rowid,
//           appraisal_status: "Withdrawn",
//           updated_by: String(actor).slice(0, 50),
//         });
//       }
//       const updated = {
//         ROWID: requestId,
//         request_status: "Withdrawn",
//         approval_step: "Withdrawn by Tech-Ed",
//         request_data: jsonText(requestData),
//         history: jsonText(history),
//         updated_by: actorEmail.slice(0, 255),
//         updated_at: now,
//       };
//       await tables.exceptionalRequests.updateRow(updated);
//       try {
//         await writeAudit(tables.audit, {
//           actor,
//           source: "Exceptional Request",
//           cycle: requestCycle,
//           action: "Exceptional request withdrawn",
//           details: { requestId, remarks: String(body.remarks || "").trim() },
//           empId: request.emp_id,
//           oldValue: request.request_status,
//           newValue: "Withdrawn",
//         });
//       } catch (auditError) {
//         console.warn("[Exceptional] Withdrawal audit write failed:", auditError?.message || auditError);
//       }
//       return sendJson(res, 200, { success: true, data: { ...request, ...updated } });
//     }

//     if (action === "resubmit") {
//       if (!isInitiator) throw new access.HttpError(403, "Only the submitting Tech-Ed (or Approval Matrix trigger) can resubmit a returned request.");
//       const requestId = String(body.requestId || body.id || "").trim();
//       const request = requests.find((row) => rowId(row) === requestId);
//       if (!request) throw new ApiError("Exceptional request was not found.", 404);
//       if (String(request.request_status || "").toLowerCase() !== "sent back")
//         throw new ApiError("Only Sent back requests can be resubmitted.", 409);
//       const requestDataForOwner = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
//       const submittedByEmpId = String(requestDataForOwner.techEdEmpId || "").trim().toLowerCase();
//       if (submittedByEmpId
//         ? submittedByEmpId !== actorId.toLowerCase()
//         : String(request.created_by || "").trim().toLowerCase() !== actorEmail)
//         throw new access.HttpError(403, "You can resubmit only your own Exceptional requests.");
//       const requestCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
//       if (!isActiveExceptional(requestCycle))
//         throw new ApiError("The linked Exceptional cycle is not active and open.", 409);
//       const master = resolveMaster(request.emp_id || request.employee_master_id);
//       if (!master || String(master.emp_status || master.status || "").trim().toLowerCase() !== "active")
//         throw new ApiError("The employee is no longer Active in Employee Master.", 409);
//       if (!inCycleLocation(requestCycle, master, locations))
//         throw new ApiError("The employee no longer belongs to the Exceptional cycle location.", 409);
//       // Annual and Exceptional cycles may coexist; resubmission stays cycle-scoped.
//       if (!(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master))))
//         throw new access.HttpError(403, "You can resubmit only employees assigned to your Tech-Ed team.");
//       const requestData = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
//       const history = (() => { try { return JSON.parse(request.history || "[]"); } catch (_) { return []; } })();
//       const reason = String(body.request_reason || request.request_reason || "").trim().slice(0, 200);
//       const justification = String(body.justification || request.justification || "").trim().slice(0, 255);
//       if (!reason || !justification) throw new ApiError("Request reason and justification are required.", 400);
//       history.push({ action: "Resubmitted", by: actor, at: now, status: "In approval" });
//       const updated = {
//         ROWID: requestId,
//         request_reason: reason,
//         justification,
//         effective_date: String(body.effective_date || request.effective_date || "").trim() || null,
//         request_status: "In approval",
//         approval_step: String(request.approval_chain || "").trim() === "GLOBAL_HR" ? "Global HR" : "Location HR",
//         request_data: jsonText({
//           ...requestData,
//           sheetStatus: String(requestData.approvalType || "").toUpperCase() === "APPRAISAL"
//             ? "Pending Appraisal Approval"
//             : "Pending HR Approval",
//         }),
//         history: jsonText(history),
//         updated_by: actorEmail.slice(0, 255),
//         updated_at: now,
//       };
//       await tables.exceptionalRequests.updateRow(updated);
//       if (String(requestData.approvalType || "").toUpperCase() === "APPRAISAL") {
//         const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
//         const employeeMasterId = String(master.ROWID || master.rowid || referenceId(request.employee_master_id));
//         const appraisal = appraisalRows.find((row) =>
//           referenceId(row.appraisal_cycle_id) === String(requestCycle.sourceRowId || requestCycle.id) &&
//           referenceId(row.employee_id) === employeeMasterId
//         );
//         if (appraisal) await tables.exceptionalAppraisalSheet.updateRow({
//           ROWID: appraisal.ROWID || appraisal.rowid,
//           appraisal_status: "Pending Approval",
//           updated_by: String(actor).slice(0, 50),
//         });
//       }
//       try {
//         await writeAudit(tables.audit, {
//           actor,
//           source: "Exceptional Request",
//           cycle: requestCycle,
//           action: "Exceptional request resubmitted",
//           details: { requestId, approvalStep: updated.approval_step },
//           empId: request.emp_id,
//           employeeName: master.emp_name || master.name || "",
//           oldValue: "Sent back",
//           newValue: "In approval",
//         });
//       } catch (auditError) {
//         console.warn("[Exceptional] Resubmission audit write failed:", auditError?.message || auditError);
//       }
//       return sendJson(res, 200, { success: true, data: { ...request, ...updated, employee_name: master.emp_name || master.name || "" } });
//     }

//     if (action === "create") {
//       if (!isTechEd || isGlobalHr || isLocationHr)
//         throw new access.HttpError(403, "Only Tech-Ed can submit an Exceptional employee request.");
//       if (!isActiveExceptional(cycle))
//         throw new ApiError("Select an active, open Exceptional cycle.", 409);
//       const ids = Array.isArray(body.employeeIds) ? body.employeeIds : [body.empId || body.emp_id];
//       const uniqueIds = [...new Set(ids.map((value) => String(value || "").trim()).filter(Boolean))];
//       if (!uniqueIds.length) throw new ApiError("Select at least one Employee Master employee.", 400);
//       if (!String(body.request_reason || "").trim())
//         throw new ApiError("Request reason is required.", 400);
//       if (!String(body.justification || "").trim())
//         throw new ApiError("Justification is required.", 400);

//       // Location HR assignment uses the same live table/columns as accessCore.
//       let assignmentRows = [];
//       try {
//         assignmentRows = await getAllRows(tables.locationHrDetails);
//       } catch (assignmentError) {
//         console.error("[Exceptional] Could not verify Location HR assignments:", assignmentError?.message || assignmentError);
//         throw new ApiError("Unable to verify the Location HR assignment right now. The request was not submitted; please retry.", 503);
//       }
//       const cycleAliases = locationAliases(cycle.location, locations);
//       const matchingAssignments = assignmentRows
//         .filter((row) => {
//           const assigned = lookupReferenceValues(row.assigned_location || row.location);
//           return assigned.some((value) => [...locationAliases(value, locations)].some((key) => cycleAliases.has(key)));
//         })
//         .sort((left, right) => Number(right.ROWID || right.rowid || 0) - Number(left.ROWID || left.rowid || 0));
//       // Resolve the newest valid active Location HR assignment. A stale/inactive
//       // assignment must never silently route an approval to Global HR.
//       const assignment = matchingAssignments.find((row) => {
//         const refs = lookupReferenceValues(row.employee_id);
//         return masters.some((hrMaster) =>
//           refs.some((ref) => [hrMaster.ROWID, hrMaster.rowid, hrMaster.emp_id, hrMaster.employee_id]
//             .some((value) => String(value || "").trim() === ref)) &&
//           String(hrMaster.emp_status || hrMaster.status || "").trim().toLowerCase() === "active"
//         );
//       });
//       if (matchingAssignments.length && !assignment) {
//         throw new ApiError("A Location HR is assigned to this location, but the assigned person is not Active or cannot be matched to Employee Master. Ask Global HR to correct the assignment.", 409);
//       }
//       let approvalChain = "GLOBAL_HR";
//       let approvalStep = "Global HR";
//       if (assignment) {
//         const refs = lookupReferenceValues(assignment.employee_id);
//         const hrMaster = masters.find((row) =>
//           refs.some((ref) => [row.ROWID, row.rowid, row.emp_id, row.employee_id].some((value) => String(value || "").trim() === ref)) &&
//           String(row.emp_status || row.status || "").trim().toLowerCase() === "active"
//         );
//         approvalChain = String(hrMaster.emp_id || hrMaster.ROWID || hrMaster.rowid || "").trim();
//         approvalStep = "Location HR";
//       }

//       // Prevent re-requesting employees already present in this Exceptional cycle's
//       // Eligibility List or Appraisal Sheet, including rows created before this request workflow.
//       const [cycleSheetRows, cycleEligibilityRows] = await Promise.all([
//         getAllRows(tables.employees),
//         getAllRows(tables.eligibility),
//       ]);
//       const masterByRowId = new Map(masters.map((row) => [String(row.ROWID || row.rowid || ""), row]));
//       const alreadyOnEligibility = (empId, masterId) => cycleEligibilityRows.some((row) =>
//         referenceId(row.appraisal_cycle_id || row.cycle_id) === String(cycle.id) &&
//         (
//           String(row.emp_id || row.emp_ID || row.employee_id || "").trim().toLowerCase() === empId.toLowerCase() ||
//           lookupReferenceValues(row.employee_master_id).includes(String(masterId))
//         )
//       );
//       const alreadyOnSheet = (empId, masterId) => cycleSheetRows.some((row) =>
//         sheetBelongsToCycle(row, cycle) &&
//         (
//           String(sheetEmployeeMaster(row, masterByEmp, masterByRowId)?.ROWID || sheetEmployeeMaster(row, masterByEmp, masterByRowId)?.rowid || "") === String(masterId) ||
//           sheetFieldValues(row, "emp_id", "emp_ID", "employee_id", "emp_code").some((value) => String(value).trim().toLowerCase() === empId.toLowerCase())
//         )
//       );

//       // Validate the whole selection before inserting any requests, so a bad
//       // employee cannot leave a partially submitted multi-select batch.
//       const validated = [];
//       for (const empId of uniqueIds) {
//         const master = masterByEmp.get(empId.toLowerCase()) || resolveMaster(empId);
//         if (!master) throw new ApiError("Employee " + empId + " was not found in Employee Master.", 404);
//         if (String(master.emp_status || master.status || "").trim().toLowerCase() !== "active")
//           throw new ApiError(empId + " is not Active in Employee Master.", 409);
//         if (!inCycleLocation(cycle, master, locations))
//           throw new ApiError(empId + " does not belong to " + cycle.location + ".", 409);
//         // Annual and Exceptional cycles may coexist for the same location.
//         // Exceptional eligibility remains isolated by its own appraisal_cycle_id.
//         const otherOpenExceptional = requests.find((row) => {
//           if (referenceId(row.appraisal_cycle_id) === String(cycle.id)) return false;
//           if (String(row.emp_id || "").trim().toLowerCase() !== empId.toLowerCase()) return false;
//           if (["rejected", "withdrawn", "cancelled"].includes(String(row.request_status || "").toLowerCase())) return false;
//           const otherCycle = cycles.find((item) => item.id === referenceId(row.appraisal_cycle_id));
//           return isActiveExceptional(otherCycle);
//         });
//         if (otherOpenExceptional)
//           throw new ApiError(empId + " already has an open request in another Exceptional cycle.", 409);
//         if (!(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master))))
//           throw new access.HttpError(403, "You can request only employees assigned to your Tech-Ed team.");
//         const masterId = master.ROWID ?? master.rowid ?? "";
//         if (!masterId) throw new ApiError("Employee " + empId + " has no valid Employee Master ROWID.", 409);
//         if (alreadyOnEligibility(empId, masterId) || alreadyOnSheet(empId, masterId))
//           throw new ApiError(empId + " is already present in this Exceptional cycle's Eligibility List or Appraisal Sheet.", 409);
//         const duplicate = requests.find((row) =>
//           referenceId(row.appraisal_cycle_id) === String(cycle.id) &&
//           (lookupReferenceValues(row.employee_master_id).includes(String(masterId)) || String(row.emp_id || "").toLowerCase() === empId.toLowerCase()) &&
//           !["rejected", "withdrawn", "cancelled"].includes(String(row.request_status || "").toLowerCase())
//         );
//         if (duplicate) throw new ApiError(empId + " already has a request in this Exceptional cycle.", 409);
//         validated.push({ empId, master, masterId });
//       }

//       const created = [];
//       for (const { empId, master, masterId } of validated) {
//         const payload = {
//           appraisal_cycle_id: cycle.sourceRowId || cycle.id,
//           employee_master_id: masterId,
//           emp_id: String(master.emp_id || empId).trim(),
//           request_type: String(body.request_type || "Exceptional Appraisal").trim().slice(0, 100),
//           request_reason: String(body.request_reason).trim().slice(0, 200),
//           effective_date: String(body.effective_date || "").trim() || null,
//           justification: String(body.justification).trim().slice(0, 255),
//           request_status: "In approval",
//           approval_step: approvalStep,
//           approval_chain: approvalChain,
//           request_data: jsonText({ employeeName: master.emp_name || master.name || "", designation: master.designation || "", location: cycle.location, techEdEmpId: actorId, techEdEmail: actorEmail, techEdName: actor, sheetStatus: "Pending HR Approval" }),
//           history: jsonText([{ action: "Submitted", by: actor, at: now, status: "In approval" }]),
//           created_by: actorEmail.slice(0, 255),
//           updated_by: actorEmail.slice(0, 255),
//           created_at: now,
//           updated_at: now,
//         };
//         const saved = await tables.exceptionalRequests.insertRow(payload);
//         created.push({ ...payload, ROWID: saved?.ROWID || saved?.rowid || "", employee_name: master.emp_name || master.name || "" });
//         try {
//           await writeAudit(tables.audit, {
//             actor,
//             source: "Exceptional Request",
//             cycle,
//             action: "Exceptional request submitted",
//             details: { requestId: saved?.ROWID || saved?.rowid || "", approvalStep, approvalChain, requestReason: payload.request_reason },
//             empId: payload.emp_id,
//             employeeName: master.emp_name || master.name || "",
//             oldValue: "Not requested",
//             newValue: "In approval",
//           });
//         } catch (auditError) {
//           console.warn("[Exceptional] Submission audit write failed:", auditError?.message || auditError);
//         }
//       }
//       return sendJson(res, 201, { success: true, data: created });
//     }

//     if (["approve", "reject", "send_back"].includes(action)) {
//       if (!isGlobalHr && !isLocationHr)
//         throw new access.HttpError(403, "Only the assigned Location HR or Global HR can review Exceptional requests.");
//       const requestId = String(body.requestId || body.id || "").trim();
//       const request = requests.find((row) => rowId(row) === requestId);
//       if (!request) throw new ApiError("Exceptional request was not found.", 404);
//       if (String(request.request_status || "").toLowerCase() !== "in approval")
//         throw new ApiError("Only requests In approval can be reviewed.", 409);
//       const requestCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
//       if (!isActiveExceptional(requestCycle))
//         throw new ApiError("The linked Exceptional cycle is not active and open.", 409);
//       if (isGlobalHr && String(request.approval_chain || "").trim() !== "GLOBAL_HR")
//         throw new access.HttpError(403, "This request is assigned to the Location HR for its location.");
//       if (isLocationHr && !isGlobalHr) {
//         const assigned = String(a?.assignedLocation || a?.scope?.location || identity.location || "").trim();
//         const aliases = locationAliases(assigned, locations);
//         const targetAliases = locationAliases(requestCycle.location, locations);
//         if (![...aliases].some((alias) => targetAliases.has(alias)))
//           throw new access.HttpError(403, "You can review only requests for your assigned location.");
//         const designated = String(request.approval_chain || "").trim();
//         if (designated.toUpperCase() !== "GLOBAL_HR" && !actorApprovalKeys.has(designated.toLowerCase()))
//           throw new access.HttpError(403, "This request is assigned to a different Location HR.");
//       }
//       if (String(request.approval_chain || "") === "GLOBAL_HR" && !isGlobalHr)
//         throw new access.HttpError(403, "This request is assigned to Global HR.");
//       const master = resolveMaster(request.emp_id || request.employee_master_id);
//       const reviewRemarks = String(body.remarks || "").trim().slice(0, 255);
//       if (action !== "approve" && !reviewRemarks) {
//         throw new ApiError(action === "send_back" ? "A reason is required when sending a request back to Tech-Ed." : "A rejection reason is required.", 400);
//       }
//       const data = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
//       const isAppraisalApproval = String(data.approvalType || "").toUpperCase() === "APPRAISAL";
//       if (action === "approve") {
//         if (!master || String(master.emp_status || master.status || "").trim().toLowerCase() !== "active")
//           throw new ApiError("The employee is no longer Active in Employee Master. The request cannot be approved.", 409);
//         if (!isAppraisalApproval) {
//           // Initial Exceptional employee request approval adds cycle-specific eligibility.
//           await saveEligibilityRow(tables, {
//             cycleId: referenceId(request.appraisal_cycle_id),
//             empId: request.emp_id,
//             eligible_status: "Eligible",
//             source: "Manual",
//             reason: "Exceptional request approved",
//           }, actor);
//         }
//       }
//       const nextStatus = action === "approve" ? "Approved" : action === "reject" ? "Rejected" : "Sent back";
//       const history = parseJson(request.history);
//       history.push({ action: action === "send_back" ? "Sent back" : action[0].toUpperCase() + action.slice(1), by: actor, at: now, status: nextStatus, remarks: reviewRemarks });
//       if (isAppraisalApproval) {
//         data.sheetStatus = action === "approve" ? "Approved" : action === "send_back" ? "Tech-Ed action required" : "Rejected";
//         const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
//         const employeeMasterId = String(master?.ROWID || master?.rowid || referenceId(request.employee_master_id) || "");
//         const appraisal = appraisalRows.find((row) =>
//           referenceId(row.appraisal_cycle_id) === String(requestCycle.sourceRowId || requestCycle.id) &&
//           referenceId(row.employee_id) === employeeMasterId
//         );
//         if (appraisal) {
//           await tables.exceptionalAppraisalSheet.updateRow({
//             ROWID: appraisal.ROWID || appraisal.rowid,
//             appraisal_status: action === "approve" ? "Approved" : action === "send_back" ? "Sent back" : "Rejected",
//             updated_by: String(actor).slice(0, 50),
//           });
//         }
//       } else if (action === "approve") data.sheetStatus = "Pending Generate Delegation";
//       else if (action === "send_back") data.sheetStatus = "Tech-Ed action required";
//       else data.sheetStatus = "Rejected";
//       const updated = {
//         ROWID: requestId,
//         request_status: nextStatus,
//         approval_step: action === "send_back" ? "Tech-Ed action required" : "Completed",
//         request_data: jsonText(data),
//         history: jsonText(history),
//         updated_by: actorEmail.slice(0, 255),
//         updated_at: now,
//       };
//       await tables.exceptionalRequests.updateRow(updated);
//       try {
//         await writeAudit(tables.audit, {
//           actor,
//           source: "Exceptional Request",
//           cycle: requestCycle,
//           action: "Exceptional request " + action.replace("_", " "),
//           details: { requestId, approvalStep: updated.approval_step, remarks: String(body.remarks || "").trim() },
//           empId: request.emp_id,
//           employeeName: master?.emp_name || master?.name || "",
//           oldValue: "In approval",
//           newValue: nextStatus,
//         });
//       } catch (auditError) {
//         console.warn("[Exceptional] Approval audit write failed:", auditError?.message || auditError);
//       }
//       return sendJson(res, 200, { success: true, data: { ...request, ...updated, employee_name: master?.emp_name || master?.name || "" } });
//     }

//     throw new ApiError("Unknown Exceptional request action.", 400);
//   }

//   if (resource === "mynotes") {
//     return handleMyNotes(req, res, identity, tables);
//   }

//   if (resource === "dashsettings") {
//     return handleDashSettings(req, res, identity, tables);
//   }

//   if (resource === "errors") {
//     return handleErrors(req, res, identity, tables, query);
//   }

//   if (resource === "bulkstate") {
//     return handleBulkState(req, res, identity, tables);
//   }

//   if (resource === "schema" && req.method === "GET") {
//     const schema = await getProjectSchema(adminApp);
//     return sendJson(res, 200, { success: true, data: schema });
//   }

//   if (resource === "cycles" && req.method === "GET") {
//     const cycleRows = await getAllRows(tables.cycles);
//     const locationRowsForCycles =
//       a?.role === "locationHr" ? await getAllRows(tables.locations) : [];
//     const assignedLocationKey = normalizedLocationValue(
//       query.location || a?.scope?.location || "",
//     );
//     const cycles = cycleRows
//       .map(normalizeCycle)
//       .filter(
//         (item) =>
//           a?.role !== "locationHr" ||
//           (assignedLocationKey &&
//             locationAliases(item.location, locationRowsForCycles).has(
//               assignedLocationKey,
//             )),
//       );
//     if (String(query.payrollReadiness || "") === "1") {
//       const locationRows = await getAllRows(tables.locations);
//       const requestedLocation = String(query.location || "")
//         .trim()
//         .toLowerCase();
//       const requestedCycleType = String(query.cycleType || "")
//         .trim()
//         .toLowerCase();
//       const allLocationsSelected =
//         !requestedLocation ||
//         ["all", "all locations"].includes(requestedLocation);
//       const candidates = cycles.filter(
//         (item) =>
//           ["upcoming", "active"].includes(
//             String(item.status || "")
//               .trim()
//               .toLowerCase(),
//           ) &&
//           !item.archived &&
//           !item.hidden &&
//           (!requestedCycleType ||
//             String(item.type || cycleTypeOf(item.name)).trim().toLowerCase() ===
//               requestedCycleType) &&
//           (allLocationsSelected
//             ? !cycleLocationKey(item)
//             : locationAliases(item.location, locationRows).has(
//                 requestedLocation,
//               )),
//       );
//       const target =
//         candidates.find(
//           (item) => String(item.status).toLowerCase() === "active",
//         ) ||
//         candidates.find(
//           (item) => String(item.status).toLowerCase() === "upcoming",
//         );
//       if (target && cycleProcessOf(target) === "Annual") {
//         try {
//           await validatePayrollBeforeEligibility(
//             tables,
//             target,
//             cleanCriteria({}),
//           );
//         } catch (error) {
//           if (error?.code !== "ELIGIBILITY_PAYROLL_MISSING") throw error;
//           target.payrollError = error.message;
//         }
//       }
//     }
//     return sendJson(res, 200, { success: true, data: cycles });
//   }

//   // Has the Appraisal Sheet been generated for this cycle? One COUNT query on
//   // the cycle's rows; the sheet itself is never read. The Appraisal Cycle
//   // Master uses it so "Generate" stays done after a page reload.
//   if (resource === "sheet-status" && req.method === "GET") {
//     const cycleId = String(query.cycleId || query.cycle_id || "").trim();
//     if (!cycleId) throw new ApiError("Appraisal cycle ID is required.", 400);
//     if (a?.role === "locationHr") {
//       const [cycleRows, locationRows] = await Promise.all([
//         getAllRows(tables.cycles),
//         getAllRows(tables.locations),
//       ]);
//       const selected = cycleRows
//         .map(normalizeCycle)
//         .find((item) => item.id === cycleId);
//       const assignedAliases = locationAliases(
//         a.scope?.location || "",
//         locationRows,
//       );
//       const cycleAliases = selected
//         ? locationAliases(selected.location || "", locationRows)
//         : new Set();
//       if (
//         !selected ||
//         ![...assignedAliases].some((alias) => cycleAliases.has(alias))
//       )
//         throw new access.HttpError(
//           403,
//           "You can view Appraisal Sheet status only for your assigned location.",
//         );
//     }
//     let rows = null;
//     let reason = "";
//     if (tables.zcql) {
//       const safe = cycleId.replace(/[^A-Za-z0-9_-]/g, "");
//       // cycle_id is a lookup (bigint) column on some projects and text on
//       // others, so try the number form first, then the quoted form.
//       const wheres = /^\d+$/.test(safe)
//         ? [safe, "'" + safe + "'"]
//         : ["'" + safe + "'"];
//       for (const where of wheres) {
//         try {
//           const result = await fastReadQuery(
//             tables.zcql,
//             "SELECT COUNT(ROWID) FROM Appraisal_Sheet WHERE cycle_id = " +
//               where,
//             "Appraisal_Sheet generated count",
//           );
//           const cell = Object.values(
//             Object.values(
//               (Array.isArray(result) ? result[0] : null) || {},
//             )[0] || {},
//           )[0];
//           if (Number.isFinite(Number(cell))) {
//             rows = Number(cell);
//             if (rows > 0) break;
//           }
//         } catch (error) {
//           reason = String((error && error.message) || error).slice(0, 200);
//           console.warn("sheet-status count failed:", reason);
//         }
//       }
//     } else {
//       reason = "ZCQL unavailable";
//     }
//     return sendJson(res, 200, {
//       success: true,
//       data: {
//         cycleId,
//         generated: rows === null ? null : rows > 0,
//         rows,
//         reason,
//       },
//     });
//   }

//   if (resource === "eligibility" && req.method === "GET") {
//     const queryCycleId = String(query.cycleId || query.cycle_id || "").trim();
//     const queryCycleType = String(query.cycleType || query.cycle_type || "")
//       .trim()
//       .toLowerCase();
//     // Location HR must always resolve Eligibility against its assigned location,
//     // regardless of a stale/global location value sent by the client.
//     const requestedLocation = String(
//       a?.role === "locationHr" ? a.scope?.location || "" : query.location || "",
//     )
//       .trim()
//       .toLowerCase();
//     const allLocationsSelected =
//       !requestedLocation ||
//       ["all", "all locations"].includes(requestedLocation);
//     const [cycleRows, locationRows] = await Promise.all([
//       getAllRows(tables.cycles),
//       getAllRows(tables.locations),
//     ]);
//     const cycles = cycleRows.map(normalizeCycle);
//     // The header can supply either a Location Master name or code, while older
//     // cycles may have stored the other representation. Resolve both through
//     // Location Master before selecting the cycle; a raw string comparison can
//     // otherwise return an empty/wrong Eligibility List for the same location.
//     const requestedLocationAliases = allLocationsSelected
//       ? new Set()
//       : locationAliases(requestedLocation, locationRows);
//     const cycleMatchesRequestedLocation = (item) => {
//       if (allLocationsSelected) return !cycleLocationKey(item);
//       const cycleAliases = locationAliases(item.location, locationRows);
//       return [...requestedLocationAliases].some((value) =>
//         cycleAliases.has(value),
//       );
//     };
//     const isAvailableCycle = (item) =>
//       ["active", "closed"].includes(
//         String(item.status || "")
//           .trim()
//           .toLowerCase(),
//       ) &&
//       ![true, 1, "true", "1", "yes"].includes(
//         typeof item.archived === "string"
//           ? item.archived.trim().toLowerCase()
//           : item.archived,
//       ) &&
//       ![true, 1, "true", "1", "yes"].includes(
//         typeof item.hidden === "string"
//           ? item.hidden.trim().toLowerCase()
//           : item.hidden,
//       );
//     const isAvailableActiveCycle = (item) =>
//       String(item.status || "")
//         .trim()
//         .toLowerCase() === "active" && isAvailableCycle(item);
//     const latestClosed = (items) =>
//       items
//         .filter(
//           (item) =>
//             String(item.status || "")
//               .trim()
//               .toLowerCase() === "closed" && isAvailableCycle(item),
//         )
//         .sort((a, b) =>
//           String(
//             b.end || b.end_date || b.effective_date || b.start_date || "",
//           ).localeCompare(
//             String(
//               a.end || a.end_date || a.effective_date || a.start_date || "",
//             ),
//           ),
//         )[0] || null;
//     const matchesRequestedLocation = cycleMatchesRequestedLocation;
//     // A supplied cycle ID is authoritative. All Locations selects its own
//     // Active global cycle; it is not a roll-up of the location-specific cycles.
//     const typedCycles = queryCycleType
//       ? cycles.filter(
//           (item) =>
//             cycleProcessOf(item).trim().toLowerCase() === queryCycleType,
//         )
//       : cycles;
//     let targetCycles = [];
//     if (queryCycleId) {
//       const exact = cycles.find(
//         (item) => item.id === queryCycleId && isAvailableCycle(item),
//       );
//       if (exact) targetCycles = [exact];
//     } else {
//       const active = typedCycles.find(
//         (item) =>
//           isAvailableActiveCycle(item) && matchesRequestedLocation(item),
//       );
//       const closed = latestClosed(typedCycles.filter(matchesRequestedLocation));
//       const exact = active || closed;
//       if (exact) targetCycles = [exact];
//     }
//     const cycle = targetCycles[0] || null;
//     // A supplied cycle ID is authoritative for ordinary users, but Location HR
//     // must never read another location's Eligibility List through a stale cycle selection.
//     if (
//       a?.role === "locationHr" &&
//       cycle &&
//       !cycleMatchesRequestedLocation(cycle)
//     ) {
//       throw new access.HttpError(
//         403,
//         "You can access Eligibility List only for your assigned location.",
//       );
//     }
//     // If activation was correctly blocked, HR may still open the Eligibility
//     // step from the Upcoming cycle. Surface the same payroll prerequisite
//     // instead of returning an apparently empty/healthy list.
//     if (!cycle) {
//       const upcoming = typedCycles.find(
//         (item) =>
//           String(item.status || "")
//             .trim()
//             .toLowerCase() === "upcoming" &&
//           !item.archived &&
//           !item.hidden &&
//           (queryCycleId
//             ? item.id === queryCycleId
//             : cycleMatchesRequestedLocation(item)),
//       );
//       if (upcoming && cycleProcessOf(upcoming) === "Annual") {
//         await validatePayrollBeforeEligibility(
//           tables,
//           upcoming,
//           cleanCriteria({}),
//         );
//       }
//     }
//     if (
//       ["1", "true"].includes(
//         String(query.count || "")
//           .trim()
//           .toLowerCase(),
//       )
//     ) {
//       if (!targetCycles.length) {
//         return sendJson(res, 200, {
//           success: true,
//           data: { cycleId: "", total: 0, criteriaApplied: false },
//         });
//       }
//       const allEligibility = await getAllRows(tables.eligibility);
//       const counts = await Promise.all(
//         targetCycles.map(async (item) => {
//           const cycleRows = allEligibility.filter(
//             (row) => String(row.appraisal_cycle_id || "") === String(item.id),
//           );
//           return {
//             cycleId: item.id,
//             total: cycleRows.length,
//             criteriaApplied: await eligibilityCriteriaWasApplied(
//               tables,
//               item.id,
//               cycleRows,
//             ),
//           };
//         }),
//       );
//       return sendJson(res, 200, {
//         success: true,
//         data: {
//           cycleId: cycle ? cycle.id : "",
//           total: counts.reduce((sum, item) => sum + item.total, 0),
//           criteriaApplied:
//             counts.length > 0 && counts.every((item) => item.criteriaApplied),
//           cycles: counts,
//         },
//       });
//     }
//     if (!targetCycles.length) {
//       return sendJson(res, 200, {
//         success: true,
//         data: [],
//         meta: {
//           cycleId: "",
//           cycleName: "",
//           message:
//             "No available appraisal cycle is available for the selected location.",
//         },
//       });
//     }
//     let records = [];
//     let masterRecords = [];
//     let criteriaApplied = false;
//     const criteriaMeta = await readEligibilityCriteriaMeta(tables, cycle).catch(
//       () => ({ criteria: null }),
//     );
//     // Opening the Eligibility List is itself a guarded entry point: don't
//     // display an empty list as if it were ready when payroll is missing.
//     if (
//       String(cycle.status || "").toLowerCase() === "active" &&
//       cycleProcessOf(cycle) !== "Exceptional" &&
//       !cycle.archived &&
//       !(await eligibilityCriteriaWasApplied(
//         tables,
//         cycle.id,
//         await getAllRows(tables.eligibility),
//       ))
//     ) {
//       await validatePayrollBeforeEligibility(
//         tables,
//         cycle,
//         cleanCriteria(criteriaMeta.criteria || {}),
//       );
//     }
//     const single = await getEligibilityRows(tables, cycle, actor);
//     records = single.records;
//     masterRecords = single.masterRecords;
//     criteriaApplied = Boolean(single.criteriaApplied);

//     return sendJson(
//       res,
//       200,
//       {
//         success: true,
//         data: {
//           records,
//           masterRecords,
//           meta: {
//             cycleId: cycle ? cycle.id : "",
//             cycleName: cycle ? cycle.name : "",
//             type: cycle ? cycleProcessOf(cycle) : "",
//             total: records.length,
//             criteriaApplied,
//             criteria: criteriaMeta.criteria,
//             criteriaHistory: criteriaMeta.criteriaHistory || [],
//             cycles: targetCycles.map((item) => ({
//               cycleId: item.id,
//               cycleName: item.name,
//               location: item.location || "",
//             })),
//             readOnlyAggregate: false,
//           },
//         },
//       },
//       req,
//     );
//   }

//   if (resource === "eligibility" && req.method === "POST") {
//     const body = await readBody(req);
//     if (a && a.role === "locationHr") {
//       const assigned = String(
//         a.assignedLocation || a.scope?.location || "",
//       ).trim();
//       const requested = String(body.location || "").trim();
//       if (
//         !assigned ||
//         (requested &&
//           !locationAliases(requested, await getAllRows(tables.locations)).has(
//             normalizedLocationValue(assigned),
//           ))
//       )
//         throw new access.HttpError(
//           403,
//           "You can update Eligibility only for your assigned location.",
//         );
//       const cycleId = String(
//         body.cycleId ||
//           body.cycle_id ||
//           body.appraisal_cycle_id ||
//           (Array.isArray(body.records) &&
//             body.records[0] &&
//             (body.records[0].appraisal_cycle_id || body.records[0].cycle_id)) ||
//           "",
//       ).trim();
//       if (!cycleId)
//         throw new access.HttpError(400, "Appraisal cycle ID is required.");
//       const [cycleRows, locationRows] = await Promise.all([
//         getAllRows(tables.cycles),
//         getAllRows(tables.locations),
//       ]);
//       const selectedCycle = cycleRows
//         .map(normalizeCycle)
//         .find((item) => item.id === cycleId);
//       const assignedAliases = locationAliases(assigned, locationRows);
//       const cycleAliases = selectedCycle
//         ? locationAliases(selectedCycle.location || "", locationRows)
//         : new Set();
//       if (
//         !selectedCycle ||
//         ![...assignedAliases].some((alias) => cycleAliases.has(alias))
//       )
//         throw new access.HttpError(
//           403,
//           "You can update Eligibility only for a cycle in your assigned location.",
//         );
//       const touched = (Array.isArray(body.records) ? body.records : [body])
//         .map((row) =>
//           String(row?.emp_id || row?.empId || row?.employee_id || "").trim(),
//         )
//         .filter(Boolean);
//       const outside = touched.filter((id) => !access.inScope(a, id));
//       if (outside.length)
//         throw new access.HttpError(
//           403,
//           "You cannot update employees outside your assigned location: " +
//             outside.join(", ") +
//             ".",
//         );
//     }
//     // Access -> Fields -> Eligibility List: every change here changes Eligibility; a reason
//     // also needs the Reason field.
//     {
//       const withReason = (item) =>
//         Boolean(
//           item &&
//           (item.reason ||
//             item.eligibility_reason ||
//             item.eligibleReason ||
//             item.eligible_reason),
//         );
//       const labels = ["Eligibility"];
//       if (
//         withReason(body) ||
//         (Array.isArray(body.records) && body.records.some(withReason))
//       )
//         labels.push("Reason");
//       access.guard(a, () => access.requireEditFields(a, "eligibility", labels));
//     }
//     if (
//       String(body.action || "")
//         .trim()
//         .toLowerCase() === "reset-criteria"
//     ) {
//       const cycleId = String(
//         body.cycleId || body.appraisal_cycle_id || "",
//       ).trim();
//       if (!cycleId) throw new ApiError("Appraisal cycle is required.", 400);
//       const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
//       const cycle = cycles.find((item) => item.id === cycleId);
//       if (!cycle)
//         throw new ApiError("The selected appraisal cycle was not found.", 404);
//       if (
//         String(cycle.status || "")
//           .trim()
//           .toLowerCase() !== "active" ||
//         cycle.archived ||
//         cycle.hidden
//       ) {
//         throw new ApiError(
//           "Eligibility can be regenerated only for the Active appraisal cycle.",
//           409,
//         );
//       }
//       const eligibilityRows = await getAllRows(tables.eligibility);
//       const cycleRows = eligibilityRows.filter(
//         (row) => String(row.appraisal_cycle_id || "") === cycleId,
//       );
//       const removed = await deleteEligibilityRowsById(
//         tables,
//         cycleRows.map(rowId),
//       );
//       const auditRows = await readAuditBySource(tables, "eligibility_criteria");
//       const markerRows = auditRows.filter(
//         (row) =>
//           String(row.source || "")
//             .trim()
//             .toLowerCase() === "eligibility_criteria" &&
//           String(row.batch_id || "") === cycleId,
//       );
//       for (let index = 0; index < markerRows.length; index += 100) {
//         await tables.audit.deleteRows(
//           markerRows.slice(index, index + 100).map(rowId),
//         );
//       }
//       return sendJson(res, 200, {
//         success: true,
//         data: { cycleId, removed, criteriaApplied: false },
//       });
//     }
//     if (
//       String(body.action || "")
//         .trim()
//         .toLowerCase() === "apply-criteria"
//     ) {
//       const result = await applyEligibilityCriteria(tables, body, actor);
//       return sendJson(res, 200, { success: true, data: result });
//     }
//     if (Array.isArray(body.records)) {
//       const result = await saveEligibilityRowsBatch(tables, body, actor);
//       return sendJson(res, 200, { success: true, data: result });
//     }
//     const saved = await saveEligibilityRow(tables, body, actor);
//     return sendJson(res, 200, { success: true, data: saved });
//   }

//   if (resource === "generate-sheet" && req.method === "POST") {
//     const body = await readBody(req);
//     const cycleId = String(body.cycleId || body.cycle_id || "").trim();
//     if (!cycleId) throw new ApiError("Appraisal cycle ID is required.", 400);
//     const [cycleRows, locationRows] = await Promise.all([
//       getAllRows(tables.cycles),
//       a?.role === "locationHr"
//         ? getAllRows(tables.locations)
//         : Promise.resolve([]),
//     ]);
//     const cycles = cycleRows.map(normalizeCycle);
//     const cycle = cycles.find((item) => item.id === cycleId);
//     if (!cycle)
//       throw new ApiError("The selected appraisal cycle was not found.", 404);
//     if (a?.role === "locationHr") {
//       const assignedAliases = locationAliases(
//         a.scope?.location || "",
//         locationRows,
//       );
//       const cycleAliases = locationAliases(cycle.location || "", locationRows);
//       if (![...assignedAliases].some((alias) => cycleAliases.has(alias)))
//         throw new access.HttpError(
//           403,
//           "You can generate Appraisal Sheet only for your assigned location.",
//         );
//     }
//     const result = await generateAppraisalSheet(
//       tables,
//       cycle,
//       actor,
//       writeDeadline,
//       {
//         reuseExistingCycleData: body.reuseExistingCycleData === true,
//         allCycles: cycles,
//       },
//     );

//     // Once the Exceptional Appraisal Sheet has been generated successfully,
//     // initialize its dedicated employee records from this cycle's generated
//     // roster. Existing Exceptional edits are never overwritten on reruns.
//     if (String(cycleProcessOf(cycle)).toLowerCase() === "exceptional") {
//       const [generatedRows, masterRows, existingExceptionalRows] = await Promise.all([
//         getAllRows(tables.employees),
//         getAllRows(tables.employeeMaster),
//         getAllRows(tables.exceptionalAppraisalSheet),
//       ]);
//       const masterByEmpId = new Map(masterRows.map((master) => [
//         String(master.emp_id || master.employee_id || "").trim().toLowerCase(),
//         master,
//       ]));
//       const existingKeys = new Set(existingExceptionalRows
//         .filter((row) => referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id))
//         .map((row) => referenceId(row.employee_id)));
//       const exceptionalColumns = await tables.exceptionalAppraisalSheet.getAllColumns();
//       const exceptionalColumnNames = new Set((exceptionalColumns || [])
//         .map((column) => String(column.column_name || "").trim()).filter(Boolean));
//       let initialized = 0;
//       for (const sheetRow of generatedRows.filter((row) => sheetBelongsToCycle(row, cycle))) {
//         const empId = String(sheetRow.emp_id || sheetRow.emp_ID || sheetRow.employee_id || "").trim();
//         const master = masterByEmpId.get(empId.toLowerCase());
//         if (!master) continue;
//         const masterId = String(master.ROWID || master.rowid || "");
//         if (!masterId || existingKeys.has(masterId)) continue;
//         const values = {
//           appraisal_cycle_id: cycle.sourceRowId || cycle.id,
//           employee_id: masterId,
//           emp_id: String(master.emp_id || empId),
//           employee_name: String(master.emp_name || master.employee_name || master.name || sheetRow.name || ""),
//           designation: String(sheetRow.designation || master.designation || ""),
//           reason: String(sheetRow.reason || ""),
//           offer_ctc: sheetRow.offer_ctc === "" || sheetRow.offer_ctc == null ? null : Number(sheetRow.offer_ctc),
//           hike_amount: Number(sheetRow.hike_amount || sheetRow.hikeAmount || 0),
//           hike_percentage: Number(sheetRow.hike_percentage || sheetRow.hike_pct || sheetRow.hikePct || 0),
//           effective_date: sheetRow.effective_date || null,
//           new_base_salary: Number(sheetRow.new_base_salary || sheetRow.new_base_pay || sheetRow.newBaseSalary || sheetRow.newBasePay || 0),
//           target_pb_next_year: Number(sheetRow.target_pb_next_year || sheetRow.targetPBNextYear || 0),
//           new_title: String(sheetRow.new_title || sheetRow.newTitle || ""),
//           appraisal_status: "Draft",
//           created_by: String(actor).slice(0, 50),
//           updated_by: String(actor).slice(0, 50),
//         };
//         const payload = Object.fromEntries(Object.entries(values)
//           .filter(([key, value]) => exceptionalColumnNames.has(key) && value !== undefined && value !== null));
//         await tables.exceptionalAppraisalSheet.insertRow(payload);
//         existingKeys.add(masterId);
//         initialized += 1;
//       }
//       result.exceptionalInitialized = initialized;
//     }
//     return sendJson(res, 200, { success: true, data: result });
//   }

//   if (resource === "locations" && req.method === "GET") {
//     const rows = await getAllRows(tables.locations);
//     let locationRows = rows;
//     if (a?.role === "locationHr") {
//       const assignedAliases = locationAliases(a.scope?.location || "", rows);
//       locationRows = rows.filter((row) => {
//         const aliases = locationAliases(
//           row.location_name || row.location_code || row.ROWID || row.rowid,
//           rows,
//         );
//         return [...assignedAliases].some((alias) => aliases.has(alias));
//       });
//     }
//     const locations = locationRows
//       .map((row) => ({
//         id: String(row.ROWID || row.rowid || row.id || ""),
//         location_name: String(row.location_name || "").trim(),
//         location_code: String(row.location_code || "").trim(),
//         address: String(row.address || "").trim(),
//         currency_code: String(row.currency_code || "").trim(),
//         currency_display_format:
//           String(row.currency_display_format || "").trim() ||
//           DEFAULT_CURRENCY_FORMAT,
//         status: String(row.status || "Active").trim() || "Active",
//       }))
//       .filter((location) => location.location_code)
//       .sort((a, b) => a.location_name.localeCompare(b.location_name));
//     return sendJson(res, 200, { success: true, data: locations });
//   }

//   if (resource === "locations" && req.method === "POST") {
//     const body = await readBody(req);
//     const locationId = String(body.id || "").trim();
//     const locationName = String(body.location_name || "").trim();
//     const locationCode = String(body.location_code || "")
//       .trim()
//       .toUpperCase();
//     const address = String(body.address || "").trim();
//     const currencyCode = String(body.currency_code || "")
//       .trim()
//       .toUpperCase();
//     const displayFormat =
//       String(body.currency_display_format || "").trim() ||
//       DEFAULT_CURRENCY_FORMAT;
//     if (!CURRENCY_DISPLAY_FORMATS.includes(displayFormat)) {
//       return sendJson(res, 400, {
//         success: false,
//         message:
//           "Display Format must be one of: " +
//           CURRENCY_DISPLAY_FORMATS.join(", "),
//       });
//     }
//     if (currencyCode && !/^[A-Z]{3,10}$/.test(currencyCode)) {
//       return sendJson(res, 400, {
//         success: false,
//         message: "Currency Type is not a valid currency code.",
//       });
//     }
//     if (!locationName || !locationCode) {
//       return sendJson(res, 400, {
//         success: false,
//         message: "Location Name and Location Code are required.",
//       });
//     }
//     const rows = await getAllRows(tables.locations);
//     if (a?.role === "locationHr") {
//       if (!locationId)
//         throw new access.HttpError(
//           403,
//           "Location HR can update only its assigned Location Master record.",
//         );
//       const existingLocation = rows.find(
//         (row) => String(row.ROWID || row.rowid || row.id || "") === locationId,
//       );
//       const assignedAliases = locationAliases(a.scope?.location || "", rows);
//       const existingAliases = existingLocation
//         ? locationAliases(
//             existingLocation.location_name ||
//               existingLocation.location_code ||
//               existingLocation.ROWID ||
//               existingLocation.rowid,
//             rows,
//           )
//         : new Set();
//       if (
//         !existingLocation ||
//         ![...assignedAliases].some((alias) => existingAliases.has(alias))
//       )
//         throw new access.HttpError(
//           403,
//           "You can update only your assigned Location Master record.",
//         );
//       if (
//         String(existingLocation.location_name || "")
//           .trim()
//           .toLowerCase() !== locationName.toLowerCase() ||
//         String(existingLocation.location_code || "")
//           .trim()
//           .toLowerCase() !== locationCode.toLowerCase()
//       )
//         throw new access.HttpError(
//           403,
//           "Location HR cannot rename or recode its assigned location.",
//         );
//     }
//     const duplicate = rows.find((row) => {
//       const rowId = String(row.ROWID || row.rowid || row.id || "");
//       if (locationId && rowId === locationId) return false;
//       return (
//         String(row.location_code || "")
//           .trim()
//           .toLowerCase() === locationCode.toLowerCase() ||
//         String(row.location_name || "")
//           .trim()
//           .toLowerCase() === locationName.toLowerCase()
//       );
//     });
//     if (duplicate)
//       return sendJson(res, 409, {
//         success: false,
//         message: "A location with this name or code already exists.",
//       });
//     const status =
//       String(body.status || "Active")
//         .trim()
//         .toLowerCase() === "inactive"
//         ? "Inactive"
//         : "Active";
//     const payload = {
//       location_name: locationName,
//       location_code: locationCode,
//       address,
//       currency_code: currencyCode,
//       currency_display_format: displayFormat,
//       status,
//     };
//     {
//       // Access -> Fields -> Location Master: only changed fields need Edit.
//       const labels = {
//         location_name: "Location Name",
//         location_code: "Location Code",
//         address: "Address",
//         currency_code: "Currency Code",
//         currency_display_format: "Display Format",
//         status: "Status",
//       };
//       const prior = locationId
//         ? rows.find(
//             (row) =>
//               String(row.ROWID || row.rowid || row.id || "") === locationId,
//           )
//         : null;
//       const changed = Object.keys(labels)
//         .filter((key) =>
//           prior
//             ? String(prior[key] ?? "").trim() !==
//                 String(payload[key] ?? "").trim() &&
//               // A row saved before the Display Format column existed counts as "Default", not as a change.
//               !(
//                 key === "currency_display_format" &&
//                 !String(prior[key] ?? "").trim() &&
//                 payload[key] === DEFAULT_CURRENCY_FORMAT
//               )
//             : String(payload[key] ?? "").trim() !== "",
//         )
//         .map((key) => labels[key]);
//       access.guard(a, () =>
//         access.requireEditFields(a, "locationMaster", changed),
//       );
//     }
//     if (locationId) {
//       const existing = rows.find(
//         (row) => String(row.ROWID || row.rowid || row.id || "") === locationId,
//       );
//       if (!existing)
//         return sendJson(res, 404, {
//           success: false,
//           message: "Location not found.",
//         });
//       await tables.locations.updateRow({ ROWID: locationId, ...payload });
//       return sendJson(res, 200, {
//         success: true,
//         data: { id: locationId, ...payload },
//       });
//     }
//     const inserted = await tables.locations.insertRow(payload);
//     return sendJson(res, 201, {
//       success: true,
//       data: {
//         id: String(inserted?.ROWID || inserted?.rowid || inserted?.id || ""),
//         ...payload,
//       },
//     });
//   }

//   if (resource === "feedback" && req.method === "GET") {
//     const teamScoped = Boolean(a && a.scope && !a.scope.all);
//     // A team-scoped login only needs its own team's rows: read just those
//     // (a few small queries) instead of the whole Feedback_And_Rating and
//     // Employee_Master tables. Any problem falls back to the full read below;
//     // the team filter that follows is applied either way.
//     let data = null;
//     if (teamScoped) {
//       data = await getScopedFeedbackData(tables, query, a.scope).catch(
//         (error) => {
//           console.warn(
//             "[payrollcycleapi] scoped feedback read failed; using the full read:",
//             (error && error.message) || error,
//           );
//           return null;
//         },
//       );
//     }
//     if (!data)
//       data = await getFeedbackData(
//         tables,
//         query,
//         Boolean(a && a.scope && a.scope.all),
//       );
//     // HR (scope.all) gets everything. Any other login (Tech ED / Comp Manager) only
//     // gets the feedback of the employees in their own team, and no upload-batch
//     // history (that belongs to the HR-only Feedback & Rating Master screen).
//     if (a && a.scope && !a.scope.all) {
//       let visibleCycles = data.cycles;
//       let visibleFeedbackRows = data.rows.filter((row) =>
//         access.inScope(a, row.id),
//       );
//       if (a.role === "locationHr") {
//         const locationRows = await getAllRows(tables.locations);
//         const assignedAliases = locationAliases(
//           a.scope?.location || "",
//           locationRows,
//         );
//         const matchesLocation = (cycle) => {
//           const location = String(cycle?.location || "").trim();
//           if (
//             !location ||
//             ["all", "all locations"].includes(location.toLowerCase())
//           )
//             return true;
//           const aliases = locationAliases(location, locationRows);
//           return [...assignedAliases].some((alias) => aliases.has(alias));
//         };
//         const cycleById = new Map(
//           (data.cycles || []).map((cycle) => [
//             String(cycle.id || cycle.cycleId || ""),
//             cycle,
//           ]),
//         );
//         const cycleByName = new Map(
//           (data.cycles || []).map((cycle) => [
//             String(cycle.name || cycle.cycleName || "")
//               .trim()
//               .toLowerCase(),
//             cycle,
//           ]),
//         );
//         visibleCycles = (data.cycles || []).filter((cycle) => {
//           const location = String(cycle?.location || "").trim();
//           return (
//             location &&
//             !["all", "all locations"].includes(location.toLowerCase()) &&
//             matchesLocation(cycle)
//           );
//         });
//         visibleFeedbackRows = visibleFeedbackRows.filter((row) => {
//           const ref = String(
//             row.cid ||
//               row.cycleId ||
//               row.appraisal_cycle_id ||
//               row.appraisal_cycle_name ||
//               row.cycle ||
//               "",
//           ).trim();
//           const cycle =
//             cycleById.get(ref) || cycleByName.get(ref.toLowerCase());
//           return Boolean(cycle && matchesLocation(cycle));
//         });
//       }
//       return sendJson(
//         res,
//         200,
//         {
//           success: true,
//           data: {
//             cycles: visibleCycles,
//             rows: visibleFeedbackRows,
//             batches: [],
//           },
//         },
//         req,
//       );
//     }
//     return sendJson(res, 200, { success: true, data }, req);
//   }

//   if (resource === "audit" && req.method === "GET") {
//     // Historical Import keeps its undo data in the audit table; it is internal.
//     const [allAuditRows, cycleRowsForAudit] = await Promise.all([
//       readTableFast(tables, "audit"),
//       readTableFast(tables, "cycles"),
//     ]);
//     const auditRows = allAuditRows.filter(
//       (row) =>
//         row.source !== "historical_import_undo" &&
//         row.source !== SHEET_ARCHIVE_SOURCE,
//     );
//     const cycles = cycleRowsForAudit.map(normalizeCycle);
//     const cycleById = new Map(cycles.map((cycle) => [cycle.id, cycle]));
//     const locationRowsForAudit =
//       a?.role === "locationHr" ? await getAllRows(tables.locations) : [];
//     const assignedAliasesForAudit =
//       a?.role === "locationHr"
//         ? locationAliases(a.scope?.location || "", locationRowsForAudit)
//         : new Set();
//     const scopedAuditRows =
//       a?.role === "locationHr"
//         ? auditRows.filter((row) => {
//             if (row.source === "cycle") {
//               const cycle = cycleById.get(String(row.batch_id || ""));
//               if (!cycle) return false;
//               const cycleAliases = locationAliases(
//                 cycle.location || "",
//                 locationRowsForAudit,
//               );
//               return [...assignedAliasesForAudit].some((alias) =>
//                 cycleAliases.has(alias),
//               );
//             }
//             return Boolean(row.emp_id && access.inScope(a, row.emp_id));
//           })
//         : auditRows;
//     const entries = scopedAuditRows
//       .map((row) => {
//         const details = auditDetails(row);
//         const cycle = cycleById.get(String(row.batch_id || ""));
//         return {
//           id: rowId(row),
//           cycleId: row.source === "cycle" ? String(row.batch_id || "") : "",
//           time: row.changed_at || row.CREATEDTIME || "",
//           user: row.changed_by || "",
//           empId: row.emp_id || "",
//           empName: row.employee_name || "",
//           cycle: details.cycleName || cycle?.name || row.appraisal_year || "",
//           field: details.action || row.field_name || "",
//           oldVal: row.old_value || "",
//           newVal: row.new_value || "",
//           details: details.message || details.details || "",
//           remarks:
//             typeof details.newRemarks === "string" ? details.newRemarks : "",
//           source: row.source || "",
//           batchId: row.batch_id || "",
//           kind: details.kind || "payroll",
//         };
//       })
//       .sort((a, b) => String(b.time).localeCompare(String(a.time)));
//     return sendJson(res, 200, { success: true, data: entries }, req);
//   }

//   if (resource === "history" && req.method === "GET") {
//     const auditRows = await getAllRows(tables.audit);
//     const batchRowsForScope =
//       a?.role === "locationHr" ? await getAllRows(tables.payroll) : [];
//     const batches = auditRows
//       .filter((row) => {
//         if (row.source !== "payroll_upload") return false;
//         if (a?.role !== "locationHr") return true;
//         const ownedRows = batchRowsForScope.filter(
//           (payrollRow) =>
//             String(payrollRow.source_batch || "") ===
//             String(row.batch_id || ""),
//         );
//         return (
//           ownedRows.length > 0 &&
//           ownedRows.every((payrollRow) =>
//             access.inScope(
//               a,
//               payrollRow.emp_id ||
//                 payrollRow.employee_id ||
//                 payrollRow.ROWID ||
//                 payrollRow.rowid,
//             ),
//           )
//         );
//       })
//       .map((row) => {
//         const details = auditDetails(row);
//         return {
//           batchId: row.batch_id || "",
//           file: details.fileName || "",
//           uploaded: row.changed_at || row.CREATEDTIME || "",
//           succeeded: Number(details.succeeded) || 0,
//           failed: Number(details.failed) || 0,
//           updated:
//             details.updated == null || !Number.isFinite(Number(details.updated))
//               ? null
//               : Number(details.updated),
//           cycle: details.cycleName || "",
//         };
//       })
//       .sort((a, b) => String(b.uploaded).localeCompare(String(a.uploaded)))
//       // A large file is committed in parts under one batch ID, each with its
//       // own audit entry: show it as one upload with the counts added up.
//       .reduce((list, entry) => {
//         const same =
//           entry.batchId && list.find((item) => item.batchId === entry.batchId);
//         if (!same) return [...list, entry];
//         same.succeeded += entry.succeeded;
//         same.failed += entry.failed;
//         if (same.updated !== null || entry.updated !== null)
//           same.updated = (same.updated || 0) + (entry.updated || 0);
//         return list;
//       }, []);
//     const undoneBatchIds = new Set(
//       auditRows
//         .filter((row) => row.source === "payroll_undo")
//         .map((row) => String(row.batch_id || "")),
//     );
//     batches.forEach((batch) => {
//       batch.undone = undoneBatchIds.has(batch.batchId);
//       batch.undoable =
//         batch.succeeded > 0 && batch.updated === 0 && !batch.undone;
//     });
//     return sendJson(res, 200, { success: true, data: batches });
//   }

//   if (resource === "payroll" && req.method === "GET") {
//     const [rows, cycles, masterRows, locationRows] = await Promise.all([
//       readTableFast(tables, "payroll"),
//       readTableFast(tables, "cycles"),
//       readTableFast(tables, "employeeMaster"),
//       getAllRows(tables.locations),
//     ]);

//     const normalizedCycles = cycles.map((row) => normalizeCycle(row));
//     const cycleByName = new Map(
//       normalizedCycles
//         .filter((cycle) => cycle.name)
//         .map((cycle) => [cycle.name.trim().toLowerCase(), cycle]),
//     );
//     const cycleById = new Map(
//       normalizedCycles
//         .filter((cycle) => cycle.id)
//         .map((cycle) => [String(cycle.id).trim(), cycle]),
//     );
//     const employeeById = new Map();
//     masterRows.forEach((row) => {
//       const businessEmpId = String(row.emp_id || "")
//         .trim()
//         .toLowerCase();
//       const masterRowId = String(row.ROWID ?? row.rowid ?? "")
//         .trim()
//         .toLowerCase();
//       if (businessEmpId) employeeById.set(businessEmpId, row);
//       if (masterRowId) employeeById.set(masterRowId, row);
//     });
//     const assignedEmpIds = techEdUser
//       ? new Set(
//           masterRows
//             .filter((employee) =>
//               employeeBelongsToCurrentUser(employee, identity.user),
//             )
//             .map((employee) =>
//               String(employee.emp_id || "")
//                 .trim()
//                 .toLowerCase(),
//             )
//             .filter(Boolean),
//         )
//       : null;

//     const visibleRows =
//       enforced || a?.role === "locationHr"
//         ? rows.filter((row) => {
//             if (a?.role !== "locationHr" && !access.inScope(a, row))
//               return false;
//             if (a?.role !== "locationHr") return true;
//             // Always scope by the employee's Employee_Master location. Cycle
//             // location alone is insufficient because All Locations cycles contain
//             // employees from every country.
//             const employeeRefs = lookupReferenceValues(row.emp_id);
//             const employee = employeeRefs
//               .map((ref) => employeeById.get(ref.toLowerCase()))
//               .find(Boolean);
//             if (!employee) return false;
//             const assignedAliases = locationAliases(
//               a.scope?.location || "",
//               locationRows,
//             );
//             const employeeAliases = locationAliases(
//               rawEmployeeLocation(employee),
//               locationRows,
//             );
//             return [...assignedAliases].some((alias) =>
//               employeeAliases.has(alias),
//             );
//           })
//         : assignedEmpIds
//           ? rows.filter((row) =>
//               assignedEmpIds.has(
//                 String(row.emp_id || "")
//                   .trim()
//                   .toLowerCase(),
//               ),
//             )
//           : rows;

//     return sendJson(
//       res,
//       200,
//       {
//         success: true,
//         data: visibleRows.map((row) => {
//           const mapped = mapPayroll(
//             row,
//             cycleByName,
//             cycleById,
//             employeeById,
//             locationRows,
//           );
//           return enforced ? stripHiddenPayrollFields(a, mapped) : mapped;
//         }),
//       },
//       req,
//     );
//   }

//   if (resource === "validate" && req.method === "POST") {
//     const body = await readBody(req);
//     if (a?.role === "locationHr") {
//       const assigned = String(a.scope?.location || "").trim();
//       if (
//         body.location &&
//         String(body.location).trim().toLowerCase() !== assigned.toLowerCase()
//       )
//         throw new access.HttpError(
//           403,
//           "You can upload payroll only for your assigned location.",
//         );
//       body.location = assigned;
//     }
//     // The table rows validateUpload passes on to commit are not sent back.
//     const {
//       masterRows: _masterRows,
//       payrollRows: _payrollRows,
//       ...result
//     } = await validateUpload(tables, body, a);
//     return sendJson(res, 200, { success: true, data: result });
//   }

//   if (resource === "commit" && req.method === "POST") {
//     const body = await readBody(req);
//     if (a?.role === "locationHr") {
//       const assigned = String(a.scope?.location || "").trim();
//       if (
//         body.location &&
//         String(body.location).trim().toLowerCase() !== assigned.toLowerCase()
//       )
//         throw new access.HttpError(
//           403,
//           "You can upload payroll only for your assigned location.",
//         );
//       body.location = assigned;
//     }
//     const result = await validateUpload(tables, body, a);
//     const batchId = String(body.batchId || "").trim();
//     // Commit is intentionally retry-safe. If the browser retries the same batch
//     // after a timeout, update/insert the same Employee + Cycle rows instead of
//     // returning 409 and making a successful upload look like it did nothing.
//     const valid = result.rows.filter((row) => row.ok);
//     const masterRows = result.masterRows;
//     const masterByEmpId = new Map(
//       masterRows.map((row) => [
//         String(row.emp_id || "")
//           .trim()
//           .toLowerCase(),
//         row,
//       ]),
//     );
//     const masterByRowId = new Map(
//       masterRows.map((row) => [
//         String(row.ROWID ?? row.rowid ?? "").trim(),
//         row,
//       ]),
//     );
//     const cycleIdByName = new Map(
//       result.rows.map((item) => [
//         String(item.cycleName || "")
//           .trim()
//           .toLowerCase(),
//         String(item.cycleId || "").trim(),
//       ]),
//     );
//     const referenceValue = (value) => {
//       if (value && typeof value === "object") {
//         return String(
//           value.ROWID ??
//             value.rowid ??
//             value.id ??
//             value.ID ??
//             value.value ??
//             value.emp_id ??
//             value.employee_id ??
//             value.cycle_name ??
//             value.appraisal_cycle_name ??
//             "",
//         ).trim();
//       }
//       return String(value ?? "").trim();
//     };
//     const canonicalEmployeeRef = (value) => {
//       const raw = referenceValue(value);
//       const master =
//         masterByRowId.get(raw) || masterByEmpId.get(raw.toLowerCase());
//       return master ? String(master.ROWID ?? master.rowid ?? "").trim() : raw;
//     };
//     const canonicalCycleRef = (value) => {
//       const raw = referenceValue(value);
//       return cycleIdByName.get(raw.toLowerCase()) || raw;
//     };
//     const existingByKey = new Map(
//       result.payrollRows.map((row) => [
//         `${canonicalEmployeeRef(row.emp_id)}|${canonicalCycleRef(row.appraisal_cycle_name)}`,
//         row,
//       ]),
//     );

//     const inserts = [];
//     const updates = [];
//     for (const item of valid) {
//       const payrollRow = item.payrollRow;
//       const master =
//         masterByEmpId.get(
//           String(item.empId || payrollRow.emp_id || "")
//             .trim()
//             .toLowerCase(),
//         ) || masterByRowId.get(String(payrollRow.emp_id).trim());
//       if (!master)
//         throw new ApiError(
//           `Employee ${item.empId || payrollRow.emp_id} was removed during validation. Re-validate the file.`,
//           409,
//         );
//       const masterRowId = String(master.ROWID ?? master.rowid ?? "").trim();
//       const cycleRowId = String(payrollRow.appraisal_cycle_name ?? "").trim();
//       const existing = existingByKey.get(`${masterRowId}|${cycleRowId}`);
//       if (existing)
//         updates.push({ item, row: { ROWID: rowId(existing), ...payrollRow } });
//       else inserts.push({ item, row: payrollRow });
//     }

//     let succeeded = 0;
//     let inserted = 0;
//     let updated = 0;
//     let notSaved = 0;
//     for (const [list, kind] of [
//       [updates, "update"],
//       [inserts, "insert"],
//     ]) {
//       const outcomes = await writeRowsInBatches(
//         tables.payroll,
//         list.map((entry) => entry.row),
//         kind,
//         writeDeadline,
//       );
//       outcomes.forEach((outcome, index) => {
//         const { item } = list[index];
//         if (outcome.ok) {
//           succeeded += 1;
//           if (kind === "insert") inserted += 1;
//           else updated += 1;
//           return;
//         }
//         if (outcome.skipped) notSaved += 1;
//         item.ok = false;
//         item.reason = outcome.skipped
//           ? NOT_SAVED_TIME_LIMIT
//           : outcome.error?.message || "Payroll row could not be saved.";
//         item.badFields = [];
//       });
//     }

//     await writeAudit(tables.audit, {
//       actor,
//       source: "payroll_upload",
//       batchId,
//       cycle: result.cycle,
//       action: "Payroll upload",
//       details: {
//         kind: "upload",
//         action: "Payroll upload",
//         message: "Payroll file upload committed.",
//         fileName: String(body.fileName || ""),
//         cycleName: result.cycle.name,
//         succeeded,
//         inserted,
//         updated,
//         failed: result.rows.filter((row) => !row.ok).length,
//       },
//     });
//     return sendJson(res, 200, {
//       success: true,
//       data: {
//         succeeded,
//         failed: result.rows.filter((row) => !row.ok).length,
//         notSaved,
//         total: result.rows.length,
//         batchId: body.batchId,
//         rows: result.rows,
//       },
//     });
//   }

//   if (resource === "import" && req.method === "POST") {
//     const body = await readBody(req);
//     if (a?.role === "locationHr") body.location = a.scope?.location || "";
//     const result = await importRows(tables, body, actor, writeDeadline, a);
//     return sendJson(res, 200, { success: true, data: result });
//   }

//   if (resource === "undo" && req.method === "POST") {
//     const body = await readBody(req);
//     const batchId = String(body.batchId || "").trim();
//     if (!batchId || batchId.length > 80) {
//       throw new ApiError("A valid upload batch ID is required.");
//     }
//     const auditRows = await getAllRows(tables.audit);
//     const upload = auditRows.find(
//       (row) =>
//         row.source === "payroll_upload" &&
//         String(row.batch_id || "") === batchId,
//     );
//     if (!upload) throw new ApiError("Upload batch not found.", 404);
//     if (
//       auditRows.some(
//         (row) =>
//           row.source === "payroll_undo" &&
//           String(row.batch_id || "") === batchId,
//       )
//     ) {
//       throw new ApiError("This upload batch has already been undone.", 409);
//     }

//     const details = auditDetails(upload);
//     const succeeded = Number(details.succeeded) || 0;
//     if (succeeded === 0 || Number(details.updated) !== 0) {
//       throw new ApiError(
//         "Only batches that inserted new payroll records can be undone. Batches that updated existing records are not reversible.",
//         409,
//       );
//     }
//     const batchRows = (await getAllRows(tables.payroll)).filter(
//       (row) => String(row.source_batch || "") === batchId,
//     );
//     if (a?.role === "locationHr") {
//       const outside = batchRows.filter(
//         (row) =>
//           !access.inScope(
//             a,
//             row.emp_id || row.employee_id || row.ROWID || row.rowid,
//           ),
//       );
//       if (outside.length)
//         throw new access.HttpError(
//           403,
//           "You can undo only payroll batches for employees in your assigned location.",
//         );
//     }
//     if (batchRows.length !== succeeded) {
//       throw new ApiError(
//         "The batch no longer owns all of its inserted payroll rows, so it cannot be safely undone.",
//         409,
//       );
//     }
//     for (let index = 0; index < batchRows.length; index += 200) {
//       await tables.payroll.deleteRows(
//         batchRows.slice(index, index + 200).map(rowId),
//       );
//     }
//     await writeAudit(tables.audit, {
//       actor,
//       source: "payroll_undo",
//       batchId,
//       cycle: { id: batchId, name: details.cycleName || "" },
//       action: "Payroll undo",
//       details: {
//         kind: "undo",
//         action: "Payroll undo",
//         message: `Undo removed ${batchRows.length} payroll rows.`,
//         batchId,
//         deleted: batchRows.length,
//       },
//     });
//     return sendJson(res, 200, {
//       success: true,
//       data: { batchId, deleted: batchRows.length },
//     });
//   }

//   if (resource.startsWith("cycles/") && req.method === "POST") {
//     if (
//       !enforced &&
//       !isHR(identity.user) &&
//       roleName(identity.user) !== "location hr"
//     ) {
//       return sendJson(res, 403, {
//         success: false,
//         message: "HR role is required to administer appraisal cycles.",
//       });
//     }
//     const [, action, id] = resource.split("/");
//     const body = await readBody(req);
//     const cycleRows = await getAllRows(tables.cycles);
//     const cycles = cycleRows.map(normalizeCycle);
//     const existing = cycles.find((cycle) => cycle.id === id);
//     if (a?.role === "locationHr") {
//       const assigned = String(a.scope?.location || "").trim();
//       if (!assigned)
//         throw new access.HttpError(
//           403,
//           "No location is assigned to your Location HR account.",
//         );
//       const locationRows = await getAllRows(tables.locations);
//       const assignedAliases = locationAliases(assigned, locationRows);
//       const sameAssignedLocation = (raw) => {
//         const candidateAliases = locationAliases(raw || "", locationRows);
//         return (
//           Boolean(raw) &&
//           [...assignedAliases].some((alias) => candidateAliases.has(alias))
//         );
//       };
//       const actionName = resource.split("/")[1] || "";
//       if (actionName === "create") {
//         if (body.location && !sameAssignedLocation(body.location))
//           throw new access.HttpError(
//             403,
//             "Location HR can create cycles only for the assigned location.",
//           );
//         body.location = assigned;
//       } else {
//         if (!existing || !sameAssignedLocation(existing.location))
//           throw new access.HttpError(
//             403,
//             "You can manage cycles only in your assigned location.",
//           );
//         if (body.location && !sameAssignedLocation(body.location))
//           throw new access.HttpError(
//             403,
//             "A Location HR cycle cannot be moved outside the assigned location.",
//           );
//       }
//     }
//     const validDate = (value) => {
//       if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
//       const date = new Date(`${value}T00:00:00.000Z`);
//       return (
//         !Number.isNaN(date.getTime()) &&
//         date.toISOString().slice(0, 10) === value
//       );
//     };
//     const now = nowLocal();
//     const columns = await cycleColumns(tables.cycles);

//     // The location the cycle is for: "All", or a Location Master location
//     // (matched by name or code, saved as its name). Undefined = not sent.
//     let requestedLocation;
//     let locationError = "";
//     if (body.location !== undefined) {
//       const raw = String(body.location ?? "").trim();
//       if (!raw) {
//         locationError = "Select the location this appraisal cycle is for.";
//       } else if (["all", "all locations"].includes(raw.toLowerCase())) {
//         requestedLocation = ALL_LOCATIONS;
//       } else {
//         const locationRows = await getAllRows(tables.locations);
//         const match = locationRows.find(
//           (row) =>
//             String(row.location_name || "")
//               .trim()
//               .toLowerCase() === raw.toLowerCase() ||
//             String(row.location_code || "")
//               .trim()
//               .toLowerCase() === raw.toLowerCase(),
//         );
//         if (!match)
//           locationError = `"${raw}" is not a location in Location Master.`;
//         else if (
//           String(match.status || "Active")
//             .trim()
//             .toLowerCase() === "inactive"
//         )
//           locationError = `${String(match.location_name).trim()} is inactive in Location Master.`;
//         else requestedLocation = String(match.location_name || "").trim();
//       }
//     }
//     if (
//       body.location !== undefined &&
//       !locationError &&
//       !columns.has("location")
//     ) {
//       locationError =
//         "Appraisal_Cycle_Master has no location column yet, so the location cannot be saved.";
//     }

//     // Cycle fields from the screen. Cycles on "No process" need only the
//     // effective date; the others need start < end (effective defaults to start).
//     const readCycleFields = (fallback = {}) => {
//       const name = String(body.name ?? fallback.name ?? "").trim();
//       const type = String(
//         body.type ?? (fallback.type || cycleTypeOf(name)),
//       ).trim();
//       const process = String(
//         body.process ??
//           (fallback.process || DEFAULT_CYCLE_PROCESS[type] || "Annual"),
//       ).trim();
//       const start = String(body.start ?? fallback.start ?? "").trim();
//       const end = String(body.end ?? fallback.end ?? "").trim();
//       const effective = String(
//         body.effective ?? (fallback.effective || start),
//       ).trim();
//       let error = "";
//       if (!name || name.length > 100)
//         error = "Provide a cycle name (up to 100 characters).";
//       else if (!CYCLE_TYPES.includes(type))
//         error = `Cycle type must be one of: ${CYCLE_TYPES.join(", ")}.`;
//       else if (!CYCLE_PROCESSES.includes(process))
//         error = "Process must be Annual, Exceptional or None.";
//       else if (process === "None") {
//         if (!validDate(effective))
//           error = "The effective date is required (YYYY-MM-DD).";
//         else if (
//           (start || end) &&
//           !(validDate(start) && validDate(end) && end > start)
//         )
//           error =
//             "If you give start and close dates, both must be valid and close must be after start.";
//       } else if (!(validDate(start) && validDate(end) && end > start))
//         error =
//           "Provide valid start and close dates; close must be after start.";
//       else if (effective && !validDate(effective))
//         error = "The effective date must be a valid date (YYYY-MM-DD).";
//       if (!error && locationError) error = locationError;
//       const location =
//         requestedLocation !== undefined
//           ? requestedLocation
//           : fallback.location || ALL_LOCATIONS;
//       return {
//         name,
//         type,
//         process,
//         start: start || null,
//         end: end || null,
//         effective: effective || start,
//         location,
//         error,
//       };
//     };
//     const optionalValues = (fields) => ({
//       cycle_type: fields.type,
//       process: fields.process,
//       effective_date: fields.effective || null,
//       location: fields.location,
//     });
//     // Until effective_date exists, a "No process" cycle keeps its effective
//     // date in start_date (the screen shows start as the effective date).
//     const storedStart = (fields) =>
//       fields.start ||
//       (!columns.has("effective_date") && fields.process === "None"
//         ? fields.effective
//         : null);
//     const appendRemark = (current, entry) =>
//       current ? `${current} | ${entry}` : entry;
//     // Active cycles are independent by location. "All" (Global) is its
//     // own cycle scope; it does not block a country-specific cycle.
//     const otherActiveCycle = (id) => {
//       const target = cycles.find((cycle) => cycle.id === id);
//       if (!target) return null;
//       const targetLocation = cycleLocationKey(target);
//       return cycles.find((cycle) => {
//         if (cycle.status !== "Active" || cycle.id === id || cycle.archived) {
//           return false;
//         }
//         // Cycles of different types (Annual, Exceptional ...) in one location
//         // may be Active together; only the same type clashes.
//         if (
//           (cycle.type || cycleTypeOf(cycle.name)) !==
//           (target.type || cycleTypeOf(target.name))
//         ) {
//           return false;
//         }
//         const otherLocation = cycleLocationKey(cycle);
//         // The existing org-wide cycle is the source/configuration cycle for
//         // its location children. Permit that parent and its matching location
//         // cycles to remain Active together; unrelated global cycles still
//         // block activation, and two cycles for the same location still clash.
//         if (!targetLocation || !otherLocation) {
//           const sameSourceCycle =
//             cycleNameWithoutLocation(target.name).trim().toLowerCase() ===
//               cycleNameWithoutLocation(cycle.name).trim().toLowerCase() &&
//             cycleYear(target) === cycleYear(cycle) &&
//             cycleTypeOf(target.name) === cycleTypeOf(cycle.name);
//           return !sameSourceCycle;
//         }
//         return otherLocation === targetLocation;
//       });
//     };

//     // Access -> Fields -> Appraisal Cycle Master: create / update need Edit on the fields they set
//     // (an update only on the ones that changed).
//     if (action === "create" || action === "update") {
//       const sent = readCycleFields(existing || {});
//       const labelled = [
//         ["Cycle Name", sent.name, existing && existing.name],
//         ["Cycle Type", sent.type, existing && existing.type],
//         ["Process", sent.process, existing && existing.process],
//         ["Start Date", sent.start, existing && existing.start],
//         ["Close Date", sent.end, existing && existing.end],
//         ["Effective Date", sent.effective, existing && existing.effective],
//       ];
//       const changed = labelled
//         .filter(([, now, before]) =>
//           existing
//             ? String(now ?? "") !== String(before ?? "")
//             : String(now ?? "") !== "",
//         )
//         .map(([label]) => label);
//       if (
//         body.remarks !== undefined &&
//         String(body.remarks || "").trim() !== ""
//       )
//         changed.push("Remarks");
//       access.guard(a, () =>
//         access.requireEditFields(a, "cycleMaster", changed),
//       );
//     }

//     if (action === "create") {
//       // The screen always sends a location; older callers that do not are All Locations.
//       const fields = readCycleFields();
//       const remarks = String(body.remarks || "").trim();
//       if (fields.error || remarks.length > 10000) {
//         return sendJson(res, 400, {
//           success: false,
//           message: fields.error || "Remarks cannot exceed 10,000 characters.",
//         });
//       }
//       // cycle_name is unique in the Data Store, cancelled cycles included.
//       const same = cycles.find(
//         (cycle) => cycle.name.toLowerCase() === fields.name.toLowerCase(),
//       );
//       if (same) {
//         return sendJson(res, 409, {
//           success: false,
//           message:
//             same.status === "Cancelled"
//               ? `"${same.name}" was used by a cancelled cycle. Choose another name.`
//               : "An appraisal cycle with that name already exists.",
//         });
//       }
//       // A past cycle holds previous-year data loaded through Historical Import.
//       // It is saved directly as Closed and archived: no process step runs and
//       // it never becomes the Active cycle.
//       const past = body.past === true;
//       if (past) {
//         const lastDay = fields.end || fields.effective || fields.start;
//         if (!lastDay || lastDay >= todayLocal()) {
//           return sendJson(res, 400, {
//             success: false,
//             message: "A past cycle must have ended before today.",
//           });
//         }
//       }
//       // Enforce one unarchived Annual-process cycle per location on the API.
//       // A Closed cycle continues to block until archived. Cancelled cycles are
//       // terminal and cannot be archived, so they do not block future cycles.
//       if (!past && fields.process === "Annual") {
//         const targetLocation = cycleLocationKey(fields);
//         const targetCore = cycleNameWithoutLocation(fields.name)
//           .trim()
//           .toLowerCase();
//         const targetYear = cycleYear({ name: fields.name });
//         const targetType = cycleTypeOf(fields.name);
//         const blocking = cycles.find((cycle) => {
//           if (
//             cycle.archived ||
//             ["Cancelled", "Deleted"].includes(String(cycle.status || ""))
//           )
//             return false;
//           if (cycleProcessOf(cycle) !== "Annual") return false;
//           const otherLocation = cycleLocationKey(cycle);
//           const sameScope =
//             !targetLocation ||
//             !otherLocation ||
//             targetLocation === otherLocation;
//           if (!sameScope) return false;
//           // Keep the existing All Locations parent + matching location-cycle
//           // pairing valid when both represent the same process/year.
//           const sameSourceCycle =
//             targetCore ===
//               cycleNameWithoutLocation(cycle.name).trim().toLowerCase() &&
//             targetYear === cycleYear(cycle) &&
//             targetType === cycleTypeOf(cycle.name);
//           if (!targetLocation || !otherLocation) return !sameSourceCycle;
//           return true;
//         });
//         if (blocking) {
//           return sendJson(res, 409, {
//             success: false,
//             message: `Archive "${blocking.name}" before creating another Annual-process cycle for ${fields.location === ALL_LOCATIONS ? "this location" : fields.location}.`,
//           });
//         }
//       }
//       const pastNote = "Past cycle (history import only)";
//       const row = withOptionalColumns(
//         columns,
//         {
//           cycle_name: fields.name,
//           start_date: storedStart(fields),
//           end_date: fields.end,
//           status: past ? "Closed" : "Upcoming",
//           remarks: past
//             ? remarks
//               ? `${pastNote} | ${remarks}`
//               : pastNote
//             : remarks,
//           changed_by: actor,
//           changed_at: now,
//           archived: past,
//         },
//         optionalValues(fields),
//       );
//       const created = await tables.cycles.insertRow(row);
//       const cycle = normalizeCycle({ ...row, ...created });
//       const message = past
//         ? `Past cycle created as Closed and archived (${fields.type}) for Historical Import.`
//         : `Cycle created as Upcoming (${fields.type}, ${fields.process === "None" ? "no process" : fields.process + " process"}, ${fields.location === ALL_LOCATIONS ? "all locations" : fields.location}).`;
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle,
//         action: past ? "Created past cycle" : "Created cycle",
//         details: {
//           kind: "cycle",
//           action: past ? "Created past cycle" : "Created cycle",
//           message,
//           cycleName: cycle.name,
//           newRemarks: cycle.remarks,
//         },
//       });
//       return sendJson(res, 201, { success: true, data: cycle });
//     }

//     if (!existing || !id)
//       return sendJson(res, 404, {
//         success: false,
//         message: "Appraisal cycle not found.",
//       });
//     if (existing.status === "Cancelled" && action !== "remarks") {
//       return sendJson(res, 409, {
//         success: false,
//         message: "This cycle was cancelled and can no longer be changed.",
//       });
//     }

//     if (action === "update") {
//       if (existing.archived)
//         return sendJson(res, 409, {
//           success: false,
//           message: "Archived cycles are read-only.",
//         });
//       const fields = readCycleFields({
//         ...existing,
//         type: existing.type || cycleTypeOf(existing.name),
//         process: cycleProcessOf(existing),
//       });
//       if (fields.error)
//         return sendJson(res, 400, { success: false, message: fields.error });
//       if (
//         cycles.some(
//           (cycle) =>
//             cycle.id !== id &&
//             cycle.name.toLowerCase() === fields.name.toLowerCase(),
//         )
//       ) {
//         return sendJson(res, 409, {
//           success: false,
//           message: "An appraisal cycle with that name already exists.",
//         });
//       }
//       // The process is fixed once the cycle has been activated.
//       if (
//         existing.status !== "Upcoming" &&
//         fields.process !== cycleProcessOf(existing)
//       ) {
//         return sendJson(res, 409, {
//           success: false,
//           message:
//             "The process can only be changed while the cycle is Upcoming.",
//         });
//       }
//       // The location decides who is on the cycle's Eligibility List, so it is
//       // fixed once the cycle has been activated.
//       if (
//         existing.status !== "Upcoming" &&
//         cycleLocationKey(fields) !== cycleLocationKey(existing)
//       ) {
//         return sendJson(res, 409, {
//           success: false,
//           message:
//             "The location can only be changed while the cycle is Upcoming.",
//         });
//       }
//       const row = withOptionalColumns(
//         columns,
//         {
//           ROWID: id,
//           cycle_name: fields.name,
//           start_date: storedStart(fields),
//           end_date: fields.end,
//           changed_by: actor,
//           changed_at: now,
//         },
//         optionalValues(fields),
//       );
//       await tables.cycles.updateRow(row);
//       const updated = {
//         ...existing,
//         name: fields.name,
//         start: storedStart(fields) || "",
//         end: fields.end || "",
//         changedBy: actor,
//         changedAt: now,
//       };
//       if (columns.has("cycle_type")) updated.type = fields.type;
//       if (columns.has("process")) updated.process = fields.process;
//       if (columns.has("effective_date"))
//         updated.effective = fields.effective || "";
//       if (columns.has("location")) updated.location = fields.location;
//       const before = {
//         name: existing.name,
//         type: existing.type,
//         process: existing.process,
//         effective: existing.effective,
//         start: existing.start,
//         end: existing.end,
//         location: existing.location,
//       };
//       const after = {
//         name: updated.name,
//         type: updated.type,
//         process: updated.process,
//         effective: updated.effective,
//         start: updated.start,
//         end: updated.end,
//         location: updated.location,
//       };
//       const changed = Object.keys(before).filter(
//         (key) => String(before[key] || "") !== String(after[key] || ""),
//       );
//       const describe = (v) =>
//         changed.map((key) => `${key} ${v[key] || "—"}`).join(", ");
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: updated,
//         action: "Cycle edited",
//         oldValue: describe(before),
//         newValue: describe(after),
//         details: {
//           kind: "cycle",
//           action: "Cycle edited",
//           message: changed.length
//             ? `Changed: ${changed.map((key) => `${key} ${before[key] || "—"} → ${after[key] || "—"}`).join("; ")}.`
//             : "No values changed.",
//           cycleName: updated.name,
//           before,
//           after,
//         },
//       });
//       return sendJson(res, 200, { success: true, data: updated });
//     }

//     if (action === "remarks") {
//       // Remarks are a running log: a new remark is added, nothing is overwritten.
//       const remark = String(body.remark ?? body.remarks ?? "").trim();
//       if (!remark)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Enter a remark.",
//         });
//       const remarks = appendRemark(existing.remarks, remark);
//       if (remarks.length > 10000)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Remarks exceed 10,000 characters.",
//         });
//       await tables.cycles.updateRow({
//         ROWID: id,
//         remarks,
//         changed_by: actor,
//         changed_at: now,
//       });
//       const updated = {
//         ...existing,
//         remarks,
//         changedBy: actor,
//         changedAt: now,
//       };
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: updated,
//         action: "Remarks changed",
//         details: {
//           kind: "cycle",
//           action: "Remarks changed",
//           message: "Remark added.",
//           cycleName: updated.name,
//           newRemarks: remark,
//         },
//       });
//       return sendJson(res, 200, { success: true, data: updated });
//     }

//     if (action === "status") {
//       const status = String(body.status || "");
//       const remark = String(body.remark || "").trim();
//       if (!["Upcoming", "Active", "Closed"].includes(status))
//         return sendJson(res, 400, {
//           success: false,
//           message: "Status must be Upcoming, Active, or Closed.",
//         });
//       if (existing.archived)
//         return sendJson(res, 409, {
//           success: false,
//           message: "Archived cycles are read-only. Unarchive the cycle first.",
//         });
//       if (!(CYCLE_MOVES[existing.status] || []).includes(status)) {
//         return sendJson(res, 409, {
//           success: false,
//           message: `A cycle cannot move from ${existing.status} to ${status}.`,
//         });
//       }
//       if (status === "Active" && cycleProcessOf(existing) === "Annual") {
//         // This read-only check must pass before status/access/eligibility/audit writes.
//         await validatePayrollBeforeEligibility(
//           tables,
//           existing,
//           cleanCriteria({}),
//         );
//       }
//       const otherActive = otherActiveCycle(id);
//       if (status === "Active" && otherActive) {
//         return sendJson(res, 409, {
//           success: false,
//           message: `Close or archive "${otherActive.name}" first. Only one cycle of the same type can be Active at a time.`,
//         });
//       }
//       const verb =
//         existing.status === "Closed"
//           ? "Reopen"
//           : status === "Active"
//             ? "Activate"
//             : "Close";
//       let remarks = remark
//         ? appendRemark(existing.remarks, `${verb}: ${remark}`)
//         : existing.remarks;
//       // Reopening a Closed cycle starts it again as plain Active.
//       if (verb === "Reopen" && techEdClosedFromRemarks(remarks))
//         remarks = appendRemark(remarks, `${TECHED_REOPEN_MARK} cycle reopened`);
//       if (remarks.length > 10000)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Remarks exceed 10,000 characters.",
//         });
//       const row = { ROWID: id, status, changed_by: actor, changed_at: now };
//       if (remarks !== existing.remarks) row.remarks = remarks;
//       // The process is locked at activation: store the one in use.
//       if (status === "Active" && !existing.process)
//         withOptionalColumns(columns, row, {
//           process: cycleProcessOf(existing),
//         });
//       await tables.cycles.updateRow(row);
//       await bumpAccessVersion(req, a, "Cycle status changed: " + existing.name);
//       const updated = {
//         ...existing,
//         status,
//         remarks,
//         changedBy: actor,
//         changedAt: now,
//       };
//       let eligibilitySync = null;
//       let eligibilityCleared = null;
//       if (status === "Active") {
//         eligibilitySync = await syncEligibilityRows(tables, updated, actor);
//         // Self-heal: a cycle closed before Close stopped clearing the list has
//         // no rows left. If its last Apply Criteria is saved, rebuild the list
//         // from those criteria on Reopen. Cycles that still have rows are untouched.
//         if (verb === "Reopen") {
//           try {
//             const hasRows = (await getAllRows(tables.eligibility)).some(
//               (r) => String(r.appraisal_cycle_id || "") === String(id),
//             );
//             if (!hasRows) {
//               const meta = await readEligibilityCriteriaMeta(tables, updated);
//               if (meta && meta.criteria) {
//                 await applyEligibilityCriteria(
//                   tables,
//                   { ...meta.criteria, cycleId: id },
//                   actor,
//                 );
//               }
//             }
//           } catch (restoreError) {
//             console.error(
//               "Eligibility restore on reopen failed:",
//               restoreError && restoreError.message,
//             );
//           }
//         }
//       }
//       // Closing must NOT clear the Eligibility_List. The rows stay readable
//       // while the cycle is Closed and are still there if it is reopened.
//       // They are cleared only by Archive (action "archive" below).
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: updated,
//         action: "Status changed",
//         details: {
//           kind: "cycle",
//           action: "Status changed",
//           message: `Cycle status changed from ${existing.status} to ${status}.`,
//           cycleName: updated.name,
//           ...(eligibilitySync
//             ? {
//                 eligibilityCreated: eligibilitySync.created,
//                 inactiveRemoved: eligibilitySync.removed,
//               }
//             : {}),
//           ...(eligibilityCleared !== null ? { eligibilityCleared } : {}),
//           ...(remark ? { newRemarks: `${verb}: ${remark}` } : {}),
//         },
//       });
//       return sendJson(res, 200, {
//         success: true,
//         data: { ...updated, eligibilitySync, eligibilityCleared },
//       });
//     }

//     if (action === "teched") {
//       if (typeof body.techEdClosed !== "boolean")
//         return sendJson(res, 400, {
//           success: false,
//           message: "techEdClosed must be true or false.",
//         });
//       const closing = body.techEdClosed;
//       const remark = String(body.remark || "").trim();
//       if (existing.archived || existing.status !== "Active")
//         return sendJson(res, 409, {
//           success: false,
//           message:
//             "Only an Active cycle can be closed or reopened for Tech-ED.",
//         });
//       if (cycleProcessOf(existing) !== "Annual")
//         return sendJson(res, 409, {
//           success: false,
//           message: "Close For Tech-ED applies to Annual cycles only.",
//         });
//       if (techEdClosedFromRemarks(existing.remarks) === closing) {
//         return sendJson(res, 409, {
//           success: false,
//           message: closing
//             ? "This cycle is already closed for Tech-ED."
//             : "This cycle is not closed for Tech-ED.",
//         });
//       }
//       const entry = `${closing ? TECHED_CLOSE_MARK : TECHED_REOPEN_MARK} ${remark || (closing ? "closed for Tech-ED" : "reopened for correction")}`;
//       const remarks = appendRemark(existing.remarks, entry);
//       if (remarks.length > 10000)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Remarks exceed 10,000 characters.",
//         });
//       await tables.cycles.updateRow({
//         ROWID: id,
//         remarks,
//         changed_by: actor,
//         changed_at: now,
//       });
//       const updated = {
//         ...existing,
//         remarks,
//         techEdClosed: closing,
//         changedBy: actor,
//         changedAt: now,
//       };
//       const label = closing ? "Closed for Tech-ED" : "Reopened for correction";
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: updated,
//         action: label,
//         details: {
//           kind: "cycle",
//           action: label,
//           message: `${existing.name}: ${label}.`,
//           cycleName: existing.name,
//           newRemarks: remarks,
//         },
//       });
//       return sendJson(res, 200, { success: true, data: updated });
//     }

//     if (action === "archive") {
//       if (typeof body.archived !== "boolean")
//         return sendJson(res, 400, {
//           success: false,
//           message: "Archived must be true or false.",
//         });
//       const archived = body.archived;
//       const remark = String(body.remark || "").trim();
//       if (archived && existing.status !== "Closed")
//         return sendJson(res, 409, {
//           success: false,
//           message: "Close the cycle before archiving it.",
//         });
//       if (
//         !archived &&
//         String(existing.remarks || "").includes(SHEET_ARCHIVE_MARK)
//       ) {
//         return sendJson(res, 409, {
//           success: false,
//           message: `${existing.name}'s Appraisal Sheet was moved to Payroll Data when it was archived, so it cannot be unarchived.`,
//         });
//       }
//       if (!archived && cycleProcessOf(existing) === "Annual") {
//         const targetLocation = cycleLocationKey(existing);
//         const targetCore = cycleNameWithoutLocation(existing.name)
//           .trim()
//           .toLowerCase();
//         const targetYear = cycleYear(existing);
//         const targetType = cycleTypeOf(existing.name);
//         const blockingUnarchived = cycles.find((cycle) => {
//           if (
//             cycle.id === id ||
//             cycle.archived ||
//             ["Cancelled", "Deleted"].includes(String(cycle.status || ""))
//           )
//             return false;
//           if (cycleProcessOf(cycle) !== "Annual") return false;
//           const otherLocation = cycleLocationKey(cycle);
//           const sameScope =
//             !targetLocation ||
//             !otherLocation ||
//             targetLocation === otherLocation;
//           if (!sameScope) return false;
//           const sameSourceCycle =
//             targetCore ===
//               cycleNameWithoutLocation(cycle.name).trim().toLowerCase() &&
//             targetYear === cycleYear(cycle) &&
//             targetType === cycleTypeOf(cycle.name);
//           if (!targetLocation || !otherLocation) return !sameSourceCycle;
//           return true;
//         });
//         if (blockingUnarchived) {
//           return sendJson(res, 409, {
//             success: false,
//             message: `Cannot unarchive "${existing.name}" while "${blockingUnarchived.name}" is not archived for the same location.`,
//           });
//         }
//       }
//       const otherActive = otherActiveCycle(id);
//       if (!archived && existing.status === "Active" && otherActive) {
//         return sendJson(res, 409, {
//           success: false,
//           message: `Close or archive "${otherActive.name}" before unarchiving this active cycle.`,
//         });
//       }
//       let remarks = remark
//         ? appendRemark(
//             existing.remarks,
//             `${archived ? "Archive" : "Unarchive"}: ${remark}`,
//           )
//         : existing.remarks;
//       if (remarks.length > 10000)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Remarks exceed 10,000 characters.",
//         });
//       // Archive copies the cycle's Delegation into Previous_Delegation and
//       // moves its Appraisal Sheet into Payroll Data before the cycle is
//       // flagged; if either fails the cycle stays Closed. The copy runs after
//       // the sheet's checks and before the move, and is an upsert, so a retry
//       // after a failed move is safe.
//       let delegationCopied = null;
//       const copyDelegation = async () => {
//         delegationCopied = await copyDelegationToHistory(
//           tables,
//           existing,
//           actor,
//         );
//       };
//       const moved = archived
//         ? await moveSheetToPayroll(tables, existing, actor, copyDelegation)
//         : null;
//       // A cycle with no sheet rows skips the move, so copy here.
//       if (archived && !delegationCopied) await copyDelegation();
//       // Keep eligibility visible while Closed; clear it only during Archive.
//       const eligibilityArchived = archived
//         ? await clearEligibilityRows(tables, id)
//         : 0;
//       if (moved && moved.moved)
//         remarks = appendRemark(
//           remarks,
//           `${SHEET_ARCHIVE_MARK} (${moved.moved} row(s))`,
//         );
//       const row = { ROWID: id, archived, changed_by: actor, changed_at: now };
//       if (remark || (moved && moved.moved)) row.remarks = remarks;
//       await tables.cycles.updateRow(row);
//       const updated = {
//         ...existing,
//         archived,
//         remarks,
//         changedBy: actor,
//         changedAt: now,
//       };
//       const archiveMessage =
//         (moved && moved.moved
//           ? `Cycle archived. ${moved.moved} Appraisal Sheet row(s) moved to Payroll Data (${moved.inserted} added, ${moved.updated} updated) and removed from the Appraisal Sheet.`
//           : archived
//             ? "Cycle archived."
//             : "Cycle unarchived.") +
//         (delegationCopied && delegationCopied.copied
//           ? ` ${delegationCopied.copied} Delegation row(s) saved to Previous Delegation.`
//           : "");
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: updated,
//         action: archived ? "Cycle archived" : "Cycle unarchived",
//         details: {
//           kind: "cycle",
//           action: archived ? "Cycle archived" : "Cycle unarchived",
//           message: archiveMessage,
//           cycleName: updated.name,
//           ...(moved ? { sheetMoved: moved } : {}),
//           ...(delegationCopied ? { delegationCopied } : {}),
//           ...(remark
//             ? { newRemarks: `${archived ? "Archive" : "Unarchive"}: ${remark}` }
//             : {}),
//         },
//       });
//       return sendJson(res, 200, {
//         success: true,
//         data: {
//           ...updated,
//           sheetMoved: moved,
//           delegationCopied,
//           eligibilityArchived,
//         },
//       });
//     }

//     if (action === "cancel") {
//       const reason = String(body.reason || "").trim();
//       if (!reason || reason.length > 1000)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Give a reason for cancelling (up to 1,000 characters).",
//         });
//       if (
//         existing.archived ||
//         !["Upcoming", "Active"].includes(existing.status)
//       ) {
//         return sendJson(res, 409, {
//           success: false,
//           message: "Only Upcoming or Active cycles can be cancelled.",
//         });
//       }
//       const remarks = appendRemark(
//         existing.remarks,
//         `Cancelled: ${reason.replace(/\|/g, "/")}`,
//       );
//       if (remarks.length > 10000)
//         return sendJson(res, 400, {
//           success: false,
//           message: "Remarks exceed 10,000 characters.",
//         });
//       const row = withOptionalColumns(
//         columns,
//         {
//           ROWID: id,
//           status: "Cancelled",
//           remarks,
//           changed_by: actor,
//           changed_at: now,
//         },
//         { cancel_reason: reason },
//       );
//       await tables.cycles.updateRow(row);
//       if (existing.status === "Active") {
//         await clearEligibilityRows(tables, id);
//         await bumpAccessVersion(
//           req,
//           a,
//           "Active cycle cancelled: " + existing.name,
//         );
//       }
//       const updated = {
//         ...existing,
//         status: "Cancelled",
//         remarks,
//         cancelReason: reason,
//         changedBy: actor,
//         changedAt: now,
//       };
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: updated,
//         action: "Cycle cancelled",
//         oldValue: existing.status,
//         newValue: "Cancelled",
//         details: {
//           kind: "cycle",
//           action: "Cycle cancelled",
//           message: `Cycle cancelled (was ${existing.status}). Reason: ${reason}`,
//           cycleName: updated.name,
//           newRemarks: `Cancelled: ${reason}`,
//         },
//       });
//       return sendJson(res, 200, { success: true, data: updated });
//     }

//     if (action === "delete") {
//       // Compare dates in IST (the business time zone), not UTC.
//       if (existing.start && todayLocal() >= existing.start) {
//         return sendJson(res, 409, {
//           success: false,
//           message: "A cycle can only be deleted before its start date.",
//         });
//       }
//       if (existing.status !== "Upcoming")
//         return sendJson(res, 409, {
//           success: false,
//           message: "Only Upcoming cycles can be deleted.",
//         });
//       const relatedPayroll = (await getAllRows(tables.payroll)).some(
//         (row) => String(row.appraisal_cycle_name || "") === id,
//       );
//       if (relatedPayroll)
//         return sendJson(res, 409, {
//           success: false,
//           message: "Cycles with payroll records cannot be deleted.",
//         });
//       await tables.cycles.deleteRow(id);
//       await writeAudit(tables.audit, {
//         actor,
//         source: "cycle",
//         cycle: existing,
//         action: "Cycle deleted",
//         details: {
//           kind: "cycle",
//           action: "Cycle deleted",
//           message: "Cycle deleted before its start date.",
//           cycleName: existing.name,
//         },
//       });
//       return sendJson(res, 200, { success: true, data: { id } });
//     }
//   }

//   return sendJson(res, 404, {
//     success: false,
//     message: "The requested payroll/cycle operation was not found.",
//   });
// }

// module.exports = async function payrollCycleApi(req, res) {
//   // A preflight that reaches the function is answered before any auth.
//   if (req.method === "OPTIONS") {
//     res.writeHead(204);
//     return res.end();
//   }
//   try {
//     const resource = String(getQuery(req).resource || "");
//     const method = String(req.method || "GET").toUpperCase();
//     // These GET endpoints are deliberately readable by any authenticated app
//     // user (see requirePayrollAccess). Do not run delegation-based access checks
//     // before them: a valid Tech-Ed session with no current delegation must still
//     // be able to load the active cycle used to resolve its own budget.
//     const cycleMetadataRead =
//       method === "GET" &&
//       (resource === "schema" ||
//         resource === "cycles" ||
//         resource === "locations");
//     const publicSessionRead = resource === "session";
//     // Tech-Ed notes / last edit are private to the signed-in employee, so no
//     // delegation-based check is run for them (handleMyNotes checks the role).
//     const myNotesCall =
//       resource === "mynotes" && (method === "GET" || method === "POST");
//     const exceptionalRequestCall =
//       resource === "exceptional-requests" && (method === "GET" || method === "POST");
//     const exceptionalEmployeeCall =
//       resource === "exceptional-employees" && (method === "GET" || method === "POST");
//     const exceptionalDataCall =
//       resource === "exceptional-data" && (method === "GET" || method === "POST");
//     // Dashboard settings are private to the signed-in login (handleDashSettings).
//     const dashSettingsCall =
//       resource === "dashsettings" && (method === "GET" || method === "POST");
//     // Reporting an error (POST) is open to every signed-in login; reading the list
//     // (GET) goes through the access check (Error Screen).
//     const errorReportCall = resource === "errors" && method === "POST";
//     const a =
//       cycleMetadataRead ||
//       publicSessionRead ||
//       myNotesCall ||
//       dashSettingsCall ||
//       errorReportCall
//         ? { dryRun: true, enforced: false, scope: { all: false } }
//         : await checkAccess(req);

//     const identity = await requireIdentity(req, {
//       includeEmployeeProfile: resource !== "session",
//     });
//     if (!identity)
//       return sendJson(res, 401, {
//         success: false,
//         message: "Sign in with a Catalyst app user account to continue.",
//       });

//     // `return await` so errors thrown inside routeRequest reach the catch below
//     // (a bare `return routeRequest(...)` left them as unhandled rejections).
//     if (resource === "session")
//       return await routeRequest(req, res, identity, resource, a);
//     if (exceptionalRequestCall || exceptionalEmployeeCall || exceptionalDataCall)
//       return await routeRequest(req, res, identity, resource, a);
//     if (myNotesCall) return await routeRequest(req, res, identity, resource, a);
//     if (dashSettingsCall)
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "errors" && (method === "GET" || method === "POST"))
//       return await routeRequest(req, res, identity, resource, a);
//     if (
//       resource === "bulkstate" &&
//       (req.method === "GET" || req.method === "POST")
//     )
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "schema" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "cycles" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (
//       resource === "eligibility" &&
//       (req.method === "GET" || req.method === "POST")
//     )
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "sheet-status" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "generate-sheet" && req.method === "POST")
//       return await routeRequest(req, res, identity, resource, a);
//     if (
//       resource === "locations" &&
//       (req.method === "GET" || req.method === "POST")
//     )
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "feedback" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "audit" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "history" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "payroll" && req.method === "GET")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "validate" && req.method === "POST")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "commit" && req.method === "POST")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "undo" && req.method === "POST")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource === "import" && req.method === "POST")
//       return await routeRequest(req, res, identity, resource, a);
//     if (resource.startsWith("cycles/") && req.method === "POST")
//       return await routeRequest(req, res, identity, resource, a);
//     return sendJson(res, 404, {
//       success: false,
//       message: "The requested operation was not found.",
//     });
//   } catch (error) {
//     if (error instanceof access.HttpError) {
//       return sendJson(res, error.status || 403, {
//         success: false,
//         message: error.message,
//         enforced: true,
//       });
//     }
//     console.error(
//       JSON.stringify({
//         function: "payrollcycleapi",
//         error: error.message,
//         stack: error.stack,
//       }),
//     );
//     const status = error instanceof ApiError ? error.status : 500;
//     return sendJson(res, status, {
//       success: false,
//       message: error.message || "Payroll service failed.",
//       ...(error.code ? { code: error.code } : {}),
//     });
//   }
// };

// module.exports._internals = {
//   mapPayroll,
//   normalizeCycle,
//   toPayrollRow,
//   validateUpload,
// };

"use strict";

/* ACCESS CONTROL: ./accessCore.js is a byte-for-byte copy of
   functions/accessapi/accessCore.js and MUST stay identical to it
   (every Catalyst function deploys separately). Edit the accessapi copy,
   then copy it here. See docs/ACCESS_SPEC.md. */

const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");

/* CORS: Catalyst adds the CORS headers itself for the Authorized Domains
   (Authentication > Authorized Domains). Do not set them here: two
   Access-Control-Allow-Origin headers make the browser reject the response
   ("Failed to fetch"). */

const TABLES = {
  employees: "74008000000039094",
  employeeMaster: "74008000000035727",
  payroll: "74008000000035326",
  cycles: "74008000000034190",
  audit: "74008000000034940",
  feedback: "74008000000022041",
  eligibility: "74008000000057046",
  locations: "74008000000022481",
  delegation: "74008000000036124",
  previousDelegation: "74008000000096255",
  // LastEdit_MyNotes: Tech-Ed "My notes" (Dashboard + Detailed Screen) and the
  // Appraisal Sheet "Last Edited" marker (one employee, or a whole bulk edit).
  lastEditNotes: "74008000000495355",
  // Catalyst Console > Data Store > Error_Screen > Table ID. Errors shown on HR Operations > Error Screen.
  errorScreen: "74008000000668445",
  // Catalyst Console > Data Store > Exceptional_Appraisal_Requests > Table ID.
  exceptionalRequests: "74008000000663238", // Exceptional request workflow.
  exceptionalAppraisalSheet: "74008000000658549", // Catalyst Console > Data Store > Exceptional_Appraisal_Sheet > Table ID.
  exceptionalBonusDetails: "74008000000658951", // Catalyst Console > Data Store > Bonus_Details > Table ID.
  // Catalyst Console > Data Store > Consilidated_Bonus > Table ID (one row per employee).
  consolidatedBonus: "74008000000702006",

};
const PAGE_SIZE = 200;

/* ---------- Appraisal cycles ---------- */
const CYCLE_TYPES = ["Annual", "Mid-Year", "Exceptional", "New Joiner"];
const CYCLE_PROCESSES = ["Annual", "Exceptional", "None"];
// Default process when a cycle has none stored (same defaults as HR Config).
const DEFAULT_CYCLE_PROCESS = {
  Annual: "Annual",
  "Mid-Year": "Annual",
  Exceptional: "Exceptional",
  "New Joiner": "None",
};
// Status moves HR may make: activate, close, reopen.
const CYCLE_MOVES = {
  Upcoming: ["Active"],
  Active: ["Closed"],
  Closed: ["Active"],
};
// Optional Appraisal_Cycle_Master columns. Values are saved only when the
// column exists, so the function works before and after they are added.
const OPTIONAL_CYCLE_COLUMNS = [
  "cycle_type",
  "process",
  "effective_date",
  "cancel_reason",
  "location",
];
const BUSINESS_TZ = "Asia/Kolkata";

// A cycle belongs to one Location Master location, or to every location
// ("All"). Cycles saved before locations existed have no value and count as All.
const ALL_LOCATIONS = "All";
// Location Master -> Display Format (same list as the Zoho Creator currency field). Stored as the sample text.
const DEFAULT_CURRENCY_FORMAT = "Default";
const CURRENCY_DISPLAY_FORMATS = [
  "Default",
  "1,234,567.89",
  "12,34,567.89",
  "1 234 567,89",
  "1.234.567,89",
];
const normalizedLocationValue = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();
const cycleLocationKey = (cycle) => {
  const value = String((cycle && cycle.location) || "").trim();
  return !value ||
    value.toLowerCase() === ALL_LOCATIONS.toLowerCase() ||
    value.toLowerCase() === "all locations"
    ? ""
    : value.toLowerCase();
};
const rawEmployeeLocation = (master) => {
  const value =
    master &&
    (master.location ||
      master.work_location ||
      master.location_name ||
      master.office_location ||
      master.base_location ||
      master.system_location ||
      master.emp_location ||
      master.location_code ||
      master.location_id);
  const keys = [
    "location_name",
    "name",
    "location_code",
    "code",
    "ROWID",
    "rowid",
    "id",
    "value",
    "display_value",
  ];
  if (value && typeof value === "object") {
    for (const key of keys)
      if (
        value[key] !== undefined &&
        value[key] !== null &&
        String(value[key]).trim()
      )
        return String(value[key]).trim();
    return "";
  }
  return String(value || "").trim();
};
const employeeLocationKey = (master) =>
  rawEmployeeLocation(master).toLowerCase();
const employeeLocationName = (master, locations = []) => {
  const raw = rawEmployeeLocation(master);
  if (!raw) return "";
  const key = raw.toLowerCase();
  const match = locations.find((item) =>
    [
      item.location_name,
      item.name,
      item.location_code,
      item.code,
      item.ROWID,
      item.rowid,
    ].some(
      (value) =>
        String(value || "")
          .trim()
          .toLowerCase() === key,
    ),
  );
  return String(match?.location_name || match?.name || raw).trim();
};
const locationAliases = (value, locations = []) => {
  const key = normalizedLocationValue(value);
  const match = locations.find((location) =>
    [
      location.location_name,
      location.name,
      location.location_code,
      location.code,
      location.ROWID,
      location.rowid,
    ].some((candidate) => normalizedLocationValue(candidate) === key),
  );
  return new Set(
    [
      key,
      normalizedLocationValue(match?.location_name || match?.name),
      normalizedLocationValue(match?.location_code || match?.code),
    ].filter(Boolean),
  );
};
// True when the employee belongs to the cycle's location (always true for an All cycle).
const inCycleLocation = (cycle, master, locations = []) => {
  const key = cycleLocationKey(cycle);
  return (
    !key || locationAliases(key, locations).has(employeeLocationKey(master))
  );
};

function lookupReferenceValues(value) {
  if (value === null || value === undefined || value === "") return [];
  if (typeof value !== "object") return [String(value).trim()].filter(Boolean);
  const keys = [
    "ROWID",
    "rowid",
    "id",
    "ID",
    "value",
    "display_value",
    "displayValue",
    "name",
    "emp_id",
    "employee_id",
    "emp_code",
    "employee_code",
    "emp_master_row_id",
    "employee_master_row_id",
    "employee_master_rowid",
    "cycle_id",
    "appraisal_cycle_id",
    "cycle_name",
    "appraisal_cycle_name",
    "appraisal_year",
  ];
  const values = Object.entries(value)
    .filter(([key]) =>
      keys.some((candidate) => candidate.toLowerCase() === key.toLowerCase()),
    )
    .map(([, item]) => item)
    .filter(
      (item) => item !== null && item !== undefined && typeof item !== "object",
    )
    .map((item) => String(item).trim())
    .filter(Boolean);
  return [...new Set(values)];
}

// Normalize Catalyst lookup/reference columns consistently across eligibility
// reads and writes. Keep this at module scope because multiple handlers use it.
function referenceId(value) {
  return lookupReferenceValues(value)[0] || String(value || "").trim();
}

function sheetFieldValues(sheet, ...names) {
  const keys = Object.keys(sheet || {});
  return names.flatMap((name) => {
    const actual = keys.find(
      (key) => key.toLowerCase() === String(name).toLowerCase(),
    );
    return actual === undefined ? [] : lookupReferenceValues(sheet[actual]);
  });
}
function sheetBelongsToCycle(sheet, cycle) {
  const values = sheetFieldValues(
    sheet,
    "cycle_id",
    "appraisal_cycle_id",
    "appraisal_cycle",
    "appraisal_cycle_name",
    "cycle_name",
    "appraisal_year",
  ).map((value) => value.toLowerCase());
  const expected = [cycle?.id, cycle?.sourceRowId, cycle?.name]
    .map((value) =>
      String(value || "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
  return values.some((value) => expected.includes(value));
}
function sheetEmployeeMaster(sheet, masterByEmpId, masterByRowId) {
  // Appraisal_Sheet references can be plain IDs or Catalyst lookup objects.
  // Resolve both the Employee_Master ROWID and the business Employee ID.
  const values = sheetFieldValues(
    sheet,
    "emp_master_row_id",
    "employee_master_row_id",
    "employee_master_rowid",
    "employee_master_id",
    "emp_master_id",
    "emp_id",
    "employee_id",
    "emp_code",
    "employee_code",
  );
  for (const value of values) {
    const master =
      masterByRowId.get(value) || masterByEmpId.get(value.toLowerCase());
    if (master) return master;
  }
  return null;
}

// "YYYY-MM-DD HH:mm:ss" in the project's time zone (IST), not UTC.
function nowLocal(date = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: BUSINESS_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}
const todayLocal = () => nowLocal().slice(0, 10);

// A location cycle is named "<Location> - <Type> <Year>" ("Dubai - Annual 2027");
// org-wide cycles stay "<Type> <Year>". Same rule as src/lib/cycle-name.js.
function cycleNameWithoutLocation(name) {
  const text = String(name || "").trim();
  const match = text.match(/^(.+?)\s+-\s+(.+)$/);
  return match && /^(annual|mid-year|exceptional|new joiner)\b/i.test(match[2])
    ? match[2]
    : text;
}
function cycleTypeOf(name) {
  const lower = cycleNameWithoutLocation(name).toLowerCase();
  return (
    CYCLE_TYPES.find((type) => lower.startsWith(type.toLowerCase())) || "Annual"
  );
}
// Shared cycle-year parser used by cycle activation, duplicate checks and sheet generation.
const cycleYear = (item) => {
  const match = String(item?.name || "").match(/(?:19|20)\d{2}/);
  return match ? match[0] : "";
};
const cycleProcessOf = (cycle) =>
  cycle.process ||
  DEFAULT_CYCLE_PROCESS[cycle.type || cycleTypeOf(cycle.name)] ||
  "Annual";

let cycleColumnCache = { at: 0, names: null };
async function cycleColumns(table) {
  if (
    cycleColumnCache.names &&
    Date.now() - cycleColumnCache.at < 5 * 60 * 1000
  )
    return cycleColumnCache.names;
  try {
    const columns = await table.getAllColumns();
    cycleColumnCache = {
      at: Date.now(),
      names: new Set(columns.map((c) => c.column_name)),
    };
  } catch (error) {
    console.error(
      "Appraisal_Cycle_Master columns could not be read:",
      error && error.message,
    );
    return new Set();
  }
  return cycleColumnCache.names;
}
function withOptionalColumns(columns, row, values) {
  OPTIONAL_CYCLE_COLUMNS.forEach((key) => {
    if (columns.has(key) && values[key] !== undefined) row[key] = values[key];
  });
  return row;
}
const MAX_UPLOAD_ROWS = 5000;

const SCHEMA_SYSTEM_COLUMNS = new Set([
  "ROWID",
  "CREATORID",
  "CREATEDTIME",
  "MODIFIEDTIME",
]);

function schemaLabel(name) {
  return String(name || "")
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeSchemaTable(table) {
  const columns = Array.isArray(table?.column_details)
    ? table.column_details
        .filter(
          (column) =>
            !SCHEMA_SYSTEM_COLUMNS.has(
              String(column.column_name || "").toUpperCase(),
            ),
        )
        .sort(
          (a, b) =>
            Number(a.column_sequence || 0) - Number(b.column_sequence || 0),
        )
        .map((column) => ({
          name: String(column.column_name || ""),
          label: schemaLabel(column.column_name),
          type: String(column.data_type || "varchar").toLowerCase(),
          mandatory: Boolean(column.is_mandatory),
          unique: Boolean(column.is_unique),
          maxLength:
            column.max_length == null ? null : Number(column.max_length),
          decimalDigits:
            column.decimal_digits == null
              ? null
              : Number(column.decimal_digits),
        }))
    : [];
  return {
    id: String(table.table_id || table.id || ""),
    name: String(table.table_name || table.name || ""),
    modifiedTime: table.modified_time || "",
    columns,
  };
}

async function getProjectSchema(adminApp) {
  // Keep schema metadata stable even when a payroll column is blank in every row.
  // PayrollDataPage/UploadPage intentionally expose only pay entry/calculation fields.
  const tables = [
    { name: "Employees", id: TABLES.employees },
    { name: "Employee_Master", id: TABLES.employeeMaster },
    { name: "payroll", id: TABLES.payroll },
    { name: "Feedback_And_Rating", id: TABLES.feedback },
    { name: "Appraisal_Cycle", id: TABLES.cycles },
    { name: "Eligibility_List", id: TABLES.eligibility },
    { name: "Appraisal_Audit", id: TABLES.audit },
  ];
  const datastore = adminApp.datastore();
  const payrollColumns = [
    ["appraisal_year", "Cycle", "text"],
    ["emp_id", "Employee ID", "text"],
    ["hike_pct", "Hike %", "number"],
    ["total_bonus", "Total Bonus", "number"],
    ["total_pb", "Total PB", "number"],
    ["new_base_pay", "New Base Pay", "number"],
    ["total_ctc", "Total CTC", "number"],
    ["base_pay", "Current Annual Base Pay", "number"],
    ["joining_bonus", "Joining Bonus", "number"],
    ["target_pb", "Target PB Allocated for May", "number"],
    ["rb_paid", "RB to be Paid", "number"],
    ["pb_paid", "PB to be Paid", "number"],
    ["alloc_pb", "Allocated PB Amount", "number"],
    ["alloc_inst", "Inst. (Allocated PB)", "number"],
    ["new_pb", "New PB to be Offered", "number"],
    ["new_pb_inst", "Inst. (New PB)", "number"],
    ["new_rb", "New RB", "number"],
    ["hike_amt", "Hike Amount", "number"],
    ["target_pb_next_year", "Target PB for Next Year", "number"],
  ];

  return Promise.all(
    tables.map(async (meta) => {
      if (meta.name === "payroll") {
        return {
          id: String(meta.id),
          name: meta.name,
          columns: payrollColumns.map(([name, label, type]) => ({
            name,
            label,
            type,
            mandatory: name === "emp_id",
          })),
        };
      }
      const table = datastore.table(meta.id);
      const result = await table.getPagedRows({ maxRows: 1 });
      const row =
        Array.isArray(result?.data) && result.data.length ? result.data[0] : {};
      const columns = Object.keys(row)
        .filter(
          (name) => !SCHEMA_SYSTEM_COLUMNS.has(String(name).toUpperCase()),
        )
        .map((name) => {
          const value = row[name];
          let type = "text";
          if (typeof value === "number") type = "number";
          else if (typeof value === "boolean") type = "boolean";
          else if (value instanceof Date) type = "date";
          return { name, label: schemaLabel(name), type, mandatory: false };
        });
      return { id: String(meta.id), name: meta.name, columns };
    }),
  );
}

class ApiError extends Error {
  constructor(message, status = 400, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const PAYROLL_FIELDS = {
  empName: "emp_name",
  fyYear: "fy_year",
  basePay: "current_annual_base_pay",
  joiningBonus: "joining_bonus",
  performanceBonus: "performance_bonus",
  retentionBonus: "retention_bonus",
  hikePct: "hike_pct",
  hikeAmt: "hike_amount",
  totalCtcRewards: "total_CTC_with_rewards",
  totalRewardHikeAmt: "total_rewards_hike_amount",
  totalRewardHikePct: "total_reward_hike_pct",
  totalBonus: "total_bonus",
  newBasePay: "new_base_pay",
  targetPbNextYear: "target_performance_bonus_for_next_year",
  targetPbCriteria: "target_pb_criteria",
  rbPaid: "rb_to_be_paid",
  rbMonth: "month_rb",
  pbPaid: "pb_to_be_paid",
  pbMonth: "month_pb",
  pbInstallment: "pb_installment",
  tbPaid: "tb_to_be_paid",
  tbMonth: "month_tb",
};
const NUMERIC_FIELDS = new Set([
  "basePay",
  "joiningBonus",
  "performanceBonus",
  "retentionBonus",
  "hikePct",
  "hikeAmt",
  "totalCtcRewards",
  "totalRewardHikeAmt",
  "totalRewardHikePct",
  "totalBonus",
  "newBasePay",
  "rbPaid",
  "pbPaid",
  "tbPaid",
  "targetPbNextYear",
]);
const MAX_TEXT_LENGTH = {
  empName: 100,
  fyYear: 20,
  rbMonth: 30,
  pbMonth: 30,
  tbMonth: 30,
  targetPbCriteria: 255,
};

function sendJson(res, status, body, req = null) {
  const serialized = JSON.stringify(body);
  const wantsGzip =
    req &&
    String(getQuery(req).gz || "") === "1" &&
    /\bgzip\b/i.test(String(req.headers?.["accept-encoding"] || ""));
  if (wantsGzip && Buffer.byteLength(serialized) >= 32 * 1024) {
    const compressed = require("zlib").gzipSync(serialized, { level: 1 });
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Encoding": "gzip",
      "Content-Length": compressed.length,
      Vary: "Accept-Encoding",
    });
    return res.end(compressed);
  }
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(serialized);
}

/* ============================================================
   ACCESS CONTROL (docs/ACCESS_SPEC.md)

   session, cycles (GET)                      → any signed-in user with a role
   payroll / audit / history (GET)            → view on 'payroll'  (HR only)
   validate / commit / undo (POST)            → edit on 'payroll'  (HR only)
   cycles/<action>/<id> (POST)                → edit on 'cycleMaster' (HR only)
   Dry run (ACCESS_ENFORCE != 'true'): legacy role checks (isHR /
   canAccessPayroll / Tech-Ed read-only) apply; refusals only logged.
   Enforced: the access object replaces those legacy checks.
   ============================================================ */

async function checkAccess(req) {
  const userApp = catalyst.initialize(req);
  const adminApp = catalyst.initialize(req, { scope: "admin" });

  try {
    const params = req.queryParams || req.query || {};
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const urlParams = new URL(String(req.url || "/"), "http://local")
      .searchParams;
    const context = {
      cycleId:
        body.cycleId ||
        body.cycle_id ||
        body.appraisal_cycle_id ||
        params.cycleId ||
        params.cycle_id ||
        urlParams.get("cycleId") ||
        urlParams.get("cycle_id") ||
        "",
    };
    return await access.check(userApp, adminApp, context);
  } catch (error) {
    if (access.isEnforced()) throw error;
    // Dry run must never change legacy behaviour, even if access data is unreadable.
    console.log("ACCESS dry-run: access check failed:", error && error.message);
    return { dryRun: true, enforced: false, denied: error };
  }
}

function requirePayrollAccess(a, resource, method) {
  if (resource === "session") return;
  // Tech-Ed's own notes / last-edit marker: handleMyNotes checks the role and
  // only ever reads or writes rows owned by the signed-in employee.
  if (resource === "mynotes") return;
  // Dashboard settings of the signed-in login: handleDashSettings only ever reads or
  // writes rows owned by that login's e-mail.
  if (resource === "dashsettings") return;
  // Error Screen: any signed-in login may REPORT an error (POST, always for its own
  // e-mail); only logins with the Error Screen (HR Operations) may READ the list.
  if (resource === "errors") {
    if (method === "GET") access.requireScreen(a, "errorScreen", "view");
    return;
  }
  // Bulk Edit History + Scenarios of a cycle: anyone who can open the Bulk Edit
  // screen may read them; saving needs the same rights as applying a bulk edit.
  if (resource === "bulkstate") {
    access.requireScreen(a, "bulkEditScreen", "view");
    if (method !== "GET") {
      access.requireScreen(a, "bulkEditScreen", "edit");
      access.requireAction(a, "bulkEdit");
    }
    return;
  }
  if (
    (resource === "cycles" ||
      resource === "schema" ||
      resource === "locations") &&
    method === "GET"
  )
    return;
  if (resource === "locations" && method === "POST") {
    access.requireScreen(a, "locationMaster", "edit");
    return;
  }
  if (resource.startsWith("cycles/")) {
    access.requireScreen(a, "cycleMaster", "edit");
    return;
  }
  if (resource === "feedback" && method === "GET") {
    // Employee Master is HR-only, but the Feedback panel on the Appraisal Sheet and
    // Detailed Screen is shown to every login that can open those screens (Tech ED,
    // Comp Manager). Allow the read for any of the three; routeRequest narrows the
    // rows to the caller's own team so non-HR logins never see anyone else's feedback.
    const open = ["employeeMaster", "appraisalSheet", "detailScreen"].some(
      (key) => {
        const level = a && a.screens ? a.screens[key] : "none";
        return level === "view" || level === "edit";
      },
    );
    if (open) return;
    access.requireScreen(a, "employeeMaster", "view");
    return;
  }
  if (["payroll", "audit", "history"].includes(resource) && method === "GET") {
    access.requireScreen(a, "payroll", "view");
    return;
  }
  if (resource === "sheet-status" && method === "GET") {
    access.requireScreen(a, "cycleMaster", "view");
    return;
  }
  if (resource === "eligibility" && method === "GET") {
    access.requireScreen(a, "employeeMaster", "view");
    return;
  }
  if (resource === "eligibility" && method === "POST") {
    access.requireScreen(a, "employeeMaster", "edit");
    return;
  }
  if (resource === "generate-sheet" && method === "POST") {
    access.requireScreen(a, "cycleMaster", "edit");
    return;
  }
  // import: the Upload screen's Payroll / Review and Feedback upload.
  if (
    ["validate", "commit", "undo", "import"].includes(resource) &&
    method === "POST"
  ) {
    access.requireScreen(a, "payroll", "edit");
  }
}

// The Active cycle decides everyone's Delegation-based access.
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

function getQuery(req) {
  const url = new URL(req.url || "/", "http://localhost");
  const query = Object.fromEntries(url.searchParams.entries());
  return { ...query, ...(req.queryParams || {}) };
}

function readBody(req) {
  if (req.body && typeof req.body === "object")
    return Promise.resolve(req.body);
  if (typeof req.body === "string") {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch {
      return Promise.reject(new ApiError("Invalid JSON request body."));
    }
  }

  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
      if (body.length > 5_000_000) {
        reject(new ApiError("Request body exceeds the 5 MB limit.", 413));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new ApiError("Invalid JSON request body."));
      }
    });
    req.on("error", reject);
  });
}

function rowId(row) {
  return String(row.ROWID || row.rowid || "");
}

// Bound Data Store page reads across this warm function instance.
// Independent table scans can overlap, but only two Catalyst COMPONENT reads
// are allowed at once to avoid the concurrency errors seen with large bursts.
const DATASTORE_READ_CONCURRENCY = 2;
let activeDataStoreReads = 0;
const dataStoreReadWaiters = [];

async function acquireDataStoreRead() {
  if (activeDataStoreReads < DATASTORE_READ_CONCURRENCY) {
    activeDataStoreReads += 1;
    return;
  }
  await new Promise((resolve) => dataStoreReadWaiters.push(resolve));
}

function releaseDataStoreRead() {
  const next = dataStoreReadWaiters.shift();
  if (next) next();
  else activeDataStoreReads = Math.max(0, activeDataStoreReads - 1);
}

async function readDataStorePage(table, options, label) {
  await acquireDataStoreRead();
  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await table.getPagedRows(options).catch((error) => {
          // Say WHICH table failed; Catalyst's own message does not.
          if (/no such table/i.test(error?.message || "")) {
            const id = table.identifier || table._tableDetails?.table_id || table._tableDetails?.table_name;
            const key = Object.keys(TABLES).find((k) => TABLES[k] === String(id));
            error.message = "Table not found: " + (key ? key + " (ID " + id + ")" : id) + ". " + error.message;
          }
          throw error;
        });
      } catch (error) {
        const status = Number(
          error && (error.statusCode || error.status || error.status_code),
        );
        const code = String((error && error.code) || "").toUpperCase();
        const message = String((error && error.message) || "").toLowerCase();
        const transient =
          [408, 429, 500, 502, 503, 504].includes(status) ||
          [
            "TOO_MANY_REQUESTS",
            "COMPONENT",
            "ETIMEDOUT",
            "ECONNRESET",
          ].includes(code) ||
          /concurrency limit|too many requests|temporarily unavailable|timed out/.test(
            message,
          );
        if (!transient || attempt >= 3) throw error;
        const delay = 300 * 2 ** attempt + Math.floor(Math.random() * 200);
        console.warn(
          "Retrying transient Catalyst Data Store read:",
          label,
          "attempt",
          attempt + 1,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  } finally {
    releaseDataStoreRead();
  }
}

async function getAllRows(table) {
  const rows = [];
  let nextToken;
  let moreRecords = true;
  while (moreRecords) {
    const options = { maxRows: PAGE_SIZE };
    if (nextToken) options.nextToken = nextToken;
    const result = await readDataStorePage(
      table,
      options,
      "payrollcycleapi table page",
    );
    rows.push(...(Array.isArray(result.data) ? result.data : []));
    nextToken = result.next_token || null;
    moreRecords = result.more_records === true && Boolean(nextToken);
  }
  return rows;
}

/* ============================================================
   FAST READS FOR THE READ-ONLY MASTER SCREENS
   (Payroll Master, Feedback & Rating Master - GET payroll / audit / feedback)

   Same approach as the Appraisal Sheet roster in employeesapi:
   1. Unchanged-table cache. Two cheap ZCQL queries (row count + latest
      MODIFIEDTIME) fingerprint a table; while the fingerprint is the same as
      at the cached read, the rows are reused instead of being read again. Any
      insert, update or delete by any function changes the fingerprint, so a
      screen always shows what a full read would. If the check fails for any
      reason the table is simply read as before.
   2. Parallel chunk read. A big table is read as several ZCQL
      "ORDER BY ROWID LIMIT offset, 300" queries together instead of 200-row
      pages one after another. The first chunk is compared with the paged
      reader's first page and the total must match the row count; if anything
      differs or fails, the table is read page by page exactly as before.
   Only GET handlers use this. Uploads, undo, generate and every other write
   path keep reading with getAllRows.
   ============================================================ */
const FAST_READ_TABLE_NAMES = {
  payroll: "Payroll_Data",
  audit: "Appraisal_Audit",
  feedback: "Feedback_And_Rating",
  employeeMaster: "Employee_Master",
  cycles: "Appraisal_Cycle_Master",
};
const FAST_READ_CACHE = new Map(); // table key -> { fingerprint, rows, at }
const FAST_READ_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const FAST_READ_CHUNK_ROWS = 300;
const FAST_READ_IN_FLIGHT = 4;
const FAST_READ_BAD_RETRY_MS = 10 * 60 * 1000;
const FAST_READ_VERDICT = new Map(); // table key -> { ok, at }

function makeReadLimiter(limit) {
  let active = 0;
  const waiting = [];
  return async function (task) {
    if (active >= limit) await new Promise((resolve) => waiting.push(resolve));
    active += 1;
    try {
      return await task();
    } finally {
      active -= 1;
      const next = waiting.shift();
      if (next) next();
    }
  };
}
const fastReadLimiter = makeReadLimiter(FAST_READ_IN_FLIGHT);

function isTransientReadError(error) {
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

async function fastReadQuery(zcql, query, label) {
  return fastReadLimiter(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await zcql.executeZCQLQuery(query);
      } catch (error) {
        if (!isTransientReadError(error) || attempt >= 3) throw error;
        const delay = 300 * 2 ** attempt + Math.floor(Math.random() * 200);
        console.warn(
          "Retrying transient Catalyst ZCQL read:",
          label,
          "attempt",
          attempt + 1,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  });
}

function unwrapZcqlRow(item, tableName) {
  if (item && item[tableName] && typeof item[tableName] === "object")
    return item[tableName];
  const first = item && Object.values(item)[0];
  return first && typeof first === "object" ? first : item;
}

function canonicalReadRowText(row) {
  const out = {};
  Object.keys(row || {})
    .sort()
    .forEach((key) => {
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

async function readTableFingerprint(zcql, tableName) {
  const [count, latest] = await Promise.all([
    fastReadQuery(
      zcql,
      "SELECT COUNT(ROWID) FROM " + tableName,
      tableName + " row count",
    ),
    fastReadQuery(
      zcql,
      "SELECT ROWID, MODIFIEDTIME FROM " +
        tableName +
        " ORDER BY MODIFIEDTIME DESC LIMIT 1",
      tableName + " latest change",
    ),
  ]);
  const countCell = Object.values(
    Object.values((Array.isArray(count) ? count[0] : null) || {})[0] || {},
  )[0];
  return {
    total: Number(countCell),
    fingerprint: JSON.stringify([count, latest]),
  };
}

async function readChunksInParallel(tables, key, tableName, total) {
  const zcql = tables.zcql;
  const chunkCount = Math.ceil(total / FAST_READ_CHUNK_ROWS);
  const readChunk = async (index) => {
    const offset = index * FAST_READ_CHUNK_ROWS;
    const expected = Math.min(FAST_READ_CHUNK_ROWS, total - offset);
    const result = await fastReadQuery(
      zcql,
      "SELECT * FROM " +
        tableName +
        " ORDER BY ROWID LIMIT " +
        offset +
        ", " +
        FAST_READ_CHUNK_ROWS,
      tableName + " parallel chunk",
    );
    const rows = (Array.isArray(result) ? result : []).map((item) =>
      unwrapZcqlRow(item, tableName),
    );
    if (rows.length !== expected) {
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
    }
    return rows;
  };
  // Identity check on the first chunk before the other chunks are spent.
  const [sample, firstChunk] = await Promise.all([
    readDataStorePage(
      tables[key],
      { maxRows: PAGE_SIZE },
      "payrollcycleapi sample page",
    ),
    readChunk(0),
  ]);
  const sampleRows = Array.isArray(sample && sample.data) ? sample.data : [];
  const sameAsPaged =
    sampleRows.length > 0 &&
    sampleRows.every(
      (row, index) =>
        firstChunk[index] &&
        canonicalReadRowText(row) === canonicalReadRowText(firstChunk[index]),
    );
  if (!sameAsPaged) {
    FAST_READ_VERDICT.set(key, { ok: false, at: Date.now() });
    console.warn(
      "[payrollcycleapi] parallel read of " +
        tableName +
        " differs from the paged read; using the paged read.",
    );
    return null;
  }
  const rest = await Promise.all(
    Array.from({ length: chunkCount - 1 }, (_, index) => readChunk(index + 1)),
  );
  const rows = [firstChunk, ...rest].flat();
  if (rows.length !== total) {
    throw new Error(
      tableName +
        " parallel read returned " +
        rows.length +
        " of " +
        total +
        " rows",
    );
  }
  FAST_READ_VERDICT.set(key, { ok: true, at: Date.now() });
  return rows;
}

// Same rows as getAllRows(tables[key]); never throws where getAllRows would not.
async function readTableFast(tables, key) {
  const tableName = FAST_READ_TABLE_NAMES[key];
  if (
    !tableName ||
    !tables.zcql ||
    typeof tables.zcql.executeZCQLQuery !== "function"
  ) {
    return getAllRows(tables[key]);
  }
  let state = null;
  try {
    state = await readTableFingerprint(tables.zcql, tableName);
  } catch (error) {
    state = null;
  }
  if (!state) {
    FAST_READ_CACHE.delete(key);
    return getAllRows(tables[key]);
  }
  const hit = FAST_READ_CACHE.get(key);
  if (
    hit &&
    hit.fingerprint === state.fingerprint &&
    Date.now() - hit.at < FAST_READ_CACHE_MAX_AGE_MS
  ) {
    return hit.rows.map((row) => ({ ...row }));
  }

  let rows = null;
  const verdict = FAST_READ_VERDICT.get(key);
  const parallelAllowed = !(
    verdict &&
    !verdict.ok &&
    Date.now() - verdict.at < FAST_READ_BAD_RETRY_MS
  );
  // A small table is quicker to read in one or two pages.
  if (
    parallelAllowed &&
    Number.isFinite(state.total) &&
    state.total > 2 * PAGE_SIZE
  ) {
    try {
      rows = await readChunksInParallel(tables, key, tableName, state.total);
    } catch (error) {
      console.warn(
        "[payrollcycleapi] parallel read of " +
          tableName +
          " failed; using the paged read:",
        (error && error.message) || error,
      );
      rows = null;
    }
  }
  if (!rows) rows = await getAllRows(tables[key]);
  // The fingerprint was taken before the read, so a write during the read makes
  // the next request's fingerprint differ and the table is read again.
  FAST_READ_CACHE.set(key, {
    fingerprint: state.fingerprint,
    rows: rows.map((row) => ({ ...row })),
    at: Date.now(),
  });
  return rows;
}

// Appraisal_Audit rows of one source only (the feedback upload batches). The
// filter runs inside ZCQL so the whole audit table is not downloaded; any
// problem falls back to the full read the caller used before.
async function readAuditBySource(tables, source) {
  if (
    !tables.zcql ||
    typeof tables.zcql.executeZCQLQuery !== "function" ||
    !/^[A-Za-z0-9_]+$/.test(source)
  ) {
    return (await getAllRows(tables.audit)).filter(
      (row) => row.source === source,
    );
  }
  try {
    const tableName = FAST_READ_TABLE_NAMES.audit;
    const rows = [];
    let last = "0";
    for (let guard = 0; guard < 5000; guard += 1) {
      const result = await fastReadQuery(
        tables.zcql,
        "SELECT * FROM " +
          tableName +
          " WHERE ROWID > " +
          last +
          " AND source = '" +
          source +
          "' ORDER BY ROWID ASC LIMIT " +
          FAST_READ_CHUNK_ROWS,
        tableName + " by source",
      );
      const page = (Array.isArray(result) ? result : []).map((item) =>
        unwrapZcqlRow(item, tableName),
      );
      rows.push(...page);
      if (page.length < FAST_READ_CHUNK_ROWS) break;
      last = rowId(page[page.length - 1]);
      if (!last) break;
    }
    return rows;
  } catch (error) {
    console.warn(
      "[payrollcycleapi] audit read by source failed; using the full read:",
      (error && error.message) || error,
    );
    return (await getAllRows(tables.audit)).filter(
      (row) => row.source === source,
    );
  }
}

// Catalyst ends a request after ~30 s (408) and the browser then sends the
// same POST again on its own, so a long upload ran several times at once and
// inserted its rows two or three times. Writes stop this long into a request;
// the caller reports what was not saved and the browser sends it again.
const WRITE_TIME_LIMIT_MS = 20000;

// Writes rows 100 per call instead of one call per row. A batch Catalyst
// rejects is written row by row, so one bad row doesn't fail the others.
// Returns one { ok, error, row } per input, in order; rows not attempted
// because the deadline passed come back as { ok: false, skipped: true }.
async function writeRowsInBatches(table, rows, kind, deadline) {
  const results = [];
  for (let index = 0; index < rows.length; index += 100) {
    const batch = rows.slice(index, index + 100);
    if (deadline && Date.now() > deadline) {
      batch.forEach(() => results.push({ ok: false, skipped: true }));
      continue;
    }
    try {
      const saved =
        kind === "insert"
          ? await table.insertRows(batch)
          : await table.updateRows(batch);
      batch.forEach((_, i) =>
        results.push({
          ok: true,
          row: Array.isArray(saved) ? saved[i] : undefined,
        }),
      );
    } catch (batchError) {
      console.warn(
        "Batch " + kind + " failed; writing the rows one by one:",
        batchError?.message || batchError,
      );
      for (let rowIndex = 0; rowIndex < batch.length; rowIndex += 1) {
        if (deadline && Date.now() > deadline) {
          for (
            let skippedIndex = rowIndex;
            skippedIndex < batch.length;
            skippedIndex += 1
          ) {
            results.push({ ok: false, skipped: true });
          }
          break;
        }
        try {
          const row = batch[rowIndex];
          const saved =
            kind === "insert"
              ? await table.insertRow(row)
              : await table.updateRow(row);
          results.push({ ok: true, row: saved });
        } catch (error) {
          results.push({ ok: false, error });
        }
      }
    }
  }
  return results;
}

const NOT_SAVED_TIME_LIMIT =
  "Not saved: the upload ran out of time. Upload this row again.";

// "Close For Tech-ED" is an optional step inside an Active Annual cycle. The
// cycle stays Active (every other rule keeps working); the step is recorded in
// the remarks log and the latest of the two entries decides the state.
const TECHED_CLOSE_MARK = "Tech-ED close:";
const TECHED_REOPEN_MARK = "Tech-ED reopen:";
function techEdClosedFromRemarks(remarks) {
  const text = String(remarks || "");
  return (
    text.lastIndexOf(TECHED_CLOSE_MARK) > text.lastIndexOf(TECHED_REOPEN_MARK)
  );
}

// Without a cancel_reason column the reason is kept in the remarks.
function cancelReasonFromRemarks(row) {
  if (String(row.status || "") !== "Cancelled") return "";
  const match = String(row.remarks || "").match(/(?:^|\| )Cancelled: ([^|]*)$/);
  return match ? match[1].trim() : "";
}

function normalizeCycle(row) {
  const sourceRowId = row.ROWID ?? row.rowid ?? row.id ?? row.ID ?? "";
  const id = String(sourceRowId).trim();
  const name = String(
    row.cycle_name ||
      row.cycleName ||
      row.name ||
      row.appraisal_year ||
      row.appraisalYear ||
      "",
  ).trim();
  const rawStatus = String(row.status || "Upcoming").trim();
  const statusKey = rawStatus.toLowerCase();
  const status =
    statusKey === "active"
      ? "Active"
      : statusKey === "closed"
        ? "Closed"
        : statusKey === "upcoming"
          ? "Upcoming"
          : rawStatus;
  const isTruthyFlag = (value) =>
    [true, 1, "true", "1", "yes"].includes(
      typeof value === "string" ? value.trim().toLowerCase() : value,
    );
  const rawLocation = row.location ?? row.location_name ?? row.cycle_location;
  const location =
    rawLocation && typeof rawLocation === "object"
      ? rawLocation.location_name ||
        rawLocation.location_code ||
        rawLocation.name ||
        rawLocation.display_value ||
        rawLocation.value ||
        rawLocation.ROWID ||
        rawLocation.rowid ||
        rawLocation.id ||
        ""
      : rawLocation;
  return {
    id,
    sourceRowId,
    name,
    effective: row.effective_date || row.effectiveDate || "",
    start: row.start_date || row.startDate || "",
    end: row.end_date || row.endDate || "",
    status,
    remarks: row.remarks || "",
    changedBy: row.changed_by || "",
    changedAt: row.changed_at || "",
    archived: isTruthyFlag(row.archived),
    techEdClosed: techEdClosedFromRemarks(row.remarks),
    hidden: isTruthyFlag(row.hidden),
    type: row.cycle_type || "",
    process: row.process || "",
    cancelReason: row.cancel_reason || cancelReasonFromRemarks(row),
    // "" (saved before locations existed) is shown and treated as All Locations.
    location: String(location || "").trim() || ALL_LOCATIONS,
  };
}

function displayName(user) {
  return (
    user.display_name ||
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    user.email_id ||
    ""
  );
}

function roleName(user) {
  return String(user.role_details?.role_name || user.role_name || "")
    .trim()
    .toLowerCase();
}

function isHR(user) {
  return roleName(user) === "hr" || roleName(user) === "global hr";
}

function isTechEd(user) {
  return roleName(user)
    .replace(/[^a-z0-9]/g, "")
    .includes("teched");
}

// Finance Controller: reviews Exceptional appraisals after the Location HR.
// Matches the Catalyst role name or the Access-screen role (key or label).
function isFinanceController(user, access) {
  const norm = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return [roleName(user), access?.role, access?.roleLabel].some((value) =>
    norm(value).includes("financecontroller"),
  );
}

// Exceptional appraisal approval chain, in order. The Location HR stage is
// skipped when the cycle location has no Location HR (request goes to Global HR).
const APPRAISAL_STAGE_LABEL = {
  location_hr: "Location HR",
  finance: "Finance Controller",
  hr: "HR",
};

// Always Location HR -> Finance Controller -> HR. Any Location HR of the cycle's location
// can act on the first stage; when no Location HR is assigned to the location, Global HR does.
// Approval levels saved by HR Operations > Approval Matrix (table Approval_Matrix):
// one row per level, matrix_data = short JSON written by statusapi/matrixCodec.js
// (s order, l label, e emails, a actions a/r/b, t+y+v threshold).
// trigger = whose flow to read (rows with trigger_name empty belong to "Tech-ED"); leave it out for every trigger's levels.
async function matrixLevels(app, trigger) {
  const rows = await app.datastore().table("Approval_Matrix").getAllRows().catch((error) => {
    throw new ApiError("Cannot read the Approval_Matrix table: " + error.message, 500);
  });
  return rows
    .filter((r) => r.process === "Counter Offer" &&
      (!trigger || (String(r.trigger_name || "").trim() || "Tech-ED").toLowerCase() === String(trigger).toLowerCase()))
    .map((r) => {
      try {
        const d = JSON.parse(r.matrix_data || "null");
        if (!d || typeof d !== "object" || Array.isArray(d)) return null;
        const acts = String(d.a ?? "arb");
        return {
          seq: Number(d.s) || 0,
          label: d.l || "",
          emails: d.e || [],
          th: !!d.t,
          type: d.y === "pct" ? "pct" : "amt",
          val: Number(d.v) || 0,
          acts: { approve: acts.includes("a"), reject: acts.includes("r"), back: acts.includes("b"), remove: acts.includes("x") },
        };
      } catch (_) { return null; }
    })
    .filter(Boolean)
    .sort((x, y) => x.seq - y.seq);
}

// Approval Matrix trigger (tab) this login starts requests for, besides the default Tech-ED:
// the role name of a trigger that has at least one saved level (e.g. "Location HR"). "" when none.
async function matrixTriggerOfLogin(app, roleTexts) {
  const norm = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const keys = (roleTexts || []).map(norm).filter(Boolean);
  if (!keys.length) return "";
  const rows = await app.datastore().table("Approval_Matrix").getAllRows().catch(() => []);
  for (const r of rows) {
    if (r.process !== "Counter Offer") continue;
    const name = String(r.trigger_name || "").trim();
    if (!name || norm(name) === "teched") continue;
    if (keys.includes(norm(name))) return name;
  }
  return "";
}

// "Remove" ticked on any Approval Matrix level that lists this email.
function matrixAllowsRemove(levels, email) {
  const mine = String(email || "").trim().toLowerCase();
  return Boolean(mine) && levels.some((level) => level.acts?.remove &&
    (level.emails || []).some((item) => String(item).trim().toLowerCase() === mine));
}

// True once the request has reached a level where this email is an approver.
function reachedApprover(request, email) {
  let approval;
  try { approval = JSON.parse(request.request_data || "{}").approval; } catch (_) { return false; }
  if (!approval?.approvers || !email) return false;
  const upTo = approval.current ? approval.stages.indexOf(approval.current) : (approval.decisions || []).length - 1;
  return approval.stages.slice(0, upTo + 1).some((key) => approval.approvers[key]?.includes(email));
}

const stageName = (approval, key) => approval?.labels?.[key] || APPRAISAL_STAGE_LABEL[key];

function newAppraisalApproval(chain, levels = [], appraisal = {}) {
  const num = (v) => Number(v) || 0;
  const delta = num(appraisal.budget_delta) || num(appraisal.hike_amount) + num(appraisal.total_bonus_delta);
  const applies = levels.filter((v) => !v.th ||
    delta > (v.type === "pct" ? (num(appraisal.current_annual_base_pay) * num(v.val)) / 100 : num(v.val)));
  if (levels.length && applies.length) {
    const stages = applies.map((_, i) => "m" + (i + 1));
    const by = (fn) => Object.fromEntries(applies.map((v, i) => [stages[i], fn(v)]));
    const emails = by((v) => (v.emails || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean));
    const empty = stages.findIndex((key) => !emails[key].length);
    if (empty >= 0) throw new ApiError("Approval level " + applies[empty].label + " has no approver email. Fix the Approval Matrix.", 409);
    return { stages, current: stages[0], decisions: [], outcome: "pending", labels: by((v) => v.label), approvers: emails, acts: by((v) => v.acts) };
  }
  const stages = ["location_hr", "finance", "hr"];
  return { stages, current: stages[0], decisions: [], outcome: "pending" };
}

// Approval state stored in request_data.approval. Appraisals submitted before
// the three-stage chain have none: they keep their single HR level.
function appraisalApprovalOf(request, data) {
  const saved = data?.approval;
  if (saved && Array.isArray(saved.stages) && saved.stages.length) {
    return {
      stages: saved.stages.filter((key) => stageName(saved, key)),
      current: stageName(saved, saved.current) ? saved.current : "",
      labels: saved.labels,
      approvers: saved.approvers,
      acts: saved.acts,
      decisions: Array.isArray(saved.decisions) ? [...saved.decisions] : [],
      outcome: saved.outcome || "pending",
    };
  }
  const only = String(request?.approval_chain || "").trim().toUpperCase() === "GLOBAL_HR" ? "hr" : "location_hr";
  return { stages: [only], current: only, decisions: [], outcome: "pending" };
}

function canAccessPayroll(user) {
  return (
    isHR(user) ||
    roleName(user) === "location hr" ||
    roleName(user) === "comp. manager" ||
    isTechEd(user)
  );
}

function getCurrentUserMatchValues(user) {
  const firstName = user?.first_name || "";
  const lastName = user?.last_name || "";
  return [
    user?.user_id,
    user?.email_id,
    user?.email,
    user?.display_name,
    user?.name,
    firstName,
    lastName,
    [firstName, lastName].filter(Boolean).join(" "),
  ]
    .map((value) =>
      String(value || "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
}

function employeeBelongsToCurrentUser(employee, user) {
  const assigned = String(employee?.appraiser_tech_ed || "")
    .trim()
    .toLowerCase();
  if (!assigned) return false;

  if (
    getCurrentUserMatchValues(user).some(
      (value) =>
        assigned === value ||
        assigned.includes(value) ||
        value.includes(assigned),
    )
  ) {
    return true;
  }

  const firstName = String(user?.first_name || "")
    .trim()
    .toLowerCase();
  const lastName = String(user?.last_name || "")
    .trim()
    .toLowerCase();

  if (lastName && !assigned.includes(lastName)) return false;
  if (firstName && !assigned.includes(firstName)) return false;

  return Boolean(firstName || lastName);
}

// Exceptional "Add employee" for a Tech-ED login: the employee is this login's own when the
// Employee Master "Appraiser Tech-ED" / "Tech-ED/BU Head Name" column names the login. The column
// can hold an employee ID, the master ROWID, an email, a name or "EMP001 - Name", so every form
// is compared with the login's ID, email, name and its own Employee Master row.
const TECH_ED_MASTER_COLUMNS = [
  "appraiser_tech_ed", "appraiser_tech_ed1", "appraiser_tech_ed_id", "appraiser_teched", "appraiserTechED",
  "tech_ed_bu_head_name", "tech_ed_bu_head", "tech_ed_name", "tech_ed", "tech_ed_id",
];
const techEdNorm = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
function techEdLoginTokens(identity, masters) {
  if (identity.__techEdTokens) return identity.__techEdTokens;
  const user = identity.user || {};
  const tokens = new Set(
    [identity.empId, identity.email, identity.name, user.email_id, user.email, user.display_name, user.name,
      [user.first_name, user.last_name].filter(Boolean).join(" ")].map(techEdNorm).filter(Boolean),
  );
  const mine = (masters || []).find((row) => {
    const id = techEdNorm(row.emp_id || row.employee_id || row.emp_code);
    const mail = techEdNorm(row.email_id || row.email);
    return (id && id === techEdNorm(identity.empId)) || (mail && mail === techEdNorm(identity.email));
  });
  if (mine) {
    [mine.emp_id, mine.employee_id, mine.emp_code, mine.emp_name, mine.employee_name, mine.name, mine.ROWID, mine.rowid]
      .map(techEdNorm).filter(Boolean).forEach((value) => tokens.add(value));
  }
  identity.__techEdTokens = tokens;
  return tokens;
}
function techEdOwnsMaster(master, identity, masters) {
  if (!master || !identity) return false;
  const tokens = techEdLoginTokens(identity, masters);
  if (!tokens.size) return false;
  return TECH_ED_MASTER_COLUMNS.some((column) =>
    lookupReferenceValues(master[column]).some((raw) => {
      const value = techEdNorm(raw);
      if (!value) return false;
      const parts = value.match(/^(\S+)\s*-\s*(.+)$/);
      return (parts ? [value, parts[1], parts[2]] : [value]).some((candidate) => tokens.has(candidate));
    }),
  );
}
const techEdSees = (master, identity, masters) =>
  techEdOwnsMaster(master, identity, masters) || employeeBelongsToCurrentUser(master, identity.user);

function normalizeText(value, key) {
  if (value === undefined || value === null || value === "") return "";
  const text = String(value).trim();
  if (text.length > MAX_TEXT_LENGTH[key]) {
    throw new ApiError(`${key} exceeds ${MAX_TEXT_LENGTH[key]} characters.`);
  }
  return text;
}

function normalizeNumber(value, key) {
  if (value === undefined || value === null || value === "") return 0;
  const number =
    typeof value === "number"
      ? value
      : Number(String(value).replace(/,/g, "").replace(/[₹$%]/g, "").trim());
  // Payroll values can legitimately be negative (for example, a negative hike amount).
  // Validate numeric input and magnitude, not its sign.
  if (!Number.isFinite(number) || Math.abs(number) > Number.MAX_SAFE_INTEGER) {
    throw new ApiError(`${key} must be a valid number.`);
  }
  return number;
}
// pb_installment is an INT column: a blank cell is saved as empty (null), not 0.
const INTEGER_FIELDS = new Set(["pbInstallment"]);
function normalizeInteger(value, key) {
  if (value === undefined || value === null || String(value).trim() === "")
    return null;
  const number =
    typeof value === "number"
      ? value
      : Number(String(value).replace(/,/g, "").trim());
  if (!Number.isFinite(number) || !Number.isInteger(number) || number < 0) {
    throw new ApiError(`${key} must be a whole number (0 or more).`);
  }
  return number;
}
function toPayrollRow(input, cycle, master, batchId, fileName) {
  const empId = String(input.empId || "").trim();
  if (!empId) throw new ApiError("Employee ID is required.");
  if (empId.length > 50)
    throw new ApiError("Employee ID must be 50 characters or fewer.");
  // These two payroll columns are BIGINT/foreign-key fields. Preserve the
  // native Catalyst ROWID value instead of converting it to a string.
  const employeeRowId = master?.ROWID ?? master?.rowid ?? "";
  const cycleRowId = cycle?.sourceRowId ?? cycle?.id ?? "";
  if (!employeeRowId)
    throw new ApiError(`Employee ${empId} has no valid Employee Master ROWID.`);
  if (!cycleRowId)
    throw new ApiError("The selected appraisal cycle has no valid ROWID.");
  // emp_id, emp_name and appraisal_cycle_name are BIGINT lookup/FK fields.
  // The Excel Employee ID is only the business key used to find the master row.
  const row = {
    emp_id: employeeRowId,
    emp_name: employeeRowId,
    appraisal_cycle_name: cycleRowId,
  };
  Object.entries(PAYROLL_FIELDS).forEach(([key, column]) => {
    row[column] = INTEGER_FIELDS.has(key)
      ? normalizeInteger(input[key], key)
      : NUMERIC_FIELDS.has(key)
        ? normalizeNumber(input[key], key)
        : normalizeText(input[key], key);
  });
  return row;
}

function auditDetails(row) {
  try {
    return row.details ? JSON.parse(row.details) : {};
  } catch {
    return {};
  }
}

async function writeAudit(
  auditTable,
  {
    actor,
    source,
    batchId = "",
    cycle,
    action,
    details,
    empId = "",
    employeeName = "",
    fieldName = "",
    oldValue = "",
    newValue = "",
  },
) {
  await auditTable.insertRow({
    emp_id: empId || "CYCLE",
    employee_name: employeeName || cycle?.name || "",
    field_name: fieldName || action,
    old_value: String(oldValue).slice(0, 50),
    new_value: String(newValue).slice(0, 50),
    changed_by: actor,
    changed_at: nowLocal(),
    source,
    batch_id: batchId || cycle?.id || "",
    appraisal_year: cycle?.name || "",
    details: JSON.stringify(details || {}),
  });
}

async function requireIdentity(req, { includeEmployeeProfile = true } = {}) {
  const userApp = catalyst.initialize(req);
  const user = await userApp.userManagement().getCurrentUser();
  if (!user || !user.user_id) return null;
  const email = String(user.email_id || user.email || "")
    .trim()
    .toLowerCase();
  let employeeLocation = "";
  let employeeEmpId = "";
  // The session endpoint only needs Catalyst's authenticated user
  // identity. Avoid a second database round-trip on every app mount; the
  // Employee_Master profile is resolved lazily by endpoints that need it.
  if (email && includeEmployeeProfile) {
    try {
      const adminApp = catalyst.initialize(req, { scope: "admin" });
      const zcql = typeof adminApp.zcql === "function" ? adminApp.zcql() : null;
      if (zcql && typeof zcql.executeZCQLQuery === "function") {
        const escapedEmail = email.replace(/'/g, "''");
        let matches = [];
        for (const column of ["email_id", "email"]) {
          try {
            const result = await fastReadQuery(
              zcql,
              "SELECT * FROM Employee_Master WHERE " +
                column +
                " = '" +
                escapedEmail +
                "' LIMIT 10",
              "Employee_Master by signed-in email",
            );
            matches = (Array.isArray(result) ? result : []).map((item) =>
              unwrapZcqlRow(item, "Employee_Master"),
            );
            if (matches.length) break;
          } catch (queryError) {
            if (column === "email") throw queryError;
          }
        }
        const selected =
          matches.find(
            (row) =>
              String(row.emp_status || row.status || "Active")
                .trim()
                .toLowerCase() === "active",
          ) || matches[0];
        employeeEmpId = String(
          selected?.emp_id || selected?.employee_id || selected?.emp_code || "",
        ).trim();
        employeeLocation = employeeLocationName(selected, []);
      }
    } catch (error) {
      console.warn(
        "[payrollcycleapi] Employee_Master profile lookup failed:",
        error?.message || error,
      );
    }
  }
  return {
    id: String(user.user_id),
    name: displayName(user),
    email: user.email_id || "",
    role: user.role_details?.role_name || user.role_name || "",
    location: employeeLocation,
    empId: employeeEmpId,
    user,
  };
}

async function requirePayrollTables(adminApp) {
  const datastore = adminApp.datastore();
  return {
    datastore,
    employees: datastore.table(TABLES.employees),
    appraisalSheet: datastore.table(TABLES.employees),
    employeeMaster: datastore.table(TABLES.employeeMaster),
    payroll: datastore.table(TABLES.payroll),
    cycles: datastore.table(TABLES.cycles),
    audit: datastore.table(TABLES.audit),
    feedback: datastore.table(TABLES.feedback),
    eligibility: datastore.table(TABLES.eligibility),
    locations: datastore.table(TABLES.locations),
    delegation: datastore.table(TABLES.delegation),
    previousDelegation: datastore.table(TABLES.previousDelegation),
    // Designation Master tables are addressed by their Catalyst table names.
    // The primary Designations table is resolved with a legacy-name fallback
    // during generation; no new Data Store columns or tables are created.
    designations: datastore.table("Designations"),
    designationFallback: datastore.table("Designation"),
    designationNext: datastore.table("Designation_Next"),
    designationGroups: datastore.table("Designation_Groups"),
    designationGroupMembers: datastore.table("Designation_Group_Members"),
    designationConfig: datastore.table("Designation_Config"),
    lastEditNotes: datastore.table(TABLES.lastEditNotes),
    errorScreen: datastore.table("Error_Screen"), // by name: a table ID differs between projects and environments
    exceptionalRequests: datastore.table(TABLES.exceptionalRequests),
    exceptionalAppraisalSheet: datastore.table(TABLES.exceptionalAppraisalSheet),
    exceptionalBonusDetails: datastore.table(TABLES.exceptionalBonusDetails),
    consolidatedBonus: datastore.table(TABLES.consolidatedBonus),
    // Catalyst Console > Data Store > Location_HR_DetailsTable > Table ID.
    locationHrDetails: datastore.table("74008000000568347"),
    // Used only by the fast read-only GET paths (readTableFast); null when the
    // SDK instance has no ZCQL, in which case those reads use the paged reader.
    zcql: typeof adminApp.zcql === "function" ? adminApp.zcql() : null,
  };
}

// readBack (optional): receives the Employee_Master and Eligibility_List rows
// this sync read, plus whether it wrote anything, so a caller can reuse them
// instead of reading both tables again when nothing changed.
/* ---------- Consilidated_Bonus: ONE row per employee ----------
   Bonus_Details keeps many rows per employee and cycle (summary row, instalment
   rows, payout-upload rows). Bonus_Details.{pb|rb}_committed_this_fy already holds
   "to be paid this FY + for this year". Consilidated_Bonus keeps a single row per
   employee, refreshed from the most recent PREVIOUS cycle's Bonus_Details rows:
     committed = {pb|rb}_committed_this_fy
     paid      = sum of "Bonus Payout Upload" rows saved against that cycle
     due       = committed - paid
   The Detailed Screen's previous-cycle panel shows these values. */
const BONUS_PAYOUT_SOURCE = /bonus payout upload/i;
const bonusNum = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

function bonusCycleYear(item) {
  const name = String(item?.name || item?.cycle_name || item?.appraisal_cycle_name || "");
  const years = [...name.matchAll(/(?:19|20)\d{2}|\b\d{2}\b/g)].map((match) => {
    const value = Number(match[0]);
    return value < 100 ? 2000 + value : value;
  });
  if (years.length) return Math.max(...years);
  const date = item?.end_date || item?.close_date || item?.effective_date || "";
  const year = date ? new Date(date).getFullYear() : 0;
  return Number.isFinite(year) ? year : 0;
}

// Most recent closed/archived Annual or Exceptional cycle before `cycle`
// (same rule the Detailed Screen uses for its previous-cycle panel).
function previousClosedCycleOf(cycles, cycle) {
  const processRank = (item) => String(cycleProcessOf(item)).toLowerCase() === "exceptional" ? 1 : 0;
  const currentYear = bonusCycleYear(cycle);
  return (cycles || [])
    .filter((item) => {
      if (String(item.id) === String(cycle.id)) return false;
      if (!["closed", "archived"].includes(String(item.status || "").toLowerCase()) && !item.archived) return false;
      const process = String(cycleProcessOf(item)).toLowerCase();
      if (!["annual", "exceptional"].includes(process)) return false;
      const year = bonusCycleYear(item);
      return year > 0 && currentYear > 0 &&
        (year < currentYear || (year === currentYear &&
          String(cycleProcessOf(cycle)).toLowerCase() === "exceptional" && process === "annual"));
    })
    .sort((left, right) =>
      bonusCycleYear(right) - bonusCycleYear(left) ||
      processRank(right) - processRank(left) ||
      String(right.end_date || right.close_date || right.effective_date || "")
        .localeCompare(String(left.end_date || left.close_date || left.effective_date || "")),
    )[0] || null;
}

// Values of one employee's Consilidated_Bonus row, from that employee's Bonus_Details rows of ONE cycle.
function buildConsolidatedValues(cycleRows, summaryRow = {}) {
  const values = {};
  let toBePaid = 0;
  let paidTotal = 0;
  let newTotal = 0;
  for (const [type, prefix] of [["PB", "pb"], ["RB", "rb"]]) {
    const committed = bonusNum(summaryRow[prefix + "_committed_this_fy"]);
    const annual = bonusNum(summaryRow[prefix + "_annual_amount"]);
    const payouts = cycleRows.filter((row) =>
      String(row.record_type || row.bonus_type || "").trim().toUpperCase() === type &&
      BONUS_PAYOUT_SOURCE.test(String(row.source || "")));
    const paid = payouts.length
      ? payouts.reduce((sum, row) => sum + bonusNum(row.paid_amount), 0)
      : bonusNum(summaryRow[prefix + "_paid_amount"]);
    const newAmount = bonusNum(summaryRow[prefix + "_new_amount"]);
    values[prefix + "_committed_this_fy"] = committed;
    values[prefix + "_annual_amount"] = annual;
    values[prefix + "_paid_amount"] = paid;
    values[prefix + "_due_amount"] = Math.max(0, committed + annual - paid);
    values[prefix + "_new_amount"] = newAmount;
    toBePaid += committed;
    paidTotal += paid;
    newTotal += newAmount;
  }
  values.total_to_be_paid_this_fy = toBePaid;
  values.total_paid_amount = paidTotal;
  values.total_new_bonus = newTotal;
  return values;
}

// Upserts one Consilidated_Bonus row per employee from `cycle`'s Bonus_Details rows.
// employees: [{ employeeId, empId }]. Returns how many rows were written.
async function refreshConsolidatedBonus(tables, { cycle, employees, bonusRows }) {
  const table = tables.consolidatedBonus;
  const columns = new Set(((await table.getAllColumns()) || []).map((column) => String(column.column_name || "").trim()).filter(Boolean));
  const existingRows = await getAllRows(table);
  const cycleIds = new Set([String(cycle.id || ""), String(cycle.sourceRowId || "")].filter(Boolean));
  let written = 0;
  for (const { employeeId, empId } of employees) {
    const key = String(empId || "").trim().toLowerCase();
    const belongsToEmployee = (row) =>
      (referenceId(row.employee_id) && referenceId(row.employee_id) === String(employeeId)) ||
      String(row.emp_id || "").trim().toLowerCase() === key;
    const cycleRows = bonusRows.filter((row) =>
      cycleIds.has(referenceId(row.appraisal_cycle_id)) && belongsToEmployee(row));
    const existing = existingRows.find((row) =>
      cycleIds.has(referenceId(row.appraisal_cycle_id)) && belongsToEmployee(row));
    // Do not create a zero-filled summary solely because a payout file arrived
    // before the employee's consolidated row exists. The normal Exceptional save
    // creates that row with its source values; payout uploads then refresh it.
    if (!existing) continue;
    const values = {
      ...buildConsolidatedValues(cycleRows, existing || {}),
      appraisal_cycle_id: cycle.sourceRowId || cycle.id,
      employee_id: employeeId,
      emp_id: String(empId || "").trim(),
    };
    const payload = {};
    for (const [column, value] of Object.entries(values)) if (columns.has(column)) payload[column] = value;
    if (existing?.ROWID || existing?.rowid) {
      payload.ROWID = existing.ROWID || existing.rowid;
      await table.updateRow(payload);
    } else {
      await table.insertRow(payload);
    }
    written += 1;
  }
  return written;
}

/* ---------- Annual <-> Exceptional ---------- */
function isOpenCycle(cycle) {
  return (
    String(cycle.status || "").trim().toLowerCase() === "active" &&
    !cycle.archived &&
    !cycle.hidden
  );
}

// Employee IDs (lower case) on an open Exceptional cycle: on its Appraisal
// Sheet, or Eligible on its Eligibility List.
function openExceptionalEmpIds(cycles, sheetRows, eligibilityRows) {
  const open = cycles.filter(
    (cycle) =>
      isOpenCycle(cycle) &&
      String(cycleProcessOf(cycle)).toLowerCase() === "exceptional",
  );
  const sheetRefs = new Set(
    open.flatMap((cycle) => [String(cycle.sourceRowId || cycle.id), String(cycle.id)]),
  );
  const listRefs = new Set(open.map((cycle) => String(cycle.id)));
  const key = (row) => String(row.emp_id || "").trim().toLowerCase();
  return new Set(
    [
      ...sheetRows.filter((row) => sheetRefs.has(referenceId(row.appraisal_cycle_id))),
      ...eligibilityRows.filter(
        (row) =>
          listRefs.has(referenceId(row.appraisal_cycle_id)) &&
          eligibilityStatusOf(row) === "Eligible",
      ),
    ]
      .map(key)
      .filter(Boolean),
  );
}

// An employee added to an Exceptional cycle who is not Eligible in the Annual
// cycle is listed under that cycle's Exceptional tab (Not Eligible, reason
// "Exceptional"). Eligible rows are left alone: moving those needs confirmation.
async function showInAnnualExceptionalTab(
  tables,
  { cycles, masters, locations, eligibilityRows, actor },
) {
  const annualCycles = cycles.filter(
    (cycle) =>
      isOpenCycle(cycle) &&
      String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional",
  );
  for (const cycle of annualCycles) {
    const cycleRows = eligibilityRows.filter(
      (row) => referenceId(row.appraisal_cycle_id) === String(cycle.id),
    );
    let listGenerated = null;
    for (const master of masters) {
      const masterId = String(master.ROWID || master.rowid || "").trim();
      const empId = String(master.emp_id || master.employee_id || "").trim();
      const mine = cycleRows.filter(
        (row) =>
          String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase() ||
          lookupReferenceValues(row.employee_master_id).includes(masterId),
      );
      const now = nowLocal();
      const values = {
        eligibility_status: "Not Eligible",
        eligibility_reason: "Exceptional",
        eligibility_source: "System",
        evaluated_at: now,
        updated_by: String(actor || "System").slice(0, 60),
        eligibility_updated_at: now,
      };
      if (mine.length) {
        for (const row of mine) {
          if (eligibilityStatusOf(row) === "Eligible") continue;
          if (
            eligibilityStatusOf(row) === "Not Eligible" &&
            String(row.eligibility_reason || "") === "Exceptional"
          ) continue;
          await tables.eligibility.updateRow({
            ROWID: rowId(row),
            ...values,
            change_tag: "Changed",
          });
        }
        continue;
      }
      // Employees who fail Apply Criteria have no row: add one, but only to an
      // Annual list that has been generated for their location.
      if (String(cycleProcessOf(cycle)).toLowerCase() !== "annual") continue;
      if (!inCycleLocation(cycle, master, locations)) continue;
      if (listGenerated === null)
        listGenerated = await eligibilityCriteriaWasApplied(tables, cycle.id, eligibilityRows);
      if (!listGenerated) continue;
      await tables.eligibility.insertRow({
        appraisal_cycle_id: cycle.id,
        employee_master_id: masterId,
        emp_id: empId,
        ...values,
        change_tag: "New",
      });
    }
  }
}

async function syncEligibilityRows(tables, cycle, actor = "", readBack = null) {
  if (!cycle?.id)
    throw new ApiError(
      "Select an appraisal cycle before loading eligibility.",
      400,
    );

  const [masterRows, existingRows, locations] = await Promise.all([
    getAllRows(tables.employeeMaster),
    getAllRows(tables.eligibility),
    getAllRows(tables.locations),
  ]);
  const cycleRows = existingRows.filter(
    (row) => referenceId(row.appraisal_cycle_id) === String(cycle.id),
  );
  // Older versions seeded all active employees with System rows on first
  // page load. If this cycle has never had criteria applied, remove those
  // automatic placeholders while preserving explicit Manual rows.
  const criteriaAlreadyApplied = await eligibilityCriteriaWasApplied(
    tables,
    cycle.id,
    cycleRows,
  );
  const unqualifiedSeedRows = criteriaAlreadyApplied
    ? []
    : cycleRows.filter(
        (row) =>
          String(row.eligibility_source || "")
            .trim()
            .toLowerCase() === "system",
      );
  const masterByRowId = new Map(
    masterRows.map((row) => [String(row.ROWID || row.rowid || ""), row]),
  );
  const masterByEmpId = new Map(
    masterRows
      .map((row) => [
        String(row.emp_id || "")
          .trim()
          .toLowerCase(),
        row,
      ])
      .filter(([empId]) => empId),
  );
  const existingByMasterId = new Map(
    cycleRows.map((row) => [String(row.employee_master_id || ""), row]),
  );
  const existingByEmpId = new Map(
    cycleRows.map((row) => [
      String(row.emp_id || "")
        .trim()
        .toLowerCase(),
      row,
    ]),
  );

  // Keep inactive employees already on this cycle's list so HR can see why
  // they no longer qualify. Truly orphaned rows and rows from other cycles
  // are still removed; inactive rows are retained and marked Not Eligible.
  let repairedReferences = 0;
  let inactiveMarked = 0;
  let rowsUpdated = 0;
  const outOfLocationRows = [];
  for (const row of cycleRows) {
    const linkedMasterId = String(row.employee_master_id || "");
    const empId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    const master =
      masterByRowId.get(linkedMasterId) || masterByEmpId.get(empId);
    if (!master) continue;
    // A cycle roster is constrained by the employee's CURRENT Employee_Master
    // location. Old rows created before location-scoped cycles (or left behind
    // after a transfer) must not leak into this cycle's Eligibility List.
    if (!inCycleLocation(cycle, master, locations)) {
      outOfLocationRows.push(row);
      continue;
    }
    const actualMasterId = String(master.ROWID || master.rowid || "");
    const inactive =
      String(master.emp_status || master.status || "Active")
        .trim()
        .toLowerCase() !== "active";
    const patch = { ROWID: rowId(row) };
    if (actualMasterId && linkedMasterId !== actualMasterId) {
      patch.employee_master_id = actualMasterId;
      patch.emp_id = String(master.emp_id || row.emp_id || "").trim();
      repairedReferences += 1;
    }
    if (inactive && eligibilityStatusOf(row) !== "Not Eligible") {
      patch.eligibility_status = "Not Eligible";
      patch.eligibility_reason = "Employee inactive";
      patch.eligibility_source = "System";
      patch.change_tag = "Changed";
      patch.evaluated_at = nowLocal();
      patch.updated_by = String(actor || "System").slice(0, 60);
      patch.eligibility_updated_at = nowLocal();
      inactiveMarked += 1;
    } else if (!inactive && eligibilityStatusOf(row) === "Pending") {
      // Repair legacy/partially-created rows: first-time status is Eligible,
      // never Pending. Apply Criteria will set the final decision afterward.
      patch.eligibility_status = "Eligible";
      patch.eligibility_reason = "";
      patch.eligibility_source = "System";
      patch.evaluated_at = nowLocal();
      patch.updated_by = String(actor || "System").slice(0, 60);
      patch.eligibility_updated_at = nowLocal();
    }
    if (Object.keys(patch).length > 1) {
      await tables.eligibility.updateRow(patch);
      rowsUpdated += 1;
    }
  }

  // Eligibility_List is shared by every location cycle. Never delete rows
  // belonging to another cycle while reading or repairing the selected cycle.
  // Only orphaned rows and obsolete auto-seed placeholders for THIS cycle may
  // be removed; all other location-cycle rows must remain untouched.
  const staleRows = [];
  const orphanRows = cycleRows.filter((row) => {
    const empId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    return (
      !masterByRowId.has(String(row.employee_master_id || "")) &&
      !masterByEmpId.has(empId)
    );
  });
  const toDelete = [
    ...orphanRows,
    ...unqualifiedSeedRows,
    ...outOfLocationRows,
  ];
  await deleteEligibilityRowsById(tables, [
    ...new Set(toDelete.map((row) => rowId(row)).filter(Boolean)),
  ]);

  // Do not reconstruct Eligibility_List from Appraisal_Sheet during activation
  // or page loads. Only Apply Criteria / explicit manual actions may create rows.
  const restoredFromSheet = 0;

  if (readBack) {
    readBack.masterRows = masterRows;
    readBack.eligibilityRows = existingRows;
    readBack.changed =
      rowsUpdated > 0 || toDelete.length > 0 || restoredFromSheet > 0;
    // Reuse the marker lookup already performed during this sync; the GET
    // route must not scan the full Appraisal_Audit table a second time.
    readBack.criteriaApplied = criteriaAlreadyApplied;
  }

  return {
    created: 0,
    removed: orphanRows.length,
    staleRemoved: staleRows.length,
    unqualifiedSeedRowsRemoved: unqualifiedSeedRows.length,
    repairedReferences,
    inactiveMarked,
    restoredFromSheet,
    activeEmployees: masterRows.filter(
      (row) =>
        String(row.emp_status || row.status || "Active")
          .trim()
          .toLowerCase() === "active",
    ).length,
  };
}

// Normalises a date to "yyyy-mm-dd" for the joining-date cutoff comparison.
function isoDateOf(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const pad = (n) => String(n).padStart(2, "0");
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const dmy = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) return `${dmy[3]}-${pad(dmy[2])}-${pad(dmy[1])}`;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "Apply Criteria": evaluates the Active cycle's roster from Employee_Master.
// Every employee remains visible; each active non-manual row is updated to
// Eligible or Not Eligible. Manual decisions are preserved.
async function eligibilityCriteriaWasApplied(
  tables,
  cycleId,
  eligibilityRows = null,
) {
  // The audit marker survives closing/archiving, when Eligibility_List rows
  // are intentionally cleared. The row-source check also locks cycles where
  // Apply Criteria was completed before this marker was introduced.
  // Only the "eligibility_criteria" audit rows are read (filtered in ZCQL);
  // reading the whole Appraisal_Audit table here made the Eligibility List
  // take ~9 s once the audit trail reached ~18,000 rows.
  const [auditRows, rows] = await Promise.all([
    readAuditBySource(tables, "eligibility_criteria"),
    eligibilityRows
      ? Promise.resolve(eligibilityRows)
      : getAllRows(tables.eligibility),
  ]);
  const hasAuditMarker = auditRows.some(
    (row) =>
      String(row.source || "")
        .trim()
        .toLowerCase() === "eligibility_criteria" &&
      String(row.batch_id || "") === String(cycleId),
  );
  const hasCriteriaRows = rows.some(
    (row) =>
      String(row.appraisal_cycle_id || "") === String(cycleId) &&
      String(row.eligibility_source || "")
        .trim()
        .toLowerCase() === "criteria",
  );
  return hasAuditMarker || hasCriteriaRows;
}

/* ---------- Eligibility criteria: saved with every Apply Criteria ----------
 * The criteria of each Apply are stored in the details of the cycle's
 * "eligibility_criteria" audit row, so the last Apply is always what the screen
 * shows again (and what Edit Criteria starts from). Older rows without criteria
 * are ignored. */
const CRITERIA_LISTS = [
  "departments",
  "designations",
  "statuses",
  "excludedEmployees",
];

function cleanCriteria(body) {
  const list = (value) => [
    ...new Set(
      (Array.isArray(value) ? value : [])
        .map((item) => String(item ?? "").trim())
        .filter(Boolean),
    ),
  ];
  const extra = (
    Array.isArray(body.extraParameters) ? body.extraParameters : []
  )
    .filter((p) => p && typeof p === "object" && p.field)
    .map((p) => ({
      id: String(p.id || "").slice(0, 60),
      master: String(p.master || "EM").slice(0, 10),
      field: String(p.field || "").slice(0, 80),
      label: String(p.label || "").slice(0, 80),
      type: ["list", "number", "date"].includes(p.type) ? p.type : "list",
      values: list(p.values),
      op: p.op === "before" ? "before" : "after",
      value: p.value == null ? "" : String(p.value).slice(0, 40),
    }));
  return {
    departments: list(body.departments),
    designations: list(body.designations),
    statuses: list(body.statuses),
    excludedEmployees: list(body.excludedEmployees),
    cutoffDate: isoDateOf(body.cutoffDate) || "",
    extraParameters: extra,
  };
}

// What changed between the previous Apply and this one (shown on the Audit tab).
function criteriaChanges(prev, next) {
  const changes = [];
  CRITERIA_LISTS.forEach((field) => {
    const before = (prev && prev[field]) || [];
    const after = next[field] || [];
    const added = after.filter((v) => !before.includes(v));
    const removed = before.filter((v) => !after.includes(v));
    if (added.length || removed.length) changes.push({ field, added, removed });
  });
  if (((prev && prev.cutoffDate) || "") !== (next.cutoffDate || "")) {
    changes.push({
      field: "cutoffDate",
      from: (prev && prev.cutoffDate) || "",
      to: next.cutoffDate || "",
    });
  }
  const sig = (c) => JSON.stringify((c && c.extraParameters) || []);
  if (sig(prev) !== sig(next)) changes.push({ field: "extraParameters" });
  return changes;
}

// Latest criteria and history for this exact appraisal cycle ID only.
async function readEligibilityCriteriaMeta(tables, cycle, auditRows = null) {
  const rows =
    auditRows || (await readAuditBySource(tables, "eligibility_criteria"));
  const applies = rows
    .filter(
      (row) =>
        String(row.source || "")
          .trim()
          .toLowerCase() === "eligibility_criteria",
    )
    .map((row) => ({ row, details: auditDetails(row) }))
    .filter(({ details }) => details && details.criteria);
  const sortByTime = (a, b) =>
    String(a.row.changed_at || a.row.CREATEDTIME || "").localeCompare(
      String(b.row.changed_at || b.row.CREATEDTIME || ""),
    );
  const own = applies
    .filter(({ row }) => String(row.batch_id || "") === String(cycle.id))
    .sort(sortByTime);
  const criteriaHistory = own.map(({ row, details }, index) => ({
    at: row.changed_at || "",
    by: row.changed_by || "",
    first: index === 0,
    criteria: details.criteria,
    changes: Array.isArray(details.changes) ? details.changes : [],
  }));
  if (own.length) {
    return {
      criteria: own[own.length - 1].details.criteria,
      criteriaHistory,
      inherited: false,
    };
  }
  // Criteria belong to one appraisal cycle ID only. A different location
  // configuration creates a different cycle and must start with its own
  // criteria; never inherit from a same-name, same-year, or org-wide cycle.
  return { criteria: null, criteriaHistory, inherited: false };
}

// Validate payroll readiness with the same source-cycle/history rules as
// Appraisal Sheet generation. Payroll_Data.appraisal_cycle_name stores the
// source cycle ROWID, not an arbitrary historical cycle label.
async function validatePayrollBeforeEligibility(tables, cycle, criteria = {}) {
  // Payroll history is optional for Annual cycles; do not block eligibility.
  return;
  const [masters, payrollRows, cycleRows, locations] = await Promise.all([
    getAllRows(tables.employeeMaster),
    getAllRows(tables.payroll),
    getAllRows(tables.cycles),
    getAllRows(tables.locations),
  ]);
  const allCycles = cycleRows.map(normalizeCycle);
  const lower = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase();
  const ref = (value) =>
    value && typeof value === "object"
      ? String(
          value.ROWID ??
            value.rowid ??
            value.id ??
            value.ID ??
            value.value ??
            value.emp_id ??
            value.employee_id ??
            value.cycle_name ??
            value.appraisal_cycle_name ??
            "",
        ).trim()
      : String(value ?? "").trim();
  const field = (row, ...names) => {
    const keys = Object.keys(row || {});
    for (const name of names) {
      const key = keys.find(
        (item) => item.toLowerCase() === name.toLowerCase(),
      );
      if (key !== undefined && row[key] !== null && row[key] !== undefined)
        return row[key];
    }
    return undefined;
  };
  const currentYear = cycleYear(cycle);
  const departments = new Set((criteria.departments || []).map(lower));
  const designations = new Set((criteria.designations || []).map(lower));
  const excludedEmployees = new Set(
    (criteria.excludedEmployees || []).map(lower),
  );
  const statuses = new Set((criteria.statuses || []).map(lower));
  const cutoff = isoDateOf(criteria.cutoffDate);
  const candidates = masters.filter((master) => {
    if (!inCycleLocation(cycle, master, locations)) return false;
    if (lower(field(master, "emp_status", "status") || "Active") !== "active")
      return false;
    const empId = lower(field(master, "emp_id", "employee_id", "emp_code"));
    if (
      !empId ||
      departments.has(lower(field(master, "department", "organization"))) ||
      designations.has(lower(field(master, "designation"))) ||
      excludedEmployees.has(empId) ||
      statuses.has(lower(field(master, "emp_status", "status") || "Active"))
    )
      return false;
    if (
      (criteria.extraParameters || []).some((param) =>
        failsCriteriaParam(param, master),
      )
    )
      return false;
    if (cutoff) {
      const doj = isoDateOf(
        field(master, "joining_date", "date_of_join", "date_of_joining", "doj"),
      );
      if (!doj || doj > cutoff) return false;
    }
    return true;
  });
  if (!candidates.length) return;
  const masterByKey = new Map();
  candidates.forEach((master) => {
    [
      ref(master.ROWID ?? master.rowid),
      field(master, "emp_id", "employee_id", "emp_code"),
    ]
      .map(lower)
      .filter(Boolean)
      .forEach((key) => masterByKey.set(key, master));
  });
  const cycleByReference = new Map();
  allCycles.forEach((item) =>
    [item.id, item.sourceRowId, item.name]
      .map(lower)
      .filter(Boolean)
      .forEach((key) => cycleByReference.set(key, item)),
  );
  const isCancelled = (item) =>
    ["cancelled", "canceled"].includes(lower(item?.status));
  const isNewJoiner = (item) =>
    /new[\s_-]*joiners?/i.test(String(item?.name || ""));
  const isAnnual = (item) => /\bannual\b/i.test(String(item?.name || ""));
  const isBeforeCurrent = (item) => {
    const itemYear = Number(cycleYear(item)) || 0;
    const current = Number(currentYear) || 0;
    const itemDate = String(item.effective || item.end || item.start || "");
    const currentDate = String(
      cycle.effective || cycle.end || cycle.start || "",
    );
    if (!current)
      return Boolean(itemDate && currentDate && itemDate < currentDate);
    return (
      itemYear < current ||
      (itemYear === current &&
        itemDate &&
        currentDate &&
        itemDate < currentDate)
    );
  };
  const canonicalName = cycleNameWithoutLocation(cycle.name)
    .trim()
    .toLowerCase();
  const sharedSource = cycleLocationKey(cycle)
    ? allCycles.find(
        (item) =>
          String(item.id) !== String(cycle.id) &&
          !cycleLocationKey(item) &&
          !isCancelled(item) &&
          cycleNameWithoutLocation(item.name).trim().toLowerCase() ===
            canonicalName &&
          cycleYear(item) === currentYear &&
          cycleTypeOf(item.name) === cycleTypeOf(cycle.name),
      )
    : null;
  const usableHistoryCycle = (item) =>
    !!item &&
    !isCancelled(item) &&
    (String(item.id) === String(cycle.id) ||
      (sharedSource && String(item.id) === String(sharedSource.id)) ||
      (isNewJoiner(item) &&
        cycleYear(item) === currentYear &&
        (Boolean(item.archived) ||
          String(item.status || "")
            .trim()
            .toLowerCase() === "archived")) ||
      (isAnnual(item) && isBeforeCurrent(item)));
  const payrollReady = new Set();
  payrollRows.forEach((row) => {
    const rawCycle = ref(
      field(
        row,
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "cycle_id",
        "cycle_name",
        "appraisal_year",
      ),
    );
    const matchedCycle = cycleByReference.get(lower(rawCycle));
    if (!usableHistoryCycle(matchedCycle)) return;
    const rawEmployee = lower(
      ref(
        field(row, "emp_id", "employee_master_id", "employee_id", "emp_code"),
      ),
    );
    const master = masterByKey.get(rawEmployee);
    if (!master) return;
    const employeeHasLocation = Boolean(employeeLocationKey(master));
    const sameLocation =
      cycleLocationKey(matchedCycle) === cycleLocationKey(cycle);
    const locationMatches =
      inCycleLocation(matchedCycle, master, locations) ||
      (!employeeHasLocation &&
        (!cycleLocationKey(matchedCycle) || sameLocation));
    if (!locationMatches) return;
    payrollReady.add(lower(ref(master.ROWID ?? master.rowid)));
    payrollReady.add(lower(field(master, "emp_id", "employee_id", "emp_code")));
  });
  const missing = candidates.filter((master) => {
    const masterId = lower(ref(master.ROWID ?? master.rowid));
    const empId = lower(field(master, "emp_id", "employee_id", "emp_code"));
    if (payrollReady.has(masterId) || payrollReady.has(empId)) return false;
    const doj = isoDateOf(
      field(master, "joining_date", "date_of_join", "date_of_joining", "doj"),
    );
    const joiningYear = (doj.match(/(?:19|20)\d{2}/) || [])[0] || "";
    return !(currentYear && joiningYear === currentYear);
  });
  if (!missing.length) return;
  const names = missing
    .map((master) => {
      const id = String(
        field(master, "emp_id", "employee_id", "emp_code") || "",
      ).trim();
      const name = String(field(master, "emp_name", "name") || "").trim();
      return name ? `${id} - ${name}` : id;
    })
    .filter(Boolean);
  throw new ApiError(
    `Payroll data is not uploaded or updated for ${missing.length} employee(s) in ${cycle.name}. Eligibility List cannot be generated and the cycle cannot be activated until the missing payroll data is uploaded. Missing employees: ${names.join(", ")}.`,
    409,
    "ELIGIBILITY_PAYROLL_MISSING",
  );
}

async function applyEligibilityCriteria(tables, body, actor) {
  const cycleId = String(body.cycleId || body.appraisal_cycle_id || "").trim();
  if (!cycleId) throw new ApiError("Appraisal cycle is required.", 400);

  const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
  const cycle = cycles.find((item) => item.id === cycleId);
  if (!cycle)
    throw new ApiError("The selected appraisal cycle was not found.", 404);
  // Check payroll before the status gate and before any Eligibility_List or
  // audit writes, so every entry point reports the same prerequisite error.
  const criteria = cleanCriteria(body);
  await validatePayrollBeforeEligibility(tables, cycle, criteria);
  if (
    String(cycle.status || "")
      .trim()
      .toLowerCase() !== "active" ||
    cycle.archived ||
    cycle.hidden
  ) {
    throw new ApiError(
      "Eligibility can be changed only for the Active appraisal cycle.",
      409,
    );
  }
  // Apply Criteria can be run again for the Active cycle (Edit Criteria → Apply):
  // rows are re-evaluated against the new criteria and manual decisions are kept.

  // Ensure all active employees have an initial Eligible row and retain
  // existing inactive employees as visible Not Eligible rows.
  await syncEligibilityRows(tables, cycle, actor);

  const lowerList = (value) =>
    (Array.isArray(value) ? value : [])
      .map((item) =>
        String(item ?? "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
  const departments = lowerList(body.departments);
  const designations = lowerList(body.designations);
  const excludedEmployees = lowerList(body.excludedEmployees);
  const cutoff = isoDateOf(body.cutoffDate);
  const statuses = lowerList(criteria.statuses);
  const extraParameters = criteria.extraParameters;

  const [masters, allEligibility, locations] = await Promise.all([
    getAllRows(tables.employeeMaster),
    getAllRows(tables.eligibility),
    getAllRows(tables.locations),
  ]);
  const existingByMasterId = new Map(
    allEligibility
      .filter((row) => String(row.appraisal_cycle_id || "") === cycleId)
      .map((row) => [String(row.employee_master_id || ""), row]),
  );
  const onExceptional =
    String(cycleProcessOf(cycle)).toLowerCase() === "annual"
      ? openExceptionalEmpIds(
          cycles,
          await getAllRows(tables.exceptionalAppraisalSheet),
          allEligibility,
        )
      : new Set();

  const now = nowLocal();
  const toInsert = [];
  const toUpdate = [];
  const added = [];
  const updated = [];
  const removedRows = [];
  let evaluated = 0;
  let excluded = 0;
  let manualKept = 0;

  for (const master of masters) {
    const masterId = String(master.ROWID || master.rowid || "");
    const empId = String(master.emp_id || "").trim();
    if (!masterId || !empId) continue;
    // A location cycle lists only that location's employees.
    if (!inCycleLocation(cycle, master, locations)) continue;
    const existing = existingByMasterId.get(masterId);
    const active =
      String(master.emp_status || master.status || "Active")
        .trim()
        .toLowerCase() === "active";

    // Keep existing cycle rows for employees who became inactive after setup.
    if (!active) {
      if (existing && eligibilityStatusOf(existing) !== "Not Eligible") {
        toUpdate.push({
          ROWID: rowId(existing),
          eligibility_status: "Not Eligible",
          eligibility_reason: "Employee inactive",
          eligibility_source: "System",
          change_tag: "Changed",
          evaluated_at: now,
          updated_by: String(actor || "System").slice(0, 60),
          eligibility_updated_at: now,
        });
        updated.push({
          empId,
          name: String(master.emp_name || master.name || ""),
          oldStatus: eligibilityStatusOf(existing),
          newStatus: "Not Eligible",
        });
      }
      continue;
    }

    evaluated += 1;
    if (
      existing &&
      String(existing.eligibility_source || "")
        .trim()
        .toLowerCase() === "manual"
    ) {
      manualKept += 1;
      continue;
    }

    const reasons = [];
    if (
      departments.length &&
      departments.includes(
        String(master.department || master.organization || "")
          .trim()
          .toLowerCase(),
      )
    ) {
      reasons.push("Department excluded");
    }
    if (
      designations.length &&
      designations.includes(
        String(master.designation || "")
          .trim()
          .toLowerCase(),
      )
    ) {
      reasons.push("Designation excluded");
    }
    if (excludedEmployees.includes(empId.toLowerCase()))
      reasons.push("Employee excluded");
    if (
      statuses.length &&
      statuses.includes(
        String(master.emp_status || master.status || "Active")
          .trim()
          .toLowerCase(),
      )
    ) {
      reasons.push("Status excluded");
    }
    for (const param of extraParameters) {
      if (failsCriteriaParam(param, master)) {
        reasons.push(`${param.label || param.field} excluded`);
        break;
      }
    }
    if (cutoff) {
      const doj = isoDateOf(master.joining_date || master.date_of_join);
      if (!doj) reasons.push("Missing DOJ");
      else if (doj > cutoff) reasons.push("Joined after cutoff date");
    }

    const name = String(master.emp_name || master.name || "");
    const decision = reasons.length ? "Not Eligible" : "Eligible";
    if (onExceptional.has(empId.toLowerCase())) {
      // Already moved to the Exceptional cycle: stays that way.
      if (
        existing &&
        eligibilityStatusOf(existing) === "Not Eligible" &&
        String(existing.eligibility_reason || "") === "Exceptional"
      ) continue;
      // Fails the criteria but is on the Exceptional cycle: list, do not drop.
      if (reasons.length) {
        excluded += 1;
        const values = {
          appraisal_cycle_id: cycleId,
          employee_master_id: masterId,
          emp_id: empId,
          eligibility_status: "Not Eligible",
          eligibility_reason: "Exceptional",
          eligibility_source: "System",
          change_tag: existing ? "Changed" : "New",
          evaluated_at: now,
          updated_by: String(actor || "System").slice(0, 60),
          eligibility_updated_at: now,
        };
        if (existing) toUpdate.push({ ROWID: rowId(existing), ...values });
        else toInsert.push(values);
        continue;
      }
    }
    if (reasons.length) {
      excluded += 1;
      // Employees who fail setup criteria must not be inserted into the
      // Eligibility List. Remove legacy/system/criteria rows for them, but
      // preserve deliberate manual inclusions.
      if (
        existing &&
        String(existing.eligibility_source || "")
          .trim()
          .toLowerCase() !== "manual"
      ) {
        await deleteEligibilityRowsById(tables, [rowId(existing)]);
        existingByMasterId.delete(masterId);
        removedRows.push({ empId, name });
      }
      continue;
    }
    const values = {
      appraisal_cycle_id: cycleId,
      employee_master_id: masterId,
      emp_id: empId,
      eligibility_status: decision,
      eligibility_reason: reasons.join(", ").slice(0, 50),
      eligibility_source: "Criteria",
      change_tag: existing ? "Changed" : "New",
      evaluated_at: now,
      updated_by: String(actor || "System").slice(0, 60),
      eligibility_updated_at: now,
    };
    if (existing) {
      if (
        eligibilityStatusOf(existing) !== decision ||
        String(existing.eligibility_reason || "") !==
          values.eligibility_reason ||
        String(existing.eligibility_source || "").toLowerCase() !== "criteria"
      ) {
        toUpdate.push({ ROWID: rowId(existing), ...values });
        updated.push({
          empId,
          name,
          oldStatus: eligibilityStatusOf(existing),
          newStatus: decision,
        });
      }
    } else {
      toInsert.push(values);
      added.push({ empId, name });
    }
  }

  for (let index = 0; index < toUpdate.length; index += 1) {
    await tables.eligibility.updateRow(toUpdate[index]);
  }
  for (let index = 0; index < toInsert.length; index += 100) {
    await tables.eligibility.insertRows(toInsert.slice(index, index + 100));
  }
  // Persist a cycle-specific marker so the lock survives refreshes and
  // remains associated with this cycle after its eligibility rows are cleared.
  const previousCriteria = await readEligibilityCriteriaMeta(
    tables,
    cycle,
  ).catch(() => null);
  const previousOwn =
    previousCriteria && !previousCriteria.inherited
      ? previousCriteria.criteria
      : null;
  const auditDetailsBase = {
    kind: "eligibility-criteria-applied",
    action: "Apply Criteria completed",
    cycleId,
    cycleName: cycle.name,
    evaluated,
    added: added.length,
    excluded,
    removed: removedRows.length,
  };
  try {
    await writeAudit(tables.audit, {
      actor,
      source: "eligibility_criteria",
      batchId: cycleId,
      cycle,
      action: "Apply Criteria completed",
      details: {
        ...auditDetailsBase,
        criteria,
        changes: criteriaChanges(previousOwn, criteria),
      },
    });
  } catch (criteriaSaveError) {
    // The rows are already written: never fail the Apply because the criteria
    // copy did not fit. Keep the lock marker without it.
    console.error("Could not store the applied criteria:", criteriaSaveError);
    await writeAudit(tables.audit, {
      actor,
      source: "eligibility_criteria",
      batchId: cycleId,
      cycle,
      action: "Apply Criteria completed",
      details: auditDetailsBase,
    });
  }
  return {
    cycleId,
    cycleName: cycle.name,
    criteriaApplied: true,
    evaluated,
    added: added.length,
    updated: updated.length,
    excluded,
    kept: Math.max(0, evaluated - added.length - updated.length - manualKept),
    manualKept,
    addedRows: added,
    updatedRows: updated,
    removed: removedRows.length,
    removedRows,
  };
}

async function deleteEligibilityRowsById(tables, ids) {
  const clean = ids.filter(Boolean);
  for (let index = 0; index < clean.length; index += 100) {
    await tables.eligibility.deleteRows(clean.slice(index, index + 100));
  }
  return clean.length;
}

// Explicit deletion is reserved for workflows that intentionally discard
// eligibility data. Closing a cycle must never clear its Eligibility_List rows.
async function clearEligibilityRows(tables, cycleId) {
  const rows = await getAllRows(tables.eligibility);
  const mine = rows.filter(
    (row) => String(row.appraisal_cycle_id || "") === String(cycleId),
  );
  return deleteEligibilityRowsById(
    tables,
    mine.map((row) => rowId(row)),
  );
}

function eligibilityStatusOf(row) {
  // Empty primary aliases must not mask a populated legacy field.
  const raw = String(
    [row?.eligibility_status, row?.eligible_status, row?.eligibility].find(
      (value) =>
        value !== undefined && value !== null && String(value).trim() !== "",
    ) ?? "",
  )
    .trim()
    .toLowerCase()
    .replace(/[ _-]+/g, "");
  if (["eligible", "yes", "true", "1"].includes(raw)) return "Eligible";
  if (["noteligible", "no", "false", "0", "ineligible"].includes(raw))
    return "Not Eligible";
  // An absent/unknown decision is not the same as an explicit Eligible choice.
  return "Pending";
}

function shapeEligibilityRow(row, master, locations = []) {
  const eligibilityStatus = eligibilityStatusOf(row);
  return {
    ...master,
    ...row,
    emp_id: String(master.emp_id || row.emp_id || ""),
    empId: String(master.emp_id || row.emp_id || ""),
    name: String(master.emp_name || master.name || ""),
    designation: String(master.designation || ""),
    // Eligibility_List rows can contain a blank/stale location field. Always
    // display the canonical location from the linked Employee_Master record.
    location: employeeLocationName(master, locations),
    department: String(master.department || ""),
    organization: String(master.department || ""),
    doj: master.joining_date || master.date_of_join || "",
    joining_date: master.joining_date || "",
    status: String(master.emp_status || master.status || "Active"),
        workStatus: String(master.work_status || master.employment_status || master.employee_status || ""),
        workStatus: String(master.work_status || master.employment_status || master.employee_status || ""),
    eligibility_status: eligibilityStatus,
    eligible_status: eligibilityStatus,
    eligibleReason: String(row.eligibility_reason || ""),
    eligible_reason: String(row.eligibility_reason || ""),
    eligibilitySource: String(row.eligibility_source || "Criteria"),
    changeTag: String(row.change_tag || ""),
    eligibilityUpdatedAt: row.eligibility_updated_at || row.MODIFIEDTIME || "",
    manualOverride:
      String(row.eligibility_source || "").toLowerCase() === "manual",
    eligibilityRowId: rowId(row),
    employeeMasterRowId: String(master.ROWID || master.rowid || ""),
    appraisalCycleId: String(row.appraisal_cycle_id || ""),
  };
}

// Eligibility records are never reconstructed from audit or Appraisal_Sheet.
// Apply Criteria is the explicit operation that creates cycle roster rows.

async function getEligibilityRows(tables, cycle, actor = "") {
  const synced = {};
  if (
    String(cycle.status || "")
      .trim()
      .toLowerCase() === "active" &&
    !cycle.archived
  ) {
    await syncEligibilityRows(tables, cycle, actor, synced);
  }
  // When the sync wrote nothing, the rows it read are still current.
  const [masterRows, eligibilityRows, locations] =
    synced.masterRows && !synced.changed
      ? [
          synced.masterRows,
          synced.eligibilityRows,
          await getAllRows(tables.locations),
        ]
      : await Promise.all([
          getAllRows(tables.employeeMaster),
          getAllRows(tables.eligibility),
          getAllRows(tables.locations),
        ]);
  const masterById = new Map(
    masterRows.map((row) => [String(row.ROWID || row.rowid || ""), row]),
  );
  const masterByEmpId = new Map(
    masterRows
      .map((row) => [
        String(row.emp_id || "")
          .trim()
          .toLowerCase(),
        row,
      ])
      .filter(([empId]) => empId),
  );
  // Eligibility_List is the source of truth for the selected cycle.
  // Never repopulate it from audit criteria or Appraisal_Sheet on GET.
  const rowsForDisplay = eligibilityRows;
  const records = rowsForDisplay
    .filter((row) => referenceId(row.appraisal_cycle_id) === String(cycle.id))
    .map((row) => {
      const master =
        masterById.get(String(row.employee_master_id || "")) ||
        masterByEmpId.get(
          String(row.emp_id || "")
            .trim()
            .toLowerCase(),
        );
      // Defence in depth: never display a row whose linked Employee_Master
      // record belongs to a different location than the selected cycle.
      return master && inCycleLocation(cycle, master, locations)
        ? shapeEligibilityRow(row, master, locations)
        : null;
    })
    .filter(Boolean);
  return {
    records,
    // The criteria panel / Add Employee picker must use the same location
    // roster as this cycle, not the complete global Employee_Master table.
    masterRecords: masterRows.filter((master) =>
      inCycleLocation(cycle, master, locations),
    ),
    // Closed cycles do not run the Active-cycle sync. Read the persisted
    // Apply marker / Criteria-sourced rows instead of reporting false and
    // prompting HR to generate a list that already exists.
    criteriaApplied:
      records.length > 0 ||
      (await eligibilityCriteriaWasApplied(tables, cycle.id, rowsForDisplay)),
  };
}

async function saveEligibilityRow(tables, body, actor) {
  const cycleId = String(body.cycleId || body.appraisal_cycle_id || "").trim();
  const empId = String(body.empId || body.emp_id || "").trim();
  if (!cycleId || !empId)
    throw new ApiError("Appraisal cycle and employee ID are required.", 400);

  const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
  const cycle = cycles.find((item) => item.id === cycleId);
  if (!cycle)
    throw new ApiError("The selected appraisal cycle was not found.", 404);
  if (
    String(cycle.status || "")
      .trim()
      .toLowerCase() !== "active" ||
    cycle.archived ||
    cycle.hidden
  ) {
    throw new ApiError(
      "Eligibility can be changed only for the Active appraisal cycle.",
      409,
    );
  }

  const [masters, locations] = await Promise.all([
    getAllRows(tables.employeeMaster),
    getAllRows(tables.locations),
  ]);
  const master = masters.find(
    (row) =>
      String(row.emp_id || "")
        .trim()
        .toLowerCase() === empId.toLowerCase(),
  );
  if (!master)
    throw new ApiError(
      `Employee ${empId} was not found in Employee Master.`,
      404,
    );
  if (
    String(master.emp_status || master.status || "Active")
      .trim()
      .toLowerCase() !== "active"
  ) {
    throw new ApiError(
      "Only Active employees can be saved in Eligibility List.",
      409,
    );
  }

  const masterId = String(master.ROWID || master.rowid || "");
  const rows = await getAllRows(tables.eligibility);
  const existing = rows.find(
    (row) =>
      referenceId(row.appraisal_cycle_id) === cycleId &&
      lookupReferenceValues(row.employee_master_id).includes(String(masterId)),
  );
  if (!existing && !inCycleLocation(cycle, master, locations)) {
    throw new ApiError(
      `${empId} works in ${String(master.location || master.work_location || "another location").trim()}; this cycle is for ${cycle.location}.`,
      409,
    );
  }
  const rawEligible = String(body.eligible_status || body.eligible || "")
    .trim()
    .toLowerCase();
  const eligible = ["eligible", "yes", "true"].includes(rawEligible)
    ? "Eligible"
    : ["not eligible", "noteligible", "no", "false"].includes(rawEligible)
      ? "Not Eligible"
      : "";
  if (!eligible)
    throw new ApiError("Eligibility must be Eligible or Not Eligible.", 400);

  const source =
    String(body.source || body.eligibility_source || "Manual")
      .trim()
      .toLowerCase() === "criteria"
      ? "Criteria"
      : "Manual";
  const now = nowLocal();
  const row = {
    ...(existing ? { ROWID: rowId(existing) } : {}),
    appraisal_cycle_id: cycleId,
    employee_master_id: masterId,
    emp_id: empId,
    eligibility_status: eligible,
    eligibility_reason: String(body.reason || body.eligibility_reason || "")
      .trim()
      .slice(0, 50),
    eligibility_source: source,
    change_tag: existing ? "Changed" : "New",
    evaluated_at: now,
    updated_by: String(actor || "Unknown user").slice(0, 60),
    eligibility_updated_at: now,
  };
  const saved = existing
    ? await tables.eligibility.updateRow(row)
    : await tables.eligibility.insertRow(row);
  if (
    eligible === "Eligible" &&
    String(cycleProcessOf(cycle)).toLowerCase() === "exceptional"
  ) {
    await showInAnnualExceptionalTab(tables, {
      cycles,
      masters: [master],
      locations,
      eligibilityRows: rows,
      actor,
    });
  }
  return shapeEligibilityRow({ ...row, ...(saved || {}) }, master);
}

async function saveEligibilityRowsBatch(tables, body, actor) {
  const cycleId = String(body.cycleId || body.appraisal_cycle_id || "").trim();
  const records = Array.isArray(body.records) ? body.records : [];
  if (!cycleId || !records.length)
    throw new ApiError(
      "Appraisal cycle and eligibility records are required.",
      400,
    );

  const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
  const cycle = cycles.find((item) => item.id === cycleId);
  if (!cycle)
    throw new ApiError("The selected appraisal cycle was not found.", 404);
  if (
    String(cycle.status || "")
      .trim()
      .toLowerCase() !== "active" ||
    cycle.archived ||
    cycle.hidden
  ) {
    throw new ApiError(
      "Eligibility can be changed only for the Active appraisal cycle.",
      409,
    );
  }

  const [masters, allEligibility, locations] = await Promise.all([
    getAllRows(tables.employeeMaster),
    getAllRows(tables.eligibility),
    getAllRows(tables.locations),
  ]);
  const masterByEmpId = new Map(
    masters.map((row) => [
      String(row.emp_id || "")
        .trim()
        .toLowerCase(),
      row,
    ]),
  );
  const existingByMasterId = new Map(
    allEligibility
      .filter((row) => String(row.appraisal_cycle_id || "") === cycleId)
      .map((row) => [String(row.employee_master_id || ""), row]),
  );
  const results = new Array(records.length);
  const inserts = [];
  const updates = [];

  records.forEach((record, index) => {
    const empId = String(record.empId || record.emp_id || "").trim();
    try {
      if (!empId) throw new ApiError("Employee ID is required.", 400);
      const master = masterByEmpId.get(empId.toLowerCase());
      if (!master)
        throw new ApiError(
          `Employee ${empId} was not found in Employee Master.`,
          404,
        );
      if (
        String(master.emp_status || master.status || "Active")
          .trim()
          .toLowerCase() !== "active"
      ) {
        throw new ApiError(
          "Only Active employees can be saved in Eligibility List.",
          409,
        );
      }
      if (
        !existingByMasterId.has(String(master.ROWID || master.rowid || "")) &&
        !inCycleLocation(cycle, master, locations)
      ) {
        throw new ApiError(
          `${empId} works in ${String(master.location || master.work_location || "another location").trim()}; this cycle is for ${cycle.location}.`,
          409,
        );
      }
      const rawEligible = String(
        record.eligible_status || record.eligible || "",
      )
        .trim()
        .toLowerCase();
      const eligible = ["eligible", "yes", "true"].includes(rawEligible)
        ? "Eligible"
        : ["not eligible", "noteligible", "no", "false"].includes(rawEligible)
          ? "Not Eligible"
          : "";
      if (!eligible)
        throw new ApiError(
          "Eligibility must be Eligible or Not Eligible.",
          400,
        );

      const masterId = String(master.ROWID || master.rowid || "");
      const existing = existingByMasterId.get(masterId);
      const sourceValue = String(record.source || body.source || "Manual")
        .trim()
        .toLowerCase();
      const source =
        sourceValue === "criteria"
          ? "Criteria"
          : sourceValue === "system"
            ? "System"
            : "Manual";
      const now = nowLocal();
      const row = {
        ...(existing ? { ROWID: rowId(existing) } : {}),
        appraisal_cycle_id: cycleId,
        employee_master_id: masterId,
        emp_id: empId,
        eligibility_status: eligible,
        eligibility_reason: String(
          record.reason || record.eligibility_reason || "",
        )
          .trim()
          .slice(0, 50),
        eligibility_source: source,
        change_tag: existing ? "Changed" : "New",
        evaluated_at: now,
        updated_by: String(actor || "Unknown user").slice(0, 60),
        eligibility_updated_at: now,
      };
      const item = { index, empId, master, row, existing };
      if (existing) updates.push(item);
      else inserts.push(item);
    } catch (error) {
      results[index] = {
        empId,
        ok: false,
        reason: error?.message || "Eligibility save failed.",
      };
    }
  });

  const writeBatches = async (items, mode) => {
    // Eligibility updates are cycle-critical. Write each row individually so
    // a partially accepted Data Store batch cannot silently leave some rows
    // Pending while the UI believes the entire batch succeeded.
    for (const item of items) {
      try {
        const stored =
          mode === "update"
            ? await tables.eligibility.updateRow(item.row)
            : await tables.eligibility.insertRow(item.row);
        results[item.index] = {
          empId: item.empId,
          ok: true,
          data: shapeEligibilityRow(
            { ...item.row, ...(stored || {}) },
            item.master,
          ),
        };
      } catch (error) {
        results[item.index] = {
          empId: item.empId,
          ok: false,
          reason: error?.message || "Eligibility save failed.",
        };
      }
    }
  };

  await writeBatches(inserts, "insert");
  await writeBatches(updates, "update");
  const rows = results.map(
    (row, index) =>
      row || {
        empId: String(records[index]?.empId || records[index]?.emp_id || ""),
        ok: false,
        reason: "Eligibility record was not processed.",
      },
  );
  const saved = rows.filter((row) => row.ok).length;
  return {
    cycleId,
    saved,
    failed: rows.length - saved,
    total: rows.length,
    rows,
  };
}

function toCatalystDate(value) {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const raw = String(value).trim();
  if (!raw) return "";

  // Catalyst Date columns expect YYYY-MM-DD, not an empty string or timestamp.
  const iso = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/);
  if (iso) return iso[1];

  const dmy = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    ) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime())
    ? ""
    : parsed.toISOString().slice(0, 10);
}

function normalizePersonKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// Returns a function that turns any reference to an employee - Employee_Master
// ROWID, "EMP002 - Ashok Kumar", "EMP002", or a name / email - into their
// Employee ID ("EMP002"), or "" when it matches no one. A name or email only
// counts when exactly one employee has it, so an ambiguous name never picks
// the wrong person. The lookups are built once for a whole Generate run.
function employeeIdResolver(masterRows) {
  const byRowId = new Map();
  const byEmpId = new Map();
  const byOther = new Map();
  masterRows.forEach((row) => {
    const empId = String(row.emp_id || "").trim();
    if (!empId) return;
    const rowIdValue = String(row.ROWID || row.rowid || "");
    if (rowIdValue) byRowId.set(rowIdValue, empId);
    const idKey = normalizePersonKey(empId);
    if (!byEmpId.has(idKey)) byEmpId.set(idKey, empId);
    new Set(
      [row.name, row.emp_name, row.full_name, row.email_id, row.email]
        .map(normalizePersonKey)
        .filter(Boolean),
    ).forEach((key) => {
      byOther.set(
        key,
        byOther.has(key) && byOther.get(key) !== empId ? null : empId,
      );
    });
  });
  return (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    return (
      byRowId.get(raw) ||
      byEmpId.get(normalizePersonKey(raw.split(/\s+-\s+/)[0])) ||
      byOther.get(normalizePersonKey(raw)) ||
      ""
    );
  };
}

// STRICT version of employeeIdResolver, used for the Comp Manager. A person
// counts only when they really exist in Employee_Master:
//   - an Employee_Master ROWID or an Employee ID ("EMP002") that exists;
//   - "EMP002 - Ashok Kumar": the ID must exist AND the name must be the same
//     as that employee's name in Employee_Master (otherwise it is not them);
//   - a bare name / email that belongs to exactly one employee.
// Anything else returns "" (not assigned). Nothing is ever kept as free text.
function strictEmployeeIdResolver(masterRows) {
  const nameKey = (v) =>
    String(v || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const byRowId = new Map();
  const byEmpId = new Map();
  const nameOfId = new Map();
  const byOther = new Map();
  masterRows.forEach((row) => {
    const empId = String(row.emp_id || "").trim();
    if (!empId) return;
    const rowIdValue = String(row.ROWID || row.rowid || "");
    if (rowIdValue) byRowId.set(rowIdValue, empId);
    const idKey = normalizePersonKey(empId);
    if (!byEmpId.has(idKey)) {
      byEmpId.set(idKey, empId);
      nameOfId.set(idKey, nameKey(row.emp_name || row.name || row.full_name));
    }
    new Set(
      [row.name, row.emp_name, row.full_name, row.email_id, row.email]
        .map(nameKey)
        .filter(Boolean),
    ).forEach((key) => {
      byOther.set(
        key,
        byOther.has(key) && byOther.get(key) !== empId ? null : empId,
      );
    });
  });
  return (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    if (byRowId.has(raw)) return byRowId.get(raw);
    const pair = raw.match(/^\s*(.+?)\s+-\s+(.+?)\s*$/);
    if (pair) {
      const idKey = normalizePersonKey(pair[1]);
      const id = byEmpId.get(idKey);
      const masterName = nameOfId.get(idKey);
      return id && masterName && nameKey(pair[2]) === masterName ? id : "";
    }
    return (
      byEmpId.get(normalizePersonKey(raw)) || byOther.get(nameKey(raw)) || ""
    );
  };
}

function resolveEmployeeReference(value, masterRows) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const exactRowId = masterRows.find(
    (row) => String(row.ROWID || row.rowid || "") === raw,
  );
  if (exactRowId) return String(exactRowId.ROWID || exactRowId.rowid);

  const key = normalizePersonKey(raw);
  // Delegation values are "EMP002 - Ashok Kumar": match the employee ID part.
  const empIdKey = normalizePersonKey(raw.split(/\s+-\s+/)[0]);
  const byEmpId = masterRows.find(
    (row) => normalizePersonKey(row.emp_id) === empIdKey,
  );
  if (byEmpId) return String(byEmpId.ROWID || byEmpId.rowid || "");
  const matched = masterRows.find((row) => {
    const candidates = [
      row.emp_id,
      row.employee_id,
      row.name,
      row.emp_name,
      row.full_name,
      row.email_id,
      row.email,
      row.appraiser_tech_ed,
    ];
    return candidates.some(
      (candidate) => normalizePersonKey(candidate) === key,
    );
  });
  return matched ? String(matched.ROWID || matched.rowid || "") : "";
}

/* ---------- Archive: Appraisal Sheet -> Payroll Data ----------
   Archiving a cycle moves its final Appraisal Sheet values into that cycle's
   Payroll_Data row per employee (upsert on employee + cycle), keeps a full
   copy of every sheet row in Appraisal_Audit (source "sheet_archive"), then
   removes the cycle's Appraisal_Sheet rows. The next cycle reads its previous
   values (PB / RB to be paid, target PB, previous CTC) from this payroll row.
   Nothing is removed unless every row was written to Payroll_Data first. */
const SHEET_ARCHIVE_SOURCE = "sheet_archive";
// ---- Hike % <-> Hike Amount (same rule as src/lib/hike-math.js) ----
function roundHikePct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return (
    (Math.sign(n) * Math.round(Number((Math.abs(n) * 100).toFixed(6)))) / 100
  );
}
function hikePctFromAmount(base, amount) {
  const b = Number(base) || 0;
  return b ? roundHikePct(((Number(amount) || 0) / b) * 100) : 0;
}
// Typed Hike %: amount = base x % / 100, rounded to the nearest 100 (half rounds up).
function hikeAmountFromPct(base, pct) {
  const hundreds = Number(
    (((Number(base) || 0) * (Number(pct) || 0)) / 100 / 100).toFixed(8),
  );
  return Math.round(hundreds) * 100;
}

const SHEET_ARCHIVE_MARK = "Appraisal Sheet moved to Payroll Data";

function sheetNumber(row, column) {
  const raw = row[column];
  if (raw === undefined || raw === null || String(raw).trim() === "")
    return null;
  const value = Number(String(raw).replace(/[₹,%\s]/g, ""));
  return Number.isFinite(value) ? value : null;
}

// Catalyst BIGINT money columns store whole rupees. Excel may provide
// values as decimal strings (for example "12,331,203.00"), and arithmetic
// can introduce tiny floating-point fractions. Normalize to the nearest rupee
// before sending the value to Catalyst.
function bigintMoneyValue(raw, fieldName) {
  if (raw === undefined || raw === null || String(raw).trim() === "")
    return null;
  const cleaned = String(raw).replace(/[₹,\s]/g, "").trim();
  const value = Number(cleaned);
  if (!Number.isFinite(value)) {
    throw new ApiError(
      `${fieldName} must be a valid numeric amount.`,
      400,
    );
  }
  const wholeRupees = Math.round(value);
  if (!Number.isSafeInteger(wholeRupees)) {
    throw new ApiError(
      `${fieldName} exceeds the supported integer range.`,
      400,
    );
  }
  return wholeRupees;
}

// Appraisal_Sheet columns -> Payroll_Data columns for one employee.
function payrollValuesFromSheet(row) {
  const base = sheetNumber(row, "current_annual_base_pay");
  const hikeAmount = sheetNumber(row, "hike_amount");
  const hikePct = sheetNumber(row, "hike_pct");
  const pb = sheetNumber(row, "allocated_pb_amount");
  const pbInstallment = sheetNumber(row, "pb_installment");
  const rb = sheetNumber(row, "new_rb");
  const joining = sheetNumber(row, "joining_bonus");
  const targetNext = sheetNumber(row, "target_pb_next_year");
  const criteria = String(
    row.target_PB_criteria ?? row.target_pb_criteria ?? "",
  ).trim();
  const values = {};
  if (base !== null) values.current_annual_base_pay = base;
  if (hikeAmount !== null) values.hike_amount = Math.round(hikeAmount);
  if (hikePct !== null) values.hike_pct = hikePct;
  const newBase = base !== null ? base + (hikeAmount || 0) : null;
  if (newBase !== null) values.new_base_pay = newBase;
  // PB / RB decided in this cycle are what the next cycle shows as "to be paid".
  if (pb !== null) {
    values.performance_bonus = Math.round(pb);
    values.pb_to_be_paid = pb;
  }
  // Preserve this cycle's PB installment separately from the prior-cycle PB month.
  if (pbInstallment !== null) values.pb_installment = pbInstallment;
  if (rb !== null) {
    values.retention_bonus = Math.round(rb);
    values.rb_to_be_paid = rb;
  }
  if (joining !== null) values.joining_bonus = Math.round(joining);
  if (pb !== null || rb !== null || joining !== null) {
    values.total_bonus = Math.round((pb || 0) + (rb || 0) + (joining || 0));
  }
  if (newBase !== null)
    values.total_CTC_with_rewards = newBase + (pb || 0) + (rb || 0);
  if (targetNext !== null)
    values.target_performance_bonus_for_next_year = targetNext;
  if (criteria) values.target_pb_criteria = criteria.slice(0, 100);
  const name = String(row.name || "").trim();
  if (name) values.emp_name = name.slice(0, 100);
  return values;
}

// Copies a cycle's Delegation (Comp Manager / Appraiser Tech ED per employee)
// into Previous_Delegation, where the next cycle's Delegation screen reads its
// Previous columns. Upsert on employee + cycle, so archiving again or an
// earlier Historical Import never duplicates rows. Delegation is kept.
async function copyDelegationToHistory(tables, cycle, actor) {
  const ref = (value) =>
    String(
      value && typeof value === "object"
        ? (value.ROWID ?? value.rowid ?? value.id ?? "")
        : (value ?? ""),
    ).trim();
  const cycleId = String(cycle.id);
  const [delegationRows, historyRows] = await Promise.all([
    getAllRows(tables.delegation),
    getAllRows(tables.previousDelegation),
  ]);
  // Newest Delegation row per employee wins when duplicates exist.
  const latest = new Map();
  delegationRows
    .filter((row) => ref(row.cycle_id) === cycleId && ref(row.emp_id))
    .sort((a, b) =>
      String(a.MODIFIEDTIME || "").localeCompare(String(b.MODIFIEDTIME || "")),
    )
    .forEach((row) => latest.set(ref(row.emp_id), row));
  if (!latest.size) return { copied: 0, inserted: 0, updated: 0 };

  const historyByMaster = new Map();
  historyRows
    .filter((row) => ref(row.cycle_id) === cycleId)
    .forEach((row) => historyByMaster.set(ref(row.emp_id), row));
  const now = nowLocal();
  const inserts = [];
  const updates = [];
  latest.forEach((row, masterId) => {
    const values = {
      cycle_id: cycleId,
      emp_id: masterId,
      comp_manager: String(row.comp_manager || "")
        .trim()
        .slice(0, 100),
      appraiser_tech_ed: String(row.appraiser_tech_ed || "")
        .trim()
        .slice(0, 100),
      updated_by: String(actor || "").slice(0, 100),
      updated_at: now,
    };
    const existing = historyByMaster.get(masterId);
    if (existing) updates.push({ ROWID: rowId(existing), ...values });
    else inserts.push(values);
  });
  for (let index = 0; index < updates.length; index += 100) {
    await tables.previousDelegation.updateRows(
      updates.slice(index, index + 100),
    );
  }
  for (let index = 0; index < inserts.length; index += 100) {
    await tables.previousDelegation.insertRows(
      inserts.slice(index, index + 100),
    );
  }
  return {
    copied: latest.size,
    inserted: inserts.length,
    updated: updates.length,
  };
}

// beforeWrite (optional) runs once the sheet has passed its checks and
// before anything is written, so a failed check still changes nothing.
async function moveSheetToPayroll(tables, cycle, actor, beforeWrite = null) {
  const ref = (value) =>
    String(
      value && typeof value === "object"
        ? (value.ROWID ?? value.rowid ?? value.id ?? "")
        : (value ?? ""),
    ).trim();
  const [sheetRows, payrollRows, masterRows] = await Promise.all([
    getAllRows(tables.employees),
    getAllRows(tables.payroll),
    getAllRows(tables.employeeMaster),
  ]);
  const cycleRows = sheetRows.filter(
    (row) => ref(row.cycle_id) === String(cycle.id),
  );
  if (!cycleRows.length)
    return { moved: 0, inserted: 0, updated: 0, removed: 0 };

  const masterIdByEmpId = new Map(
    masterRows.map((row) => [
      String(row.emp_id || "")
        .trim()
        .toLowerCase(),
      rowId(row),
    ]),
  );
  const payrollByMaster = new Map();
  payrollRows
    .filter((row) => ref(row.appraisal_cycle_name) === String(cycle.id))
    .forEach((row) => payrollByMaster.set(ref(row.emp_id), row));

  const missing = [];
  const inserts = [];
  const updates = [];
  const seen = new Set();
  for (const row of cycleRows) {
    const masterId =
      ref(row.emp_master_row_id) ||
      masterIdByEmpId.get(
        String(row.emp_id || "")
          .trim()
          .toLowerCase(),
      ) ||
      "";
    if (!masterId) {
      missing.push(String(row.emp_id || rowId(row)));
      continue;
    }
    // Duplicate sheet rows for one employee: the first one written wins.
    if (seen.has(masterId)) continue;
    seen.add(masterId);
    const values = {
      ...payrollValuesFromSheet(row),
      // Payroll_Data stores the appraisal year in fy_year; History reads
      // appraisal_year first and falls back to this existing column.
      fy_year: String(cycle.name || "").slice(0, 20),
      emp_id: masterId,
      appraisal_cycle_name: String(cycle.id),
    };
    const existing = payrollByMaster.get(masterId);
    if (existing) updates.push({ ROWID: rowId(existing), ...values });
    else inserts.push(values);
  }
  if (missing.length) {
    throw new ApiError(
      `Cannot archive ${cycle.name}: ${missing.length} Appraisal Sheet row(s) have no Employee Master record (${missing.slice(0, 10).join(", ")}). Nothing was changed.`,
      409,
    );
  }
  if (beforeWrite) await beforeWrite();

  // 1. Full copy of every sheet row, so nothing on the sheet is lost.
  const now = nowLocal();
  const snapshots = cycleRows.map((row) => ({
    emp_id: String(row.emp_id || "").slice(0, 10),
    employee_name: String(row.name || "").slice(0, 30),
    field_name: "Sheet archived",
    old_value: "",
    new_value: "",
    changed_by: String(actor || "").slice(0, 50),
    changed_at: now,
    source: SHEET_ARCHIVE_SOURCE,
    batch_id: String(cycle.id),
    appraisal_year: String(cycle.name || "").slice(0, 30),
    details: JSON.stringify({
      kind: "sheet-archive",
      cycleId: cycle.id,
      cycleName: cycle.name,
      row,
    }).slice(0, 10000),
  }));
  for (let index = 0; index < snapshots.length; index += 100) {
    await tables.audit.insertRows(snapshots.slice(index, index + 100));
  }

  // 2. Final values into Payroll_Data (upsert on employee + cycle).
  for (let index = 0; index < updates.length; index += 100) {
    await tables.payroll.updateRows(updates.slice(index, index + 100));
  }
  for (let index = 0; index < inserts.length; index += 100) {
    await tables.payroll.insertRows(inserts.slice(index, index + 100));
  }

  // 3. Remove the cycle's rows from the Appraisal Sheet.
  const ids = cycleRows.map(rowId).filter(Boolean);
  for (let index = 0; index < ids.length; index += 100) {
    await tables.employees.deleteRows(ids.slice(index, index + 100));
  }
  return {
    moved: cycleRows.length,
    inserted: inserts.length,
    updated: updates.length,
    removed: ids.length,
  };
}

// Delegation can hold more than one row for an employee and cycle. Every
// reader in Generate must use the same one: the most recently saved row
// (updated_at / MODIFIEDTIME, then the later ROWID).
function delegationTime(value) {
  // Catalyst system times look like "2026-12-03 10:15:30:123"; updated_at is
  // written by different functions in different shapes. Normalise to ms.
  const text = String(value ?? "").trim();
  if (!text) return 0;
  const m = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  const parsed = Date.parse(m ? m[1] + "T" + m[2] + "Z" : text);
  return Number.isFinite(parsed) ? parsed : 0;
}
function delegationRecency(row) {
  return (
    delegationTime(row?.MODIFIEDTIME ?? row?.modifiedtime) ||
    delegationTime(row?.updated_at) ||
    delegationTime(row?.CREATEDTIME ?? row?.createdtime)
  );
}
function isNewerDelegationRow(candidate, current) {
  if (!current) return true;
  const a = delegationRecency(candidate);
  const b = delegationRecency(current);
  if (a !== b) return a > b;
  return (
    Number(candidate?.ROWID || candidate?.rowid || 0) >=
    Number(current?.ROWID || current?.rowid || 0)
  );
}

// Compare a value already stored on a sheet row with the value generation
// would write, ignoring type/format noise (number vs text, date vs date-time).
function sameSheetValue(stored, next) {
  const a =
    stored === undefined || stored === null ? "" : String(stored).trim();
  const b = next === undefined || next === null ? "" : String(next).trim();
  if (a === b) return true;
  if (
    a !== "" &&
    b !== "" &&
    Number.isFinite(Number(a)) &&
    Number.isFinite(Number(b))
  ) {
    // Whole numbers of 16+ digits (for example the 17-digit Employee_Master
    // ROWID stored in Appraiser Tech-ED) cannot be compared as numbers: two
    // different IDs that are close together round to the same number, so a
    // changed Tech-ED looked "unchanged" and Generate said "up to date".
    // The values already differ as text, so treat them as different.
    if (/^[+-]?\d{16,}$/.test(a) || /^[+-]?\d{16,}$/.test(b)) return false;
    return Number(a) === Number(b);
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(a) && /^\d{4}-\d{2}-\d{2}/.test(b)) {
    return a.slice(0, 10) === b.slice(0, 10);
  }
  return false;
}

/* Validate Designation Master before any Appraisal_Sheet writes.
   Mirrors designationmasterapi's read-only appraisal rules: S/M/G require
   active mapped next designations; F (Free Select) is complete by definition. */
async function validateGenerationDesignations(
  tables,
  cycle,
  eligibleRows,
  employeeMasterById,
) {
  let designationRows;
  try {
    designationRows = await getAllRows(tables.designations);
  } catch (primaryError) {
    try {
      designationRows = await getAllRows(tables.designationFallback);
    } catch (fallbackError) {
      throw new ApiError(
        "Designation Master could not be checked. Verify that its Designations table is available before generating the Appraisal Sheet.",
        409,
      );
    }
  }
  const [nextRows, groupRows, memberRows, configRows] = await Promise.all([
    getAllRows(tables.designationNext),
    getAllRows(tables.designationGroups),
    getAllRows(tables.designationGroupMembers),
    getAllRows(tables.designationConfig),
  ]);
  // Exceptional cycles reuse the same-year Annual designation rules.
  // Designation Master auto-sync can create blank rows for a new Exceptional
  // cycle; those rows are not a second set of HR-configured promotion rules.
  let designationCycleId = String(cycle.id);
  if (cycleTypeOf(cycle.name) === "Exceptional") {
    const cycleRows = (await getAllRows(tables.cycles)).map(normalizeCycle);
    const annualSource = cycleRows
      .filter(
        (candidate) =>
          cycleTypeOf(candidate.name) === "Annual" &&
          cycleYear(candidate) === cycleYear(cycle) &&
          cycleLocationKey(candidate) === cycleLocationKey(cycle) &&
          !candidate.archived &&
          !candidate.hidden,
      )
      .sort(
        (a, b) => Number(b.status === "Active") - Number(a.status === "Active"),
      )[0];
    if (annualSource?.id) designationCycleId = String(annualSource.id);
  }
  const cycleId = designationCycleId;
  const inCycle = designationRows.filter(
    (row) => String(row.cycle_id || "") === cycleId,
  );
  const active = (row) =>
    !["inactive", "false", "0", "no"].includes(
      String(row.status ?? "Active")
        .trim()
        .toLowerCase(),
    );
  const ref = (value) => {
    if (value && typeof value === "object")
      return String(
        value.ROWID ?? value.rowid ?? value.id ?? value.value ?? "",
      ).trim();
    return String(value ?? "").trim();
  };
  const options = { S: false, M: false, G: false, F: false };
  configRows.forEach((row) => {
    const type = String(row.type || "")
      .trim()
      .toUpperCase();
    if (Object.prototype.hasOwnProperty.call(options, type)) {
      options[type] = active(row);
    }
  });
  if (!configRows.length)
    Object.keys(options).forEach((type) => {
      options[type] = true;
    });

  const byName = new Map();
  const byId = new Map(
    inCycle.map((row) => [String(row.ROWID || row.rowid || ""), row]),
  );
  inCycle.forEach((row) => {
    const name = String(row.name || "")
      .trim()
      .toLowerCase();
    if (name && !byName.has(name)) byName.set(name, row);
  });
  const groupMembers = new Map();
  memberRows.forEach((row) => {
    const groupId = ref(row.group_id);
    if (!groupMembers.has(groupId)) groupMembers.set(groupId, []);
    groupMembers.get(groupId).push(ref(row.des_id));
  });
  const missing = [];
  eligibleRows.forEach((employee) => {
    const masterId = String(employee.employeeMasterRowId || "");
    const master = employeeMasterById.get(masterId);
    const designation = String(
      employee.designation || master?.designation || "",
    ).trim();
    const row = byName.get(designation.toLowerCase());
    if (!designation || !row || !active(row)) {
      missing.push({
        empId: String(employee.empId || ""),
        designation,
        reason: "not present as an active designation in Designation Master",
      });
      return;
    }
    const type = String(row.next_type || "")
      .trim()
      .toUpperCase();
    if (!type || !options[type]) {
      missing.push({
        empId: String(employee.empId || ""),
        designation,
        reason: "next designation type is not configured or enabled",
      });
      return;
    }
    if (type === "F") return;
    let nextIds = [];
    if (type === "S") {
      const id = ref(row.single_next_designation);
      if (id) nextIds = [id];
    } else if (type === "M") {
      nextIds = nextRows
        .filter(
          (item) =>
            ref(item.designation_id) === String(row.ROWID || row.rowid || ""),
        )
        .map((item) => ref(item.next_id));
    } else if (type === "G") {
      const groupId = ref(row.group_id);
      const groupExists = groupRows.some(
        (item) =>
          String(item.ROWID || item.rowid || "") === groupId && active(item),
      );
      if (groupExists) nextIds = groupMembers.get(groupId) || [];
    }
    const hasActiveNext = nextIds.some((id) => {
      const next = byId.get(id);
      return Boolean(next && active(next));
    });
    if (!hasActiveNext) {
      missing.push({
        empId: String(employee.empId || ""),
        designation,
        reason:
          "no active next designation is mapped (or the mapped designation is inactive)",
      });
    }
  });
  if (missing.length) {
    const details = missing
      .slice(0, 30)
      .map(
        (item) =>
          `${item.empId || "Unknown employee"} — ${item.designation || "Blank designation"} (${item.reason})`,
      );
    throw new ApiError(
      `Designation Master validation failed for ${missing.length} eligible employee(s): ${details.join("; ")}${missing.length > 30 ? "; ..." : ""}. Update Designation Master and map a next designation or choose Free Select.`,
      409,
    );
  }
}

async function generateAppraisalSheet(
  tables,
  cycle,
  actor,
  writeDeadline = 0,
  options = {},
) {
  if (!cycle?.id)
    throw new ApiError(
      "Select an appraisal cycle before generating the sheet.",
      400,
    );
  if (
    String(cycle.status || "")
      .trim()
      .toLowerCase() !== "active" ||
    cycle.archived ||
    cycle.hidden
  ) {
    throw new ApiError(
      "Generate the Appraisal Sheet only for the Active appraisal cycle.",
      409,
    );
  }

  const eligibilityResult = await getEligibilityRows(tables, cycle, actor);
  const cycleEligibilityRows = eligibilityResult.records;
  // Only employees whose decision is still Pending should block generation.
  // Explicit Not Eligible decisions are valid and are intentionally excluded
  // from the generated sheet; legacy eligible_status/eligibility aliases are
  // normalized by eligibilityStatusOf() as well.
  const pendingRows = cycleEligibilityRows.filter(
    (row) => eligibilityStatusOf(row) === "Pending",
  );
  if (pendingRows.length) {
    const pendingIds = pendingRows
      .map((row) => String(row.empId || row.emp_id || "").trim())
      .filter(Boolean);
    const sample = pendingIds.length
      ? ` Pending employee IDs: ${pendingIds.slice(0, 20).join(", ")}${pendingIds.length > 20 ? ", ..." : ""}.`
      : "";
    throw new ApiError(
      `Apply eligibility criteria for this cycle before generating the Appraisal Sheet. ${pendingRows.length} active employee(s) still need evaluation.${sample}`,
      409,
    );
  }
  const eligibleRows = cycleEligibilityRows.filter(
    (row) => eligibilityStatusOf(row) === "Eligible",
  );
  if (!eligibleRows.length) {
    throw new ApiError(
      "No eligible active employees were found for this cycle. Check the Eligibility List and criteria.",
      409,
    );
  }
  // Eligibility sync already loaded the complete Employee_Master roster.
  // The route also loaded the cycle master to resolve this cycle. Reuse both
  // snapshots instead of scanning those large tables a second time.
  const employeeMasterRows = Array.isArray(eligibilityResult.masterRecords)
    ? eligibilityResult.masterRecords
    : await getAllRows(tables.employeeMaster);
  const allCycles = Array.isArray(options.allCycles)
    ? options.allCycles
    : (await getAllRows(tables.cycles)).map(normalizeCycle);
  const [sheetRows, payrollRows, feedbackRows, delegationRows, locationRows] =
    await Promise.all([
      getAllRows(tables.employees),
      getAllRows(tables.payroll),
      getAllRows(tables.feedback),
      getAllRows(tables.delegation),
      getAllRows(tables.locations),
    ]);

  // Check saved Tech-ED Delegation before payroll/feedback validation so that
  // an incomplete Delegation is reported directly instead of being masked by
  // a separate missing-feedback error. Employee_Master defaults are not proof
  // that the current cycle's Delegation assignment was saved.
  const readDelegationField = (row, ...names) => {
    const keys = Object.keys(row || {});
    for (const name of names) {
      const actual = keys.find(
        (key) => key.toLowerCase() === String(name).toLowerCase(),
      );
      if (
        actual !== undefined &&
        row[actual] !== null &&
        row[actual] !== undefined
      ) {
        return row[actual];
      }
    }
    return "";
  };
  const normalizeDelegationKey = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase();
  const masterByEmpId = new Map();
  employeeMasterRows.forEach((row) => {
    const id = readDelegationField(row, "emp_id", "employee_id");
    if (id) masterByEmpId.set(normalizeDelegationKey(id), row);
  });
  const currentCycleDelegations = delegationRows.filter(
    (row) =>
      normalizeDelegationKey(
        readDelegationField(row, "cycle_id", "appraisal_cycle_id"),
      ) === normalizeDelegationKey(cycle.id),
  );
  const missingSavedTechEd = [];
  eligibleRows.forEach((employee) => {
    const empId = String(employee.empId || employee.emp_id || "").trim();
    const master = masterByEmpId.get(normalizeDelegationKey(empId));
    const masterId = normalizeDelegationKey(
      employee.employeeMasterRowId ||
        employee.employee_master_row_id ||
        master?.ROWID ||
        master?.rowid,
    );
    const employeeKey = normalizeDelegationKey(empId);
    const saved = currentCycleDelegations
      .filter((row) => {
        const employeeKeys = [
          readDelegationField(row, "emp_id"),
          readDelegationField(row, "employee_id"),
          readDelegationField(row, "emp_master_row_id"),
          readDelegationField(row, "employee_master_row_id"),
        ]
          .map(normalizeDelegationKey)
          .filter(Boolean);
        return (
          (masterId && employeeKeys.includes(masterId)) ||
          (employeeKey && employeeKeys.includes(employeeKey))
        );
      })
      .reduce(
        (latest, row) => (isNewerDelegationRow(row, latest) ? row : latest),
        undefined,
      );
    const techEd = readDelegationField(
      saved,
      "appraiser_tech_ed",
      "appraiser_tech_ed_id",
    );
    // Delegation stores the selected Tech-ED as Employee ID/name text. Resolve
    // it against Employee_Master, but never fall back to a previous cycle.
    if (!saved || !resolveEmployeeReference(techEd, employeeMasterRows)) {
      const employeeName = String(
        employee.name ||
          employee.emp_name ||
          master?.emp_name ||
          master?.name ||
          "",
      ).trim();
      missingSavedTechEd.push(
        employeeName
          ? `${empId} - ${employeeName}`
          : empId || "Unknown employee",
      );
    }
  });
  if (missingSavedTechEd.length) {
    throw new ApiError(
      `Appraisal Sheet cannot be generated. Appraiser Tech-ED is missing or invalid in the current cycle's Delegation for: ${missingSavedTechEd.slice(0, 30).join(", ")}${missingSavedTechEd.length > 30 ? ", ..." : ""}. Save a valid Appraiser Tech-ED assignment in Delegation for every eligible employee.`,
      409,
    );
  }
  const cycleKeys = new Set(
    [cycle.id, cycle.name]
      .map((value) =>
        String(value || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );
  const referenceText = (value) => {
    if (value && typeof value === "object") {
      return String(
        value.ROWID ??
          value.rowid ??
          value.id ??
          value.ID ??
          value.value ??
          value.emp_id ??
          value.employee_id ??
          value.cycle_name ??
          value.appraisal_cycle_name ??
          "",
      ).trim();
    }
    return String(value ?? "").trim();
  };
  // Catalyst field names can preserve Excel header casing (emp_ID,
  // CostCenter_Client). Match aliases case-insensitively.
  const fieldValue = (row, ...names) => {
    const keys = Object.keys(row || {});
    for (const name of names) {
      const actual = keys.find(
        (key) => key.toLowerCase() === String(name).toLowerCase(),
      );
      if (
        actual !== undefined &&
        row[actual] !== null &&
        row[actual] !== undefined
      ) {
        return row[actual];
      }
    }
    return undefined;
  };
  const payrollByMasterId = new Map();
  const payrollBaseSourceByMasterId = new Map();
  const payrollBaseSourceCycleByMasterId = new Map();
  const normalizedCycles = allCycles;
  const cycleByReference = new Map();
  normalizedCycles.forEach((item) => {
    if (item.id) cycleByReference.set(item.id.toLowerCase(), item);
    if (item.name) cycleByReference.set(item.name.toLowerCase(), item);
  });
  const cycleYear = (item) => {
    const match = String(item?.name || "").match(/(?:19|20)\d{2}/);
    return match ? match[0] : "";
  };
  const isNewJoinerCycle = (item) =>
    /new[\s_-]*joiners?/i.test(String(item?.name || ""));
  const isAnnualCycle = (item) => /\bannual\b/i.test(String(item?.name || ""));
  const isArchivedCycle = (item) =>
    Boolean(item?.archived) ||
    String(item?.status || "")
      .trim()
      .toLowerCase() === "archived";
  // A matching global cycle may supply the uploads already used when the
  // location-specific cycles were created. Prefer Archived, but also allow
  // the legacy global cycle when it is Closed (not Archived). This exception
  // is limited below to the same cycle type/year and is never used to populate
  // archived-history panels.
  const isClosedSharedSourceCycle = (item) =>
    String(item?.status || "")
      .trim()
      .toLowerCase() === "closed" && !item?.archived;
  const isAvailableSourceCycle = (item) =>
    !["cancelled", "canceled"].includes(
      String(item?.status || "")
        .trim()
        .toLowerCase(),
    );
  const cycleOrder = (item) => {
    const date = String(item?.effective || item?.end || item?.start || "");
    const year = Number(cycleYear(item)) || 0;
    return [year, date];
  };
  const isBeforeCurrentCycle = (item) => {
    const [itemYear, itemDate] = cycleOrder(item);
    const [currentYear, currentDate] = cycleOrder(cycle);
    return (
      itemYear < currentYear ||
      (itemYear === currentYear &&
        itemDate &&
        currentDate &&
        itemDate < currentDate)
    );
  };
  const currentYear = cycleYear(cycle);
  const canonicalCycleName = cycleNameWithoutLocation(cycle.name)
    .trim()
    .toLowerCase();
  const exceptionalCycle = cycleProcessOf(cycle) === "Exceptional";
  // Exceptional cycles reuse the latest finalized (Archived) Annual
  // cycle for the same location, not an Annual cycle that is still Active.
  // This means Exceptional 2027 uses Annual 2026 while Annual 2027 is Active,
  // and Exceptional 2028 uses Annual 2028 once Annual 2028 is Archived.
  // They never require a separate Payroll or Feedback upload.
  const matchingAnnualSourceCycles = exceptionalCycle
    ? normalizedCycles.filter(
        (item) =>
          String(item.id) !== String(cycle.id) &&
          isAnnualCycle(item) &&
          Number(cycleYear(item)) <= Number(currentYear) &&
          isArchivedCycle(item) &&
          cycleLocationKey(item) === cycleLocationKey(cycle) &&
          isAvailableSourceCycle(item),
      )
    : [];
  const matchingSharedSourceCycles =
    !exceptionalCycle && cycleLocationKey(cycle)
      ? normalizedCycles.filter(
          (item) =>
            String(item.id) !== String(cycle.id) &&
            !cycleLocationKey(item) &&
            isAvailableSourceCycle(item) &&
            cycleNameWithoutLocation(item.name).trim().toLowerCase() ===
              canonicalCycleName &&
            cycleYear(item) === currentYear &&
            cycleTypeOf(item.name) === cycleTypeOf(cycle.name),
        )
      : [];
  // Payroll uploads are table history, not lifecycle-owned data. Exceptional
  // selects the newest Archived Annual cycle at or before its own year for
  // the same location. Active Annual cycles are deliberately never sources.
  // Normal cycles preserve their existing same-type shared-source behavior.
  const sourceCycle =
    (exceptionalCycle ? matchingAnnualSourceCycles : matchingSharedSourceCycles)
      .slice()
      .sort((a, b) => {
        if (exceptionalCycle) {
          const yearDifference = Number(cycleYear(b)) - Number(cycleYear(a));
          if (yearDifference) return yearDifference;
          const aDate = String(a.effective || a.end || a.start || "");
          const bDate = String(b.effective || b.end || b.start || "");
          return bDate.localeCompare(aDate);
        }
        const statusRank = (item) =>
          isArchivedCycle(item)
            ? 3
            : isClosedSharedSourceCycle(item)
              ? 2
              : String(item.status || "")
                    .trim()
                    .toLowerCase() === "active"
                ? 1
                : 0;
        return statusRank(b) - statusRank(a);
      })[0] || null;
  // Matching location cycles share the legacy source data. Keep the
  // explicit option for older callers, but do not require a separate upload
  // or confirmation for the location cycle.
  const reuseExistingCycleData =
    options.reuseExistingCycleData === true || Boolean(sourceCycle);
  const sourceCycleKeys = new Set(
    sourceCycle
      ? [sourceCycle.id, sourceCycle.sourceRowId, sourceCycle.name]
          .map((value) => referenceText(value).toLowerCase())
          .filter(Boolean)
      : [],
  );
  const firstNonEmptyField = (row, ...names) => {
    for (const name of names) {
      const value = fieldValue(row, name);
      const text = referenceText(value);
      if (text) return value;
    }
    return "";
  };
  const payrollRowsWithCycle = payrollRows.map((row) => {
    const rawCycle = referenceText(
      firstNonEmptyField(
        row,
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "cycle_id",
        "cycle_name",
        "appraisal_year",
      ),
    );
    const normalizedCycleKey = rawCycle.toLowerCase();
    const matchedCycle =
      cycleByReference.get(normalizedCycleKey) ||
      normalizedCycles.find((item) =>
        [item.id, item.sourceRowId, item.name].some(
          (value) => referenceText(value).toLowerCase() === normalizedCycleKey,
        ),
      ) ||
      null;
    return { row, rawCycle, cycle: matchedCycle };
  });

  // Payroll prerequisite follows the same per-employee history order as the
  // Appraisal Sheet: this cycle/shared source first, same-year New Joiner
  // payroll where applicable, then the latest earlier Archived Annual payroll.
  // A location cycle must not require a duplicate upload when its source history
  // already exists under the original Annual cycle.
  const sourceHasPayroll = Boolean(
    sourceCycle &&
    payrollRowsWithCycle.some(
      ({ cycle: rowCycle }) =>
        rowCycle && String(rowCycle.id) === String(sourceCycle.id),
    ),
  );
  const eligibleMasterKeys = new Set();
  eligibleRows.forEach((employee) => {
    const masterKey = referenceText(
      employee.employeeMasterRowId || "",
    ).toLowerCase();
    const businessKey = String(employee.empId || employee.emp_id || "")
      .trim()
      .toLowerCase();
    if (masterKey) eligibleMasterKeys.add(masterKey);
    if (businessKey) eligibleMasterKeys.add(businessKey);
  });
  const eligibleMasterByAnyKey = new Map();
  employeeMasterRows.forEach((master) => {
    const keys = [
      referenceText(master.ROWID ?? master.rowid ?? master.id).toLowerCase(),
      String(
        fieldValue(
          master,
          "emp_id",
          "employee_id",
          "emp_code",
          "employee_code",
        ) || "",
      )
        .trim()
        .toLowerCase(),
    ].filter(Boolean);
    if (keys.some((key) => eligibleMasterKeys.has(key))) {
      keys.forEach((key) => eligibleMasterByAnyKey.set(key, master));
    }
  });

  const isCancelledPayrollCycle = (item) =>
    ["cancelled", "canceled"].includes(
      String(item?.status || "")
        .trim()
        .toLowerCase(),
    );

  // Resolve the source per employee, not only from the globally selected
  // Annual cycle. Prefer the selected Archived Annual source when that
  // employee has a row; otherwise search their latest earlier cycle history
  // (Annual, Exceptional, New Joiner, or another appraisal cycle). This
  // includes earlier-year cycles even when their status is still Active,
  // because the employee may have a valid generated Appraisal_Sheet/Payroll
  // row there. Never use another employee or another location's row.
  const exceptionalSourceCycles = exceptionalCycle
    ? normalizedCycles
        .filter((item) => {
          if (
            !item ||
            String(item.id) === String(cycle.id) ||
            isCancelledPayrollCycle(item)
          )
            return false;
          const locationKey = cycleLocationKey(item);
          if (locationKey && locationKey !== cycleLocationKey(cycle))
            return false;
          if (String(item.id) === String(sourceCycle?.id || "")) return true;
          const itemYear = Number(cycleYear(item));
          const targetYear = Number(currentYear);
          if (!itemYear || !targetYear || itemYear > targetYear) return false;
          // For the same year, only use a cycle that precedes this Exceptional
          // cycle, except New Joiner data which is an allowed same-year source.
          return (
            itemYear < targetYear ||
            isBeforeCurrentCycle(item) ||
            (isNewJoinerCycle(item) && itemYear === targetYear)
          );
        })
        .sort((a, b) => {
          const aIsSelected = String(a.id) === String(sourceCycle?.id);
          const bIsSelected = String(b.id) === String(sourceCycle?.id);
          if (aIsSelected !== bIsSelected) return aIsSelected ? -1 : 1;
          const yearDifference = Number(cycleYear(b)) - Number(cycleYear(a));
          if (yearDifference) return yearDifference;
          const aDate = String(a.effective || a.end || a.start || "");
          const bDate = String(b.effective || b.end || b.start || "");
          return bDate.localeCompare(aDate);
        })
    : [];
  const annualMasterByEmpId = new Map();
  const masterByRowId = new Map();
  employeeMasterRows.forEach((master) => {
    const masterId = referenceText(master.ROWID ?? master.rowid ?? master.id);
    const empId = String(
      fieldValue(
        master,
        "emp_id",
        "employee_id",
        "emp_code",
        "employee_code",
      ) || "",
    )
      .trim()
      .toLowerCase();
    if (masterId) masterByRowId.set(masterId, master);
    if (empId) annualMasterByEmpId.set(empId, master);
  });
  const exceptionalSourceRowsByMasterId = new Map();
  const exceptionalSourceRowsByEmpId = new Map();
  if (exceptionalCycle) {
    const candidateIds = new Set(
      exceptionalSourceCycles.map((item) => String(item.id)),
    );
    // Keep the resolved cycle alongside each source row. Live Appraisal_Sheet
    // rows identify their cycle through sheetBelongsToCycle; archived rows have
    // already been resolved reliably by payrollRowsWithCycle above. Rechecking
    // an archived Payroll_Data row's raw appraisal_cycle_name can reject it
    // when Catalyst returns a lookup representation that differs from the
    // normalized cycle reference, causing fallback to an older Annual row.
    const annualSourceEntries = [
      ...sheetRows
        .map((row) => ({
          row,
          cycle: exceptionalSourceCycles.find((item) =>
            sheetBelongsToCycle(row, item),
          ),
        }))
        .filter(
          ({ cycle: rowCycle }) =>
            rowCycle && candidateIds.has(String(rowCycle.id)),
        ),
      ...payrollRowsWithCycle
        .filter(
          ({ cycle: rowCycle }) =>
            rowCycle && candidateIds.has(String(rowCycle.id)),
        )
        .map(({ row, cycle: rowCycle }) => ({ row, cycle: rowCycle })),
    ];
    annualSourceEntries.forEach(({ row: sheet, cycle: matchedCycle }) => {
      const master = sheetEmployeeMaster(
        sheet,
        annualMasterByEmpId,
        masterByRowId,
      );
      const masterIdValues = sheetFieldValues(
        sheet,
        "emp_master_row_id",
        "employee_master_row_id",
        "employee_master_rowid",
        "employee_master_id",
        "emp_master_id",
      );
      const employeeIdValues = sheetFieldValues(
        sheet,
        "emp_id",
        "employee_id",
        "emp_code",
        "employee_code",
      );
      const masterId =
        (master
          ? [
              referenceText(master.ROWID ?? master.rowid ?? master.id),
              ...masterIdValues,
            ]
          : masterIdValues
        )
          .map((value) =>
            String(value || "")
              .trim()
              .toLowerCase(),
          )
          .find(Boolean) || "";
      const empId =
        (master
          ? [
              fieldValue(master, "emp_id", "employee_id", "emp_code"),
              ...employeeIdValues,
            ]
          : employeeIdValues
        )
          .map((value) =>
            String(value || "")
              .trim()
              .toLowerCase(),
          )
          .find(Boolean) || "";
      const entry = { row: sheet, cycle: matchedCycle };
      if (masterId) {
        const list = exceptionalSourceRowsByMasterId.get(masterId) || [];
        list.push(entry);
        exceptionalSourceRowsByMasterId.set(masterId, list);
      }
      if (empId) {
        const list = exceptionalSourceRowsByEmpId.get(empId) || [];
        list.push(entry);
        exceptionalSourceRowsByEmpId.set(empId, list);
      }
    });
  }
  const hasPositiveBasePay = (row) =>
    [
      "current_annual_base_pay",
      "current_base_pay",
      "base_pay",
      "new_base_pay",
    ].some((field) => {
      const value = fieldValue(row, field);
      const amount = Number(
        String(value ?? "")
          .replace(/[,₹\\s]/g, "")
          .trim(),
      );
      return Number.isFinite(amount) && amount > 0;
    });
  const selectExceptionalSourceRow = (entries) => {
    if (!entries?.length) return null;
    const ordered = entries.slice().sort((a, b) => {
      const aIsSelected = String(a.cycle.id) === String(sourceCycle?.id);
      const bIsSelected = String(b.cycle.id) === String(sourceCycle?.id);
      if (aIsSelected !== bIsSelected) return aIsSelected ? -1 : 1;
      const yearDifference =
        Number(cycleYear(b.cycle)) - Number(cycleYear(a.cycle));
      if (yearDifference) return yearDifference;
      const aDate = String(
        a.cycle.effective || a.cycle.end || a.cycle.start || "",
      );
      const bDate = String(
        b.cycle.effective || b.cycle.end || b.cycle.start || "",
      );
      return bDate.localeCompare(aDate);
    });
    return (
      ordered.find((item) => hasPositiveBasePay(item.row))?.row ||
      ordered[0].row
    );
  };
  const annualSheetForEmployee = (employee) => {
    const masterId = referenceText(
      employee.employeeMasterRowId || "",
    ).toLowerCase();
    const empId = String(employee.empId || employee.emp_id || "")
      .trim()
      .toLowerCase();
    return (
      selectExceptionalSourceRow(
        exceptionalSourceRowsByMasterId.get(masterId),
      ) ||
      selectExceptionalSourceRow(exceptionalSourceRowsByEmpId.get(empId)) ||
      null
    );
  };
  const isUsableHistoryCycle = (item) => {
    if (!item || isCancelledPayrollCycle(item)) return false;
    if (String(item.id) === String(cycle.id)) return true;
    if (sourceCycle && String(item.id) === String(sourceCycle.id)) return true;
    // Exceptional may use same-year New Joiner payroll and feedback for
    // employees who have no row in the same-year Annual Appraisal Sheet.
    // The New Joiner cycle can still be Active; its status does not invalidate
    // uploaded employee payroll/feedback history.
    if (exceptionalCycle) {
      return isNewJoinerCycle(item) && cycleYear(item) === currentYear;
    }
    // Payroll_Data is historical source data. Do not hide valid employee
    // payroll because its source cycle is still Upcoming, Active, or Closed.
    if (isNewJoinerCycle(item))
      return (
        cycleYear(item) === currentYear &&
        (Boolean(item.archived) ||
          String(item.status || "")
            .trim()
            .toLowerCase() === "archived")
      );
    return isAnnualCycle(item) && isBeforeCurrentCycle(item);
  };
  const payrollEmployeesWithHistory = new Set();
  const payrollEmployeesWithNewJoinerHistory = new Set();
  payrollRowsWithCycle.forEach(({ row, cycle: rowCycle }) => {
    if (!rowCycle || !isUsableHistoryCycle(rowCycle)) return;
    const rawEmployee = referenceText(
      fieldValue(
        row,
        "emp_id",
        "employee_master_id",
        "employee_id",
        "emp_code",
      ),
    ).toLowerCase();
    if (!rawEmployee) return;
    const master = eligibleMasterByAnyKey.get(rawEmployee);
    if (!master) return;
    const employeeHasLocation = Boolean(employeeLocationKey(master));
    const sameAsCurrentLocation =
      cycleLocationKey(rowCycle) === cycleLocationKey(cycle);
    // Employee_Master location is authoritative when populated. For legacy
    // rows without a location value, only allow the shared unscoped source or
    // an archived cycle explicitly matching the selected cycle's location.
    const locationMatches =
      inCycleLocation(rowCycle, master, locationRows) ||
      (!employeeHasLocation &&
        (!cycleLocationKey(rowCycle) || sameAsCurrentLocation));
    if (!locationMatches) return;
    const masterId = referenceText(
      master.ROWID ?? master.rowid ?? master.id,
    ).toLowerCase();
    const empId = String(
      fieldValue(master, "emp_id", "employee_id", "emp_code") || "",
    )
      .trim()
      .toLowerCase();
    if (masterId) payrollEmployeesWithHistory.add(masterId);
    if (empId) payrollEmployeesWithHistory.add(empId);
    if (isNewJoinerCycle(rowCycle) && cycleYear(rowCycle) === currentYear) {
      if (masterId) payrollEmployeesWithNewJoinerHistory.add(masterId);
      if (empId) payrollEmployeesWithNewJoinerHistory.add(empId);
    }
  });

  // Exceptional cycles use the same-year Annual Appraisal_Sheet as their
  // resolved source of truth. Require a matching Annual row with a usable
  // current base-pay value; merely finding a row must not bypass compensation
  // validation when that row is incomplete.
  const missingExceptionalAnnualSourceEmployees = exceptionalCycle
    ? eligibleRows.filter((employee) => {
        const masterId = referenceText(
          employee.employeeMasterRowId || "",
        ).toLowerCase();
        const empId = String(employee.empId || employee.emp_id || "")
          .trim()
          .toLowerCase();
        const master =
          eligibleMasterByAnyKey.get(masterId) ||
          eligibleMasterByAnyKey.get(empId);
        const canonicalMasterId = referenceText(
          master?.ROWID ?? master?.rowid ?? master?.id,
        ).toLowerCase();
        const canonicalEmpId = String(
          fieldValue(master || {}, "emp_id", "employee_id", "emp_code") || "",
        )
          .trim()
          .toLowerCase();
        const hasSameYearNewJoinerPayroll = [
          masterId,
          empId,
          canonicalMasterId,
          canonicalEmpId,
        ].some((key) => key && payrollEmployeesWithNewJoinerHistory.has(key));
        // Annual Appraisal Sheet is preferred, but current-year New Joiner
        // payroll is a valid per-employee fallback when the Annual row is absent.
        if (hasSameYearNewJoinerPayroll) return false;
        const annualRow = annualSheetForEmployee(employee);
        if (!annualRow) return true;
        // Some existing Annual rows retain a zero/blank legacy
        // current_annual_base_pay field while the resolved value is present
        // in new_base_pay (or another supported base-pay alias). Do not stop
        // at the first non-null field; select the first positive amount.
        const basePay = [
          "current_annual_base_pay",
          "current_base_pay",
          "base_pay",
          "new_base_pay",
        ]
          .map((field) => fieldValue(annualRow, field))
          .find((value) => {
            const amount = Number(
              String(value ?? "")
                .replace(/[,₹\s]/g, "")
                .trim(),
            );
            return Number.isFinite(amount) && amount > 0;
          });
        return basePay === undefined;
      })
    : [];
  if (missingExceptionalAnnualSourceEmployees.length) {
    const labels = missingExceptionalAnnualSourceEmployees.map((employee) => {
      const masterId = referenceText(
        employee.employeeMasterRowId || "",
      ).toLowerCase();
      const empId = String(employee.empId || employee.emp_id || "").trim();
      const master =
        eligibleMasterByAnyKey.get(masterId) ||
        eligibleMasterByAnyKey.get(empId.toLowerCase()) ||
        {};
      const id = String(
        fieldValue(master, "emp_id", "employee_id", "emp_code") || empId,
      );
      const name = String(
        fieldValue(master, "emp_name", "name") || employee.name || "",
      ).trim();
      const annualRow = annualSheetForEmployee(employee);
      if (!annualRow) {
        return `${id} - ${name || "Unknown"} [NO_MATCHING_ANNUAL_SHEET_ROW]`;
      }
      const basePayFields = Object.keys(annualRow)
        .filter((key) => /base.?pay|salary|ctc/i.test(key))
        .map((key) => `${key}=${String(annualRow[key] ?? "").slice(0, 80)}`);
      return `${id} - ${name || "Unknown"} [ANNUAL_ROW_FOUND; ${basePayFields.length ? basePayFields.join(" | ") : "NO_BASE_PAY_COLUMNS_FOUND"}]`;
    });
    throw new ApiError(
      `Exceptional could not resolve Current Annual Base Pay from ${sourceCycle?.name || "the same-year Annual source"} for ${labels.length} eligible employee(s) in ${cycle.name}. Employee diagnostics: ${labels.join("; ")}. NO_MATCHING_ANNUAL_SHEET_ROW means the Annual row/employee reference is not matching. ANNUAL_ROW_FOUND means inspect the listed source field values; the valid base-pay amount is missing or stored under a different field.`,
      409,
    );
  }

  // Validate each eligible employee, not the roster as a whole. A single
  // employee's payroll row must never make the entire cycle look complete.
  // Employees who joined in the current cycle year do not need prior-cycle
  // payroll history; Exceptional instead relies on the Annual sheet above.
  const missingPayrollEmployees = eligibleRows.filter((employee) => {
    const masterId = referenceText(
      employee.employeeMasterRowId || "",
    ).toLowerCase();
    const empId = String(employee.empId || employee.emp_id || "")
      .trim()
      .toLowerCase();
    if (
      (masterId && payrollEmployeesWithHistory.has(masterId)) ||
      (empId && payrollEmployeesWithHistory.has(empId)) ||
      (exceptionalCycle && annualSheetForEmployee(employee))
    )
      return false;
    const master =
      eligibleMasterByAnyKey.get(masterId) || eligibleMasterByAnyKey.get(empId);
    const joiningDate = referenceText(
      fieldValue(
        master || {},
        "joining_date",
        "date_of_join",
        "date_of_joining",
        "doj",
      ),
    );
    const joiningYear = (joiningDate.match(/(?:19|20)\d{2}/) || [])[0] || "";
    return !(currentYear && joiningYear === currentYear);
  });

  // Payroll history is optional. When present, the source-selection logic below
  // uses the best matching shared, New Joiner, or previous Annual record.
  // Missing payroll rows must not block Appraisal Sheet generation.

  // Archived payroll/feedback uploads are shared history. Match feedback to
  // eligible employees through Employee_Master and accept only the selected
  // cycle, its shared source, same-year New Joiner data, or an earlier
  // archived Annual cycle. Employee_Master location is authoritative because
  // older upload tables/cycles may not contain location columns.
  const eligibleFeedbackRows = feedbackRows.filter((row) => {
    const rawEmployee = referenceText(
      fieldValue(
        row,
        "emp_ID",
        "emp_id",
        "employee_master_id",
        "employee_master_row_id",
        "employee_id",
        "emp_code",
      ),
    ).toLowerCase();
    const master = eligibleMasterByAnyKey.get(rawEmployee);
    if (!master) return false;
    const rawCycle = referenceText(
      fieldValue(
        row,
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "cycle_id",
        "cycle_name",
        "appraisal_year",
      ),
    ).toLowerCase();
    const feedbackCycle = cycleByReference.get(rawCycle);
    return Boolean(
      feedbackCycle &&
      isUsableHistoryCycle(feedbackCycle) &&
      inCycleLocation(feedbackCycle, master, locationRows),
    );
  });
  // Validate feedback AND rating for every eligible employee individually.
  // A single employee's upload must not make the whole cycle appear complete.
  const feedbackCompletenessByMaster = new Map();
  eligibleFeedbackRows.forEach((row) => {
    const rawEmployee = referenceText(
      fieldValue(
        row,
        "emp_ID",
        "emp_id",
        "employee_master_id",
        "employee_master_row_id",
        "employee_id",
        "emp_code",
      ),
    ).toLowerCase();
    const master = eligibleMasterByAnyKey.get(rawEmployee);
    if (!master) return;
    const masterId = referenceText(master.ROWID ?? master.rowid ?? master.id);
    if (!masterId) return;
    const state = feedbackCompletenessByMaster.get(masterId) || {
      feedback: false,
      rating: false,
    };
    state.feedback =
      state.feedback ||
      ["manager_feedback", "client_manager_feedback", "client_feedback"].some(
        (field) => {
          const value = fieldValue(row, field);
          return (
            value !== undefined && value !== null && String(value).trim() !== ""
          );
        },
      );
    state.rating =
      state.rating ||
      ["manager_rating", "client_rating"].some((field) => {
        const value = fieldValue(row, field);
        return (
          value !== undefined && value !== null && String(value).trim() !== ""
        );
      });
    feedbackCompletenessByMaster.set(masterId, state);
  });
  const missingFeedbackEmployees = [];
  const missingRatingEmployees = [];
  eligibleRows.forEach((employee) => {
    const masterId = referenceText(employee.employeeMasterRowId || "");
    const state = feedbackCompletenessByMaster.get(masterId) || {
      feedback: false,
      rating: false,
    };
    const label = `${String(employee.empId || "").trim()}${employee.name ? " - " + employee.name : ""}`;
    if (!state.feedback) missingFeedbackEmployees.push(label);
    if (!state.rating) missingRatingEmployees.push(label);
  });
  // Feedback and Rating are optional inputs. Matching records are indexed below
  // and applied when present; missing records leave the corresponding fields blank.
  payrollRowsWithCycle.forEach(({ row, rawCycle }) => {
    const rawEmployee = referenceText(
      fieldValue(
        row,
        "emp_id",
        "employee_master_id",
        "employee_id",
        "emp_code",
      ),
    ).toLowerCase();
    if (!rawEmployee) return;
    const master = eligibleMasterByAnyKey.get(rawEmployee);
    if (!master) return;
    const masterId = referenceText(master.ROWID ?? master.rowid ?? master.id);
    if (
      masterId &&
      (cycleKeys.has(rawCycle.toLowerCase()) ||
        (reuseExistingCycleData && sourceCycleKeys.has(rawCycle.toLowerCase())))
    ) {
      payrollByMasterId.set(masterId, row);
    }
  });
  // Current Annual Base Pay comes from the matching shared source when
  // present; otherwise prefer previous-year Annual, then New Joiner, then
  // the newest older Annual record. Exceptional is intentionally excluded.
  const masterIdToEmpId = new Map(
    employeeMasterRows
      .map((row) => [
        referenceText(row.ROWID ?? row.rowid ?? row.id),
        String(fieldValue(row, "emp_id", "employee_id", "emp_code") || "")
          .trim()
          .toLowerCase(),
      ])
      .filter(([id]) => id),
  );
  // Resolve payroll references in O(1). Repeated Array.find() calls here
  // made generation quadratic for large payroll and Employee_Master tables.
  const employeeMasterByBusinessId = new Map(
    employeeMasterRows
      .map((row) => [
        String(fieldValue(row, "emp_id", "employee_id", "emp_code") || "")
          .trim()
          .toLowerCase(),
        row,
      ])
      .filter(([id]) => id),
  );
  const employeeMasterByRowId = new Map(
    employeeMasterRows
      .map((row) => [
        referenceText(row.ROWID ?? row.rowid ?? row.id).toLowerCase(),
        row,
      ])
      .filter(([id]) => id),
  );
  const basePayrollCandidatesByEmployee = new Map();
  // Keep the same-year New Joiner cycle tied to its employee. Its feedback
  // and rating must come from that employee's New Joiner cycle, not the shared
  // Annual source cycle used for existing employees.
  const newJoinerCycleKeysByEmployee = new Map();
  payrollRowsWithCycle.forEach(({ row, cycle: candidateCycle }) => {
    if (!candidateCycle) return;
    const sourceYear = cycleYear(candidateCycle);
    // Payroll_Data may store either Employee_Master.ROWID or the business
    // employee ID in its employee reference. Resolve both before grouping
    // candidates so the same employee's Annual/New Joiner history is matched.
    const rawEmployee = referenceText(
      fieldValue(
        row,
        "emp_id",
        "employee_master_id",
        "employee_master_row_id",
        "employee_id",
        "emp_code",
        "employee_code",
      ),
    ).toLowerCase();
    if (!rawEmployee) return;
    const directMaster =
      employeeMasterByBusinessId.get(rawEmployee) ||
      employeeMasterByRowId.get(rawEmployee);
    const masterId = referenceText(
      directMaster?.ROWID ??
        directMaster?.rowid ??
        directMaster?.id ??
        rawEmployee,
    ).toLowerCase();
    const empId =
      masterIdToEmpId.get(masterId) ||
      String(
        fieldValue(directMaster || {}, "emp_id", "employee_id", "emp_code") ||
          "",
      )
        .trim()
        .toLowerCase() ||
      String(fieldValue(row, "employee_code", "emp_code") || "")
        .trim()
        .toLowerCase() ||
      (directMaster ? "" : rawEmployee);
    if (!empId) return;
    const matchingSharedSource =
      sourceCycle && String(candidateCycle.id) === String(sourceCycle.id);
    // Exceptional can fall back to this employee's latest earlier
    // cycle record of any process type when no row exists in the selected
    // same-year Archived Annual source. Include prior-year Active cycles too:
    // their generated employee records remain valid history for this lookup.
    const exceptionalHistoricalFallback =
      exceptionalCycle &&
      Number(sourceYear) > 0 &&
      Number(sourceYear) <= Number(currentYear) &&
      (Number(sourceYear) < Number(currentYear) ||
        isBeforeCurrentCycle(candidateCycle) ||
        (isNewJoinerCycle(candidateCycle) && sourceYear === currentYear)) &&
      !isCancelledPayrollCycle(candidateCycle);
    // Any earlier-year Exceptional cycle, not only last year's: an
    // Exceptional raise two years back can still be the employee's latest
    // finalized base pay (for example Exceptional 2027 -> Annual 2029 when
    // the employee had no 2028 cycle).
    const priorExceptional =
      cycleTypeOf(candidateCycle.name) === "Exceptional" &&
      Number(sourceYear) > 0 &&
      Number(sourceYear) < Number(currentYear) &&
      !isCancelledPayrollCycle(candidateCycle);
    const sameYearNewJoiner =
      isNewJoinerCycle(candidateCycle) &&
      sourceYear &&
      (sourceYear === currentYear ||
        Number(sourceYear) === Number(currentYear) - 1);
    // A New Joiner cycle older than last year is still the only payroll record
    // for someone who joined then; keep it as a last-resort base-pay source.
    const earlierNewJoiner =
      isNewJoinerCycle(candidateCycle) &&
      Number(sourceYear) > 0 &&
      Number(sourceYear) < Number(currentYear) - 1 &&
      !isCancelledPayrollCycle(candidateCycle);
    const priorAnnual =
      isAnnualCycle(candidateCycle) &&
      Number(sourceYear) < Number(currentYear) &&
      !isCancelledPayrollCycle(candidateCycle);
    const matchingCurrentCycle = String(candidateCycle.id) === String(cycle.id);
    if (
      !inCycleLocation(candidateCycle, directMaster, locationRows) ||
      (!matchingSharedSource &&
        !matchingCurrentCycle &&
        !priorExceptional &&
        !sameYearNewJoiner &&
        !earlierNewJoiner &&
        !priorAnnual &&
        !exceptionalHistoricalFallback)
    )
      return;
    const candidate = {
      row,
      cycle: candidateCycle,
      matchingSharedSource,
      priorExceptional,
      sameYearNewJoiner,
      earlierNewJoiner,
      exceptionalHistoricalFallback,
      rowTime: String(row.MODIFIEDTIME || row.CREATEDTIME || row.ROWID || ""),
    };
    const list = basePayrollCandidatesByEmployee.get(empId) || [];
    list.push(candidate);
    basePayrollCandidatesByEmployee.set(empId, list);
  });
  basePayrollCandidatesByEmployee.forEach((candidates, empId) => {
    const compareNewest = (a, b) => {
      const ay = Number(cycleYear(a.cycle)) || 0;
      const by = Number(cycleYear(b.cycle)) || 0;
      const ad = String(
        a.cycle.effective || a.cycle.end || a.cycle.start || "",
      );
      const bd = String(
        b.cycle.effective || b.cycle.end || b.cycle.start || "",
      );
      return (
        by - ay ||
        bd.localeCompare(ad) ||
        b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true })
      );
    };
    const sharedSource = candidates
      .filter((item) => item.matchingSharedSource)
      .sort((a, b) =>
        b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
      )[0];
    const previousAnnual = candidates
      .filter(
        (item) =>
          isAnnualCycle(item.cycle) &&
          Number(cycleYear(item.cycle)) === Number(currentYear) - 1,
      )
      .sort(compareNewest)[0];
    const newJoiner = candidates
      .filter((item) => item.sameYearNewJoiner)
      .sort((a, b) => {
        const previousYear = Number(currentYear) - 1;
        const aPrevious = Number(cycleYear(a.cycle)) === previousYear ? 0 : 1;
        const bPrevious = Number(cycleYear(b.cycle)) === previousYear ? 0 : 1;
        return aPrevious - bPrevious || compareNewest(a, b);
      })[0];
    const olderAnnual = candidates
      .filter(
        (item) =>
          isAnnualCycle(item.cycle) &&
          Number(cycleYear(item.cycle)) < Number(currentYear) - 1,
      )
      .sort(compareNewest)[0];
    const currentCyclePayroll = candidates.find(
      (item) => String(item.cycle.id) === String(cycle.id),
    );
    const previousExceptional = candidates
      .filter((item) => item.priorExceptional)
      .sort(compareNewest)[0];
    const exceptionalHistory = exceptionalCycle
      ? candidates
          .filter((item) => item.exceptionalHistoricalFallback)
          .sort(compareNewest)[0]
      : null;
    const earlierNewJoiner = candidates
      .filter((item) => item.earlierNewJoiner)
      .sort(compareNewest)[0];
    // Non-Exceptional cycles: the employee's most recently finalized earlier
    // cycle wins, whatever its type (Annual, Exceptional, New Joiner). Order by
    // the cycle-name year, then by when the cycle was last changed (an
    // archived cycle's last change is its Archive), then effective date, then
    // the payroll row time. Using the name year first keeps a later Historical
    // Import of an old cycle from looking "newest".
    const finalizedOrder = (a, b) => {
      const ay = Number(cycleYear(a.cycle)) || 0;
      const by = Number(cycleYear(b.cycle)) || 0;
      return (
        by - ay ||
        String(b.cycle.changedAt || "").localeCompare(
          String(a.cycle.changedAt || ""),
        ) ||
        String(
          b.cycle.effective || b.cycle.end || b.cycle.start || "",
        ).localeCompare(
          String(a.cycle.effective || a.cycle.end || a.cycle.start || ""),
        ) ||
        b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true })
      );
    };
    const priorHistory = [
      previousExceptional,
      previousAnnual,
      newJoiner,
      olderAnnual,
      earlierNewJoiner,
      ...candidates.filter((item) => item.priorExceptional),
    ]
      .filter(Boolean)
      .filter((item, index, list) => list.indexOf(item) === index)
      .sort(finalizedOrder);
    // A same-name shared (global) cycle upload keeps its place ahead of older
    // Annual / New Joiner history, but a later Exceptional raise still wins,
    // as before.
    const latestIsExceptional =
      priorHistory[0] && priorHistory[0].priorExceptional;
    const orderedSources = exceptionalCycle
      ? [sharedSource, exceptionalHistory, currentCyclePayroll]
      : latestIsExceptional
        ? [priorHistory[0], sharedSource, ...priorHistory, currentCyclePayroll]
        : [sharedSource, ...priorHistory, currentCyclePayroll];
    // A higher-priority row that has no usable New Base Pay (for example a
    // placeholder row in another cycle) must not hide a valid row further down
    // the order, such as the employee's New Joiner payroll. Keep the original
    // first-match choice only when no candidate carries a usable base pay.
    const hasUsableNewBasePay = (item) => {
      const raw = fieldValue(item.row, "new_base_pay", "newBasePay");
      const amount = Number(
        String(raw ?? "")
          .replace(/[,₹\\s]/g, "")
          .trim(),
      );
      return Number.isFinite(amount) && amount > 0;
    };
    const present = orderedSources.filter(Boolean);
    const selected = present.find(hasUsableNewBasePay) || present[0];
    if (!selected) return;
    if (selected.sameYearNewJoiner) {
      newJoinerCycleKeysByEmployee.set(
        empId,
        new Set(
          [selected.cycle.id, selected.cycle.sourceRowId, selected.cycle.name]
            .map((value) => referenceText(value).toLowerCase())
            .filter(Boolean),
        ),
      );
    }
    // This loop is grouped by the business employee ID, so resolve its
    // Employee_Master ROWID here (the earlier payroll-row callback has ended).
    const sourceMaster = employeeMasterByBusinessId.get(empId);
    const sourceMasterId = referenceText(
      sourceMaster?.ROWID ?? sourceMaster?.rowid ?? sourceMaster?.id,
    );
    if (sourceMasterId) {
      payrollBaseSourceByMasterId.set(sourceMasterId, selected.row);
      payrollBaseSourceCycleByMasterId.set(sourceMasterId, selected.cycle);
      // If this employee has no row in the active/shared cycle, use the
      // selected archived Annual or same-year New Joiner row as the payroll
      // source for generation too (not merely as a prerequisite check).
      if (!payrollByMasterId.has(sourceMasterId))
        payrollByMasterId.set(sourceMasterId, selected.row);
    }
    // Also index by actual Employee_Master ROWID when payroll emp_id stores
    // the business employee ID instead of a lookup reference.
    const master = employeeMasterByBusinessId.get(empId);
    const actualMasterId = referenceText(
      master?.ROWID ?? master?.rowid ?? master?.id,
    );
    if (actualMasterId) {
      payrollBaseSourceByMasterId.set(actualMasterId, selected.row);
      payrollBaseSourceCycleByMasterId.set(actualMasterId, selected.cycle);
      if (!payrollByMasterId.has(actualMasterId))
        payrollByMasterId.set(actualMasterId, selected.row);
    }
  });

  // Annual Appraisal Sheet generation requires a usable current base-pay
  // value for every eligible employee. Historical payroll is optional, but
  // the selected source row must contain the new base pay used to seed the
  // current_annual_base_pay field. New Joiners can satisfy this from their
  // same-year New Joiner payroll row; employees without it must be corrected
  // in Payroll Data before generation.
  if (isAnnualCycle(cycle) && !exceptionalCycle) {
    const missingCurrentBasePay = eligibleRows.filter((employee) => {
      const masterId = referenceText(employee.employeeMasterRowId || "");
      const empId = String(employee.empId || employee.emp_id || "").trim();
      const source =
        payrollBaseSourceByMasterId.get(masterId) ||
        payrollBaseSourceByMasterId.get(empId) ||
        null;
      const value = source
        ? fieldValue(source, "new_base_pay", "newBasePay")
        : undefined;
      const amount = Number(
        String(value ?? "")
          .replace(/[,₹\\s]/g, "")
          .trim(),
      );
      return !Number.isFinite(amount) || amount <= 0;
    });
    if (missingCurrentBasePay.length) {
      const labels = missingCurrentBasePay.map((employee) => {
        const empId = String(employee.empId || employee.emp_id || "").trim();
        const masterId = referenceText(employee.employeeMasterRowId || "");
        const master =
          eligibleMasterByAnyKey.get(masterId.toLowerCase()) ||
          eligibleMasterByAnyKey.get(empId.toLowerCase()) ||
          {};
        const name = String(
          fieldValue(master, "emp_name", "name") || employee.name || "",
        ).trim();
        return name ? `${empId} - ${name}` : empId || "Unknown employee";
      });
      throw new ApiError(
        `Current payroll/base pay is missing or invalid for ${labels.length} eligible employee(s): ${labels.slice(0, 30).join(", ")}${labels.length > 30 ? ", ..." : ""}. Upload or correct the current Payroll Data (New Base Pay) for these employees before generating the Appraisal Sheet.`,
        409,
      );
    }
  }

  // Feedback_And_Rating stores emp_ID and appraisal_cycle_name as Employee_Master
  // and Appraisal_Cycle_Master ROWIDs. Resolve both keys so generation reads only
  // the feedback uploaded for this exact cycle, not a previous/closed cycle.
  const feedbackByMasterId = new Map();
  const feedbackByEmpId = new Map();
  const employeeMasterById = new Map(
    employeeMasterRows
      .map((row) => [referenceText(row.ROWID ?? row.rowid ?? row.id), row])
      .filter(([id]) => id),
  );
  const employeeMasterByEmpId = new Map(
    employeeMasterRows
      .map((row) => [
        String(fieldValue(row, "emp_id", "employee_id", "emp_code") || "")
          .trim()
          .toLowerCase(),
        row,
      ])
      .filter(([id]) => id),
  );
  const eligibleFeedbackRowSet = new Set(eligibleFeedbackRows);
  const feedbackRowTime = (row) =>
    String(fieldValue(row, "MODIFIEDTIME", "CREATEDTIME", "ROWID") || "");
  feedbackRows.forEach((row) => {
    if (!eligibleFeedbackRowSet.has(row)) return;
    const rawEmployee = referenceText(
      fieldValue(
        row,
        "emp_ID",
        "emp_id",
        "employee_master_id",
        "employee_master_row_id",
        "employee_id",
        "emp_code",
      ),
    );
    const feedbackCycle = referenceText(
      fieldValue(
        row,
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "cycle_id",
        "cycle_name",
        "appraisal_year",
      ),
    ).toLowerCase();
    if (!rawEmployee) return;

    // emp_ID is a lookup to Employee_Master.ROWID in current uploads, but
    // older records may contain the employee's business ID instead.
    const master =
      employeeMasterById.get(rawEmployee) ||
      employeeMasterByEmpId.get(rawEmployee.toLowerCase());
    const masterId = master
      ? referenceText(master.ROWID ?? master.rowid ?? master.id)
      : rawEmployee;
    const empId = master
      ? String(fieldValue(master, "emp_id", "employee_id", "emp_code") || "")
          .trim()
          .toLowerCase()
      : rawEmployee.toLowerCase();
    const previousMaster = feedbackByMasterId.get(masterId);
    if (
      !previousMaster ||
      feedbackRowTime(row).localeCompare(
        feedbackRowTime(previousMaster),
        undefined,
        { numeric: true },
      ) >= 0
    ) {
      feedbackByMasterId.set(masterId, row);
    }
    const previousEmp = feedbackByEmpId.get(empId);
    if (
      empId &&
      (!previousEmp ||
        feedbackRowTime(row).localeCompare(
          feedbackRowTime(previousEmp),
          undefined,
          { numeric: true },
        ) >= 0)
    ) {
      feedbackByEmpId.set(empId, row);
    }
  });
  // Saved Delegation values are applied only inside this explicit generation flow.
  const delegationReferenceId = (value) => {
    if (value && typeof value === "object") {
      return String(
        value.ROWID ??
          value.rowid ??
          value.id ??
          value.ID ??
          value.value ??
          value.emp_id ??
          value.employee_id ??
          "",
      ).trim();
    }
    return String(value ?? "").trim();
  };
  const delegationByEmployee = new Map();
  delegationRows.forEach((row) => {
    // Delegation employee and cycle columns may be expanded Catalyst lookup
    // objects. Resolve both to ROWIDs so saved assignments are actually used.
    if (delegationReferenceId(row.cycle_id) !== String(cycle.id).trim()) {
      return;
    }
    const key = delegationReferenceId(row.emp_id);
    if (key && isNewerDelegationRow(row, delegationByEmployee.get(key)))
      delegationByEmployee.set(key, row);
  });
  // One lookup for the pre-check's matching rules (case-insensitive master
  // ROWID or Employee ID); when both forms exist the newest row wins.
  const delegationByLowerKey = new Map();
  delegationByEmployee.forEach((row, key) => {
    const lower = String(key).toLowerCase();
    if (isNewerDelegationRow(row, delegationByLowerKey.get(lower)))
      delegationByLowerKey.set(lower, row);
  });
  const savedDelegationFor = (masterId, empId) => {
    const byMaster = delegationByLowerKey.get(
      String(masterId || "").toLowerCase(),
    );
    const byEmp = delegationByLowerKey.get(String(empId || "").toLowerCase());
    return byMaster && byEmp
      ? isNewerDelegationRow(byEmp, byMaster)
        ? byEmp
        : byMaster
      : byMaster || byEmp;
  };

  // All generation prerequisites are checked before preparing or writing rows.
  const managerIdOf = strictEmployeeIdResolver(employeeMasterRows);
  const missingManagers = [];
  const hierarchyProblems = [];
  // Effective Appraiser Tech-ED / Comp. Manager per employee (lower-case
  // Employee ID -> Employee ID), used to find loops such as A > B > C > A.
  const techEffective = new Map();
  const compEffective = new Map();
  eligibleRows.forEach((employee) => {
    const masterId = String(employee.employeeMasterRowId || "");
    const master = employeeMasterById.get(masterId);
    const empId = String(employee.empId || "").trim();
    const saved = savedDelegationFor(masterId, empId);
    // Generation requires the current-cycle Delegation assignment itself.
    // Employee_Master's default Tech-ED is displayed as a starting value in
    // Delegation, but must be saved there before Appraisal Sheet generation.
    const previousSource =
      payrollBaseSourceByMasterId.get(masterId) ||
      payrollBaseSourceByMasterId.get(empId);
    const previousManager =
      String(saved?.previous_comp_manager || "").trim() ||
      (previousSource
        ? String(
            fieldValue(
              previousSource,
              "Comp_Manager",
              "comp_manager",
              "comp_manager_name",
              "compManager",
              "compensation_manager",
            ) || "",
          ).trim()
        : "");
    const director = fieldValue(
      master || {},
      "director",
      "director_name",
      "current_director",
      "director_emp_id",
    );
    const existing = sheetRows.find(
      (row) =>
        String(row.cycle_id || "") === String(cycle.id) &&
        (String(row.emp_master_row_id || "") === masterId ||
          String(row.emp_id || "")
            .trim()
            .toLowerCase() === empId.toLowerCase()),
    );
    const assigned = String(
      saved?.comp_manager || existing?.comp_manager || "",
    ).trim();
    const defaultManager =
      managerIdOf(assigned) ||
      managerIdOf(previousManager) ||
      managerIdOf(director);
    if (!defaultManager) missingManagers.push(empId);
    // Hierarchy rule: the Appraiser Tech-ED sits above the Comp. Manager. If A
    // is the Appraiser Tech-ED of B, nobody under B (anyone whose Appraiser
    // Tech-ED is B) can have A as Comp. Manager. The top of the chain (a person
    // who is their own Appraiser Tech-ED) is ignored.
    const techId = managerIdOf(saved?.appraiser_tech_ed);
    if (techId) techEffective.set(normalizeDelegationKey(empId), techId);
    if (defaultManager)
      compEffective.set(normalizeDelegationKey(empId), defaultManager);
    if (
      techId &&
      normalizeDelegationKey(techId) === normalizeDelegationKey(empId)
    )
      hierarchyProblems.push(
        `${empId} (cannot be their own Appraiser Tech-ED)`,
      );
    if (
      defaultManager &&
      normalizeDelegationKey(defaultManager) === normalizeDelegationKey(empId)
    )
      hierarchyProblems.push(`${empId} (cannot be their own Comp. Manager)`);
    if (defaultManager && techId) {
      const techRow = masterByEmpId.get(normalizeDelegationKey(techId));
      const techsTechId =
        managerIdOf(delegationByEmployee.get(techId)?.appraiser_tech_ed) ||
        managerIdOf(techRow?.appraiser_tech_ed);
      const same = (a, b) =>
        normalizeDelegationKey(a) === normalizeDelegationKey(b);
      if (
        techsTechId &&
        !same(techsTechId, techId) &&
        same(techsTechId, defaultManager)
      ) {
        hierarchyProblems.push(
          `${empId} (Comp. Manager ${defaultManager} is the Appraiser Tech-ED of ${techId}, who is this employee's Appraiser Tech-ED)`,
        );
      }
    }
  });
  if (missingManagers.length) {
    throw new ApiError(
      `Appraisal Sheet cannot be generated. Comp Manager is missing for: ${missingManagers.slice(0, 30).join(", ")}${missingManagers.length > 30 ? ", ..." : ""}. Set the previous year's Comp Manager or the current Director in Employee Master / Delegation for every listed employee.`,
      409,
    );
  }
  // People outside the eligible list still sit in the chains: use their saved
  // Delegation values for the loop check.
  delegationByEmployee.forEach((row, empKey) => {
    const key = normalizeDelegationKey(empKey);
    const t = managerIdOf(row?.appraiser_tech_ed);
    const c = managerIdOf(row?.comp_manager);
    if (t && !techEffective.has(key)) techEffective.set(key, t);
    if (c && !compEffective.has(key)) compEffective.set(key, c);
  });
  const findIdLoops = (map) => {
    const lowered = new Map(
      [...map].map(([k, v]) => [k, normalizeDelegationKey(v)]),
    );
    const done = new Set();
    const loops = [];
    for (const start of lowered.keys()) {
      const path = [];
      let x = start;
      while (x && lowered.has(x) && !path.includes(x) && !done.has(x)) {
        path.push(x);
        x = lowered.get(x);
      }
      if (x && path.includes(x)) {
        const loop = path.slice(path.indexOf(x));
        if (loop.length > 1) loops.push(loop);
      }
      path.forEach((p) => done.add(p));
    }
    return loops;
  };
  findIdLoops(techEffective).forEach((loop) =>
    hierarchyProblems.push(
      `Appraiser Tech-ED loop: ${[...loop, loop[0]].join(" > ")}`,
    ),
  );
  findIdLoops(compEffective).forEach((loop) =>
    hierarchyProblems.push(
      `Comp. Manager loop: ${[...loop, loop[0]].join(" > ")}`,
    ),
  );
  if (hierarchyProblems.length) {
    throw new ApiError(
      `Appraisal Sheet cannot be generated. Delegation rules: nobody can be their own Appraiser Tech-ED or Comp. Manager, there can be no loops (A > B > C > A) in either chain, and nobody under an Appraiser Tech-ED can have that Tech-ED's own Appraiser Tech-ED as Comp. Manager. Fix these in Delegation: ${hierarchyProblems.slice(0, 30).join("; ")}${hierarchyProblems.length > 30 ? `; and ${hierarchyProblems.length - 30} more` : ""}.`,
      409,
    );
  }
  // Designation progression is not required to generate the Appraisal Sheet.
  // It is validated later when HR selects/saves a New Title for an employee.

  const byKey = new Map();
  sheetRows.forEach((row) => {
    const rowCycle = String(row.cycle_id || "");
    const rowMaster = String(row.emp_master_row_id || "");
    const rowEmpId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    if (rowCycle === String(cycle.id)) {
      if (rowMaster) byKey.set(`master:${rowMaster}`, row);
      if (rowEmpId) byKey.set(`emp:${rowEmpId}`, row);
    }
  });

  // Appraisal_Sheet schemas can differ between deployed Catalyst projects.
  // Resolve real columns once and never send optional payroll fields that do
  // not exist in this table (for example performance_bonus or
  // total_reward_hike_pct). Core fields remain explicit below.
  let appraisalSheetColumns = null;
  let appraisalSheetColumnByLower = null;
  try {
    const actualColumns = await tables.employees.getAllColumns();
    appraisalSheetColumns = new Set(
      (actualColumns || [])
        .map((column) => String(column.column_name || "").trim())
        .filter(Boolean),
    );
    appraisalSheetColumnByLower = new Map(
      [...appraisalSheetColumns].map((name) => [name.toLowerCase(), name]),
    );
  } catch (error) {
    console.warn(
      "Could not inspect Appraisal_Sheet columns; using standard generation mapping:",
      error?.message || error,
    );
  }
  // Location is optional on legacy Appraisal_Sheet tables. Location is still
  // enforced against Employee_Master before generation; do not require a new
  // Data Store column just to generate an otherwise valid cycle.

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  // Existing rows whose Appraiser Tech-ED or Comp. Manager is being changed.
  let assignmentsUpdated = 0;
  const sheetInserts = [];
  const sheetUpdates = [];
  const compManagerEmployeeId = strictEmployeeIdResolver(employeeMasterRows);
  // Employees whose Comp Manager ended up blank (reported back to Delegation).
  const compManagerMissing = [];
  // Did this cycle already have an Appraisal Sheet before this run?
  const alreadyGenerated = sheetRows.some(
    (row) => String(row.cycle_id || "") === String(cycle.id),
  );
  const eligibleMasterIds = new Set(
    eligibleRows
      .map((employee) => String(employee.employeeMasterRowId || ""))
      .filter(Boolean),
  );
  const eligibleEmpIds = new Set(
    eligibleRows
      .map((employee) =>
        String(employee.empId || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );

  for (const employee of eligibleRows) {
    const masterId = String(employee.employeeMasterRowId || "");
    const empId = String(employee.empId || "").trim();
    const existing =
      byKey.get(`master:${masterId}`) ||
      byKey.get(`emp:${empId.toLowerCase()}`);
    const savedDelegation = savedDelegationFor(masterId, empId);
    const delegatedAppraiser = String(
      savedDelegation?.appraiser_tech_ed || "",
    ).trim();
    const delegatedCompManager = String(
      savedDelegation?.comp_manager || "",
    ).trim();
    const payload = {
      ...(existing ? { ROWID: rowId(existing) } : {}),
      emp_id: empId,
      name: String(employee.name || ""),
      designation: String(employee.designation || ""),
      department: String(employee.department || ""),
      emp_master_row_id: masterId,
      cycle_id: String(cycle.id),
      status: "Active",
      eligible_status: "Eligible",
    };

    const masterForLocation = employeeMasterById.get(masterId);
    const cycleLocation = String(cycle.location || "").trim();
    const generatedLocation = String(
      employee.location ||
        employee.work_location ||
        (masterForLocation &&
          (masterForLocation.location || masterForLocation.work_location)) ||
        (!["all", "all locations"].includes(cycleLocation.toLowerCase())
          ? cycleLocation
          : "") ||
        "",
    ).trim();
    if (
      generatedLocation &&
      (!appraisalSheetColumns || appraisalSheetColumns.has("location"))
    )
      payload.location = generatedLocation;
    // Feedback_And_Rating is the source of the three client columns. Refresh
    // them from the current cycle's uploaded data whenever the sheet is generated.
    const exceptionalAnnualSheet = exceptionalCycle
      ? annualSheetForEmployee(employee)
      : null;
    const feedback =
      exceptionalAnnualSheet ||
      feedbackByMasterId.get(masterId) ||
      feedbackByEmpId.get(empId.toLowerCase());
    if (feedback) {
      const feedbackFieldMap = [
        {
          destinationAliases: ["manager_rating", "managerRating"],
          sourceAliases: ["manager_rating", "managerRating"],
        },
        {
          destinationAliases: ["rr_percent", "rr", "revenue_released"],
          sourceAliases: ["rr_percent", "revenue_released", "rr"],
        },
        {
          destinationAliases: ["gross_margin", "grossMargin"],
          sourceAliases: ["gross_margin", "grossMargin"],
        },
        {
          destinationAliases: [
            "CostCenter_Client",
            "cost_center_client",
            "costcenter_client",
          ],
          sourceAliases: [
            "CostCenter_Client",
            "cost_center_client",
            "costcenter_client",
          ],
        },
        {
          destinationAliases: [
            "client_manager_feedback",
            "clientManagerFeedback",
          ],
          sourceAliases: ["client_manager_feedback", "clientManagerFeedback"],
        },
        {
          destinationAliases: ["client_rating", "clientRating"],
          sourceAliases: ["client_rating", "clientRating"],
        },
      ];
      feedbackFieldMap.forEach(({ destinationAliases, sourceAliases }) => {
        const destination = appraisalSheetColumnByLower
          ? destinationAliases
              .map((name) =>
                appraisalSheetColumnByLower.get(name.toLowerCase()),
              )
              .find(Boolean)
          : destinationAliases[0];
        if (appraisalSheetColumns && !destination) return;
        const value = sourceAliases
          .map((name) => fieldValue(feedback, name))
          .find(
            (candidate) =>
              candidate !== undefined &&
              candidate !== null &&
              String(candidate).trim() !== "",
          );
        if (value === undefined) return;

        const targetField = destination || destinationAliases[0];
        if (String(targetField).toLowerCase() === "gross_margin") {
          // Appraisal_Sheet.gross_margin is a Catalyst bigint column. Feedback
          // uploads may contain decimal numbers or comma-formatted numeric
          // strings, so normalize to a safe whole number before writing.
          const rawGrossMargin =
            typeof value === "number"
              ? value
              : Number(String(value).replace(/,/g, "").trim());
          const grossMargin = Math.round(rawGrossMargin);
          if (
            !Number.isFinite(rawGrossMargin) ||
            !Number.isSafeInteger(grossMargin)
          ) {
            throw new ApiError(
              `Invalid Gross Margin for ${empId || "an employee"}: expected a valid numeric value that can be stored as a whole number.`,
              400,
            );
          }
          payload[targetField] = grossMargin;
        } else {
          payload[targetField] = value;
        }
      });

      // Feedback table versions differ: RR may be stored as revenue_released,
      // while YoE ratio is calculated from Employee_Master if no uploaded
      // yoe_ratio column exists in the feedback table.
      const yoeDestination = appraisalSheetColumnByLower
        ? ["yoe_ratio", "yoeRatio"]
            .map((name) => appraisalSheetColumnByLower.get(name.toLowerCase()))
            .find(Boolean)
        : "yoe_ratio";
      if (
        yoeDestination &&
        (!appraisalSheetColumns || appraisalSheetColumns.has(yoeDestination))
      ) {
        const uploadedYoE = fieldValue(feedback, "yoe_ratio", "yoeRatio");
        const basePay =
          Number(
            fieldValue(
              employeeMasterById.get(masterId),
              "current_annual_base_pay",
              "base_pay",
              "current_salary",
            ),
          ) || 0;
        const experience =
          Number(
            fieldValue(
              employeeMasterById.get(masterId),
              "total_experience",
              "total_exp",
              "experience",
            ),
          ) || 0;
        const yoe =
          uploadedYoE !== undefined
            ? uploadedYoE
            : basePay > 0 && experience > 0
              ? Math.round((basePay / 100000 / experience) * 100) / 100
              : undefined;
        if (yoe !== undefined && yoe !== null && String(yoe).trim() !== "")
          payload[yoeDestination] = yoe;
      }
    }

    // Payroll_Data is the source for payroll-derived appraisal fields. Only
    // copy non-empty values and only these source-owned columns: a rerun must
    // not reset editable appraisal inputs already saved on Appraisal_Sheet.
    const payroll = payrollByMasterId.get(masterId);
    const previousPayrollBaseSource =
      payrollBaseSourceByMasterId.get(masterId) ||
      payrollBaseSourceByMasterId.get(String(employee.empId || "").trim());
    const previousPayrollBaseSourceCycle =
      payrollBaseSourceCycleByMasterId.get(masterId) ||
      payrollBaseSourceCycleByMasterId.get(String(employee.empId || "").trim());
    // A prior cycle contributes only its finalized new_base_pay to the next
    // cycle. Do not seed editable/decision fields from an archived payroll row.
    // Same-cycle payroll uploads and same-year shared Annual uploads retain
    // their existing mapping behaviour.
    const payrollIsCarryForwardSource = Boolean(
      payroll &&
      previousPayrollBaseSource &&
      payroll === previousPayrollBaseSource &&
      previousPayrollBaseSourceCycle &&
      (exceptionalCycle ||
        Number(cycleYear(previousPayrollBaseSourceCycle)) <
          Number(currentYear) ||
        cycleTypeOf(previousPayrollBaseSourceCycle.name) === "Exceptional"),
    );
    // Hike Amount / Hike % are decisions for the new appraisal cycle,
    // never carry-forward payroll inputs. If an existing generated row still
    // contains exactly the historical payroll value, clear that stale default.
    // A different value is treated as a deliberate current-cycle edit.
    if (existing && previousPayrollBaseSource) {
      [
        ["hike_amount", ["hike_amount", "hikeAmt"]],
        ["hike_pct", ["hike_pct", "hike", "hikePct"]],
      ].forEach(([field, aliases]) => {
        const destination = appraisalSheetColumnByLower
          ? appraisalSheetColumnByLower.get(field)
          : field;
        if (appraisalSheetColumns && !destination) return;
        const oldValue = fieldValue(existing, ...aliases);
        const historicalValue = fieldValue(
          previousPayrollBaseSource,
          ...aliases,
        );
        if (
          oldValue !== undefined &&
          oldValue !== null &&
          historicalValue !== undefined &&
          historicalValue !== null &&
          String(oldValue).trim() !== "" &&
          String(historicalValue).trim() !== "" &&
          Number(String(oldValue).replace(/[,₹%\\s]/g, "")) ===
            Number(String(historicalValue).replace(/[,₹%\\s]/g, ""))
        ) {
          payload[destination || field] = null;
        }
      });
    }
    const previousNewBasePay = previousPayrollBaseSource
      ? fieldValue(previousPayrollBaseSource, "new_base_pay", "newBasePay")
      : undefined;
    const currentBasePayColumn = appraisalSheetColumnByLower
      ? appraisalSheetColumnByLower.get("current_annual_base_pay")
      : "current_annual_base_pay";
    if (
      previousNewBasePay !== undefined &&
      previousNewBasePay !== null &&
      String(previousNewBasePay).trim() !== "" &&
      (!appraisalSheetColumns || currentBasePayColumn)
    ) {
      // This source-owned field must override stale / zero values on an existing
      // sheet row as well as seed a new row. Use the live column casing.
      payload[currentBasePayColumn || "current_annual_base_pay"] =
        bigintMoneyValue(previousNewBasePay, "current_annual_base_pay");
    }
    // Prior-cycle carry-forward is intentionally limited to
    // current_annual_base_pay; previous-cycle total rewards are not copied.

    if (payroll && !payrollIsCarryForwardSource) {
      const payrollFieldMap = {
        current_annual_base_pay: ["current_annual_base_pay", "base_pay"],
        joining_bonus: ["joining_bonus"],
        performance_bonus: ["performance_bonus"],
        retention_bonus: ["retention_bonus"],
        total_ctc_with_rewards: [
          "total_CTC_with_rewards",
          "total_ctc_with_rewards",
          "total_ctc",
        ],
        total_rewards_hike_amount: ["total_rewards_hike_amount"],
        total_bonus: ["total_bonus"],
        new_base_pay: ["new_base_pay"],
        target_pb_allocated_for_may: [
          "target_performance_bonus_for_next_year",
          "target_performance_bonus_next_year",
        ],
        target_pb_criteria: [
          "target_pb_criteria",
          "target_performance_bonus_criteria",
        ],
      };
      Object.entries(payrollFieldMap).forEach(([sheetField, payrollFields]) => {
        // Resolve destination columns case-insensitively because Catalyst
        // schemas may retain Excel-style casing (for example total_CTC_with_rewards).
        const destination = appraisalSheetColumnByLower
          ? appraisalSheetColumnByLower.get(sheetField.toLowerCase())
          : sheetField;
        if (appraisalSheetColumns && !destination) return;
        const value = payrollFields
          .map((field) => fieldValue(payroll, field))
          .find(
            (candidate) =>
              candidate !== undefined &&
              candidate !== null &&
              String(candidate).trim() !== "",
          );
        if (value === undefined) return;
        // Current Annual Base Pay is governed by the selected previous payroll
        // row's new_base_pay above. Do not let a different payroll field replace it.
        if (sheetField === "current_annual_base_pay") return;
        // Preserve manually populated non-zero values, but repair zeros left by
        // an earlier generation when payroll was missing or mapped incorrectly.
        const existingValue = fieldValue(existing || {}, sheetField);
        const existingNumber = Number(
          String(existingValue ?? "")
            .replace(/,/g, "")
            .trim(),
        );
        const sourceNumber = Number(String(value).replace(/,/g, "").trim());
        const existingIsEmptyOrZero =
          existingValue === undefined ||
          existingValue === null ||
          String(existingValue).trim() === "" ||
          (Number.isFinite(existingNumber) &&
            existingNumber === 0 &&
            Number.isFinite(sourceNumber) &&
            sourceNumber !== 0);
        if (!existing || existingIsEmptyOrZero) {
          payload[destination || sheetField] = value;
        }
      });
    }

    // Exceptional reuses Annual feedback/rating above, but does not copy
    // prior-cycle editable appraisal fields. Current Annual Base Pay is set
    // exclusively from the selected Payroll_Data.new_base_pay source above.

    const joiningDate = toCatalystDate(
      employee.joining_date ||
        employee.date_of_join ||
        employee.date_of_joining ||
        employee.doj,
    );
    // Don't send "" to Catalyst Date columns; it rejects empty strings as invalid dates.
    // Omitting an absent/invalid optional date also preserves the existing value on updates.
    if (
      joiningDate &&
      (!appraisalSheetColumns || appraisalSheetColumns.has("joining_date"))
    ) {
      payload.joining_date = joiningDate;
    }
    // Appraisal_Sheet.appraiser_tech_ed is a bigint lookup/reference, not a display name.
    // Resolve imported names/employee IDs to the matching Employee_Master ROWID.
    // Catalyst may preserve Excel-style column casing (for example Appraiser_Tech_ED),
    // so always resolve the actual destination column case-insensitively.
    const appraiserReference = resolveEmployeeReference(
      delegatedAppraiser || employee.appraiser_tech_ed,
      employeeMasterRows,
    );
    const appraiserSheetColumn = appraisalSheetColumnByLower
      ? appraisalSheetColumnByLower.get("appraiser_tech_ed")
      : "appraiser_tech_ed";
    if (
      appraiserReference &&
      /^\d+$/.test(appraiserReference) &&
      (!appraisalSheetColumns || appraiserSheetColumn)
    ) {
      payload[appraiserSheetColumn || "appraiser_tech_ed"] = appraiserReference;
    }
    // Default Comp Manager: preserve an explicit Delegation / existing valid
    // assignment; otherwise use the previous year's Comp Manager, then the
    // current Director. Do not silently substitute the Tech-ED or Employee
    // Master's unrelated Comp Manager field.
    const previousPayrollCompManager =
      String(savedDelegation?.previous_comp_manager || "").trim() ||
      (previousPayrollBaseSource
        ? String(
            fieldValue(
              previousPayrollBaseSource,
              "Comp_Manager",
              "comp_manager",
              "comp_manager_name",
              "compManager",
              "compensation_manager",
            ) ?? "",
          ).trim()
        : "");
    const currentDirector = String(
      fieldValue(
        employeeMasterById.get(masterId) || {},
        "director",
        "director_name",
        "current_director",
        "director_emp_id",
      ) ?? "",
    ).trim();
    // Read existing values case-insensitively and unwrap Catalyst lookup refs.
    // The table may expose Comp_Manager rather than comp_manager.
    const compManagerSheetColumn = appraisalSheetColumnByLower
      ? appraisalSheetColumnByLower.get("comp_manager")
      : "comp_manager";
    const storedCompManager = delegationReferenceId(
      fieldValue(existing || {}, "comp_manager"),
    );
    const delegatedId = compManagerEmployeeId(delegatedCompManager);
    const storedId = compManagerEmployeeId(storedCompManager);
    const previousManagerId = compManagerEmployeeId(previousPayrollCompManager);
    const directorId = compManagerEmployeeId(currentDirector);
    const finalCompManager =
      delegatedId || storedId || previousManagerId || directorId || "";
    if (!appraisalSheetColumns || compManagerSheetColumn) {
      // Write when it differs (this also blanks an old free-text value).
      if (
        finalCompManager !== storedId &&
        (finalCompManager || storedId)
      ) {
        payload[compManagerSheetColumn || "comp_manager"] =
          finalCompManager.slice(0, 30);
      }
    }
    if (!finalCompManager) compManagerMissing.push(empId);
    if (existing) {
      // Only touch rows where something differs from what is already stored.
      // A lookup column can come back as an object; compare its row ID.
      const storedValue = (key) => {
        const value = fieldValue(existing, key);
        const lower = String(key).toLowerCase();
        if (lower === "appraiser_tech_ed")
          return delegationReferenceId(value);
        if (lower === "comp_manager")
          return compManagerEmployeeId(delegationReferenceId(value));
        return value;
      };
      const comparableNextValue = (key, value) => {
        const lower = String(key).toLowerCase();
        if (lower === "appraiser_tech_ed")
          return delegationReferenceId(value);
        if (lower === "comp_manager")
          return compManagerEmployeeId(delegationReferenceId(value));
        return value;
      };
      const differs = Object.keys(payload).some(
        (key) =>
          key !== "ROWID" &&
          !sameSheetValue(storedValue(key), comparableNextValue(key, payload[key])),
      );
      if (differs) {
        const nextCompManager = Object.keys(payload).find(
          (key) => key.toLowerCase() === "comp_manager",
        );
        const nextAppraiser = Object.keys(payload).find(
          (key) => key.toLowerCase() === "appraiser_tech_ed",
        );
        if (
          (nextCompManager &&
            !sameSheetValue(
              storedValue(nextCompManager),
              comparableNextValue(nextCompManager, payload[nextCompManager]),
            )) ||
          (nextAppraiser &&
            !sameSheetValue(
              storedValue(nextAppraiser),
              comparableNextValue(nextAppraiser, payload[nextAppraiser]),
            ))
        )
          assignmentsUpdated += 1;
        sheetUpdates.push(payload);
      } else {
        unchanged += 1;
      }
    } else {
      sheetInserts.push(payload);
    }
  }

  // Written 100 rows per call (one call per employee took ~80 ms each, so a
  // 2,000-employee sheet ran past Catalyst's request limit and the browser's
  // automatic resend generated it again). Rows left at writeDeadline are
  // reported as remaining; the next Generate adds them, as a rerun only writes
  // what is missing or different.
  let remaining = 0;
  for (const [list, kind] of [
    [sheetUpdates, "update"],
    [sheetInserts, "insert"],
  ]) {
    const outcomes = await writeRowsInBatches(
      tables.employees,
      list,
      kind,
      writeDeadline,
    );
    outcomes.forEach((outcome) => {
      if (outcome.ok) {
        if (kind === "insert") created += 1;
        else updated += 1;
      } else if (outcome.skipped) {
        remaining += 1;
      } else {
        throw outcome.error;
      }
    });
  }

  // Appraisal_Sheet must be an exact projection of this cycle's
  // Eligibility_List. Remove stale rows when an employee is no longer
  // present as Eligible, without touching rows from other cycles.
  const eligibleSheetRowsToRemove = sheetRows.filter((row) => {
    if (String(row.cycle_id || "") !== String(cycle.id)) return false;
    const rowMasterId = String(row.emp_master_row_id || "").trim();
    const rowEmpId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    const isStillEligible =
      (rowMasterId && eligibleMasterIds.has(rowMasterId)) ||
      (rowEmpId && eligibleEmpIds.has(rowEmpId));
    return !isStillEligible;
  });
  const staleSheetRowIds = eligibleSheetRowsToRemove
    .map((row) => rowId(row))
    .filter(Boolean);
  for (let index = 0; index < staleSheetRowIds.length; index += 100) {
    await tables.employees.deleteRows(
      staleSheetRowIds.slice(index, index + 100),
    );
  }

  const upToDate =
    created === 0 &&
    updated === 0 &&
    assignmentsUpdated === 0 &&
    staleSheetRowIds.length === 0 &&
    remaining === 0;
  // A run that changed nothing is not worth an audit entry.
  if (!upToDate || !alreadyGenerated) {
    await writeAudit(tables.audit, {
      actor,
      source: "cycle",
      cycle,
      action: alreadyGenerated
        ? "Appraisal Sheet updated"
        : "Appraisal Sheet generated",
      details: {
        kind: "cycle",
        action: alreadyGenerated
          ? "Appraisal Sheet updated"
          : "Appraisal Sheet generated",
        message: `Added ${created} new and updated ${updated} existing Appraisal Sheet rows from Eligibility List (${unchanged} already up to date).`,
        cycleName: cycle.name,
        created,
        updated,
        unchanged,
        removedStaleRows: staleSheetRowIds.length,
        eligible: eligibleRows.length,
        ...(remaining ? { remaining } : {}),
      },
    });
  }
  return {
    cycleId: cycle.id,
    cycleName: cycle.name,
    created,
    updated,
    unchanged,
    // Same numbers under the names the Delegation screen shows.
    inserted: created,
    skipped: unchanged,
    assignmentsUpdated,
    removedStaleRows: staleSheetRowIds.length,
    eligible: eligibleRows.length,
    // Employees left without a Comp Manager (not set, or not found in
    // Employee Master). Delegation shows an alert asking HR to set them.
    compManagerMissing: compManagerMissing.length,
    compManagerMissingIds: compManagerMissing.slice(0, 50),
    alreadyGenerated,
    upToDate: alreadyGenerated && upToDate,
    // Rows not written before the time limit: Generate again to add them.
    remaining,
    partial: remaining > 0,
  };
}

// Payroll Master fields (Access > Fields) -> the keys that carry each value in a payroll record.
// A field set to Hidden for the caller is removed from the record before it is sent.
const PAYROLL_FIELD_KEYS = {
  payrollMaster_effective_date: ["effectiveDate", "effective_date"],
  payrollMaster_fy_year: ["fyYear", "fy_year"],
  payrollMaster_current_annual_base_pay: ["basePay", "current_annual_base_pay"],
  payrollMaster_joining_bonus: ["joiningBonus", "joining_bonus"],
  payrollMaster_performance_bonus: ["performanceBonus", "performance_bonus"],
  payrollMaster_retention_bonus: ["retentionBonus", "retention_bonus"],
  payrollMaster_hike: ["hikePct", "hike_pct"],
  payrollMaster_hike_amount: ["hikeAmt", "hike_amount"],
  payrollMaster_total_ctc_with_rewards: [
    "totalCtcRewards",
    "total_CTC_with_rewards",
  ],
  payrollMaster_total_reward_hike_amount: [
    "totalRewardHikeAmt",
    "total_rewards_hike_amount",
  ],
  payrollMaster_total_reward_hike: [
    "totalRewardHikePct",
    "total_reward_hike_pct",
  ],
  payrollMaster_target_performance_bonus_for_next_year: [
    "targetPbNextYear",
    "target_performance_bonus_for_next_year",
  ],
  payrollMaster_target_pb_criteria: ["targetPbCriteria", "target_pb_criteria"],
  payrollMaster_total_bonus: ["totalBonus", "total_bonus"],
  payrollMaster_new_base_pay: ["newBasePay", "new_base_pay"],
  payrollMaster_rb_to_be_paid: ["rbPaid", "rb_to_be_paid"],
  payrollMaster_month_rb: ["rbMonth", "month_rb"],
  payrollMaster_pb_to_be_paid: ["pbPaid", "pb_to_be_paid"],
  payrollMaster_month_pb: ["pbMonth", "month_pb"],
  payrollMaster_pb_installment: ["pbInstallment", "pb_installment"],
  payrollMaster_tb_to_be_paid: ["tbPaid", "tb_to_be_paid"],
  payrollMaster_month_tb: ["tbMonth", "month_tb"],
};
function stripHiddenPayrollFields(a, record) {
  const out = { ...record };
  Object.entries(PAYROLL_FIELD_KEYS).forEach(([fieldKey, keys]) => {
    if (a && a.fields && a.fields[fieldKey] === "hidden")
      keys.forEach((k) => delete out[k]);
  });
  return out;
}

function mapPayroll(
  row,
  cycleByName,
  cycleById,
  employeeById = new Map(),
  locations = [],
) {
  const rawCycleValue =
    row.appraisal_cycle_name ?? row.appraisal_cycle_id ?? row.cycle_id ?? "";
  const cycleKey =
    rawCycleValue && typeof rawCycleValue === "object"
      ? String(
          rawCycleValue.ROWID ??
            rawCycleValue.rowid ??
            rawCycleValue.id ??
            rawCycleValue.cycle_name ??
            rawCycleValue.value ??
            "",
        ).trim()
      : String(rawCycleValue || "").trim();
  // Legacy payroll rows may store either the cycle name or Appraisal_Cycle_Master ROWID.
  // Resolve by name first, then by ROWID, and normalize the displayed value back to the cycle name.
  const cycle =
    cycleByName.get(cycleKey.toLowerCase()) || cycleById.get(cycleKey);
  const employeeReference =
    row.emp_id && typeof row.emp_id === "object"
      ? String(
          row.emp_id.ROWID ??
            row.emp_id.rowid ??
            row.emp_id.id ??
            row.emp_id.emp_id ??
            "",
        )
      : String(row.emp_id || "").trim();
  const employee = employeeById.get(employeeReference.toLowerCase());
  const businessEmpId = employee?.emp_id ?? "";
  const employeeName = employee?.emp_name || employee?.name || "";
  const num = (key) =>
    row[key] === undefined || row[key] === null || row[key] === ""
      ? 0
      : Number(row[key]) || 0;
  const text = (key) =>
    row[key] === undefined || row[key] === null ? "" : String(row[key]);
  const locationColumn = Object.keys(employee || {}).find((key) =>
    [
      "location",
      "work_location",
      "location_name",
      "office_location",
      "base_location",
    ].includes(key.toLowerCase()),
  );
  return {
    ...row,
    id: rowId(row),
    location: employeeLocationName(employee, locations),
    // Payroll stores the Employee Master ROWID as the foreign key. Expose
    // the human/business Employee ID to the UI instead of the internal ROWID.
    emp_id: businessEmpId || text("emp_id"),
    emp_name: employeeName || text("emp_name"),
    appraisal_cycle_name: cycle?.name || text("appraisal_cycle_name"),
    empId: businessEmpId || text("emp_id"),
    empName: employeeName || text("emp_name"),
    appraisalCycleName: cycle?.name || text("appraisal_cycle_name"),
    effectiveDate: cycle?.effective || "",
    fyYear: text("fy_year"),
    basePay: num("current_annual_base_pay"),
    joiningBonus: num("joining_bonus"),
    performanceBonus: num("performance_bonus"),
    retentionBonus: num("retention_bonus"),
    hikePct: num("hike_pct"),
    hikeAmt: num("hike_amount"),
    totalCtcRewards: num("total_CTC_with_rewards"),
    totalRewardHikeAmt: num("total_rewards_hike_amount"),
    totalRewardHikePct: num("total_reward_hike_pct"),
    totalBonus: num("total_bonus"),
    newBasePay: num("new_base_pay"),
    rbPaid: num("rb_to_be_paid"),
    rbMonth: text("month_rb"),
    pbPaid: num("pb_to_be_paid"),
    pbMonth: text("month_pb"),
    pbInstallment: num("pb_installment"),
    tbPaid: num("tb_to_be_paid"),
    tbMonth: text("month_tb"),
    cycleId: cycle?.id || "",
    createdTime: text("CREATEDTIME"),
    targetPbNextYear: num("target_performance_bonus_for_next_year"),
    targetPbCriteria: text("target_pb_criteria"),
  };
}

async function validateUpload(tables, body, accessContext = null) {
  const selectedCycleId = String(body.cycleId || "").trim();
  const sourceBatch = String(body.batchId || "").trim();
  const sourceFile = String(body.fileName || "");
  const records = body.records;
  if (!selectedCycleId) throw new ApiError("An appraisal cycle is required.");
  if (!sourceBatch || sourceBatch.length > 80)
    throw new ApiError("A valid upload batch ID is required.");
  if (
    !Array.isArray(records) ||
    records.length === 0 ||
    records.length > MAX_UPLOAD_ROWS
  ) {
    throw new ApiError(
      `Upload must contain between 1 and ${MAX_UPLOAD_ROWS} rows.`,
    );
  }
  if (sourceFile.length > 255)
    throw new ApiError("The file name exceeds 255 characters.");

  const [cycleRows, masterRows, payrollRows] = await Promise.all([
    getAllRows(tables.cycles),
    getAllRows(tables.employeeMaster),
    getAllRows(tables.payroll),
  ]);
  const cycles = cycleRows.map(normalizeCycle);
  const selectedCycle = cycles.find((item) => item.id === selectedCycleId);
  if (!selectedCycle)
    throw new ApiError("The selected appraisal cycle no longer exists.", 404);

  const cycleById = new Map(cycles.map((item) => [item.id, item]));
  const cycleByName = new Map(
    cycles.map((item) => [item.name.toLowerCase(), item]),
  );
  const masterByEmpId = new Map();
  masterRows.forEach((row) => {
    const key = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    if (key) masterByEmpId.set(key, row);
  });

  const existingByKey = new Map();
  const masterRowIdByEmpId = new Map(
    masterRows
      .map((row) => [
        String(row.emp_id || "")
          .trim()
          .toLowerCase(),
        String(row.ROWID ?? row.rowid ?? "").trim(),
      ])
      .filter(([empId, rowIdValue]) => empId && rowIdValue),
  );
  const referenceValue = (value) => {
    if (value && typeof value === "object") {
      return String(
        value.ROWID ??
          value.rowid ??
          value.id ??
          value.ID ??
          value.value ??
          value.emp_id ??
          value.employee_id ??
          value.cycle_name ??
          value.appraisal_cycle_name ??
          "",
      ).trim();
    }
    return String(value ?? "").trim();
  };
  const employeeKey = (value) => {
    const raw = referenceValue(value).toLowerCase();
    return masterRowIdByEmpId.get(raw) || raw;
  };
  const cycleKey = (value) => {
    const raw = referenceValue(value);
    const matched = cycleById.get(raw) || cycleByName.get(raw.toLowerCase());
    return matched?.id || raw;
  };
  payrollRows.forEach((row) => {
    const key = `${employeeKey(row.emp_id)}|${cycleKey(row.appraisal_cycle_name)}`;
    existingByKey.set(key, row);
  });

  const seen = new Set();
  const validated = records.map((record, index) => {
    const input =
      record && typeof record === "object" && !Array.isArray(record)
        ? record
        : {};
    const rowNumber = Number(input.row) || index + 2;
    const empId = String(input.empId || "").trim();
    const requestedCycle = String(input.appraisalCycleName || "").trim();
    const rowCycle = requestedCycle
      ? cycleById.get(requestedCycle) ||
        cycleByName.get(requestedCycle.toLowerCase()) ||
        null
      : selectedCycle;
    const errors = [];

    if (!record || typeof record !== "object" || Array.isArray(record)) {
      errors.push("Row data must be an object.");
    }
    if (!empId) {
      errors.push("Employee ID is required.");
    } else if (!masterByEmpId.has(empId.toLowerCase())) {
      errors.push("Employee ID not found in Employee Master.");
    }
    if (requestedCycle && !rowCycle) {
      errors.push(
        `Appraisal Cycle Name "${requestedCycle}" was not found. Create this cycle before uploading payroll.`,
      );
    }

    const master = masterByEmpId.get(empId.toLowerCase());
    if (accessContext?.role === "locationHr") {
      const assignedLocation = String(accessContext.scope?.location || "")
        .trim()
        .toLowerCase();
      if (!master || !access.inScope(accessContext, empId))
        errors.push("Employee is outside your assigned location.");
      if (
        !rowCycle ||
        !assignedLocation ||
        String(rowCycle.location || "")
          .trim()
          .toLowerCase() !== assignedLocation
      )
        errors.push(
          "Payroll can be uploaded only into an appraisal cycle for your assigned location.",
        );
    }
    const masterRowId = String(master?.ROWID ?? master?.rowid ?? "").trim();
    const key = `${masterRowId || empId.toLowerCase()}|${rowCycle?.id || ""}`;
    if (seen.has(key))
      errors.push(
        "Duplicate Employee ID within this file for the same appraisal cycle.",
      );
    seen.add(key);

    let payrollRow;
    try {
      if (!rowCycle) throw new ApiError("A valid appraisal cycle is required.");
      payrollRow = toPayrollRow(
        input,
        rowCycle,
        master,
        sourceBatch,
        sourceFile,
      );
    } catch (error) {
      errors.push(error.message);
    }

    return {
      row: rowNumber,
      ok: errors.length === 0,
      reason: errors.join(" "),
      badFields: errors.length
        ? Array.from(
            new Set(
              errors.flatMap((message) => {
                if (
                  message.startsWith("Employee ID") ||
                  message.startsWith("Duplicate Employee ID")
                )
                  return ["empId"];
                if (message.startsWith("Appraisal Cycle Name"))
                  return ["appraisalCycleName"];
                return Object.keys(PAYROLL_FIELDS).filter(
                  (field) =>
                    message.startsWith(`${field} `) ||
                    message.startsWith(`${field} exceeds`),
                );
              }),
            ),
          )
        : [],
      payrollRow,
      operation: existingByKey.has(key) ? "update" : "insert",
      cycleId: rowCycle?.id || "",
      cycleName: rowCycle?.name || "",
    };
  });
  // The rows read here are passed on so commit doesn't read them again.
  return { cycle: selectedCycle, rows: validated, masterRows, payrollRows };
}
async function getImportColumnSet(table) {
  const result = await table.getPagedRows({ maxRows: 1 });
  const row =
    Array.isArray(result?.data) && result.data.length ? result.data[0] : {};
  return new Set(
    Object.keys(row).filter(
      (name) => !SCHEMA_SYSTEM_COLUMNS.has(String(name).toUpperCase()),
    ),
  );
}

const IMPORT_FIELD_MAP = {
  fb: {
    empId: "emp_ID",
    empName: "emp_name",
    designation: "designation",
    lastAppraisalDate: "last_appraisal_date",
    lastAppraisal: "last_appraisal_date", // legacy upload key
    rrPercent: "revenue_released",
    revenueReleased: "revenue_released",
    grossMargin: "gross_margin",
    managerFeedback: "manager_feedback",
    managerRating: "manager_rating",
    clientManager: "client_manager_feedback",
    clientFeedback: "client_feedback",
    clientRating: "client_rating",
    interviewCount: "interview_count",
    atRisk: "at_risk",
    department: "Department",
    band: "Band",
    effectiveDate: "Effective_Date",
    costCenterClient: "CostCenter_Client",
    clientManagerName: "Client_Manager",
    compManagerName: "Comp_Manager",
    techEd: "Tech_ED",
    promo: "eligible_for_promotion",
    newTitle: "new_title",
    remarks: "remarks",
    fyYear: "fy_year",
    appraisalCycleName: "appraisal_cycle_name",
  },
  sheet: {
    empId: "emp_id",
    newRB: "retention_bonus",
    rbMonth: "rb_month",
    newPB: "performance_bonus",
    pbMonth: "pb_month",
    newPBInst: "performance_bonus_installment",
    hikeAmt: "hike_amount",
    hikePct: "hike_pct",
    tpbNext: "target_performance_bonus",
    promo: "promotion",
    newTitle: "title",
    remarks: "remarks",
    criteria: "target_pb_criteria",
  },
};

const IMPORT_NUMERIC_FIELDS = new Set([
  "rrPercent",
  "revenueReleased",
  "grossMargin",
  "managerRating",
  "interviewCount",
  "fyYear",
  "newRB",
  "newPB",
  "newPBInst",
  "hikeAmt",
  "hikePct",
  "tpbNext",
]);

function normalizeImportValue(key, value) {
  if (value === undefined || value === null || value === "") return "";
  if (IMPORT_NUMERIC_FIELDS.has(key)) {
    const number = Number(
      String(value).replace(/,/g, "").replace(/[%$]/g, "").trim(),
    );
    if (!Number.isFinite(number) || number < 0) {
      throw new ApiError(key + " must be a non-negative number.");
    }
    if (key === "fyYear" && !Number.isInteger(number)) {
      throw new ApiError("FY Year must be a whole number.");
    }
    if (key === "interviewCount" && !Number.isInteger(number)) {
      throw new ApiError("Interview Count must be a whole number.");
    }
    return number;
  }
  return String(value).trim();
}

// options.onlyEmpIds (lower-case Employee IDs): refresh only these employees'
// sheet rows - the ones an upload changed - instead of every row of the cycle.
// options.deadline: stop writing then; the rest is refreshed by the next
// upload or Generate.
async function syncFeedbackToAppraisalSheet(
  tables,
  cycle,
  actor = "",
  uploadedValuesByEmpId = new Map(),
  options = {},
) {
  if (!cycle?.id) return { updated: 0, matched: 0, skipped: 0 };

  const [feedbackRows, masterRows, sheetRows, sheetColumnsRaw] =
    await Promise.all([
      getAllRows(tables.feedback),
      getAllRows(tables.employeeMaster),
      getAllRows(tables.employees),
      tables.employees.getAllColumns(),
    ]);
  const sheetColumns = new Map(
    (sheetColumnsRaw || [])
      .map((column) => String(column.column_name || "").trim())
      .filter(Boolean)
      .map((name) => [name.toLowerCase(), name]),
  );
  const valueOf = (row, ...aliases) => {
    if (!row) return undefined;
    const keys = Object.keys(row);
    for (const alias of aliases) {
      const actual = keys.find(
        (key) => key.toLowerCase() === String(alias).toLowerCase(),
      );
      if (
        actual !== undefined &&
        row[actual] !== null &&
        row[actual] !== undefined &&
        String(row[actual]).trim() !== ""
      ) {
        return row[actual];
      }
    }
    return undefined;
  };
  // Catalyst lookup columns can arrive as objects instead of plain ROWID
  // strings. Unwrap them before matching employee and cycle records; String(obj)
  // becomes "[object Object]" and silently prevents all three fields syncing.
  const referenceText = (value) => {
    if (value && typeof value === "object") {
      return String(
        value.ROWID ??
          value.rowid ??
          value.id ??
          value.ID ??
          value.value ??
          value.emp_id ??
          value.employee_id ??
          value.cycle_name ??
          value.appraisal_cycle_name ??
          "",
      ).trim();
    }
    return String(value ?? "").trim();
  };
  const idOf = (row) =>
    referenceText(row?.ROWID ?? row?.rowid ?? row?.id ?? row?.ID ?? "");
  const cycleIds = new Set(
    [cycle.id, cycle.sourceRowId, cycle.name]
      .map((value) => referenceText(value).toLowerCase())
      .filter(Boolean),
  );
  const masterByRowId = new Map(
    masterRows.map((row) => [idOf(row), row]).filter(([id]) => id),
  );
  const masterByEmpId = new Map(
    masterRows
      .map((row) => [
        String(valueOf(row, "emp_id", "employee_id", "emp_code") || "")
          .trim()
          .toLowerCase(),
        row,
      ])
      .filter(([id]) => id),
  );
  const feedbackByMasterId = new Map();
  const feedbackByEmpId = new Map();
  const feedbackTime = (row) =>
    String(valueOf(row, "MODIFIEDTIME", "CREATEDTIME", "ROWID") || "");
  feedbackRows.forEach((row) => {
    const feedbackCycleId = referenceText(
      valueOf(
        row,
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "cycle_id",
        "cycle_name",
        "appraisal_year",
      ),
    );
    if (!cycleIds.has(feedbackCycleId.toLowerCase())) return;
    const rawEmployee = referenceText(
      valueOf(
        row,
        "emp_ID",
        "emp_id",
        "employee_master_row_id",
        "employee_id",
        "emp_code",
      ),
    );
    if (!rawEmployee) return;
    const master =
      masterByRowId.get(rawEmployee) ||
      masterByEmpId.get(rawEmployee.toLowerCase());
    const masterId = master ? idOf(master) : rawEmployee;
    const empId = String(
      valueOf(master, "emp_id", "employee_id", "emp_code") || rawEmployee,
    )
      .trim()
      .toLowerCase();
    const previousMaster = feedbackByMasterId.get(masterId);
    if (
      !previousMaster ||
      feedbackTime(row).localeCompare(feedbackTime(previousMaster), undefined, {
        numeric: true,
      }) >= 0
    ) {
      feedbackByMasterId.set(masterId, row);
    }
    const previousEmp = feedbackByEmpId.get(empId);
    if (
      empId &&
      (!previousEmp ||
        feedbackTime(row).localeCompare(feedbackTime(previousEmp), undefined, {
          numeric: true,
        }) >= 0)
    ) {
      feedbackByEmpId.set(empId, row);
    }
  });

  const sourceMappings = [
    { destination: ["manager_rating"], source: ["manager_rating"] },
    {
      destination: ["rr_percent", "rr", "revenue_released"],
      source: ["rr_percent", "revenue_released", "rr"],
    },
    { destination: ["gross_margin"], source: ["gross_margin"] },
    { destination: ["yoe_ratio"], source: ["yoe_ratio"] },
    {
      destination: [
        "CostCenter_Client",
        "cost_center_client",
        "costcenter_client",
      ],
      source: ["CostCenter_Client", "cost_center_client", "costcenter_client"],
    },
    {
      destination: ["client_manager_feedback", "clientManagerFeedback"],
      source: ["client_manager_feedback", "clientManagerFeedback"],
    },
    {
      destination: ["client_rating", "clientRating"],
      source: ["client_rating", "clientRating"],
    },
  ];
  let updated = 0;
  let matched = 0;
  let skipped = 0;
  const pendingUpdates = [];
  for (const sheetRow of sheetRows) {
    const sheetCycleId = referenceText(
      valueOf(
        sheetRow,
        "cycle_id",
        "appraisal_cycle_id",
        "appraisal_cycle_name",
      ),
    );
    if (!cycleIds.has(sheetCycleId.toLowerCase())) continue;
    const masterId = referenceText(
      valueOf(sheetRow, "emp_master_row_id", "employee_master_id"),
    );
    const empId = referenceText(
      valueOf(sheetRow, "emp_id", "employee_id"),
    ).toLowerCase();
    if (options.onlyEmpIds && !options.onlyEmpIds.has(empId)) continue;
    const master = masterByRowId.get(masterId) || masterByEmpId.get(empId);
    const resolvedMasterId = master ? idOf(master) : masterId;
    const feedback =
      feedbackByMasterId.get(resolvedMasterId) || feedbackByEmpId.get(empId);
    if (!feedback) continue;
    matched += 1;
    const uploaded = uploadedValuesByEmpId.get(empId) || {};
    const payload = { ROWID: idOf(sheetRow) };
    for (const mapping of sourceMappings) {
      const destination = mapping.destination
        .map((name) => sheetColumns.get(name.toLowerCase()))
        .find(Boolean);
      if (!destination) continue;
      let value;
      if (
        mapping.destination.some((name) =>
          ["rr_percent", "rr"].includes(name.toLowerCase()),
        ) &&
        uploaded.rrPercent !== undefined &&
        uploaded.rrPercent !== null &&
        String(uploaded.rrPercent).trim() !== ""
      ) {
        value = uploaded.rrPercent;
      } else if (
        mapping.destination.some(
          (name) => name.toLowerCase() === "yoe_ratio",
        ) &&
        uploaded.yoeRatio !== undefined &&
        uploaded.yoeRatio !== null &&
        String(uploaded.yoeRatio).trim() !== ""
      ) {
        value = uploaded.yoeRatio;
      } else {
        value = mapping.source
          .map((name) => valueOf(feedback, name))
          .find((candidate) => candidate !== undefined);
      }
      if (
        value === undefined &&
        mapping.destination.some((name) => name.toLowerCase() === "yoe_ratio")
      ) {
        const basePay =
          Number(
            valueOf(
              master,
              "current_annual_base_pay",
              "base_pay",
              "current_salary",
            ),
          ) || 0;
        const experience =
          Number(
            valueOf(master, "total_experience", "total_exp", "experience"),
          ) || 0;
        if (basePay > 0 && experience > 0)
          value = Math.round((basePay / 100000 / experience) * 100) / 100;
      }
      // A value already stored is not written again: a feedback upload used
      // to rewrite every sheet row of the cycle, one call per row.
      if (
        value !== undefined &&
        value !== null &&
        String(value).trim() !== "" &&
        !sameSheetValue(sheetRow[destination], value)
      )
        payload[destination] = value;
    }
    if (Object.keys(payload).length === 1) {
      skipped += 1;
      continue;
    }
    pendingUpdates.push(payload);
  }
  const outcomes = await writeRowsInBatches(
    tables.employees,
    pendingUpdates,
    "update",
    options.deadline,
  );
  const notRefreshed = outcomes.filter((outcome) => outcome.skipped).length;
  outcomes.forEach((outcome) => {
    if (outcome.ok) updated += 1;
    else if (!outcome.skipped)
      console.error(
        "Appraisal Sheet feedback refresh failed:",
        outcome.error?.message || outcome.error,
      );
  });

  if (updated > 0) {
    await writeAudit(tables.audit, {
      actor: actor || "System",
      source: "feedback_upload",
      cycle,
      action: "Appraisal Sheet feedback refreshed",
      details: {
        kind: "upload",
        action: "Appraisal Sheet feedback refreshed",
        message: `Refreshed feedback/rating fields for ${updated} existing Appraisal Sheet row(s).`,
        cycleId: cycle.id,
        cycleName: cycle.name,
        updated,
        matched,
        skipped,
      },
    });
  }
  return {
    updated,
    matched,
    skipped,
    ...(notRefreshed ? { notRefreshed } : {}),
  };
}

async function importRows(
  tables,
  body,
  actor = "",
  writeDeadline = 0,
  accessContext = null,
) {
  const screen = String(body.screen || "")
    .trim()
    .toLowerCase();
  if (!["fb", "sheet"].includes(screen))
    throw new ApiError("Unsupported upload type.");
  let cycleId = String(body.cycleId || "").trim();
  const cycleRows = await getAllRows(tables.cycles);
  const normalizedCycles = cycleRows.map(normalizeCycle);
  let cycle = cycleId
    ? normalizedCycles.find((item) => item.id === cycleId)
    : null;

  // Feedback uploads may carry the cycle name from the CSV instead of the
  // selected ROWID. Resolve that name to the Appraisal Cycle ROWID.
  if (screen === "fb" && !cycle) {
    const requestedCycleName = String(
      body.appraisalCycleName || body.cycleName || cycleId || "",
    )
      .trim()
      .toLowerCase();
    if (requestedCycleName) {
      cycle =
        normalizedCycles.find(
          (item) =>
            String(item.name || "")
              .trim()
              .toLowerCase() === requestedCycleName ||
            String(item.id || "")
              .trim()
              .toLowerCase() === requestedCycleName,
        ) || null;
      if (cycle) cycleId = cycle.id;
    }
  }
  if (screen === "sheet" && !cycle) {
    throw new ApiError("The selected appraisal cycle no longer exists.", 404);
  }
  if (cycle?.archived)
    throw new ApiError("The selected cycle is archived.", 409);
  if (accessContext?.role === "locationHr") {
    const locationRows = await getAllRows(tables.locations);
    const assignedAliases = locationAliases(
      accessContext.scope?.location || "",
      locationRows,
    );
    const cycleAliases = cycle
      ? locationAliases(cycle.location || "", locationRows)
      : new Set();
    if (
      !cycle ||
      ![...assignedAliases].some((alias) => cycleAliases.has(alias))
    )
      throw new access.HttpError(
        403,
        "You can import only into a cycle in your assigned location.",
      );
  }
  if (
    ["fb", "sheet"].includes(screen) &&
    (!cycle ||
      String(cycle.status || "")
        .trim()
        .toLowerCase() !== "active")
  ) {
    throw new ApiError(
      screen === "fb"
        ? "Feedback & Rating uploads are allowed only for the Active appraisal cycle."
        : "Appraisal Sheet uploads are allowed only for the Active appraisal cycle.",
      409,
    );
  }

  const targetTable = screen === "fb" ? tables.feedback : tables.payroll;
  // Read the real schema even when Feedback_And_Rating is empty. This table
  // uses mixed-case names such as Department and CostCenter_Client.
  const columns =
    screen === "fb"
      ? await (async () => {
          try {
            const actual = await targetTable.getAllColumns();
            const names = (actual || [])
              .map((column) => String(column.column_name || "").trim())
              .filter(Boolean);
            if (names.length) return new Set(names);
          } catch (error) {
            console.warn(
              "Could not inspect Feedback_And_Rating columns:",
              error?.message || error,
            );
          }
          return new Set([
            "emp_ID",
            "emp_name",
            "designation",
            "last_appraisal_date",
            "revenue_released",
            "gross_margin",
            "manager_feedback",
            "manager_rating",
            "client_manager_feedback",
            "client_feedback",
            "client_rating",
            "interview_count",
            "at_risk",
            "eligible_for_promotion",
            "new_title",
            "remarks",
            "fy_year",
            "appraisal_cycle_name",
            "Department",
            "Band",
            "Effective_Date",
            "CostCenter_Client",
            "Client_Manager",
            "Comp_Manager",
            "Tech_ED",
            "Upload_Batch",
          ]);
        })()
      : await getImportColumnSet(targetTable);
  const columnByLower = new Map(
    [...columns].map((name) => [String(name).toLowerCase(), name]),
  );
  const fieldMap = IMPORT_FIELD_MAP[screen];
  const records = Array.isArray(body.records) ? body.records : [];
  if (!records.length || records.length > MAX_UPLOAD_ROWS)
    throw new ApiError(
      "Upload must contain between 1 and " + MAX_UPLOAD_ROWS + " rows.",
    );

  const employeeRows = await getAllRows(tables.employeeMaster);
  if (accessContext?.role === "locationHr") {
    const outside = records
      .map((record) =>
        String(
          record?.empId || record?.emp_id || record?.employee_id || "",
        ).trim(),
      )
      .filter((empId) => empId && !access.inScope(accessContext, empId));
    if (outside.length)
      throw new access.HttpError(
        403,
        "You can import only employees in your assigned location: " +
          [...new Set(outside)].join(", ") +
          ".",
      );
  }
  const employeeIds = new Set(
    employeeRows
      .map((row) =>
        String(row.emp_id || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );
  const existingRows = await getAllRows(targetTable);
  const storedReference = (value) => {
    if (value && typeof value === "object") {
      return String(
        value.ROWID ??
          value.rowid ??
          value.id ??
          value.ID ??
          value.value ??
          value.emp_id ??
          value.employee_id ??
          value.cycle_name ??
          value.appraisal_cycle_name ??
          "",
      ).trim();
    }
    return String(value ?? "").trim();
  };
  // Looked up once per row below; each map keeps the first match, as the
  // per-row searches over the whole table did.
  const masterByEmpId = new Map();
  employeeRows.forEach((row) => {
    const key = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    if (!masterByEmpId.has(key)) masterByEmpId.set(key, row);
  });
  const masterByRowId = new Map(
    employeeRows.map((row) => [storedReference(row.ROWID ?? row.rowid), row]),
  );
  const canonicalEmployeeRef = (value) => {
    const raw = storedReference(value);
    const master =
      masterByRowId.get(raw) || masterByEmpId.get(raw.toLowerCase());
    return master ? storedReference(master.ROWID ?? master.rowid) : raw;
  };
  const canonicalCycleRef = (value) => {
    const raw = storedReference(value);
    const match = normalizedCycles.find(
      (item) =>
        item.id === raw ||
        String(item.name || "")
          .trim()
          .toLowerCase() === raw.toLowerCase(),
    );
    return match?.id || raw;
  };
  const feedbackByKey = new Map();
  if (screen === "fb") {
    existingRows.forEach((row) => {
      const key =
        canonicalEmployeeRef(row.emp_ID ?? row.emp_id ?? "") +
        "|" +
        canonicalCycleRef(row.appraisal_cycle_name);
      if (!feedbackByKey.has(key)) feedbackByKey.set(key, row);
    });
  }
  // One Feedback row per employee and cycle: a second row for the same pair in
  // one upload used to be inserted as a duplicate.
  const seenInUpload = new Set();

  let succeeded = 0;
  let failed = 0;
  let insertedCount = 0;
  let updatedCount = 0;
  let firstEffective = "";
  const rows = [];
  const pendingWrites = [];

  for (const input of records) {
    const rowNumber = Number(input?.row) || rows.length + 2;
    const empId = String(input?.empId || "").trim();
    const errors = [];
    if (!empId) errors.push("Employee ID is required.");
    else if (!employeeIds.has(empId.toLowerCase()))
      errors.push("Employee ID not found in Employee Master.");

    // Feedback files can contain historical records for different cycles in
    // the same upload. Resolve the cycle from each row's business name/ID,
    // rather than trusting the selected UI cycle ROWID.
    const requestedRowCycle = String(input?.appraisalCycleName || "").trim();
    const rowCycle =
      screen === "fb"
        ? normalizedCycles.find(
            (item) =>
              String(item.id || "").trim() === requestedRowCycle ||
              String(item.name || "")
                .trim()
                .toLowerCase() === requestedRowCycle.toLowerCase(),
          ) || cycle
        : cycle;

    const payload = {};
    const master =
      screen === "fb" ? masterByEmpId.get(empId.toLowerCase()) : null;
    if (screen === "fb" && !master)
      errors.push("Employee ID not found in Employee Master.");
    if (!errors.length) {
      for (const [key, column] of Object.entries(fieldMap)) {
        if (input[key] === undefined) continue;
        const actualColumn =
          columnByLower.get(String(column).toLowerCase()) ||
          (key === "rrPercent"
            ? columnByLower.get("rr_percent") ||
              columnByLower.get("revenue_released")
            : null);
        if (!actualColumn) {
          // YoE ratio is calculated from Employee_Master in deployments where
          // Feedback_And_Rating has no yoe_ratio column. Keep the uploaded
          // value in the sync payload for Appraisal_Sheet, but don't reject
          // an otherwise valid feedback row for this optional derived field.
          if (screen === "fb" && ["yoeRatio", "rrPercent"].includes(key))
            continue;
          if (key !== "empId")
            errors.push(
              "Database column " +
                column +
                " is not available for this upload.",
            );
          continue;
        }
        try {
          // Excel serial dates are not valid Catalyst date values. Skip an
          // invalid last-appraisal value instead of rejecting the whole row.
          if (
            screen === "fb" &&
            ["lastAppraisal", "lastAppraisalDate", "effectiveDate"].includes(
              key,
            ) &&
            (typeof input[key] === "number" ||
              !/^\d{4}-\d{2}-\d{2}$/.test(String(input[key]).trim()))
          ) {
            continue;
          }
          payload[actualColumn] = normalizeImportValue(key, input[key]);
        } catch (error) {
          errors.push(error.message);
        }
      }
      if (screen === "fb") {
        // Feedback foreign-key columns require native Catalyst ROWID values.
        // Do not stringify the BIGINT ROWIDs before insert/update.
        const masterRowId = master?.ROWID ?? master?.rowid ?? "";
        if (!masterRowId) {
          errors.push("Employee Master ROWID is missing for " + empId + ".");
        }
        if (columns.has("emp_ID")) payload.emp_ID = masterRowId;
        if (columns.has("emp_name")) payload.emp_name = masterRowId;
        // designation is a plain text column: keep the uploaded text, else use the master's.
        if (
          columns.has("designation") &&
          !payload.designation &&
          master?.designation
        )
          payload.designation = String(master.designation);
        if (columns.has("Upload_Batch"))
          payload.Upload_Batch = String(body.batchId || "").slice(0, 80);
        if (!rowCycle) {
          errors.push(
            requestedRowCycle
              ? `Appraisal Cycle Name "${requestedRowCycle}" was not found.`
              : "Appraisal Cycle is required for Feedback & Rating upload.",
          );
        } else if (columns.has("appraisal_cycle_name")) {
          const cycleRowId = rowCycle.sourceRowId ?? rowCycle.id ?? "";
          if (!cycleRowId) {
            errors.push(
              "A valid Appraisal Cycle ROWID is required for Feedback & Rating upload.",
            );
          } else {
            payload.appraisal_cycle_name = cycleRowId;
          }
        }
      } else if (columns.has("emp_id")) payload.emp_id = empId;
      if (screen === "sheet") {
        if (columns.has("appraisal_year")) payload.appraisal_year = cycle.name;
        if (columns.has("appraisal_cycle_name"))
          payload.appraisal_cycle_name = cycle.id;
        if (columns.has("total_pb"))
          payload.total_pb =
            (Number(payload.performance_bonus) || 0) +
            (Number(input.allocatedPBAmount) || 0);
        if (columns.has("total_bonus"))
          payload.total_bonus =
            (Number(payload.total_pb) || 0) +
            (Number(payload.retention_bonus) || 0);
        if (
          columns.has("hike_pct") &&
          columns.has("hike_amount") &&
          (payload.hike_amount !== undefined || payload.hike_pct !== undefined)
        ) {
          // Hike % <-> Hike Amount: only the field that was supplied drives the other.
          //  - amount supplied (alone, or with a %): the amount is kept exactly;
          //    the % is worked out from it, rounded to 2 decimals.
          //  - only a % supplied: the % is rounded to 2 decimals and the amount is
          //    base x % / 100 rounded to the nearest 100 (half rounds up).
          // The amount is never rebuilt from a stored or rounded %.
          const master = employeeRows.find(
            (row) =>
              String(row.emp_id || "")
                .trim()
                .toLowerCase() === empId.toLowerCase(),
          );
          const base = Number(master?.current_salary || master?.base_pay || 0);
          const hasAmount =
            payload.hike_amount !== undefined && payload.hike_amount !== "";
          if (hasAmount) {
            payload.hike_pct =
              base > 0
                ? hikePctFromAmount(base, payload.hike_amount)
                : Number(payload.hike_pct || 0);
          } else if (
            payload.hike_pct !== undefined &&
            payload.hike_pct !== "" &&
            base > 0
          ) {
            payload.hike_pct = roundHikePct(payload.hike_pct);
            payload.hike_amount = hikeAmountFromPct(base, payload.hike_pct);
          }
        }
        if (
          columns.has("new_ctc") &&
          (payload.hike_amount !== undefined ||
            payload.total_bonus !== undefined)
        ) {
          const master = employeeRows.find(
            (row) =>
              String(row.emp_id || "")
                .trim()
                .toLowerCase() === empId.toLowerCase(),
          );
          const base = Number(master?.current_salary || master?.base_pay || 0);
          payload.new_ctc =
            base +
            (Number(payload.hike_amount) || 0) +
            (Number(payload.total_bonus) || 0);
        }
      }
    }

    if (errors.length) {
      failed += 1;
      rows.push({
        row: rowNumber,
        ok: false,
        reason: errors.join(" "),
        badFields: [],
      });
      continue;
    }

    let existing;
    if (screen === "fb") {
      const targetCycleId = String(
        rowCycle?.id || rowCycle?.sourceRowId || cycleId || "",
      ).trim();
      const key =
        String(master ? rowId(master) : "").trim() + "|" + targetCycleId;
      if (seenInUpload.has(key)) {
        failed += 1;
        rows.push({
          row: rowNumber,
          ok: false,
          reason:
            "Duplicate Employee ID within this file for the same appraisal cycle.",
          badFields: ["empId"],
        });
        continue;
      }
      seenInUpload.add(key);
      existing = feedbackByKey.get(key);
    } else {
      existing = existingRows.find((row) => {
        const storedEmpKey = storedReference(row.emp_ID ?? row.emp_id ?? "");
        if (storedEmpKey.toLowerCase() !== empId.toLowerCase()) return false;
        if (screen !== "sheet") return true;
        return (
          !columns.has("appraisal_year") ||
          String(row.appraisal_year || "").trim() === cycle.name
        );
      });
    }

    const entry = { row: rowNumber, ok: false, reason: "", badFields: [] };
    rows.push(entry);
    pendingWrites.push({
      entry,
      empId,
      payload,
      kind: existing ? "update" : "insert",
      data: existing ? { ROWID: rowId(existing), ...payload } : payload,
    });
  }

  for (const kind of ["update", "insert"]) {
    const list = pendingWrites.filter((write) => write.kind === kind);
    const outcomes = await writeRowsInBatches(
      targetTable,
      list.map((write) => write.data),
      kind,
      writeDeadline,
    );
    outcomes.forEach((outcome, index) => {
      const { entry, empId, payload } = list[index];
      if (outcome.ok) {
        entry.ok = true;
        succeeded += 1;
        if (kind === "insert") insertedCount += 1;
        else updatedCount += 1;
        if (!firstEffective && payload.Effective_Date)
          firstEffective = String(payload.Effective_Date);
        return;
      }
      failed += 1;
      entry.reason = outcome.skipped
        ? NOT_SAVED_TIME_LIMIT
        : outcome.error?.message || "Feedback & Rating row could not be saved.";
      if (!outcome.skipped)
        console.error("Import row failed:", {
          screen,
          row: entry.row,
          empId,
          reason: entry.reason,
        });
    });
  }

  let appraisalSheetSync = null;
  const isTemporaryDemoImport =
    screen === "fb" &&
    records.some((input) =>
      String(input?.remarks || "").startsWith("TEMP_IMPORT_TEST:"),
    ) &&
    String(body.fileName || "").includes("TEMP_IMPORT_TEST_");

  if (screen === "fb" && succeeded > 0 && cycle && !isTemporaryDemoImport) {
    try {
      // Uploading feedback after sheet generation must update the already
      // generated rows immediately; generation is not required to be repeated.
      const uploadedValuesByEmpId = new Map();
      const successfulUploadRows = new Set(
        rows.filter((row) => row.ok).map((row) => Number(row.row)),
      );
      for (const input of records) {
        if (!successfulUploadRows.has(Number(input?.row))) continue;
        const rowCycleName = String(input?.appraisalCycleName || "")
          .trim()
          .toLowerCase();
        // A file may contain rows for multiple cycles. Only override the
        // current sheet with uploaded RR/YoE values belonging to this cycle.
        if (
          rowCycleName &&
          rowCycleName !==
            String(cycle.id || "")
              .trim()
              .toLowerCase() &&
          rowCycleName !==
            String(cycle.name || "")
              .trim()
              .toLowerCase()
        )
          continue;
        const empId = String(input?.empId || "")
          .trim()
          .toLowerCase();
        if (empId) uploadedValuesByEmpId.set(empId, input);
      }
      appraisalSheetSync = await syncFeedbackToAppraisalSheet(
        tables,
        cycle,
        actor,
        uploadedValuesByEmpId,
        // Only the employees this upload saved for the cycle. Other sheet rows
        // keep their values (they used to be rewritten from Feedback too).
        {
          onlyEmpIds: new Set(uploadedValuesByEmpId.keys()),
          deadline: writeDeadline,
        },
      );
    } catch (syncError) {
      console.error(
        "Feedback upload succeeded but Appraisal Sheet sync failed:",
        syncError?.message || syncError,
      );
      appraisalSheetSync = {
        updated: 0,
        error: syncError?.message || "Appraisal Sheet synchronization failed.",
      };
    }
  }

  if (screen === "fb" && succeeded > 0) {
    try {
      await writeAudit(tables.audit, {
        actor: actor || "System",
        source: "feedback_upload",
        batchId: String(body.batchId || ""),
        cycle: { id: String(body.batchId || ""), name: cycle?.name || "" },
        action: "Feedback upload",
        details: {
          kind: "upload",
          action: "Feedback upload",
          message: "Feedback & Rating file uploaded.",
          fileName: String(body.fileName || ""),
          cycleId: String(cycle?.id || cycleId || ""),
          cycleName: cycle?.name || "",
          effectiveDate: firstEffective,
          total: records.length,
          succeeded,
          failed,
          inserted: insertedCount,
          updated: updatedCount,
        },
      });
    } catch (auditError) {
      console.error(
        "Feedback upload audit failed:",
        auditError && auditError.message,
      );
    }
  }

  return {
    succeeded,
    failed,
    total: records.length,
    batchId: String(body.batchId || ""),
    rows,
    ...(appraisalSheetSync ? { appraisalSheetSync } : {}),
  };
}

/* ---------- Feedback & Rating screen ---------- */
const fbText = (v) => {
  if (v === undefined || v === null) return "";
  if (typeof v === "object") {
    return String(
      v.ROWID ?? v.rowid ?? v.id ?? v.value ?? v.emp_id ?? v.cycle_name ?? "",
    ).trim();
  }
  return String(v).trim();
};
const fbNum = (v) => {
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(String(v).replace(/,/g, "").replace(/[%₹$]/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};
const fbDate = (v) => {
  const s = fbText(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
};

// Case-insensitive column lookup (the table mixes emp_ID, Department, Tech_ED ...)
function fbCol(row, ...names) {
  if (!row) return undefined;
  const keys = Object.keys(row);
  for (const name of names) {
    const key = keys.find((k) => k.toLowerCase() === name.toLowerCase());
    if (
      key !== undefined &&
      row[key] !== null &&
      row[key] !== undefined &&
      row[key] !== ""
    )
      return row[key];
  }
  return undefined;
}

function shapeFeedbackCycle(cycle) {
  return {
    id: cycle.id,
    name: cycle.name,
    type: cycle.type || cycleTypeOf(cycle.name),
    status: cycle.archived ? "Archived" : cycle.status || "Upcoming",
    effective: fbDate(cycle.effective || cycle.start),
    location: cycle.location || "",
  };
}

function shapeFeedbackRow(
  row,
  masterByRowId,
  masterByEmpId,
  cycleById,
  locations = [],
) {
  const empKey = fbText(fbCol(row, "emp_ID"));
  const master =
    masterByRowId.get(empKey) || masterByEmpId.get(empKey.toLowerCase()) || {};
  const rawCycleId = fbText(fbCol(row, "appraisal_cycle_name"));
  const cycle = cycleById.get(rawCycleId.toLowerCase());
  const cycleId = cycle?.id || rawCycleId;
  const yesNo = fbText(fbCol(row, "at_risk")).toLowerCase();

  const basePay = fbNum(
    fbCol(master, "current_annual_base_pay", "base_pay", "current_salary"),
  );
  const experience = fbNum(
    fbCol(master, "total_experience", "total_exp", "experience"),
  );
  const yoe =
    basePay > 0 && experience > 0
      ? Math.round((basePay / 100000 / experience) * 100) / 100
      : 0;

  return {
    rowId: rowId(row),
    cid: cycleId,
    location: employeeLocationName(master, locations),
    id: fbText(master.emp_id) || empKey,
    name: fbText(master.emp_name || master.name),
    desig: fbText(fbCol(row, "designation")) || fbText(master.designation),
    dept: fbText(fbCol(row, "Department")) || fbText(master.department),
    band: fbText(fbCol(row, "Band")) || fbText(master.band),
    eff: fbDate(fbCol(row, "Effective_Date")) || (cycle ? cycle.effective : ""),
    lastAppraisalDate: fbDate(fbCol(row, "last_appraisal_date")),
    fyYear: fbNum(fbCol(row, "fy_year")),
    mr: fbNum(fbCol(row, "manager_rating")),
    mf: fbText(fbCol(row, "manager_feedback")),
    rr: fbNum(fbCol(row, "revenue_released", "rr_percent")),
    yoe,
    ic: fbNum(fbCol(row, "interview_count")),
    gm: fbNum(fbCol(row, "gross_margin")),
    client: fbText(fbCol(row, "CostCenter_Client")),
    cm: fbText(fbCol(row, "Client_Manager")),
    cmf: fbText(fbCol(row, "client_manager_feedback")),
    cr: fbNum(fbCol(row, "client_rating")),
    cf: fbText(fbCol(row, "client_feedback")),
    risk: ["yes", "y", "true", "1"].includes(yesNo) ? "Yes" : "No",
    promo: fbText(fbCol(row, "eligible_for_promotion")),
    newTitle: fbText(fbCol(row, "new_title")),
    remarks: fbText(fbCol(row, "remarks")),
    ccm: fbText(fbCol(row, "Comp_Manager")) || fbText(master.comp_manager),
    te: fbText(fbCol(row, "Tech_ED")) || fbText(master.appraiser_tech_ed),
    batch: fbText(fbCol(row, "Upload_Batch")),
  };
}

function shapeFeedbackBatches(auditRows) {
  return auditRows
    .filter((row) => row.source === "feedback_upload")
    .map((row) => {
      const d = auditDetails(row);
      return {
        id: fbText(row.batch_id),
        cid: fbText(d.cycleId),
        file: fbText(d.fileName),
        by: fbText(row.changed_by),
        at: fbText(row.changed_at || row.CREATEDTIME),
        rows: Number(d.total) || 0,
        nw: Number(d.inserted) || 0,
        rep: Number(d.updated) || 0,
        eff: fbDate(d.effectiveDate),
      };
    })
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/* Rows of one table whose `column` is one of `values`, read in batches of IDs
   (ZCQL IN list) and pages of 300 by ROWID. Batches run through the shared
   read limiter. `numeric` writes the values unquoted (ROWID columns). */
const SCOPED_IN_BATCH = 150;
async function readRowsWhereIn(
  tables,
  tableName,
  column,
  values,
  numeric = false,
) {
  const clean = [
    ...new Set(
      (values || []).map((v) => String(v ?? "").trim()).filter(Boolean),
    ),
  ].filter((v) => (numeric ? /^\d{1,30}$/.test(v) : !/['\\]/.test(v)));
  const batches = [];
  for (let i = 0; i < clean.length; i += SCOPED_IN_BATCH)
    batches.push(clean.slice(i, i + SCOPED_IN_BATCH));
  const pages = await Promise.all(
    batches.map(async (batch) => {
      const list = batch.map((v) => (numeric ? v : "'" + v + "'")).join(",");
      const rows = [];
      let last = "0";
      for (let guard = 0; guard < 100; guard += 1) {
        const result = await fastReadQuery(
          tables.zcql,
          "SELECT * FROM " +
            tableName +
            " WHERE " +
            column +
            " IN (" +
            list +
            ") AND ROWID > " +
            last +
            " ORDER BY ROWID ASC LIMIT 300",
          tableName + " scoped read",
        );
        const page = (result || [])
          .map((item) => unwrapZcqlRow(item, tableName))
          .filter(Boolean);
        rows.push(...page);
        if (page.length < 300) break;
        const next = String(page[page.length - 1].ROWID || "");
        if (!next || next === last) break;
        last = next;
      }
      return rows;
    }),
  );
  const seen = new Set();
  return pages.flat().filter((row) => {
    const id = String(row.ROWID || "");
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/* Feedback for a team-scoped login (Tech ED / Comp Manager): the same rows and
   shape as getFeedbackData, but only the team's Employee_Master rows and their
   Feedback_And_Rating rows are read. The caller still applies access.inScope. */
/* A team's finished feedback result is kept for a short while and reused only
   while Feedback_And_Rating, Employee_Master and Appraisal_Cycle_Master are all
   unchanged (row count + latest change, two tiny queries per table). Any
   change, or a failed check, means a fresh read. Per server instance. */
const SCOPED_FEEDBACK_CACHE = new Map(); // team key -> { fingerprint, at, data }
const SCOPED_FEEDBACK_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const SCOPED_FEEDBACK_CACHE_MAX_ENTRIES = 200;
const SCOPED_FEEDBACK_TABLES = [
  "Feedback_And_Rating",
  "Employee_Master",
  "Appraisal_Cycle_Master",
];

async function getScopedFeedbackData(tables, query, scope) {
  if (!tables.zcql || typeof tables.zcql.executeZCQLQuery !== "function")
    return null;
  const rowIds = (scope.rowIds || [])
    .map((v) => String(v).trim())
    .filter(Boolean);
  const empIds = (scope.empIds || [])
    .map((v) => String(v).trim())
    .filter(Boolean);
  const teamKey = require("crypto")
    .createHash("sha1")
    .update(
      [...rowIds].sort().join(",") +
        "|" +
        [...empIds].sort().join(",") +
        "|" +
        fbText(query.cycleId || query.cycle_id),
    )
    .digest("hex");
  let fingerprint = null;
  try {
    const states = await Promise.all(
      SCOPED_FEEDBACK_TABLES.map((name) =>
        readTableFingerprint(tables.zcql, name),
      ),
    );
    fingerprint = JSON.stringify(
      states.map((state) => state && state.fingerprint),
    );
  } catch (error) {
    fingerprint = null;
  }
  const hit = fingerprint && SCOPED_FEEDBACK_CACHE.get(teamKey);
  if (
    hit &&
    hit.fingerprint === fingerprint &&
    Date.now() - hit.at < SCOPED_FEEDBACK_CACHE_MAX_AGE_MS
  ) {
    return {
      cycles: hit.data.cycles.slice(),
      rows: hit.data.rows.slice(),
      batches: [],
    };
  }
  const data = await readScopedFeedback(tables, query, rowIds, empIds);
  if (fingerprint && data) {
    if (SCOPED_FEEDBACK_CACHE.size >= SCOPED_FEEDBACK_CACHE_MAX_ENTRIES) {
      SCOPED_FEEDBACK_CACHE.delete(SCOPED_FEEDBACK_CACHE.keys().next().value);
    }
    SCOPED_FEEDBACK_CACHE.set(teamKey, { fingerprint, at: Date.now(), data });
  }
  return data
    ? { cycles: data.cycles.slice(), rows: data.rows.slice(), batches: [] }
    : null;
}

async function readScopedFeedback(tables, query, rowIds, empIds) {
  const [cycleRows, mastersByRowId, locationRows] = await Promise.all([
    readTableFast(tables, "cycles"),
    readRowsWhereIn(tables, "Employee_Master", "ROWID", rowIds, true),
    getAllRows(tables.locations),
  ]);
  // Team members the scope names only by employee code (no ROWID): look those up too.
  const foundCodes = new Set(
    mastersByRowId.map((row) => fbText(row.emp_id).toLowerCase()),
  );
  const missingCodes = empIds.filter(
    (code) => !foundCodes.has(code.toLowerCase()),
  );
  const mastersByEmpId = missingCodes.length
    ? await readRowsWhereIn(tables, "Employee_Master", "emp_id", missingCodes)
    : [];
  const masterRows = [...mastersByRowId, ...mastersByEmpId];
  // Feedback_And_Rating.emp_ID is a bigint column holding the Employee_Master ROWID.
  const feedbackKeys = [
    ...new Set([...masterRows.map((row) => rowId(row)), ...rowIds]),
  ];
  const feedbackRows = await readRowsWhereIn(
    tables,
    "Feedback_And_Rating",
    "emp_ID",
    feedbackKeys,
    true,
  );

  const masterByRowId = new Map();
  const masterByEmpId = new Map();
  masterRows.forEach((row) => {
    if (rowId(row)) masterByRowId.set(rowId(row), row);
    const business = fbText(row.emp_id).toLowerCase();
    if (business) masterByEmpId.set(business, row);
  });
  const cycles = cycleRows
    .map(normalizeCycle)
    .filter((c) => c.status !== "Cancelled")
    .map(shapeFeedbackCycle);
  const cycleById = new Map(cycles.map((c) => [c.id, c]));
  const onlyCycle = fbText(query.cycleId || query.cycle_id);
  const rows = feedbackRows
    .sort((x, y) =>
      BigInt(String(x.ROWID || 0)) < BigInt(String(y.ROWID || 0)) ? -1 : 1,
    )
    .map((row) =>
      shapeFeedbackRow(
        row,
        masterByRowId,
        masterByEmpId,
        cycleById,
        locationRows,
      ),
    )
    .filter((row) => row.cid && (!onlyCycle || row.cid === onlyCycle));
  return { cycles, rows, batches: [] };
}

async function getFeedbackData(tables, query, includeBatches = true) {
  // The independent tables are read together (bounded by the shared read
  // limits) through the unchanged-table cache instead of one after another.
  // Upload batches only need the feedback_upload audit rows, so those are
  // filtered inside ZCQL rather than downloading the whole audit table.
  const [feedbackRows, cycleRows, masterRows, locationRows, auditRows] =
    await Promise.all([
      readTableFast(tables, "feedback"),
      readTableFast(tables, "cycles"),
      readTableFast(tables, "employeeMaster"),
      getAllRows(tables.locations),
      includeBatches
        ? readAuditBySource(tables, "feedback_upload")
        : Promise.resolve([]),
    ]);

  const masterByRowId = new Map();
  const masterByEmpId = new Map();
  (feedbackRows.length ? masterRows : []).forEach((row) => {
    if (rowId(row)) masterByRowId.set(rowId(row), row);
    const business = fbText(row.emp_id).toLowerCase();
    if (business) masterByEmpId.set(business, row);
  });
  const cycles = cycleRows
    .map(normalizeCycle)
    .filter((c) => c.status !== "Cancelled")
    .map(shapeFeedbackCycle);
  const cycleById = new Map();
  cycles.forEach((cycle) => {
    if (cycle.id) cycleById.set(String(cycle.id).toLowerCase(), cycle);
    if (cycle.name) cycleById.set(String(cycle.name).toLowerCase(), cycle);
  });
  const onlyCycle = fbText(query.cycleId || query.cycle_id);
  const rows = feedbackRows
    .map((row) =>
      shapeFeedbackRow(
        row,
        masterByRowId,
        masterByEmpId,
        cycleById,
        locationRows,
      ),
    )
    .filter((row) => row.cid && (!onlyCycle || row.cid === onlyCycle));

  // Upload-batch history is only returned to HR/global-scope users.
  // Team-scoped Appraisal Sheet / Detailed Screen reads do not need Audit rows.
  const batches = shapeFeedbackBatches(auditRows).filter(
    (b) => !onlyCycle || b.cid === onlyCycle,
  );
  return { cycles, rows, batches };
}

/* ============================================================
   TECH-ED "MY NOTES" + APPRAISAL SHEET "LAST EDITED"
   Table: LastEdit_MyNotes (one shared table, three kinds of row)

   Record_Type = NOTE      Screen = DASHBOARD  one row per owner + location.
                                               Note_Text is the whole note box.
                           Screen = DETAIL     one row per saved note.
                                               Note_Text = the note, Emp_IDs = the
                                               employee it mentions (blank if none).
   Record_Type = LAST_EDIT Screen = SHEET      one row per owner + location + cycle.
                                               Edit_Source = SHEET (one inline edit:
                                               Emp_IDs is that one employee) or BULK
                                               (a Bulk Edit apply: Emp_IDs is every
                                               employee in it, Batch_ID is the batch).
                                               Every save replaces the row, so the
                                               row always describes the most recent
                                               edit - whichever screen it came from.

   Owner_Emp_ID is always the signed-in Tech-Ed's own employee ID, so nobody
   reads or changes anyone else's rows. Edited_At is business time (IST).
   ============================================================ */
const MYNOTES_NOTE = "NOTE";
const MYNOTES_LAST_EDIT = "LAST_EDIT";
const MYNOTES_SCREENS = ["DASHBOARD", "DETAIL"];
const MYNOTES_TEXT_LIMIT = 5000;
// Emp_IDs is a text column: keep the list comfortably inside its size limit.
const MYNOTES_IDS_LIMIT = 9000;

const myNotesLocation = (value) =>
  String(value || "")
    .trim()
    .slice(0, 200) || "All";
const myNotesSame = (a, b) =>
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();
const myNotesShort = (value) =>
  String(value || "")
    .trim()
    .slice(0, 250);

// "2026-11-20 14:05:09" (optionally with :mmm) is business time, IST (+05:30, no DST).
function myNotesTimeMs(value) {
  const m = String(value || "")
    .trim()
    .match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  if (!m) return 0;
  const ms = Date.parse(`${m[1]}T${m[2]}+05:30`);
  return Number.isFinite(ms) ? ms : 0;
}

function myNotesIds(list) {
  const seen = new Set();
  (Array.isArray(list) ? list : String(list || "").split(","))
    .map((id) => String(id || "").trim())
    .filter(Boolean)
    .forEach((id) => seen.add(id));
  return [...seen];
}

function shapeMyNote(row) {
  return {
    id: rowId(row),
    text: String(row.Note_Text || ""),
    ctx: String(row.Emp_IDs || ""),
    editedAtMs: myNotesTimeMs(row.Edited_At),
    editedAt: String(row.Edited_At || ""),
  };
}

function shapeLastEdit(row) {
  if (!row) return null;
  const empIds = myNotesIds(row.Emp_IDs);
  if (!empIds.length) return null;
  return {
    source:
      String(row.Edit_Source || "SHEET").toUpperCase() === "BULK"
        ? "BULK"
        : "SHEET",
    empIds,
    count: Number(row.Emp_Count) || empIds.length,
    batchId: String(row.Batch_ID || ""),
    editedAtMs: myNotesTimeMs(row.Edited_At),
    editedAt: String(row.Edited_At || ""),
  };
}

async function handleMyNotes(req, res, identity, tables) {
  if (!isTechEd(identity.user)) {
    return sendJson(res, 403, {
      success: false,
      message:
        "My notes and Last Edited are saved to the account for Tech-Ed logins only.",
    });
  }
  const owner = myNotesShort(identity.empId);
  if (!owner) {
    return sendJson(res, 409, {
      success: false,
      code: "NO_EMP_ID",
      message:
        "This login is not linked to an Employee Master record, so notes cannot be saved to the account.",
    });
  }
  const table = tables.lastEditNotes;
  const mine = async () =>
    (await getAllRows(table)).filter((row) =>
      myNotesSame(row.Owner_Emp_ID, owner),
    );
  const method = String(req.method || "GET").toUpperCase();

  if (method === "GET") {
    const query = getQuery(req);
    const type = String(query.type || "").toLowerCase();
    const location = myNotesLocation(query.location);
    const rows = await mine();

    if (type === "notes") {
      const screen = String(query.screen || "").toUpperCase();
      if (!MYNOTES_SCREENS.includes(screen))
        return sendJson(res, 400, {
          success: false,
          message: "screen must be DASHBOARD or DETAIL.",
        });
      const notes = rows
        .filter(
          (row) =>
            row.Record_Type === MYNOTES_NOTE &&
            row.Screen === screen &&
            myNotesSame(row.Location, location),
        )
        .map(shapeMyNote)
        .sort((x, y) => x.editedAtMs - y.editedAtMs);
      return sendJson(res, 200, { success: true, data: { notes } }, req);
    }

    if (type === "last_edit") {
      const cycle = String(query.cycle || "").trim();
      const latest = rows
        .filter(
          (row) =>
            row.Record_Type === MYNOTES_LAST_EDIT &&
            myNotesSame(row.Location, location) &&
            myNotesSame(row.App_Cycle, cycle),
        )
        .sort(
          (x, y) => myNotesTimeMs(y.Edited_At) - myNotesTimeMs(x.Edited_At),
        )[0];
      return sendJson(
        res,
        200,
        { success: true, data: { lastEdit: shapeLastEdit(latest) } },
        req,
      );
    }

    return sendJson(res, 400, {
      success: false,
      message: "type must be notes or last_edit.",
    });
  }

  if (method !== "POST") {
    return sendJson(res, 405, {
      success: false,
      message: "Method not allowed.",
    });
  }

  const body = await readBody(req);
  const action = String(body.action || "");
  const location = myNotesLocation(body.location);
  const now = nowLocal();

  if (action === "save_note") {
    const screen = String(body.screen || "").toUpperCase();
    if (!MYNOTES_SCREENS.includes(screen))
      return sendJson(res, 400, {
        success: false,
        message: "screen must be DASHBOARD or DETAIL.",
      });
    const text = String(body.text == null ? "" : body.text).slice(
      0,
      MYNOTES_TEXT_LIMIT,
    );
    const base = {
      Location: location,
      App_Cycle: myNotesShort(body.cycle),
      Record_Type: MYNOTES_NOTE,
      Owner_Emp_ID: owner,
      Screen: screen,
      Note_Text: text,
      Edited_At: now,
    };

    if (screen === "DASHBOARD") {
      // The Dashboard has one note box: update the same row every time.
      const rows = (await mine()).filter(
        (row) =>
          row.Record_Type === MYNOTES_NOTE &&
          row.Screen === "DASHBOARD" &&
          myNotesSame(row.Location, location),
      );
      if (rows.length) {
        const saved = await table.updateRow({ ROWID: rowId(rows[0]), ...base });
        return sendJson(res, 200, {
          success: true,
          data: { note: shapeMyNote({ ...rows[0], ...saved, ...base }) },
        });
      }
      if (!text.trim())
        return sendJson(res, 200, { success: true, data: { note: null } });
      const saved = await table.insertRow(base);
      return sendJson(res, 200, {
        success: true,
        data: { note: shapeMyNote({ ...base, ...saved }) },
      });
    }

    // Detailed Screen: every saved note is its own row.
    if (!text.trim())
      return sendJson(res, 400, {
        success: false,
        message: "The note is empty.",
      });
    const saved = await table.insertRow({
      ...base,
      Note_Text: text.trim(),
      Emp_IDs: String(body.ctx || "")
        .trim()
        .slice(0, 500),
    });
    return sendJson(res, 200, {
      success: true,
      data: {
        note: shapeMyNote({
          ...base,
          Emp_IDs: String(body.ctx || "").trim(),
          ...saved,
        }),
      },
    });
  }

  if (action === "delete_note") {
    const id = String(body.id || "").trim();
    const row = (await mine()).find(
      (item) => rowId(item) === id && item.Record_Type === MYNOTES_NOTE,
    );
    if (!row)
      return sendJson(res, 404, {
        success: false,
        message: "That note was not found.",
      });
    await table.deleteRow(id);
    return sendJson(res, 200, { success: true, data: { id } });
  }

  if (action === "save_last_edit") {
    const cycle = myNotesShort(body.cycle);
    const source =
      String(body.source || "").toUpperCase() === "BULK" ? "BULK" : "SHEET";
    const batchId = source === "BULK" ? myNotesShort(body.batchId) : "";
    let empIds = myNotesIds(body.empIds);
    if (!empIds.length)
      return sendJson(res, 400, {
        success: false,
        message: "empIds is required.",
      });

    const existing = (await mine())
      .filter(
        (row) =>
          row.Record_Type === MYNOTES_LAST_EDIT &&
          myNotesSame(row.Location, location) &&
          myNotesSame(row.App_Cycle, cycle),
      )
      .sort((x, y) => myNotesTimeMs(y.Edited_At) - myNotesTimeMs(x.Edited_At));
    const keep = existing[0];

    // One Bulk Edit apply saves in several steps (one per field). Steps of the
    // same batch add their employees to the row instead of replacing them.
    if (
      source === "BULK" &&
      body.merge === true &&
      keep &&
      batchId &&
      keep.Batch_ID === batchId
    ) {
      empIds = myNotesIds([...myNotesIds(keep.Emp_IDs), ...empIds]);
    }
    const total = empIds.length;
    let joined = empIds.join(",");
    if (joined.length > MYNOTES_IDS_LIMIT) {
      joined = joined.slice(0, MYNOTES_IDS_LIMIT);
      joined = joined.slice(0, joined.lastIndexOf(","));
    }

    const record = {
      Location: location,
      App_Cycle: cycle,
      Record_Type: MYNOTES_LAST_EDIT,
      Owner_Emp_ID: owner,
      Screen: "SHEET",
      Edit_Source: source,
      Emp_IDs: joined,
      Emp_Count: total,
      Batch_ID: batchId,
      Edited_At: now,
    };
    let saved;
    if (keep) {
      saved = await table.updateRow({ ROWID: rowId(keep), ...record });
      // A race can leave a second row for the same owner/location/cycle: drop it.
      for (const extra of existing.slice(1)) {
        await table.deleteRow(rowId(extra)).catch(() => {});
      }
    } else {
      saved = await table.insertRow(record);
    }
    return sendJson(res, 200, {
      success: true,
      data: {
        lastEdit: shapeLastEdit({ ...record, ...saved, Emp_IDs: joined }),
      },
    });
  }

  return sendJson(res, 400, {
    success: false,
    message: "Unknown my-notes action.",
  });
}

/* ============================================================
   DASHBOARD SETTINGS (Dashboard tab: Cards and flags, Guidelines)
   Table: LastEdit_MyNotes (same table as above, one more kind of row)

   Record_Type = DASH_SETTING   one saved setting of one login.
                                Owner_Emp_ID = the login's e-mail (lower case),
                                Location = the location the setting belongs to,
                                Batch_ID = the setting's name, Screen = "DASHBOARD".
   The setting is a JSON text kept in Note_Text; a big one is cut into pieces of
   DASHSET_CHUNK characters: Emp_Count = piece number (0, 1, ...), Emp_IDs =
   "<piece>/<pieces>". Saving a setting replaces all its pieces.

   Each login reads and writes only its own rows, so the settings follow the login
   to any browser or computer.
   ============================================================ */
const DASHSET_KIND = "DASH_SETTING";
const DASHSET_CHUNK = 4000;
const DASHSET_MAX_CHARS = 1000000;

const dashSetName = (value) =>
  String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_.: -]/g, "")
    .slice(0, 100);

async function handleDashSettings(req, res, identity, tables) {
  const owner = myNotesShort(identity.email).toLowerCase();
  if (!owner) {
    return sendJson(res, 409, {
      success: false,
      code: "NO_LOGIN",
      message: "This login has no e-mail, so settings cannot be saved to the account.",
    });
  }
  const table = tables.lastEditNotes;
  const method = String(req.method || "GET").toUpperCase();
  const mine = async (location) =>
    (await getAllRows(table)).filter(
      (row) =>
        row.Record_Type === DASHSET_KIND &&
        myNotesSame(row.Owner_Emp_ID, owner) &&
        myNotesSame(row.Location, location),
    );

  if (method === "GET") {
    const location = myNotesLocation(getQuery(req).location);
    const byName = new Map();
    (await mine(location)).forEach((row) => {
      const name = String(row.Batch_ID || "");
      if (!name) return;
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(row);
    });
    const settings = {};
    byName.forEach((pieces, name) => {
      pieces.sort(
        (x, y) => (Number(x.Emp_Count) || 0) - (Number(y.Emp_Count) || 0),
      );
      const wanted =
        Number(String(pieces[0].Emp_IDs || "").split("/")[1]) || pieces.length;
      // A save that stopped half way is skipped, not shown broken.
      if (pieces.length < wanted) return;
      settings[name] = pieces.map((piece) => String(piece.Note_Text || "")).join("");
    });
    return sendJson(res, 200, { success: true, data: { settings } }, req);
  }

  if (method !== "POST")
    return sendJson(res, 405, { success: false, message: "Method not allowed." });

  const body = await readBody(req);
  if (String(body.action || "") !== "save") {
    return sendJson(res, 400, { success: false, message: "Unknown dashboard settings action." });
  }
  const name = dashSetName(body.name);
  const location = myNotesLocation(body.location);
  const text = String(body.value == null ? "" : body.value);
  if (!name)
    return sendJson(res, 400, { success: false, message: "name is required." });
  if (text.length > DASHSET_MAX_CHARS)
    return sendJson(res, 413, { success: false, message: "This setting is too large to save." });

  const pieces = [];
  for (let at = 0; at < text.length; at += DASHSET_CHUNK)
    pieces.push(text.slice(at, at + DASHSET_CHUNK));
  if (!pieces.length) pieces.push("");
  const now = nowLocal();
  const old = (await mine(location)).filter(
    (row) => String(row.Batch_ID || "") === name,
  );
  // Write the new pieces first, then drop the old ones: a failure never loses the setting.
  const records = pieces.map((piece, index) => ({
    Location: location,
    App_Cycle: "",
    Record_Type: DASHSET_KIND,
    Owner_Emp_ID: owner,
    Screen: "DASHBOARD",
    Note_Text: piece,
    Emp_Count: index,
    Emp_IDs: index + "/" + pieces.length,
    Batch_ID: name,
    Edited_At: now,
  }));
  const results = await writeRowsInBatches(table, records, "insert", null);
  const failed = results.find((result) => !result.ok);
  if (failed) throw failed.error || new Error("Could not save the setting.");
  for (const row of old) await table.deleteRow(rowId(row)).catch(() => {});
  return sendJson(res, 200, { success: true, data: { name } });
}

/* ============================================================
   ERROR SCREEN (HR Operations > Error Screen)
   Table: Error_Screen (Data Store). Columns: Screen_Name, How_It_Occurred,
   Error_Message, Login_Email, Location, View_As, Cycle_Name, Status_Code, Source
   (+ CREATEDTIME, which is the "Date & Time" of the screen).

   GET  resource=errors            newest first (up to ERRORLOG_MAX_ROWS). Needs the
                                    Error Screen (view). A Location HR login only gets
                                    the errors of its assigned location (routeRequest
                                    sets query.location).
   POST resource=errors            the app reports an error. The login e-mail is taken
                                    from the signed-in session, never from the request.
   ============================================================ */
const ERRORLOG_MAX_ROWS = 1000;
const ERRORLOG_PAGE = 300; // ZCQL returns at most 300 rows per query
const ERRORLOG_TEXT_MAX = 4000;
const ERRORLOG_SAME_MS = 60 * 1000; // the same error from the same login is stored once a minute
const ERRORLOG_PER_MIN = 30; // one login cannot flood the table
const errorLogSeen = new Map(); // "email|screen|message" -> time
const errorLogRate = new Map(); // email -> { start, count }

const errorLogText = (value, max) =>
  String(value == null ? "" : value)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function errorLogRowOut(row) {
  const time = String(row.CREATEDTIME || "").replace("T", " ");
  return {
    id: String(row.ROWID || ""),
    time: time.slice(0, 19),
    screen: String(row.Screen_Name || ""),
    how: String(row.How_It_Occurred || ""),
    error: String(row.Error_Message || ""),
    login: String(row.Login_Email || ""),
    location: String(row.Location || ""),
    viewAs: String(row.View_As || ""),
    cycle: String(row.Cycle_Name || ""),
    status: row.Status_Code == null || row.Status_Code === "" ? null : Number(row.Status_Code),
    source: String(row.Source || ""),
  };
}

async function readErrorLogRows(tables) {
  const zcql = tables.zcql;
  if (zcql && typeof zcql.executeZCQLQuery === "function") {
    try {
      const rows = [];
      for (let offset = 0; offset < ERRORLOG_MAX_ROWS; offset += ERRORLOG_PAGE) {
        const page = await fastReadQuery(
          zcql,
          "SELECT * FROM Error_Screen ORDER BY CREATEDTIME DESC LIMIT " +
            offset +
            ", " +
            ERRORLOG_PAGE,
          "Error_Screen page",
        );
        const list = Array.isArray(page) ? page : [];
        list.forEach((item) => rows.push(item.Error_Screen || item));
        if (list.length < ERRORLOG_PAGE) break;
      }
      return rows;
    } catch (error) {
      console.warn("Error_Screen ZCQL read failed, reading the table instead:", error?.message || error);
    }
  }
  const all = await getAllRows(tables.errorScreen);
  return all
    .sort((x, y) => String(y.CREATEDTIME || "").localeCompare(String(x.CREATEDTIME || "")))
    .slice(0, ERRORLOG_MAX_ROWS);
}

async function handleErrors(req, res, identity, tables, query) {
  const method = String(req.method || "GET").toUpperCase();

  if (method === "GET") {
    const wanted = String((query && query.location) || "").trim().toLowerCase();
    const rows = (await readErrorLogRows(tables))
      .map(errorLogRowOut)
      .filter((row) => !wanted || wanted === "all" || row.location.toLowerCase() === wanted);
    return sendJson(res, 200, { success: true, data: { errors: rows } }, req);
  }

  if (method !== "POST")
    return sendJson(res, 405, { success: false, message: "Method not allowed." });

  const email = errorLogText(identity.email, 255).toLowerCase();
  const body = await readBody(req);
  const message = errorLogText(body.error, ERRORLOG_TEXT_MAX);
  if (!message)
    return sendJson(res, 400, { success: false, message: "error is required." });

  const now = Date.now();
  const rate = errorLogRate.get(email);
  if (!rate || now - rate.start > 60000) errorLogRate.set(email, { start: now, count: 1 });
  else if (++rate.count > ERRORLOG_PER_MIN)
    return sendJson(res, 200, { success: true, data: { stored: false, reason: "rate-limited" } });

  const screen = errorLogText(body.screen, 255);
  const key = email + "|" + screen + "|" + message;
  const last = errorLogSeen.get(key);
  if (last && now - last < ERRORLOG_SAME_MS)
    return sendJson(res, 200, { success: true, data: { stored: false, reason: "duplicate" } });
  errorLogSeen.set(key, now);
  if (errorLogSeen.size > 500) {
    errorLogSeen.forEach((at, k) => {
      if (now - at > ERRORLOG_SAME_MS) errorLogSeen.delete(k);
    });
  }

  const record = {
    Screen_Name: screen,
    How_It_Occurred: errorLogText(body.how, ERRORLOG_TEXT_MAX),
    Error_Message: message,
    Login_Email: email,
    Location: errorLogText(body.location, 255),
    View_As: errorLogText(body.viewAs, 255),
    Cycle_Name: errorLogText(body.cycle, 255),
    Source: errorLogText(body.source, 255),
  };
  const status = Number(body.status);
  if (Number.isFinite(status) && status > 0) record.Status_Code = Math.round(status);
  await tables.errorScreen.insertRow(record);
  return sendJson(res, 200, { success: true, data: { stored: true } });
}

/* ============================================================
   BULK EDIT "HISTORY" + "SCENARIOS" (saved per appraisal cycle)
   Table: LastEdit_MyNotes (same table as above, two more kinds of row)

   Record_Type = BULK_BATCH     one Bulk Edit apply / restore of a cycle.
   Record_Type = BULK_SCENARIO  one saved Scenario of a cycle.
   Both: App_Cycle = cycle id, Owner_Emp_ID = "BULK" (never a real employee, so
   the Tech-Ed notes above never see these rows), Screen = "BULK", Batch_ID = the
   item id. The item is a JSON text kept in Note_Text; a big one is cut into
   pieces of BULKSTATE_CHUNK characters: Emp_Count = piece number (0, 1, ...),
   Emp_IDs = "<piece>/<pieces>". Saving an item replaces all its pieces.

   Everyone with Bulk Edit access sees the same history and scenarios of a cycle.
   ============================================================ */
const BULKSTATE_KINDS = { batches: "BULK_BATCH", scenarios: "BULK_SCENARIO" };
const BULKSTATE_OWNER = "BULK";
const BULKSTATE_CHUNK = 4000;
const BULKSTATE_MAX_ITEM_CHARS = 2000000;
const BULKSTATE_MAX_BATCHES = 200;

const bulkStateId = (value) =>
  String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_.-]/g, "")
    .slice(0, 100);

async function bulkStateRows(tables, kind, cycle) {
  return (await getAllRows(tables.lastEditNotes)).filter(
    (row) =>
      row.Record_Type === kind &&
      row.Owner_Emp_ID === BULKSTATE_OWNER &&
      String(row.App_Cycle || "").trim() === cycle,
  );
}

// Pieces of every item, joined back into { id, data, editedAtMs }, oldest first.
function bulkStateItems(rows) {
  const byId = new Map();
  rows.forEach((row) => {
    const id = String(row.Batch_ID || "");
    if (!id) return;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(row);
  });
  const items = [];
  byId.forEach((pieces, id) => {
    pieces.sort(
      (x, y) => (Number(x.Emp_Count) || 0) - (Number(y.Emp_Count) || 0),
    );
    const wanted =
      Number(String(pieces[0].Emp_IDs || "").split("/")[1]) || pieces.length;
    // An incomplete item (a save that stopped half way) is skipped, not shown broken.
    if (pieces.length < wanted) return;
    try {
      const data = JSON.parse(
        pieces.map((piece) => String(piece.Note_Text || "")).join(""),
      );
      items.push({
        id,
        data,
        editedAtMs: Math.max(
          ...pieces.map((piece) => myNotesTimeMs(piece.Edited_At)),
        ),
      });
    } catch (error) {
      /* unreadable item: skip */
    }
  });
  return items.sort((x, y) => x.editedAtMs - y.editedAtMs);
}

async function bulkStateSave(tables, kind, cycle, id, data, location) {
  const json = JSON.stringify(data);
  if (json.length > BULKSTATE_MAX_ITEM_CHARS) {
    throw new ApiError(413, "This is too large to save to the cycle.");
  }
  const pieces = [];
  for (let at = 0; at < json.length; at += BULKSTATE_CHUNK)
    pieces.push(json.slice(at, at + BULKSTATE_CHUNK));
  const now = nowLocal();
  const table = tables.lastEditNotes;
  const old = (await bulkStateRows(tables, kind, cycle)).filter(
    (row) => String(row.Batch_ID || "") === id,
  );
  // Write the new pieces first, then drop the old ones: a failure never loses the item.
  const records = pieces.map((text, index) => ({
    Location: location,
    App_Cycle: cycle,
    Record_Type: kind,
    Owner_Emp_ID: BULKSTATE_OWNER,
    Screen: "BULK",
    Note_Text: text,
    Emp_Count: index,
    Emp_IDs: index + "/" + pieces.length,
    Batch_ID: id,
    Edited_At: now,
  }));
  await writeRowsInBatches(table, records, "insert", null).then((results) => {
    const failed = results.find((result) => !result.ok);
    if (failed) throw failed.error || new Error("Could not save to the cycle.");
  });
  for (const row of old) await table.deleteRow(rowId(row)).catch(() => {});
}

async function bulkStateDelete(tables, kind, cycle, id) {
  const rows = (await bulkStateRows(tables, kind, cycle)).filter(
    (row) => String(row.Batch_ID || "") === id,
  );
  for (const row of rows) await tables.lastEditNotes.deleteRow(rowId(row));
  return rows.length;
}

async function handleBulkState(req, res, identity, tables) {
  const method = String(req.method || "GET").toUpperCase();
  const location = myNotesLocation(identity.location);

  if (method === "GET") {
    const query = getQuery(req);
    const cycle = myNotesShort(query.cycle);
    const type = String(query.type || "").toLowerCase();
    if (!cycle)
      return sendJson(res, 400, {
        success: false,
        message: "cycle is required.",
      });
    if (!BULKSTATE_KINDS[type])
      return sendJson(res, 400, {
        success: false,
        message: "type must be batches or scenarios.",
      });
    const items = bulkStateItems(
      await bulkStateRows(tables, BULKSTATE_KINDS[type], cycle),
    );
    const list = items.map((item) => ({
      ...item.data,
      id: item.data && item.data.id != null ? item.data.id : item.id,
    }));
    return sendJson(res, 200, { success: true, data: { [type]: list } }, req);
  }
  if (method !== "POST")
    return sendJson(res, 405, {
      success: false,
      message: "Method not allowed.",
    });

  const body = await readBody(req);
  const action = String(body.action || "");
  const cycle = myNotesShort(body.cycle);
  if (!cycle)
    return sendJson(res, 400, {
      success: false,
      message: "cycle is required.",
    });

  if (action === "save_batch" || action === "save_scenario") {
    const isBatch = action === "save_batch";
    const item = isBatch ? body.batch : body.scenario;
    const id = bulkStateId(item && item.id);
    if (!item || typeof item !== "object" || !id) {
      return sendJson(res, 400, {
        success: false,
        message: (isBatch ? "batch" : "scenario") + " with an id is required.",
      });
    }
    const kind = isBatch ? BULKSTATE_KINDS.batches : BULKSTATE_KINDS.scenarios;
    await bulkStateSave(tables, kind, cycle, id, { ...item, id }, location);
    if (isBatch) {
      // Keep the history to the most recent batches of the cycle.
      const all = bulkStateItems(await bulkStateRows(tables, kind, cycle));
      for (const extra of all.slice(
        0,
        Math.max(0, all.length - BULKSTATE_MAX_BATCHES),
      )) {
        await bulkStateDelete(tables, kind, cycle, extra.id).catch(() => {});
      }
    }
    return sendJson(res, 200, { success: true, data: { id } });
  }

  if (action === "delete_scenario") {
    const id = bulkStateId(body.id);
    if (!id)
      return sendJson(res, 400, { success: false, message: "id is required." });
    await bulkStateDelete(tables, BULKSTATE_KINDS.scenarios, cycle, id);
    return sendJson(res, 200, { success: true, data: { id } });
  }

  return sendJson(res, 400, {
    success: false,
    message: "Unknown bulk state action.",
  });
}

async function routeRequest(req, res, identity, resource, a) {
  const writeDeadline = Date.now() + WRITE_TIME_LIMIT_MS;
  const enforced = Boolean(a && a.enforced);
  // Location Master writes are checked against the caller's assigned row below.
  if (!resource.startsWith("exceptional-")) {
    // A matrix approver with a request at their level may read it and review it,
  // whatever screens their role has for payroll.
  let approving = false;
  if ((resource === "exceptional-data" && req.method === "GET") || resource === "exceptional-requests") {
    const mine = String(identity.email || "").trim().toLowerCase();
    const found = await catalyst.initialize(req, { scope: "admin" }).zcql().executeZCQLQuery(
      "SELECT request_data FROM Exceptional_Appraisal_Requests ORDER BY ROWID DESC LIMIT 0, 300",
    ).catch(() => []);
    approving = found.some((item) => reachedApprover(item.Exceptional_Appraisal_Requests || item, mine));
  }
  if (!approving) access.guard(a, () => requirePayrollAccess(a, resource, req.method));
  }

  const isCycleWrite = resource.startsWith("cycles/") && req.method !== "GET";
  if (
    !enforced &&
    isCycleWrite &&
    !isHR(identity.user) &&
    roleName(identity.user) !== "location hr"
  ) {
    return sendJson(res, 403, {
      success: false,
      message: "HR role is required to administer appraisal cycles.",
    });
  }
  if (resource === "session") {
    return sendJson(res, 200, {
      success: true,
      data: {
        id: identity.id,
        name: identity.name,
        email: identity.email,
        role: identity.role,
        location: identity.location || "",
        empId: identity.empId || "",
      },
    });
  }
  const techEdUser = !enforced && isTechEd(identity.user);
  // Location, cycle and schema metadata are needed by every authenticated app
  // account, including Catalyst "App User" accounts with an application role
  // assigned through AccessOverride. Do not apply the legacy Catalyst-role gate
  // to these read-only dropdown/bootstrap requests.
  const isMetadataRead =
    req.method === "GET" && ["schema", "locations"].includes(resource);

  if (
    !enforced &&
    !canAccessPayroll(identity.user) &&
    resource !== "exceptional-data" && !resource.startsWith("exceptional-requests") &&
    !resource.startsWith("cycles") &&
    !isMetadataRead &&
    !resource.startsWith("exceptional-") &&
    !(resource === "errors" && req.method === "POST")
  ) {
    return sendJson(res, 403, {
      success: false,
      message:
        "HR, Comp. Manager, or Tech-Ed role is required for payroll access.",
    });
  }

  if (
    techEdUser &&
    req.method !== "GET" &&
    resource !== "session" &&
    resource !== "mynotes" &&
    resource !== "exceptional-employees" &&
    resource !== "exceptional-data" &&
    !resource.startsWith("exceptional-requests") &&
    resource !== "dashsettings" &&
    resource !== "errors"
  ) {
    return sendJson(res, 403, {
      success: false,
      message: "Tech-Ed users have read-only payroll access.",
    });
  }

  const adminApp = catalyst.initialize(req, { scope: "admin" });
  const tables = await requirePayrollTables(adminApp);
  const query = getQuery(req);
  if (a && a.role === "locationHr") {
    const assigned = String(
      a.assignedLocation || a.scope?.location || "",
    ).trim();
    if (!assigned)
      throw new access.HttpError(
        403,
        "No location is assigned to your Location HR account.",
      );
    const requested = String(query.location || "").trim();
    if (requested && requested.toLowerCase() !== assigned.toLowerCase())
      throw new access.HttpError(
        403,
        "You can access only your assigned location: " + assigned + ".",
      );
    query.location = assigned;
  }
  const actor = identity.name || identity.email;

  // Exceptional appraisal and bonus data live in their dedicated tables.
  // These operations are always scoped to one active Exceptional cycle.
  if (resource === "exceptional-data" && (req.method === "GET" || req.method === "POST")) {
    const body = req.method === "POST" ? await readBody(req) : {};
    const cycleId = String(query.cycleId || query.cycle_id || body.cycleId || body.cycle_id || "").trim();
    if (!cycleId) throw new ApiError("Exceptional cycle ID is required.", 400);

    const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
    const cycle = cycles.find((item) => String(item.id) === cycleId);
    if (!cycle || String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional" || cycle.archived || cycle.hidden) {
      throw new ApiError("The selected cycle is not an available Exceptional cycle.", 409);
    }
    if (req.method === "POST" && String(cycle.status || "").toLowerCase() !== "active") {
      throw new ApiError("Only an active Exceptional cycle can be edited.", 409);
    }

    const isGlobalHr = a?.role === "hr" || isHR(identity.user);
    const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
    const isTechEd = a?.role === "techEd" || techEdUser;
    const isFinance = !isGlobalHr && !isLocationHr && !isTechEd && isFinanceController(identity.user, a);
    const approverRows = (await getAllRows(tables.exceptionalRequests)).filter((r) => reachedApprover(r, String(identity.email || "").trim().toLowerCase()));
    if (!isGlobalHr && !isLocationHr && !isTechEd && !isFinance && !(approverRows.length && req.method === "GET")) {
      throw new access.HttpError(403, "Only Global HR, assigned Location HR, Finance Controller, or the assigned Tech-Ed can access Exceptional appraisal data.");
    }
    if (isFinance && req.method !== "GET") {
      throw new access.HttpError(403, "The Finance Controller can review Exceptional appraisals but cannot edit them.");
    }

    const [appraisalRows, bonusRows, masters, locations, payrollRows] = await Promise.all([
      getAllRows(tables.exceptionalAppraisalSheet),
      getAllRows(tables.exceptionalBonusDetails),
      readTableFast(tables, "employeeMaster"),
      getAllRows(tables.locations),
      readTableFast(tables, "payroll"),
    ]);
    const cycleRef = String(cycle.sourceRowId || cycle.id);
    const cycleMatches = (row) => referenceId(row.appraisal_cycle_id) === cycleRef || referenceId(row.appraisal_cycle_id) === String(cycle.id);
    const visibleMasters = masters.filter((master) =>
      inCycleLocation(cycle, master, locations) &&
      (isGlobalHr || isFinance ||
        (isLocationHr && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations)
          .has(normalizedLocationValue(employeeLocationName(master, locations)))) ||
        (isTechEd && (employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))))
    );
    const visibleEmpIds = new Set(visibleMasters.map((master) => String(master.emp_id || master.employee_id || "").trim().toLowerCase()));
    const visibleMasterIds = new Set(visibleMasters.map((master) => String(master.ROWID || master.rowid || "").trim()));

    // Exceptional_Appraisal_Sheet stores appraisal inputs, not the Employee
    // Master assignment fields. Enrich each response row with the current
    // Employee_Master record and resolve assignment lookups to "EMP ID - Name"
    // so both Exceptional right panels can display the actual people.
    const masterByEmpIdForPanel = new Map(
      masters.map((master) => [
        String(master.emp_id || master.employee_id || "").trim().toLowerCase(),
        master,
      ]).filter(([key]) => key),
    );
    const masterByRowIdForPanel = new Map(
      masters.map((master) => [
        String(master.ROWID || master.rowid || "").trim(),
        master,
      ]).filter(([key]) => key),
    );
    const personLabelForPanel = (master) => {
      if (!master) return "";
      const id = String(master.emp_id || master.employee_id || "").trim();
      const name = String(master.emp_name || master.employee_name || master.name || "").trim();
      return id && name ? id + " - " + name : name || id;
    };
    const resolvePersonForPanel = (value) => {
      if (value === null || value === undefined || value === "") return "";
      const candidates = [
        ...lookupReferenceValues(value),
        typeof value === "object"
          ? value.emp_id || value.employee_id || value.id || value.ROWID || value.rowid || value.name || value.value || ""
          : value,
      ].map((item) => String(item || "").trim()).filter(Boolean);
      for (const candidate of candidates) {
        const byRow = masterByRowIdForPanel.get(candidate);
        if (byRow) return personLabelForPanel(byRow);
        const byId = masterByEmpIdForPanel.get(candidate.toLowerCase());
        if (byId) return personLabelForPanel(byId);
        const idPart = candidate.split(/\\s+-\\s+/)[0].trim();
        const bySplitId = masterByEmpIdForPanel.get(idPart.toLowerCase());
        if (bySplitId) return personLabelForPanel(bySplitId);
      }
      const normalized = (value) => String(value || "").trim().replace(/\\s+/g, " ").toLowerCase();
      const matches = masters.filter((master) => {
        const name = normalized(master.emp_name || master.employee_name || master.name);
        return name && candidates.some((candidate) => normalized(candidate) === name);
      });
      return matches.length === 1 ? personLabelForPanel(matches[0]) : "";
    };
    // Declared at handler scope (not inside the GET block) because
    // enrichExceptionalAppraisalRow closes over them. The GET block below
    // assigns priorCycle and fills previousPayrollByEmployee before the
    // enrich function is ever called.
    let priorCycle = null;
    const previousPayrollByEmployee = new Map();
    const enrichExceptionalAppraisalRow = (row) => {
      const rawEmployeeId = String(row.emp_id || row.employee_id || "").trim();
      // Older Exceptional rows may store Employee_Master ROWID in emp_id;
      // newer rows store the business Employee ID. Resolve both forms before
      // looking up the archived Payroll_Data row.
      const master =
        masterByEmpIdForPanel.get(rawEmployeeId.toLowerCase()) ||
        masterByRowIdForPanel.get(referenceId(row.emp_id)) ||
        masterByRowIdForPanel.get(referenceId(row.employee_id)) ||
        {};
      const empId = String(master.emp_id || master.employee_id || rawEmployeeId).trim();
      const compManager = resolvePersonForPanel(
        master.comp_manager ?? master.comp_manager_id ?? row.comp_manager ?? row.comp_manager_id,
      );
      const techEd = resolvePersonForPanel(
        master.appraiser_tech_ed ?? master.appraiser_tech_ed1 ?? row.appraiser_tech_ed,
      );
      // Employee_Master stores the reporting manager in `repo_manager` (the
      // Annual employees API reads that column first); `reporting_manager`
      // only exists on some rows. Check both so "Reports to" is never blank.
      const reportingManagerRaw =
        master.repo_manager ?? master.reporting_manager ?? master.reporting_manager_id ??
          row.repo_manager ?? row.reporting_manager ?? row.reporting_manager_id;
      const reportingManager =
        resolvePersonForPanel(reportingManagerRaw) ||
        (typeof reportingManagerRaw === "string" ? reportingManagerRaw.trim() : "");
      const previousPayroll = previousPayrollByEmployee.get(empId.toLowerCase()) || {};
      // Payroll uploads/older archived cycles can have Current Annual Base
      // Pay populated while the derived new_base_pay column is blank. Prefer
      // the finalized New Base Pay, then fall back to the archived payroll
      // base-pay fields rather than silently returning 0.
      const previousNewBasePay = Number(
        previousPayroll.new_base_pay ?? previousPayroll.newBasePay ??
        previousPayroll.new_base_salary ?? previousPayroll.newBaseSalary ??
        previousPayroll.current_annual_base_pay ?? previousPayroll.currentAnnualBasePay ??
        previousPayroll.base_pay ?? previousPayroll.current_base_pay ?? 0
      ) || Number(row.current_annual_base_pay ?? row.currentAnnualBasePay ?? 0) || 0;
      const previousPerformanceBonus = Number(
        previousPayroll.performance_bonus ?? previousPayroll.performanceBonus ?? 0
      ) || 0;
      const previousRetentionBonus = Number(
        previousPayroll.retention_bonus ?? previousPayroll.retentionBonus ?? 0
      ) || 0;
      return {
        ...master,
        ...row,
        emp_id: empId || String(master.emp_id || ""),
        employee_name: String(row.employee_name || master.emp_name || master.employee_name || master.name || ""),
        designation: String(row.designation || master.designation || ""),
        // Previous-cycle compensation is read from Payroll_Data for this
        // employee and the immediately preceding archived cycle. Do not use
        // Employee_Master base pay or PB/RB-to-be-paid as a bonus substitute.
        current_annual_base_pay: previousNewBasePay,
        currentAnnualBasePay: previousNewBasePay,
        previous_year_performance_bonus: previousPerformanceBonus,
        previousYearPerformanceBonus: previousPerformanceBonus,
        previous_year_retention_bonus: previousRetentionBonus,
        previousYearRetentionBonus: previousRetentionBonus,
        pb_to_be_paid: Number(previousPayroll.pb_to_be_paid ?? previousPayroll.pbToBePaid ?? 0) || 0,
        pbToBePaid: Number(previousPayroll.pb_to_be_paid ?? previousPayroll.pbToBePaid ?? 0) || 0,
        rb_to_be_paid: Number(previousPayroll.rb_to_be_paid ?? previousPayroll.rbToBePaid ?? 0) || 0,
        rbToBePaid: Number(previousPayroll.rb_to_be_paid ?? previousPayroll.rbToBePaid ?? 0) || 0,
        month_pb: String(previousPayroll.month_pb ?? previousPayroll.monthPB ?? ""),
        monthPB: String(previousPayroll.month_pb ?? previousPayroll.monthPB ?? ""),
        month_rb: String(previousPayroll.month_rb ?? previousPayroll.monthRB ?? ""),
        monthRB: String(previousPayroll.month_rb ?? previousPayroll.monthRB ?? ""),
        pb_installment: Number(previousPayroll.pb_installment ?? previousPayroll.pbInstallment ?? 0) || 0,
        pbInstallment: Number(previousPayroll.pb_installment ?? previousPayroll.pbInstallment ?? 0) || 0,
        bonus_source_cycle_name: priorCycle?.name || priorCycle?.cycle_name || "",
        bonusSourceCycleName: priorCycle?.name || priorCycle?.cycle_name || "",
        comp_manager: compManager,
        comp_manager_display: compManager,
        appraiser_tech_ed: techEd,
        appraiser_tech_ed_appraisal_sheet: techEd,
        reporting_manager: reportingManager ||
          (typeof master.repo_manager === "string" ? master.repo_manager : "") ||
          (typeof master.reporting_manager === "string" ? master.reporting_manager : "") ||
          (typeof row.reporting_manager === "string" ? row.reporting_manager : ""),
        reporting_manager_display: reportingManager,
        wissen_experience: master.wissen_experience ?? row.wissen_experience,
        total_experience: master.total_experience ?? row.total_experience,
        date_of_join: master.date_of_join || master.joining_date || row.date_of_join || "",
        location: employeeLocationName(master, locations) || row.location || "",
        status: String(master.emp_status || master.status || row.status || "Active"),
      };
    };
    const reached = new Set(approverRows.filter(cycleMatches).map((r) => String(r.emp_id || "").trim().toLowerCase()));
    const inVisibleScope = (row) => {
      if (reached.has(String(row.emp_id || "").trim().toLowerCase())) return true;
      const empId = String(row.emp_id || "").trim().toLowerCase();
      const employeeId = referenceId(row.employee_id);
      return visibleEmpIds.has(empId) || visibleMasterIds.has(employeeId);
    };

    if (req.method === "GET") {
      const cycleYear = (item) => {
        const name = String(item?.name || item?.cycle_name || item?.appraisal_cycle_name || "");
        const years = [...name.matchAll(/(?:19|20)\d{2}|\b\d{2}\b/g)].map((match) => {
          const value = Number(match[0]);
          return value < 100 ? 2000 + value : value;
        });
        if (years.length) return Math.max(...years);
        const date = item?.end_date || item?.close_date || item?.effective_date || "";
        const year = date ? new Date(date).getFullYear() : 0;
        return Number.isFinite(year) ? year : 0;
      };
      const processRank = (item) => String(cycleProcessOf(item)).toLowerCase() === "exceptional" ? 1 : 0;
      const currentYear = cycleYear(cycle);
      priorCycle = cycles
        .filter((item) => {
          if (String(item.id) === String(cycle.id)) return false;
          if (String(item.status || "").toLowerCase() !== "archived" && !item.archived) return false;
          const process = String(cycleProcessOf(item)).toLowerCase();
          if (!["annual", "exceptional"].includes(process)) return false;
          const year = cycleYear(item);
          return year > 0 && currentYear > 0 &&
            (year < currentYear || (year === currentYear &&
              String(cycleProcessOf(cycle)).toLowerCase() === "exceptional" && process === "annual"));
        })
        .sort((left, right) =>
          cycleYear(right) - cycleYear(left) ||
          processRank(right) - processRank(left) ||
          String(right.end_date || right.close_date || right.effective_date || "")
            .localeCompare(String(left.end_date || left.close_date || left.effective_date || "")),
        )[0] || null;
      // "For this year" always comes from the most recent Annual cycle,
      // even when an Exceptional cycle sits between it and this cycle.
      const annualSourceCycle = cycles
        .filter((item) => {
          if (String(item.id) === String(cycle.id)) return false;
          if (String(item.status || "").toLowerCase() !== "archived" && !item.archived) return false;
          if (String(cycleProcessOf(item)).toLowerCase() !== "annual") return false;
          const year = cycleYear(item);
          return year > 0 && currentYear > 0 &&
            (year < currentYear || (year === currentYear &&
              String(cycleProcessOf(cycle)).toLowerCase() === "exceptional"));
        })
        .sort((left, right) =>
          cycleYear(right) - cycleYear(left) ||
          String(right.end_date || right.close_date || right.effective_date || "")
            .localeCompare(String(left.end_date || left.close_date || left.effective_date || "")),
        )[0] || null;

      const historyBonuses = [];
      const sourceCycleIds = (sourceCycle) => new Set([
        String(sourceCycle.id || ""),
        String(sourceCycle.sourceRowId || sourceCycle.id || ""),
      ].filter(Boolean));
      const businessEmployeeId = (rawValue) => {
        const raw = referenceId(rawValue);
        const master = masterByRowIdForPanel.get(raw) ||
          masterByEmpIdForPanel.get(String(rawValue || "").trim().toLowerCase());
        return String(master?.emp_id || master?.employee_id || rawValue || "").trim();
      };

      // Temporary Payroll_Data source for the immediately previous cycle.
      // Keep the previous Bonus_Details implementation below commented out
      // until the permanent source is confirmed.
      if (priorCycle) {
        const priorIds = sourceCycleIds(priorCycle);
        const priorName = String(priorCycle.name || priorCycle.cycle_name || "").trim().toLowerCase();
        payrollRows.forEach((row) => {
          const cycleRef = referenceId(
            row.appraisal_cycle_id || row.appraisal_cycle_name || row.cycle_id || ""
          );
          const cycleText = String(
            row.appraisal_cycle_name || row.appraisal_year || row.fy_year || row.cycle_name || row.cycle || ""
          ).trim().toLowerCase();
          if (!priorIds.has(cycleRef) && !(priorName && cycleText === priorName)) return;
          const empId = businessEmployeeId(row.emp_id || row.employee_id || row.emp_ID);
          if (!empId) return;
          const key = empId.toLowerCase();
          const previous = previousPayrollByEmployee.get(key);
          const rowTime = String(row.MODIFIEDTIME || row.CREATEDTIME || row.ROWID || "");
          const previousTime = String(previous?.MODIFIEDTIME || previous?.CREATEDTIME || previous?.ROWID || "");
          if (!previous || rowTime.localeCompare(previousTime, undefined, { numeric: true }) > 0) {
            previousPayrollByEmployee.set(key, row);
          }
        });
      }

      // Build the history sources explicitly before reading them.
      // The immediately previous cycle supplies committed history; the
      // latest Annual cycle separately supplies the current-year baseline.
      const exceptionalHistorySources = [];
      const addedHistoryCycleIds = new Set();
      if (priorCycle) {
        const id = String(priorCycle.id || priorCycle.sourceRowId || "");
        exceptionalHistorySources.push({
          cycle: priorCycle,
          kind: String(cycleProcessOf(priorCycle)).toLowerCase() === "exceptional"
            ? "committed"
            : "annual",
        });
        if (id) addedHistoryCycleIds.add(id);
      }
      if (annualSourceCycle) {
        const id = String(annualSourceCycle.id || annualSourceCycle.sourceRowId || "");
        if (!id || !addedHistoryCycleIds.has(id)) {
          exceptionalHistorySources.push({ cycle: annualSourceCycle, kind: "annual" });
          if (id) addedHistoryCycleIds.add(id);
        }
      }

      for (const sourceInfo of exceptionalHistorySources) {
        const sourceCycle = sourceInfo.cycle;
        const sourceIds = sourceCycleIds(sourceCycle);
        const sourceName = String(sourceCycle.name || sourceCycle.cycle_name || "").trim().toLowerCase();

        /*
         * TEMPORARILY DISABLED: previous Exceptional-cycle Bonus_Details source.
         * Retained here for review after the user's discussion with their colleague.
         *
                 if (sourceInfo.kind === "committed") {
                   // Previous Exceptional PB/RB is stored in Bonus_Details, not Payroll_Data.
                   // Roll up its installment rows into one committed record per employee/type.
                   const priorExceptionalRows = bonusRows.filter((row) =>
                     sourceIds.has(referenceId(row.appraisal_cycle_id || row.cycle_id || "")),
                   );
                   const grouped = new Map();
                   const aggregateKeys = new Set();
                   // The consolidated row carries the final archived PB/RB totals,
                   // including the annual baseline and any approved Exceptional change.
                   priorExceptionalRows.forEach((row) => {
                     if (String(row.record_type || "").trim().toUpperCase() !== "CONSOLIDATED") return;
                     const empId = businessEmployeeId(row.emp_id || row.employee_id);
                     if (!empId) return;
                     for (const type of ["PB", "RB"]) {
                       const prefix = type.toLowerCase();
                       const amount =
                         Number(row[prefix + "_committed_this_fy"]) ||
                         (Number(row[prefix + "_annual_amount"]) || 0) +
                         (Number(row[prefix + "_new_amount"]) || 0);
                       if (amount <= 0) continue;
                       const paid = Number(row[prefix + "_paid_amount"]) || 0;
                       const due = Number(row[prefix + "_due_amount"]) || Math.max(0, amount - paid);
                       const key = empId.toLowerCase() + "|" + type;
                       grouped.set(key, { emp_id: empId, type, amount, paid, due, month: "" });
                       aggregateKeys.add(key);
                     }
                   });
                   // Older Exceptional cycles may not have a consolidated row. In that
                   // case, fall back to their installment/request rows without double counting.
                   priorExceptionalRows.forEach((row) => {
                     const type = String(row.record_type || "").trim().toUpperCase();
                     if (!["PB", "RB"].includes(type)) return;
                     const status = String(row.payment_status || "").trim().toLowerCase();
                     if (["cancelled", "canceled", "withdrawn"].includes(status)) return;
                     const source = String(row.source || "").trim().toLowerCase();
                     const amount =
                       Number(row.new_request_amount) ||
                       Number(row.installment_amount) ||
                       Number(row.committed_amount) ||
                       Number(row.eligible_amount) ||
                       0;
                     if (!amount || (!/exceptional|request/.test(source) && !(Number(row.new_request_amount) > 0))) return;
                     const empId = businessEmployeeId(row.emp_id || row.employee_id);
                     if (!empId) return;
                     const key = empId.toLowerCase() + "|" + type;
                     if (aggregateKeys.has(key)) return;
                     const item = grouped.get(key) || {
                       emp_id: empId, type, amount: 0, paid: 0, due: null, month: "",
                     };
                     item.amount += amount;
                     item.paid += Number(row.paid_amount) ||
                       (["paid", "completed", "settled"].includes(status) ? amount : 0);
                     if (!item.month && row.payment_month) item.month = String(row.payment_month);
                     grouped.set(key, item);
                   });
                   for (const item of grouped.values()) {
                     historyBonuses.push({
                       emp_id: item.emp_id,
                       record_type: item.type,
                       bonus_type: item.type,
                       source: "Previous cycle committed",
                       committed_amount: item.amount,
                       eligible_amount: item.amount,
                       installment_amount: item.amount,
                       paid_amount: item.paid,
                       due_amount: Number.isFinite(item.due) && item.due >= 0 ? item.due : Math.max(0, item.amount - item.paid),
                       payment_month: item.month,
                       payment_status: item.paid >= item.amount ? "Paid" : "Due",
                       historical_cycle_id: String(sourceCycle.sourceRowId || sourceCycle.id),
                       historical_cycle_name: String(sourceCycle.name || sourceCycle.cycle_name || ""),
                     });
                   }
                   continue;
                 }
         
                  */

        // Archived Payroll_Data stores the cycle foreign key in
        // appraisal_cycle_name and the Employee_Master ROWID in emp_id.
        const sourcePayroll = payrollRows.filter((row) => {
          const cycleRef = referenceId(
            row.appraisal_cycle_id || row.appraisal_cycle_name || row.cycle_id || "",
          );
          const cycleText = String(
            row.appraisal_cycle_name || row.appraisal_year || row.fy_year || row.cycle_name || row.cycle || "",
          ).trim().toLowerCase();
          return sourceIds.has(cycleRef) || Boolean(sourceName && cycleText === sourceName);
        });
        const amountsByEmployee = new Map();
        sourcePayroll.forEach((row) => {
          const empId = businessEmployeeId(row.emp_id || row.employee_id || row.emp_ID);
          if (!empId) return;
          const key = empId.toLowerCase();
          const item = amountsByEmployee.get(key) || {
            emp_id: empId,
            pbAnnual: 0, pbDue: 0, pbMonth: "", pbInstallment: 0,
            rbAnnual: 0, rbDue: 0, rbMonth: "", rbInstallment: 0,
          };
          const pbAnnual = Number(row.performance_bonus ?? row.performanceBonus ?? 0) || 0;
          const pbDue = Number(row.pb_to_be_paid ?? row.pbToBePaid ?? row.pb_paid ?? 0) || 0;
          const rbAnnual = Number(row.retention_bonus ?? row.retentionBonus ?? 0) || 0;
          const rbDue = Number(row.rb_to_be_paid ?? row.rbToBePaid ?? row.rb_paid ?? 0) || 0;
          if (pbAnnual >= item.pbAnnual) {
            item.pbAnnual = pbAnnual;
            item.pbMonth = String(row.month_pb || row.monthPB || item.pbMonth || "");
            // The installment count selected in the archived Annual cycle is
            // stored on Payroll_Data. Use that value for the Exceptional month
            // schedule instead of a possibly stale Employee_Master value.
            item.pbInstallment = Number(row.pb_installment ?? row.pbInstallment) || item.pbInstallment || 0;
          }
          item.pbDue = Math.max(item.pbDue, pbDue);
          if (rbAnnual >= item.rbAnnual) {
            item.rbAnnual = rbAnnual;
            item.rbMonth = String(row.month_rb || row.monthRB || item.rbMonth || "");
            item.rbInstallment = Number(row.rb_installment ?? row.rbInstallment) || item.rbInstallment || 0;
          }
          item.rbDue = Math.max(item.rbDue, rbDue);
          amountsByEmployee.set(key, item);
        });

        for (const item of amountsByEmployee.values()) {
          const master = masterByEmpIdForPanel.get(String(item.emp_id || "").trim().toLowerCase()) || {};
          const installmentMonths = ["May", "Aug", "Nov", "Feb"];
          const splitInstallments = (amount, count) => {
            const safeCount = Math.max(1, Math.min(4, Number(count) || 1));
            const cents = Math.round((Number(amount) || 0) * 100);
            const base = Math.floor(cents / safeCount);
            const remainder = cents - base * safeCount;
            return Array.from({ length: safeCount }, (_, index) =>
              (base + (index === safeCount - 1 ? remainder : 0)) / 100,
            );
          };
          for (const [type, annualAmount, dueAmount] of [
            ["PB", item.pbAnnual, item.pbDue],
            ["RB", item.rbAnnual, item.rbDue],
          ]) {
            // Keep the last archived unpaid amount separate from this year's
            // annual bonus. It is a summary amount, not another annual installment.
            if (dueAmount > 0) {
              historyBonuses.push({
                emp_id: item.emp_id,
                record_type: type,
                bonus_type: type,
                source: "Previous cycle committed",
                committed_amount: dueAmount,
                eligible_amount: dueAmount,
                installment_amount: dueAmount,
                paid_amount: 0,
                due_amount: dueAmount,
                payment_month: "",
                payment_status: "Due",
                historical_cycle_id: String(sourceCycle.sourceRowId || sourceCycle.id),
                historical_cycle_name: String(sourceCycle.name || sourceCycle.cycle_name || ""),
              });
            }
            if (annualAmount <= 0) continue;
            const installmentValue = type === "PB"
              ? (item.pbInstallment || master.pb_installment || master.new_pb_installment || 1)
              : (item.rbInstallment || item.pbInstallment || master.rb_installment || master.new_rb_installment || master.pb_installment || 1);
            const installmentCount = Math.max(1, Math.min(4, Number.parseInt(String(installmentValue), 10) || 1));
            const shares = splitInstallments(annualAmount, installmentCount);
            shares.forEach((share, index) => {
              historyBonuses.push({
                emp_id: item.emp_id,
                record_type: type,
                bonus_type: type,
                source: "Annual installment " + (index + 1),
                annual_amount: share,
                installment_amount: share,
                paid_amount: 0,
                due_amount: share,
                payment_month: installmentMonths[index],
                installment_no: index + 1,
                payment_status: "Due",
                historical_cycle_id: String(sourceCycle.sourceRowId || sourceCycle.id),
                historical_cycle_name: String(sourceCycle.name || sourceCycle.cycle_name || ""),
              });
            });
          }
        }
      }
      const visibleHistory = historyBonuses.filter(inVisibleScope);
      let consolidatedRows = [];
      try {
        consolidatedRows = await getAllRows(tables.consolidatedBonus);
      } catch (error) {
        consolidatedRows = []; // table not available yet: the screen falls back to Bonus_Details
      }
      return sendJson(res, 200, {
        success: true,
        data: {
          appraisal: appraisalRows
            .filter((row) => cycleMatches(row) && inVisibleScope(row))
            .map(enrichExceptionalAppraisalRow),
          // Payout-upload rows are saved against the PREVIOUS cycle; keep them in
          // `bonuses` too so the Bonus payout tab still shows what was paid.
          bonuses: bonusRows.filter((row) =>
            (cycleMatches(row) ||
              (priorCycle && BONUS_PAYOUT_SOURCE.test(String(row.source || "")) &&
                sourceCycleIds(priorCycle).has(referenceId(row.appraisal_cycle_id)))) &&
            inVisibleScope(row)),
          // One row per employee (Consilidated_Bonus): feeds the previous-cycle panel.
          consolidatedBonus: consolidatedRows.filter((row) =>
            (cycleMatches(row) ||
              (priorCycle && sourceCycleIds(priorCycle).has(referenceId(row.appraisal_cycle_id)))) &&
            inVisibleScope(row)),
          historyBonuses: visibleHistory,
          /*
           * TEMPORARILY DISABLED: previous-cycle Bonus_Details rows.
           * The Detailed Screen is reading previous PB/RB from Payroll_Data
           * for this test. Keep the old query here for the source decision tomorrow.
           *
           * previousBonuses: priorCycle
           *   ? bonusRows.filter((row) =>
           *       sourceCycleIds(priorCycle).has(referenceId(row.appraisal_cycle_id)) && inVisibleScope(row))
           *   : [],
           */
          previousBonuses: [],
          previousCycle: priorCycle ? {
            id: String(priorCycle.id),
            name: String(priorCycle.name || priorCycle.cycle_name || ""),
            process: String(cycleProcessOf(priorCycle)),
          } : null,
        },
      });
    }

    const recordType = String(body.recordType || body.record_type || "").trim().toUpperCase();
    const incoming = Array.isArray(body.records) ? body.records : body.record ? [body.record] : [];
    if (!["APPRAISAL", "BONUS"].includes(recordType)) {
      throw new ApiError("recordType must be APPRAISAL or BONUS.", 400);
    }
    if (!incoming.length || incoming.length > 200) {
      throw new ApiError("Provide between 1 and 200 records to save.", 400);
    }

    const table = recordType === "APPRAISAL" ? tables.exceptionalAppraisalSheet : tables.exceptionalBonusDetails;
    const existingRows = recordType === "APPRAISAL" ? appraisalRows : bonusRows;
    const columns = await table.getAllColumns();
    const availableColumns = new Set((columns || []).map((column) => String(column.column_name || "").trim()).filter(Boolean));
    const hasPayoutUpload = recordType === "BONUS" && incoming.some((item) =>
      /bonus payout upload/i.test(String(item?.source || "")),
    );
    if (hasPayoutUpload) {
      const requiredPayoutColumns = [
        "record_type", "bonus_type", "source", "payment_month",
        "installment_no", "paid_amount", "payment_status", "paid_date",
      ];
      const missingPayoutColumns = requiredPayoutColumns.filter((column) => !availableColumns.has(column));
      if (missingPayoutColumns.length) {
        throw new ApiError(
          "Bonus_Details is missing required payout upload columns: " + missingPayoutColumns.join(", ") +
          ". Add these columns before uploading the payout file.",
          500,
        );
      }
    }
    const allowedAppraisal = new Set([
      "emp_id", "employee_name", "designation", "reason", "offer_ctc", "hike_amount",
      "hike_percentage", "effective_date", "new_base_salary", "target_pb_next_year",
      "new_title", "appraisal_status", "created_by", "updated_by",
      "last_archived_pb_to_be_paid", "last_archived_rb_to_be_paid",
      "pb_for_this_year", "rb_for_this_year", "pb_month", "rb_month",
      "current_annual_base_pay", "total_ctc_with_rewards", "target_pb_criteria",
      "new_pb", "new_rb",
    ]);
    const allowedBonus = new Set([
      "emp_id", "pb_committed_this_fy", "pb_annual_amount", "pb_paid_amount", "pb_due_amount",
      "pb_new_amount", "pb_delta", "rb_committed_this_fy", "rb_annual_amount", "rb_paid_amount",
      "rb_due_amount", "rb_new_amount", "rb_delta", "total_to_be_paid_this_fy",
      "total_paid_amount", "total_new_bonus", "total_bonus_delta", "hike_amount", "budget_delta",
      "record_type", "bonus_type", "source", "eligible_amount", "committed_amount",
      "annual_amount", "paid_amount", "due_amount", "new_request_amount", "delta_amount",
      "installment_no", "payment_month", "installment_amount", "payment_status", "paid_date",
      "retention_period_months", "repay_if_leaves", "remarks",
    ]);
    const allowed = recordType === "APPRAISAL" ? allowedAppraisal : allowedBonus;
    const masterByEmpId = new Map(masters.map((master) => [String(master.emp_id || master.employee_id || "").trim().toLowerCase(), master]));
    const masterByRowId = new Map(masters.map((master) => [String(master.ROWID || master.rowid || "").trim(), master]));
    const numberFields = recordType === "APPRAISAL"
      ? [
          "offer_ctc", "hike_amount", "hike_percentage", "new_base_salary", "target_pb_next_year",
          "last_archived_pb_to_be_paid", "last_archived_rb_to_be_paid",
          "pb_for_this_year", "rb_for_this_year", "current_annual_base_pay",
          "total_ctc_with_rewards", "new_pb", "new_rb",
        ]
      : [...allowedBonus].filter((key) => !["record_type", "bonus_type", "source", "payment_month", "payment_status", "paid_date", "repay_if_leaves", "remarks", "emp_id"].includes(key) && !["installment_no", "retention_period_months"].includes(key));
    const integerFields = ["installment_no", "retention_period_months"];
    const booleanFields = ["repay_if_leaves"];
    const dateFields = recordType === "APPRAISAL" ? ["effective_date"] : ["paid_date"];
    const saved = [];
    const payoutCycle = hasPayoutUpload ? previousClosedCycleOf(cycles, cycle) : null;
    const consolidatedTable = recordType === "BONUS" ? tables.consolidatedBonus : null;
    const consolidatedColumns = consolidatedTable
      ? new Set(((await consolidatedTable.getAllColumns()) || []).map((column) => String(column.column_name || "").trim()).filter(Boolean))
      : new Set();
    const consolidatedRows = consolidatedTable ? await getAllRows(consolidatedTable) : [];
    const allowedConsolidated = new Set([
      "emp_id", "pb_committed_this_fy", "pb_annual_amount", "pb_paid_amount", "pb_due_amount", "pb_new_amount",
      "rb_committed_this_fy", "rb_annual_amount", "rb_paid_amount", "rb_due_amount", "rb_new_amount",
      "total_to_be_paid_this_fy", "total_paid_amount", "total_new_bonus", "hike_amount", "budget_delta", "fy_year",
    ]);

    for (const source of incoming) {
      const empId = String(source.emp_id || source.empId || "").trim();
      const master = masterByEmpId.get(empId.toLowerCase()) || masterByRowId.get(String(source.employee_id || "").trim());
      if (!master) throw new ApiError("Employee " + (empId || "(unknown)") + " was not found in Employee Master.", 404);
      if (String(master.emp_status || master.status || "").trim().toLowerCase() !== "active") {
        throw new ApiError("Employee " + (master.emp_id || empId) + " is no longer Active in Employee Master.", 409);
      }
      if (!inCycleLocation(cycle, master, locations)) {
        throw new ApiError("Employee " + (master.emp_id || empId) + " does not belong to this Exceptional cycle location.", 403);
      }
      if (isLocationHr) {
        const assigned = locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations);
        const employeeAliases = locationAliases(employeeLocationName(master, locations), locations);
        if (![...assigned].some((key) => employeeAliases.has(key))) {
          throw new access.HttpError(403, "You can edit only employees in your assigned location.");
        }
      }
      if (isTechEd && !(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))) {
        throw new access.HttpError(403, "You can edit only employees assigned to your Tech-Ed team.");
      }

      // Approval locks appraisal/schedule edits, but must never block actual
      // payroll payout uploads. Payout rows are a separate source in Bonus_Details.
      const isPayoutUpload = recordType === "BONUS" &&
        /bonus payout upload/i.test(String(source.source || ""));
      const lockedRow = appraisalRows.find((row) =>
        cycleMatches(row) && referenceId(row.employee_id) === String(master.ROWID || master.rowid || ""));
      const isDerivedBasePaySync = recordType === "APPRAISAL" &&
        Object.keys(source).every((key) => ["emp_id", "empId", "current_annual_base_pay"].includes(key)) &&
        source.current_annual_base_pay !== undefined && source.current_annual_base_pay !== null;
      if (!isPayoutUpload && !isDerivedBasePaySync && lockedRow && ["pending approval", "in approval", "approved", "rejected", "cancelled"]
        .includes(String(lockedRow.appraisal_status || "").trim().toLowerCase())) {
        throw new ApiError("Employee " + (master.emp_id || empId) + " is locked: the appraisal is " +
          String(lockedRow.appraisal_status).trim() + ". It can be edited again only if it is sent back.", 409);
      }

      const employeeId = String(master.ROWID || master.rowid || "");
      const isConsolidatedRecord = recordType === "BONUS" &&
        String(source.record_type || "").trim().toUpperCase() === "CONSOLIDATED";
      if (isConsolidatedRecord) {
        const values = {};
        for (const [key, raw] of Object.entries(source)) {
          if (!allowedConsolidated.has(key) || !consolidatedColumns.has(key)) continue;
          if (["emp_id", "fy_year"].includes(key)) {
            if (raw !== undefined && raw !== null) values[key] = String(raw).trim();
          } else if (raw === "" || raw === null || raw === undefined) {
            values[key] = null;
          } else {
            const numeric = Number(raw);
            if (!Number.isFinite(numeric)) throw new ApiError("Invalid numeric value for " + key + ".", 400);
            values[key] = numeric;
          }
        }
        values.appraisal_cycle_id = cycle.sourceRowId || cycle.id;
        values.employee_id = employeeId;
        values.emp_id = String(master.emp_id || empId).trim();
        if (consolidatedColumns.has("fy_year") && !values.fy_year) values.fy_year = bonusCycleYear(cycle) || null;
        const existing = consolidatedRows.find((row) =>
          (referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id) ||
           referenceId(row.appraisal_cycle_id) === String(cycle.id)) &&
          referenceId(row.employee_id) === employeeId);
        const payload = { ...values };
        if (existing?.ROWID || existing?.rowid) {
          payload.ROWID = existing.ROWID || existing.rowid;
          await consolidatedTable.updateRow(payload);
          const index = consolidatedRows.findIndex((row) => String(row.ROWID || row.rowid) === String(payload.ROWID));
          if (index >= 0) consolidatedRows[index] = { ...consolidatedRows[index], ...payload };
          saved.push({ ...existing, ...payload });
        } else {
          const result = await consolidatedTable.insertRow(payload);
          const inserted = { ...payload, ROWID: result?.ROWID || result?.rowid || "" };
          consolidatedRows.push(inserted);
          saved.push(inserted);
        }
        continue;
      }
      const values = {};
      for (const [key, raw] of Object.entries(source)) {
        if (!allowed.has(key) || !availableColumns.has(key)) continue;
        if (numberFields.includes(key)) {
          if (raw === "" || raw === null || raw === undefined) values[key] = null;
          else {
            const numeric = Number(raw);
            if (!Number.isFinite(numeric)) throw new ApiError("Invalid numeric value for " + key + ".", 400);
            values[key] = numeric;
          }
        } else if (integerFields.includes(key)) {
          if (raw === "" || raw === null || raw === undefined) values[key] = null;
          else {
            const numeric = Number(raw);
            if (!Number.isInteger(numeric)) throw new ApiError("Invalid integer value for " + key + ".", 400);
            values[key] = numeric;
          }
        } else if (booleanFields.includes(key)) {
          values[key] = raw === true || String(raw).toLowerCase() === "true";
        } else if (dateFields.includes(key)) {
          const dateText = String(raw || "").trim();
          if (!dateText) values[key] = null;
          else if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
            throw new ApiError("Invalid date value for " + key + ". Use YYYY-MM-DD.", 400);
          } else values[key] = dateText;
        } else if (typeof raw === "string") {
          values[key] = raw.trim();
        } else if (raw !== undefined) {
          values[key] = raw;
        }
      }
      // Payout uploads are saved against the PREVIOUS appraisal cycle (what was paid
      // for it); every other row belongs to the current cycle.
      const targetCycle = isPayoutUpload && payoutCycle ? payoutCycle : cycle;
      values.appraisal_cycle_id = targetCycle.sourceRowId || targetCycle.id;
      values.employee_id = employeeId;
      values.emp_id = String(master.emp_id || empId).trim();
      if (recordType === "APPRAISAL") {
        values.employee_name = values.employee_name || String(master.emp_name || master.employee_name || master.name || "");
        values.designation = values.designation || String(master.designation || "");
        values.updated_by = String(actor).slice(0, 50);
      } else {
        values.record_type = String(source.record_type || recordType).trim().toUpperCase();
        if (!["CONSOLIDATED", "PB", "RB"].includes(values.record_type)) {
          throw new ApiError("Bonus record_type must be CONSOLIDATED, PB, or RB.", 400);
        }
        values.bonus_type = String(source.bonus_type || (values.record_type === "PB" ? "PB" : values.record_type === "RB" ? "RB" : "")).trim().toUpperCase();
      }

      const matchesTargetCycle = (row) => {
        if (!(isPayoutUpload && payoutCycle)) return cycleMatches(row);
        const id = referenceId(row.appraisal_cycle_id);
        return id === String(payoutCycle.sourceRowId || payoutCycle.id) || id === String(payoutCycle.id);
      };
      const sameEmployee = (row) => matchesTargetCycle(row) &&
        referenceId(row.employee_id) === employeeId;
      let existing;
      if (recordType === "APPRAISAL") {
        existing = existingRows.find(sameEmployee);
      } else {
        const type = values.record_type;
        const bonusType = values.bonus_type || "";
        const sourceKey = String(values.source || "").trim().toLowerCase();
        const installment = values.installment_no === null || values.installment_no === undefined ? "" : String(values.installment_no);
        existing = existingRows.find((row) =>
          sameEmployee(row) &&
          String(row.record_type || "").trim().toUpperCase() === type &&
          (type === "CONSOLIDATED" ||
            (String(row.bonus_type || "").trim().toUpperCase() === bonusType &&
             String(row.source || "").trim().toLowerCase() === sourceKey &&
             String(row.installment_no ?? "") === installment))
        );
      }
      const payload = { ...values };
      if (existing?.ROWID || existing?.rowid) {
        payload.ROWID = existing.ROWID || existing.rowid;
        await table.updateRow(payload);
        saved.push({ ...existing, ...payload });
      } else {
        if (availableColumns.has("created_by")) payload.created_by = String(actor).slice(0, 50);
        const result = await table.insertRow(payload);
        saved.push({ ...payload, ROWID: result?.ROWID || result?.rowid || "" });
      }
    }
    // Paid amounts changed: refresh each employee's single Consilidated_Bonus row
    // (paid goes up, pending = committed - paid).
    let consolidated = null;
    if (hasPayoutUpload) {
      try {
        const savedIds = new Set(saved.map((row) => String(row.ROWID || row.rowid || "")));
        const rowsNow = bonusRows
          .filter((row) => !savedIds.has(String(row.ROWID || row.rowid || "")))
          .concat(saved);
        const seen = new Map();
        for (const row of saved) {
          const id = referenceId(row.employee_id);
          if (id && !seen.has(id)) seen.set(id, { employeeId: id, empId: row.emp_id });
        }
        const written = await refreshConsolidatedBonus(tables, {
          cycle: payoutCycle || cycle,
          employees: [...seen.values()],
          bonusRows: rowsNow,
        });
        consolidated = { updated: written };
      } catch (error) {
        consolidated = { warning: "Payments were saved, but Consilidated_Bonus could not be updated: " + (error?.message || error) };
      }
    }
    return sendJson(res, 200, { success: true, data: saved, consolidated });
  }

  if (resource === "exceptional-employees" && req.method === "GET") {
    const cycleId = String(query.cycleId || query.cycle_id || "").trim();
    if (!cycleId) throw new ApiError("Exceptional cycle ID is required.", 400);
    const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
    const cycle = cycles.find((item) => item.id === cycleId);
    if (!cycle || String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional" || cycle.status.toLowerCase() !== "active" || cycle.archived || cycle.hidden)
      throw new ApiError("Select an active, open Exceptional cycle.", 409);
    const realGlobalHr = a?.role === "hr" || isHR(identity.user);
    const realLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
    const realTechEd = a?.role === "techEd" || techEdUser;
    // "View as Tech-ED" (HR / Location HR previewing): act as the Tech-ED only, which can only narrow what is seen.
    const viewAsTechEd = String(query.viewAs || query.view_as || "").trim().toLowerCase() === "teched" && (realGlobalHr || realLocationHr || realTechEd);
    const isGlobalHr = !viewAsTechEd && realGlobalHr;
    const isLocationHr = !viewAsTechEd && realLocationHr;
    const isTechEd = viewAsTechEd || realTechEd;
    if (!isTechEd && !isGlobalHr && !isLocationHr)
      throw new access.HttpError(403, "Only Tech-Ed, Location HR, or Global HR can access Exceptional employee selection.");
    
    const [masters, locations, exceptionalRequests, eligibilityRows, sheetRows, exceptionalSheetRows] = await Promise.all([
      getAllRows(tables.employeeMaster),
      getAllRows(tables.locations),
      getAllRows(tables.exceptionalRequests),
      getAllRows(tables.eligibility),
      getAllRows(tables.employees),
      getAllRows(tables.exceptionalAppraisalSheet),
    ]);
    const annualCycleIds = new Map(
      cycles
        .filter((item) => String(cycleProcessOf(item)).toLowerCase() !== "exceptional" && item.status.toLowerCase() === "active" && !item.archived && !item.hidden)
        .map((item) => [String(item.id), item]),
    );
    const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
    const alreadyOnThisCycle = (master) => {
      const empId = String(master.emp_id || master.employee_id || "").trim().toLowerCase();
      const masterId = String(master.ROWID || master.rowid || "").trim();
      const eligibilityMatch = eligibilityRows.some((row) =>
        referenceId(row.appraisal_cycle_id || row.cycle_id) === String(cycle.id) &&
        (
          String(row.emp_id || row.emp_ID || row.employee_id || "").trim().toLowerCase() === empId ||
          lookupReferenceValues(row.employee_master_id).includes(masterId)
        )
      );
      const sheetMatch = sheetRows.some((row) =>
        sheetBelongsToCycle(row, cycle) &&
        sheetFieldValues(row, "emp_master_row_id", "employee_master_row_id", "employee_master_id", "emp_master_id", "emp_id", "employee_id", "emp_code")
          .some((value) => [empId, masterId.toLowerCase()].includes(String(value).trim().toLowerCase()))
      );
      // The Exceptional Appraisal Sheet itself (this is where added employees are stored).
      const exceptionalRef = String(cycle.sourceRowId || cycle.id);
      const exceptionalSheetMatch = exceptionalSheetRows.some((row) => {
        const rowCycle = referenceId(row.appraisal_cycle_id);
        return (rowCycle === exceptionalRef || rowCycle === String(cycle.id)) &&
          (String(row.emp_id || "").trim().toLowerCase() === empId || referenceId(row.employee_id) === masterId);
      });
      return eligibilityMatch || sheetMatch || exceptionalSheetMatch;
    };
    const hasOtherOpenExceptionalRequest = (master) => exceptionalRequests.some((request) => {
      if (String(request.emp_id || "").trim().toLowerCase() !== String(master.emp_id || master.employee_id || "").trim().toLowerCase()) return false;
      if (referenceId(request.appraisal_cycle_id) === String(cycle.id)) return false;
      if (["rejected", "withdrawn", "cancelled"].includes(String(request.request_status || "").toLowerCase())) return false;
      const otherCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
      return otherCycle && String(cycleProcessOf(otherCycle)).toLowerCase() === "exceptional" &&
        otherCycle.status.toLowerCase() === "active" && !otherCycle.archived && !otherCycle.hidden;
    });
    const visible = masters.filter((master) =>
      String(master.emp_status || master.status || "").trim().toLowerCase() === "active" &&
      inCycleLocation(cycle, master, locations) &&
      !hasOtherOpenExceptionalRequest(master) &&
      (isGlobalHr ||
        (isLocationHr && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations)
          .has(normalizedLocationValue(employeeLocationName(master, locations)))) ||
        (isTechEd && techEdSees(master, identity, masters)))
    );
    // Employees who are still Eligible in an open Annual cycle ("Annual Active").
    const annualCycleOf = (master) => {
      const empId = String(master.emp_id || master.employee_id || "").trim().toLowerCase();
      const masterId = String(master.ROWID || master.rowid || "").trim();
      const hit = eligibilityRows.find((row) =>
        annualCycleIds.has(referenceId(row.appraisal_cycle_id || row.cycle_id)) &&
        eligibilityStatusOf(row) === "Eligible" &&
        (String(row.emp_id || row.emp_ID || row.employee_id || "").trim().toLowerCase() === empId ||
          lookupReferenceValues(row.employee_master_id).includes(masterId)),
      );
      return hit ? annualCycleIds.get(referenceId(hit.appraisal_cycle_id || hit.cycle_id)) : null;
    };
    visible.sort((left, right) => String(left.emp_name || left.name || "").localeCompare(String(right.emp_name || right.name || "")));
    return sendJson(res, 200, {
      success: true,
      data: visible.map((master) => ({
        masterRowId: String(master.ROWID || master.rowid || ""),
        empId: String(master.emp_id || master.employee_id || ""),
        name: String(master.emp_name || master.name || ""),
        designation: String(master.designation || ""),
        location: employeeLocationName(master, locations),
        doj: String(master.joining_date || master.date_of_join || master.doj || ""),
        status: String(master.emp_status || master.status || "Active"),
        workStatus: String(master.work_status || master.employment_status || master.employee_status || ""),
        inExceptionalCycle: alreadyOnThisCycle(master),
        annualActive: Boolean(annualCycleOf(master)),
        annualCycleName: String(annualCycleOf(master)?.name || ""),
      })),
    });
  }

  if (resource === "exceptional-employees" && req.method === "POST") {
    const body = await readBody(req);
    // Remove an employee from the Exceptional cycle(s), or ask which active Exceptional cycles hold them.
    //   { action: "membership", empIds: [...] }  -> { onExceptional: [empId, ...] }
    //   { action: "remove", empId, cycleId? }    -> deletes the Exceptional sheet / bonus rows (only while not in approval / approved)
    const exceptionalAction = String(body.action || "").trim().toLowerCase();
    if (exceptionalAction === "membership" || exceptionalAction === "remove") {
      const realGlobalHrA = a?.role === "hr" || isHR(identity.user);
      const realLocationHrA = a?.role === "locationHr" || roleName(identity.user) === "location hr";
      const realTechEdA = a?.role === "techEd" || techEdUser;
      // "View as Tech-ED" (HR / Location HR previewing): act as the Tech-ED only, which can only narrow what is seen.
      const viewAsTechEdA = String(body.viewAs || body.view_as || "").trim().toLowerCase() === "teched" && (realGlobalHrA || realLocationHrA || realTechEdA);
      const isGlobalHrA = !viewAsTechEdA && realGlobalHrA;
      const isLocationHrA = !viewAsTechEdA && realLocationHrA;
      const isTechEdA = viewAsTechEdA || realTechEdA;
      // Remove on the Exceptional Appraisal Sheet (sends cycleId): Tech-Ed by default, anyone
      // else only through the Approval Matrix. Moving someone back to the Annual cycle (no
      // cycleId) and the membership check keep the role rule.
      const fromSheet = exceptionalAction === "remove" && Boolean(String(body.cycleId || body.cycle_id || "").trim());
      const byMatrix = fromSheet && !isTechEdA && matrixAllowsRemove(await matrixLevels(adminApp), identity.email);
      if (fromSheet && !isTechEdA && !byMatrix)
        throw new access.HttpError(403, "You are not allowed to remove employees. Tick Remove for your level in the Approval Matrix.");
      if (!fromSheet && !isGlobalHrA && !isLocationHrA && !isTechEdA)
        throw new access.HttpError(403, "Only Global HR, assigned Location HR, or Tech-Ed can change an Exceptional Appraisal Sheet.");
      const wantedIds = [...new Set((Array.isArray(body.empIds) ? body.empIds : [body.empId]).map((value) => String(value || "").trim().toLowerCase()).filter(Boolean))];
      if (!wantedIds.length) throw new ApiError("Employee ID is required.", 400);
      const onlyCycleId = String(body.cycleId || body.cycle_id || "").trim();
      const allCycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
      const openExceptional = allCycles.filter((item) =>
        String(cycleProcessOf(item)).toLowerCase() === "exceptional" && item.status.toLowerCase() === "active" && !item.archived && !item.hidden &&
        (!onlyCycleId || String(item.id) === onlyCycleId));
      const refIdOf = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
      const cycleRefs = new Set(openExceptional.flatMap((item) => [String(item.sourceRowId || item.id), String(item.id)]));
      const [sheetRows, bonusRowsAll, mastersAll, locationsAll, listRowsAll] = await Promise.all([
        getAllRows(tables.exceptionalAppraisalSheet),
        getAllRows(tables.exceptionalBonusDetails),
        getAllRows(tables.employeeMaster),
        getAllRows(tables.locations),
        getAllRows(tables.eligibility),
      ]);
      const inMyScope = (empKey) => {
        const master = mastersAll.find((row) => String(row.emp_id || row.employee_id || "").trim().toLowerCase() === empKey);
        // Finance or a named approver sees every employee; Location HR stays in its location.
        const wholeCycle = isGlobalHrA || (byMatrix && !isLocationHrA);
        if (!master) return wholeCycle;
        return wholeCycle ||
          (isLocationHrA && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locationsAll)
            .has(normalizedLocationValue(employeeLocationName(master, locationsAll)))) ||
          (isTechEdA && techEdSees(master, identity, mastersAll));
      };
      const mineRows = sheetRows.filter((row) => cycleRefs.has(refIdOf(row.appraisal_cycle_id)) && wantedIds.includes(String(row.emp_id || "").trim().toLowerCase()) && inMyScope(String(row.emp_id || "").trim().toLowerCase()));
      const listCycleIds = new Set(openExceptional.map((item) => String(item.id)));
      const mineListRows = listRowsAll.filter((row) => listCycleIds.has(refIdOf(row.appraisal_cycle_id)) && eligibilityStatusOf(row) === "Eligible" && wantedIds.includes(String(row.emp_id || "").trim().toLowerCase()) && inMyScope(String(row.emp_id || "").trim().toLowerCase()));
      const memberIds = [...new Set([...mineRows, ...mineListRows].map((row) => String(row.emp_id || "")))];
      if (exceptionalAction === "membership") {
        return sendJson(res, 200, { success: true, data: { onExceptional: memberIds } });
      }
      if (!memberIds.length) return sendJson(res, 200, { success: true, data: { removed: [], message: "Employee is not on an Exceptional cycle." } });
      const locked = mineRows.find((row) => ["pending approval", "in approval", "approved"].includes(String(row.appraisal_status || "").trim().toLowerCase()));
      if (locked)
        throw new ApiError(String(locked.emp_id) + " is " + String(locked.appraisal_status).trim() + " in the Exceptional cycle. Withdraw or send it back before removing the employee.", 409);
      const bonusToDelete = bonusRowsAll.filter((row) => cycleRefs.has(refIdOf(row.appraisal_cycle_id)) && wantedIds.includes(String(row.emp_id || "").trim().toLowerCase()));
      const paid = bonusToDelete.find((row) => String(row.payment_status || "").trim().toLowerCase() === "paid" || row.paid_date);
      if (paid) throw new ApiError(String(paid.emp_id) + " already has a paid bonus in the Exceptional cycle and cannot be removed.", 409);
      for (const row of bonusToDelete) await tables.exceptionalBonusDetails.deleteRow(rowId(row));
      for (const row of mineRows) await tables.exceptionalAppraisalSheet.deleteRow(rowId(row));
      for (const row of mineListRows) await tables.eligibility.deleteRow(rowId(row));
      return sendJson(res, 200, { success: true, data: { removed: memberIds } });
    }
    const cycleId = String(body.cycleId || body.cycle_id || "").trim();
    const requestedIds = Array.isArray(body.employeeIds)
      ? [...new Set(body.employeeIds.map((value) => String(value || "").trim()).filter(Boolean))]
      : [];
    if (!cycleId) throw new ApiError("Exceptional cycle ID is required.", 400);
    if (!requestedIds.length) throw new ApiError("Select at least one employee.", 400);
    if (requestedIds.length > 100) throw new ApiError("Add no more than 100 employees at a time.", 400);

    const cycles = (await getAllRows(tables.cycles)).map(normalizeCycle);
    const cycle = cycles.find((item) => item.id === cycleId);
    if (
      !cycle ||
      String(cycleProcessOf(cycle)).toLowerCase() !== "exceptional" ||
      cycle.status.toLowerCase() !== "active" ||
      cycle.archived ||
      cycle.hidden
    ) throw new ApiError("Select an active, open Exceptional cycle.", 409);

    const realGlobalHr = a?.role === "hr" || isHR(identity.user);
    const realLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
    const realTechEd = a?.role === "techEd" || techEdUser;
    // "View as Tech-ED" (HR / Location HR previewing): act as the Tech-ED only, which can only narrow what is seen.
    const viewAsTechEd = String(body.viewAs || body.view_as || "").trim().toLowerCase() === "teched" && (realGlobalHr || realLocationHr || realTechEd);
    const isGlobalHr = !viewAsTechEd && realGlobalHr;
    const isLocationHr = !viewAsTechEd && realLocationHr;
    const isTechEd = viewAsTechEd || realTechEd;
    if (!isGlobalHr && !isLocationHr && !isTechEd) throw new access.HttpError(403, "Only Global HR, assigned Location HR, or Tech-Ed can add employees to an Exceptional Appraisal Sheet.");

    const [masters, locations, exceptionalRows, exceptionalColumns, eligibilityRows] = await Promise.all([
      getAllRows(tables.employeeMaster),
      getAllRows(tables.locations),
      getAllRows(tables.exceptionalAppraisalSheet),
      tables.exceptionalAppraisalSheet.getAllColumns(),
      getAllRows(tables.eligibility),
    ]);
    const annualCycleIds = new Set(
      cycles
        .filter((item) => String(cycleProcessOf(item)).toLowerCase() !== "exceptional" && item.status.toLowerCase() === "active" && !item.archived && !item.hidden)
        .map((item) => String(item.id)),
    );
    const masterByEmpId = new Map(
      masters.map((master) => [
        String(master.emp_id || master.employee_id || "").trim().toLowerCase(),
        master,
      ]).filter(([id]) => id),
    );
    const availableColumns = new Set(
      (exceptionalColumns || []).map((column) => String(column.column_name || "").trim()).filter(Boolean),
    );
    const requiredColumns = ["appraisal_cycle_id", "employee_id", "emp_id"];
    const missingColumns = requiredColumns.filter((name) => !availableColumns.has(name));
    if (missingColumns.length) throw new ApiError("Exceptional_Appraisal_Sheet is missing required columns: " + missingColumns.join(", "), 500);
    const cycleRef = String(cycle.sourceRowId || cycle.id);
    const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
    const alreadyAdded = [];
    const unavailable = [];
    const inserts = [];
    const annualMoves = [];
    const chosenMasters = [];
    for (const empId of requestedIds) {
      const master = masterByEmpId.get(empId.toLowerCase());
      if (!master) { unavailable.push(empId); continue; }
      const active = String(master.emp_status || master.status || "").trim().toLowerCase() === "active";
      const inLocation = inCycleLocation(cycle, master, locations);
      const inRoleScope = isGlobalHr ||
        (isLocationHr && locationAliases(a?.assignedLocation || a?.scope?.location || identity.location || "", locations)
          .has(normalizedLocationValue(employeeLocationName(master, locations)))) ||
        (isTechEd && techEdSees(master, identity, masters));
      if (!active || !inLocation || !inRoleScope) { unavailable.push(empId); continue; }
      const masterId = String(master.ROWID || master.rowid || "").trim();
      chosenMasters.push(master);
      const exists = exceptionalRows.some((row) =>
        referenceId(row.appraisal_cycle_id) === cycleRef &&
        (referenceId(row.employee_id) === masterId ||
          String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase())
      );
      if (exists) { alreadyAdded.push(empId); continue; }
      const values = {
        appraisal_cycle_id: cycleRef,
        employee_id: masterId,
        emp_id: String(master.emp_id || empId),
        employee_name: String(master.emp_name || master.employee_name || master.name || ""),
        designation: String(master.designation || ""),
        reason: "",
        offer_ctc: null,
        hike_amount: 0,
        hike_percentage: 0,
        effective_date: null,
        new_base_salary: 0,
        target_pb_next_year: 0,
        new_title: "",
        appraisal_status: "Draft",
        created_by: String(actor).slice(0, 50),
        updated_by: String(actor).slice(0, 50),
      };
      const payload = Object.fromEntries(Object.entries(values)
        .filter(([key, value]) => availableColumns.has(key) && value !== undefined && value !== null));
      inserts.push(payload);
      // Still Eligible in an open Annual cycle: it has to leave that cycle (see below).
      eligibilityRows
        .filter((row) =>
          annualCycleIds.has(referenceId(row.appraisal_cycle_id || row.cycle_id)) &&
          eligibilityStatusOf(row) === "Eligible" &&
          (String(row.emp_id || row.emp_ID || row.employee_id || "").trim().toLowerCase() === empId.toLowerCase() ||
            lookupReferenceValues(row.employee_master_id).includes(masterId)))
        .forEach((row) => annualMoves.push({ empId, row }));
    }
    if (unavailable.length) throw new ApiError("These employees are inactive, outside your assigned location/team, or unavailable: " + unavailable.join(", "), 403);
    if (annualMoves.length && body.confirmAnnualRemoval !== true)
      throw new ApiError(
        "These employees are active in an Annual cycle: " + [...new Set(annualMoves.map((item) => item.empId))].join(", ") +
          ". Confirm that they should be removed from the Annual cycle and moved to this Exceptional cycle.",
        409,
      );
    for (let index = 0; index < inserts.length; index += 100) {
      await tables.exceptionalAppraisalSheet.insertRows(inserts.slice(index, index + 100));
    }
    // Moving to Exceptional: the Annual eligibility row becomes Not Eligible with the reason "Exceptional"
    // (it then shows under the Exceptional tab of that cycle's Eligibility List).
    const movedAt = nowLocal();
    for (const { row } of annualMoves) {
      await tables.eligibility.updateRow({
        ROWID: rowId(row),
        eligibility_status: "Not Eligible",
        eligibility_reason: "Exceptional",
        eligibility_source: "System",
        change_tag: "Changed",
        evaluated_at: movedAt,
        updated_by: String(actor || "System").slice(0, 60),
        eligibility_updated_at: movedAt,
      });
    }
    // Not Eligible in the Annual cycle: show under its Exceptional tab too.
    await showInAnnualExceptionalTab(tables, {
      cycles,
      masters: chosenMasters,
      locations,
      eligibilityRows,
      actor,
    });
    const added = inserts.map((row) => row.emp_id);
    return sendJson(res, 200, {
      success: true,
      data: {
        added,
        alreadyAdded,
        movedFromAnnual: [...new Set(annualMoves.map((item) => item.empId))],
        message: inserts.length
          ? inserts.length + " employee(s) added to the Exceptional Appraisal Sheet."
          : "All selected employees are already on this Exceptional Appraisal Sheet.",
      },
    });
  }

  // Is this login part of the Exceptional approval process? Drives the "Approval Pending" button on the
  // Exceptional Appraisal Sheet. True when the login is listed on any Approval Matrix level, or - while no
  // matrix level is configured - holds one of the default approver roles (Location HR / Finance / HR).
  // It says nothing about what is waiting: the pending count comes from `can_review` on the requests.
  if (resource === "exceptional-approver" && req.method === "GET") {
    const mine = String(identity.email || "").trim().toLowerCase();
    const levels = await matrixLevels(adminApp);
    const listed = levels.some((level) => (level.emails || []).some((email) => String(email).trim().toLowerCase() === mine));
    const isGlobalHr = a?.role === "hr" || isHR(identity.user);
    const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
    const isTechEd = a?.role === "techEd" || techEdUser;
    const defaultRole = !isTechEd && (isGlobalHr || isLocationHr || isFinanceController(identity.user, a));
    const canRemove = isTechEd || matrixAllowsRemove(levels, mine);
    // Non-Tech-ED login that is a trigger on the Approval Matrix (e.g. Location HR): it gets Send for approval / Withdraw / Resend.
    const trigger = isTechEd ? "Tech-ED" : await matrixTriggerOfLogin(adminApp, [a?.roleLabel, a?.role, roleName(identity.user)]);
    return sendJson(res, 200, { success: true, data: { approver: Boolean(mine) && (listed || (!levels.length && defaultRole)), canRemove, trigger } });
  }

  // Exceptional requests are stored independently from Annual payroll data.
  if (resource === "exceptional-requests" && req.method === "GET") {
    const cycleId = String(query.cycleId || query.cycle_id || "").trim();
    const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
    const [rows, cycleRows, locationRows, masters] = await Promise.all([
      getAllRows(tables.exceptionalRequests),
      readTableFast(tables, "cycles"),
      getAllRows(tables.locations),
      readTableFast(tables, "employeeMaster"),
    ]);
    const cycles = cycleRows.map(normalizeCycle);
    const cycleById = new Map(cycles.map((item) => [String(item.id), item]));
    const isGlobalHr = a?.role === "hr" || isHR(identity.user);
    const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
    const isTechEd = a?.role === "techEd" || techEdUser;
    const isFinance = !isGlobalHr && !isLocationHr && !isTechEd && isFinanceController(identity.user, a);
    const actorEmpId = String(a?.user?.empId || identity.empId || "").trim().toLowerCase();
    const actorEmail = String(identity.email || "").trim().toLowerCase();
    const actorMaster = masters.find((row) => String(row.emp_id || "").trim().toLowerCase() === actorEmpId) ||
      masters.find((row) => String(row.email_id || row.email || "").trim().toLowerCase() === actorEmail);
    const actorApprovalKeys = new Set([actorEmpId, actorMaster?.emp_id, actorMaster?.ROWID, actorMaster?.rowid]
      .map((value) => String(value || "").trim().toLowerCase()).filter(Boolean));
    if (!isGlobalHr && !isLocationHr && !isTechEd && !isFinance && !rows.some((r) => reachedApprover(r, actorEmail)))
      throw new access.HttpError(403, "Only Tech-Ed, Location HR, Finance Controller, or Global HR can access Exceptional requests.");
    const isAppraisalRow = (row) => {
      try { return String(JSON.parse(row.request_data || "{}").approvalType || "").toUpperCase() === "APPRAISAL"; }
      catch (_) { return false; }
    };
    let visible = rows.filter((row) => {
      if (cycleId && referenceId(row.appraisal_cycle_id) !== cycleId) return false;
      const cycle = cycleById.get(referenceId(row.appraisal_cycle_id));
      return cycle && String(cycleProcessOf(cycle)).toLowerCase() === "exceptional";
    });
    if (isLocationHr && !isGlobalHr) {
      const assigned = String(a?.assignedLocation || a?.scope?.location || identity.location || "").trim();
      if (!assigned) throw new access.HttpError(403, "No location is assigned to your Location HR account.");
      const aliases = locationAliases(assigned, locationRows);
      visible = visible.filter((row) => {
        const cycle = cycleById.get(referenceId(row.appraisal_cycle_id));
        const sameLocation = [...locationAliases(cycle?.location || "", locationRows)].some((key) => aliases.has(key));
        const designated = String(row.approval_chain || "").trim();
        // Appraisal approvals: every Location HR of the location sees them (first stage).
        if (sameLocation && isAppraisalRow(row)) return true;
        return sameLocation && designated.toUpperCase() !== "GLOBAL_HR" &&
          actorApprovalKeys.has(designated.toLowerCase());
      });
    } else if (isGlobalHr) {
      // Global HR owns its own chain and is the last approver of every appraisal.
      visible = visible.filter((row) => String(row.approval_chain || "").trim() === "GLOBAL_HR" || isAppraisalRow(row));
    } else if (isFinance) {
      visible = visible.filter(isAppraisalRow);
    } else if (isTechEd && !isGlobalHr && !isLocationHr) {
      const email = actorEmail;
      const actorId = actorEmpId;
      visible = visible.filter((row) => {
        let requestData = {};
        try { requestData = JSON.parse(row.request_data || "{}"); } catch (_) {}
        const submittedByEmpId = String(requestData.techEdEmpId || "").trim().toLowerCase();
        return submittedByEmpId
          ? submittedByEmpId === actorId
          : String(row.created_by || "").trim().toLowerCase() === email;
      });
    }
    // Matrix approvers also see every request that has reached their level
    // (same cycle / Exceptional filter as the list above).
    const shownIds = new Set(visible.map(rowId));
    visible = visible.concat(rows.filter((r) => {
      if (shownIds.has(rowId(r)) || !reachedApprover(r, actorEmail)) return false;
      if (cycleId && referenceId(r.appraisal_cycle_id) !== cycleId) return false;
      const cycle = cycleById.get(referenceId(r.appraisal_cycle_id));
      return Boolean(cycle) && String(cycleProcessOf(cycle)).toLowerCase() === "exceptional";
    }));
    const masterByEmpId = new Map(masters.map((row) => [String(row.emp_id || "").trim().toLowerCase(), row]));
    const masterByEmail = new Map();
    masters.forEach((row) => {
      [row.email_id, row.email].forEach((value) => {
        const key = String(value || "").trim().toLowerCase();
        if (key && !masterByEmail.has(key)) masterByEmail.set(key, row);
      });
    });
    visible = visible.map((row) => {
      const master = masterByEmpId.get(String(row.emp_id || "").trim().toLowerCase());
      let requestData = {};
      try { requestData = JSON.parse(row.request_data || "{}"); } catch (_) {}
      const approvalKey = String(row.approval_chain || "").trim().toLowerCase();
      const approver = approvalKey && approvalKey !== "global_hr"
        ? masters.find((candidate) => [candidate.emp_id, candidate.employee_id, candidate.ROWID, candidate.rowid]
            .some((value) => String(value || "").trim().toLowerCase() === approvalKey))
        : null;
      // Appraisal approval chain: where the request is, and whether THIS login may act on it.
      const approval = String(requestData.approvalType || "").toUpperCase() === "APPRAISAL"
        ? appraisalApprovalOf(row, requestData)
        : null;
      const waiting = String(row.request_status || "").trim().toLowerCase() === "in approval";
      const designatedKey = String(row.approval_chain || "").trim().toLowerCase();
      const rowCycle = cycleById.get(referenceId(row.appraisal_cycle_id));
      const actorAliases = locationAliases(String(a?.assignedLocation || a?.scope?.location || identity.location || "").trim(), locationRows);
      const inMyLocation = Boolean(rowCycle) && [...locationAliases(rowCycle.location || "", locationRows)].some((key) => actorAliases.has(key));
      const canReview = !waiting ? false
        : approval?.approvers
          ? Boolean(approval.approvers[approval.current]?.includes(actorEmail))
        : approval
          ? (approval.current === "finance" ? isFinance
            : approval.current === "hr" ? isGlobalHr
            : approval.current === "location_hr"
              ? ((isLocationHr && !isGlobalHr && inMyLocation) || (isGlobalHr && designatedKey === "global_hr"))
              : false)
          : ((isGlobalHr && designatedKey === "global_hr") ||
             (isLocationHr && !isGlobalHr && designatedKey !== "global_hr" && actorApprovalKeys.has(designatedKey)));
      return {
        ...row,
        approval: approval
          ? { ...approval, stage_labels: Object.fromEntries(approval.stages.map((key) => [key, stageName(approval, key)])) }
          : null,
        can_review: canReview,
        // "Global HR · Name": the label of the stage the request is waiting at, and who is on it.
        current_approver: (() => {
          if (!waiting || !approval?.current) return "";
          const label = stageName(approval, approval.current) || "";
          const emails = approval.approvers?.[approval.current] || [];
          const names = emails.length
            ? emails.map((email) => {
                const person = masterByEmail.get(String(email).trim().toLowerCase());
                return String(person?.emp_name || person?.name || "").trim() || email;
              })
            : approval.current === "location_hr" && approvalKey && approvalKey !== "global_hr"
              ? [String(approver?.emp_name || approver?.name || "").trim()]
              : [];
          return [label, names.filter(Boolean).join(", ")].filter(Boolean).join(" · ");
        })(),
        employee_name: master?.emp_name || master?.name || row.emp_id || "",
        submitted_by_name: String(requestData.techEdName || "").trim(),
        approval_assignee_name: approvalKey === "global_hr"
          ? "Global HR"
          : String(approver?.emp_name || approver?.name || "").trim(),
      };
    });
    visible.sort((x, y) => String(y.created_at || y.CREATEDTIME || "").localeCompare(String(x.created_at || x.CREATEDTIME || "")));
    return sendJson(res, 200, { success: true, data: visible });
  }

  if (resource === "exceptional-requests" && req.method === "POST") {
    const body = await readBody(req);
    const action = String(body.action || "create").trim().toLowerCase();
    const isGlobalHr = a?.role === "hr" || isHR(identity.user);
    const isLocationHr = a?.role === "locationHr" || roleName(identity.user) === "location hr";
    const isTechEd = a?.role === "techEd" || techEdUser;
    const isFinance = !isGlobalHr && !isLocationHr && !isTechEd && isFinanceController(identity.user, a);
    // Tech-ED is the default trigger; any other role added as a trigger on the Approval Matrix starts requests the same way.
    const actsAsTechEd = isTechEd && !isGlobalHr && !isLocationHr;
    const matrixTrigger = !actsAsTechEd && ["submit_appraisal", "withdraw", "resubmit"].includes(action)
      ? await matrixTriggerOfLogin(adminApp, [a?.roleLabel, a?.role, roleName(identity.user)])
      : "";
    const isInitiator = actsAsTechEd || Boolean(matrixTrigger);
    const now = nowLocal();
    const referenceId = (value) => lookupReferenceValues(value)[0] || String(value || "").trim();
    const jsonText = (value) => JSON.stringify(value || {});
    const parseJson = (value) => { try { return typeof value === "string" ? JSON.parse(value || "[]") : value || []; } catch (_) { return []; } };
    const [cycleRows, masters, requests, locations] = await Promise.all([
      getAllRows(tables.cycles), getAllRows(tables.employeeMaster),
      getAllRows(tables.exceptionalRequests), getAllRows(tables.locations),
    ]);
    const cycles = cycleRows.map(normalizeCycle);
    const masterByEmp = new Map(masters.map((row) => [String(row.emp_id || row.employee_id || "").trim().toLowerCase(), row]));
    const resolveMaster = (value) => {
      const raw = String(value || "").trim();
      return masters.find((row) =>
        [row.emp_id, row.employee_id, row.ROWID, row.rowid].some((v) => String(v || "").trim() === raw)
      );
    };
    const cycle = cycles.find((item) => String(item.id) === String(body.cycleId || body.appraisal_cycle_id || ""));
    const isActiveExceptional = (item) => item && String(cycleProcessOf(item)).toLowerCase() === "exceptional" &&
      item.status.toLowerCase() === "active" && !item.archived && !item.hidden;
    const actorEmail = String(identity.email || "").trim().toLowerCase();
    const actorId = String(a?.user?.empId || identity.empId || "").trim();
    const actorMaster = masters.find((row) => String(row.emp_id || "").trim().toLowerCase() === actorId.toLowerCase()) ||
      masters.find((row) => String(row.email_id || row.email || "").trim().toLowerCase() === actorEmail);
    const actorApprovalKeys = new Set([actorId, actorMaster?.emp_id, actorMaster?.ROWID, actorMaster?.rowid]
      .map((value) => String(value || "").trim().toLowerCase()).filter(Boolean));

    // Who first reviews a request for this cycle's location: the active Location HR assigned
    // to it, else Global HR. Used when a request is raised and when a sheet-added employee is
    // sent for approval without a prior request.
    const resolveApprovalChain = async (forCycle) => {
      let assignmentRows = [];
      try {
        assignmentRows = await getAllRows(tables.locationHrDetails);
      } catch (assignmentError) {
        console.error("[Exceptional] Could not verify Location HR assignments:", assignmentError?.message || assignmentError);
        throw new ApiError("Unable to verify the Location HR assignment right now. The request was not submitted; please retry.", 503);
      }
      const cycleAliases = locationAliases(forCycle.location, locations);
      const matchingAssignments = assignmentRows
        .filter((row) => {
          const assigned = lookupReferenceValues(row.assigned_location || row.location);
          return assigned.some((value) => [...locationAliases(value, locations)].some((key) => cycleAliases.has(key)));
        })
        .sort((left, right) => Number(right.ROWID || right.rowid || 0) - Number(left.ROWID || left.rowid || 0));
      // Newest valid active Location HR assignment. A stale/inactive assignment must never
      // silently route an approval to Global HR.
      const assignment = matchingAssignments.find((row) => {
        const refs = lookupReferenceValues(row.employee_id);
        return masters.some((hrMaster) =>
          refs.some((ref) => [hrMaster.ROWID, hrMaster.rowid, hrMaster.emp_id, hrMaster.employee_id]
            .some((value) => String(value || "").trim() === ref)) &&
          String(hrMaster.emp_status || hrMaster.status || "").trim().toLowerCase() === "active"
        );
      });
      if (matchingAssignments.length && !assignment) {
        throw new ApiError("A Location HR is assigned to this location, but the assigned person is not Active or cannot be matched to Employee Master. Ask Global HR to correct the assignment.", 409);
      }
      if (!assignment) return { approvalChain: "GLOBAL_HR", approvalStep: "Global HR" };
      const refs = lookupReferenceValues(assignment.employee_id);
      const hrMaster = masters.find((row) =>
        refs.some((ref) => [row.ROWID, row.rowid, row.emp_id, row.employee_id].some((value) => String(value || "").trim() === ref)) &&
        String(row.emp_status || row.status || "").trim().toLowerCase() === "active"
      );
      return {
        approvalChain: String(hrMaster.emp_id || hrMaster.ROWID || hrMaster.rowid || "").trim(),
        approvalStep: "Location HR",
      };
    };

    if (action === "submit_appraisal") {
      if (!isInitiator) {
        throw new access.HttpError(403, "Only the assigned Tech-Ed (or a role set as a trigger on the Approval Matrix) can submit an Exceptional appraisal for approval.");
      }
      if (!isActiveExceptional(cycle)) throw new ApiError("Select an active, open Exceptional cycle.", 409);
      const empId = String(body.empId || body.emp_id || "").trim();
      const master = masterByEmp.get(empId.toLowerCase()) || resolveMaster(empId);
      if (!master || String(master.emp_status || master.status || "").trim().toLowerCase() !== "active") {
        throw new ApiError("The employee must be Active in Employee Master.", 409);
      }
      if (!inCycleLocation(cycle, master, locations)) throw new ApiError("The employee does not belong to this Exceptional cycle location.", 403);
      if (actsAsTechEd && !(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master)))) {
        throw new access.HttpError(403, "You can submit only employees assigned to your Tech-Ed team.");
      }
      const masterId = String(master.ROWID || master.rowid || "");
      let request = requests.find((row) =>
        referenceId(row.appraisal_cycle_id) === String(cycle.id) &&
        String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase()
      );
      if (!request) {
        // Employee added straight onto the sheet: sending the appraisal raises its request.
        const otherOpen = requests.find((row) =>
          referenceId(row.appraisal_cycle_id) !== String(cycle.id) &&
          String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase() &&
          !["rejected", "withdrawn", "cancelled"].includes(String(row.request_status || "").toLowerCase()) &&
          isActiveExceptional(cycles.find((item) => item.id === referenceId(row.appraisal_cycle_id)))
        );
        if (otherOpen) throw new ApiError(empId + " already has an open request in another Exceptional cycle.", 409);
        const route = await resolveApprovalChain(cycle);
        const payload = {
          appraisal_cycle_id: cycle.sourceRowId || cycle.id,
          employee_master_id: masterId,
          emp_id: String(master.emp_id || empId).trim(),
          request_type: "Exceptional Appraisal",
          request_reason: String(body.request_reason || "Exceptional appraisal").trim().slice(0, 200),
          effective_date: String(body.effective_date || "").trim() || null,
          justification: String(body.justification || "Sent from the Exceptional Appraisal Sheet").trim().slice(0, 255),
          request_status: "Approved",
          approval_step: route.approvalStep,
          approval_chain: route.approvalChain,
          request_data: jsonText({ employeeName: master.emp_name || master.name || "", designation: master.designation || "", location: cycle.location, techEdEmpId: actorId, techEdEmail: actorEmail, techEdName: actor }),
          history: jsonText([{ action: "Raised with the appraisal", by: actor, at: now, status: "Approved" }]),
          created_by: actorEmail.slice(0, 255),
          updated_by: actorEmail.slice(0, 255),
          created_at: now,
          updated_at: now,
        };
        const savedRequest = await tables.exceptionalRequests.insertRow(payload);
        request = { ...payload, ROWID: savedRequest?.ROWID || savedRequest?.rowid || "" };
      }
      if (!["approved", "sent back"].includes(String(request.request_status || "").trim().toLowerCase())) {
        throw new ApiError("Only an approved or sent-back Exceptional request can be submitted for appraisal approval.", 409);
      }
      const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
      const appraisal = appraisalRows.find((row) =>
        referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id) &&
        referenceId(row.employee_id) === masterId
      );
      if (!appraisal) throw new ApiError("Generate the Exceptional Appraisal Sheet and save the employee appraisal before sending it for approval.", 409);
      if (["approved", "pending approval"].includes(String(appraisal.appraisal_status || "").trim().toLowerCase())) {
        throw new ApiError("This appraisal is already approved or awaiting approval.", 409);
      }
      const bonusRows = await getAllRows(tables.exceptionalBonusDetails);
      const snapshot = {
        approvalType: "APPRAISAL",
        sheetStatus: "Pending Appraisal Approval",
        techEdEmpId: actorId,
        techEdEmail: actorEmail,
        techEdName: actor,
        trigger: matrixTrigger || "Tech-ED",
        approval: newAppraisalApproval(request.approval_chain, await matrixLevels(adminApp, matrixTrigger || "Tech-ED"), appraisal),
        appraisal: { ...appraisal },
        bonuses: bonusRows.filter((row) =>
          referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id) &&
          referenceId(row.employee_id) === masterId
        ),
      };
      const history = parseJson(request.history);
      history.push({ action: "Appraisal submitted for approval", by: actor, at: now, status: "In approval" });
      const approvalChain = String(request.approval_chain || "").trim();
      const updated = {
        ROWID: rowId(request),
        request_status: "In approval",
        approval_step: stageName(snapshot.approval, snapshot.approval.current) + " Appraisal Review",
        // Request details collected by the Tech-ED's "Send for approval" pop-ups.
        ...(String(body.request_reason || "").trim() ? { request_reason: String(body.request_reason).trim().slice(0, 200) } : {}),
        ...(String(body.justification || "").trim() ? { justification: String(body.justification).trim().slice(0, 255) } : {}),
        ...(String(body.effective_date || "").trim() ? { effective_date: String(body.effective_date).trim() } : {}),
        request_data: jsonText(snapshot),
        history: jsonText(history),
        updated_by: actorEmail.slice(0, 255),
        updated_at: now,
      };
      await tables.exceptionalRequests.updateRow(updated);
      await tables.exceptionalAppraisalSheet.updateRow({
        ROWID: appraisal.ROWID || appraisal.rowid,
        appraisal_status: "Pending Approval",
        updated_by: String(actor).slice(0, 50),
      });
      try {
        await writeAudit(tables.audit, {
          actor, source: "Exceptional Appraisal", cycle,
          action: "Exceptional appraisal sent for approval",
          details: { requestId: rowId(request), approvalStep: updated.approval_step },
          empId, employeeName: master.emp_name || master.name || "",
          oldValue: appraisal.appraisal_status || "Draft", newValue: "Pending Approval",
        });
      } catch (auditError) {
        console.warn("[Exceptional] Appraisal submission audit write failed:", auditError?.message || auditError);
      }
      return sendJson(res, 200, { success: true, data: { ...request, ...updated } });
    }

    if (action === "withdraw") {
      if (!isTechEd) throw new access.HttpError(403, "Only the submitting Tech-Ed can withdraw an Exceptional request.");
      const requestId = String(body.requestId || body.id || "").trim();
      const request = requests.find((row) => rowId(row) === requestId);
      if (!request) throw new ApiError("Exceptional request was not found.", 404);
      if (!["in approval", "sent back"].includes(String(request.request_status || "").trim().toLowerCase()))
        throw new ApiError("Only requests In approval or Sent back can be withdrawn.", 409);
      const requestData = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
      const submittedByEmpId = String(requestData.techEdEmpId || "").trim().toLowerCase();
      if (submittedByEmpId
        ? submittedByEmpId !== actorId.toLowerCase()
        : String(request.created_by || "").trim().toLowerCase() !== actorEmail)
        throw new access.HttpError(403, "You can withdraw only your own Exceptional requests.");
      const requestCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
      if (!isActiveExceptional(requestCycle))
        throw new ApiError("The linked Exceptional cycle is not active and open.", 409);
      const history = parseJson(request.history);
      history.push({ action: "Withdrawn", by: actor, at: now, status: "Withdrawn", remarks: String(body.remarks || "").trim().slice(0, 255) });
      requestData.sheetStatus = "Withdrawn";
      if (String(requestData.approvalType || "").toUpperCase() === "APPRAISAL") {
        const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
        const employeeMasterId = referenceId(request.employee_master_id);
        const appraisal = appraisalRows.find((row) =>
          referenceId(row.appraisal_cycle_id) === String(requestCycle.sourceRowId || requestCycle.id) &&
          referenceId(row.employee_id) === employeeMasterId
        );
        if (appraisal) await tables.exceptionalAppraisalSheet.updateRow({
          ROWID: appraisal.ROWID || appraisal.rowid,
          appraisal_status: "Withdrawn",
          updated_by: String(actor).slice(0, 50),
        });
      }
      const updated = {
        ROWID: requestId,
        request_status: "Withdrawn",
        approval_step: "Withdrawn by Tech-Ed",
        request_data: jsonText(requestData),
        history: jsonText(history),
        updated_by: actorEmail.slice(0, 255),
        updated_at: now,
      };
      await tables.exceptionalRequests.updateRow(updated);
      try {
        await writeAudit(tables.audit, {
          actor,
          source: "Exceptional Request",
          cycle: requestCycle,
          action: "Exceptional request withdrawn",
          details: { requestId, remarks: String(body.remarks || "").trim() },
          empId: request.emp_id,
          oldValue: request.request_status,
          newValue: "Withdrawn",
        });
      } catch (auditError) {
        console.warn("[Exceptional] Withdrawal audit write failed:", auditError?.message || auditError);
      }
      return sendJson(res, 200, { success: true, data: { ...request, ...updated } });
    }

    if (action === "resubmit") {
      if (!isTechEd) throw new access.HttpError(403, "Only the submitting Tech-Ed can resubmit a returned request.");
      const requestId = String(body.requestId || body.id || "").trim();
      const request = requests.find((row) => rowId(row) === requestId);
      if (!request) throw new ApiError("Exceptional request was not found.", 404);
      if (String(request.request_status || "").toLowerCase() !== "sent back")
        throw new ApiError("Only Sent back requests can be resubmitted.", 409);
      const requestDataForOwner = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
      const submittedByEmpId = String(requestDataForOwner.techEdEmpId || "").trim().toLowerCase();
      if (submittedByEmpId
        ? submittedByEmpId !== actorId.toLowerCase()
        : String(request.created_by || "").trim().toLowerCase() !== actorEmail)
        throw new access.HttpError(403, "You can resubmit only your own Exceptional requests.");
      const requestCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
      if (!isActiveExceptional(requestCycle))
        throw new ApiError("The linked Exceptional cycle is not active and open.", 409);
      const master = resolveMaster(request.emp_id || request.employee_master_id);
      if (!master || String(master.emp_status || master.status || "").trim().toLowerCase() !== "active")
        throw new ApiError("The employee is no longer Active in Employee Master.", 409);
      if (!inCycleLocation(requestCycle, master, locations))
        throw new ApiError("The employee no longer belongs to the Exceptional cycle location.", 409);
      // Annual and Exceptional cycles may coexist; resubmission stays cycle-scoped.
      if (actsAsTechEd && !(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master))))
        throw new access.HttpError(403, "You can resubmit only employees assigned to your Tech-Ed team.");
      const requestData = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
      const history = (() => { try { return JSON.parse(request.history || "[]"); } catch (_) { return []; } })();
      const reason = String(body.request_reason || request.request_reason || "").trim().slice(0, 200);
      const justification = String(body.justification || request.justification || "").trim().slice(0, 255);
      if (!reason || !justification) throw new ApiError("Request reason and justification are required.", 400);
      history.push({ action: "Resubmitted", by: actor, at: now, status: "In approval" });
      const restartedApproval = String(requestData.approvalType || "").toUpperCase() === "APPRAISAL"
        ? newAppraisalApproval(request.approval_chain, await matrixLevels(adminApp, matrixTrigger || String(requestData.trigger || "").trim() || "Tech-ED"), data.appraisal)
        : null;
      const updated = {
        ROWID: requestId,
        request_reason: reason,
        justification,
        effective_date: String(body.effective_date || request.effective_date || "").trim() || null,
        request_status: "In approval",
        approval_step: restartedApproval
          ? stageName(restartedApproval, restartedApproval.current) + " Appraisal Review"
          : String(request.approval_chain || "").trim() === "GLOBAL_HR" ? "Global HR" : "Location HR",
        request_data: jsonText({
          ...requestData,
          ...(restartedApproval ? { approval: restartedApproval } : {}),
          sheetStatus: String(requestData.approvalType || "").toUpperCase() === "APPRAISAL"
            ? "Pending Appraisal Approval"
            : "Pending HR Approval",
        }),
        history: jsonText(history),
        updated_by: actorEmail.slice(0, 255),
        updated_at: now,
      };
      await tables.exceptionalRequests.updateRow(updated);
      if (String(requestData.approvalType || "").toUpperCase() === "APPRAISAL") {
        const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
        const employeeMasterId = String(master.ROWID || master.rowid || referenceId(request.employee_master_id));
        const appraisal = appraisalRows.find((row) =>
          referenceId(row.appraisal_cycle_id) === String(requestCycle.sourceRowId || requestCycle.id) &&
          referenceId(row.employee_id) === employeeMasterId
        );
        if (appraisal) await tables.exceptionalAppraisalSheet.updateRow({
          ROWID: appraisal.ROWID || appraisal.rowid,
          appraisal_status: "Pending Approval",
          updated_by: String(actor).slice(0, 50),
        });
      }
      try {
        await writeAudit(tables.audit, {
          actor,
          source: "Exceptional Request",
          cycle: requestCycle,
          action: "Exceptional request resubmitted",
          details: { requestId, approvalStep: updated.approval_step },
          empId: request.emp_id,
          employeeName: master.emp_name || master.name || "",
          oldValue: "Sent back",
          newValue: "In approval",
        });
      } catch (auditError) {
        console.warn("[Exceptional] Resubmission audit write failed:", auditError?.message || auditError);
      }
      return sendJson(res, 200, { success: true, data: { ...request, ...updated, employee_name: master.emp_name || master.name || "" } });
    }

    if (action === "create") {
      if (!isTechEd || isGlobalHr || isLocationHr)
        throw new access.HttpError(403, "Only Tech-Ed can submit an Exceptional employee request.");
      if (!isActiveExceptional(cycle))
        throw new ApiError("Select an active, open Exceptional cycle.", 409);
      const ids = Array.isArray(body.employeeIds) ? body.employeeIds : [body.empId || body.emp_id];
      const uniqueIds = [...new Set(ids.map((value) => String(value || "").trim()).filter(Boolean))];
      if (!uniqueIds.length) throw new ApiError("Select at least one Employee Master employee.", 400);
      if (!String(body.request_reason || "").trim())
        throw new ApiError("Request reason is required.", 400);
      if (!String(body.justification || "").trim())
        throw new ApiError("Justification is required.", 400);

      // Location HR assignment uses the same live table/columns as accessCore.
      const { approvalChain, approvalStep } = await resolveApprovalChain(cycle);

      // Prevent re-requesting employees already present in this Exceptional cycle's
      // Eligibility List or Appraisal Sheet, including rows created before this request workflow.
      const [cycleSheetRows, cycleEligibilityRows] = await Promise.all([
        getAllRows(tables.employees),
        getAllRows(tables.eligibility),
      ]);
      const masterByRowId = new Map(masters.map((row) => [String(row.ROWID || row.rowid || ""), row]));
      const alreadyOnEligibility = (empId, masterId) => cycleEligibilityRows.some((row) =>
        referenceId(row.appraisal_cycle_id || row.cycle_id) === String(cycle.id) &&
        (
          String(row.emp_id || row.emp_ID || row.employee_id || "").trim().toLowerCase() === empId.toLowerCase() ||
          lookupReferenceValues(row.employee_master_id).includes(String(masterId))
        )
      );
      const alreadyOnSheet = (empId, masterId) => cycleSheetRows.some((row) =>
        sheetBelongsToCycle(row, cycle) &&
        (
          String(sheetEmployeeMaster(row, masterByEmp, masterByRowId)?.ROWID || sheetEmployeeMaster(row, masterByEmp, masterByRowId)?.rowid || "") === String(masterId) ||
          sheetFieldValues(row, "emp_id", "emp_ID", "employee_id", "emp_code").some((value) => String(value).trim().toLowerCase() === empId.toLowerCase())
        )
      );

      // Validate the whole selection before inserting any requests, so a bad
      // employee cannot leave a partially submitted multi-select batch.
      const validated = [];
      for (const empId of uniqueIds) {
        const master = masterByEmp.get(empId.toLowerCase()) || resolveMaster(empId);
        if (!master) throw new ApiError("Employee " + empId + " was not found in Employee Master.", 404);
        if (String(master.emp_status || master.status || "").trim().toLowerCase() !== "active")
          throw new ApiError(empId + " is not Active in Employee Master.", 409);
        if (!inCycleLocation(cycle, master, locations))
          throw new ApiError(empId + " does not belong to " + cycle.location + ".", 409);
        // Annual and Exceptional cycles may coexist for the same location.
        // Exceptional eligibility remains isolated by its own appraisal_cycle_id.
        const otherOpenExceptional = requests.find((row) => {
          if (referenceId(row.appraisal_cycle_id) === String(cycle.id)) return false;
          if (String(row.emp_id || "").trim().toLowerCase() !== empId.toLowerCase()) return false;
          if (["rejected", "withdrawn", "cancelled"].includes(String(row.request_status || "").toLowerCase())) return false;
          const otherCycle = cycles.find((item) => item.id === referenceId(row.appraisal_cycle_id));
          return isActiveExceptional(otherCycle);
        });
        if (otherOpenExceptional)
          throw new ApiError(empId + " already has an open request in another Exceptional cycle.", 409);
        if (!(employeeBelongsToCurrentUser(master, identity.user) || (a?.role === "techEd" && a?.scope && access.inScope(a, master))))
          throw new access.HttpError(403, "You can request only employees assigned to your Tech-Ed team.");
        const masterId = master.ROWID ?? master.rowid ?? "";
        if (!masterId) throw new ApiError("Employee " + empId + " has no valid Employee Master ROWID.", 409);
        if (alreadyOnEligibility(empId, masterId) || alreadyOnSheet(empId, masterId))
          throw new ApiError(empId + " is already present in this Exceptional cycle's Eligibility List or Appraisal Sheet.", 409);
        const duplicate = requests.find((row) =>
          referenceId(row.appraisal_cycle_id) === String(cycle.id) &&
          (lookupReferenceValues(row.employee_master_id).includes(String(masterId)) || String(row.emp_id || "").toLowerCase() === empId.toLowerCase()) &&
          !["rejected", "withdrawn", "cancelled"].includes(String(row.request_status || "").toLowerCase())
        );
        if (duplicate) throw new ApiError(empId + " already has a request in this Exceptional cycle.", 409);
        validated.push({ empId, master, masterId });
      }

      const created = [];
      for (const { empId, master, masterId } of validated) {
        const payload = {
          appraisal_cycle_id: cycle.sourceRowId || cycle.id,
          employee_master_id: masterId,
          emp_id: String(master.emp_id || empId).trim(),
          request_type: String(body.request_type || "Exceptional Appraisal").trim().slice(0, 100),
          request_reason: String(body.request_reason).trim().slice(0, 200),
          effective_date: String(body.effective_date || "").trim() || null,
          justification: String(body.justification).trim().slice(0, 255),
          request_status: "In approval",
          approval_step: approvalStep,
          approval_chain: approvalChain,
          request_data: jsonText({ employeeName: master.emp_name || master.name || "", designation: master.designation || "", location: cycle.location, techEdEmpId: actorId, techEdEmail: actorEmail, techEdName: actor, sheetStatus: "Pending HR Approval" }),
          history: jsonText([{ action: "Submitted", by: actor, at: now, status: "In approval" }]),
          created_by: actorEmail.slice(0, 255),
          updated_by: actorEmail.slice(0, 255),
          created_at: now,
          updated_at: now,
        };
        const saved = await tables.exceptionalRequests.insertRow(payload);
        created.push({ ...payload, ROWID: saved?.ROWID || saved?.rowid || "", employee_name: master.emp_name || master.name || "" });
        try {
          await writeAudit(tables.audit, {
            actor,
            source: "Exceptional Request",
            cycle,
            action: "Exceptional request submitted",
            details: { requestId: saved?.ROWID || saved?.rowid || "", approvalStep, approvalChain, requestReason: payload.request_reason },
            empId: payload.emp_id,
            employeeName: master.emp_name || master.name || "",
            oldValue: "Not requested",
            newValue: "In approval",
          });
        } catch (auditError) {
          console.warn("[Exceptional] Submission audit write failed:", auditError?.message || auditError);
        }
      }
      return sendJson(res, 201, { success: true, data: created });
    }

    if (["approve", "reject", "send_back"].includes(action)) {
      const matrixApprover = requests.some((r) => reachedApprover(r, String(identity.email || "").trim().toLowerCase()));
      if (!isGlobalHr && !isLocationHr && !isFinance && !matrixApprover)
        throw new access.HttpError(403, "Only the assigned Location HR, Finance Controller or HR can review Exceptional requests.");
      const requestId = String(body.requestId || body.id || "").trim();
      const request = requests.find((row) => rowId(row) === requestId);
      if (!request) throw new ApiError("Exceptional request was not found.", 404);
      if (String(request.request_status || "").toLowerCase() !== "in approval")
        throw new ApiError("Only requests In approval can be reviewed.", 409);
      const requestCycle = cycles.find((item) => String(item.id) === referenceId(request.appraisal_cycle_id));
      if (!isActiveExceptional(requestCycle))
        throw new ApiError("The linked Exceptional cycle is not active and open.", 409);
      const data = (() => { try { return JSON.parse(request.request_data || "{}"); } catch (_) { return {}; } })();
      const isAppraisalApproval = String(data.approvalType || "").toUpperCase() === "APPRAISAL";
      // Stage of the Exceptional appraisal approval this request is waiting at
      // (Location HR -> Finance Controller -> HR). Initial requests stay single-level.
      const approval = isAppraisalApproval ? appraisalApprovalOf(request, data) : null;
      if (isFinance && !isAppraisalApproval)
        throw new access.HttpError(403, "The Finance Controller reviews only submitted appraisals.");
      if (approval?.approvers) {
        if (!approval.approvers[approval.current]?.includes(String(identity.email || "").trim().toLowerCase()))
          throw new access.HttpError(403, "This appraisal is waiting for " + stageName(approval, approval.current) + ".");
        if (approval.acts?.[approval.current]?.[action === "send_back" ? "back" : action] === false)
          throw new access.HttpError(403, "This action is not allowed at this approval level.");
      } else if (isAppraisalApproval) {
        const actorStage = isFinance ? "finance" : (isGlobalHr ? "hr" : "location_hr");
        // Location HR stage: a Location HR of this location, or Global HR when the
        // location has no Location HR assigned (chain GLOBAL_HR).
        const globalCoversLocationStage = approval.current === "location_hr" && isGlobalHr &&
          String(request.approval_chain || "").trim().toUpperCase() === "GLOBAL_HR";
        if (approval.current !== actorStage && !globalCoversLocationStage)
          throw new access.HttpError(403, "This appraisal is waiting for " + APPRAISAL_STAGE_LABEL[approval.current] + ", not " + APPRAISAL_STAGE_LABEL[actorStage] + ".");
        if (actorStage === "location_hr") {
          const assigned = String(a?.assignedLocation || a?.scope?.location || identity.location || "").trim();
          const aliases = locationAliases(assigned, locations);
          const targetAliases = locationAliases(requestCycle.location, locations);
          if (![...aliases].some((alias) => targetAliases.has(alias)))
            throw new access.HttpError(403, "You can review only requests for your assigned location.");
        }
      } else {
        if (isGlobalHr && String(request.approval_chain || "").trim() !== "GLOBAL_HR")
          throw new access.HttpError(403, "This request is assigned to the Location HR for its location.");
        if (isLocationHr && !isGlobalHr) {
          const assigned = String(a?.assignedLocation || a?.scope?.location || identity.location || "").trim();
          const aliases = locationAliases(assigned, locations);
          const targetAliases = locationAliases(requestCycle.location, locations);
          if (![...aliases].some((alias) => targetAliases.has(alias)))
            throw new access.HttpError(403, "You can review only requests for your assigned location.");
          const designated = String(request.approval_chain || "").trim();
          if (designated.toUpperCase() !== "GLOBAL_HR" && !actorApprovalKeys.has(designated.toLowerCase()))
            throw new access.HttpError(403, "This request is assigned to a different Location HR.");
        }
        if (String(request.approval_chain || "") === "GLOBAL_HR" && !isGlobalHr)
          throw new access.HttpError(403, "This request is assigned to Global HR.");
      }
      const master = resolveMaster(request.emp_id || request.employee_master_id);
      const reviewRemarks = String(body.remarks || "").trim().slice(0, 255);
      if (action !== "approve" && !reviewRemarks) {
        throw new ApiError(action === "send_back" ? "A reason is required when sending a request back to Tech-Ed." : "A rejection reason is required.", 400);
      }
      if (action === "approve") {
        if (!master || String(master.emp_status || master.status || "").trim().toLowerCase() !== "active")
          throw new ApiError("The employee is no longer Active in Employee Master. The request cannot be approved.", 409);
        if (!isAppraisalApproval) {
          // Initial Exceptional employee request approval adds cycle-specific eligibility.
          await saveEligibilityRow(tables, {
            cycleId: referenceId(request.appraisal_cycle_id),
            empId: request.emp_id,
            eligible_status: "Eligible",
            source: "Manual",
            reason: "Exceptional request approved",
          }, actor);
        }
      }
      // Appraisal approval: an approve only finishes the request at the LAST stage.
      const stageLabel = isAppraisalApproval ? stageName(approval, approval.current) : "";
      const nextStage = isAppraisalApproval && action === "approve"
        ? approval.stages[approval.stages.indexOf(approval.current) + 1] || ""
        : "";
      const moveOn = Boolean(nextStage);
      // Enforce Exceptional budget at the final approval boundary. Earlier
      // stages do not consume budget; the final HR approval cannot exceed
      // either the organisation amount or the employee's assigned Tech-Ed cap.
      if (action === "approve" && isAppraisalApproval && !moveOn) {
        const cycleRef = String(requestCycle.sourceRowId || requestCycle.id);
        // Budget rows hold the cycle as its ID or as its name (the Budget Master screen accepts both).
        const cycleNameKey = String(requestCycle.name || "").trim().toLowerCase();
        const sameCycle = (row) => lookupReferenceValues(row.appraisal_cycle_id).some((value) => {
          const text = String(value || "").trim();
          return text === cycleRef || text === String(requestCycle.id) || (cycleNameKey && text.toLowerCase() === cycleNameKey);
        });
        const amountOf = (value) => Number(String(value ?? "").replace(/[₹,\s]/g, "")) || 0;
        // Every spelling of a Tech-Ed ("74008...", "EMP002", "EMP002 - Ashok Kumar", "Ashok Kumar").
        const ownerAliases = (value) => {
          const out = new Set();
          const add = (item) => {
            const text = String(item || "").trim().toLowerCase();
            if (!text) return;
            out.add(text);
            text.split(/\s+-\s+/).forEach((part) => part.trim() && out.add(part.trim()));
          };
          [...lookupReferenceValues(value), String(typeof value === "object" ? "" : value || "")].forEach(add);
          const known = masters.find((employee) =>
            [employee.ROWID, employee.rowid, employee.emp_id, employee.employee_id]
              .some((id) => id !== undefined && id !== null && out.has(String(id).trim().toLowerCase())));
          if (known) {
            [known.ROWID, known.rowid, known.emp_id, known.employee_id, known.emp_name, known.name,
              (known.emp_id || known.employee_id) + " - " + (known.emp_name || known.name || "")].forEach(add);
          }
          return out;
        };
        const [allAppraisals, allBonuses, budgetMasters, budgetDistributions] = await Promise.all([
          getAllRows(tables.exceptionalAppraisalSheet),
          getAllRows(tables.exceptionalBonusDetails),
          getAllRows(tables.datastore.table("Budget_Master")),
          getAllRows(tables.datastore.table("Budget_Distribution")),
        ]);
        const approvedRows = allAppraisals.filter((row) =>
          sameCycle(row) &&
          String(row.appraisal_status || "").trim().toLowerCase() === "approved" &&
          String(row.emp_id || "").trim().toLowerCase() !== String(request.emp_id || "").trim().toLowerCase()
        );
        const amountFor = (empId) => {
          const aggregate = allBonuses.find((row) =>
            sameCycle(row) &&
            String(row.emp_id || "").trim().toLowerCase() === String(empId || "").trim().toLowerCase() &&
            String(row.record_type || "").trim().toUpperCase() === "CONSOLIDATED"
          );
          const appraisal = allAppraisals.find((row) =>
            sameCycle(row) &&
            String(row.emp_id || "").trim().toLowerCase() === String(empId || "").trim().toLowerCase()
          );
          return aggregate ? Number(aggregate.budget_delta) || 0 : Number(appraisal?.hike_amount) || 0;
        };
        const candidateAmount = amountFor(request.emp_id);
        const approvedOrgUtilization = approvedRows.reduce((sum, row) => sum + amountFor(row.emp_id), 0);
        const cycleBudgetMaster = budgetMasters.find((row) => sameCycle(row));
        const orgBudget = amountOf(cycleBudgetMaster?.applied_budget) || amountOf(cycleBudgetMaster?.org_budget_base);
        const masterOwner = (master?.appraiser_tech_ed || master?.appraiser_tech_ed_id || master?.appraiser_teched || master?.tech_ed_id || "");
        const ownerValues = ownerAliases(masterOwner);
        const distributionForOwner = budgetDistributions.find((row) => {
          if (!sameCycle(row)) return false;
          const rowOwner = row.appraiser_tech_ed_id || row.appraiser_tech_ed || "";
          return [...ownerAliases(rowOwner)].some((value) => ownerValues.has(value));
        });
        const techEdBudget = amountOf(distributionForOwner?.applied_budget) ||
          amountOf(distributionForOwner?.calculated_budget) || amountOf(distributionForOwner?.claculated_budget);
        const ownerEmpIds = new Set(masters.filter((employee) => {
          const value = employee.appraiser_tech_ed || employee.appraiser_tech_ed_id || employee.appraiser_teched || employee.tech_ed_id || "";
          return [...ownerAliases(value)].some((item) => ownerValues.has(item));
        }).map((employee) => String(employee.emp_id || employee.employee_id || "").trim().toLowerCase()).filter(Boolean));
        const approvedTechEdUtilization = approvedRows
          .filter((row) => ownerEmpIds.has(String(row.emp_id || "").trim().toLowerCase()))
          .reduce((sum, row) => sum + amountFor(row.emp_id), 0);
        const formatBudget = (value) => Math.round(value).toLocaleString("en-IN");
        if (!(orgBudget > 0)) {
          throw new ApiError("Exceptional approval blocked: no Exceptional budget (Budget Master) found for cycle " +
            (requestCycle.name || requestCycle.id) + " (looked for cycle ID " + cycleRef + "). Ask HR to configure the Exceptional Budget first.", 409);
        }
        if (!(techEdBudget > 0)) {
          throw new ApiError("Exceptional approval blocked: no Tech-Ed allocation (Budget Distribution) found for " +
            (String(masterOwner || "").trim() || "this employee's Tech-Ed (the employee has no Appraiser Tech-ED in Employee Master)") +
            " in cycle " + (requestCycle.name || requestCycle.id) + ". Ask HR to allocate the Exceptional budget to this Tech-Ed.", 409);
        }
        if (approvedOrgUtilization + candidateAmount > orgBudget + 1) {
          throw new ApiError("Exceptional approval blocked: organisation budget would be exceeded. Remaining: " +
            formatBudget(Math.max(0, orgBudget - approvedOrgUtilization)) + ".", 409);
        }
        if (approvedTechEdUtilization + candidateAmount > techEdBudget + 1) {
          throw new ApiError("Exceptional approval blocked: this Tech-Ed allocation would be exceeded. Remaining: " +
            formatBudget(Math.max(0, techEdBudget - approvedTechEdUtilization)) + ".", 409);
        }
      }
      const nextStatus = moveOn ? "In approval" : action === "approve" ? "Approved" : action === "reject" ? "Rejected" : "Sent back";
      const history = parseJson(request.history);
      const verb = action === "send_back" ? "Sent back" : action === "reject" ? "Rejected" : "Approved";
      history.push({
        action: isAppraisalApproval ? verb + " by " + stageLabel : verb,
        by: actor, at: now, status: nextStatus, remarks: reviewRemarks,
        ...(isAppraisalApproval ? { stage: approval.current } : {}),
      });
      if (isAppraisalApproval) {
        approval.decisions.push({
          stage: approval.current,
          label: stageLabel,
          decision: action === "approve" ? "approved" : action === "reject" ? "rejected" : "sent_back",
          by: actor,
          at: now,
          remarks: reviewRemarks,
        });
        approval.current = moveOn ? nextStage : action === "approve" ? "" : approval.current;
        approval.outcome = moveOn ? "pending" : action === "approve" ? "approved" : action === "reject" ? "rejected" : "sent_back";
        data.approval = approval;
        data.sheetStatus = moveOn ? "Pending Appraisal Approval"
          : action === "approve" ? "Approved" : action === "send_back" ? "Tech-Ed action required" : "Rejected";
        // The appraisal row is the status the budget buckets read: it changes only when the
        // request leaves the approval chain (final approve, reject or send back).
        if (!moveOn) {
          const appraisalRows = await getAllRows(tables.exceptionalAppraisalSheet);
          const employeeMasterId = String(master?.ROWID || master?.rowid || referenceId(request.employee_master_id) || "");
          const appraisal = appraisalRows.find((row) =>
            referenceId(row.appraisal_cycle_id) === String(requestCycle.sourceRowId || requestCycle.id) &&
            referenceId(row.employee_id) === employeeMasterId
          );
          if (appraisal) {
            await tables.exceptionalAppraisalSheet.updateRow({
              ROWID: appraisal.ROWID || appraisal.rowid,
              appraisal_status: action === "approve" ? "Approved" : action === "send_back" ? "Sent back" : "Rejected",
              updated_by: String(actor).slice(0, 50),
            });
          }
        }
      } else if (action === "approve") data.sheetStatus = "Pending Generate Delegation";
      else if (action === "send_back") data.sheetStatus = "Tech-Ed action required";
      else data.sheetStatus = "Rejected";
      const updated = {
        ROWID: requestId,
        request_status: nextStatus,
        approval_step: moveOn
          ? stageName(approval, nextStage) + " Appraisal Review"
          : action === "send_back" ? "Tech-Ed action required" : "Completed",
        request_data: jsonText(data),
        history: jsonText(history),
        updated_by: actorEmail.slice(0, 255),
        updated_at: now,
      };
      await tables.exceptionalRequests.updateRow(updated);
      try {
        await writeAudit(tables.audit, {
          actor,
          source: "Exceptional Request",
          cycle: requestCycle,
          action: "Exceptional request " + action.replace("_", " ") + (isAppraisalApproval ? " (" + stageLabel + ")" : ""),
          details: { requestId, approvalStep: updated.approval_step, stage: approval?.decisions?.slice(-1)[0]?.stage || "", remarks: String(body.remarks || "").trim() },
          empId: request.emp_id,
          employeeName: master?.emp_name || master?.name || "",
          oldValue: "In approval",
          newValue: nextStatus,
        });
      } catch (auditError) {
        console.warn("[Exceptional] Approval audit write failed:", auditError?.message || auditError);
      }
      return sendJson(res, 200, { success: true, data: { ...request, ...updated, employee_name: master?.emp_name || master?.name || "" } });
    }

    throw new ApiError("Unknown Exceptional request action.", 400);
  }

  if (resource === "mynotes") {
    return handleMyNotes(req, res, identity, tables);
  }

  if (resource === "dashsettings") {
    return handleDashSettings(req, res, identity, tables);
  }

  if (resource === "errors") {
    return handleErrors(req, res, identity, tables, query);
  }

  if (resource === "bulkstate") {
    return handleBulkState(req, res, identity, tables);
  }

  if (resource === "schema" && req.method === "GET") {
    const schema = await getProjectSchema(adminApp);
    return sendJson(res, 200, { success: true, data: schema });
  }

  if (resource === "cycles" && req.method === "GET") {
    const cycleRows = await getAllRows(tables.cycles);
    const locationRowsForCycles =
      a?.role === "locationHr" ? await getAllRows(tables.locations) : [];
    const assignedLocationKey = normalizedLocationValue(
      query.location || a?.scope?.location || "",
    );
    const cycles = cycleRows
      .map(normalizeCycle)
      .filter(
        (item) =>
          a?.role !== "locationHr" ||
          (assignedLocationKey &&
            locationAliases(item.location, locationRowsForCycles).has(
              assignedLocationKey,
            )),
      );
    if (String(query.payrollReadiness || "") === "1") {
      const locationRows = await getAllRows(tables.locations);
      const requestedLocation = String(query.location || "")
        .trim()
        .toLowerCase();
      const allLocationsSelected =
        !requestedLocation ||
        ["all", "all locations"].includes(requestedLocation);
      const candidates = cycles.filter(
        (item) =>
          ["upcoming", "active"].includes(
            String(item.status || "")
              .trim()
              .toLowerCase(),
          ) &&
          !item.archived &&
          !item.hidden &&
          (allLocationsSelected
            ? !cycleLocationKey(item)
            : locationAliases(item.location, locationRows).has(
                requestedLocation,
              )),
      );
      const target =
        candidates.find(
          (item) => String(item.status).toLowerCase() === "active",
        ) ||
        candidates.find(
          (item) => String(item.status).toLowerCase() === "upcoming",
        );
      if (target && cycleProcessOf(target) === "Annual") {
        try {
          await validatePayrollBeforeEligibility(
            tables,
            target,
            cleanCriteria({}),
          );
        } catch (error) {
          if (error?.code !== "ELIGIBILITY_PAYROLL_MISSING") throw error;
          target.payrollError = error.message;
        }
      }
    }
    return sendJson(res, 200, { success: true, data: cycles });
  }

  // Has the Appraisal Sheet been generated for this cycle? One COUNT query on
  // the cycle's rows; the sheet itself is never read. The Appraisal Cycle
  // Master uses it so "Generate" stays done after a page reload.
  if (resource === "sheet-status" && req.method === "GET") {
    const cycleId = String(query.cycleId || query.cycle_id || "").trim();
    if (!cycleId) throw new ApiError("Appraisal cycle ID is required.", 400);
    if (a?.role === "locationHr") {
      const [cycleRows, locationRows] = await Promise.all([
        getAllRows(tables.cycles),
        getAllRows(tables.locations),
      ]);
      const selected = cycleRows
        .map(normalizeCycle)
        .find((item) => item.id === cycleId);
      const assignedAliases = locationAliases(
        a.scope?.location || "",
        locationRows,
      );
      const cycleAliases = selected
        ? locationAliases(selected.location || "", locationRows)
        : new Set();
      if (
        !selected ||
        ![...assignedAliases].some((alias) => cycleAliases.has(alias))
      )
        throw new access.HttpError(
          403,
          "You can view Appraisal Sheet status only for your assigned location.",
        );
    }
    let rows = null;
    let reason = "";
    if (tables.zcql) {
      const safe = cycleId.replace(/[^A-Za-z0-9_-]/g, "");
      // cycle_id is a lookup (bigint) column on some projects and text on
      // others, so try the number form first, then the quoted form.
      const wheres = /^\d+$/.test(safe)
        ? [safe, "'" + safe + "'"]
        : ["'" + safe + "'"];
      for (const where of wheres) {
        try {
          const result = await fastReadQuery(
            tables.zcql,
            "SELECT COUNT(ROWID) FROM Appraisal_Sheet WHERE cycle_id = " +
              where,
            "Appraisal_Sheet generated count",
          );
          const cell = Object.values(
            Object.values(
              (Array.isArray(result) ? result[0] : null) || {},
            )[0] || {},
          )[0];
          if (Number.isFinite(Number(cell))) {
            rows = Number(cell);
            if (rows > 0) break;
          }
        } catch (error) {
          reason = String((error && error.message) || error).slice(0, 200);
          console.warn("sheet-status count failed:", reason);
        }
      }
    } else {
      reason = "ZCQL unavailable";
    }
    return sendJson(res, 200, {
      success: true,
      data: {
        cycleId,
        generated: rows === null ? null : rows > 0,
        rows,
        reason,
      },
    });
  }

  if (resource === "eligibility" && req.method === "GET") {
    const queryCycleId = String(query.cycleId || query.cycle_id || "").trim();
    const queryCycleType = String(query.cycleType || query.cycle_type || "")
      .trim()
      .toLowerCase();
    // Location HR must always resolve Eligibility against its assigned location,
    // regardless of a stale/global location value sent by the client.
    const requestedLocation = String(
      a?.role === "locationHr" ? a.scope?.location || "" : query.location || "",
    )
      .trim()
      .toLowerCase();
    const allLocationsSelected =
      !requestedLocation ||
      ["all", "all locations"].includes(requestedLocation);
    const [cycleRows, locationRows] = await Promise.all([
      getAllRows(tables.cycles),
      getAllRows(tables.locations),
    ]);
    const cycles = cycleRows.map(normalizeCycle);
    // The header can supply either a Location Master name or code, while older
    // cycles may have stored the other representation. Resolve both through
    // Location Master before selecting the cycle; a raw string comparison can
    // otherwise return an empty/wrong Eligibility List for the same location.
    const requestedLocationAliases = allLocationsSelected
      ? new Set()
      : locationAliases(requestedLocation, locationRows);
    const cycleMatchesRequestedLocation = (item) => {
      if (allLocationsSelected) return !cycleLocationKey(item);
      const cycleAliases = locationAliases(item.location, locationRows);
      return [...requestedLocationAliases].some((value) =>
        cycleAliases.has(value),
      );
    };
    const isAvailableCycle = (item) =>
      ["active", "closed"].includes(
        String(item.status || "")
          .trim()
          .toLowerCase(),
      ) &&
      ![true, 1, "true", "1", "yes"].includes(
        typeof item.archived === "string"
          ? item.archived.trim().toLowerCase()
          : item.archived,
      ) &&
      ![true, 1, "true", "1", "yes"].includes(
        typeof item.hidden === "string"
          ? item.hidden.trim().toLowerCase()
          : item.hidden,
      );
    const isAvailableActiveCycle = (item) =>
      String(item.status || "")
        .trim()
        .toLowerCase() === "active" && isAvailableCycle(item);
    const latestClosed = (items) =>
      items
        .filter(
          (item) =>
            String(item.status || "")
              .trim()
              .toLowerCase() === "closed" && isAvailableCycle(item),
        )
        .sort((a, b) =>
          String(
            b.end || b.end_date || b.effective_date || b.start_date || "",
          ).localeCompare(
            String(
              a.end || a.end_date || a.effective_date || a.start_date || "",
            ),
          ),
        )[0] || null;
    const matchesRequestedLocation = cycleMatchesRequestedLocation;
    // A supplied cycle ID is authoritative. All Locations selects its own
    // Active global cycle; it is not a roll-up of the location-specific cycles.
    const typedCycles = queryCycleType
      ? cycles.filter(
          (item) =>
            cycleProcessOf(item).trim().toLowerCase() === queryCycleType,
        )
      : cycles;
    let targetCycles = [];
    if (queryCycleId) {
      const exact = cycles.find(
        (item) => item.id === queryCycleId && isAvailableCycle(item),
      );
      if (exact) targetCycles = [exact];
    } else {
      const active = typedCycles.find(
        (item) =>
          isAvailableActiveCycle(item) && matchesRequestedLocation(item),
      );
      const closed = latestClosed(typedCycles.filter(matchesRequestedLocation));
      const exact = active || closed;
      if (exact) targetCycles = [exact];
    }
    const cycle = targetCycles[0] || null;
    // A supplied cycle ID is authoritative for ordinary users, but Location HR
    // must never read another location's Eligibility List through a stale cycle selection.
    if (
      a?.role === "locationHr" &&
      cycle &&
      !cycleMatchesRequestedLocation(cycle)
    ) {
      throw new access.HttpError(
        403,
        "You can access Eligibility List only for your assigned location.",
      );
    }
    // If activation was correctly blocked, HR may still open the Eligibility
    // step from the Upcoming cycle. Surface the same payroll prerequisite
    // instead of returning an apparently empty/healthy list.
    if (!cycle) {
      const upcoming = typedCycles.find(
        (item) =>
          String(item.status || "")
            .trim()
            .toLowerCase() === "upcoming" &&
          !item.archived &&
          !item.hidden &&
          (queryCycleId
            ? item.id === queryCycleId
            : cycleMatchesRequestedLocation(item)),
      );
      if (upcoming && cycleProcessOf(upcoming) === "Annual") {
        await validatePayrollBeforeEligibility(
          tables,
          upcoming,
          cleanCriteria({}),
        );
      }
    }
    if (
      ["1", "true"].includes(
        String(query.count || "")
          .trim()
          .toLowerCase(),
      )
    ) {
      if (!targetCycles.length) {
        return sendJson(res, 200, {
          success: true,
          data: { cycleId: "", total: 0, criteriaApplied: false },
        });
      }
      const allEligibility = await getAllRows(tables.eligibility);
      const counts = await Promise.all(
        targetCycles.map(async (item) => {
          const cycleRows = allEligibility.filter(
            (row) => String(row.appraisal_cycle_id || "") === String(item.id),
          );
          return {
            cycleId: item.id,
            total: cycleRows.length,
            criteriaApplied: await eligibilityCriteriaWasApplied(
              tables,
              item.id,
              cycleRows,
            ),
          };
        }),
      );
      return sendJson(res, 200, {
        success: true,
        data: {
          cycleId: cycle ? cycle.id : "",
          total: counts.reduce((sum, item) => sum + item.total, 0),
          criteriaApplied:
            counts.length > 0 && counts.every((item) => item.criteriaApplied),
          cycles: counts,
        },
      });
    }
    if (!targetCycles.length) {
      return sendJson(res, 200, {
        success: true,
        data: [],
        meta: {
          cycleId: "",
          cycleName: "",
          message:
            "No available appraisal cycle is available for the selected location.",
        },
      });
    }
    let records = [];
    let masterRecords = [];
    let criteriaApplied = false;
    const criteriaMeta = await readEligibilityCriteriaMeta(tables, cycle).catch(
      () => ({ criteria: null }),
    );
    // Opening the Eligibility List is itself a guarded entry point: don't
    // display an empty list as if it were ready when payroll is missing.
    if (
      String(cycle.status || "").toLowerCase() === "active" &&
      cycleProcessOf(cycle) !== "Exceptional" &&
      !cycle.archived &&
      !(await eligibilityCriteriaWasApplied(
        tables,
        cycle.id,
        await getAllRows(tables.eligibility),
      ))
    ) {
      await validatePayrollBeforeEligibility(
        tables,
        cycle,
        cleanCriteria(criteriaMeta.criteria || {}),
      );
    }
    const single = await getEligibilityRows(tables, cycle, actor);
    records = single.records;
    masterRecords = single.masterRecords;
    criteriaApplied = Boolean(single.criteriaApplied);

    return sendJson(
      res,
      200,
      {
        success: true,
        data: {
          records,
          masterRecords,
          meta: {
            cycleId: cycle ? cycle.id : "",
            cycleName: cycle ? cycle.name : "",
            type: cycle ? cycleProcessOf(cycle) : "",
            total: records.length,
            criteriaApplied,
            criteria: criteriaMeta.criteria,
            criteriaHistory: criteriaMeta.criteriaHistory || [],
            cycles: targetCycles.map((item) => ({
              cycleId: item.id,
              cycleName: item.name,
              location: item.location || "",
            })),
            readOnlyAggregate: false,
          },
        },
      },
      req,
    );
  }

  if (resource === "eligibility" && req.method === "POST") {
    const body = await readBody(req);
    if (a && a.role === "locationHr") {
      const assigned = String(
        a.assignedLocation || a.scope?.location || "",
      ).trim();
      const requested = String(body.location || "").trim();
      if (
        !assigned ||
        (requested &&
          !locationAliases(requested, await getAllRows(tables.locations)).has(
            normalizedLocationValue(assigned),
          ))
      )
        throw new access.HttpError(
          403,
          "You can update Eligibility only for your assigned location.",
        );
      const cycleId = String(
        body.cycleId ||
          body.cycle_id ||
          body.appraisal_cycle_id ||
          (Array.isArray(body.records) &&
            body.records[0] &&
            (body.records[0].appraisal_cycle_id || body.records[0].cycle_id)) ||
          "",
      ).trim();
      if (!cycleId)
        throw new access.HttpError(400, "Appraisal cycle ID is required.");
      const [cycleRows, locationRows] = await Promise.all([
        getAllRows(tables.cycles),
        getAllRows(tables.locations),
      ]);
      const selectedCycle = cycleRows
        .map(normalizeCycle)
        .find((item) => item.id === cycleId);
      const assignedAliases = locationAliases(assigned, locationRows);
      const cycleAliases = selectedCycle
        ? locationAliases(selectedCycle.location || "", locationRows)
        : new Set();
      if (
        !selectedCycle ||
        ![...assignedAliases].some((alias) => cycleAliases.has(alias))
      )
        throw new access.HttpError(
          403,
          "You can update Eligibility only for a cycle in your assigned location.",
        );
      const touched = (Array.isArray(body.records) ? body.records : [body])
        .map((row) =>
          String(row?.emp_id || row?.empId || row?.employee_id || "").trim(),
        )
        .filter(Boolean);
      const outside = touched.filter((id) => !access.inScope(a, id));
      if (outside.length)
        throw new access.HttpError(
          403,
          "You cannot update employees outside your assigned location: " +
            outside.join(", ") +
            ".",
        );
    }
    // Access -> Fields -> Eligibility List: every change here changes Eligibility; a reason
    // also needs the Reason field.
    {
      const withReason = (item) =>
        Boolean(
          item &&
          (item.reason ||
            item.eligibility_reason ||
            item.eligibleReason ||
            item.eligible_reason),
        );
      const labels = ["Eligibility"];
      if (
        withReason(body) ||
        (Array.isArray(body.records) && body.records.some(withReason))
      )
        labels.push("Reason");
      access.guard(a, () => access.requireEditFields(a, "eligibility", labels));
    }
    if (
      String(body.action || "")
        .trim()
        .toLowerCase() === "reset-criteria"
    ) {
      const cycleId = String(
        body.cycleId || body.appraisal_cycle_id || "",
      ).trim();
      if (!cycleId) throw new ApiError("Appraisal cycle is required.", 400);
      const cycles = (await readTableFast(tables, "cycles")).map(normalizeCycle);
      const cycle = cycles.find((item) => item.id === cycleId);
      if (!cycle)
        throw new ApiError("The selected appraisal cycle was not found.", 404);
      if (
        String(cycle.status || "")
          .trim()
          .toLowerCase() !== "active" ||
        cycle.archived ||
        cycle.hidden
      ) {
        throw new ApiError(
          "Eligibility can be regenerated only for the Active appraisal cycle.",
          409,
        );
      }
      const eligibilityRows = await getAllRows(tables.eligibility);
      const cycleRows = eligibilityRows.filter(
        (row) => String(row.appraisal_cycle_id || "") === cycleId,
      );
      const removed = await deleteEligibilityRowsById(
        tables,
        cycleRows.map(rowId),
      );
      const auditRows = await readAuditBySource(tables, "eligibility_criteria");
      const markerRows = auditRows.filter(
        (row) =>
          String(row.source || "")
            .trim()
            .toLowerCase() === "eligibility_criteria" &&
          String(row.batch_id || "") === cycleId,
      );
      for (let index = 0; index < markerRows.length; index += 100) {
        await tables.audit.deleteRows(
          markerRows.slice(index, index + 100).map(rowId),
        );
      }
      return sendJson(res, 200, {
        success: true,
        data: { cycleId, removed, criteriaApplied: false },
      });
    }
    if (
      String(body.action || "")
        .trim()
        .toLowerCase() === "apply-criteria"
    ) {
      const result = await applyEligibilityCriteria(tables, body, actor);
      return sendJson(res, 200, { success: true, data: result });
    }
    if (Array.isArray(body.records)) {
      const result = await saveEligibilityRowsBatch(tables, body, actor);
      return sendJson(res, 200, { success: true, data: result });
    }
    const saved = await saveEligibilityRow(tables, body, actor);
    return sendJson(res, 200, { success: true, data: saved });
  }

  if (resource === "generate-sheet" && req.method === "POST") {
    const body = await readBody(req);
    const cycleId = String(body.cycleId || body.cycle_id || "").trim();
    if (!cycleId) throw new ApiError("Appraisal cycle ID is required.", 400);
    const [cycleRows, locationRows] = await Promise.all([
      getAllRows(tables.cycles),
      a?.role === "locationHr"
        ? getAllRows(tables.locations)
        : Promise.resolve([]),
    ]);
    const cycles = cycleRows.map(normalizeCycle);
    const cycle = cycles.find((item) => item.id === cycleId);
    if (!cycle)
      throw new ApiError("The selected appraisal cycle was not found.", 404);
    if (a?.role === "locationHr") {
      const assignedAliases = locationAliases(
        a.scope?.location || "",
        locationRows,
      );
      const cycleAliases = locationAliases(cycle.location || "", locationRows);
      if (![...assignedAliases].some((alias) => cycleAliases.has(alias)))
        throw new access.HttpError(
          403,
          "You can generate Appraisal Sheet only for your assigned location.",
        );
    }
    const result = await generateAppraisalSheet(
      tables,
      cycle,
      actor,
      writeDeadline,
      {
        reuseExistingCycleData: body.reuseExistingCycleData === true,
        allCycles: cycles,
      },
    );

    // Once the Exceptional Appraisal Sheet has been generated successfully,
    // initialize its dedicated employee records from this cycle's generated
    // roster. Existing Exceptional edits are never overwritten on reruns.
    if (String(cycleProcessOf(cycle)).toLowerCase() === "exceptional") {
      const [generatedRows, masterRows, existingExceptionalRows] = await Promise.all([
        getAllRows(tables.employees),
        getAllRows(tables.employeeMaster),
        getAllRows(tables.exceptionalAppraisalSheet),
      ]);
      const masterByEmpId = new Map(masterRows.map((master) => [
        String(master.emp_id || master.employee_id || "").trim().toLowerCase(),
        master,
      ]));
      const existingKeys = new Set(existingExceptionalRows
        .filter((row) => referenceId(row.appraisal_cycle_id) === String(cycle.sourceRowId || cycle.id))
        .map((row) => referenceId(row.employee_id)));
      const exceptionalColumns = await tables.exceptionalAppraisalSheet.getAllColumns();
      const exceptionalColumnNames = new Set((exceptionalColumns || [])
        .map((column) => String(column.column_name || "").trim()).filter(Boolean));
      let initialized = 0;
      for (const sheetRow of generatedRows.filter((row) => sheetBelongsToCycle(row, cycle))) {
        const empId = String(sheetRow.emp_id || sheetRow.emp_ID || sheetRow.employee_id || "").trim();
        const master = masterByEmpId.get(empId.toLowerCase());
        if (!master) continue;
        const masterId = String(master.ROWID || master.rowid || "");
        if (!masterId || existingKeys.has(masterId)) continue;
        const values = {
          appraisal_cycle_id: cycle.sourceRowId || cycle.id,
          employee_id: masterId,
          emp_id: String(master.emp_id || empId),
          employee_name: String(master.emp_name || master.employee_name || master.name || sheetRow.name || ""),
          designation: String(sheetRow.designation || master.designation || ""),
          reason: String(sheetRow.reason || ""),
          offer_ctc: sheetRow.offer_ctc === "" || sheetRow.offer_ctc == null ? null : Number(sheetRow.offer_ctc),
          hike_amount: Number(sheetRow.hike_amount || sheetRow.hikeAmount || 0),
          hike_percentage: Number(sheetRow.hike_percentage || sheetRow.hike_pct || sheetRow.hikePct || 0),
          effective_date: sheetRow.effective_date || null,
          new_base_salary: Number(sheetRow.new_base_salary || sheetRow.new_base_pay || sheetRow.newBaseSalary || sheetRow.newBasePay || 0),
          target_pb_next_year: Number(sheetRow.target_pb_next_year || sheetRow.targetPBNextYear || 0),
          new_title: String(sheetRow.new_title || sheetRow.newTitle || ""),
          appraisal_status: "Draft",
          created_by: String(actor).slice(0, 50),
          updated_by: String(actor).slice(0, 50),
        };
        const payload = Object.fromEntries(Object.entries(values)
          .filter(([key, value]) => exceptionalColumnNames.has(key) && value !== undefined && value !== null));
        await tables.exceptionalAppraisalSheet.insertRow(payload);
        existingKeys.add(masterId);
        initialized += 1;
      }
      result.exceptionalInitialized = initialized;
    }
    return sendJson(res, 200, { success: true, data: result });
  }

  if (resource === "locations" && req.method === "GET") {
    const rows = await getAllRows(tables.locations);
    let locationRows = rows;
    if (a?.role === "locationHr") {
      const assignedAliases = locationAliases(a.scope?.location || "", rows);
      locationRows = rows.filter((row) => {
        const aliases = locationAliases(
          row.location_name || row.location_code || row.ROWID || row.rowid,
          rows,
        );
        return [...assignedAliases].some((alias) => aliases.has(alias));
      });
    }
    const locations = locationRows
      .map((row) => ({
        id: String(row.ROWID || row.rowid || row.id || ""),
        location_name: String(row.location_name || "").trim(),
        location_code: String(row.location_code || "").trim(),
        address: String(row.address || "").trim(),
        currency_code: String(row.currency_code || "").trim(),
        currency_display_format:
          String(row.currency_display_format || "").trim() ||
          DEFAULT_CURRENCY_FORMAT,
        status: String(row.status || "Active").trim() || "Active",
      }))
      .filter((location) => location.location_code)
      .sort((a, b) => a.location_name.localeCompare(b.location_name));
    return sendJson(res, 200, { success: true, data: locations });
  }

  if (resource === "locations" && req.method === "POST") {
    const body = await readBody(req);
    const locationId = String(body.id || "").trim();
    const locationName = String(body.location_name || "").trim();
    const locationCode = String(body.location_code || "")
      .trim()
      .toUpperCase();
    const address = String(body.address || "").trim();
    const currencyCode = String(body.currency_code || "")
      .trim()
      .toUpperCase();
    const displayFormat =
      String(body.currency_display_format || "").trim() ||
      DEFAULT_CURRENCY_FORMAT;
    if (!CURRENCY_DISPLAY_FORMATS.includes(displayFormat)) {
      return sendJson(res, 400, {
        success: false,
        message:
          "Display Format must be one of: " +
          CURRENCY_DISPLAY_FORMATS.join(", "),
      });
    }
    if (currencyCode && !/^[A-Z]{3,10}$/.test(currencyCode)) {
      return sendJson(res, 400, {
        success: false,
        message: "Currency Type is not a valid currency code.",
      });
    }
    if (!locationName || !locationCode) {
      return sendJson(res, 400, {
        success: false,
        message: "Location Name and Location Code are required.",
      });
    }
    const rows = await getAllRows(tables.locations);
    if (a?.role === "locationHr") {
      if (!locationId)
        throw new access.HttpError(
          403,
          "Location HR can update only its assigned Location Master record.",
        );
      const existingLocation = rows.find(
        (row) => String(row.ROWID || row.rowid || row.id || "") === locationId,
      );
      const assignedAliases = locationAliases(a.scope?.location || "", rows);
      const existingAliases = existingLocation
        ? locationAliases(
            existingLocation.location_name ||
              existingLocation.location_code ||
              existingLocation.ROWID ||
              existingLocation.rowid,
            rows,
          )
        : new Set();
      if (
        !existingLocation ||
        ![...assignedAliases].some((alias) => existingAliases.has(alias))
      )
        throw new access.HttpError(
          403,
          "You can update only your assigned Location Master record.",
        );
      if (
        String(existingLocation.location_name || "")
          .trim()
          .toLowerCase() !== locationName.toLowerCase() ||
        String(existingLocation.location_code || "")
          .trim()
          .toLowerCase() !== locationCode.toLowerCase()
      )
        throw new access.HttpError(
          403,
          "Location HR cannot rename or recode its assigned location.",
        );
    }
    const duplicate = rows.find((row) => {
      const rowId = String(row.ROWID || row.rowid || row.id || "");
      if (locationId && rowId === locationId) return false;
      return (
        String(row.location_code || "")
          .trim()
          .toLowerCase() === locationCode.toLowerCase() ||
        String(row.location_name || "")
          .trim()
          .toLowerCase() === locationName.toLowerCase()
      );
    });
    if (duplicate)
      return sendJson(res, 409, {
        success: false,
        message: "A location with this name or code already exists.",
      });
    const status =
      String(body.status || "Active")
        .trim()
        .toLowerCase() === "inactive"
        ? "Inactive"
        : "Active";
    const payload = {
      location_name: locationName,
      location_code: locationCode,
      address,
      currency_code: currencyCode,
      currency_display_format: displayFormat,
      status,
    };
    {
      // Access -> Fields -> Location Master: only changed fields need Edit.
      const labels = {
        location_name: "Location Name",
        location_code: "Location Code",
        address: "Address",
        currency_code: "Currency Code",
        currency_display_format: "Display Format",
        status: "Status",
      };
      const prior = locationId
        ? rows.find(
            (row) =>
              String(row.ROWID || row.rowid || row.id || "") === locationId,
          )
        : null;
      const changed = Object.keys(labels)
        .filter((key) =>
          prior
            ? String(prior[key] ?? "").trim() !==
                String(payload[key] ?? "").trim() &&
              // A row saved before the Display Format column existed counts as "Default", not as a change.
              !(
                key === "currency_display_format" &&
                !String(prior[key] ?? "").trim() &&
                payload[key] === DEFAULT_CURRENCY_FORMAT
              )
            : String(payload[key] ?? "").trim() !== "",
        )
        .map((key) => labels[key]);
      access.guard(a, () =>
        access.requireEditFields(a, "locationMaster", changed),
      );
    }
    if (locationId) {
      const existing = rows.find(
        (row) => String(row.ROWID || row.rowid || row.id || "") === locationId,
      );
      if (!existing)
        return sendJson(res, 404, {
          success: false,
          message: "Location not found.",
        });
      await tables.locations.updateRow({ ROWID: locationId, ...payload });
      return sendJson(res, 200, {
        success: true,
        data: { id: locationId, ...payload },
      });
    }
    const inserted = await tables.locations.insertRow(payload);
    return sendJson(res, 201, {
      success: true,
      data: {
        id: String(inserted?.ROWID || inserted?.rowid || inserted?.id || ""),
        ...payload,
      },
    });
  }

  if (resource === "feedback" && req.method === "GET") {
    const teamScoped = Boolean(a && a.scope && !a.scope.all);
    // A team-scoped login only needs its own team's rows: read just those
    // (a few small queries) instead of the whole Feedback_And_Rating and
    // Employee_Master tables. Any problem falls back to the full read below;
    // the team filter that follows is applied either way.
    let data = null;
    if (teamScoped) {
      data = await getScopedFeedbackData(tables, query, a.scope).catch(
        (error) => {
          console.warn(
            "[payrollcycleapi] scoped feedback read failed; using the full read:",
            (error && error.message) || error,
          );
          return null;
        },
      );
    }
    if (!data)
      data = await getFeedbackData(
        tables,
        query,
        Boolean(a && a.scope && a.scope.all),
      );
    // HR (scope.all) gets everything. Any other login (Tech ED / Comp Manager) only
    // gets the feedback of the employees in their own team, and no upload-batch
    // history (that belongs to the HR-only Feedback & Rating Master screen).
    if (a && a.scope && !a.scope.all) {
      let visibleCycles = data.cycles;
      let visibleFeedbackRows = data.rows.filter((row) =>
        access.inScope(a, row.id),
      );
      if (a.role === "locationHr") {
        const locationRows = await getAllRows(tables.locations);
        const assignedAliases = locationAliases(
          a.scope?.location || "",
          locationRows,
        );
        const matchesLocation = (cycle) => {
          const location = String(cycle?.location || "").trim();
          if (
            !location ||
            ["all", "all locations"].includes(location.toLowerCase())
          )
            return true;
          const aliases = locationAliases(location, locationRows);
          return [...assignedAliases].some((alias) => aliases.has(alias));
        };
        const cycleById = new Map(
          (data.cycles || []).map((cycle) => [
            String(cycle.id || cycle.cycleId || ""),
            cycle,
          ]),
        );
        const cycleByName = new Map(
          (data.cycles || []).map((cycle) => [
            String(cycle.name || cycle.cycleName || "")
              .trim()
              .toLowerCase(),
            cycle,
          ]),
        );
        visibleCycles = (data.cycles || []).filter((cycle) => {
          const location = String(cycle?.location || "").trim();
          return (
            location &&
            !["all", "all locations"].includes(location.toLowerCase()) &&
            matchesLocation(cycle)
          );
        });
        visibleFeedbackRows = visibleFeedbackRows.filter((row) => {
          const ref = String(
            row.cid ||
              row.cycleId ||
              row.appraisal_cycle_id ||
              row.appraisal_cycle_name ||
              row.cycle ||
              "",
          ).trim();
          const cycle =
            cycleById.get(ref) || cycleByName.get(ref.toLowerCase());
          return Boolean(cycle && matchesLocation(cycle));
        });
      }
      return sendJson(
        res,
        200,
        {
          success: true,
          data: {
            cycles: visibleCycles,
            rows: visibleFeedbackRows,
            batches: [],
          },
        },
        req,
      );
    }
    return sendJson(res, 200, { success: true, data }, req);
  }

  if (resource === "audit" && req.method === "GET") {
    // Historical Import keeps its undo data in the audit table; it is internal.
    const [allAuditRows, cycleRowsForAudit] = await Promise.all([
      readTableFast(tables, "audit"),
      readTableFast(tables, "cycles"),
    ]);
    const auditRows = allAuditRows.filter(
      (row) =>
        row.source !== "historical_import_undo" &&
        row.source !== SHEET_ARCHIVE_SOURCE,
    );
    const cycles = cycleRowsForAudit.map(normalizeCycle);
    const cycleById = new Map(cycles.map((cycle) => [cycle.id, cycle]));
    const locationRowsForAudit =
      a?.role === "locationHr" ? await getAllRows(tables.locations) : [];
    const assignedAliasesForAudit =
      a?.role === "locationHr"
        ? locationAliases(a.scope?.location || "", locationRowsForAudit)
        : new Set();
    const scopedAuditRows =
      a?.role === "locationHr"
        ? auditRows.filter((row) => {
            if (row.source === "cycle") {
              const cycle = cycleById.get(String(row.batch_id || ""));
              if (!cycle) return false;
              const cycleAliases = locationAliases(
                cycle.location || "",
                locationRowsForAudit,
              );
              return [...assignedAliasesForAudit].some((alias) =>
                cycleAliases.has(alias),
              );
            }
            return Boolean(row.emp_id && access.inScope(a, row.emp_id));
          })
        : auditRows;
    const entries = scopedAuditRows
      .map((row) => {
        const details = auditDetails(row);
        const cycle = cycleById.get(String(row.batch_id || ""));
        return {
          id: rowId(row),
          cycleId: row.source === "cycle" ? String(row.batch_id || "") : "",
          time: row.changed_at || row.CREATEDTIME || "",
          user: row.changed_by || "",
          empId: row.emp_id || "",
          empName: row.employee_name || "",
          cycle: details.cycleName || cycle?.name || row.appraisal_year || "",
          field: details.action || row.field_name || "",
          oldVal: row.old_value || "",
          newVal: row.new_value || "",
          details: details.message || details.details || "",
          remarks:
            typeof details.newRemarks === "string" ? details.newRemarks : "",
          source: row.source || "",
          batchId: row.batch_id || "",
          kind: details.kind || "payroll",
        };
      })
      .sort((a, b) => String(b.time).localeCompare(String(a.time)));
    return sendJson(res, 200, { success: true, data: entries }, req);
  }

  if (resource === "history" && req.method === "GET") {
    const auditRows = await getAllRows(tables.audit);
    const batchRowsForScope =
      a?.role === "locationHr" ? await getAllRows(tables.payroll) : [];
    const batches = auditRows
      .filter((row) => {
        if (row.source !== "payroll_upload") return false;
        if (a?.role !== "locationHr") return true;
        const ownedRows = batchRowsForScope.filter(
          (payrollRow) =>
            String(payrollRow.source_batch || "") ===
            String(row.batch_id || ""),
        );
        return (
          ownedRows.length > 0 &&
          ownedRows.every((payrollRow) =>
            access.inScope(
              a,
              payrollRow.emp_id ||
                payrollRow.employee_id ||
                payrollRow.ROWID ||
                payrollRow.rowid,
            ),
          )
        );
      })
      .map((row) => {
        const details = auditDetails(row);
        return {
          batchId: row.batch_id || "",
          file: details.fileName || "",
          uploaded: row.changed_at || row.CREATEDTIME || "",
          succeeded: Number(details.succeeded) || 0,
          failed: Number(details.failed) || 0,
          updated:
            details.updated == null || !Number.isFinite(Number(details.updated))
              ? null
              : Number(details.updated),
          cycle: details.cycleName || "",
        };
      })
      .sort((a, b) => String(b.uploaded).localeCompare(String(a.uploaded)))
      // A large file is committed in parts under one batch ID, each with its
      // own audit entry: show it as one upload with the counts added up.
      .reduce((list, entry) => {
        const same =
          entry.batchId && list.find((item) => item.batchId === entry.batchId);
        if (!same) return [...list, entry];
        same.succeeded += entry.succeeded;
        same.failed += entry.failed;
        if (same.updated !== null || entry.updated !== null)
          same.updated = (same.updated || 0) + (entry.updated || 0);
        return list;
      }, []);
    const undoneBatchIds = new Set(
      auditRows
        .filter((row) => row.source === "payroll_undo")
        .map((row) => String(row.batch_id || "")),
    );
    batches.forEach((batch) => {
      batch.undone = undoneBatchIds.has(batch.batchId);
      batch.undoable =
        batch.succeeded > 0 && batch.updated === 0 && !batch.undone;
    });
    return sendJson(res, 200, { success: true, data: batches });
  }

  if (resource === "payroll" && req.method === "GET") {
    const [rows, cycles, masterRows, locationRows] = await Promise.all([
      readTableFast(tables, "payroll"),
      readTableFast(tables, "cycles"),
      readTableFast(tables, "employeeMaster"),
      getAllRows(tables.locations),
    ]);

    const normalizedCycles = cycles.map((row) => normalizeCycle(row));
    const cycleByName = new Map(
      normalizedCycles
        .filter((cycle) => cycle.name)
        .map((cycle) => [cycle.name.trim().toLowerCase(), cycle]),
    );
    const cycleById = new Map(
      normalizedCycles
        .filter((cycle) => cycle.id)
        .map((cycle) => [String(cycle.id).trim(), cycle]),
    );
    const employeeById = new Map();
    masterRows.forEach((row) => {
      const businessEmpId = String(row.emp_id || "")
        .trim()
        .toLowerCase();
      const masterRowId = String(row.ROWID ?? row.rowid ?? "")
        .trim()
        .toLowerCase();
      if (businessEmpId) employeeById.set(businessEmpId, row);
      if (masterRowId) employeeById.set(masterRowId, row);
    });
    const assignedEmpIds = techEdUser
      ? new Set(
          masterRows
            .filter((employee) =>
              employeeBelongsToCurrentUser(employee, identity.user),
            )
            .map((employee) =>
              String(employee.emp_id || "")
                .trim()
                .toLowerCase(),
            )
            .filter(Boolean),
        )
      : null;

    const visibleRows =
      enforced || a?.role === "locationHr"
        ? rows.filter((row) => {
            if (a?.role !== "locationHr" && !access.inScope(a, row))
              return false;
            if (a?.role !== "locationHr") return true;
            // Always scope by the employee's Employee_Master location. Cycle
            // location alone is insufficient because All Locations cycles contain
            // employees from every country.
            const employeeRefs = lookupReferenceValues(row.emp_id);
            const employee = employeeRefs
              .map((ref) => employeeById.get(ref.toLowerCase()))
              .find(Boolean);
            if (!employee) return false;
            const assignedAliases = locationAliases(
              a.scope?.location || "",
              locationRows,
            );
            const employeeAliases = locationAliases(
              rawEmployeeLocation(employee),
              locationRows,
            );
            return [...assignedAliases].some((alias) =>
              employeeAliases.has(alias),
            );
          })
        : assignedEmpIds
          ? rows.filter((row) =>
              assignedEmpIds.has(
                String(row.emp_id || "")
                  .trim()
                  .toLowerCase(),
              ),
            )
          : rows;

    return sendJson(
      res,
      200,
      {
        success: true,
        data: visibleRows.map((row) => {
          const mapped = mapPayroll(
            row,
            cycleByName,
            cycleById,
            employeeById,
            locationRows,
          );
          return enforced ? stripHiddenPayrollFields(a, mapped) : mapped;
        }),
      },
      req,
    );
  }

  if (resource === "validate" && req.method === "POST") {
    const body = await readBody(req);
    if (a?.role === "locationHr") {
      const assigned = String(a.scope?.location || "").trim();
      if (
        body.location &&
        String(body.location).trim().toLowerCase() !== assigned.toLowerCase()
      )
        throw new access.HttpError(
          403,
          "You can upload payroll only for your assigned location.",
        );
      body.location = assigned;
    }
    // The table rows validateUpload passes on to commit are not sent back.
    const {
      masterRows: _masterRows,
      payrollRows: _payrollRows,
      ...result
    } = await validateUpload(tables, body, a);
    return sendJson(res, 200, { success: true, data: result });
  }

  if (resource === "commit" && req.method === "POST") {
    const body = await readBody(req);
    if (a?.role === "locationHr") {
      const assigned = String(a.scope?.location || "").trim();
      if (
        body.location &&
        String(body.location).trim().toLowerCase() !== assigned.toLowerCase()
      )
        throw new access.HttpError(
          403,
          "You can upload payroll only for your assigned location.",
        );
      body.location = assigned;
    }
    const result = await validateUpload(tables, body, a);
    const batchId = String(body.batchId || "").trim();
    // Commit is intentionally retry-safe. If the browser retries the same batch
    // after a timeout, update/insert the same Employee + Cycle rows instead of
    // returning 409 and making a successful upload look like it did nothing.
    const valid = result.rows.filter((row) => row.ok);
    const masterRows = result.masterRows;
    const masterByEmpId = new Map(
      masterRows.map((row) => [
        String(row.emp_id || "")
          .trim()
          .toLowerCase(),
        row,
      ]),
    );
    const masterByRowId = new Map(
      masterRows.map((row) => [
        String(row.ROWID ?? row.rowid ?? "").trim(),
        row,
      ]),
    );
    const cycleIdByName = new Map(
      result.rows.map((item) => [
        String(item.cycleName || "")
          .trim()
          .toLowerCase(),
        String(item.cycleId || "").trim(),
      ]),
    );
    const referenceValue = (value) => {
      if (value && typeof value === "object") {
        return String(
          value.ROWID ??
            value.rowid ??
            value.id ??
            value.ID ??
            value.value ??
            value.emp_id ??
            value.employee_id ??
            value.cycle_name ??
            value.appraisal_cycle_name ??
            "",
        ).trim();
      }
      return String(value ?? "").trim();
    };
    const canonicalEmployeeRef = (value) => {
      const raw = referenceValue(value);
      const master =
        masterByRowId.get(raw) || masterByEmpId.get(raw.toLowerCase());
      return master ? String(master.ROWID ?? master.rowid ?? "").trim() : raw;
    };
    const canonicalCycleRef = (value) => {
      const raw = referenceValue(value);
      return cycleIdByName.get(raw.toLowerCase()) || raw;
    };
    const existingByKey = new Map(
      result.payrollRows.map((row) => [
        `${canonicalEmployeeRef(row.emp_id)}|${canonicalCycleRef(row.appraisal_cycle_name)}`,
        row,
      ]),
    );

    const inserts = [];
    const updates = [];
    for (const item of valid) {
      const payrollRow = item.payrollRow;
      const master =
        masterByEmpId.get(
          String(item.empId || payrollRow.emp_id || "")
            .trim()
            .toLowerCase(),
        ) || masterByRowId.get(String(payrollRow.emp_id).trim());
      if (!master)
        throw new ApiError(
          `Employee ${item.empId || payrollRow.emp_id} was removed during validation. Re-validate the file.`,
          409,
        );
      const masterRowId = String(master.ROWID ?? master.rowid ?? "").trim();
      const cycleRowId = String(payrollRow.appraisal_cycle_name ?? "").trim();
      const existing = existingByKey.get(`${masterRowId}|${cycleRowId}`);
      if (existing)
        updates.push({ item, row: { ROWID: rowId(existing), ...payrollRow } });
      else inserts.push({ item, row: payrollRow });
    }

    let succeeded = 0;
    let inserted = 0;
    let updated = 0;
    let notSaved = 0;
    for (const [list, kind] of [
      [updates, "update"],
      [inserts, "insert"],
    ]) {
      const outcomes = await writeRowsInBatches(
        tables.payroll,
        list.map((entry) => entry.row),
        kind,
        writeDeadline,
      );
      outcomes.forEach((outcome, index) => {
        const { item } = list[index];
        if (outcome.ok) {
          succeeded += 1;
          if (kind === "insert") inserted += 1;
          else updated += 1;
          return;
        }
        if (outcome.skipped) notSaved += 1;
        item.ok = false;
        item.reason = outcome.skipped
          ? NOT_SAVED_TIME_LIMIT
          : outcome.error?.message || "Payroll row could not be saved.";
        item.badFields = [];
      });
    }

    await writeAudit(tables.audit, {
      actor,
      source: "payroll_upload",
      batchId,
      cycle: result.cycle,
      action: "Payroll upload",
      details: {
        kind: "upload",
        action: "Payroll upload",
        message: "Payroll file upload committed.",
        fileName: String(body.fileName || ""),
        cycleName: result.cycle.name,
        succeeded,
        inserted,
        updated,
        failed: result.rows.filter((row) => !row.ok).length,
      },
    });
    return sendJson(res, 200, {
      success: true,
      data: {
        succeeded,
        failed: result.rows.filter((row) => !row.ok).length,
        notSaved,
        total: result.rows.length,
        batchId: body.batchId,
        rows: result.rows,
      },
    });
  }

  if (resource === "import" && req.method === "POST") {
    const body = await readBody(req);
    if (a?.role === "locationHr") body.location = a.scope?.location || "";
    const result = await importRows(tables, body, actor, writeDeadline, a);
    return sendJson(res, 200, { success: true, data: result });
  }

  if (resource === "undo" && req.method === "POST") {
    const body = await readBody(req);
    const batchId = String(body.batchId || "").trim();
    if (!batchId || batchId.length > 80) {
      throw new ApiError("A valid upload batch ID is required.");
    }
    const auditRows = await getAllRows(tables.audit);
    const upload = auditRows.find(
      (row) =>
        row.source === "payroll_upload" &&
        String(row.batch_id || "") === batchId,
    );
    if (!upload) throw new ApiError("Upload batch not found.", 404);
    if (
      auditRows.some(
        (row) =>
          row.source === "payroll_undo" &&
          String(row.batch_id || "") === batchId,
      )
    ) {
      throw new ApiError("This upload batch has already been undone.", 409);
    }

    const details = auditDetails(upload);
    const succeeded = Number(details.succeeded) || 0;
    if (succeeded === 0 || Number(details.updated) !== 0) {
      throw new ApiError(
        "Only batches that inserted new payroll records can be undone. Batches that updated existing records are not reversible.",
        409,
      );
    }
    const batchRows = (await getAllRows(tables.payroll)).filter(
      (row) => String(row.source_batch || "") === batchId,
    );
    if (a?.role === "locationHr") {
      const outside = batchRows.filter(
        (row) =>
          !access.inScope(
            a,
            row.emp_id || row.employee_id || row.ROWID || row.rowid,
          ),
      );
      if (outside.length)
        throw new access.HttpError(
          403,
          "You can undo only payroll batches for employees in your assigned location.",
        );
    }
    if (batchRows.length !== succeeded) {
      throw new ApiError(
        "The batch no longer owns all of its inserted payroll rows, so it cannot be safely undone.",
        409,
      );
    }
    for (let index = 0; index < batchRows.length; index += 200) {
      await tables.payroll.deleteRows(
        batchRows.slice(index, index + 200).map(rowId),
      );
    }
    await writeAudit(tables.audit, {
      actor,
      source: "payroll_undo",
      batchId,
      cycle: { id: batchId, name: details.cycleName || "" },
      action: "Payroll undo",
      details: {
        kind: "undo",
        action: "Payroll undo",
        message: `Undo removed ${batchRows.length} payroll rows.`,
        batchId,
        deleted: batchRows.length,
      },
    });
    return sendJson(res, 200, {
      success: true,
      data: { batchId, deleted: batchRows.length },
    });
  }

  if (resource.startsWith("cycles/") && req.method === "POST") {
    if (
      !enforced &&
      !isHR(identity.user) &&
      roleName(identity.user) !== "location hr"
    ) {
      return sendJson(res, 403, {
        success: false,
        message: "HR role is required to administer appraisal cycles.",
      });
    }
    const [, action, id] = resource.split("/");
    const body = await readBody(req);
    const cycleRows = await readTableFast(tables, "cycles");
    const cycles = cycleRows.map(normalizeCycle);
    const existing = cycles.find((cycle) => cycle.id === id);
    if (a?.role === "locationHr") {
      const assigned = String(a.scope?.location || "").trim();
      if (!assigned)
        throw new access.HttpError(
          403,
          "No location is assigned to your Location HR account.",
        );
      const locationRows = await getAllRows(tables.locations);
      const assignedAliases = locationAliases(assigned, locationRows);
      const sameAssignedLocation = (raw) => {
        const candidateAliases = locationAliases(raw || "", locationRows);
        return (
          Boolean(raw) &&
          [...assignedAliases].some((alias) => candidateAliases.has(alias))
        );
      };
      const actionName = resource.split("/")[1] || "";
      if (actionName === "create") {
        if (body.location && !sameAssignedLocation(body.location))
          throw new access.HttpError(
            403,
            "Location HR can create cycles only for the assigned location.",
          );
        body.location = assigned;
      } else {
        if (!existing || !sameAssignedLocation(existing.location))
          throw new access.HttpError(
            403,
            "You can manage cycles only in your assigned location.",
          );
        if (body.location && !sameAssignedLocation(body.location))
          throw new access.HttpError(
            403,
            "A Location HR cycle cannot be moved outside the assigned location.",
          );
      }
    }
    const validDate = (value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    };
    const now = nowLocal();
    const columns = await cycleColumns(tables.cycles);

    // The location the cycle is for: "All", or a Location Master location
    // (matched by name or code, saved as its name). Undefined = not sent.
    let requestedLocation;
    let locationError = "";
    if (body.location !== undefined) {
      const raw = String(body.location ?? "").trim();
      if (!raw) {
        locationError = "Select the location this appraisal cycle is for.";
      } else if (["all", "all locations"].includes(raw.toLowerCase())) {
        requestedLocation = ALL_LOCATIONS;
      } else {
        const locationRows = await getAllRows(tables.locations);
        const match = locationRows.find(
          (row) =>
            String(row.location_name || "")
              .trim()
              .toLowerCase() === raw.toLowerCase() ||
            String(row.location_code || "")
              .trim()
              .toLowerCase() === raw.toLowerCase(),
        );
        if (!match)
          locationError = `"${raw}" is not a location in Location Master.`;
        else if (
          String(match.status || "Active")
            .trim()
            .toLowerCase() === "inactive"
        )
          locationError = `${String(match.location_name).trim()} is inactive in Location Master.`;
        else requestedLocation = String(match.location_name || "").trim();
      }
    }
    if (
      body.location !== undefined &&
      !locationError &&
      !columns.has("location")
    ) {
      locationError =
        "Appraisal_Cycle_Master has no location column yet, so the location cannot be saved.";
    }

    // Cycle fields from the screen. Cycles on "No process" need only the
    // effective date; the others need start < end (effective defaults to start).
    const readCycleFields = (fallback = {}) => {
      const name = String(body.name ?? fallback.name ?? "").trim();
      const type = String(
        body.type ?? (fallback.type || cycleTypeOf(name)),
      ).trim();
      const process = String(
        body.process ??
          (fallback.process || DEFAULT_CYCLE_PROCESS[type] || "Annual"),
      ).trim();
      const start = String(body.start ?? fallback.start ?? "").trim();
      const end = String(body.end ?? fallback.end ?? "").trim();
      const effective = String(
        body.effective ?? (fallback.effective || start),
      ).trim();
      let error = "";
      if (!name || name.length > 100)
        error = "Provide a cycle name (up to 100 characters).";
      else if (!CYCLE_TYPES.includes(type))
        error = `Cycle type must be one of: ${CYCLE_TYPES.join(", ")}.`;
      else if (!CYCLE_PROCESSES.includes(process))
        error = "Process must be Annual, Exceptional or None.";
      else if (process === "None") {
        if (!validDate(effective))
          error = "The effective date is required (YYYY-MM-DD).";
        else if (
          (start || end) &&
          !(validDate(start) && validDate(end) && end > start)
        )
          error =
            "If you give start and close dates, both must be valid and close must be after start.";
      } else if (!(validDate(start) && validDate(end) && end > start))
        error =
          "Provide valid start and close dates; close must be after start.";
      else if (effective && !validDate(effective))
        error = "The effective date must be a valid date (YYYY-MM-DD).";
      if (!error && locationError) error = locationError;
      const location =
        requestedLocation !== undefined
          ? requestedLocation
          : fallback.location || ALL_LOCATIONS;
      return {
        name,
        type,
        process,
        start: start || null,
        end: end || null,
        effective: effective || start,
        location,
        error,
      };
    };
    const optionalValues = (fields) => ({
      cycle_type: fields.type,
      process: fields.process,
      effective_date: fields.effective || null,
      location: fields.location,
    });
    // Until effective_date exists, a "No process" cycle keeps its effective
    // date in start_date (the screen shows start as the effective date).
    const storedStart = (fields) =>
      fields.start ||
      (!columns.has("effective_date") && fields.process === "None"
        ? fields.effective
        : null);
    const appendRemark = (current, entry) =>
      current ? `${current} | ${entry}` : entry;
    // Active cycles are independent by location. "All" (Global) is its
    // own cycle scope; it does not block a country-specific cycle.
    const otherActiveCycle = (id) => {
      const target = cycles.find((cycle) => cycle.id === id);
      if (!target) return null;
      const targetLocation = cycleLocationKey(target);
      return cycles.find((cycle) => {
        if (cycle.status !== "Active" || cycle.id === id || cycle.archived) {
          return false;
        }
        // Cycles of different types (Annual, Exceptional ...) in one location
        // may be Active together; only the same type clashes.
        if (
          (cycle.type || cycleTypeOf(cycle.name)) !==
          (target.type || cycleTypeOf(target.name))
        ) {
          return false;
        }
        const otherLocation = cycleLocationKey(cycle);
        // The existing org-wide cycle is the source/configuration cycle for
        // its location children. Permit that parent and its matching location
        // cycles to remain Active together; unrelated global cycles still
        // block activation, and two cycles for the same location still clash.
        if (!targetLocation || !otherLocation) {
          const sameSourceCycle =
            cycleNameWithoutLocation(target.name).trim().toLowerCase() ===
              cycleNameWithoutLocation(cycle.name).trim().toLowerCase() &&
            cycleYear(target) === cycleYear(cycle) &&
            cycleTypeOf(target.name) === cycleTypeOf(cycle.name);
          return !sameSourceCycle;
        }
        return otherLocation === targetLocation;
      });
    };

    // Access -> Fields -> Appraisal Cycle Master: create / update need Edit on the fields they set
    // (an update only on the ones that changed).
    if (action === "create" || action === "update") {
      const sent = readCycleFields(existing || {});
      const labelled = [
        ["Cycle Name", sent.name, existing && existing.name],
        ["Cycle Type", sent.type, existing && existing.type],
        ["Process", sent.process, existing && existing.process],
        ["Start Date", sent.start, existing && existing.start],
        ["Close Date", sent.end, existing && existing.end],
        ["Effective Date", sent.effective, existing && existing.effective],
      ];
      const changed = labelled
        .filter(([, now, before]) =>
          existing
            ? String(now ?? "") !== String(before ?? "")
            : String(now ?? "") !== "",
        )
        .map(([label]) => label);
      if (
        body.remarks !== undefined &&
        String(body.remarks || "").trim() !== ""
      )
        changed.push("Remarks");
      access.guard(a, () =>
        access.requireEditFields(a, "cycleMaster", changed),
      );
    }

    if (action === "create") {
      // The screen always sends a location; older callers that do not are All Locations.
      const fields = readCycleFields();
      const remarks = String(body.remarks || "").trim();
      if (fields.error || remarks.length > 10000) {
        return sendJson(res, 400, {
          success: false,
          message: fields.error || "Remarks cannot exceed 10,000 characters.",
        });
      }
      // cycle_name is unique in the Data Store, cancelled cycles included.
      const same = cycles.find(
        (cycle) => cycle.name.toLowerCase() === fields.name.toLowerCase(),
      );
      if (same) {
        return sendJson(res, 409, {
          success: false,
          message:
            same.status === "Cancelled"
              ? `"${same.name}" was used by a cancelled cycle. Choose another name.`
              : "An appraisal cycle with that name already exists.",
        });
      }
      // A past cycle holds previous-year data loaded through Historical Import.
      // It is saved directly as Closed and archived: no process step runs and
      // it never becomes the Active cycle.
      const past = body.past === true;
      if (past) {
        const lastDay = fields.end || fields.effective || fields.start;
        if (!lastDay || lastDay >= todayLocal()) {
          return sendJson(res, 400, {
            success: false,
            message: "A past cycle must have ended before today.",
          });
        }
      }
      // Enforce one unarchived Annual-process cycle per location on the API.
      // A Closed cycle continues to block until archived. Cancelled cycles are
      // terminal and cannot be archived, so they do not block future cycles.
      if (!past && fields.process === "Annual") {
        const targetLocation = cycleLocationKey(fields);
        const targetCore = cycleNameWithoutLocation(fields.name)
          .trim()
          .toLowerCase();
        const targetYear = cycleYear({ name: fields.name });
        const targetType = cycleTypeOf(fields.name);
        const blocking = cycles.find((cycle) => {
          if (
            cycle.archived ||
            ["Cancelled", "Deleted"].includes(String(cycle.status || ""))
          )
            return false;
          if (cycleProcessOf(cycle) !== "Annual") return false;
          const otherLocation = cycleLocationKey(cycle);
          const sameScope =
            !targetLocation ||
            !otherLocation ||
            targetLocation === otherLocation;
          if (!sameScope) return false;
          // Keep the existing All Locations parent + matching location-cycle
          // pairing valid when both represent the same process/year.
          const sameSourceCycle =
            targetCore ===
              cycleNameWithoutLocation(cycle.name).trim().toLowerCase() &&
            targetYear === cycleYear(cycle) &&
            targetType === cycleTypeOf(cycle.name);
          if (!targetLocation || !otherLocation) return !sameSourceCycle;
          return true;
        });
        if (blocking) {
          return sendJson(res, 409, {
            success: false,
            message: `Archive "${blocking.name}" before creating another Annual-process cycle for ${fields.location === ALL_LOCATIONS ? "this location" : fields.location}.`,
          });
        }
      }
      const pastNote = "Past cycle (history import only)";
      const row = withOptionalColumns(
        columns,
        {
          cycle_name: fields.name,
          start_date: storedStart(fields),
          end_date: fields.end,
          status: past ? "Closed" : "Upcoming",
          remarks: past
            ? remarks
              ? `${pastNote} | ${remarks}`
              : pastNote
            : remarks,
          changed_by: actor,
          changed_at: now,
          archived: past,
        },
        optionalValues(fields),
      );
      const created = await tables.cycles.insertRow(row);
      const cycle = normalizeCycle({ ...row, ...created });
      const message = past
        ? `Past cycle created as Closed and archived (${fields.type}) for Historical Import.`
        : `Cycle created as Upcoming (${fields.type}, ${fields.process === "None" ? "no process" : fields.process + " process"}, ${fields.location === ALL_LOCATIONS ? "all locations" : fields.location}).`;
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle,
        action: past ? "Created past cycle" : "Created cycle",
        details: {
          kind: "cycle",
          action: past ? "Created past cycle" : "Created cycle",
          message,
          cycleName: cycle.name,
          newRemarks: cycle.remarks,
        },
      });
      return sendJson(res, 201, { success: true, data: cycle });
    }

    if (!existing || !id)
      return sendJson(res, 404, {
        success: false,
        message: "Appraisal cycle not found.",
      });
    if (existing.status === "Cancelled" && action !== "remarks") {
      return sendJson(res, 409, {
        success: false,
        message: "This cycle was cancelled and can no longer be changed.",
      });
    }

    if (action === "update") {
      if (existing.archived)
        return sendJson(res, 409, {
          success: false,
          message: "Archived cycles are read-only.",
        });
      const fields = readCycleFields({
        ...existing,
        type: existing.type || cycleTypeOf(existing.name),
        process: cycleProcessOf(existing),
      });
      if (fields.error)
        return sendJson(res, 400, { success: false, message: fields.error });
      if (
        cycles.some(
          (cycle) =>
            cycle.id !== id &&
            cycle.name.toLowerCase() === fields.name.toLowerCase(),
        )
      ) {
        return sendJson(res, 409, {
          success: false,
          message: "An appraisal cycle with that name already exists.",
        });
      }
      // The process is fixed once the cycle has been activated.
      if (
        existing.status !== "Upcoming" &&
        fields.process !== cycleProcessOf(existing)
      ) {
        return sendJson(res, 409, {
          success: false,
          message:
            "The process can only be changed while the cycle is Upcoming.",
        });
      }
      // The location decides who is on the cycle's Eligibility List, so it is
      // fixed once the cycle has been activated.
      if (
        existing.status !== "Upcoming" &&
        cycleLocationKey(fields) !== cycleLocationKey(existing)
      ) {
        return sendJson(res, 409, {
          success: false,
          message:
            "The location can only be changed while the cycle is Upcoming.",
        });
      }
      const row = withOptionalColumns(
        columns,
        {
          ROWID: id,
          cycle_name: fields.name,
          start_date: storedStart(fields),
          end_date: fields.end,
          changed_by: actor,
          changed_at: now,
        },
        optionalValues(fields),
      );
      await tables.cycles.updateRow(row);
      const updated = {
        ...existing,
        name: fields.name,
        start: storedStart(fields) || "",
        end: fields.end || "",
        changedBy: actor,
        changedAt: now,
      };
      if (columns.has("cycle_type")) updated.type = fields.type;
      if (columns.has("process")) updated.process = fields.process;
      if (columns.has("effective_date"))
        updated.effective = fields.effective || "";
      if (columns.has("location")) updated.location = fields.location;
      const before = {
        name: existing.name,
        type: existing.type,
        process: existing.process,
        effective: existing.effective,
        start: existing.start,
        end: existing.end,
        location: existing.location,
      };
      const after = {
        name: updated.name,
        type: updated.type,
        process: updated.process,
        effective: updated.effective,
        start: updated.start,
        end: updated.end,
        location: updated.location,
      };
      const changed = Object.keys(before).filter(
        (key) => String(before[key] || "") !== String(after[key] || ""),
      );
      const describe = (v) =>
        changed.map((key) => `${key} ${v[key] || "—"}`).join(", ");
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: updated,
        action: "Cycle edited",
        oldValue: describe(before),
        newValue: describe(after),
        details: {
          kind: "cycle",
          action: "Cycle edited",
          message: changed.length
            ? `Changed: ${changed.map((key) => `${key} ${before[key] || "—"} → ${after[key] || "—"}`).join("; ")}.`
            : "No values changed.",
          cycleName: updated.name,
          before,
          after,
        },
      });
      return sendJson(res, 200, { success: true, data: updated });
    }

    if (action === "remarks") {
      // Remarks are a running log: a new remark is added, nothing is overwritten.
      const remark = String(body.remark ?? body.remarks ?? "").trim();
      if (!remark)
        return sendJson(res, 400, {
          success: false,
          message: "Enter a remark.",
        });
      const remarks = appendRemark(existing.remarks, remark);
      if (remarks.length > 10000)
        return sendJson(res, 400, {
          success: false,
          message: "Remarks exceed 10,000 characters.",
        });
      await tables.cycles.updateRow({
        ROWID: id,
        remarks,
        changed_by: actor,
        changed_at: now,
      });
      const updated = {
        ...existing,
        remarks,
        changedBy: actor,
        changedAt: now,
      };
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: updated,
        action: "Remarks changed",
        details: {
          kind: "cycle",
          action: "Remarks changed",
          message: "Remark added.",
          cycleName: updated.name,
          newRemarks: remark,
        },
      });
      return sendJson(res, 200, { success: true, data: updated });
    }

    if (action === "status") {
      const status = String(body.status || "");
      const remark = String(body.remark || "").trim();
      if (!["Upcoming", "Active", "Closed"].includes(status))
        return sendJson(res, 400, {
          success: false,
          message: "Status must be Upcoming, Active, or Closed.",
        });
      if (existing.archived)
        return sendJson(res, 409, {
          success: false,
          message: "Archived cycles are read-only. Unarchive the cycle first.",
        });
      if (!(CYCLE_MOVES[existing.status] || []).includes(status)) {
        return sendJson(res, 409, {
          success: false,
          message: `A cycle cannot move from ${existing.status} to ${status}.`,
        });
      }
      if (status === "Active" && cycleProcessOf(existing) === "Annual") {
        // This read-only check must pass before status/access/eligibility/audit writes.
        await validatePayrollBeforeEligibility(
          tables,
          existing,
          cleanCriteria({}),
        );
      }
      const otherActive = otherActiveCycle(id);
      if (status === "Active" && otherActive) {
        return sendJson(res, 409, {
          success: false,
          message: `Close or archive "${otherActive.name}" first. Only one cycle of the same type can be Active at a time.`,
        });
      }
      const verb =
        existing.status === "Closed"
          ? "Reopen"
          : status === "Active"
            ? "Activate"
            : "Close";
      let remarks = remark
        ? appendRemark(existing.remarks, `${verb}: ${remark}`)
        : existing.remarks;
      // Reopening a Closed cycle starts it again as plain Active.
      if (verb === "Reopen" && techEdClosedFromRemarks(remarks))
        remarks = appendRemark(remarks, `${TECHED_REOPEN_MARK} cycle reopened`);
      if (remarks.length > 10000)
        return sendJson(res, 400, {
          success: false,
          message: "Remarks exceed 10,000 characters.",
        });
      const row = { ROWID: id, status, changed_by: actor, changed_at: now };
      if (remarks !== existing.remarks) row.remarks = remarks;
      // The process is locked at activation: store the one in use.
      if (status === "Active" && !existing.process)
        withOptionalColumns(columns, row, {
          process: cycleProcessOf(existing),
        });
      await tables.cycles.updateRow(row);
      await bumpAccessVersion(req, a, "Cycle status changed: " + existing.name);
      const updated = {
        ...existing,
        status,
        remarks,
        changedBy: actor,
        changedAt: now,
      };
      let eligibilitySync = null;
      let eligibilityCleared = null;
      if (status === "Active") {
        eligibilitySync = await syncEligibilityRows(tables, updated, actor);
        // Self-heal: a cycle closed before Close stopped clearing the list has
        // no rows left. If its last Apply Criteria is saved, rebuild the list
        // from those criteria on Reopen. Cycles that still have rows are untouched.
        if (verb === "Reopen") {
          try {
            const hasRows = (await getAllRows(tables.eligibility)).some(
              (r) => String(r.appraisal_cycle_id || "") === String(id),
            );
            if (!hasRows) {
              const meta = await readEligibilityCriteriaMeta(tables, updated);
              if (meta && meta.criteria) {
                await applyEligibilityCriteria(
                  tables,
                  { ...meta.criteria, cycleId: id },
                  actor,
                );
              }
            }
          } catch (restoreError) {
            console.error(
              "Eligibility restore on reopen failed:",
              restoreError && restoreError.message,
            );
          }
        }
      }
      // Closing must NOT clear the Eligibility_List. The rows stay readable
      // while the cycle is Closed and are still there if it is reopened.
      // They are cleared only by Archive (action "archive" below).
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: updated,
        action: "Status changed",
        details: {
          kind: "cycle",
          action: "Status changed",
          message: `Cycle status changed from ${existing.status} to ${status}.`,
          cycleName: updated.name,
          ...(eligibilitySync
            ? {
                eligibilityCreated: eligibilitySync.created,
                inactiveRemoved: eligibilitySync.removed,
              }
            : {}),
          ...(eligibilityCleared !== null ? { eligibilityCleared } : {}),
          ...(remark ? { newRemarks: `${verb}: ${remark}` } : {}),
        },
      });
      return sendJson(res, 200, {
        success: true,
        data: { ...updated, eligibilitySync, eligibilityCleared },
      });
    }

    if (action === "teched") {
      if (typeof body.techEdClosed !== "boolean")
        return sendJson(res, 400, {
          success: false,
          message: "techEdClosed must be true or false.",
        });
      const closing = body.techEdClosed;
      const remark = String(body.remark || "").trim();
      if (existing.archived || existing.status !== "Active")
        return sendJson(res, 409, {
          success: false,
          message:
            "Only an Active cycle can be closed or reopened for Tech-ED.",
        });
      if (cycleProcessOf(existing) !== "Annual")
        return sendJson(res, 409, {
          success: false,
          message: "Close For Tech-ED applies to Annual cycles only.",
        });
      if (techEdClosedFromRemarks(existing.remarks) === closing) {
        return sendJson(res, 409, {
          success: false,
          message: closing
            ? "This cycle is already closed for Tech-ED."
            : "This cycle is not closed for Tech-ED.",
        });
      }
      const entry = `${closing ? TECHED_CLOSE_MARK : TECHED_REOPEN_MARK} ${remark || (closing ? "closed for Tech-ED" : "reopened for correction")}`;
      const remarks = appendRemark(existing.remarks, entry);
      if (remarks.length > 10000)
        return sendJson(res, 400, {
          success: false,
          message: "Remarks exceed 10,000 characters.",
        });
      await tables.cycles.updateRow({
        ROWID: id,
        remarks,
        changed_by: actor,
        changed_at: now,
      });
      const updated = {
        ...existing,
        remarks,
        techEdClosed: closing,
        changedBy: actor,
        changedAt: now,
      };
      const label = closing ? "Closed for Tech-ED" : "Reopened for correction";
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: updated,
        action: label,
        details: {
          kind: "cycle",
          action: label,
          message: `${existing.name}: ${label}.`,
          cycleName: existing.name,
          newRemarks: remarks,
        },
      });
      return sendJson(res, 200, { success: true, data: updated });
    }

    if (action === "archive") {
      if (typeof body.archived !== "boolean")
        return sendJson(res, 400, {
          success: false,
          message: "Archived must be true or false.",
        });
      const archived = body.archived;
      const remark = String(body.remark || "").trim();
      if (archived && existing.status !== "Closed")
        return sendJson(res, 409, {
          success: false,
          message: "Close the cycle before archiving it.",
        });
      if (
        !archived &&
        String(existing.remarks || "").includes(SHEET_ARCHIVE_MARK)
      ) {
        return sendJson(res, 409, {
          success: false,
          message: `${existing.name}'s Appraisal Sheet was moved to Payroll Data when it was archived, so it cannot be unarchived.`,
        });
      }
      if (!archived && cycleProcessOf(existing) === "Annual") {
        const targetLocation = cycleLocationKey(existing);
        const targetCore = cycleNameWithoutLocation(existing.name)
          .trim()
          .toLowerCase();
        const targetYear = cycleYear(existing);
        const targetType = cycleTypeOf(existing.name);
        const blockingUnarchived = cycles.find((cycle) => {
          if (
            cycle.id === id ||
            cycle.archived ||
            ["Cancelled", "Deleted"].includes(String(cycle.status || ""))
          )
            return false;
          if (cycleProcessOf(cycle) !== "Annual") return false;
          const otherLocation = cycleLocationKey(cycle);
          const sameScope =
            !targetLocation ||
            !otherLocation ||
            targetLocation === otherLocation;
          if (!sameScope) return false;
          const sameSourceCycle =
            targetCore ===
              cycleNameWithoutLocation(cycle.name).trim().toLowerCase() &&
            targetYear === cycleYear(cycle) &&
            targetType === cycleTypeOf(cycle.name);
          if (!targetLocation || !otherLocation) return !sameSourceCycle;
          return true;
        });
        if (blockingUnarchived) {
          return sendJson(res, 409, {
            success: false,
            message: `Cannot unarchive "${existing.name}" while "${blockingUnarchived.name}" is not archived for the same location.`,
          });
        }
      }
      const otherActive = otherActiveCycle(id);
      if (!archived && existing.status === "Active" && otherActive) {
        return sendJson(res, 409, {
          success: false,
          message: `Close or archive "${otherActive.name}" before unarchiving this active cycle.`,
        });
      }
      let remarks = remark
        ? appendRemark(
            existing.remarks,
            `${archived ? "Archive" : "Unarchive"}: ${remark}`,
          )
        : existing.remarks;
      if (remarks.length > 10000)
        return sendJson(res, 400, {
          success: false,
          message: "Remarks exceed 10,000 characters.",
        });
      // Archive copies the cycle's Delegation into Previous_Delegation and
      // moves its Appraisal Sheet into Payroll Data before the cycle is
      // flagged; if either fails the cycle stays Closed. The copy runs after
      // the sheet's checks and before the move, and is an upsert, so a retry
      // after a failed move is safe.
      let delegationCopied = null;
      const copyDelegation = async () => {
        delegationCopied = await copyDelegationToHistory(
          tables,
          existing,
          actor,
        );
      };
      const moved = archived
        ? await moveSheetToPayroll(tables, existing, actor, copyDelegation)
        : null;
      // A cycle with no sheet rows skips the move, so copy here.
      if (archived && !delegationCopied) await copyDelegation();
      // Keep eligibility visible while Closed; clear it only during Archive.
      const eligibilityArchived = archived
        ? await clearEligibilityRows(tables, id)
        : 0;
      if (moved && moved.moved)
        remarks = appendRemark(
          remarks,
          `${SHEET_ARCHIVE_MARK} (${moved.moved} row(s))`,
        );
      const row = { ROWID: id, archived, changed_by: actor, changed_at: now };
      if (remark || (moved && moved.moved)) row.remarks = remarks;
      await tables.cycles.updateRow(row);
      const updated = {
        ...existing,
        archived,
        remarks,
        changedBy: actor,
        changedAt: now,
      };
      const archiveMessage =
        (moved && moved.moved
          ? `Cycle archived. ${moved.moved} Appraisal Sheet row(s) moved to Payroll Data (${moved.inserted} added, ${moved.updated} updated) and removed from the Appraisal Sheet.`
          : archived
            ? "Cycle archived."
            : "Cycle unarchived.") +
        (delegationCopied && delegationCopied.copied
          ? ` ${delegationCopied.copied} Delegation row(s) saved to Previous Delegation.`
          : "");
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: updated,
        action: archived ? "Cycle archived" : "Cycle unarchived",
        details: {
          kind: "cycle",
          action: archived ? "Cycle archived" : "Cycle unarchived",
          message: archiveMessage,
          cycleName: updated.name,
          ...(moved ? { sheetMoved: moved } : {}),
          ...(delegationCopied ? { delegationCopied } : {}),
          ...(remark
            ? { newRemarks: `${archived ? "Archive" : "Unarchive"}: ${remark}` }
            : {}),
        },
      });
      return sendJson(res, 200, {
        success: true,
        data: {
          ...updated,
          sheetMoved: moved,
          delegationCopied,
          eligibilityArchived,
        },
      });
    }

    if (action === "cancel") {
      const reason = String(body.reason || "").trim();
      if (!reason || reason.length > 1000)
        return sendJson(res, 400, {
          success: false,
          message: "Give a reason for cancelling (up to 1,000 characters).",
        });
      if (
        existing.archived ||
        !["Upcoming", "Active"].includes(existing.status)
      ) {
        return sendJson(res, 409, {
          success: false,
          message: "Only Upcoming or Active cycles can be cancelled.",
        });
      }
      const remarks = appendRemark(
        existing.remarks,
        `Cancelled: ${reason.replace(/\|/g, "/")}`,
      );
      if (remarks.length > 10000)
        return sendJson(res, 400, {
          success: false,
          message: "Remarks exceed 10,000 characters.",
        });
      const row = withOptionalColumns(
        columns,
        {
          ROWID: id,
          status: "Cancelled",
          remarks,
          changed_by: actor,
          changed_at: now,
        },
        { cancel_reason: reason },
      );
      await tables.cycles.updateRow(row);
      if (existing.status === "Active") {
        await clearEligibilityRows(tables, id);
        await bumpAccessVersion(
          req,
          a,
          "Active cycle cancelled: " + existing.name,
        );
      }
      const updated = {
        ...existing,
        status: "Cancelled",
        remarks,
        cancelReason: reason,
        changedBy: actor,
        changedAt: now,
      };
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: updated,
        action: "Cycle cancelled",
        oldValue: existing.status,
        newValue: "Cancelled",
        details: {
          kind: "cycle",
          action: "Cycle cancelled",
          message: `Cycle cancelled (was ${existing.status}). Reason: ${reason}`,
          cycleName: updated.name,
          newRemarks: `Cancelled: ${reason}`,
        },
      });
      return sendJson(res, 200, { success: true, data: updated });
    }

    if (action === "delete") {
      // Compare dates in IST (the business time zone), not UTC.
      if (existing.start && todayLocal() >= existing.start) {
        return sendJson(res, 409, {
          success: false,
          message: "A cycle can only be deleted before its start date.",
        });
      }
      if (existing.status !== "Upcoming")
        return sendJson(res, 409, {
          success: false,
          message: "Only Upcoming cycles can be deleted.",
        });
      const relatedPayroll = (await getAllRows(tables.payroll)).some(
        (row) => String(row.appraisal_cycle_name || "") === id,
      );
      if (relatedPayroll)
        return sendJson(res, 409, {
          success: false,
          message: "Cycles with payroll records cannot be deleted.",
        });
      await tables.cycles.deleteRow(id);
      await writeAudit(tables.audit, {
        actor,
        source: "cycle",
        cycle: existing,
        action: "Cycle deleted",
        details: {
          kind: "cycle",
          action: "Cycle deleted",
          message: "Cycle deleted before its start date.",
          cycleName: existing.name,
        },
      });
      return sendJson(res, 200, { success: true, data: { id } });
    }
  }

  return sendJson(res, 404, {
    success: false,
    message: "The requested payroll/cycle operation was not found.",
  });
}

module.exports = async function payrollCycleApi(req, res) {
  // A preflight that reaches the function is answered before any auth.
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }
  try {
    const resource = String(getQuery(req).resource || "");
    const method = String(req.method || "GET").toUpperCase();
    // These GET endpoints are deliberately readable by any authenticated app
    // user (see requirePayrollAccess). Do not run delegation-based access checks
    // before them: a valid Tech-Ed session with no current delegation must still
    // be able to load the active cycle used to resolve its own budget.
    const cycleMetadataRead =
      method === "GET" &&
      (resource === "schema" ||
        resource === "cycles" ||
        resource === "locations");
    const publicSessionRead = resource === "session";
    // Tech-Ed notes / last edit are private to the signed-in employee, so no
    // delegation-based check is run for them (handleMyNotes checks the role).
    const myNotesCall =
      resource === "mynotes" && (method === "GET" || method === "POST");
    const exceptionalRequestCall =
      resource === "exceptional-requests" && (method === "GET" || method === "POST");
    const exceptionalEmployeeCall =
      resource === "exceptional-employees" && (method === "GET" || method === "POST");
    const exceptionalDataCall =
      resource === "exceptional-data" && (method === "GET" || method === "POST");
    // Whether this login is an approver / may Remove on the Exceptional Appraisal Sheet.
    const exceptionalApproverCall =
      resource === "exceptional-approver" && method === "GET";
    // Dashboard settings are private to the signed-in login (handleDashSettings).
    const dashSettingsCall =
      resource === "dashsettings" && (method === "GET" || method === "POST");
    // Reporting an error (POST) is open to every signed-in login; reading the list
    // (GET) goes through the access check (Error Screen).
    const errorReportCall = resource === "errors" && method === "POST";
    const a =
      cycleMetadataRead ||
      publicSessionRead ||
      myNotesCall ||
      dashSettingsCall ||
      errorReportCall
        ? { dryRun: true, enforced: false, scope: { all: false } }
        : await checkAccess(req);

    const identity = await requireIdentity(req, {
      includeEmployeeProfile: resource !== "session",
    });
    if (!identity)
      return sendJson(res, 401, {
        success: false,
        message: "Sign in with a Catalyst app user account to continue.",
      });

    // `return await` so errors thrown inside routeRequest reach the catch below
    // (a bare `return routeRequest(...)` left them as unhandled rejections).
    if (resource === "session")
      return await routeRequest(req, res, identity, resource, a);
    if (exceptionalRequestCall || exceptionalEmployeeCall || exceptionalDataCall || exceptionalApproverCall)
      return await routeRequest(req, res, identity, resource, a);
    if (myNotesCall) return await routeRequest(req, res, identity, resource, a);
    if (dashSettingsCall)
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "errors" && (method === "GET" || method === "POST"))
      return await routeRequest(req, res, identity, resource, a);
    if (
      resource === "bulkstate" &&
      (req.method === "GET" || req.method === "POST")
    )
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "schema" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "cycles" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (
      resource === "eligibility" &&
      (req.method === "GET" || req.method === "POST")
    )
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "sheet-status" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "generate-sheet" && req.method === "POST")
      return await routeRequest(req, res, identity, resource, a);
    if (
      resource === "locations" &&
      (req.method === "GET" || req.method === "POST")
    )
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "feedback" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "audit" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "history" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "payroll" && req.method === "GET")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "validate" && req.method === "POST")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "commit" && req.method === "POST")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "undo" && req.method === "POST")
      return await routeRequest(req, res, identity, resource, a);
    if (resource === "import" && req.method === "POST")
      return await routeRequest(req, res, identity, resource, a);
    if (resource.startsWith("cycles/") && req.method === "POST")
      return await routeRequest(req, res, identity, resource, a);
    return sendJson(res, 404, {
      success: false,
      message: "The requested operation was not found.",
    });
  } catch (error) {
    if (error instanceof access.HttpError) {
      return sendJson(res, error.status || 403, {
        success: false,
        message: error.message,
        enforced: true,
      });
    }
    console.error(
      JSON.stringify({
        function: "payrollcycleapi",
        error: error.message,
        stack: error.stack,
      }),
    );
    const status = error instanceof ApiError ? error.status : 500;
    return sendJson(res, status, {
      success: false,
      message: error.message || "Payroll service failed.",
      ...(error.code ? { code: error.code } : {}),
    });
  }
};

module.exports._internals = {
  mapPayroll,
  normalizeCycle,
  toPayrollRow,
  validateUpload,
};