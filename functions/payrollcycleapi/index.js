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
//   exceptionalBonusDetails: "74008000000658951", // Catalyst Console > Data Store > Exceptional_Bonus_Details > Table ID.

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
//       ? ["offer_ctc", "hike_amount", "hike_percentage", "new_base_salary", "target_pb_next_year"]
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
//       if (!isTechEd) throw new access.HttpError(403, "Only the submitting Tech-Ed can withdraw an Exceptional request.");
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
//       if (!isTechEd) throw new access.HttpError(403, "Only the submitting Tech-Ed can resubmit a returned request.");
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

const zlib = require("zlib");
const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");

// These IDs are the Data Store table IDs from Catalyst Console → Data Store.
const TABLES = {
  master: "74008000000034565", // Budget_Master
  distribution: "74008000000033809", // Budget_Distribution
  comp: "74008000000023149", // Budget_Distribution_Comp
  payroll: "74008000000035326", // Payroll_Data
  cycles: "74008000000034190", // Appraisal_Cycle_Master
  eligibility: "74008000000057046", // Eligibility_List
  locations: "74008000000022481", // Location_Master
};

// CORS headers come from Catalyst (Authorized Domains); setting them here too
// gives the browser two Access-Control-Allow-Origin values and it rejects the response.
function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

// The budget GET carries the ~3,000-row employee roster (~2.6 MB of JSON).
// Gzip it when the caller asks (gz=1) and the browser accepts gzip, the same
// way employeesapi and payrollcycleapi do; level 1 takes tens of milliseconds.
const GZIP_MIN_BYTES = 32 * 1024;
function sendJsonCompressed(req, res, status, body) {
  let wantsGzip = false;
  try {
    wantsGzip =
      new URL(String(req.url || "/"), "http://local").searchParams.get("gz") ===
        "1" &&
      /\bgzip\b/i.test(
        String((req.headers && req.headers["accept-encoding"]) || ""),
      );
  } catch (_) {}
  const text = JSON.stringify(body);
  if (wantsGzip && Buffer.byteLength(text) >= GZIP_MIN_BYTES) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Encoding": "gzip",
      Vary: "Accept-Encoding",
    });
    return res.end(zlib.gzipSync(text, { level: 1 }));
  }
  res.writeHead(status, { "Content-Type": "application/json" });
  return res.end(text);
}

function value(row, key) {
  return row && row[key] !== undefined && row[key] !== null ? row[key] : "";
}

// Catalyst lookup columns may be returned as a scalar ROWID or an object.
// Normalize both forms before mapping the parent/child budget relationship.
function referenceText(raw) {
  if (raw === null || raw === undefined) return "";
  if (typeof raw !== "object") return String(raw).trim();
  for (const key of [
    "emp_id",
    "employee_id",
    "ROWID",
    "rowid",
    "id",
    "value",
    "display_value",
    "displayValue",
    "name",
    "assignment",
  ]) {
    const resolved = raw[key];
    if (resolved !== null && resolved !== undefined && String(resolved).trim())
      return referenceText(resolved);
  }
  return "";
}

// Original Count must come only from a dedicated snapshot field. Generic
// headcount is mutable in legacy deployments and therefore cannot be treated
// as an original baseline. If the schema has neither snapshot field, return
// blank so the API can report the missing persistence capability rather than
// displaying a count that changes with the live team.
function originalHeadcountValue(row) {
  const keys = Object.keys(row || {});
  const keyFor = (name) => keys.find((key) => key.toLowerCase() === name);
  for (const name of ["original_headcount", "allocation_headcount"]) {
    const key = keyFor(name);
    if (key && row[key] !== "" && row[key] !== null && row[key] !== undefined) {
      return row[key];
    }
  }
  return "";
}

function n(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined || v === "") return 0;
  // Catalyst imports can return Indian-grouped values such as "12,34,567.50".
  // Number("12,34,567.50") is NaN, which previously silently became zero.
  let text = String(v).trim();
  const negative = /^\(.*\)$/.test(text);
  // "1.25 L" / "1.25 Lakh" = 1,25,000; "2 Cr" / "2 Crore" = 2,00,00,000.
  const unit = text.match(/(lakhs?|lacs?|l|crores?|cr)\.?\s*\)?$/i);
  const scale = !unit ? 1 : /^c/i.test(unit[1]) ? 1e7 : 1e5;
  if (unit) text = text.slice(0, unit.index);
  text = text
    .replace(/[₹,\s]/g, "")
    .replace(/^(?:INR|Rs\.?)/i, "")
    .replace(/[^0-9.+-]/g, "");
  const parsed = Number(text) * scale;
  if (!Number.isFinite(parsed)) return 0;
  return negative ? -Math.abs(parsed) : parsed;
}

function idOf(row) {
  return String(value(row, "ROWID") || value(row, "rowid") || "");
}

function mapMaster(row) {
  const calculated = n(value(row, "calculated_budget"));
  const applied = n(value(row, "applied_budget"));
  const utilized = n(
    firstNonZeroValue(row, [
      "budget_utilized",
      "total_utilization",
      "utilized_amount",
      "utilized",
    ]),
  );
  return {
    // Catalyst system columns, so every screen can show "Last updated".
    updated_at: String(
      value(row, "MODIFIEDTIME") || value(row, "CREATEDTIME") || "",
    ),
    created_at: String(value(row, "CREATEDTIME") || ""),
    id: idOf(row),
    appraisal_cycle_id: cycleReference(value(row, "appraisal_cycle_id")),
    budget_percentage: n(value(row, "budget_percentage")),
    budget_percentage_is_set:
      value(row, "budget_percentage") !== "" &&
      value(row, "budget_percentage") !== null &&
      value(row, "budget_percentage") !== undefined,
    org_budget_base: n(value(row, "org_budget_base")),
    original_budget_base: n(
      value(row, "original_budget_base") || value(row, "original_base"),
    ),
    current_budget_base: n(
      value(row, "current_budget_base") || value(row, "current_base"),
    ),
    // Original Count is read only from its dedicated immutable snapshot column.
    original_headcount: originalHeadcountValue(row),
    original_headcount_is_persisted: originalHeadcountValue(row) !== "",
    headcount: firstValue(row, ["headcount"]),
    current_headcount: firstValue(row, ["current_headcount"]),
    budget_utilized: utilized,
    calculated_budget: calculated,
    applied_budget: applied,
    budget_remaining: applied - utilized,
    utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,

    // Compatibility aliases for existing budget screens. These fields are
    // not stored in Budget_Master; they are derived or kept in browser state.
    budget_amount: calculated,
    additional_budget: 0,
    updated_budget: applied,
    status: "Active",
    tech_ed_id: "",
  };
}

function mapDistribution(row) {
  const calculated = n(
    firstNonZeroValue(row, ["calculated_budget", "claculated_budget"]),
  );
  const dedicatedOriginalCount = originalHeadcountValue(row);
  const applied = n(value(row, "applied_budget"));
  const utilized = n(
    firstNonZeroValue(row, [
      "total_utilization",
      "budget_utilized",
      "utilized_amount",
      "utilized",
    ]),
  );
  return {
    // Catalyst system columns, so every screen can show "Last updated".
    updated_at: String(
      value(row, "MODIFIEDTIME") || value(row, "CREATEDTIME") || "",
    ),
    created_at: String(value(row, "CREATEDTIME") || ""),
    id: idOf(row),
    appraisal_cycle_id: cycleReference(value(row, "appraisal_cycle_id")),
    // Preserve Catalyst lookup references as their actual ROWID/display value.
    // String(object) becomes "[object Object]", which breaks Tech-Ed ownership
    // filtering and hides the parent's own allocation from the signed-in user.
    // Normalize the Tech-Ed owner from whichever legacy/current column is
    // populated. Some existing Budget_Distribution rows store the owner under
    // tech_ed_id / tech_ed / appraiser_tech_ed rather than appraiser_tech_ed_id.
    // Budget_Distribution's actual Tech-Ed lookup column is appraiser_tech_ed.
    // Keep it canonical; the *_id and tech_ed names are compatibility aliases.
    appraiser_tech_ed: referenceText(value(row, "appraiser_tech_ed")),
    appraiser_tech_ed_id: referenceText(
      readField(row, [
        "appraiser_tech_ed",
        "appraiser_tech_ed_id",
        "tech_ed_id",
        "tech_ed",
      ]),
    ),
    tech_ed_id: referenceText(
      readField(row, [
        "appraiser_tech_ed",
        "tech_ed_id",
        "appraiser_tech_ed_id",
      ]),
    ),
    tech_ed: referenceText(readField(row, ["appraiser_tech_ed", "tech_ed"])),
    percentage:
      value(row, "percentage") === "" ||
      value(row, "percentage") === null ||
      value(row, "percentage") === undefined
        ? null
        : n(value(row, "percentage")),
    percentage_is_set:
      value(row, "percentage") !== "" &&
      value(row, "percentage") !== null &&
      value(row, "percentage") !== undefined,
    budget_base: n(value(row, "budget_base")),
    original_budget_base: n(value(row, "original_budget_base")),
    original_base: n(value(row, "original_base")),
    current_budget_base: n(value(row, "current_budget_base")),
    current_base: n(value(row, "current_base")),
    original_headcount: dedicatedOriginalCount,
    original_headcount_is_persisted: dedicatedOriginalCount !== "",
    current_headcount: firstValue(row, ["current_headcount"]),
    headcount: firstValue(row, ["headcount"]),
    calculated_budget: calculated,
    total_utilization: utilized,
    applied_budget: applied,
    utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,
  };
}

function mapComp(row) {
  const applied = n(value(row, "applied_budget"));
  const utilized = n(
    firstNonZeroValue(row, [
      "total_utilization",
      "budget_utilized",
      "utilized_amount",
      "utilized",
    ]),
  );
  return {
    // Catalyst system columns, so every screen can show "Last updated".
    updated_at: String(
      value(row, "MODIFIEDTIME") || value(row, "CREATEDTIME") || "",
    ),
    created_at: String(value(row, "CREATEDTIME") || ""),
    id: idOf(row),
    comp_manager: referenceText(value(row, "comp_manager")),
    percentage: n(value(row, "percentage")),
    percentage_is_set:
      value(row, "percentage") !== "" &&
      value(row, "percentage") !== null &&
      value(row, "percentage") !== undefined,
    budget_base: n(value(row, "budget_base")),
    calculated_budget: n(
      firstNonZeroValue(row, ["calculated_budget", "claculated_budget"]),
    ),
    calculated_budget_is_set:
      (value(row, "calculated_budget") !== "" &&
        value(row, "calculated_budget") !== null &&
        value(row, "calculated_budget") !== undefined) ||
      (value(row, "claculated_budget") !== "" &&
        value(row, "claculated_budget") !== null &&
        value(row, "claculated_budget") !== undefined),
    total_utilization: utilized,
    applied_budget: applied,
    budget_distribution_id: referenceText(value(row, "budget_distribution_id")),
    appraisal_cycle_id: cycleReference(value(row, "appraisal_cycle_id")),
    original_budget_base: n(
      value(row, "original_budget_base") || value(row, "original_base"),
    ),
    current_budget_base: n(
      value(row, "current_budget_base") || value(row, "current_base"),
    ),
    original_headcount: originalHeadcountValue(row),
    original_headcount_is_persisted: originalHeadcountValue(row) !== "",
    headcount: firstValue(row, ["headcount"]),
    current_headcount: firstValue(row, ["current_headcount"]),
    utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,
  };
}

function getUserField(user, key) {
  if (user && user[key] !== undefined && user[key] !== null)
    return String(user[key]).trim();
  return "";
}

function getUserRole(user) {
  let role = "";
  if (user && user.role_details) role = user.role_details.role_name || "";
  if (!role && user) role = user.role_name || "";
  if (!role && user) role = user.role || "";
  return String(role).trim().toLowerCase();
}

function isHR(user) {
  const role = getUserRole(user);
  return role === "hr" || role.indexOf("hr") !== -1;
}

function getUserValues(user) {
  const values = [];
  ["user_id", "email", "email_id", "display_name", "name"].forEach((key) => {
    const v = getUserField(user, key).toLowerCase();
    if (v) values.push(v);
  });
  const full = (
    getUserField(user, "first_name") +
    " " +
    getUserField(user, "last_name")
  )
    .trim()
    .toLowerCase();
  if (full) values.push(full);
  return values;
}

function matchesOwner(owner, a) {
  const text = referenceText(owner).trim().toLowerCase().replace(/\s+/g, " ");
  if (!text || !a || !a.user) return false;

  // Catalyst session payloads differ by login provider/version: some expose
  // empId, others emp_id / employee_id / ROWID. Include all stable aliases so
  // an allocation saved against the Employee_Master ID is visible to its owner.
  const userValues = [
    ...getUserValues(a.user),
    a.user.empId,
    a.user.emp_id,
    a.user.employeeId,
    a.user.employee_id,
    a.user.row_id,
    a.user.ROWID,
    a.user.id,
  ]
    .map((value) =>
      referenceText(value).trim().toLowerCase().replace(/\s+/g, " "),
    )
    .filter(Boolean);

  // Appraiser values use "Employee ID - Full Name". Employee IDs may
  // themselves contain hyphens (e.g. WIS-1234), so split only on the
  // spaced separator, never on a hyphen inside the ID.
  const parts = text.split(/\s+-\s+/);
  const ownerId = parts.length > 1 ? parts[0].trim() : text;
  const ownerName = parts.length > 1 ? parts.slice(1).join(" - ").trim() : "";
  return userValues.some(
    (value) =>
      value === text || value === ownerId || (ownerName && value === ownerName),
  );
}

async function checkAccess(req) {
  const userApp = catalyst.initialize(req);
  const adminApp = catalyst.initialize(req, { scope: "admin" });
  try {
    const params = req.queryParams || req.query || {};
    const urlParams = new URL(String(req.url || "/"), "http://local")
      .searchParams;
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const context = {
      location:
        params.location || urlParams.get("location") || body.location || "",
      cycleId:
        body.cycle_id ||
        body.appraisal_cycle_id ||
        body.cycleId ||
        params.cycleId ||
        params.cycle_id ||
        urlParams.get("cycleId") ||
        urlParams.get("cycle_id") ||
        "",
    };
    return await access.check(userApp, adminApp, context);
  } catch (error) {
    if (access.isEnforced()) throw error;
    console.log("ACCESS dry-run: access check failed:", error && error.message);
    return { dryRun: true, enforced: false, denied: error };
  }
}

function requireBudgetScreen(a, level) {
  access.guard(a, function () {
    const keys = ["budgetAllocation", "budgetDistribution"];
    let ok = false;
    keys.some((key) => {
      try {
        access.requireScreen(a, key, level);
        ok = true;
        return true;
      } catch (error) {
        if (error instanceof access.HttpError) return false;
        throw error;
      }
    });
    if (!ok)
      throw new access.HttpError(
        403,
        "You do not have access to this budget screen.",
      );
  });
}

// Catalyst answers 429 "Concurrency limit reached" when too many Data Store
// calls run at once; wait briefly and retry instead of failing the screen.
async function whenNotBusy(fn) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const busy =
        error &&
        (error.statusCode === 429 || error.code === "TOO_MANY_REQUESTS");
      if (!busy || attempt >= 3) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 250 * (attempt + 1) + Math.random() * 250),
      );
    }
  }
}

// Budget_Distribution_Comp rows of one Comp Manager under one Tech-Ed
// allocation: keeps the oldest (lowest ROWID), deletes the rest, returns the
// kept row's id (fallbackId if the re-read fails).
async function keepOneCompRow(app, compTable, parentId, compName, fallbackId) {
  let rows;
  try {
    rows = (await getAllRows(app, "Budget_Distribution_Comp")).filter(
      (row) =>
        String(value(row, "budget_distribution_id")) === String(parentId) &&
        ownerKey(value(row, "comp_manager")) === ownerKey(compName),
    );
  } catch (error) {
    console.warn(
      "Could not re-check Comp Manager budget rows:",
      error?.message || error,
    );
    return fallbackId;
  }
  if (!rows.length) return fallbackId;
  rows.sort((a, b) => (BigInt(idOf(a)) < BigInt(idOf(b)) ? -1 : 1));
  const keep = idOf(rows[0]);
  for (const extra of rows.slice(1)) {
    try {
      await compTable.deleteRow(idOf(extra));
    } catch (error) {
      // Another request removing the same duplicate is fine.
      console.warn(
        "Could not remove duplicate Comp Manager budget row " +
          idOf(extra) +
          ":",
        error?.message || error,
      );
    }
  }
  return keep;
}

async function getAllRows(app, tableName) {
  const rows = [];
  const zcql = app.zcql();
  let last = "0";

  // Budget tables are small today, but keep the read paged so this remains safe
  // when the cycle history grows. ZCQL avoids the Data Store getPagedRows
  // request hanging on this Advanced I/O endpoint.
  for (let guard = 0; guard < 10000; guard += 1) {
    const query =
      "SELECT * FROM " +
      tableName +
      " WHERE ROWID > " +
      last +
      " ORDER BY ROWID ASC LIMIT 300";
    const result = await whenNotBusy(() => zcql.executeZCQLQuery(query));
    const page = (result || []).map(
      (item) => (item && (item[tableName] || Object.values(item)[0])) || {},
    );

    rows.push(...page);

    if (page.length < 300) break;

    let max = last;
    for (const row of page) {
      const id = String(row.ROWID || "");
      try {
        if (BigInt(id) > BigInt(max)) max = id;
      } catch (_) {}
    }
    if (max === last) break;
    last = max;
  }

  return rows;
}

function parseJson(text) {
  if (!String(text || "").trim()) return {};
  try {
    return JSON.parse(text);
  } catch (_) {
    return {};
  }
}

function parseBody(req) {
  if (req.body && typeof req.body === "object")
    return Promise.resolve(req.body);
  if (typeof req.body === "string") return Promise.resolve(parseJson(req.body));
  if (typeof req.on !== "function" || req.readableEnded)
    return Promise.resolve({});
  return new Promise((resolve, reject) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk.toString();
    });
    req.on("end", () => resolve(parseJson(text)));
    req.on("error", reject);
  });
}

function sendAccessError(res, error) {
  return sendJson(res, error.status || 403, {
    success: false,
    message: error.message,
    enforced: true,
  });
}

async function readBundle(app) {
  // Catalyst COMPONENT concurrency is shared across datastore scans. Read these
  // paged tables sequentially instead of starting three scans at once.
  const masterRows = await getAllRows(app, "Budget_Master");
  const distributionRows = await getAllRows(app, "Budget_Distribution");
  const compRows = await getAllRows(app, "Budget_Distribution_Comp");

  const byRowId = (rows) =>
    new Map(rows.map((row) => [idOf(row), row]).filter(([id]) => id));
  return {
    master: masterRows.map(mapMaster),
    techEd: distributionRows.map(mapDistribution),
    compManager: compRows.map(mapComp),
    // Stored rows as read, so the recalculation can skip writes that would
    // not change anything (see skipUnchangedWrites).
    raw: {
      master: byRowId(masterRows),
      distribution: byRowId(distributionRows),
      comp: byRowId(compRows),
    },
  };
}

// Shared, short-lived snapshot of the source tables used by Budget Master.
// Access is still checked on every request and filterOwn() still runs for the
// current user. A write request invalidates this cache before it can read or
// change any budget values.
const BUDGET_READ_CACHE_MS = 15000;
let budgetReadCache = null;
let budgetReadLoading = null;
let budgetReadCacheVersion = 0;

function invalidateBudgetReadCache() {
  budgetReadCacheVersion += 1;
  budgetReadCache = null;
  budgetReadLoading = null;
}

function cloneBudgetBundle(bundle) {
  const cloneRows = (rows) => (rows || []).map((row) => ({ ...row }));
  const cloneMap = (map) =>
    new Map(Array.from(map || [], ([key, row]) => [key, { ...row }]));
  return {
    master: cloneRows(bundle.master),
    techEd: cloneRows(bundle.techEd),
    compManager: cloneRows(bundle.compManager),
    raw: {
      master: cloneMap(bundle.raw?.master),
      distribution: cloneMap(bundle.raw?.distribution),
      comp: cloneMap(bundle.raw?.comp),
    },
  };
}

async function readBudgetSourceSnapshot(app) {
  if (
    budgetReadCache &&
    Date.now() - budgetReadCache.at < BUDGET_READ_CACHE_MS
  ) {
    return budgetReadCache.snapshot;
  }
  if (budgetReadLoading) return budgetReadLoading;
  const cacheVersion = budgetReadCacheVersion;
  budgetReadLoading = (async () => {
    const rawBundle = await readBundle(app);
    const sourceRows = {};
    const readSource = async (key, tableName, optional) => {
      const read = getAllRows(app, tableName);
      sourceRows[key] = await (optional ? read.catch(() => []) : read);
    };
    await Promise.all([
      readSource("appraisalRows", "Appraisal_Sheet", false),
      readSource("payrollRows", "Payroll_Data", false),
    ]);
    await Promise.all([
      readSource("masterEmployeeRows", "Employee_Master", true),
      readSource("eligibilityRows", "Eligibility_List", true),
    ]);
    await readSource("cycleRows", "Appraisal_Cycle_Master", false);
    await readSource("locationRows", "Location_Master", true);
    const snapshot = { rawBundle, sourceRows };
    if (cacheVersion === budgetReadCacheVersion) {
      budgetReadCache = { at: Date.now(), snapshot };
    }
    return snapshot;
  })();
  try {
    return await budgetReadLoading;
  } finally {
    budgetReadLoading = null;
  }
}

// Budget GET recalculates on every load. Writing back values that are already
// stored costs one Data Store round trip per row; skip those updates.
function sameStoredValue(stored, next) {
  if (stored === next) return true;
  const blank = (value) =>
    value === null || value === undefined || String(value).trim() === "";
  if (blank(stored) && blank(next)) return true;
  if (blank(stored) || blank(next)) return false;
  const a = Number(stored);
  const b = Number(next);
  if (Number.isFinite(a) && Number.isFinite(b)) {
    return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  return String(stored).trim() === String(next).trim();
}

// Per-request write counters, returned with the GET response timing so a slow
// budget load can be traced without the function logs.
const WRITE_STATS = { written: 0, skipped: 0, ms: 0, fields: {} };

// The Data Store garbles a decimal amount of 1 crore or more that has a
// fractional part: 29415758.4 is stored as 2.9415, 17078436.27 as 1.7078
// (whole numbers such as 29166568 are stored correctly). That corrupted the
// saved budgets (e.g. an Original Budget of 1.86 shown as "2") and, because
// the stored value never matched the recalculated one, made every budget GET
// re-save ~23 rows. Budgets are shown in whole rupees, so round such amounts
// to whole rupees before they are written.
const DATASTORE_SAFE_DECIMAL_LIMIT = 1e7;
function storableRow(row) {
  if (!row || typeof row !== "object") return row;
  let copy = null;
  for (const key of Object.keys(row)) {
    const v = row[key];
    if (
      typeof v === "number" &&
      Number.isFinite(v) &&
      !Number.isInteger(v) &&
      Math.abs(v) >= DATASTORE_SAFE_DECIMAL_LIMIT
    ) {
      if (!copy) copy = { ...row };
      copy[key] = Math.round(v);
    }
  }
  return copy || row;
}

function skipUnchangedWrites(table, rawById) {
  if (!rawById) return table;
  return new Proxy(table, {
    get(target, prop) {
      if (prop === "insertRow") {
        return (row) => target.insertRow(storableRow(row));
      }
      if (prop !== "updateRow") {
        const member = target[prop];
        return typeof member === "function" ? member.bind(target) : member;
      }
      return async (requested) => {
        const update = storableRow(requested);
        const raw = rawById.get(String((update && update.ROWID) || ""));
        const unchanged =
          raw &&
          Object.keys(update).every(
            (key) =>
              key === "ROWID" ||
              (Object.prototype.hasOwnProperty.call(raw, key) &&
                sameStoredValue(raw[key], update[key])),
          );
        if (unchanged) {
          WRITE_STATS.skipped += 1;
          return { ...raw };
        }
        // Field names only (never values): this goes back to every budget viewer.
        Object.keys(update).forEach((key) => {
          if (
            key !== "ROWID" &&
            !(
              raw &&
              Object.prototype.hasOwnProperty.call(raw, key) &&
              sameStoredValue(raw[key], update[key])
            )
          ) {
            WRITE_STATS.fields[key] = (WRITE_STATS.fields[key] || 0) + 1;
          }
        });
        const writeStartedAt = Date.now();
        const saved = await target.updateRow(update);
        WRITE_STATS.written += 1;
        WRITE_STATS.ms += Date.now() - writeStartedAt;
        if (raw) Object.assign(raw, update);
        return saved;
      };
    },
  });
}

function normalizedIdentity(raw) {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "object") {
    for (const key of [
      "emp_id",
      "employee_id",
      "ROWID",
      "rowid",
      "id",
      "value",
      "name",
    ]) {
      if (raw[key] !== undefined && raw[key] !== null) {
        const found = normalizedIdentity(raw[key]);
        if (found) return found;
      }
    }
    return "";
  }
  return String(raw)
    .trim()
    .split(/\s+-\s+/)[0]
    .trim()
    .toLowerCase();
}

// Exceptional cycles: Tech-ED allocations may not exceed the organisation
// Exceptional budget, and amounts may not be negative. Returns an error
// message, or "" when the change is valid.
async function exceptionalAllocationError(app, { resource, cycleId, excludeId, amount }) {
  const ref = String(cycleId || "").trim();
  if (!ref) return "";
  const cycles = await getAllRows(app, "Appraisal_Cycle_Master").catch(() => []);
  const cycle = cycles.find(
    (row) => cycleIdOf(row) === ref || cycleNameOf(row).toLowerCase() === ref.toLowerCase(),
  );
  if (!cycle || !/\bexceptional\b/i.test(cycleNameOf(cycle))) return "";
  const cycleKey = cycleIdOf(cycle);
  const inCycle = (row) => {
    const r = String(value(row, "appraisal_cycle_id") || "").trim();
    return r === cycleKey || r.toLowerCase() === cycleNameOf(cycle).toLowerCase();
  };
  const next = Number(amount);
  if (!Number.isFinite(next) || next < 0) return "Exceptional budget amounts must be zero or more.";
  const fmt = (v) => Math.round(v).toLocaleString("en-IN");
  if (resource === "distribution") {
    const master = (await getAllRows(app, "Budget_Master")).find(inCycle);
    if (!master) return "";
    const org = n(value(master, "applied_budget")) || n(value(master, "org_budget_base"));
    const others = (await getAllRows(app, "Budget_Distribution"))
      .filter((row) => inCycle(row) && idOf(row) !== String(excludeId || ""))
      .reduce((sum, row) => sum + n(value(row, "applied_budget")), 0);
    if (others + next > org + 1) {
      return "Allocation blocked: Tech-ED budgets would total " + fmt(others + next) +
        ", exceeding the Exceptional budget of " + fmt(org) + ".";
    }
  } else if (resource === "master") {
    const allocated = (await getAllRows(app, "Budget_Distribution"))
      .filter(inCycle)
      .reduce((sum, row) => sum + n(value(row, "applied_budget")), 0);
    if (next + 1 < allocated) {
      return "The Exceptional budget cannot be set below the " + fmt(allocated) + " already allocated to Tech-EDs.";
    }
  }
  return "";
}

function cycleNameOf(cycle) {
  return String(
    firstValue(cycle, [
      "cycle_name",
      "cycleName",
      "name",
      "appraisal_year",
      "appraisalYear",
    ]) || "",
  ).trim();
}

function cycleIdOf(cycle) {
  return String(firstValue(cycle, ["ROWID", "rowid", "id", "ID"]) || "").trim();
}

function isHistoricalCycle(cycle) {
  const status = String(
    firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
  )
    .trim()
    .toLowerCase();
  const archivedValue = firstValue(cycle, [
    "archived",
    "is_archived",
    "isArchived",
  ]);
  const archived = [true, 1, "true", "1", "yes", "archived"].includes(
    typeof archivedValue === "string"
      ? archivedValue.trim().toLowerCase()
      : archivedValue,
  );
  // Closed is not history. Only an explicitly archived cycle may supply
  // prior payroll, appraisal, or budget history to a newer location cycle.
  return archived || status === "archived";
}

function isReusableSharedSourceCycle(cycle) {
  return isHistoricalCycle(cycle);
}

function cycleRank(cycle) {
  const dateValue = firstValue(cycle, [
    "start_date",
    "startDate",
    "effective_date",
    "effectiveDate",
  ]);
  if (dateValue) {
    const timestamp = Date.parse(String(dateValue));
    if (Number.isFinite(timestamp)) return timestamp;
  }
  const name = cycleNameOf(cycle);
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
  const yearMatch = name.match(/(?:19|20)\d{2}/);
  return yearMatch ? new Date(Number(yearMatch[0]), 0, 1).getTime() : 0;
}

function cycleYearOf(cycle) {
  const name = cycleNameOf(cycle);
  const year = name.match(/(?:19|20)\d{2}/);
  if (year) return year[0];
  const shortYear = name.match(
    /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s]*(\d{2})/i,
  );
  return shortYear ? "20" + shortYear[1] : "";
}

// Is `candidate` a PREVIOUS cycle of `current`? Normally: its start date ranks
// before the current cycle's. An Exceptional cycle runs after the Annual cycle
// of its own year, but its own start date can be earlier than that Annual
// cycle's, so a date comparison alone skips the just-archived Annual cycle and
// falls back to an older one. For Exceptional, an Annual cycle of the same or
// an earlier year (other than the cycle itself) is a previous cycle. This is
// the same rule employeesapi uses for the Appraisal Sheet, so Org Budget Base
// equals the sheet's Previous Total Rewards total.
function isPreviousCycleOf(candidate, current) {
  if (!candidate || !current) return false;
  const candidateRank = cycleRank(candidate);
  const currentRank = cycleRank(current);
  if (candidateRank > 0 && currentRank > 0 && candidateRank < currentRank)
    return true;
  if (!/\bexceptional\b/i.test(cycleNameOf(current))) return false;
  const candidateId = cycleIdOf(candidate);
  const currentId = cycleIdOf(current);
  if (candidateId && currentId && candidateId === currentId) return false;
  if (
    cycleNameOf(candidate).toLowerCase() === cycleNameOf(current).toLowerCase()
  )
    return false;
  const candidateYear = Number(cycleYearOf(candidate));
  const currentYear = Number(cycleYearOf(current));
  return (
    /\bannual\b/i.test(cycleNameOf(candidate)) &&
    !/new[\s_-]*joiners?/i.test(cycleNameOf(candidate)) &&
    candidateYear > 0 &&
    currentYear > 0 &&
    candidateYear <= currentYear
  );
}

function cycleReference(raw) {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "object") {
    return String(
      raw.ROWID ??
        raw.rowid ??
        raw.id ??
        raw.ID ??
        raw.value ??
        raw.appraisal_cycle_name ??
        raw.cycle_name ??
        "",
    ).trim();
  }
  return String(raw).trim();
}

function currentCtc(row) {
  const stored = firstValue(row, [
    "total_ctc_with_rewards",
    "total_CTC_with_rewards",
    "total_ctc",
    "new_ctc",
    "newCTC",
    "totalCTCWithRewards",
    "total_ctc_with_rewards_current",
  ]);
  if (stored !== "" && stored !== null && stored !== undefined) {
    const parsed = Number(String(stored).replace(/[₹,\s]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  // Match employeesapi: if the stored total is blank/invalid, reconstruct from
  // current Appraisal Sheet components rather than treating invalid text as 0.
  // The current Appraisal Sheet computes Total CTC with Rewards as next-year
  // base salary plus total bonus: (current base + hike) + (allocated PB + new PB + new RB).
  const base = n(
    firstValue(row, [
      "current_annual_base_pay",
      "currentAnnualBasePay",
      "current_base_pay",
      "base_pay",
    ]),
  );
  const hike = n(
    firstValue(row, ["hike_amount", "hikeAmount", "current_hike_amount"]),
  );
  const storedTotalPb = firstValue(row, ["total_pb", "totalPB"]);
  const pb =
    storedTotalPb !== "" &&
    storedTotalPb !== null &&
    storedTotalPb !== undefined
      ? n(storedTotalPb)
      : n(
          firstValue(row, [
            "allocated_pb_amount",
            "allocatedPBAmount",
            "target_pb_allocated_for_may",
            "targetPBAllocatedForMay",
          ]),
        ) +
        n(
          firstValue(row, [
            "new_pb_to_be_offered",
            "newPBToBeOffered",
            "current_performance_bonus",
          ]),
        );
  const retention = n(
    firstValue(row, ["new_rb", "newRB", "current_retention_bonus"]),
  );
  return base + hike + pb + retention;
}

function previousCtc(record) {
  const raw = firstValue(record, [
    "total_ctc_with_rewards",
    "total_CTC_with_rewards",
    "totalCTCWithRewards",
    "total_ctc",
    "new_ctc",
    "newCTC",
  ]);
  if (raw !== "" && raw !== null && raw !== undefined) {
    const parsed = Number(String(raw).replace(/[₹,\s]/g, ""));
    // employeesapi ignores a payroll row with a non-numeric stored total too.
    if (Number.isFinite(parsed)) return parsed;
    return null;
  }

  // Payroll rows may not persist the computed total column. Recreate the same
  // Total CTC with Rewards formula from that historical row's own values.
  const componentFields = [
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
    "target_pb_allocated_for_may",
    "new_pb_to_be_offered",
    "newPBToBeOffered",
    "performance_bonus",
    "total_pb",
    "new_rb",
    "newRB",
    "retention_bonus",
  ];
  const hasComponents = componentFields.some((name) => {
    const rawValue = firstValue(record, [name]);
    return rawValue !== "" && rawValue !== null && rawValue !== undefined;
  });
  if (!hasComponents) return null;
  const base = n(
    firstValue(record, [
      "current_annual_base_pay",
      "currentAnnualBasePay",
      "current_base_pay",
      "base_pay",
      "basePay",
    ]),
  );
  const hike = n(
    firstValue(record, ["hike_amount", "hikeAmount", "current_hike_amount"]),
  );
  const storedTotalPb = firstValue(record, ["total_pb", "totalPB"]);
  const pb =
    storedTotalPb !== "" &&
    storedTotalPb !== null &&
    storedTotalPb !== undefined
      ? n(storedTotalPb)
      : n(
          firstValue(record, [
            "allocated_pb_amount",
            "allocatedPBAmount",
            "allocated_pb",
            "target_pb_allocated_for_may",
          ]),
        ) +
        n(
          firstValue(record, [
            "new_pb_to_be_offered",
            "newPBToBeOffered",
            "performance_bonus",
          ]),
        );
  const retention = n(
    firstValue(record, ["new_rb", "newRB", "retention_bonus"]),
  );
  return base + hike + pb + retention;
}

function readField(row, candidates) {
  if (!row) return "";
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    if (
      row[candidate] !== undefined &&
      row[candidate] !== null &&
      String(row[candidate]).trim()
    ) {
      return row[candidate];
    }
    const key = keys.find(
      (item) => item.toLowerCase() === candidate.toLowerCase(),
    );
    if (
      key &&
      row[key] !== undefined &&
      row[key] !== null &&
      String(row[key]).trim()
    ) {
      return row[key];
    }
  }
  return "";
}

function buildTechEdCandidateDirectory(masterRows = [], selectedLocation = "", locationRows = []) {
  const normalizeLocation = (raw) =>
    referenceText(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const selectedKey = normalizeLocation(selectedLocation);
  const selectedLocationRow = selectedKey
    ? locationRows.find((location) =>
        [
          firstValue(location, ["location_name", "name", "location"]),
          firstValue(location, ["location_code", "code", "short_code"]),
          idOf(location),
        ].some((candidate) => normalizeLocation(candidate) === selectedKey),
      )
    : null;
  const allowedLocationAliases = new Set([
    selectedLocation,
    selectedLocationRow && firstValue(selectedLocationRow, ["location_name", "name", "location"]),
    selectedLocationRow && firstValue(selectedLocationRow, ["location_code", "code", "short_code"]),
    selectedLocationRow && idOf(selectedLocationRow),
  ].map(normalizeLocation).filter(Boolean));

  return masterRows.map((employee) => {
    const employeeId = String(readField(employee, ["emp_id", "empId", "employee_id"]) || "").trim();
    const name = String(readField(employee, ["emp_name", "employee_name", "name"]) || "").trim();
    const status = String(readField(employee, ["emp_status", "status", "employment_status", "employee_status"]) || "").trim().toLowerCase();
    const location = readField(employee, [
      "location", "work_location", "location_name", "location_code",
      "location_id", "system_location", "emp_location",
    ]);
    if (!employeeId || ["inactive", "terminated", "resigned", "left", "separated"].includes(status)) return null;
    if (allowedLocationAliases.size && !allowedLocationAliases.has(normalizeLocation(location))) return null;
    return {
      assignment: employeeId && name ? employeeId + " - " + name : employeeId || name,
      row_id: idOf(employee),
      employee_id: employeeId,
      name,
      email: String(readField(employee, ["email_id", "email", "work_email"]) || "").trim().toLowerCase(),
    };
  }).filter(Boolean);
}

async function readTechEdOwners(app, sourceRows) {
  // Reuse rows from the GET calculation when available. Write authorization
  // paths may call this helper independently, so retain a safe sequential
  // fallback for those requests.
  const employeeRows = sourceRows
    ? sourceRows.masterEmployeeRows
    : await getAllRows(app, "Employee_Master");
  const appraisalRows = sourceRows
    ? sourceRows.appraisalRows
    : await getAllRows(app, "Appraisal_Sheet");
  const ownerDirectory = employeeRows.map((employee) => ({
    row_id: idOf(employee),
    employee_id: String(
      readField(employee, ["emp_id", "employee_id"]) || "",
    ).trim(),
    name: String(
      readField(employee, ["emp_name", "employee_name", "name"]) || "",
    ).trim(),
    email: String(
      readField(employee, ["email_id", "email", "work_email"]) || "",
    )
      .trim()
      .toLowerCase(),
  }));
  const employeeByRowId = new Map(
    ownerDirectory.map((employee) => [employee.row_id, employee]),
  );
  const employeeById = new Map(
    ownerDirectory
      .filter((employee) => employee.employee_id)
      .map((employee) => [employee.employee_id.toLowerCase(), employee]),
  );
  const employeeByName = new Map(
    ownerDirectory
      .filter((employee) => employee.name)
      .map((employee) => [employee.name.toLowerCase(), employee]),
  );
  const owners = new Map();
  // The rows are already complete and paged by getAllRows().
  appraisalRows.forEach((row) => {
    // Prefer the current Employee_Master foreign-key assignment over
    // legacy display-text columns. The legacy text can remain populated after
    // reassignment and otherwise makes Team Size count the employee under the
    // previous Tech-Ed.
    // Delegation approvals write the current lookup to appraiser_tech_ed.
    // Prefer it over legacy text/lookup aliases that may still hold the old
    // Tech-Ed after reassignment.
    // Appraisal_Sheet's current Tech-Ed assignment is appraiser_tech_ed.
    // Do not let the similarly named appraiser_tech_ed1 (legacy/alternate
    // lookup) override it and produce a different employee ID in the directory.
    const rawAssignment = referenceText(
      readField(row, [
        // appraiser_tech_ed is the configured Tech-Ed owner field.
        // Resolve its lookup/display value against Employee_Master.
        "appraiser_tech_ed",
        "appraiser_tech_ed_row_id",
        "appraiser_tech_ed_id",
        "appraiser_teched",
        "tech_ed_id",
        "tech_ed",
      ]),
    );
    if (!rawAssignment) return;

    const assignmentParts = rawAssignment.split(/\s+-\s+/);
    const employee =
      employeeByRowId.get(rawAssignment) ||
      employeeById.get(assignmentParts[0].trim().toLowerCase()) ||
      employeeByName.get(rawAssignment.toLowerCase()) ||
      employeeByName.get(
        (assignmentParts.length > 1
          ? assignmentParts.slice(1).join(" - ")
          : rawAssignment
        ).toLowerCase(),
      );
    const assignment = employee
      ? employee.employee_id && employee.name
        ? employee.employee_id + " - " + employee.name
        : employee.employee_id || employee.name || rawAssignment
      : assignmentParts.length > 1
        ? assignmentParts[0] + " - " + assignmentParts.slice(1).join(" - ")
        : rawAssignment;
    const key = employee
      ? (employee.employee_id || employee.row_id).toLowerCase()
      : rawAssignment.toLowerCase();
    if (!owners.has(key)) {
      owners.set(key, {
        assignment,
        row_id: employee ? employee.row_id : "",
        employee_id: employee ? employee.employee_id : "",
        name: employee ? employee.name : "",
        email: employee ? employee.email : "",
      });
    }
  });
  return Array.from(owners.values());
}

async function readEmployeeRoster(app) {
  // Keep COMPONENT datastore requests serialized; each getAllRows call can
  // issue multiple paged ZCQL requests.
  const allAppraisalRows = await getAllRows(app, "Appraisal_Sheet");
  const masterRows = await getAllRows(app, "Employee_Master");
  const cycleRows = await getAllRows(app, "Appraisal_Cycle_Master").catch(
    () => [],
  );

  // The budget roster must be sourced only from the generated Appraisal_Sheet
  // for the Active cycle. Employee_Master-only people and archived-cycle rows
  // must never create Comp Manager allocations on the Tech-Ed screen.
  const activeCycle = cycleRows.find(
    (cycle) =>
      String(
        readField(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
      )
        .trim()
        .toLowerCase() === "active" &&
      ![true, 1, "true", "1", "yes"].includes(
        typeof cycle.archived === "string"
          ? cycle.archived.trim().toLowerCase()
          : cycle.archived,
      ) &&
      ![true, 1, "true", "1", "yes"].includes(
        typeof cycle.hidden === "string"
          ? cycle.hidden.trim().toLowerCase()
          : cycle.hidden,
      ),
  );
  if (!activeCycle) return [];

  const activeCycleId = cycleIdOf(activeCycle);
  const activeCycleName = cycleNameOf(activeCycle).toLowerCase();
  const sheetCycleReference = (row) =>
    cycleReference(
      readField(row, [
        "cycle_id",
        "appraisal_cycle_id",
        "appraisal_cycle_name",
        "cycleId",
        "appraisalCycleId",
        "appraisalCycleName",
      ]),
    );
  const hasTaggedRows = allAppraisalRows.some((row) =>
    Boolean(sheetCycleReference(row)),
  );
  const currentAppraisalRows = allAppraisalRows.filter((row) => {
    const reference = sheetCycleReference(row);
    if (!reference) return !hasTaggedRows;
    return (
      reference === activeCycleId ||
      (activeCycleName && reference.toLowerCase() === activeCycleName)
    );
  });

  const masterById = new Map(
    masterRows.map((row) => [
      String(readField(row, ["emp_id", "employee_id"]))
        .trim()
        .toLowerCase(),
      row,
    ]),
  );
  const masterByRowId = new Map(masterRows.map((row) => [idOf(row), row]));
  const masterByName = new Map(
    masterRows
      .map((row) => [
        String(readField(row, ["emp_name", "employee_name", "name"]) || "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " "),
        row,
      ])
      .filter(([name]) => Boolean(name)),
  );
  const formatTechEdAssignment = (raw) => {
    const assignment = String(raw || "").trim();
    if (!assignment) return "";
    const parts = assignment.split(/\s+-\s+/);
    const linked =
      masterByRowId.get(assignment) ||
      masterById.get(parts[0].trim().toLowerCase()) ||
      masterByName.get(assignment.toLowerCase()) ||
      masterByName.get(
        (parts.length > 1
          ? parts.slice(1).join(" - ")
          : assignment
        ).toLowerCase(),
      );
    const linkedId = String(
      linked
        ? readField(linked, ["emp_id", "employee_id"]) || ""
        : parts.length > 1
          ? parts[0]
          : "",
    ).trim();
    const linkedName = String(
      linked
        ? readField(linked, ["emp_name", "employee_name", "name"]) || ""
        : parts.length > 1
          ? parts.slice(1).join(" - ")
          : "",
    ).trim();
    return linkedId && linkedName
      ? linkedId + " - " + linkedName
      : linkedId || linkedName || assignment;
  };
  const appraisalById = new Map();
  currentAppraisalRows.forEach((row) => {
    const key = String(readField(row, ["emp_id", "employee_id"]) || "")
      .trim()
      .toLowerCase();
    // Appraisal_Sheet rows may contain legacy duplicates. ZCQL pages are
    // read in ROWID order, so keep the latest row for each employee rather
    // than allowing an older archived assignment to win.
    if (key) appraisalById.set(key, row);
  });
  // Never add every Employee_Master record to the appraisal roster. Only
  // employees actually present in the current generated sheet belong here.
  const allIds = new Set(appraisalById.keys());
  return Array.from(allIds)
    .map((key) => {
      const row = appraisalById.get(key) || {};
      const master = masterById.get(key) || {};
      const id = String(
        readField(row, ["emp_id", "employee_id"]) ||
          readField(master, ["emp_id", "employee_id"]),
      ).trim();
      // Match employeesapi: the current FK is authoritative. Older text
      // assignment columns may still contain the previous Tech-Ed after a
      // reassignment, so they must only be used as fallbacks.
      const assignment = referenceText(
        // Delegation approvals persist the current Tech-Ed lookup in
        // Appraisal_Sheet.appraiser_tech_ed. Catalyst can return that lookup
        // as an object rather than a scalar ROWID; normalize it before lookup.
        readField(row, [
          // Resolve the configured Appraisal_Sheet.appraiser_tech_ed field first.
          "appraiser_tech_ed",
          "appraiser_tech_ed_row_id",
          "appraiser_tech_ed_appraisal_sheet",
          "appraiser_tech_ed_id",
          "appraiser_teched",
          "tech_ed_id",
          "tech_ed",
        ]) ||
          readField(master, [
            "appraiser_tech_ed",
            "appraiser_tech_ed_row_id",
            "appraiser_tech_ed_id",
            "appraiser_teched",
            "tech_ed_id",
            "tech_ed",
          ]),
      );
      const managerRaw = referenceText(
        readField(row, [
          "comp_manager",
          "comp_manager_id",
          "comp_manager_name",
          "director",
        ]) ||
          readField(master, [
            "comp_manager",
            "comp_manager_id",
            "comp_manager_name",
            "director",
          ]),
      );
      const managerKey = managerRaw
        .split(/\s+-\s+/)[0]
        .trim()
        .toLowerCase();
      const managerNameKey = managerRaw
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const managerRow =
        masterById.get(managerKey) ||
        masterByRowId.get(managerKey) ||
        masterByRowId.get(managerRaw) ||
        masterById.get(managerRaw.toLowerCase()) ||
        masterByName.get(managerKey) ||
        masterByName.get(managerNameKey);
      const managerId = managerRow
        ? String(readField(managerRow, ["emp_id", "employee_id"]) || "").trim()
        : "";
      const managerName = managerRow
        ? String(
            readField(managerRow, ["emp_name", "employee_name", "name"]) || "",
          ).trim()
        : "";
      const displayManager =
        managerId && managerName
          ? managerId + " - " + managerName
          : managerName || managerRaw;
      const masterStatus = String(
        readField(master, ["emp_status", "status"]) || "",
      ).trim();
      const sheetStatus = String(
        readField(row, ["emp_status", "status"]) || "",
      ).trim();
      // Budget headcount must use the same operational population as the
      // Appraisal Sheet: a master-inactive OR sheet-inactive employee is not
      // counted, even if the other table still says Active.
      const employeeStatus =
        masterStatus.toLowerCase() === "inactive" ||
        sheetStatus.toLowerCase() === "inactive"
          ? "Inactive"
          : masterStatus || sheetStatus;
      const rawEligibility = String(
        readField(master, [
          "eligible_status",
          "eligibility_status",
          "eligibility",
          "eligible",
        ]) ||
          readField(row, [
            "eligible_status",
            "eligibility_status",
            "eligibility",
            "eligible",
          ]) ||
          "",
      )
        .trim()
        .toLowerCase()
        .replace(/[ _-]+/g, "");
      // Preserve an explicit Eligible/Not Eligible decision. On older Employee_Master
      // schemas with no eligibility field, use the established Active fallback.
      const eligibleStatus = ["eligible", "yes", "true", "1"].includes(
        rawEligibility,
      )
        ? "eligible"
        : ["noteligible", "no", "false", "0", "ineligible"].includes(
              rawEligibility,
            )
          ? "not eligible"
          : // normalizeStatus is not defined in this function; compare directly.
            String(employeeStatus || "")
                .trim()
                .toLowerCase() === "active"
            ? "eligible"
            : "not eligible";
      return {
        row_id: idOf(master),
        emp_id: id,
        name: String(
          readField(master, ["emp_name", "employee_name", "name"]) ||
            readField(row, ["emp_name", "employee_name", "name"]) ||
            id,
        ),
        appraiser_tech_ed: formatTechEdAssignment(assignment),
        comp_manager: managerRaw,
        comp_manager_display: displayManager,
        // Return appraisal amounts with the roster so utilization does not depend
        // on a separate employee endpoint's view or field projection.
        hike_amount: Number(
          readField(row, [
            "hike_amount",
            "hikeAmount",
            "current_hike_amount",
          ]) || 0,
        ),
        new_pb_to_be_offered: Number(
          readField(row, [
            "new_pb_to_be_offered",
            "newPBToBeOffered",
            "performance_bonus",
            "current_performance_bonus",
          ]) || 0,
        ),
        new_rb: Number(
          readField(row, [
            "new_rb",
            "newRB",
            "retention_bonus",
            "current_retention_bonus",
          ]) || 0,
        ),
        joining_bonus: Number(
          readField(row, [
            "joining_bonus",
            "joiningBonus",
            "current_joining_bonus",
          ]) || 0,
        ),
        pb_to_be_paid: Number(
          readField(row, [
            "pb_to_be_paid",
            "previous_year_performance_bonus",
            "previous_year_pb",
            "previous_pb",
          ]) || 0,
        ),
        rb_to_be_paid: Number(
          readField(row, [
            "rb_to_be_paid",
            "previous_year_retention_bonus",
            "previous_year_rb",
            "previous_rb",
          ]) || 0,
        ),
        previous_year_joining_bonus: Number(
          readField(row, [
            "previous_year_joining_bonus",
            "previous_year_jb",
            "previous_joining_bonus",
          ]) || 0,
        ),
        appraiser_tech_ed_row_id: referenceText(
          readField(row, [
            "appraiser_tech_ed",
            "appraiser_tech_ed_row_id",
            "appraiser_tech_ed",
          ]),
        ),
        status: employeeStatus,
        eligible_status: eligibleStatus,
      };
    })
    .filter((row) => row.emp_id);
}

function matchesTechEdOwner(owner, a, techEdOwners = []) {
  // Catalyst lookup fields may arrive as ROWIDs, display strings, or lookup
  // objects. Resolve each representation before comparing it with the login.
  const raw = referenceText(owner);
  if (!raw) return false;
  if (matchesOwner(raw, a)) return true;
  const key = ownerKey(raw);
  if (!key) return false;
  return techEdOwners.some((item) => {
    const aliases = [
      item.employee_id,
      item.row_id,
      item.ROWID,
      item.assignment,
      item.name,
      item.email,
      item.email_id,
    ]
      .map((value) => ownerKey(referenceText(value)))
      .filter(Boolean);
    return (
      aliases.includes(key) && matchesOwner(referenceText(item.assignment), a)
    );
  });
}

function filterOwn(
  bundle,
  a,
  techEdOwners = [],
  employeeMasterRows = [],
  appraisalSheetRows = [],
  sessionUser = null,
  requestedLocation = "",
) {
  if (!a || !a.enforced || (a.scope && a.scope.all)) return bundle;

  // HR owns the Org -> Tech-Ed allocation workflow. Access scopes may limit
  // employee screens, but must not hide Tech-Ed allocation rows from HR.
  // The bundle is already restricted to the requested active cycle/location.
  if (a.role === "hr" || isHR(a.user) || a.role === "locationHr") return bundle;

  const employeeRoster = bundle.employeeRoster || [];
  if (a.role === "compMgr") {
    // Keep the employee roster scoped by access, but resolve the parent
    // Tech-Ed from the saved child allocation relationship first. Deriving
    // the parent only from employeeRoster fails when that roster is restricted
    // or newly delegated employees have not entered that scope yet.
    const teamIds = new Set((a.scope?.empIds || []).map((id) => ownerKey(id)));
    const ownEmployees = employeeRoster.filter((employee) =>
      teamIds.has(ownerKey(employee.emp_id || employee.employee_id)),
    );
    const managerAliases = new Set(
      [
        a.user?.empId,
        a.user?.emp_id,
        a.user?.employeeId,
        a.user?.employee_id,
        a.user?.row_id,
        a.user?.ROWID,
        a.user?.name,
        a.user?.email,
        a.user?.email_id,
      ]
        .flatMap((value) => {
          const text = referenceText(value).toLowerCase();
          return text ? [text, ownerKey(text)] : [];
        })
        .filter(Boolean),
    );
    // Resolve the signed-in Comp Manager through Employee_Master so the child
    // allocation can match whether comp_manager stores EMP ID, lookup ROWID,
    // full display label, name, or email.
    const managerMasterRow = employeeMasterRows.find((employee) => {
      const aliases = [
        employee.emp_id,
        employee.employee_id,
        employee.ROWID,
        employee.rowid,
        employee.emp_name,
        employee.employee_name,
        employee.name,
        employee.email_id,
        employee.email,
        employee.work_email,
      ].flatMap((value) => {
        const text = referenceText(value).toLowerCase();
        return text ? [text, ownerKey(text)] : [];
      });
      return aliases.some((alias) => managerAliases.has(alias));
    });
    const addManagerMasterAliases = (managerRow) => {
      if (!managerRow) return;
      [
        managerRow.emp_id,
        managerRow.employee_id,
        managerRow.ROWID,
        managerRow.rowid,
        managerRow.emp_name,
        managerRow.employee_name,
        managerRow.name,
        managerRow.email_id,
        managerRow.email,
        managerRow.work_email,
      ].forEach((value) => {
        const text = referenceText(value).toLowerCase();
        if (text) {
          managerAliases.add(text);
          managerAliases.add(ownerKey(text));
        }
      });
    };
    addManagerMasterAliases(managerMasterRow);

    // The signed-in Comp Manager's access scope is the authoritative list of
    // their employees. Resolve the manager assignment on those employees too.
    // This links the manager to the same child allocation shown in the
    // Tech-Ed Budget Distribution list even if Catalyst session identity uses
    // a different ID/email form from Budget_Distribution_Comp.comp_manager.
    const addAssignedManager = (rawValue) => {
      const assigned = referenceText(rawValue);
      if (!assigned) return;
      const text = assigned.toLowerCase();
      managerAliases.add(text);
      managerAliases.add(ownerKey(text));
      const linked = employeeMasterRows.find((master) => {
        const aliases = [
          master.emp_id,
          master.employee_id,
          master.ROWID,
          master.rowid,
          master.emp_name,
          master.employee_name,
          master.name,
          master.email_id,
          master.email,
          master.work_email,
        ].flatMap((value) => {
          const alias = referenceText(value).toLowerCase();
          return alias ? [alias, ownerKey(alias)] : [];
        });
        return aliases.includes(text) || aliases.includes(ownerKey(text));
      });
      addManagerMasterAliases(linked);
    };

    // readBundle intentionally contains only the three budget tables, so its
    // employeeRoster is empty. Build the manager relationship from the actual
    // active access scope + Appraisal_Sheet rows loaded for this request.
    // This is the reliable link: scoped employee -> assigned Comp Manager ->
    // Employee_Master identity -> Budget_Distribution_Comp child row.
    const scopedEmployeeKeys = new Set(
      (a.scope?.empIds || [])
        .map((id) => referenceText(id).toLowerCase())
        .filter(Boolean),
    );
    const masterAliasesByEmployee = employeeMasterRows.map((employee) => ({
      employee,
      aliases: [
        employee.emp_id,
        employee.employee_id,
        employee.ROWID,
        employee.rowid,
      ]
        .map((value) => referenceText(value).toLowerCase())
        .filter(Boolean),
    }));
    const scopedMasterRows = masterAliasesByEmployee.filter(({ aliases }) =>
      aliases.some((alias) => scopedEmployeeKeys.has(alias)),
    );
    const scopedEmployeeAliases = new Set(
      scopedMasterRows.flatMap(({ aliases }) => aliases),
    );
    const assignmentFields = [
      "comp_manager",
      "comp_manager_id",
      "comp_manager_row_id",
      "comp_manager_emp_id",
      "comp_manager_name",
      "comp_manager_display",
      "compManager",
      "compManagerId",
      // Employee_Master / legacy Appraisal_Sheet uses Director as the
      // Comp Manager assignment when comp_manager is not populated.
      "director",
    ];
    appraisalSheetRows.forEach((sheetRow) => {
      const rawEmployee = referenceText(
        firstValue(sheetRow, [
          "emp_id",
          "empId",
          "employee_id",
          "employeeId",
          "employee_id_text",
        ]) || idOf(sheetRow),
      ).toLowerCase();
      const linkedEmployee = employeeMasterRows.find((employee) => {
        const aliases = [
          employee.emp_id,
          employee.employee_id,
          employee.ROWID,
          employee.rowid,
        ]
          .map((value) => referenceText(value).toLowerCase())
          .filter(Boolean);
        return aliases.includes(rawEmployee);
      });
      const belongsToScope =
        scopedEmployeeKeys.has(rawEmployee) ||
        scopedEmployeeAliases.has(rawEmployee) ||
        (linkedEmployee &&
          scopedMasterRows.some((item) => item.employee === linkedEmployee));
      if (!belongsToScope) return;
      assignmentFields.forEach((field) =>
        addAssignedManager(firstValue(sheetRow, [field])),
      );
    });
    ownEmployees.forEach((employee) => {
      assignmentFields.forEach((field) => addAssignedManager(employee[field]));
    });
    const isOwnCompAllocation = (row) => {
      const raw = referenceText(row.comp_manager).toLowerCase();
      if (!raw) return false;
      const aliases = [raw, ownerKey(raw)];
      // Also resolve a stored lookup ROWID/employee ID/name through the same
      // Employee_Master directory, then compare canonical manager identities.
      const linked = employeeMasterRows.find((employee) => {
        const employeeAliases = [
          employee.emp_id,
          employee.employee_id,
          employee.ROWID,
          employee.rowid,
          employee.emp_name,
          employee.employee_name,
          employee.name,
          employee.email_id,
          employee.email,
          employee.work_email,
        ].flatMap((value) => {
          const text = referenceText(value).toLowerCase();
          return text ? [text, ownerKey(text)] : [];
        });
        return aliases.some((alias) => employeeAliases.includes(alias));
      });
      if (linked) {
        [
          linked.emp_id,
          linked.employee_id,
          linked.ROWID,
          linked.rowid,
          linked.emp_name,
          linked.employee_name,
          linked.name,
          linked.email_id,
          linked.email,
          linked.work_email,
        ].forEach((value) => {
          const text = referenceText(value).toLowerCase();
          if (text) aliases.push(text, ownerKey(text));
        });
      }
      return aliases.some((alias) => managerAliases.has(alias));
    };
    const ownSavedCompRows = bundle.compManager.filter(isOwnCompAllocation);
    const savedParentIds = new Set(
      ownSavedCompRows
        .map((row) => String(row.budget_distribution_id || "").trim())
        .filter(Boolean),
    );

    // Preferred route: Budget_Distribution_Comp -> budget_distribution_id
    // -> Budget_Distribution, matching the hierarchy used by Tech-Ed.
    let techEd = savedParentIds.size
      ? bundle.techEd.filter((row) =>
          savedParentIds.has(String(row.id || "").trim()),
        )
      : [];

    // Normal budget data remains limited to this manager's own allocation.
    // Sibling rows are exposed separately and only under parent Tech-Eds where
    // this manager has an allocation, solely for the transfer destination list.
    const transferCompManager = bundle.compManager.filter((row) =>
      savedParentIds.has(String(row.budget_distribution_id || "").trim()),
    );
    let compManager = ownSavedCompRows;

    // Compatibility fallback for older rows without a usable parent link.
    if (!techEd.length) {
      const techOwnerKeys = new Set(
        ownEmployees
          .map((employee) => {
            const raw =
              employee.appraiser_tech_ed_row_id ||
              employee.appraiser_tech_ed_appraisal_sheet ||
              employee.appraiser_tech_ed ||
              employee.appraiser_tech_ed_id ||
              employee.appraiser_tech_ed ||
              "";
            const key = ownerKey(raw);
            const linked = techEdOwners.find((item) =>
              [
                item.row_id,
                item.ROWID,
                item.employee_id,
                item.assignment,
                item.name,
              ].some((alias) => ownerKey(alias) === key),
            );
            return ownerKey(linked?.assignment || raw);
          })
          .filter(Boolean),
      );
      techEd = bundle.techEd.filter((row) => {
        const raw = row.appraiser_tech_ed_id || "";
        const key = ownerKey(raw);
        const linked = techEdOwners.find((item) =>
          [
            item.row_id,
            item.ROWID,
            item.employee_id,
            item.assignment,
            item.name,
          ].some((alias) => ownerKey(alias) === key),
        );
        return techOwnerKeys.has(ownerKey(linked?.assignment || raw));
      });
      const allowedDistributionIds = new Set(techEd.map((row) => row.id));
      compManager = bundle.compManager.filter(
        (row) =>
          allowedDistributionIds.has(String(row.budget_distribution_id)) &&
          isOwnCompAllocation(row),
      );
    }

    const cycleIds = new Set(techEd.map((row) => row.appraisal_cycle_id));
    const master = bundle.master.filter((row) =>
      cycleIds.has(row.appraisal_cycle_id),
    );
    return {
      master,
      techEd,
      compManager,
      // Do not expose sibling allocations for the removed Comp Manager transfer feature.
      transferCompManager: [],
      employeeRoster: ownEmployees,
    };
  }

  // Different schema versions / Catalyst lookup responses have used
  // different Tech-Ed owner columns. Check every populated alias rather than
  // relying on appraiser_tech_ed_id alone (which can be blank or stale).
  const techEdOwnerFields = [
    "appraiser_tech_ed",
    "appraiser_tech_ed_id",
    "tech_ed_id",
    "tech_ed",
    "appraiser_tech_ed_row_id",
    "appraiser_tech_ed_appraisal_sheet",
    "appraiser_tech_ed_name",
    "appraiser_tech_ed_display",
  ];
  // Budget_Distribution.appraiser_tech_ed is a lookup, so a row can hold the
  // Employee_Master ROWID rather than "EMP002" or the name. Give the login its
  // Employee_Master ROWID so those rows are recognised as the login's own.
  const loginEmpKey = String(a.user?.empId || "")
    .trim()
    .toLowerCase();
  const loginEmail = String(a.user?.email || "")
    .trim()
    .toLowerCase();
  // The access check only knows the login email. When that email is not the
  // one stored in Employee_Master, fall back to the Catalyst session's own
  // name/email so the Tech-ED is still recognised as the owner of its row.
  const sessionNames = [
    [sessionUser?.first_name, sessionUser?.last_name].filter(Boolean).join(" "),
    sessionUser?.display_name,
    sessionUser?.user_name,
    sessionUser?.name,
  ]
    .map((v) =>
      String(v || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " "),
    )
    .filter(Boolean);
  const sessionEmail = String(sessionUser?.email_id || sessionUser?.email || "")
    .trim()
    .toLowerCase();
  const masterEmpId = (employee) =>
    String(firstValue(employee, ["emp_id", "empId", "employee_id"]) || "")
      .trim()
      .toLowerCase();
  const masterEmail = (employee) =>
    String(firstValue(employee, ["email_id", "email", "work_email"]) || "")
      .trim()
      .toLowerCase();
  const masterName = (employee) =>
    String(firstValue(employee, ["emp_name", "employee_name", "name"]) || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  const masterRowId = (employee) =>
    String(employee?.ROWID || employee?.rowid || employee?.id || "").trim();
  const sessionIds = [
    a.user?.row_id,
    a.user?.ROWID,
    a.user?.id,
    a.user?.user_id,
  ].map((value) => String(value || "").trim().toLowerCase()).filter(Boolean);
  const masters = employeeMasterRows || [];
  // Resolve the account to Employee_Master using the strongest identity
  // first. A Catalyst login can expose a TST/test empId while its email and
  // display name identify the real EMP employee. A single OR-based find lets
  // an earlier TST row win before the email match is examined.
  const normalizeLocationKey = (raw) =>
    String(referenceText(raw) || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const employeeLocation = (employee) =>
    normalizeLocationKey(
      firstValue(employee, [
        "location",
        "location_name",
        "work_location",
        "emp_location",
        "employee_location",
        "base_location",
      ]),
    );
  const requestedLocationKey = normalizeLocationKey(requestedLocation);
  const inRequestedLocation = (employee) =>
    !requestedLocationKey ||
    !employeeLocation(employee) ||
    employeeLocation(employee) === requestedLocationKey;
  const chooseIdentityMatch = (matches) => {
    if (!matches.length) return null;
    const locationMatches = matches.filter(inRequestedLocation);
    // Duplicate names/emails across locations are distinct employees. Never
    // pick the first Employee_Master row when the active location identifies
    // a different record.
    if (locationMatches.length === 1) return locationMatches[0];
    if (locationMatches.length > 1) {
      const exactId = locationMatches.find(
        (employee) => masterEmpId(employee) === loginEmpKey,
      );
      return exactId || null;
    }
    return matches.length === 1 ? matches[0] : null;
  };
  const byEmail = (email) =>
    email
      ? chooseIdentityMatch(
          masters.filter((employee) => masterEmail(employee) === email),
        )
      : null;
  const bySessionRowId = sessionIds.length
    ? chooseIdentityMatch(
        masters.filter((employee) =>
          sessionIds.includes(masterRowId(employee).toLowerCase()),
        ),
      )
    : null;
  const byEmployeeId = loginEmpKey
    ? chooseIdentityMatch(
        masters.filter((employee) => masterEmpId(employee) === loginEmpKey),
      )
    : null;
  let loginMaster =
    bySessionRowId ||
    byEmployeeId ||
    byEmail(sessionEmail) ||
    byEmail(loginEmail) ||
    null;
  if (!loginMaster && sessionNames.length) {
    const byName = masters.filter((employee) =>
      sessionNames.includes(masterName(employee)),
    );
    // Only trust a name that identifies exactly one employee.
    if (byName.length === 1) loginMaster = byName[0];
  }
  const aTech =
    loginMaster && idOf(loginMaster)
      ? {
          ...a,
          user: {
            ...a.user,
            // Employee_Master is the canonical identity for the budget lookup.
            // Do not keep a different Catalyst login alias (for example TST002)
            // in empId/row_id when this user resolves to the EMP record.
            row_id: idOf(loginMaster),
            ROWID: idOf(loginMaster),
            id: idOf(loginMaster),
            empId: String(firstValue(loginMaster, ["emp_id", "empId", "employee_id"]) || ""),
            emp_id: String(firstValue(loginMaster, ["emp_id", "empId", "employee_id"]) || ""),
            employee_id: String(firstValue(loginMaster, ["emp_id", "empId", "employee_id"]) || ""),
            name: String(
              firstValue(loginMaster, ["emp_name", "employee_name", "name"]) ||
                a.user?.name ||
                "",
            ),
          },
        }
      : a;
  const rowMatchesTechEdLogin = (row) =>
    techEdOwnerFields.some((field) =>
      matchesTechEdOwner(row?.[field], aTech, techEdOwners),
    );
  const techEd = bundle.techEd.filter(rowMatchesTechEdLogin);
  const allowedDistributionIds = new Set(
    techEd.map((row) => String(row.id || row.ROWID || "")),
  );
  const compManager = bundle.compManager.filter((row) =>
    allowedDistributionIds.has(String(row.budget_distribution_id || "")),
  );
  const cycleIds = new Set(
    techEd.map((row) => String(row.appraisal_cycle_id || "")),
  );
  const master = bundle.master.filter((row) =>
    cycleIds.has(String(row.appraisal_cycle_id || "")),
  );
  const ownTechEmployees = employeeRoster.filter(rowMatchesTechEdLogin);
  return {
    master,
    techEd,
    compManager,
    transferCompManager: compManager,
    employeeRoster: ownTechEmployees,
  };
}

function ownerKey(raw) {
  const text = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const parts = text.split(/\s+-\s+/);
  return (parts.length > 1 ? parts[0] : text).trim();
}

// Each row's keys by lower-case name (the first key for each name, as a scan
// of Object.keys would find). firstValue runs several times for every row of
// thousands; lower-casing every key on every call was most of the budget
// calculation's time. Keys added to a row later come after the existing ones,
// so a found key is still the first match; a name not found is looked up again
// once the row has gained keys.
const rowKeyIndexes = new WeakMap();
function ownKeyCount(row) {
  let count = 0;
  for (const key in row)
    if (Object.prototype.hasOwnProperty.call(row, key)) count += 1;
  return count;
}
function findKey(row, name) {
  if (!row || typeof row !== "object") return undefined;
  const lower = name.toLowerCase();
  let index = rowKeyIndexes.get(row);
  if (index) {
    const hit = index.byLower.get(lower);
    if (hit !== undefined && Object.prototype.hasOwnProperty.call(row, hit))
      return hit;
    if (ownKeyCount(row) === index.size) return undefined;
  }
  const keys = Object.keys(row);
  index = { size: keys.length, byLower: new Map() };
  keys.forEach((key) => {
    const keyLower = key.toLowerCase();
    if (!index.byLower.has(keyLower)) index.byLower.set(keyLower, key);
  });
  rowKeyIndexes.set(row, index);
  return index.byLower.get(lower);
}

function firstValue(row, names) {
  for (const name of names) {
    const hit = findKey(row, name);
    if (
      hit &&
      row[hit] !== null &&
      row[hit] !== undefined &&
      String(row[hit]).trim() !== ""
    )
      return row[hit];
  }
  return "";
}

function firstNonZeroValue(row, names) {
  for (const name of names) {
    const hit = findKey(row, name);
    if (
      !hit ||
      row[hit] === null ||
      row[hit] === undefined ||
      String(row[hit]).trim() === ""
    )
      continue;
    const parsed = n(row[hit]);
    if (parsed !== 0) return row[hit];
  }
  return firstValue(row, names);
}

function cycleDate(row) {
  const raw = firstValue(row, [
    "effective_date",
    "effectiveDate",
    "start_date",
    "startDate",
  ]);
  const match = String(raw || "").match(/^\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const name = String(
    firstValue(row, ["cycle_name", "cycleName", "name", "appraisal_year"]) ||
      "",
  );
  const yearMatch = name.match(/(?:^|\D)(20\d{2}|\d{2})(?:\D|$)/);
  if (yearMatch) {
    const y =
      yearMatch[1].length === 2
        ? 2000 + Number(yearMatch[1])
        : Number(yearMatch[1]);
    const monthMatch = name.match(
      /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i,
    );
    const months = [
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
    ];
    const month = monthMatch
      ? months.indexOf(monthMatch[1].slice(0, 3).toLowerCase()) + 1
      : 1;
    return (
      String(y).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-01"
    );
  }
  return "";
}

// Table schemas almost never change, but fetching them is a Catalyst round trip on
// every budget GET. Keep a successful answer for a few minutes per warm instance.
const COLUMN_CACHE = new Map();
const COLUMN_CACHE_MS = 5 * 60 * 1000;
async function getColumnNames(table) {
  const startedAt = Date.now();
  const cacheKey = String(
    (table && (table.identifier || table._identifier)) || "",
  );
  const cached = cacheKey && COLUMN_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < COLUMN_CACHE_MS) return cached.names;
  try {
    const columns = await table.getAllColumns();
    const names = new Set(
      (columns || [])
        .map((column) => String(column.column_name || column.name || "").trim())
        .filter(Boolean),
    );
    if (cacheKey && names.size)
      COLUMN_CACHE.set(cacheKey, { at: Date.now(), names });
    return names.size ? names : null;
  } catch (_) {
    return null;
  } finally {
    WRITE_STATS.columnsMs = Math.max(
      WRITE_STATS.columnsMs || 0,
      Date.now() - startedAt,
    );
  }
}

function pickColumn(columns, candidates, fallback) {
  if (!columns) return fallback;
  return candidates.find((name) => columns.has(name)) || fallback;
}

async function calculateBudgetBases(
  app,
  bundle,
  techEdOwners = [],
  sourceRows,
  selectedLocation = "",
  selectedCycleType = "",
) {
  // Reuse the single serialized source-table read set for both calculations
  // and owner/employee roster construction. Do not start parallel Data Store
  // scans: Catalyst COMPONENT limits can reject overlapping paged requests.
  const {
    appraisalRows,
    masterEmployeeRows,
    payrollRows,
    cycleRows,
    eligibilityRows,
    locationRows = [],
  } = sourceRows;
  if (
    !appraisalRows.length &&
    String(selectedCycleType || "").trim().toLowerCase() !== "exceptional"
  ) {
    throw new Error(
      "Appraisal_Sheet returned no rows; cannot calculate budget bases.",
    );
  }
  // Same rule as employeesapi: Appraisal_Sheet first, Employee_Master as the
  // fallback (Comp Manager = director when the sheet has no comp_manager).
  const masterByEmployee = new Map();
  const masterByRowId = new Map();
  const masterByName = new Map();
  masterEmployeeRows.forEach((row) => {
    const empId = String(
      firstValue(row, ["emp_id", "empId", "employee_id"]) || "",
    ).trim();
    const name = String(
      firstValue(row, ["emp_name", "employee_name", "name"]) || "",
    ).trim();
    const rowId = idOf(row);
    if (empId) masterByEmployee.set(empId.toLowerCase(), row);
    if (rowId) masterByRowId.set(rowId, row);
    if (name) masterByName.set(name.toLowerCase(), row);
  });
  // Appraisal_Sheet assignment columns can contain Employee_Master.ROWID
  // foreign keys. Budget_Distribution stores stable business employee IDs.
  const resolvePersonId = (raw) => {
    const value =
      raw && typeof raw === "object"
        ? raw.ROWID ||
          raw.rowid ||
          raw.id ||
          raw.value ||
          raw.display_value ||
          raw.name ||
          ""
        : raw;
    const text = String(value || "").trim();
    if (!text) return "";
    const split = text.split(/\s+-\s+/);
    if (split.length > 1) return split[0].trim();
    const person =
      masterByRowId.get(text) ||
      masterByEmployee.get(text.toLowerCase()) ||
      masterByName.get(text.toLowerCase());
    return person
      ? String(
          firstValue(person, ["emp_id", "empId", "employee_id"]) ||
            idOf(person) ||
            text,
        ).trim()
      : text;
  };

  const cycleById = new Map(
    cycleRows.map((cycle) => [cycleIdOf(cycle), cycle]).filter(([id]) => id),
  );
  const cycleByName = new Map(
    cycleRows
      .map((cycle) => [cycleNameOf(cycle).toLowerCase(), cycle])
      .filter(([name]) => name),
  );

  // Appraisal_Sheet can retain rows from closed cycles. Restrict the budget
  // roster to rows for the current Active cycle so old rows/duplicates cannot
  // inflate the Org Budget Base.
  const isActiveCycle = (cycle) =>
    String(
      firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
    )
      .trim()
      .toLowerCase() === "active" &&
    ![true, "true", "1", "yes"].includes(
      typeof firstValue(cycle, ["archived", "is_archived", "isArchived"]) ===
        "string"
        ? String(firstValue(cycle, ["archived", "is_archived", "isArchived"]))
            .trim()
            .toLowerCase()
        : firstValue(cycle, ["archived", "is_archived", "isArchived"]),
    );
  // Budget_Master's selected cycle is the authority for the budget screen.
  // Do not accidentally calculate from another Active cycle when legacy data
  // has more than one active cycle row.
  const budgetCycleRefs = new Set(
    bundle.master
      .map((master) => cycleReference(master.appraisal_cycle_id).toLowerCase())
      .filter(Boolean),
  );
  const cycleAliasesFor = (cycle) => {
    const name = cycleNameOf(cycle);
    const location = locationText(
      firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
    );
    return [
      cycleIdOf(cycle),
      firstValue(cycle, [
        "id",
        "ID",
        "cycle_id",
        "appraisal_cycle_id",
        "cycleId",
        "appraisalCycleId",
      ]),
      name,
      firstValue(cycle, ["appraisal_year", "appraisalYear"]),
      location && name ? location + " - " + name : "",
    ]
      .map(cycleReference)
      .filter(Boolean)
      .map((ref) => ref.trim().toLowerCase());
  };
  const hasBudgetMaster = (cycle) =>
    cycleAliasesFor(cycle).some((ref) => budgetCycleRefs.has(ref));
  // Every cycle is location-scoped. Select the Active cycle linked to its own
  // Budget_Master record; do not privilege a legacy unscoped cycle.
  const requestedLocation = String(selectedLocation || "").trim();
  const hasLocationSelection = Boolean(requestedLocation);
  const allLocationsSelected =
    hasLocationSelection &&
    ["all", "all locations"].includes(requestedLocation.toLowerCase());
  const normalizeLocationKey = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const locationText = (raw) => {
    if (raw && typeof raw === "object") {
      return String(
        raw.location_name ||
          raw.location_code ||
          raw.name ||
          raw.display_value ||
          raw.value ||
          raw.ROWID ||
          raw.rowid ||
          raw.id ||
          "",
      ).trim();
    }
    return String(raw || "").trim();
  };
  const locationAliases = new Set(
    hasLocationSelection && !allLocationsSelected
      ? [requestedLocation].map(normalizeLocationKey).filter(Boolean)
      : [],
  );
  // Resolve Location Master aliases when the caller explicitly selects a
  // location. If it does not, the single Active cycle linked to Budget_Master
  // is authoritative; this keeps the one-Active-cycle workflow working even
  // when the budget request does not carry a location query parameter.
  const addLocationAliases = (location) => {
    if (!location) return;
    const aliases = [
      firstValue(location, ["location_name", "name", "location"]),
      firstValue(location, ["location_code", "code", "short_code"]),
      idOf(location),
    ]
      .map(normalizeLocationKey)
      .filter(Boolean);
    aliases.forEach((alias) => locationAliases.add(alias));
  };
  if (hasLocationSelection && !allLocationsSelected) {
    const matchedLocation = locationRows.find((location) => {
      const aliases = [
        firstValue(location, ["location_name", "name", "location"]),
        firstValue(location, ["location_code", "code", "short_code"]),
        idOf(location),
      ]
        .map(normalizeLocationKey)
        .filter(Boolean);
      return aliases.some((alias) => locationAliases.has(alias));
    });
    addLocationAliases(matchedLocation);
  }
  // Cycle type chosen in the header (Annual, Mid-Year, Exceptional, New Joiner).
  // When the request names none, every type is considered as before.
  const requestedCycleType = String(selectedCycleType || "")
    .trim()
    .toLowerCase();
  const cycleTypeOfBudgetCycle = (cycle) => {
    const explicit = String(
      firstValue(cycle, ["cycle_type", "type", "cycleType"]) || "",
    )
      .trim()
      .toLowerCase();
    const name = cycleNameOf(cycle)
      .replace(/^.+?\s+-\s+(?=(annual|mid-year|exceptional|new joiner)\b)/i, "")
      .trim()
      .toLowerCase();
    const source = explicit || name;
    const match = source.match(/\b(annual|mid-year|exceptional|new joiner)\b/);
    return match ? match[1] : "annual";
  };
  const matchesBudgetLocation = (cycle) => {
    // Resolve the selected active cycle independently of Budget_Master. A newly
    // created cycle must still be discoverable before its first budget row exists.
    if (
      requestedCycleType &&
      cycleTypeOfBudgetCycle(cycle) !== requestedCycleType.toLowerCase()
    )
      return false;
    const cycleLocation = (
      locationText(
        firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
      ) || "All"
    ).toLowerCase();
    const normalizedCycleLocation =
      !cycleLocation || ["all", "all locations"].includes(cycleLocation)
        ? "all"
        : normalizeLocationKey(cycleLocation);
    if (!hasLocationSelection) return true;
    if (allLocationsSelected) return normalizedCycleLocation === "all";
    return locationAliases.has(normalizedCycleLocation);
  };
  const activeSheetCycle =
    cycleRows.find(
      (cycle) => isActiveCycle(cycle) && matchesBudgetLocation(cycle),
    ) ||
    cycleRows
      .filter(
        (cycle) =>
          String(
            firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) ||
              "",
          )
            .trim()
            .toLowerCase() === "closed" &&
          ![true, 1, "true", "1", "yes"].includes(
            typeof firstValue(cycle, [
              "archived",
              "is_archived",
              "isArchived",
            ]) === "string"
              ? String(
                  firstValue(cycle, ["archived", "is_archived", "isArchived"]),
                )
                  .trim()
                  .toLowerCase()
              : firstValue(cycle, ["archived", "is_archived", "isArchived"]),
          ) &&
          ![true, 1, "true", "1", "yes"].includes(
            typeof firstValue(cycle, ["hidden", "is_hidden"]) === "string"
              ? String(firstValue(cycle, ["hidden", "is_hidden"]))
                  .trim()
                  .toLowerCase()
              : firstValue(cycle, ["hidden", "is_hidden"]),
          ) &&
          matchesBudgetLocation(cycle),
      )
      .sort((a, b) => cycleRank(b) - cycleRank(a))[0] ||
    null;
  const activeCycleLocation = locationText(
    firstValue(activeSheetCycle, [
      "location",
      "cycle_location",
      "cycleLocation",
    ]),
  );
  const activeCycleIsLocationScoped =
    Boolean(activeCycleLocation) &&
    !["all", "all locations"].includes(activeCycleLocation.toLowerCase());
  if (!hasLocationSelection && activeCycleIsLocationScoped) {
    const normalizedActiveLocation = normalizeLocationKey(activeCycleLocation);
    locationAliases.add(normalizedActiveLocation);
    const matchedLocation = locationRows.find((location) => {
      const aliases = [
        firstValue(location, ["location_name", "name", "location"]),
        firstValue(location, ["location_code", "code", "short_code"]),
        idOf(location),
      ]
        .map(normalizeLocationKey)
        .filter(Boolean);
      return aliases.includes(normalizedActiveLocation);
    });
    addLocationAliases(matchedLocation);
  }
  const activeSheetCycleId = activeSheetCycle
    ? cycleIdOf(activeSheetCycle)
    : "";
  const activeSheetCycleName = activeSheetCycle
    ? cycleNameOf(activeSheetCycle)
    : "";

  // Every active location/cycle needs its own Budget_Master parent row. Older
  // code required that row before it could discover the active cycle, leaving
  // new cycles with an empty roster and a zero Org Budget Base. Create only the
  // missing parent; never reset an existing budget percentage or allocation.
  if (
    activeSheetCycle &&
    !bundle.master.some((master) =>
      cycleAliasesFor(activeSheetCycle).includes(
        cycleReference(master.appraisal_cycle_id).trim().toLowerCase(),
      ),
    )
  ) {
    const createdMaster = await app.datastore().table(TABLES.master).insertRow({
      appraisal_cycle_id: activeSheetCycleId,
      budget_percentage: 0,
      budget_utilized: 0,
      org_budget_base: 0,
      calculated_budget: 0,
      applied_budget: 0,
    });
    const mappedMaster = mapMaster(createdMaster);
    bundle.master.push(mappedMaster);
    if (bundle.raw?.master)
      bundle.raw.master.set(mappedMaster.id, createdMaster);
  }
  // Exceptional Budget is a fixed-amount Org -> Tech-Ed allocation.
  // Do not run Annual's Appraisal_Sheet percentage/base recalculation here:
  // it would overwrite the HR-entered Org amount and Tech-Ed allocations.
  if (requestedCycleType === "exceptional") {
    const exceptionalAliases = new Set(
      activeSheetCycle ? cycleAliasesFor(activeSheetCycle) : [],
    );
    bundle.master = (bundle.master || []).filter((row) =>
      exceptionalAliases.has(
        cycleReference(row.appraisal_cycle_id).trim().toLowerCase(),
      ),
    );
    bundle.techEd = (bundle.techEd || []).filter((row) =>
      exceptionalAliases.has(
        cycleReference(row.appraisal_cycle_id).trim().toLowerCase(),
      ),
    );

    // Exceptional utilisation comes from the Exceptional appraisal and
    // consolidated PB/RB records, never from the Annual Appraisal_Sheet.
    const exceptionalAppraisals = await getAllRows(app, "Exceptional_Appraisal_Sheet");
    const exceptionalBonuses = await getAllRows(app, "Exceptional_Bonus_Details");
    const masterByEmployeeId = new Map();
    const masterByRowId = new Map();
    masterEmployeeRows.forEach((employee) => {
      const empId = String(firstValue(employee, ["emp_id", "employee_id", "empId"]) || "").trim().toLowerCase();
      const rowId = idOf(employee);
      if (empId) masterByEmployeeId.set(empId, employee);
      if (rowId) masterByRowId.set(rowId, employee);
    });
    const employeeIdOf = (row) =>
      String(firstValue(row, ["emp_id", "employee_id", "employeeId", "empId"]) || "").trim();
    const masterForExceptionalEmployee = (row) => {
      const raw = referenceText(firstValue(row, ["employee_id", "employee_master_id", "emp_id"]));
      const empId = employeeIdOf(row).toLowerCase();
      return masterByEmployeeId.get(empId) || masterByEmployeeId.get(raw.toLowerCase()) || masterByRowId.get(raw) || null;
    };
    const techEdIdForEmployee = (row) => {
      const master = masterForExceptionalEmployee(row);
      const raw = referenceText(
        firstValue(row, ["appraiser_tech_ed", "appraiser_tech_ed_id", "tech_ed_id", "tech_ed"]) ||
        firstValue(master, ["appraiser_tech_ed", "appraiser_tech_ed_id", "appraiser_teched", "tech_ed_id", "tech_ed"]),
      );
      if (!raw) return "";
      const parts = raw.split(/\s+-\s+/);
      const linked = masterByRowId.get(raw) ||
        masterByEmployeeId.get(parts[0].toLowerCase()) ||
        masterEmployeeRows.find((employee) =>
          String(firstValue(employee, ["emp_name", "employee_name", "name"]) || "").trim().toLowerCase() ===
          (parts.length > 1 ? parts.slice(1).join(" - ") : raw).toLowerCase(),
        );
      return String(firstValue(linked, ["emp_id", "employee_id", "empId"]) || parts[0] || raw).trim();
    };
    // Only appraisals that are Approved, or sent for approval / sent back
    // (reserved), use the budget. Draft is pipeline only, and Rejected /
    // Withdrawn money is released.
    const COUNTED_EXCEPTIONAL_STATUSES = new Set(["approved", "pending approval", "in approval", "sent back"]);
    const exceptionalStatusByEmployee = new Map();
    exceptionalAppraisals.forEach((row) => {
      const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
      if (!exceptionalAliases.has(cycleRef)) return;
      const employeeId = employeeIdOf(row).toLowerCase();
      if (employeeId) exceptionalStatusByEmployee.set(employeeId, String(row.appraisal_status || "").trim().toLowerCase());
    });
    const countsTowardExceptionalBudget = (employeeId) =>
      COUNTED_EXCEPTIONAL_STATUSES.has(exceptionalStatusByEmployee.get(employeeId) || "draft");
    const utilizationByEmployee = new Map();
    exceptionalBonuses.forEach((row) => {
      const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
      if (!exceptionalAliases.has(cycleRef)) return;
      if (String(row.record_type || "").trim().toUpperCase() !== "CONSOLIDATED") return;
      const employeeId = employeeIdOf(row).toLowerCase();
      if (!employeeId || !countsTowardExceptionalBudget(employeeId)) return;
      utilizationByEmployee.set(employeeId, n(row.budget_delta));
    });
    // If a consolidated bonus row has not been saved yet, retain the appraisal
    // hike amount as the minimum known Exceptional utilisation.
    exceptionalAppraisals.forEach((row) => {
      const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
      if (!exceptionalAliases.has(cycleRef)) return;
      const employeeId = employeeIdOf(row).toLowerCase();
      if (!employeeId || utilizationByEmployee.has(employeeId) || !countsTowardExceptionalBudget(employeeId)) return;
      utilizationByEmployee.set(employeeId, n(row.hike_amount));
    });
    const utilizedByTechEd = new Map();
    for (const [employeeId, utilized] of utilizationByEmployee) {
      const source = exceptionalAppraisals.find((row) =>
        exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()) &&
        employeeIdOf(row).toLowerCase() === employeeId,
      ) || exceptionalBonuses.find((row) =>
        exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()) &&
        employeeIdOf(row).toLowerCase() === employeeId &&
        String(row.record_type || "").trim().toUpperCase() === "CONSOLIDATED",
      );
      if (!source) continue;
      const techEdId = techEdIdForEmployee(source);
      if (!techEdId) continue;
      const key = ownerKey(techEdId);
      utilizedByTechEd.set(key, (utilizedByTechEd.get(key) || 0) + utilized);
    }
    const distributionTable = app.datastore().table(TABLES.distribution);
    let orgUtilized = 0;
    for (const row of bundle.techEd) {
      const techKey = ownerKey(row.appraiser_tech_ed_id);
      const utilized = utilizedByTechEd.get(techKey) || 0;
      orgUtilized += utilized;
      if (Math.abs(n(row.total_utilization) - utilized) > 0.01) {
        await distributionTable.updateRow({
          ROWID: row.id,
          total_utilization: utilized,
        });
      }
      row.total_utilization = utilized;
    }
    const master = bundle.master.find((row) =>
      exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()),
    );
    if (master) {
      if (Math.abs(n(master.budget_utilized) - orgUtilized) > 0.01) {
        await app.datastore().table(TABLES.master).updateRow({
          ROWID: master.id,
          budget_utilized: orgUtilized,
        });
      }
      master.budget_utilized = orgUtilized;
    }

    // Comp Manager distribution is intentionally not part of Exceptional Budget.
    bundle.compManager = [];
    bundle.employeeRoster = [];
    bundle.active_appraisal_cycle_id = activeSheetCycleId;
    bundle.diagnostics = {
      cycleType: "Exceptional",
      allocationModel: "fixed-amount",
      orgBudgetRows: bundle.master.length,
      techEdAllocations: bundle.techEd.length,
      exceptionalEmployeesWithUtilization: utilizationByEmployee.size,
    };
    return bundle;
  }

  const sheetCycleFields = [
    "cycle_id",
    "appraisal_cycle_id",
    "appraisal_cycle_name",
    "cycleId",
    "appraisalCycleId",
    "appraisalCycleName",
    "cycle",
    "appraisal_cycle",
    "appraisal_id",
    "appraisalId",
    "cycle_master_id",
    "appraisal_cycle_master_id",
  ];
  const sheetCycleReferences = (row) =>
    sheetCycleFields
      .map((field) => cycleReference(row && row[field]))
      .filter(Boolean)
      .map((ref) => ref.trim().toLowerCase());
  const activeSheetCycleAliases = new Set(
    activeSheetCycle ? cycleAliasesFor(activeSheetCycle) : [],
  );
  const cycleScopedSheetRows = activeSheetCycle
    ? appraisalRows.filter((row) =>
        sheetCycleReferences(row).some((ref) =>
          activeSheetCycleAliases.has(ref),
        ),
      )
    : [];
  // Legacy deployments may have one sheet roster with no cycle key. Use that
  // only when the Active cycle has no explicitly tagged rows.
  const hasCycleTaggedSheetRows = appraisalRows.some(
    (row) => sheetCycleReferences(row).length > 0,
  );
  const unscopedSheetRows = appraisalRows.filter(
    (row) => sheetCycleReferences(row).length === 0,
  );
  // Appraisal_Sheet is the generated roster for the active appraisal cycle in
  // this deployment. Some existing rows store cycle references in legacy formats
  // that do not exactly match the cycle master ID/name. If strict matching yields
  // no rows, do not silently treat the roster as empty (which zeroes Org Budget
  // Base and team headcounts); use the available generated sheet rows instead.
  let currentAppraisalRows = !activeSheetCycle
    ? []
    : cycleScopedSheetRows.length
      ? cycleScopedSheetRows
      : !hasCycleTaggedSheetRows
        ? unscopedSheetRows
        : [];

  const employeeKeyFor = (raw) => {
    const identity = normalizedIdentity(raw);
    if (!identity) return "";
    const master =
      masterByRowId.get(identity) ||
      masterByEmployee.get(identity) ||
      masterByName.get(identity);
    return String(
      master
        ? firstValue(master, ["emp_id", "empId", "employee_id"]) || idOf(master)
        : identity,
    )
      .trim()
      .toLowerCase();
  };

  // Location cycles created from an already-configured Annual cycle reuse that
  // original cycle's Appraisal_Sheet/payroll history. If the new cycle has no
  // separately tagged sheet rows yet, reuse only the matching location's rows
  // from the unscoped source cycle; never borrow another location's employees.
  if (
    activeSheetCycle &&
    !currentAppraisalRows.length &&
    (activeCycleIsLocationScoped ||
      (hasLocationSelection && !allLocationsSelected))
  ) {
    const cycleLocation = locationText(
      firstValue(activeSheetCycle, [
        "location",
        "cycle_location",
        "cycleLocation",
      ]),
    );
    const currentName = cycleNameOf(activeSheetCycle);
    const canonicalName = currentName
      .toLowerCase()
      .startsWith((cycleLocation + " - ").toLowerCase())
      ? currentName.slice(cycleLocation.length + 3)
      : currentName;
    const sourceCycle = cycleRows.find((candidate) => {
      const candidateLocation = locationText(
        firstValue(candidate, ["location", "cycle_location", "cycleLocation"]),
      );
      const candidateLocationKey = normalizeLocationKey(candidateLocation);
      const candidateIsUnscoped =
        !candidateLocation ||
        ["all", "alllocations"].includes(candidateLocationKey);
      return (
        isReusableSharedSourceCycle(candidate) &&
        candidateIsUnscoped &&
        cycleYearOf(candidate) === cycleYearOf(activeSheetCycle) &&
        cycleNameOf(candidate).toLowerCase() === canonicalName.toLowerCase()
      );
    });
    if (sourceCycle) {
      const sourceId = cycleIdOf(sourceCycle);
      const sourceName = cycleNameOf(sourceCycle).toLowerCase();
      const sourceCycleAliases = new Set(cycleAliasesFor(sourceCycle));
      currentAppraisalRows = appraisalRows.filter((row) => {
        const references = sheetCycleReferences(row);
        if (!references.some((reference) => sourceCycleAliases.has(reference)))
          return false;
        const empId = employeeKeyFor(
          firstValue(row, ["emp_id", "empId", "employee_id", "employeeId"]),
        );
        const masterRow = masterByEmployee.get(empId) || {};
        const rawEmployeeLocation =
          firstValue(row, [
            "location",
            "work_location",
            "location_name",
            "location_code",
          ]) ||
          firstValue(masterRow, [
            "location",
            "work_location",
            "location_name",
            "location_code",
          ]);
        return locationAliases.has(
          normalizeLocationKey(locationText(rawEmployeeLocation)),
        );
      });
    }
  }

  // Scope roster membership to this function's Appraisal_Sheet read. The
  // similarly named appraisalById map belongs to readEmployeeRoster and is
  // not in scope here.
  const appraisalEmployeeIds = new Set(
    currentAppraisalRows
      .map((row) => {
        const rawId = String(
          firstValue(row, [
            "emp_id",
            "empId",
            "employee_id",
            "employeeId",
            "employee_id_text",
          ]) || idOf(row),
        ).trim();
        return employeeKeyFor(rawId);
      })
      .filter(Boolean),
  );
  const cycleReferenceForRow = (row) =>
    cycleReference(
      firstValue(row, [
        "appraisal_cycle_name",
        "appraisal_cycle_id",
        "appraisalCycleId",
        "cycle_id",
        "appraisalCycleName",
        "cycle_name",
      ]),
    );
  const currentCycleFor = (cycleId) =>
    cycleById.get(String(cycleId)) ||
    cycleByName.get(String(cycleId).toLowerCase()) ||
    null;
  const cycleMatchesEmployeeLocation = (
    cycle,
    employeeMasterRow,
    fallbackLocation = "",
  ) => {
    const masterLocationValues = [
      "location",
      "work_location",
      "location_name",
      "location_code",
      "emp_location",
      "system_location",
      "location_id",
      "work_location_id",
      "system_location_id",
    ]
      .map((field) =>
        normalizeLocationKey(
          locationText(firstValue(employeeMasterRow, [field])),
        ),
      )
      .filter(Boolean);
    const employeeLocationAliases = new Set(masterLocationValues);
    if (employeeLocationAliases.size) {
      const locationRecord = locationRows.find((location) => {
        const aliases = [
          firstValue(location, ["location_name", "name", "location"]),
          firstValue(location, ["location_code", "code", "short_code"]),
          idOf(location),
        ].map(normalizeLocationKey);
        return masterLocationValues.some((masterAlias) =>
          aliases.includes(masterAlias),
        );
      });
      if (locationRecord) {
        [
          firstValue(locationRecord, ["location_name", "name", "location"]),
          firstValue(locationRecord, ["location_code", "code", "short_code"]),
          idOf(locationRecord),
        ]
          .map(normalizeLocationKey)
          .filter(Boolean)
          .forEach((alias) => employeeLocationAliases.add(alias));
      }
    } else if (fallbackLocation) {
      employeeLocationAliases.add(normalizeLocationKey(fallbackLocation));
    }
    const candidateLocation = normalizeLocationKey(
      locationText(
        firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
      ),
    );
    return (
      !candidateLocation ||
      ["all", "alllocations"].includes(candidateLocation) ||
      employeeLocationAliases.has(candidateLocation)
    );
  };
  const previousCycleFor = (cycleId, employeeMasterRow = {}) => {
    const current = currentCycleFor(cycleId);
    if (!current) return null;
    const currentLocation = locationText(
      firstValue(current, ["location", "cycle_location", "cycleLocation"]),
    );
    const currentName = cycleNameOf(current);
    const canonicalName =
      currentLocation &&
      currentName
        .toLowerCase()
        .startsWith((currentLocation + " - ").toLowerCase())
        ? currentName.slice(currentLocation.length + 3)
        : currentName;
    // A location-specific Annual 2027 cycle continues the original Annual 2027
    // source cycle. Reuse that same-year source before considering older cycles.
    if (currentLocation && canonicalName) {
      const sameYearSource = cycleRows.find((candidate) => {
        const candidateLocation = locationText(
          firstValue(candidate, [
            "location",
            "cycle_location",
            "cycleLocation",
          ]),
        ).toLowerCase();
        const candidateIsUnscoped =
          !candidateLocation ||
          ["all", "all locations", "alllocations"].includes(candidateLocation);
        return (
          isReusableSharedSourceCycle(candidate) &&
          candidateIsUnscoped &&
          cycleYearOf(candidate) === cycleYearOf(current) &&
          cycleNameOf(candidate).toLowerCase() === canonicalName.toLowerCase()
        );
      });
      if (sameYearSource) return sameYearSource;
    }
    const earlier = cycleRows
      .filter(
        (cycle) =>
          isHistoricalCycle(cycle) &&
          /\bannual\b/i.test(cycleNameOf(cycle)) &&
          !/new[\s_-]*joiners?/i.test(cycleNameOf(cycle)),
      )
      .filter(
        (cycle) =>
          isPreviousCycleOf(cycle, current) &&
          cycleMatchesEmployeeLocation(
            cycle,
            employeeMasterRow,
            currentLocation,
          ),
      )
      .sort((a, b) => cycleRank(b) - cycleRank(a));
    return earlier[0] || null;
  };
  const historyRowsByCycleAndEmployee = new Map();
  payrollRows.forEach((historyRow) => {
    const employeeKey = employeeKeyFor(
      firstValue(historyRow, ["emp_id", "employee_id", "emp_code", "empId"]),
    );
    const cycleRef = cycleReferenceForRow(historyRow);
    const referencedCycle =
      cycleById.get(cycleRef) || cycleByName.get(cycleRef.toLowerCase());
    const cycleKey = referencedCycle
      ? cycleIdOf(referencedCycle) || cycleNameOf(referencedCycle).toLowerCase()
      : cycleRef.toLowerCase();
    if (!employeeKey || !cycleKey) return;
    const key = cycleKey + "::" + employeeKey;
    // Match Appraisal Sheet enrichment: a newer blank/invalid payroll row must
    // not hide an older usable Total CTC with Rewards for the same employee/cycle.
    if (previousCtc(historyRow) === null) return;
    const previous = historyRowsByCycleAndEmployee.get(key);
    const rowTime = String(
      historyRow.MODIFIEDTIME ||
        historyRow.CREATEDTIME ||
        historyRow.ROWID ||
        "",
    );
    const previousTime = previous
      ? String(
          previous.MODIFIEDTIME || previous.CREATEDTIME || previous.ROWID || "",
        )
      : "";
    if (
      !previous ||
      rowTime.localeCompare(previousTime, undefined, { numeric: true }) >= 0
    )
      historyRowsByCycleAndEmployee.set(key, historyRow);
  });

  // Keep a separate latest-payroll index for previous-year bonus fields.
  // A payroll row can have valid PB/RB values even when its CTC total/components
  // are blank, so do not discard it using the CTC-only validation above.
  const payrollRowsByCycleAndEmployee = new Map();
  payrollRows.forEach((historyRow) => {
    const employeeKey = employeeKeyFor(
      firstValue(historyRow, ["emp_id", "employee_id", "emp_code", "empId"]),
    );
    const cycleRef = cycleReferenceForRow(historyRow);
    const referencedCycle =
      cycleById.get(cycleRef) || cycleByName.get(cycleRef.toLowerCase());
    const cycleKey = referencedCycle
      ? cycleIdOf(referencedCycle) || cycleNameOf(referencedCycle).toLowerCase()
      : cycleRef.toLowerCase();
    if (!employeeKey || !cycleKey) return;
    const key = cycleKey + "::" + employeeKey;
    const previous = payrollRowsByCycleAndEmployee.get(key);
    const rowTime = String(
      historyRow.MODIFIEDTIME ||
        historyRow.CREATEDTIME ||
        historyRow.ROWID ||
        "",
    );
    const previousTime = previous
      ? String(
          previous.MODIFIEDTIME || previous.CREATEDTIME || previous.ROWID || "",
        )
      : "";
    if (
      !previous ||
      rowTime.localeCompare(previousTime, undefined, { numeric: true }) >= 0
    ) {
      payrollRowsByCycleAndEmployee.set(key, historyRow);
    }
  });

  // The active / previous cycle is the same for every row: work it out once
  // (it was recomputed - a cycle sort included - for each of thousands of rows).
  // The selected location's Budget_Master-linked Active cycle is the
  // only valid current cycle for this request. Never choose the first Active
  // cycle globally: several location cycles are intentionally Active together.
  const activeCycleRow = activeSheetCycle || null;
  const currentCycleId =
    cycleIdOf(activeCycleRow) ||
    String(bundle.master[0]?.appraisal_cycle_id || "");
  const currentCycle = currentCycleFor(currentCycleId);
  const currentCycleName = cycleNameOf(currentCycle) || currentCycleId;
  const currentYearFull = currentCycleName.match(/(?:19|20)\d{2}/);
  const currentYearShort = currentCycleName.match(
    /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s]*(\d{2})/i,
  );
  const currentYear = currentYearFull
    ? currentYearFull[0]
    : currentYearShort
      ? "20" + currentYearShort[1]
      : currentCycleName;

  // ---------------------------------------------------------------------
  // Appraisal Sheet parity: "Previous Total Rewards".
  //
  // Org Budget Base MUST equal the sum of the Previous Total Rewards column
  // shown on the Appraisal Sheet. The sheet (employeesapi) resolves that
  // number per employee as:
  //   1. shared-source-cycle payroll (location cycles), if its CTC > 0
  //   2. same-year archived New Joiner payroll, if its CTC > 0
  //   3. the employee's top-ranked archived PREVIOUS cycle payroll of ANY
  //      type (latest row of that cycle; a blank latest row is NOT skipped)
  //   4. the sheet row's own current Total CTC with Rewards
  // Earlier code here used its own chain (Annual-only previous cycle, older
  // payroll rows skipping blanks, current-cycle payroll, stale stored sheet
  // value...), which drifted from the sheet and inflated the base.
  // ---------------------------------------------------------------------
  const parityCurrentCycle = activeCycleRow || currentCycle || null;
  const parityCurrentId = String(currentCycleId || "").trim();
  const parityCurrentRank = parityCurrentCycle
    ? cycleRank(parityCurrentCycle)
    : 0;
  const parityCurrentIsExceptional = Boolean(
    parityCurrentCycle &&
    /\bexceptional\b/i.test(cycleNameOf(parityCurrentCycle)),
  );
  const parityYearOf = (cycle) =>
    (cycleNameOf(cycle).match(/(?:19|20)\d{2}/) || [""])[0];
  const parityLocationText = (raw) => {
    if (raw && typeof raw === "object") {
      return String(
        raw.location_name ||
          raw.location_code ||
          raw.name ||
          raw.display_value ||
          raw.value ||
          raw.ROWID ||
          raw.rowid ||
          raw.id ||
          "",
      ).trim();
    }
    return String(raw || "").trim();
  };
  const parityLocationOf = (cycle) =>
    parityLocationText(
      firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
    ).toLowerCase();
  const parityLocationAliases = (raw) => {
    const value = parityLocationText(raw);
    if (!value) return new Set();
    const key = (item) => normalizeLocationKey(item);
    const candidates = new Set(
      [key(value), ...value.split(/[\s,;|\/()\[\]{}-]+/).map(key)].filter(
        Boolean,
      ),
    );
    const aliases = new Set(candidates);
    locationRows.forEach((location) => {
      const rowAliases = [
        firstValue(location, ["location_name", "name", "location"]),
        firstValue(location, ["location_code", "code", "short_code"]),
        idOf(location),
      ]
        .map(key)
        .filter(Boolean);
      if (rowAliases.some((alias) => candidates.has(alias))) {
        rowAliases.forEach((alias) => aliases.add(alias));
      }
    });
    return aliases;
  };
  const parityIsUnscoped = (location) =>
    !location || ["all", "all locations", "alllocations"].includes(location);
  const parityCanonicalName = (cycle) => {
    const name = cycleNameOf(cycle);
    const location = locationText(
      firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
    );
    const prefix = location ? location + " - " : "";
    if (prefix && name.toLowerCase().startsWith(prefix.toLowerCase()))
      return name.slice(prefix.length).trim().toLowerCase();
    return name
      .replace(/^All Locations\s+-\s+/i, "")
      .trim()
      .toLowerCase();
  };
  const parityCurrentLocation = parityLocationOf(parityCurrentCycle);
  const paritySharedSourceCycle =
    parityCurrentCycle &&
    parityCurrentLocation &&
    !parityIsUnscoped(parityCurrentLocation)
      ? cycleRows.find(
          (candidate) =>
            parityIsUnscoped(parityLocationOf(candidate)) &&
            isHistoricalCycle(candidate) &&
            parityYearOf(candidate) === parityYearOf(parityCurrentCycle) &&
            parityCanonicalName(candidate) ===
              parityCanonicalName(parityCurrentCycle),
        ) || null
      : null;
  const paritySharedSourceId = paritySharedSourceCycle
    ? cycleIdOf(paritySharedSourceCycle)
    : "";
  const parityIsPreviousCycle = (cycle, rank) => {
    if (parityCurrentRank <= 0 || rank < parityCurrentRank) return true;
    if (!parityCurrentIsExceptional || !cycle) return false;
    if (cycleIdOf(cycle) === parityCurrentId) return false;
    const year = Number(parityYearOf(cycle));
    return (
      /\bannual\b/i.test(cycleNameOf(cycle)) &&
      year > 0 &&
      year <= Number(currentYear)
    );
  };
  const parityEmployeeLocations = (masterRow) => {
    const aliases = new Set();
    [
      "location",
      "location_name",
      "location_code",
      "work_location",
      "emp_location",
      "system_location",
      "location_id",
      "work_location_id",
      "system_location_id",
    ].forEach((field) => {
      parityLocationAliases(firstValue(masterRow, [field])).forEach((alias) =>
        aliases.add(alias),
      );
    });
    if (aliases.size) return aliases;
    return parityLocationAliases(parityCurrentLocation);
  };
  const parityLocationMatches = (cycle, masterRow) => {
    const location = parityLocationOf(cycle);
    if (parityIsUnscoped(location)) return true;
    const cycleAliases = parityLocationAliases(location);
    const employeeAliases = parityEmployeeLocations(masterRow);
    return [...cycleAliases].some((alias) => employeeAliases.has(alias));
  };
  // employee key -> Map(cycle id -> latest payroll row of that cycle)
  const parityPayrollByEmployee = new Map();
  payrollRows.forEach((record) => {
    const employeeKey = employeeKeyFor(
      firstValue(record, ["emp_id", "employee_id", "emp_code", "empId"]),
    );
    const cycleRef = cycleReferenceForRow(record);
    if (!employeeKey || !cycleRef) return;
    const cycle =
      cycleById.get(cycleRef) || cycleByName.get(cycleRef.toLowerCase());
    if (!cycle) return;
    const cycleKey = cycleIdOf(cycle) || cycleRef;
    const rowTime = String(
      record.MODIFIEDTIME || record.CREATEDTIME || record.ROWID || "",
    );
    const perCycle = parityPayrollByEmployee.get(employeeKey) || new Map();
    const existing = perCycle.get(cycleKey);
    if (
      !existing ||
      rowTime.localeCompare(existing.rowTime, undefined, { numeric: true }) > 0
    )
      perCycle.set(cycleKey, { row: record, rowTime, cycle, cycleKey });
    parityPayrollByEmployee.set(employeeKey, perCycle);
  });
  const parityNewestFirst = (a, b) =>
    cycleRank(b.cycle) - cycleRank(a.cycle) ||
    b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true });
  // Returns { value, source } exactly as the Appraisal Sheet would show it.
  const sheetParityPreviousCtc = (employeeKey, masterRow, sheetRowCtc) => {
    const items = Array.from(
      (parityPayrollByEmployee.get(employeeKey) || new Map()).values(),
    ).map((item) => ({
      ...item,
      locationMatches: parityLocationMatches(item.cycle, masterRow),
    }));
    const sharedSource = paritySharedSourceId
      ? items
          .filter((item) => item.cycleKey === paritySharedSourceId)
          .sort((a, b) =>
            b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
          )[0] || null
      : null;
    const sameYearNewJoiner =
      items
        .filter(
          (item) =>
            item.locationMatches &&
            /new[\s_-]*joiners?/i.test(cycleNameOf(item.cycle)) &&
            parityYearOf(item.cycle) !== "" &&
            parityYearOf(item.cycle) === String(currentYear) &&
            isHistoricalCycle(item.cycle) &&
            !["cancelled", "canceled"].includes(
              String(
                firstValue(item.cycle, [
                  "status",
                  "cycle_status",
                  "appraisal_status",
                ]) || "",
              )
                .trim()
                .toLowerCase(),
            ),
        )
        .sort(parityNewestFirst)[0] || null;
    const priorAnnual =
      items
        .filter(
          (item) =>
            item.locationMatches &&
            /\bannual\b/i.test(cycleNameOf(item.cycle)) &&
            parityIsPreviousCycle(item.cycle, cycleRank(item.cycle)) &&
            isHistoricalCycle(item.cycle),
        )
        .sort(parityNewestFirst)[0] || null;
    // Top-ranked archived previous cycle of any type (sheet's historyByEmployee).
    const prior =
      items
        .filter(
          (item) =>
            item.cycleKey !== parityCurrentId &&
            item.locationMatches &&
            isHistoricalCycle(item.cycle) &&
            parityIsPreviousCycle(item.cycle, cycleRank(item.cycle)),
        )
        .sort(parityNewestFirst)[0] || null;
    const currentPayroll = (
      parityPayrollByEmployee.get(employeeKey) || new Map()
    ).get(parityCurrentId);
    const selectedPayrollRow =
      sharedSource?.row ||
      sameYearNewJoiner?.row ||
      priorAnnual?.row ||
      currentPayroll?.row ||
      null;
    const selectedCtc = selectedPayrollRow
      ? previousCtc(selectedPayrollRow)
      : null;
    if (sharedSource && selectedCtc !== null && selectedCtc > 0)
      return { value: selectedCtc, source: "shared" };
    if (sameYearNewJoiner && selectedCtc !== null && selectedCtc > 0)
      return { value: selectedCtc, source: "new-joiner" };
    const priorCtc = prior ? previousCtc(prior.row) : null;
    if (priorCtc !== null && priorCtc > 0)
      return { value: priorCtc, source: "prior" };
    // Payroll history exists but its total is blank: the sheet shows the row's
    // own current CTC and does not reach back to an older payroll row.
    const hasHistory = Boolean(sharedSource || sameYearNewJoiner || prior);
    return {
      value: sheetRowCtc,
      source: hasHistory ? "current-after-history" : "current",
    };
  };

  const appraisalByEmployee = new Map();
  currentAppraisalRows.forEach((row) => {
    const rawEmployeeId = String(
      firstValue(row, [
        "emp_id",
        "empId",
        "employee_id",
        "employeeId",
        "employee_id_text",
      ]) || idOf(row),
    ).trim();
    const employeeId = employeeKeyFor(rawEmployeeId);
    if (!employeeId) return;
    const techEdFields = [
      "appraiser_tech_ed",
      "appraiser_tech_ed_appraisal_sheet",
      "appraiser_tech_ed_row_id",
      "appraiser_tech_ed_id",
      "appraiser_tech_ed",
      "appraiser_teched",
      "appraiserTechED",
      "appraiserTechEd",
      "tech_ed",
      "tech_ed_id",
      "techED",
      "techEd",
    ];
    const masterRow = masterByEmployee.get(employeeId) || {};
    // Prior cycle is employee-location specific: one location's archived cycle
    // must never become another location's payroll/history source.
    const previousCycle = previousCycleFor(currentCycleId, masterRow);
    const previousCycleId = previousCycle
      ? cycleIdOf(previousCycle) || cycleNameOf(previousCycle).toLowerCase()
      : "";
    const rawTechEd = referenceText(
      firstValue(row, techEdFields) ||
        firstValue(masterRow, techEdFields) ||
        "",
    );
    const techEd = resolvePersonId(rawTechEd);
    const rawCompManager = referenceText(
      firstValue(row, [
        "delegation_comp_manager",
        "delegation_comp_manager_id",
        "comp_manager",
        "comp_manager_id",
        "comp_manager_name",
        "comp_manager_emp_id",
        "compManager",
        "compManagerId",
      ]) ||
        firstValue(masterRow, [
          "delegation_comp_manager",
          "delegation_comp_manager_id",
          "comp_manager",
          "director",
        ]) ||
        "",
    );
    // Budget_Distribution_Comp stores the stable Employee ID. Appraisal
    // Sheet may hold a lookup ROWID or a display label, so resolve it before
    // building Tech-Ed + Comp Manager allocation keys.
    const compManager = resolvePersonId(rawCompManager);
    const managerLookup = rawCompManager.split(/\s+-\s+/)[0].trim();
    const managerRow =
      masterByRowId.get(rawCompManager) ||
      masterByEmployee.get(managerLookup.toLowerCase()) ||
      masterByRowId.get(managerLookup) ||
      masterByName.get(rawCompManager.toLowerCase());
    const managerId = String(
      managerRow
        ? firstValue(managerRow, ["emp_id", "empId", "employee_id"])
        : "",
    ).trim();
    const managerName = String(
      managerRow
        ? firstValue(managerRow, ["emp_name", "employee_name", "name"])
        : "",
    ).trim();
    const compManagerDisplay =
      managerId && managerName
        ? managerId + " - " + managerName
        : managerName || rawCompManager;
    const historyKey = previousCycleId + "::" + employeeId;
    const previousRecord = previousCycle
      ? historyRowsByCycleAndEmployee.get(historyKey) ||
        historyRowsByCycleAndEmployee.get(
          cycleNameOf(previousCycle).toLowerCase() + "::" + employeeId,
        )
      : null;
    const previousPayrollRecord = previousCycle
      ? payrollRowsByCycleAndEmployee.get(historyKey) ||
        payrollRowsByCycleAndEmployee.get(
          cycleNameOf(previousCycle).toLowerCase() + "::" + employeeId,
        )
      : null;
    // Match employeesapi's per-employee CTC source order. Employees who joined
    // during this appraisal year use their same-year closed New Joiner payroll
    // record first; all others use their latest closed Annual payroll record.
    const sameYearNewJoinerPayrollRecord =
      cycleRows
        .filter((candidate) => {
          const candidateName = cycleNameOf(candidate);
          const candidateYear = cycleYearOf(candidate);
          const candidateStatus = String(candidate.status || "")
            .trim()
            .toLowerCase();
          const hidden = [true, 1, "true", "1", "yes"].includes(
            typeof candidate.hidden === "string"
              ? candidate.hidden.trim().toLowerCase()
              : candidate.hidden,
          );
          // Same-year New Joiner payroll is a historical source only after the
          // cycle is explicitly archived.
          return (
            /new[\s_-]*joiners?/i.test(candidateName) &&
            candidateYear === currentYear &&
            cycleMatchesEmployeeLocation(
              candidate,
              masterRow,
              activeCycleIsLocationScoped ? activeCycleLocation : "",
            ) &&
            isHistoricalCycle(candidate) &&
            !hidden &&
            !["cancelled", "canceled"].includes(candidateStatus)
          );
        })
        .map((candidate) => {
          const candidateId = cycleIdOf(candidate);
          const candidateName = cycleNameOf(candidate).toLowerCase();
          const payroll =
            payrollRowsByCycleAndEmployee.get(
              candidateId + "::" + employeeId,
            ) ||
            payrollRowsByCycleAndEmployee.get(
              candidateName + "::" + employeeId,
            );
          return payroll
            ? { cycle: candidate, payroll, value: previousCtc(payroll) }
            : null;
        })
        .filter((item) => item && item.value !== null && item.value > 0)
        .sort((a, b) => cycleRank(b.cycle) - cycleRank(a.cycle))[0] || null;
    // PB/RB source remains the employee's prior closed payroll, with the
    // current-cycle upload as fallback for New Joiners.
    const currentCyclePayrollRecord =
      payrollRowsByCycleAndEmployee.get(currentCycleId + "::" + employeeId) ||
      payrollRowsByCycleAndEmployee.get(
        cycleNameOf(activeCycleRow).toLowerCase() + "::" + employeeId,
      ) ||
      null;
    const bonusPayrollRecord =
      previousPayrollRecord || currentCyclePayrollRecord;
    const currentCtcValue = currentCtc(row);
    const sheetPreviousRaw = firstValue(row, [
      "Previous_Appraisal_total_CTC_with_rewards",
      "previous_appraisal_total_ctc_with_rewards",
      "previous_year_CTC_with_rewards",
      "previousAppraisalTotalCtcWithRewards",
    ]);
    const sheetPreviousCtc =
      sheetPreviousRaw === "" ||
      sheetPreviousRaw === null ||
      sheetPreviousRaw === undefined
        ? null
        : n(sheetPreviousRaw);
    // Reconstruct the grid's previous total rewards from the same payroll
    // history source. A stored sheet value is only a legacy fallback when no
    // usable payroll source exists; it must not override current history.
    const currentCyclePayrollCtc = currentCyclePayrollRecord
      ? previousCtc(currentCyclePayrollRecord)
      : null;
    // Match employeesapi's live Appraisal Sheet resolver: a matching shared
    // source payroll wins; otherwise same-year New Joiner payroll, then the
    // latest earlier Archived Annual payroll. previousCycleFor() may also
    // return an older Annual cycle, so do not automatically put that record
    // ahead of a same-year New Joiner record.
    const previousPayrollCtc = previousPayrollRecord
      ? previousCtc(previousPayrollRecord)
      : null;
    const previousCycleLocation = String(
      firstValue(previousCycle, [
        "location",
        "cycle_location",
        "cycleLocation",
      ]) || "",
    ).trim();
    const currentCanonicalName = cycleNameOf(activeCycleRow)
      .toLowerCase()
      .startsWith((activeCycleLocation + " - ").toLowerCase())
      ? cycleNameOf(activeCycleRow)
          .slice(activeCycleLocation.length + 3)
          .toLowerCase()
      : cycleNameOf(activeCycleRow).toLowerCase();
    const previousCycleIsSharedSource =
      activeCycleIsLocationScoped &&
      (!previousCycleLocation ||
        ["all", "all locations", "alllocations"].includes(
          previousCycleLocation.toLowerCase(),
        )) &&
      cycleYearOf(previousCycle) === cycleYearOf(activeCycleRow) &&
      cycleNameOf(previousCycle).toLowerCase() === currentCanonicalName &&
      isReusableSharedSourceCycle(previousCycle);
    const sheetParity = sheetParityPreviousCtc(
      employeeId,
      masterRow,
      currentCtcValue,
    );
    // Use the Appraisal Sheet's own resolution whenever it produced a usable
    // number; the legacy chain below only fills genuinely empty cases.
    // Employees with no usable payroll history ("current" source) keep the
    // stored/current fallback below: the sheet persists its displayed value
    // for them, so the stored column already equals what the sheet shows.
    const parityCtc =
      sheetParity.source !== "current" &&
      Number.isFinite(sheetParity.value) &&
      sheetParity.value > 0
        ? sheetParity.value
        : null;
    const payrollCtcFallback =
      parityCtc ??
      (previousCycleIsSharedSource && previousPayrollCtc > 0
        ? previousPayrollCtc
        : null) ??
      sameYearNewJoinerPayrollRecord?.value ??
      previousPayrollCtc ??
      (previousRecord ? previousCtc(previousRecord) : null) ??
      currentCyclePayrollCtc ??
      (sheetPreviousCtc !== null && sheetPreviousCtc > 0
        ? sheetPreviousCtc
        : null) ??
      (currentCtcValue > 0 ? currentCtcValue : null) ??
      (currentCtc(masterRow) > 0 ? currentCtc(masterRow) : null);
    // Keep the Appraisal Sheet's displayed Previous Total CTC with Rewards
    // sourced from the resolved payroll history. This value may differ from the
    // generated row's stored snapshot after later payroll enrichment.
    const previousAppraisalCtc =
      Number.isFinite(Number(payrollCtcFallback)) &&
      Number(payrollCtcFallback) > 0
        ? Number(payrollCtcFallback)
        : sheetPreviousCtc !== null && sheetPreviousCtc > 0
          ? sheetPreviousCtc
          : 0;
    // Budget Master must use the same resolved Previous Total CTC with
    // Rewards value that the Appraisal Sheet displays. For location-specific
    // cycles, this can be newer than a stale value stored on the generated
    // sheet row (for example, the shared archived Annual payroll source).
    const budgetBaseValue = previousAppraisalCtc;
    const lastAppraisalLabel = sameYearNewJoinerPayrollRecord
      ? cycleNameOf(sameYearNewJoinerPayrollRecord.cycle)
      : previousRecord
        ? cycleNameOf(previousCycle)
        : "New - " + currentYear;
    const basePay = n(
      firstValue(row, [
        "previous_year_base_pay",
        "previousYearBasePay",
        "last_year_base_pay",
        "lastYearBasePay",
        "previous_annual_base_pay",
        "previousAnnualBasePay",
        "current_annual_base_pay",
        "currentAnnualBasePay",
        "current_base_pay",
        "currentBasePay",
        "base_pay",
        "basePay",
        "annual_base_pay",
        "annualBasePay",
      ]),
    );
    const allocatedPB = n(
      firstValue(row, [
        "allocated_pb_amount",
        "allocatedPBAmount",
        "pb_to_be_paid",
        "pbToBePaid",
        "target_pb_allocated_for_may",
        "targetPBAllocatedForMay",
        "allocated_pb",
        "allocatedPB",
        "total_pb",
        "totalPB",
      ]),
    );
    // The generated Appraisal_Sheet row is the exact roster/value set shown
    // to HR. Prefer its eligibility/status fields when present; Employee_Master
    // can be stale after the cycle eligibility step has generated the sheet.
    const sheetEligibilityRaw = String(
      firstValue(row, [
        "eligibility",
        "eligible_status",
        "eligibility_status",
        "eligible",
      ]) || "",
    ).trim();
    const rawEligibility = String(
      sheetEligibilityRaw ||
        firstValue(masterRow, [
          "eligibility",
          "eligible_status",
          "eligibility_status",
          "eligible",
        ]) ||
        "",
    )
      .trim()
      .toLowerCase()
      .replace(/[ _-]+/g, "");
    const masterStatus = String(
      firstValue(masterRow, ["emp_status", "status", "employee_status"]) || "",
    )
      .trim()
      .toLowerCase();
    // The generated Appraisal_Sheet status is authoritative when populated,
    // because it is the roster for this cycle. Fall back to Employee_Master only
    // for legacy sheet rows without a status; this still excludes employees
    // whose master record was made Inactive before the sheet captured status.
    const rawStatus = String(
      firstValue(row, ["emp_status", "status", "employee_status"]) ||
        firstValue(masterRow, ["emp_status", "status", "employee_status"]) ||
        "",
    )
      .trim()
      .toLowerCase();
    const sheetEligibilityExplicit = Boolean(sheetEligibilityRaw);
    const explicitEligible = ["eligible", "yes", "true", "1"].includes(
      rawEligibility,
    );
    // Match employeesapi/Appraisal Sheet: Active AND explicitly Eligible.
    // Blank eligibility is not an implicit yes.
    const eligible = rawStatus === "active" && explicitEligible;
    const amount = (aliases) => n(firstNonZeroValue(row, aliases));
    const currentHike = amount([
      "hike_amount",
      "hikeAmount",
      "current_hike_amount",
    ]);
    const previousHike = amount([
      "previous_year_hike_amount",
      "previousYearHikeAmount",
      "previous_hike_amount",
      "last_year_hike_amount",
    ]);
    const currentPerformance = amount([
      "new_pb_to_be_offered",
      "newPBToBeOffered",
      "current_performance_bonus",
      "performance_bonus_current_year",
      "target_pb_allocated_for_may",
      "targetPBAllocatedForMay",
      "allocated_pb_amount",
      "allocatedPBAmount",
      "target_pb_next_year",
      "targetPBNextYear",
    ]);
    const currentRetention = amount([
      "new_rb",
      "newRB",
      "current_retention_bonus",
      "retention_bonus_current_year",
    ]);
    const currentJoining = amount([
      "joining_bonus",
      "joiningBonus",
      "current_joining_bonus",
    ]);
    // PB/RB to be paid are historical amounts. Read them only from the
    // employee's latest prior Closed/Archived/Completed Payroll_Data row;
    // current Appraisal_Sheet values belong to this cycle and must not leak
    // into the previous-year fields.
    const previousPerformance = bonusPayrollRecord
      ? n(
          firstValue(bonusPayrollRecord, [
            "pb_to_be_paid",
            "pbToBePaid",
            "previous_year_performance_bonus",
            "previous_year_pb",
            "previous_pb",
            "performance_bonus",
            "performance_bonus_amount",
            "target_pb_allocated_for_may",
            "targetPBAllocatedForMay",
            "allocated_pb_amount",
            "allocatedPBAmount",
            "allocated_pb",
            "total_pb",
            "totalPB",
          ]),
        )
      : 0;
    const previousRetention = bonusPayrollRecord
      ? n(
          firstValue(bonusPayrollRecord, [
            "rb_to_be_paid",
            "rbToBePaid",
            "previous_year_retention_bonus",
            "previous_year_rb",
            "previous_rb",
            "retention_bonus",
            "retention_bonus_amount",
            "new_rb",
            "newRB",
          ]),
        )
      : 0;
    const previousJoining = amount([
      "previous_year_joining_bonus",
      "previous_year_jb",
      "previous_joining_bonus",
      "joining_bonus_previous_year",
    ]);
    const lastYearExpenses =
      basePay +
      previousHike +
      previousPerformance +
      previousRetention +
      previousJoining;
    const personName = String(
      firstValue(masterRow, ["emp_name", "employee_name", "name"]) ||
        firstValue(row, ["name", "emp_name", "employee_name"]) ||
        employeeId,
    ).trim();
    // Keep one current Appraisal_Sheet row per employee and include only the
    // fields the Tech-Ed budget page needs; this avoids a second full table scan
    // and avoids relying on employee-screen field permissions for money fields.
    appraisalByEmployee.set(employeeId, {
      employeeId,
      in_appraisal_sheet: appraisalEmployeeIds.has(
        String(employeeId).trim().toLowerCase(),
      ),
      employee_master_row_id: idOf(masterRow),
      emp_id: String(
        firstValue(row, ["emp_id", "empId", "employee_id"]) ||
          firstValue(masterRow, ["emp_id", "employee_id"]) ||
          employeeId,
      ).trim(),
      name: personName,
      techEd,
      appraiser_tech_ed: techEd,
      appraiser_tech_ed_appraisal_sheet: techEd,
      compManager,
      comp_manager: rawCompManager,
      comp_manager_display: compManagerDisplay,
      eligible,
      sheet_eligibility_explicit: sheetEligibilityExplicit,
      status: rawStatus,
      master_status: masterStatus,
      eligible_status: eligible ? "eligible" : "not eligible",
      base: previousAppraisalCtc,
      budget_base_value: budgetBaseValue,
      // Previous-cycle expense is a separate allocation base: base pay +
      // previous hike + previous PB/RB/JB for this employee.
      last_year_expenses: lastYearExpenses,
      current_ctc: currentCtcValue,
      // Preserve the Appraisal_Sheet value separately so cycle enrichment
      // cannot replace the canonical budget base with a blank/current payroll value.
      sheet_previous_appraisal_ctc: sheetPreviousCtc,
      previous_appraisal_total_ctc_with_rewards: previousAppraisalCtc,
      Previous_Appraisal_total_CTC_with_rewards: previousAppraisalCtc,
      last_appraisal_date: lastAppraisalLabel,
      last_appraisal_cycle_name: lastAppraisalLabel,
      hike_amount: currentHike,
      new_pb_to_be_offered: currentPerformance,
      current_performance_bonus: currentPerformance,
      target_pb_allocated_for_may: amount([
        "target_pb_allocated_for_may",
        "targetPBAllocatedForMay",
      ]),
      allocated_pb_amount: amount(["allocated_pb_amount", "allocatedPBAmount"]),
      target_pb_next_year: amount(["target_pb_next_year", "targetPBNextYear"]),
      new_rb: currentRetention,
      joining_bonus: currentJoining,
      pb_to_be_paid: previousPerformance,
      previous_year_performance_bonus: previousPerformance,
      rb_to_be_paid: previousRetention,
      previous_year_retention_bonus: previousRetention,
      previous_year_joining_bonus: previousJoining,
      // Match Appraisal Sheet BudgetStatsBar exactly:
      // Consumed = Hike Amount + Allocated PB Amount + New RB.
      // Do not subtract prior-year bonus payments or include target PB/JB.
      utilized_amount:
        currentHike +
        amount(["allocated_pb_amount", "allocatedPBAmount"]) +
        currentRetention,
    });
  });
  const employees = Array.from(appraisalByEmployee.values());

  // Eligibility_List is cycle-scoped. Key by both Employee_Master ROWID and
  // business Employee ID so foreign-key and legacy rows resolve consistently.
  const eligibilityByCycleAndEmployee = new Map();
  eligibilityRows.forEach((record) => {
    const rawCycleId = cycleReference(
      firstValue(record, ["appraisal_cycle_id", "cycle_id", "cycleId"]),
    );
    const referencedCycle =
      cycleById.get(rawCycleId) || cycleByName.get(rawCycleId.toLowerCase());
    const cycleAliases = [
      rawCycleId,
      referencedCycle ? cycleIdOf(referencedCycle) : "",
      referencedCycle ? cycleNameOf(referencedCycle) : "",
    ]
      .filter(Boolean)
      .map((alias) => String(alias).trim().toLowerCase());
    const masterId = cycleReference(
      firstValue(record, [
        "employee_master_id",
        "employee_master_row_id",
        "employeeMasterRowId",
      ]),
    ).toLowerCase();
    const empId = employeeKeyFor(
      firstValue(record, ["emp_id", "employee_id", "emp_code", "empId"]),
    );
    const raw = String(
      firstValue(record, [
        "eligibility_status",
        "eligible_status",
        "eligibility",
      ]) || "",
    )
      .trim()
      .toLowerCase()
      .replace(/[ _-]+/g, "");
    if (!rawCycleId || !raw) return;
    // Pending/awaiting-criteria records must not silently fall back to the
    // Employee_Master value; only an explicit Eligible decision participates.
    const eligible = ["eligible", "yes", "true", "1"].includes(raw);
    const status = eligible ? "eligible" : "not eligible";
    cycleAliases.forEach((cycleAlias) => {
      if (masterId)
        eligibilityByCycleAndEmployee.set(cycleAlias + "::row:" + masterId, {
          eligible,
          status,
          record,
        });
      if (empId)
        eligibilityByCycleAndEmployee.set(cycleAlias + "::emp:" + empId, {
          eligible,
          status,
          record,
        });
    });
  });
  const cycleEligibilityFor = (employee, cycleId) => {
    const rawId = cycleReference(cycleId);
    const cycle = currentCycleFor(rawId);
    const aliases = [
      rawId,
      cycle ? cycleIdOf(cycle) : "",
      cycle ? cycleNameOf(cycle) : "",
    ]
      .filter(Boolean)
      .map((alias) => String(alias).trim().toLowerCase());
    const masterId = String(employee.employee_master_row_id || "")
      .trim()
      .toLowerCase();
    const empId = String(employee.employeeId || employee.emp_id || "")
      .trim()
      .toLowerCase();
    for (const alias of aliases) {
      const match =
        (masterId
          ? eligibilityByCycleAndEmployee.get(alias + "::row:" + masterId)
          : null) ||
        (empId
          ? eligibilityByCycleAndEmployee.get(alias + "::emp:" + empId)
          : null);
      if (match) return match;
    }
    return null;
  };

  // Count all distinct employees in the cycle's Eligibility_List. This is
  // used only to recognize legacy Original Count snapshots that mistakenly
  // counted the entire list instead of the generated Appraisal_Sheet roster.
  const eligibleListCountForCycle = (targetCycleId) => {
    const targetCycle = currentCycleFor(cycleReference(targetCycleId));
    const targetAliases = new Set(
      [
        cycleReference(targetCycleId),
        targetCycle ? cycleIdOf(targetCycle) : "",
        targetCycle ? cycleNameOf(targetCycle) : "",
      ]
        .filter(Boolean)
        .map((alias) => String(alias).trim().toLowerCase()),
    );
    const employeeIds = new Set();
    eligibilityRows.forEach((record) => {
      const rawCycle = cycleReference(
        firstValue(record, ["appraisal_cycle_id", "cycle_id", "cycleId"]),
      );
      const referencedCycle =
        cycleById.get(rawCycle) || cycleByName.get(rawCycle.toLowerCase());
      const recordAliases = [
        rawCycle,
        referencedCycle ? cycleIdOf(referencedCycle) : "",
        referencedCycle ? cycleNameOf(referencedCycle) : "",
      ]
        .filter(Boolean)
        .map((alias) => String(alias).trim().toLowerCase());
      if (!recordAliases.some((alias) => targetAliases.has(alias))) return;
      const employeeId = employeeKeyFor(
        firstValue(record, ["emp_id", "employee_id", "emp_code", "empId"]),
      );
      if (employeeId) employeeIds.add(employeeId);
    });
    return employeeIds.size;
  };

  const appraisalEmployees = employees.filter(
    (employee) => employee.in_appraisal_sheet,
  );
  const withBase = appraisalEmployees.filter(
    (employee) => employee.base > 0,
  ).length;
  const withTechEd = appraisalEmployees.filter(
    (employee) => employee.techEd,
  ).length;
  bundle.diagnostics = {
    appraisalRows: currentAppraisalRows.length,
    employees: appraisalEmployees.length,
    employeesWithBase: withBase,
    employeesWithTechEd: withTechEd,
    budgetMasterCycles: bundle.master.filter((m) =>
      String(m.appraisal_cycle_id || "").trim(),
    ).length,
    baseColumns:
      "Eligible current-cycle Appraisal_Sheet employees only; per-employee shared source, same-year New Joiner or latest earlier Archived Annual Payroll_Data CTC",
  };
  if (!bundle.diagnostics.budgetMasterCycles) {
    bundle.diagnostics.warning =
      "No Budget_Master row has an appraisal cycle, so no budget base was calculated. Add a Budget_Master row for the cycle (appraisal_cycle_id) first.";
  } else if (!withBase) {
    bundle.diagnostics.warning = `None of the ${appraisalEmployees.length} Appraisal Sheet employees has a stored Previous_Appraisal_total_CTC_with_rewards value, so the Org Budget Base is 0. Check the generated Appraisal_Sheet rows.`;
  } else if (withBase < appraisalEmployees.length) {
    bundle.diagnostics.warning = `${appraisalEmployees.length - withBase} of ${appraisalEmployees.length} Appraisal Sheet employees have no usable previous-cycle or current-cycle CTC for their individual team details. Org Budget Base counts only stored Appraisal_Sheet previous rewards values.`;
  }
  if (!withTechEd) {
    bundle.diagnostics.warning =
      (bundle.diagnostics.warning ? bundle.diagnostics.warning + " " : "") +
      "No employee in Appraisal_Sheet has an Appraiser Tech-ED, so no Tech-ED gets a base.";
  }

  const techLabels = new Map();
  const compLabels = new Map();
  employees.forEach((employee) => {
    const techKey = ownerKey(employee.techEd);
    const compKey = ownerKey(employee.compManager);
    if (techKey && !techLabels.has(techKey))
      techLabels.set(techKey, employee.techEd);
    if (techKey && compKey && !compLabels.has(techKey + "::" + compKey)) {
      compLabels.set(techKey + "::" + compKey, {
        techEdKey: techKey,
        compKey,
        techEdName: employee.techEd,
        // Keep the stable ID as the stored owner key, but return the resolved
        // Employee ID - Name label separately for consistent UI display.
        name: employee.comp_manager_display || employee.compManager,
      });
    }
  });

  // Keep stable Employee IDs in varchar allocation columns. Display labels
  // (Employee ID - Name) are resolved by the frontend from Employee_Master.
  // Build an alias index so legacy ROWID-backed allocation rows match the same
  // canonical employee ID and do not create a second allocation for that person.
  const techAliasToKey = new Map();
  techEdOwners.forEach((item) => {
    const key = String(item.employee_id || ownerKey(item.assignment) || "")
      .trim()
      .toLowerCase();
    if (key && !techLabels.has(key))
      techLabels.set(
        key,
        String(item.employee_id || item.assignment || key).trim(),
      );
    [item.employee_id, item.row_id, item.ROWID, item.assignment, item.name]
      .filter(Boolean)
      .forEach((alias) => {
        techAliasToKey.set(ownerKey(alias), key);
      });
  });
  const canonicalTechKey = (raw) => {
    const key = ownerKey(raw);
    return techAliasToKey.get(key) || key;
  };

  // Updates that would store the same values are skipped (no round trip).
  const raw = bundle.raw || {};
  const distributionTable = skipUnchangedWrites(
    app.datastore().table(TABLES.distribution),
    raw.distribution,
  );
  const compTable = skipUnchangedWrites(
    app.datastore().table(TABLES.comp),
    raw.comp,
  );
  const masterTable = skipUnchangedWrites(
    app.datastore().table(TABLES.master),
    raw.master,
  );
  const [distributionColumns, compColumns, masterColumns] = await Promise.all([
    getColumnNames(distributionTable),
    getColumnNames(compTable),
    getColumnNames(masterTable),
  ]);
  const distCalcField = pickColumn(
    distributionColumns,
    ["calculated_budget", "claculated_budget"],
    "claculated_budget",
  );
  // Budget_Distribution's configured owner column is appraiser_tech_ed.
  // Use the real schema column for newly created parent rows; writing only to
  // appraiser_tech_ed_id leaves the canonical owner blank in existing schemas.
  const distOwnerField = pickColumn(
    distributionColumns,
    ["appraiser_tech_ed", "appraiser_tech_ed_id", "tech_ed_id", "tech_ed"],
    "appraiser_tech_ed",
  );
  const compCalcField = pickColumn(
    compColumns,
    ["calculated_budget", "claculated_budget"],
    "calculated_budget",
  );
  const masterCalcField = pickColumn(
    masterColumns,
    ["calculated_budget"],
    "calculated_budget",
  );

  const persistOptional = async (table, rowId, columns, candidates, val) => {
    if (!rowId) return false;
    // Never send a guessed field name to Catalyst: a missing column makes the
    // whole budget calculation return HTTP 500. Use a confirmed schema field;
    // if metadata is unavailable, try only the canonical first candidate.
    if (columns && columns.size) {
      const knownField = candidates
        .map((candidate) =>
          Array.from(columns).find(
            (column) => column.toLowerCase() === candidate.toLowerCase(),
          ),
        )
        .find(Boolean);
      if (!knownField) return false;
      await table.updateRow({ ROWID: rowId, [knownField]: val });
      return true;
    }
    // Empty schema metadata means "unknown", not "no columns". Probe the
    // dedicated snapshot first, then the legacy field without failing the API.
    for (const candidate of candidates) {
      try {
        const updated = await table.updateRow({
          ROWID: rowId,
          [candidate]: val,
        });
        const returnedKey = Object.keys(updated || {}).find(
          (key) => key.toLowerCase() === candidate.toLowerCase(),
        );
        // Some deployments silently ignore unknown columns instead of rejecting
        // the update. Do not claim a snapshot was saved unless the returned row
        // confirms that the dedicated field actually exists and holds the value.
        if (
          returnedKey &&
          updated[returnedKey] !== null &&
          updated[returnedKey] !== undefined &&
          String(updated[returnedKey]) === String(val)
        ) {
          return true;
        }
      } catch (_) {
        // Continue to the next candidate supported by this Data Store table.
      }
    }
    return false;
  };

  // Resolve each Budget_Master row against its own immediately preceding cycle.
  // The active-cycle roster remains the API display roster, but historical budget
  // rows must not accidentally reuse the active cycle's prior-CTC values.
  const employeesForBudgetCycle = (targetCycleId) => {
    const currentCycle = currentCycleFor(targetCycleId);
    const currentRank = currentCycle
      ? cycleRank(currentCycle)
      : cycleRank({ cycle_name: targetCycleId });
    const closedCycles = cycleRows
      .filter((cycle) => isHistoricalCycle(cycle))
      .filter((cycle) =>
        currentCycle
          ? isPreviousCycleOf(cycle, currentCycle)
          : cycleRank(cycle) > 0 &&
            currentRank > 0 &&
            cycleRank(cycle) < currentRank,
      )
      .sort((a, b) => cycleRank(b) - cycleRank(a));
    return employees.map((employee) => {
      const employeeKey = String(employee.employeeId || employee.emp_id || "")
        .trim()
        .toLowerCase();
      let priorCycleName = "";
      for (const closedCycle of closedCycles) {
        const cycleId = cycleIdOf(closedCycle);
        const cycleName = cycleNameOf(closedCycle);
        const historyKey =
          (cycleId || cycleName.toLowerCase()) + "::" + employeeKey;
        const previousRecord =
          historyRowsByCycleAndEmployee.get(historyKey) ||
          historyRowsByCycleAndEmployee.get(
            cycleName.toLowerCase() + "::" + employeeKey,
          );
        if (!previousRecord) continue;
        const value = previousCtc(previousRecord);
        if (value === null) continue;
        priorCycleName = cycleName;
        break;
      }
      // Use the exact previous-appraisal CTC-with-rewards value already
      // resolved for this Appraisal_Sheet employee. It prefers the stored
      // Previous_Appraisal_total_CTC_with_rewards column and uses the existing
      // employee-level fallback only when that sheet value is genuinely blank.
      // Do not independently select another cycle's payroll row here: that
      // produced a different Org Budget Base from the Appraisal Sheet total.
      const base = employee.base;
      const cycleEligibility = cycleEligibilityFor(employee, targetCycleId);
      // Eligibility_List is the source of truth for each appraisal cycle.
      // Missing/Pending rows are not eligible, matching Appraisal Sheet's
      // explicit eligible filter instead of falling back to stale master data.
      // Match the Appraisal Sheet filter exactly: a cycle-specific Eligibility_List
      // decision wins; when no decision exists, use the same Active + explicit/fallback
      // eligibility rule as employeesapi so Org Base includes exactly displayed staff.
      // Eligibility_List is the live membership source for this cycle:
      // approved additions/removals there must immediately change the budget roster.
      // Fall back to the Appraisal_Sheet eligibility field only for legacy rows
      // that have no matching cycle-specific Eligibility_List record.
      // The generated Appraisal_Sheet row is authoritative for this cycle.
      // Employee_Master may be stale after eligibility/cycle generation.
      const employeeStatus = String(
        employee.status || employee.master_status || "",
      )
        .trim()
        .toLowerCase();
      const active = !employeeStatus || employeeStatus === "active";
      const eligible =
        active &&
        (cycleEligibility ? cycleEligibility.eligible : employee.eligible);
      return {
        ...employee,
        eligible,
        eligible_status: cycleEligibility
          ? cycleEligibility.status
          : employee.eligible_status,
        base,
        previous_appraisal_total_ctc_with_rewards: base,
        Previous_Appraisal_total_CTC_with_rewards: base,
        last_appraisal_date: priorCycleName || employee.last_appraisal_date,
        last_appraisal_cycle_name:
          priorCycleName || employee.last_appraisal_cycle_name,
      };
    });
  };
  // The UI headcount roster must use the same cycle-scoped Eligibility_List
  // decision as budget aggregation, not stale Employee_Master eligibility aliases.
  const availableRosterCycles = cycleRows.filter((cycle) => {
    const status = String(
      firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
    )
      .trim()
      .toLowerCase();
    const archived = [true, 1, "true", "1", "yes"].includes(
      typeof cycle.archived === "string"
        ? cycle.archived.trim().toLowerCase()
        : cycle.archived,
    );
    const hidden = [true, 1, "true", "1", "yes"].includes(
      typeof cycle.hidden === "string"
        ? cycle.hidden.trim().toLowerCase()
        : cycle.hidden,
    );
    return ["active", "closed"].includes(status) && !archived && !hidden;
  });
  const selectedRosterCycle =
    availableRosterCycles.find(
      (cycle) => cycleIdOf(cycle) === activeSheetCycleId,
    ) || null;
  // Keep the selected Closed cycle's existing roster visible until Archive.
  // Closed allocations are never recalculated: the write loop below still
  // recalculates only explicitly Active cycles.
  const rosterCycleId = cycleIdOf(selectedRosterCycle);
  bundle.active_appraisal_cycle_id = rosterCycleId;
  const rosterForCycle = rosterCycleId
    ? employeesForBudgetCycle(rosterCycleId)
    : [];
  bundle.employeeRoster = rosterForCycle
    .filter((employee) => employee.in_appraisal_sheet)
    .map((employee) => ({
      emp_id: employee.emp_id,
      name: employee.name,
      appraiser_tech_ed: employee.appraiser_tech_ed,
      appraiser_tech_ed_appraisal_sheet:
        employee.appraiser_tech_ed_appraisal_sheet,
      comp_manager: employee.comp_manager,
      comp_manager_display: employee.comp_manager_display,
      status: employee.status,
      eligible: employee.eligible,
      eligibility: employee.eligible_status,
      eligible_status: employee.eligible_status,
      in_appraisal_sheet: Boolean(employee.in_appraisal_sheet),
      budget_base:
        employee.previous_appraisal_total_ctc_with_rewards ?? employee.base,
      previous_appraisal_total_ctc_with_rewards:
        employee.previous_appraisal_total_ctc_with_rewards,
      Previous_Appraisal_total_CTC_with_rewards:
        employee.Previous_Appraisal_total_CTC_with_rewards,
      last_appraisal_date: employee.last_appraisal_date,
      last_appraisal_cycle_name: employee.last_appraisal_cycle_name,
      hike_amount: employee.hike_amount,
      new_pb_to_be_offered: employee.new_pb_to_be_offered,
      current_performance_bonus: employee.current_performance_bonus,
      target_pb_allocated_for_may: employee.target_pb_allocated_for_may,
      allocated_pb_amount: employee.allocated_pb_amount,
      target_pb_next_year: employee.target_pb_next_year,
      new_rb: employee.new_rb,
      joining_bonus: employee.joining_bonus,
      pb_to_be_paid: employee.pb_to_be_paid,
      previous_year_performance_bonus: employee.previous_year_performance_bonus,
      rb_to_be_paid: employee.rb_to_be_paid,
      previous_year_retention_bonus: employee.previous_year_retention_bonus,
      previous_year_joining_bonus: employee.previous_year_joining_bonus,
      utilized_amount: employee.utilized_amount,
    }));

  // Normalize every returned allocation row to the cycle's canonical ROWID.
  // Budget tables may contain cycle names while the active-cycle API returns ROWIDs;
  // mismatched aliases made the dashboard sum all cycles or select the wrong budget.
  const canonicalizeCycle = (row) => {
    const raw = cycleReference(row.appraisal_cycle_id).trim();
    if (!raw) return;
    const rawKey = raw.toLowerCase();
    // Budget rows from location-scoped cycles may store "Location - Cycle Name".
    // Resolve the same aliases used by cycle selection so budget-store receives
    // the canonical Cycle Master ROWID expected by its cycle filters.
    const cycle =
      currentCycleFor(raw) ||
      cycleRows.find((candidate) =>
        cycleAliasesFor(candidate).includes(rawKey),
      ) ||
      null;
    if (cycle) row.appraisal_cycle_id = cycleIdOf(cycle) || raw;
  };
  bundle.master.forEach(canonicalizeCycle);
  bundle.techEd.forEach(canonicalizeCycle);
  bundle.compManager.forEach(canonicalizeCycle);

  for (const master of bundle.master) {
    const cycleId = String(master.appraisal_cycle_id || "").trim();
    if (!cycleId) continue;
    // Only the Active cycle's budget is recalculated and saved. Closed and
    // archived cycles keep the values stored while they were current; they
    // used to be rewritten on every load with the Active cycle's roster.
    const masterCycle = currentCycleFor(cycleId);
    // Only recalculate the location/cycle selected for this request. Other
    // location cycles may also be Active and must retain their own budget data.
    // With no cycle resolved for this request the roster is empty, so a
    // recalculation would save a zero base over every other Active cycle.
    if (!activeSheetCycle || cycleId !== activeSheetCycleId) continue;
    const masterCycleHidden = [true, 1, "true", "1", "yes"].includes(
      typeof masterCycle?.hidden === "string"
        ? masterCycle.hidden.trim().toLowerCase()
        : masterCycle?.hidden,
    );
    // A cycle reference that matches no cycle row (legacy data) is still
    // calculated as before.
    if (masterCycle && (!isActiveCycle(masterCycle) || masterCycleHidden))
      continue;
    const employees = employeesForBudgetCycle(cycleId);
    // Only employees eligible in THIS appraisal cycle participate in the
    // Appraisal Sheet and organization/Tech-ED budget bases. Changes in the
    // Eligibility List are picked up on the next calculation/read.

    // Reconstruct the legacy pre-fix count from Employee_Master + this cycle's
    // Eligibility_List. The current roster is strictly Appraisal_Sheet rows; the
    // legacy count is used ONLY to recognize and repair an inflated old snapshot.
    const currentEmployeeById = new Map(
      employees.map((employee) => [
        String(employee.employeeId || employee.emp_id || "")
          .trim()
          .toLowerCase(),
        employee,
      ]),
    );
    const legacyCycleEmployees = masterEmployeeRows.map((masterRow) => {
      const empId = String(
        firstValue(masterRow, ["emp_id", "empId", "employee_id"]) || "",
      ).trim();
      if (!empId) return null;
      const sheetEmployee = currentEmployeeById.get(empId.toLowerCase());
      const candidate = sheetEmployee || {
        employee_master_row_id: idOf(masterRow),
        employeeId: empId,
        emp_id: empId,
      };
      const cycleEligibility = cycleEligibilityFor(candidate, cycleId);
      const rawEligibility = String(
        firstValue(masterRow, [
          "eligibility",
          "eligible_status",
          "eligibility_status",
          "eligible",
        ]) || "",
      )
        .trim()
        .toLowerCase()
        .replace(/[ _-]+/g, "");
      const rawStatus = String(
        firstValue(masterRow, ["emp_status", "status", "employee_status"]) ||
          "",
      )
        .trim()
        .toLowerCase();
      const explicitlyEligible = ["eligible", "yes", "true", "1"].includes(
        rawEligibility,
      );
      const eligible = cycleEligibility
        ? cycleEligibility.eligible
        : sheetEmployee
          ? sheetEmployee.eligible
          : rawStatus === "active" && explicitlyEligible;
      const rawTech = firstValue(masterRow, [
        "appraiser_tech_ed",
        "appraiser_tech_ed_row_id",
        "appraiser_tech_ed_id",
        "appraiser_tech_ed",
        "appraiser_teched",
        "tech_ed",
        "tech_ed_id",
      ]);
      const rawComp = firstValue(masterRow, [
        "comp_manager",
        "comp_manager_id",
        "comp_manager_name",
        "director",
      ]);
      return {
        eligible,
        inEligibilityList: Boolean(cycleEligibility),
        techEd: sheetEmployee?.techEd || resolvePersonId(rawTech),
        compManager: sheetEmployee?.compManager || String(rawComp || "").trim(),
      };
    });
    // Appraisal_Sheet defines the roster. Apply the cycle decision when present,
    // otherwise use the sheet/master eligibility fields, and always honor the
    // Employee_Master active status used by the Appraisal Sheet API.
    const appraisalSheetEmployees = employees.filter(
      (employee) => employee && employee.in_appraisal_sheet,
    );

    // Current Count is a literal count of rows in the active cycle's
    // Appraisal_Sheet, grouped by the Tech-Ed assigned on each sheet row.
    // Do not filter by Active/Eligible and do not deduplicate employee IDs:
    // the requested Current Count is the live sheet row count. This map is
    // separate from the deduplicated employee roster used for budget math.
    const employeeByIdForSheetCount = new Map(
      employees.map((employee) => [
        String(employee.employeeId || employee.emp_id || "")
          .trim()
          .toLowerCase(),
        employee,
      ]),
    );
    const techSheetCurrentCounts = new Map();
    currentAppraisalRows.forEach((sheetRow) => {
      const rawEmployeeId = String(
        firstValue(sheetRow, [
          "emp_id",
          "empId",
          "employee_id",
          "employeeId",
          "employee_id_text",
        ]) || idOf(sheetRow),
      ).trim();
      const employee = employeeByIdForSheetCount.get(
        employeeKeyFor(rawEmployeeId),
      );
      // Delegation approval writes the current lookup to appraiser_tech_ed.
      // Legacy aliases may still carry the previous Tech-Ed assignment.
      const rawTechEd =
        firstValue(sheetRow, [
          "appraiser_tech_ed",
          "appraiser_tech_ed_appraisal_sheet",
          "appraiser_tech_ed_row_id",
          "appraiser_tech_ed_id",
          "appraiser_tech_ed",
          "appraiser_teched",
          "appraiserTechED",
          "appraiserTechEd",
          "tech_ed",
          "tech_ed_id",
          "techED",
          "techEd",
        ]) || employee?.techEd;
      const techKey = canonicalTechKey(resolvePersonId(rawTechEd));
      if (!techKey) return;
      techSheetCurrentCounts.set(
        techKey,
        (techSheetCurrentCounts.get(techKey) || 0) + 1,
      );
    });
    // Match the Appraisal Sheet page's exact roster filter (src/routes/sheet.jsx):
    // active status AND explicit Eligible value from the generated sheet roster.
    // Do not re-apply Eligibility_List through cycleEligibilityFor here; that
    // second lookup can disagree with the already-generated rows and change the
    // budget total while the Appraisal Sheet's Total row stays the same.
    // Match the Appraisal Sheet's actual frontend filter exactly:
    // isActiveEligible() checks response status + eligible_status. Do not
    // substitute Employee_Master status or re-resolve Eligibility_List here;
    // those sources can disagree with the generated sheet visible to HR.
    const cycleFilteredEmployees = appraisalSheetEmployees.filter(
      (employee) =>
        String(employee.status || "")
          .trim()
          .toLowerCase() === "active" &&
        String(employee.eligible_status || "")
          .trim()
          .toLowerCase() === "eligible",
    );
    // Keep the legacy explicit sheet/master eligibility roster for
    // eligibility-based calculations. Org/Tech-Ed/Comp Manager budget bases
    // use the complete generated Appraisal Sheet roster below.
    const eligibleEmployees = appraisalSheetEmployees.filter((employee) => {
      const employeeStatus = String(employee.status || employee.master_status)
        .trim()
        .toLowerCase();
      return employeeStatus === "active" && Boolean(employee.eligible);
    });
    const legacyEligibilityCount = eligibleListCountForCycle(cycleId);

    // All three levels use the same Previous Total Rewards CTC value shown
    // by the generated Appraisal Sheet. This keeps Org, Tech-Ed and Comp
    // Manager bases reconcilable for every selected cycle.
    // Use the exact resolved value displayed in the Appraisal Sheet.
    // Do not prefer budget_base_value from the stored snapshot: it can be
    // stale for location cycles whose displayed value is enriched from the
    // matching shared/archived payroll history.
    const sheetBaseValue = (employee) =>
      n(
        employee?.previous_appraisal_total_ctc_with_rewards ??
          employee?.Previous_Appraisal_total_CTC_with_rewards ??
          employee?.base,
      );

    // Org Budget Base, Tech-Ed bases, Comp Manager bases and Current Count
    // must use exactly the same live roster: employees currently Active and
    // Eligible in the generated Appraisal Sheet. When an employee is removed
    // from this operational roster (or re-added and made Eligible), their
    // previous Total CTC is removed from (or added back to) every live base.
    // Original Budget / Original Count remain separate first-allocation snapshots.
    const orgBaseRowsByEmployee = new Map();
    cycleFilteredEmployees.forEach((employee) => {
      const employeeId = String(
        firstValue(employee, ["emp_id", "employeeId", "employee_id"]) ||
          employee.employeeId ||
          "",
      ).trim();
      if (!employeeId) return;
      orgBaseRowsByEmployee.set(employeeId.toLowerCase(), {
        employeeId,
        ctc: sheetBaseValue(employee),
        hasPreviousCtc: sheetBaseValue(employee) > 0,
        sheetPreviousCtc: n(employee.sheet_previous_appraisal_ctc),
      });
    });
    const orgBaseRows = Array.from(orgBaseRowsByEmployee.values());
    const orgBase = orgBaseRows.reduce((sum, row) => sum + row.ctc, 0);
    bundle.diagnostics = {
      ...(bundle.diagnostics || {}),
      budgetBaseSource:
        "all current-cycle generated Appraisal_Sheet employees using the same enriched Previous_Appraisal_total_CTC_with_rewards values returned by the Appraisal Sheet; no Active/Eligible filter",
      budgetBaseSheetRows: currentAppraisalRows.length,
      budgetBaseGeneratedEmployees: orgBaseRows.length,
      budgetBaseRosterEmployees: appraisalSheetEmployees.length,
      budgetBaseEligibleRows: cycleFilteredEmployees.length,
      budgetBaseCycleEligibilityRows: orgBaseRows.length,
      budgetBaseEligibilityFilterDelta: 0,
      budgetBaseRowsWithCtc: orgBaseRows.filter((row) => row.ctc > 0).length,
      budgetBaseStoredCtcRows: orgBaseRows.filter(
        (row) => row.sheetPreviousCtc > 0,
      ).length,
      budgetBaseRawCtcSum: orgBase,
      budgetBaseMissingEmployeeIds: orgBaseRows
        .filter((row) => !row.hasPreviousCtc)
        .map((row) => row.employeeId)
        .slice(0, 20),
      employeesWithBase: orgBaseRows.filter((row) => row.hasPreviousCtc).length,
      baseColumns:
        "current-cycle generated Appraisal_Sheet employees who are Active and Eligible; same live roster as Current Count; each employee contributes their enriched previous_appraisal_total_ctc_with_rewards",
      budgetBaseSheetRowCountMismatch:
        currentAppraisalRows.length !== legacyEligibilityCount,
    };
    const missingOrgBaseRows = orgBaseRows.filter(
      (row) => !row.hasPreviousCtc,
    ).length;
    if (orgBaseRows.length && missingOrgBaseRows) {
      bundle.diagnostics.warning =
        missingOrgBaseRows === orgBaseRows.length
          ? `None of the ${orgBaseRows.length} generated Appraisal Sheet employees has a usable Previous_Appraisal_total_CTC_with_rewards value. Org Budget Base is 0; check their matching archived/shared payroll source records.`
          : `${missingOrgBaseRows} of ${orgBaseRows.length} generated Appraisal Sheet employees have no usable Previous_Appraisal_total_CTC_with_rewards value. Org Budget Base includes the available employee values.`;
    }
    const techBases = new Map(
      Array.from(techLabels.keys(), (key) => [
        key,
        { base: 0, count: 0, utilized: 0 },
      ]),
    );
    const compBases = new Map(
      Array.from(compLabels.keys(), (key) => [
        key,
        { base: 0, count: 0, utilized: 0 },
      ]),
    );
    // Original Count must use the same raw generated Appraisal_Sheet roster
    // as Current Count. The enriched employee list can have owner aliases that
    // do not match the canonical Tech-Ed key, incorrectly producing zero here.
    // Seed the immutable baseline from the raw sheet-row count map; once saved,
    // positive snapshots are never recalculated.
    // Team Size and Original Count must come from the raw generated
    // Appraisal_Sheet rows. The enriched employee list is for budget math only:
    // newly added employees can have a lookup ROWID in the sheet while their
    // enriched Tech-Ed/Comp Manager aliases are not yet populated.
    const techRosterCounts = new Map(techSheetCurrentCounts);
    const compRosterCounts = new Map();
    const rawSheetEmployeeById = new Map(
      employees.map((employee) => [
        employeeKeyFor(employee.employeeId || employee.emp_id || ""),
        employee,
      ]),
    );
    currentAppraisalRows.forEach((sheetRow) => {
      const rawEmployeeId =
        firstValue(sheetRow, [
          "emp_id",
          "empId",
          "employee_id",
          "employeeId",
          "employee_id_text",
        ]) || idOf(sheetRow);
      const employee = rawSheetEmployeeById.get(employeeKeyFor(rawEmployeeId));
      // Use the current Appraisal_Sheet assignments saved by Delegation.
      // Stale compatibility columns must not win over these live fields.
      const rawTechEd =
        firstValue(sheetRow, [
          "appraiser_tech_ed",
          "appraiser_tech_ed_appraisal_sheet",
          "appraiser_tech_ed_row_id",
          "appraiser_tech_ed_id",
          "appraiser_tech_ed",
          "appraiser_teched",
          "appraiserTechED",
          "appraiserTechEd",
          "tech_ed",
          "tech_ed_id",
          "techED",
          "techEd",
        ]) || employee?.techEd;
      const techKey = canonicalTechKey(resolvePersonId(rawTechEd));
      const rawCompManager =
        firstValue(sheetRow, [
          "comp_manager",
          "comp_manager_id",
          "comp_manager_row_id",
          "comp_manager_name",
          "comp_manager_emp_id",
          "delegation_comp_manager",
          "delegation_comp_manager_id",
          "compManager",
          "compManagerId",
        ]) || employee?.compManager;
      const compKey = ownerKey(resolvePersonId(rawCompManager));
      if (!techKey || !compKey) return;
      const pairKey = techKey + "::" + compKey;
      compRosterCounts.set(pairKey, (compRosterCounts.get(pairKey) || 0) + 1);
    });
    // Make the Tech-Ed row count authoritative from raw sheet rows too.
    techBases.forEach((stats, techKey) => {
      stats.count = techRosterCounts.get(canonicalTechKey(techKey)) || 0;
    });
    compBases.forEach((stats, pairKey) => {
      stats.count = compRosterCounts.get(pairKey) || 0;
    });
    let orgUtilized = 0;

    // Tech-Ed and Comp Manager allocation bases must reconcile to Org Budget
    // Base, so they also include every generated Appraisal Sheet employee.
    // This is deliberately independent of status/eligibility filters.
    appraisalSheetEmployees.forEach((employee) => {
      const techKey = ownerKey(employee.techEd);
      const compKey = ownerKey(employee.compManager);
      if (techKey) {
        const tech = techBases.get(techKey) || {
          base: 0,
          count: 0,
          utilized: 0,
        };
        tech.base += sheetBaseValue(employee);
        techBases.set(techKey, tech);
      }
      if (techKey && compKey) {
        const key = techKey + "::" + compKey;
        const comp = compBases.get(key) || { base: 0, count: 0, utilized: 0 };
        comp.base += sheetBaseValue(employee);
        compBases.set(key, comp);
      }
    });

    // Use the exact per-employee utilisation amount already calculated from
    // Appraisal_Sheet components above. This keeps Org, Tech-ED and Comp
    // Manager roll-ups identical to Appraisal Sheet utilisation.
    // Current Count and utilisation use the same Active + Eligible roster.
    cycleFilteredEmployees.forEach((employee) => {
      const techKey = ownerKey(employee.techEd);
      const compKey = ownerKey(employee.compManager);
      const consumed = n(employee.utilized_amount);
      orgUtilized += consumed;
      if (techKey) {
        const tech = techBases.get(techKey) || {
          base: 0,
          count: 0,
          utilized: 0,
        };
        tech.current = (tech.current || 0) + 1;
        tech.utilized += consumed;
        techBases.set(techKey, tech);
      }
      if (techKey && compKey) {
        const key = techKey + "::" + compKey;
        const comp = compBases.get(key) || { base: 0, count: 0, utilized: 0 };
        comp.current = (comp.current || 0) + 1;
        comp.utilized += consumed;
        compBases.set(key, comp);
      }
    });

    // Upsert missing Tech-ED owners for this appraisal cycle.
    for (const [techKey, ownerName] of techLabels) {
      let row = bundle.techEd.find(
        (item) =>
          String(item.appraisal_cycle_id) === cycleId &&
          canonicalTechKey(item.appraiser_tech_ed_id) === techKey,
      );
      // techLabels lists Tech-EDs from every cycle's Appraisal Sheet. Only
      // create a row for one who has employees in this cycle; otherwise each
      // load adds an empty row for another location's Tech-ED (e.g. TST002 in
      // the India cycle), which also makes same-name logins ambiguous.
      const ownerStats = techBases.get(techKey);
      const ownerHasTeamInCycle =
        Boolean(ownerStats) &&
        (Number(ownerStats.count) > 0 ||
          Number(ownerStats.current) > 0 ||
          n(ownerStats.base) > 0);
      if (!row && !ownerHasTeamInCycle) continue;
      if (!row) {
        const created = await distributionTable.insertRow({
          appraisal_cycle_id: cycleId,
          // Keep the business ID's original casing in Data Store and write it
          // to the actual configured Tech-Ed owner column discovered above.
          [distOwnerField]: String(
            String(ownerName || techKey)
              .split(/\s+-\s+/)[0]
              .trim() || techKey,
          ).slice(0, 20),
          percentage: null,
          budget_base: 0,
          [distCalcField]: 0,
          applied_budget: 0,
          total_utilization: 0,
        });
        row = mapDistribution(created);
        bundle.techEd.push(row);
      }
      const stats = techBases.get(techKey) || {
        base: 0,
        count: 0,
        utilized: 0,
      };
      const rawPct =
        row.percentage === null ||
        row.percentage === undefined ||
        row.percentage === ""
          ? null
          : n(row.percentage);
      const orgPct = n(master.budget_percentage);
      const orgPctSet = Boolean(master.budget_percentage_is_set);
      const effectivePct = rawPct === null ? orgPct : rawPct;
      const savedOriginalBase = n(
        row.original_budget_base || row.original_base,
      );
      const savedOriginalBudget = n(row.calculated_budget);
      // Older API builds saved base * (1 + percentage / 100). Normalize those
      // legacy snapshots to the Budget Master formula: base * percentage / 100.
      const snapshotBase =
        savedOriginalBase > 0 ? savedOriginalBase : stats.base;
      const normalizedOriginalBudget =
        savedOriginalBudget > snapshotBase + 0.5
          ? savedOriginalBudget - snapshotBase
          : savedOriginalBudget;
      const canCreateOriginal = rawPct !== null || orgPctSet;
      const looksLikeCorruptTinySnapshot =
        normalizedOriginalBudget > 0 &&
        normalizedOriginalBudget < 1000 &&
        stats.base >= 100000;
      // Original allocation is an immutable snapshot after first capture.
      // Eligibility, assignment, payroll and delegation changes affect only Updated Budget.
      const hasOriginalSnapshot =
        canCreateOriginal &&
        !looksLikeCorruptTinySnapshot &&
        normalizedOriginalBudget > 0;
      const originalBase = hasOriginalSnapshot ? snapshotBase : stats.base;
      const originalBudget = hasOriginalSnapshot
        ? normalizedOriginalBudget
        : canCreateOriginal
          ? (originalBase * effectivePct) / 100
          : 0;
      const updatedBudget =
        rawPct !== null || orgPctSet ? (stats.base * effectivePct) / 100 : 0;

      const savedOriginalCountValue = row.original_headcount;
      // Use the count accumulated in the exact same canonical Tech-Ed
      // bucket as the budget base above. This avoids a second identity lookup
      // against raw Appraisal_Sheet rows returning zero for valid owners.
      // The immutable baseline must use the raw generated Appraisal_Sheet
      // count. stats.count belongs to the enriched budget roster and can be
      // zero for newly added employees whose lookup aliases are not enriched.
      const rosterCount = Number(stats.count) || 0; // immutable baseline = raw generated Appraisal_Sheet rows
      const savedOriginalCountNumber = n(savedOriginalCountValue);
      // Repair a missing/zero baseline once from the generated roster. A
      // positive saved baseline is immutable; later delegation/eligibility
      // changes affect Current Count only.
      const hasSavedOriginalCount =
        savedOriginalCountValue !== null &&
        savedOriginalCountValue !== undefined &&
        String(savedOriginalCountValue).trim() !== "" &&
        (savedOriginalCountNumber > 0 || rosterCount === 0);
      const originalCountIsSet = hasSavedOriginalCount;
      const savedOriginalCount = originalCountIsSet
        ? savedOriginalCountNumber
        : rosterCount;
      const update = {
        ROWID: row.id,
        budget_base: stats.base,
        [distCalcField]: originalBudget,
        applied_budget: updatedBudget,
        total_utilization: stats.utilized,
      };
      // Capture the initial Tech-Ed percentage only after HR has set the Org %.
      // Once the original budget is saved, later percentage edits affect only applied_budget.
      if (rawPct === null && orgPctSet) update.percentage = effectivePct;
      if (distributionColumns) {
        const originalBaseField = [
          "original_budget_base",
          "original_base",
        ].find((key) => distributionColumns.has(key));
        const overrideField = [
          "override_percentage",
          "allocation_percentage",
        ].find((key) => distributionColumns.has(key));
        if (
          originalBaseField &&
          canCreateOriginal &&
          (!hasOriginalSnapshot || savedOriginalBase <= 0)
        ) {
          update[originalBaseField] = originalBase;
        }
        if (overrideField && rawPct === null)
          update[overrideField] = effectivePct;
      }
      await distributionTable.updateRow(update);
      // Persist the immutable Original Count centrally so every login sees
      // the same baseline. Only initialize/repair a missing or zero value.
      // Original Count is written ONCE (first time it is missing/zero) and is
      // never recalculated afterwards. originalCountStored tells the UI whether
      // the database really holds the snapshot.
      let originalCountStored = hasSavedOriginalCount;
      if (!hasSavedOriginalCount) {
        const savedDedicated = await persistOptional(
          distributionTable,
          row.id,
          distributionColumns,
          ["original_headcount", "allocation_headcount"],
          savedOriginalCount,
        );
        // Keep current_headcount as the shared immutable Original Count
        // snapshot when this schema has no dedicated original_headcount field.
        originalCountStored = Boolean(savedDedicated);
        if (!originalCountStored) {
          bundle.diagnostics = {
            ...(bundle.diagnostics || {}),
            originalCountNotPersisted:
              "Budget_Distribution has no original_headcount/current_headcount column; add an Int column named original_headcount.",
          };
        }
      }
      // Current Count is a separate live value and is refreshed on every GET.
      const currentSheetHeadcount = Number(stats.current) || 0;
      await persistOptional(
        distributionTable,
        row.id,
        distributionColumns,
        ["current_headcount"],
        currentSheetHeadcount,
      );
      await persistOptional(
        distributionTable,
        row.id,
        distributionColumns,
        ["current_budget_base"],
        stats.base,
      );
      Object.assign(row, {
        budget_base: stats.base,
        original_budget_base: originalBase,
        percentage: rawPct === null && !orgPctSet ? null : effectivePct,
        override_percentage:
          rawPct === null && !orgPctSet
            ? null
            : rawPct === null
              ? effectivePct
              : rawPct,
        calculated_budget: originalBudget,
        applied_budget: updatedBudget,
        effective_percentage: effectivePct,
        current_headcount: currentSheetHeadcount,
        // The row was read before this refresh: return the base just saved,
        // not the previous request's value.
        current_budget_base: stats.base,
        total_utilization: stats.utilized,
        // Only return a baseline that is really stored. If the database could
        // not store it, return blank (NOT today's live count) so the screens
        // never show a baseline that moves together with Current Count.
        original_headcount: originalCountStored ? savedOriginalCount : "",
        original_headcount_is_persisted: originalCountStored,
      });
    }

    // Transfer history is an additive budget adjustment on top of each
    // manager's normal percentage allocation. This keeps received budget
    // available for onward transfers even when employee moves change bases.
    const compManagerTransferHistory = await getAllRows(
      app,
      "Comp_Manager_Transfer_History",
    ).catch(() => []);
    const transferHistoryTouchesComp = (transfer, techRaw, compRaw) => {
      if (cycleReference(value(transfer, "appraisal_cycle_id")) !== cycleId)
        return false;
      const historyTechKey = canonicalTechKey(
        resolvePersonId(value(transfer, "tech_ed_id")),
      );
      const currentTechKey = canonicalTechKey(resolvePersonId(techRaw));
      if (historyTechKey !== currentTechKey) return false;
      const currentCompKey = ownerKey(resolvePersonId(compRaw));
      const sourceKey = ownerKey(
        resolvePersonId(value(transfer, "source_comp_manager_id")),
      );
      const destinationKey = ownerKey(
        resolvePersonId(value(transfer, "destination_comp_manager_id")),
      );
      return Boolean(
        currentCompKey &&
        (currentCompKey === sourceKey || currentCompKey === destinationKey),
      );
    };
    // Upsert Comp Manager owners under their matching Tech-ED parent.
    const touchedCompRowIds = new Set();
    for (const [pairKey, details] of compLabels) {
      const parent = bundle.techEd.find(
        (item) =>
          String(item.appraisal_cycle_id) === cycleId &&
          ownerKey(item.appraiser_tech_ed_id) === details.techEdKey,
      );
      if (!parent) continue;
      let row = bundle.compManager.find(
        (item) =>
          String(item.appraisal_cycle_id) === cycleId &&
          String(item.budget_distribution_id) === String(parent.id) &&
          ownerKey(item.comp_manager) === details.compKey,
      );
      if (!row) {
        const created = await compTable.insertRow({
          appraisal_cycle_id: cycleId,
          budget_distribution_id: String(parent.id),
          comp_manager: String(details.compKey || details.name).slice(0, 30),
          // A new Comp Manager inherits the Tech-Ed's effective percentage,
          // giving the assigned team an initial base-proportional allocation.
          percentage: n(
            parent.effective_percentage ??
              parent.percentage ??
              master.budget_percentage,
          ),
          budget_base: 0,
          [compCalcField]: 0,
          applied_budget: 0,
          total_utilization: 0,
        });
        row = mapComp(created);
        bundle.compManager.push(row);
      }
      touchedCompRowIds.add(String(row.id));
      const stats = compBases.get(pairKey) || {
        base: 0,
        count: 0,
        utilized: 0,
      };
      const pct = n(row.percentage);
      const savedOriginalBase = n(
        row.original_budget_base || row.original_base,
      );
      const savedOriginalBudget = n(row.calculated_budget);
      // The Comp Manager original is immutable after first capture; current
      // eligibility and assignment changes update only its live allocation.
      const looksLikeCorruptTinySnapshot =
        savedOriginalBudget > 0 &&
        savedOriginalBudget < 1000 &&
        stats.base >= 100000;
      const hasOriginalSnapshot =
        Boolean(row.calculated_budget_is_set) &&
        savedOriginalBudget > 0 &&
        !looksLikeCorruptTinySnapshot;
      const originalBase = hasOriginalSnapshot
        ? savedOriginalBase > 0
          ? savedOriginalBase
          : stats.base
        : stats.base;
      // Comp Manager % is an allocation share of the team CTC base, not an extra hike on top of that base.
      const originalBudget = hasOriginalSnapshot
        ? savedOriginalBudget
        : (originalBase * pct) / 100;
      // A transfer explicitly moves a fixed amount of budget. Keep that
      // persisted amount stable across refreshes; ordinary, untouched manager
      // allocations continue to recalculate from their team base and percent.
      const hasTransferHistory = compManagerTransferHistory.some((transfer) =>
        transferHistoryTouchesComp(
          transfer,
          details.techEdKey,
          details.compKey,
        ),
      );
      const updatedBudget = hasTransferHistory
        ? n(row.applied_budget)
        : (stats.base * pct) / 100;
      const updatedPct =
        hasTransferHistory && stats.base > 0
          ? (updatedBudget / stats.base) * 100
          : pct;
      const savedOriginalCountValue = row.original_headcount;
      const rosterCount = Number(stats.count) || 0; // immutable baseline = raw generated Appraisal_Sheet rows
      const savedOriginalCountNumber = n(savedOriginalCountValue);
      // Repair a missing/zero baseline once from the generated roster. A
      // positive saved baseline remains immutable after delegation.
      const hasSavedOriginalCount =
        savedOriginalCountValue !== null &&
        savedOriginalCountValue !== undefined &&
        String(savedOriginalCountValue).trim() !== "" &&
        (savedOriginalCountNumber > 0 || rosterCount === 0);
      const originalCountIsSet = hasSavedOriginalCount;
      const savedOriginalCount = originalCountIsSet
        ? savedOriginalCountNumber
        : rosterCount;
      const update = {
        ROWID: row.id,
        budget_base: stats.base,
        [compCalcField]: originalBudget,
        applied_budget: updatedBudget,
        total_utilization: stats.utilized,
        ...(hasTransferHistory && stats.base > 0
          ? { percentage: updatedPct }
          : {}),
      };
      if (compColumns) {
        const originalBaseField = [
          "original_budget_base",
          "original_base",
        ].find((key) => compColumns.has(key));
        if (
          originalBaseField &&
          (!hasOriginalSnapshot || savedOriginalBase <= 0)
        ) {
          update[originalBaseField] = originalBase;
        }
      }
      await compTable.updateRow(update);
      let compOriginalCountStored = hasSavedOriginalCount;
      if (!hasSavedOriginalCount) {
        const savedDedicated = await persistOptional(
          compTable,
          row.id,
          compColumns,
          ["original_headcount", "allocation_headcount"],
          savedOriginalCount,
        );
        // Preserve current_headcount as the shared Original Count in
        // legacy schemas without original_headcount/allocation_headcount.
        compOriginalCountStored = Boolean(savedDedicated);
        if (!compOriginalCountStored) {
          bundle.diagnostics = {
            ...(bundle.diagnostics || {}),
            compOriginalCountNotPersisted:
              "Budget_Distribution_Comp has no original_headcount/current_headcount column; add an Int column named original_headcount.",
          };
        }
      }
      await persistOptional(
        compTable,
        row.id,
        compColumns,
        ["current_headcount"],
        Number(stats.current) || 0,
      );
      await persistOptional(
        compTable,
        row.id,
        compColumns,
        ["current_budget_base"],
        stats.base,
      );
      Object.assign(row, {
        budget_base: stats.base,
        calculated_budget: originalBudget,
        applied_budget: updatedBudget,
        percentage: updatedPct,
        // Return live Current Count to the response only; do not persist it
        // over the legacy Original Count snapshot.
        current_headcount: Number(stats.current) || 0,
        current_budget_base: stats.base,
        total_utilization: stats.utilized,
        original_headcount: compOriginalCountStored ? savedOriginalCount : "",
        original_headcount_is_persisted: compOriginalCountStored,
        comp_manager_display: details.name || details.compKey,
      });
    }

    // A Comp Manager whose whole team was delegated away (or became not
    // eligible) is no longer in compLabels for this Tech-ED, so the loop above
    // never refreshed that row. Its old applied_budget would stay in the
    // Tech-ED's allotted total and block every new % change. Keep the row and
    // its Original Count snapshot, but bring the live figures down to zero.
    for (const staleRow of bundle.compManager) {
      if (String(staleRow.appraisal_cycle_id) !== cycleId) continue;
      if (touchedCompRowIds.has(String(staleRow.id))) continue;
      if (!staleRow.id) continue;
      if (
        n(staleRow.budget_base) === 0 &&
        n(staleRow.applied_budget) === 0 &&
        staleRow.current_headcount !== "" &&
        n(staleRow.current_headcount) === 0
      )
        continue;
      const staleParent = bundle.techEd.find(
        (parent) =>
          String(parent.id) === String(staleRow.budget_distribution_id),
      );
      const staleHasTransferHistory = compManagerTransferHistory.some(
        (transfer) =>
          staleParent &&
          transferHistoryTouchesComp(
            transfer,
            staleParent.appraiser_tech_ed_id,
            staleRow.comp_manager,
          ),
      );
      await compTable.updateRow({
        ROWID: staleRow.id,
        budget_base: 0,
        ...(staleHasTransferHistory ? {} : { applied_budget: 0 }),
        total_utilization: 0,
      });
      // A stale Comp Manager can have zero live employees after delegation.
      // In legacy schemas current_headcount is the saved Original Count, so
      // never zero it just because the live team is now empty.
      const hasDedicatedCompSnapshot = compColumns
        ? ["original_headcount", "allocation_headcount"].some((name) =>
            Array.from(compColumns).some(
              (column) => column.toLowerCase() === name,
            ),
          )
        : false;
      if (hasDedicatedCompSnapshot) {
        await persistOptional(
          compTable,
          staleRow.id,
          compColumns,
          ["current_headcount"],
          0,
        );
      }
      await persistOptional(
        compTable,
        staleRow.id,
        compColumns,
        ["current_budget_base"],
        0,
      );
      Object.assign(staleRow, {
        budget_base: 0,
        ...(staleHasTransferHistory ? {} : { applied_budget: 0 }),
        total_utilization: 0,
        current_headcount: 0,
      });
    }

    // Org totals are the roll-up of the Tech-ED allocations. Preserve the
    // original budget once captured; refresh the current/applied total each read.
    const cycleTech = bundle.techEd.filter(
      (row) => String(row.appraisal_cycle_id) === cycleId,
    );
    const previousOrgBase = n(master.org_budget_base);
    const previousOrgOriginalRaw = n(master.calculated_budget);
    const orgPct = n(master.budget_percentage);
    const orgPctSet = Boolean(master.budget_percentage_is_set);
    // Normalize legacy snapshots from base * (1 + %) to the canonical
    // Budget Master calculation base * percentage / 100.
    const savedOrgOriginalBase = n(
      master.original_budget_base || master.original_base,
    );
    const orgSnapshotBase =
      savedOrgOriginalBase > 0 ? savedOrgOriginalBase : orgBase;
    const previousOrgOriginal =
      previousOrgOriginalRaw > orgSnapshotBase + 0.5
        ? previousOrgOriginalRaw - orgSnapshotBase
        : previousOrgOriginalRaw;
    const looksLikeCorruptTinyOrgSnapshot =
      previousOrgOriginal > 0 &&
      previousOrgOriginal < 1000 &&
      orgBase >= 100000;
    // Keep the original amount captured at first allocation. Eligibility and
    // assignment changes affect the live base and Updated Budget only.
    const hasOrgOriginalSnapshot =
      orgPctSet && !looksLikeCorruptTinyOrgSnapshot && previousOrgOriginal > 0;
    const orgOriginalBase = hasOrgOriginalSnapshot
      ? savedOrgOriginalBase > 0
        ? savedOrgOriginalBase
        : orgBase
      : orgBase;
    const orgOriginal = hasOrgOriginalSnapshot
      ? previousOrgOriginal
      : orgPctSet
        ? (orgOriginalBase * orgPct) / 100
        : 0;
    const orgUpdated = orgPctSet ? (orgBase * orgPct) / 100 : 0;
    const savedOrgOriginalCountValue = master.original_headcount;
    const hasSavedOrgOriginalCount =
      savedOrgOriginalCountValue !== null &&
      savedOrgOriginalCountValue !== undefined &&
      String(savedOrgOriginalCountValue).trim() !== "" &&
      (n(savedOrgOriginalCountValue) > 0 || currentAppraisalRows.length === 0);
    // Org Original Count is a snapshot too. Never rewrite it on GET based on
    // current eligibility or assignment data; those belong in Current Count.
    const orgOriginalCountIsSet = hasSavedOrgOriginalCount;
    const savedOrgOriginalCount = orgOriginalCountIsSet
      ? n(savedOrgOriginalCountValue)
      : currentAppraisalRows.length;
    const orgFields = {
      ROWID: master.id,
      // Live sum of previous-appraisal Total CTC for the exact Active + Eligible current roster.
      // The original snapshot belongs in original_budget_base/original_base.
      org_budget_base: orgBase,
      [masterCalcField]: orgOriginal,
      applied_budget: orgUpdated,
      budget_utilized: orgUtilized,
    };
    if (masterColumns) {
      const originalBaseField = ["original_budget_base", "original_base"].find(
        (key) => masterColumns.has(key),
      );
      if (
        originalBaseField &&
        orgPctSet &&
        (!hasOrgOriginalSnapshot || savedOrgOriginalBase <= 0)
      ) {
        orgFields[originalBaseField] = orgOriginalBase;
      }
    }
    await masterTable.updateRow(orgFields);
    // Original Count and Current Count have separate Data Store columns.
    // Save the original baseline only once; refresh the live count every GET.
    let orgOriginalCountStored = hasSavedOrgOriginalCount;
    if (!hasSavedOrgOriginalCount) {
      orgOriginalCountStored = await persistOptional(
        masterTable,
        master.id,
        masterColumns,
        ["original_headcount"],
        savedOrgOriginalCount,
      );
    }
    await persistOptional(
      masterTable,
      master.id,
      masterColumns,
      ["current_headcount"],
      cycleFilteredEmployees.length,
    );
    await persistOptional(
      masterTable,
      master.id,
      masterColumns,
      ["current_budget_base"],
      orgBase,
    );
    Object.assign(master, {
      org_budget_base: orgBase,
      original_budget_base: orgOriginalBase,
      calculated_budget: orgOriginal,
      applied_budget: orgUpdated,
      budget_utilized: orgUtilized,
      current_budget_base: orgBase,
      current_headcount: cycleFilteredEmployees.length,
      original_headcount: orgOriginalCountStored ? savedOrgOriginalCount : "",
    });
  }

  // Keep the cycle-scoped, Employee_Master-enriched roster built above.
  // Replacing it with raw Appraisal_Sheet rows here discarded the resolved
  // Comp Manager display identity and could mix employees from other cycles.
  // filterOwn() uses this canonical roster to resolve a Comp Manager's
  // current employees to their Tech-Ed parent allocation.

  return bundle;
}

module.exports = async function (req, res) {
  try {
    const method = String(req.method || "GET").toUpperCase();
    if (method === "OPTIONS") return sendJson(res, 200, { success: true });

    const a = await checkAccess(req);
    if (a?.role === "locationHr") {
      const assigned = String(a.scope?.location || "").trim();
      const requestUrl = new URL(String(req.url || "/"), "http://local");
      const requestParams = req.queryParams || req.query || {};
      const requested = String(
        requestParams.location || requestUrl.searchParams.get("location") || "",
      ).trim();
      const locationRows = await getAllRows(
        catalyst.initialize(req, { scope: "admin" }),
        "Location_Master",
      );
      const key = (raw) =>
        String(raw || "")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
      const aliases = (raw) => {
        const wanted = key(raw);
        const row = locationRows.find((item) =>
          [
            firstValue(item, ["location_name", "name", "location"]),
            firstValue(item, ["location_code", "code", "short_code"]),
            idOf(item),
          ].some((candidate) => key(candidate) === wanted),
        );
        return new Set(
          [
            raw,
            row && firstValue(row, ["location_name", "name", "location"]),
            row && firstValue(row, ["location_code", "code", "short_code"]),
            row && idOf(row),
          ]
            .map(key)
            .filter(Boolean),
        );
      };
      const assignedAliases = aliases(assigned);
      const requestIsAllLocations = [
        "all",
        "all locations",
        "alllocations",
      ].includes(key(requested));
      // Location HR's location is fixed by its assignment. Treat an "All"
      // header selection as that assigned location, never as a global request.
      const requestedAliases =
        requested && !requestIsAllLocations
          ? aliases(requested)
          : assignedAliases;
      if (
        !assigned ||
        ![...assignedAliases].some((alias) => requestedAliases.has(alias))
      )
        throw new access.HttpError(
          403,
          "You can access budget information only for your assigned location.",
        );
    }
    requireBudgetScreen(a, method === "GET" ? "view" : "edit");

    // Budget tables are accessed server-side after accessCore has already authorized
    // the signed-in user. Use the admin-scoped Catalyst app here so Data Store
    // App User table permissions cannot turn an authorized budget request into
    // a 500 error.
    const app = catalyst.initialize(req, { scope: "admin" });

    if (method === "GET") {
      const budgetRequestStartedAt = Date.now();
      const budgetStages = [];
      WRITE_STATS.written = 0;
      WRITE_STATS.skipped = 0;
      WRITE_STATS.ms = 0;
      WRITE_STATS.fields = {};
      WRITE_STATS.columnsMs = 0;
      const logBudgetStage = (stage, details = {}) => {
        budgetStages.push(
          stage + " @" + (Date.now() - budgetRequestStartedAt) + "ms",
        );
        console.info("[budgetmasterapi:get]", {
          stage,
          elapsedMs: Date.now() - budgetRequestStartedAt,
          ...details,
        });
      };
      logBudgetStage("request started");

      // Keep this endpoint limited to the three budget tables. The frontend
      // already loads the full employee roster through employeesapi; scanning
      // both employee tables again here caused Catalyst's execution timeout.
      // Avoid overlapping multiple datastore scans on the same request.
      const cachedSource = await readBudgetSourceSnapshot(app);
      const rawBundle = cloneBudgetBundle(cachedSource.rawBundle);
      const sourceRows = cachedSource.sourceRows;
      logBudgetStage("shared budget/source snapshot ready", {
        masterRows: rawBundle.master.length,
        techEdRows: rawBundle.techEd.length,
        compManagerRows: rawBundle.compManager.length,
        appraisalRows: sourceRows.appraisalRows.length,
        payrollRows: sourceRows.payrollRows.length,
      });
      const techEdOwners = await readTechEdOwners(app, sourceRows);
      logBudgetStage("Tech-Ed owners resolved", {
        owners: techEdOwners.length,
      });
      const requestUrl = new URL(String(req.url || "/"), "http://local");
      const requestParams = req.queryParams || req.query || {};
      const requestedBudgetLocation = String(
        a?.role === "locationHr"
          ? a.scope?.location || ""
          : requestParams.location ||
              requestUrl.searchParams.get("location") ||
              "",
      ).trim();
      let calculatedBundle = rawBundle;
      try {
        const requestedBudgetCycleType = String(
          requestParams.cycleType ||
            requestUrl.searchParams.get("cycleType") ||
            "",
        ).trim();
        calculatedBundle = await calculateBudgetBases(
          app,
          rawBundle,
          techEdOwners,
          sourceRows,
          requestedBudgetLocation,
          requestedBudgetCycleType,
        );
        logBudgetStage("budget calculations and persistence complete", {
          techEdRows: calculatedBundle.techEd.length,
          compManagerRows: calculatedBundle.compManager.length,
          activeCycleId: calculatedBundle.active_appraisal_cycle_id || "",
        });
        if (WRITE_STATS.written > 0) invalidateBudgetReadCache();
      } catch (calculationError) {
        // Never report a successful zero-budget response when source calculations
        // failed. Return the actionable source/schema error to the frontend.
        console.error("Budget base calculation failed:", calculationError);
        return sendJson(res, 500, {
          success: false,
          message:
            "Could not calculate budget from Appraisal_Sheet: " +
            String(
              (calculationError && calculationError.message) ||
                calculationError,
            ),
        });
      }
      // Resolve every Comp Manager allocation label from Employee_Master,
      // not only managers present in the current Appraisal_Sheet roster.
      // This applies uniformly to every location and keeps the stable Employee
      // ID visible alongside the name (names alone are not unique).
      const managerMasterRows = sourceRows.masterEmployeeRows || [];
      const managerByEmployeeId = new Map();
      const managerByRowId = new Map();
      const managerByName = new Map();
      managerMasterRows.forEach((employee) => {
        const employeeId = String(
          firstValue(employee, ["emp_id", "empId", "employee_id"]) || "",
        ).trim();
        const employeeName = String(
          firstValue(employee, ["emp_name", "employee_name", "name"]) || "",
        ).trim();
        const rowId = idOf(employee);
        if (employeeId)
          managerByEmployeeId.set(employeeId.toLowerCase(), employee);
        if (rowId) managerByRowId.set(String(rowId), employee);
        if (employeeName)
          managerByName.set(employeeName.toLowerCase(), employee);
      });
      // A Comp Manager who has since been deleted from Employee_Master is not
      // sent back: the saved allocation row stays in Budget_Distribution_Comp
      // (nothing is deleted from the table), but it no longer appears on the
      // Budget Distribution screens. Only applied when Employee_Master was
      // actually read, so a failed read never hides real allocations.
      // Only a value that is an Employee ID (EMP004, LT02922) is judged this way; a manager
      // saved by name (e.g. a director) is never hidden.
      const managerFound = (row) => {
        const rawManager = String(row.comp_manager || "").trim();
        if (!rawManager) return true;
        if (
          !/^[A-Za-z]{1,6}\d{2,}$/.test(rawManager.split(/\s+-\s+/)[0].trim())
        )
          return true;
        const parts = rawManager.split(/\s+-\s+/);
        return Boolean(
          managerByEmployeeId.get(parts[0].trim().toLowerCase()) ||
          managerByRowId.get(parts[0].trim()) ||
          managerByName.get(rawManager.toLowerCase()) ||
          (parts.length > 1
            ? managerByName.get(parts.slice(1).join(" - ").toLowerCase())
            : null),
        );
      };
      if (managerMasterRows.length) {
        calculatedBundle.compManager = (
          calculatedBundle.compManager || []
        ).filter(managerFound);
      }
      calculatedBundle.compManager = (calculatedBundle.compManager || []).map(
        (row) => {
          const rawManager = String(row.comp_manager || "").trim();
          if (!rawManager) return row;
          const parts = rawManager.split(/\s+-\s+/);
          const managerKey = parts[0].trim().toLowerCase();
          const manager =
            managerByEmployeeId.get(managerKey) ||
            managerByRowId.get(parts[0].trim()) ||
            managerByName.get(rawManager.toLowerCase()) ||
            (parts.length > 1
              ? managerByName.get(parts.slice(1).join(" - ").toLowerCase())
              : null);
          if (!manager) return row;
          const employeeId = String(
            firstValue(manager, ["emp_id", "empId", "employee_id"]) || "",
          ).trim();
          const employeeName = String(
            firstValue(manager, ["emp_name", "employee_name", "name"]) || "",
          ).trim();
          return employeeId && employeeName
            ? {
                ...row,
                comp_manager_display: employeeId + " - " + employeeName,
              }
            : row;
        },
      );

      let sessionUser = null;
      try {
        sessionUser = await catalyst
          .initialize(req)
          .userManagement()
          .getCurrentUser();
      } catch (_) {
        sessionUser = null;
      }
      const bundle = filterOwn(
        calculatedBundle,
        a,
        techEdOwners,
        sourceRows.masterEmployeeRows || [],
        sourceRows.appraisalRows || [],
        sessionUser,
        requestedBudgetLocation,
      );
      let responseTechEdOwners = techEdOwners;
      if (a?.role === "locationHr") {
        const activeRef = cycleReference(
          calculatedBundle.active_appraisal_cycle_id || "",
        )
          .trim()
          .toLowerCase();
        const activeCycleForBundle = (sourceRows.cycleRows || []).find(
          (cycle) =>
            cycleIdOf(cycle) ===
            String(calculatedBundle.active_appraisal_cycle_id || ""),
        );
        const activeName = cycleNameOf(activeCycleForBundle || {})
          .trim()
          .toLowerCase();
        const belongsToAssignedCycle = (row) => {
          const ref = cycleReference(
            value(row, "appraisal_cycle_id") || value(row, "cycle_id"),
          )
            .trim()
            .toLowerCase();
          return Boolean(
            ref && (ref === activeRef || (activeName && ref === activeName)),
          );
        };
        bundle.master = (bundle.master || []).filter(belongsToAssignedCycle);
        bundle.techEd = (bundle.techEd || []).filter(belongsToAssignedCycle);
        bundle.compManager = (bundle.compManager || []).filter(
          belongsToAssignedCycle,
        );
        bundle.transferCompManager = (bundle.transferCompManager || []).filter(
          belongsToAssignedCycle,
        );
        const rosterTechEd = new Set(
          (bundle.employeeRoster || [])
            .flatMap((employee) => [
              ownerKey(employee.appraiser_tech_ed),
              ownerKey(employee.appraiser_tech_ed_appraisal_sheet),
            ])
            .filter(Boolean),
        );
        if (calculatedBundle.diagnostics?.cycleType === "Exceptional") {
          // Exceptional has no Annual Appraisal_Sheet roster. Resolve the Tech-Ed
          // directory against Employee_Master and keep only owners in the assigned
          // Location HR location instead of returning an empty or global list.
          const normalizeLocation = (raw) =>
            referenceText(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
          const selectedLocationRow = (sourceRows.locationRows || []).find((location) =>
            [
              firstValue(location, ["location_name", "name", "location"]),
              firstValue(location, ["location_code", "code", "short_code"]),
              idOf(location),
            ].some((candidate) => normalizeLocation(candidate) === normalizeLocation(requestedBudgetLocation)),
          );
          const allowedLocationAliases = new Set([
            requestedBudgetLocation,
            selectedLocationRow && firstValue(selectedLocationRow, ["location_name", "name", "location"]),
            selectedLocationRow && firstValue(selectedLocationRow, ["location_code", "code", "short_code"]),
            selectedLocationRow && idOf(selectedLocationRow),
          ].map(normalizeLocation).filter(Boolean));
          const masterRows = sourceRows.masterEmployeeRows || [];
          responseTechEdOwners = techEdOwners.filter((owner) => {
            const master = masterRows.find((employee) =>
              [
                firstValue(employee, ["emp_id", "employee_id"]),
                idOf(employee),
              ].filter(Boolean).some((identity) =>
                [
                  owner.employee_id,
                  owner.row_id,
                  owner.ROWID,
                ].filter(Boolean).some((alias) => normalizeLocation(identity) === normalizeLocation(alias)),
              ),
            );
            if (!master) return false;
            const ownerLocation = firstValue(master, [
              "location",
              "work_location",
              "location_name",
              "location_code",
              "location_id",
              "system_location",
              "emp_location",
            ]);
            return allowedLocationAliases.has(normalizeLocation(ownerLocation));
          });
        } else {
          responseTechEdOwners = techEdOwners.filter((owner) =>
            [
              owner.employee_id,
              owner.row_id,
              owner.ROWID,
              owner.assignment,
              owner.name,
              owner.email,
              owner.email_id,
            ].some((value) => rosterTechEd.has(ownerKey(value))),
          );
        }
      } else if (calculatedBundle.diagnostics?.cycleType === "Exceptional") {
        // Global HR also sees only Tech-Eds belonging to the selected location.
        const activeCycleForBundle = (sourceRows.cycleRows || []).find(
          (cycle) => cycleIdOf(cycle) === String(calculatedBundle.active_appraisal_cycle_id || ""),
        );
        const selectedLocation =
          requestedBudgetLocation ||
          firstValue(activeCycleForBundle || {}, ["location", "cycle_location", "cycleLocation"]);
        const normalizeLocation = (raw) =>
          referenceText(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
        if (selectedLocation && !["all", "all locations"].includes(String(selectedLocation).trim().toLowerCase())) {
          const selectedLocationRow = (sourceRows.locationRows || []).find((location) =>
            [
              firstValue(location, ["location_name", "name", "location"]),
              firstValue(location, ["location_code", "code", "short_code"]),
              idOf(location),
            ].some((candidate) => normalizeLocation(candidate) === normalizeLocation(selectedLocation)),
          );
          const allowedLocationAliases = new Set([
            selectedLocation,
            selectedLocationRow && firstValue(selectedLocationRow, ["location_name", "name", "location"]),
            selectedLocationRow && firstValue(selectedLocationRow, ["location_code", "code", "short_code"]),
            selectedLocationRow && idOf(selectedLocationRow),
          ].map(normalizeLocation).filter(Boolean));
          const masterRows = sourceRows.masterEmployeeRows || [];
          responseTechEdOwners = techEdOwners.filter((owner) => {
            const master = masterRows.find((employee) =>
              [
                firstValue(employee, ["emp_id", "employee_id"]),
                idOf(employee),
              ].filter(Boolean).some((identity) =>
                [owner.employee_id, owner.row_id, owner.ROWID]
                  .filter(Boolean)
                  .some((alias) => normalizeLocation(identity) === normalizeLocation(alias)),
              ),
            );
            if (!master) return false;
            const ownerLocation = firstValue(master, [
              "location", "work_location", "location_name", "location_code",
              "location_id", "system_location", "emp_location",
            ]);
            return allowedLocationAliases.has(normalizeLocation(ownerLocation));
          });
        }
      }
      bundle.transferCompManager = (bundle.transferCompManager || []).map(
        (row) => {
          const rawOwner = String(row.comp_manager || "").trim();
          const ownerPartsForIdentity = rawOwner.split(/\s+-\s+/);
          const ownerIdForIdentity = ownerPartsForIdentity[0]
            .trim()
            .toLowerCase();
          const ownerNameForIdentity =
            ownerPartsForIdentity.length > 1
              ? ownerPartsForIdentity.slice(1).join(" - ").trim().toLowerCase()
              : "";
          const signedInEmail = String(a.user?.email || a.user?.email_id || "")
            .trim()
            .toLowerCase();
          const signedInName = String(
            a.user?.name ||
              a.user?.display_name ||
              [a.user?.first_name, a.user?.last_name].filter(Boolean).join(" "),
          )
            .trim()
            .toLowerCase();
          const authenticatedEmployee = (
            sourceRows.masterEmployeeRows || []
          ).find((employee) => {
            const employeeEmail = String(
              firstValue(employee, [
                "email",
                "email_id",
                "work_email",
                "official_email",
              ]) || "",
            )
              .trim()
              .toLowerCase();
            return signedInEmail && employeeEmail === signedInEmail;
          });
          const authenticatedEmployeeId = String(
            firstValue(authenticatedEmployee, [
              "emp_id",
              "empId",
              "employee_id",
            ]) || "",
          )
            .trim()
            .toLowerCase();
          const isSignedInManager =
            a.role === "compMgr" &&
            Boolean(
              (authenticatedEmployeeId &&
                ownerIdForIdentity === authenticatedEmployeeId) ||
              (signedInName &&
                (ownerNameForIdentity === signedInName ||
                  rawOwner.toLowerCase() === signedInName)),
            );
          const rawManager = String(row.comp_manager || "").trim();
          if (!rawManager)
            return { ...row, is_signed_in_manager: isSignedInManager };
          const parts = rawManager.split(/\s+-\s+/);
          const managerKey = parts[0].trim().toLowerCase();
          const manager =
            managerByEmployeeId.get(managerKey) ||
            managerByRowId.get(parts[0].trim()) ||
            managerByName.get(rawManager.toLowerCase()) ||
            (parts.length > 1
              ? managerByName.get(parts.slice(1).join(" - ").toLowerCase())
              : null);
          if (!manager)
            return { ...row, is_signed_in_manager: isSignedInManager };
          const employeeId = String(
            firstValue(manager, ["emp_id", "empId", "employee_id"]) || "",
          ).trim();
          const employeeName = String(
            firstValue(manager, ["emp_name", "employee_name", "name"]) || "",
          ).trim();
          return employeeId && employeeName
            ? {
                ...row,
                comp_manager_display: employeeId + " - " + employeeName,
                is_signed_in_manager: isSignedInManager,
              }
            : { ...row, is_signed_in_manager: isSignedInManager };
        },
      );
      const budgetCycleRefs = new Set(
        (bundle.master || [])
          .map((row) =>
            String(row.appraisal_cycle_id || "")
              .trim()
              .toLowerCase(),
          )
          .filter(Boolean),
      );
      const isArchivedCycle = (cycle) => {
        const status = String(
          firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) ||
            "",
        )
          .trim()
          .toLowerCase();
        const archived = firstValue(cycle, [
          "archived",
          "is_archived",
          "isArchived",
        ]);
        const hidden = firstValue(cycle, ["hidden", "is_hidden"]);
        return (
          status === "archived" ||
          [true, 1, "true", "1", "yes"].includes(
            typeof archived === "string"
              ? archived.trim().toLowerCase()
              : archived,
          ) ||
          [true, 1, "true", "1", "yes"].includes(
            typeof hidden === "string" ? hidden.trim().toLowerCase() : hidden,
          )
        );
      };
      // When the header names a Location / Cycle type, only that cycle may be
      // shown. If that location has no such cycle (for example no Exceptional
      // cycle yet), show nothing instead of falling back to another cycle such
      // as the location's Annual cycle.
      const displayRequestParams = req.queryParams || req.query || {};
      const displayRequestUrl = new URL(String(req.url || "/"), "http://local");
      const displayScopeRequested = Boolean(
        String(
          displayRequestParams.cycleType ||
            displayRequestUrl.searchParams.get("cycleType") ||
            "",
        ).trim() ||
        String(
          displayRequestParams.location ||
            displayRequestUrl.searchParams.get("location") ||
            "",
        ).trim(),
      );
      const displayCycle =
        sourceRows.cycleRows.find(
          (cycle) =>
            cycleIdOf(cycle) ===
            String(calculatedBundle.active_appraisal_cycle_id || ""),
        ) ||
        (displayScopeRequested
          ? null
          : sourceRows.cycleRows
              .filter(
                (cycle) =>
                  !isArchivedCycle(cycle) &&
                  budgetCycleRefs.has(cycleIdOf(cycle).toLowerCase()),
              )
              .sort((left, right) => cycleRank(right) - cycleRank(left))[0] ||
            null);
      const displayCycleId = displayCycle ? cycleIdOf(displayCycle) : "";
      logBudgetStage("response ready", {
        returnedTechEdRows: bundle.techEd.length,
        returnedCompManagerRows: bundle.compManager.length,
        returnedRosterRows: (bundle.employeeRoster || []).length,
      });
      // Exceptional cycles have no Annual Appraisal_Sheet Tech-Ed assignments.
      // Offer every active Employee_Master employee in the selected cycle location,
      // so HR can choose the Tech-Ed owner before any Exceptional employees exist.
      if (calculatedBundle.diagnostics?.cycleType === "Exceptional") {
        const activeCycleForCandidates = (sourceRows.cycleRows || []).find(
          (cycle) => cycleIdOf(cycle) === String(calculatedBundle.active_appraisal_cycle_id || ""),
        );
        const selectedLocationForCandidates =
          requestedBudgetLocation ||
          firstValue(activeCycleForCandidates || {}, ["location", "cycle_location", "cycleLocation"]);
        responseTechEdOwners = buildTechEdCandidateDirectory(
          sourceRows.masterEmployeeRows || [],
          selectedLocationForCandidates,
          sourceRows.locationRows || [],
        );
      }

      return sendJsonCompressed(req, res, 200, {
        success: true,
        data: bundle.techEd,
        master: bundle.master,
        techEd: bundle.techEd,
        compManager: bundle.compManager,
        compManagerTransferOptions: bundle.transferCompManager || [],
        techEdOwners: responseTechEdOwners,
        employeeRoster: bundle.employeeRoster || [],
        techEdCount: responseTechEdOwners.length,
        diagnostics: calculatedBundle.diagnostics || null,
        timing: { stages: budgetStages, writes: { ...WRITE_STATS } },
        active_appraisal_cycle_id:
          calculatedBundle.active_appraisal_cycle_id || "",
        display_appraisal_cycle_id: displayCycleId,
        more_records: false,
        next_token: null,
      });
    }

    if (method === "PUT") invalidateBudgetReadCache();

    if (method !== "PUT") {
      return sendJson(res, 405, {
        success: false,
        message: "Method not allowed",
      });
    }

    // Comp Manager accounts no longer have Budget Distribution write actions.
    // Their read-only allocation data remains available to shared appraisal calculations.
    if (a?.role === "compMgr") {
      throw new access.HttpError(
        403,
        "Budget Distribution is not available for Comp Manager accounts.",
      );
    }

    const body = await parseBody(req);
    const resource = String(body.resource || "master").toLowerCase();
    let id = String(body.id || "").trim();

    // HR may manage any non-archived cycle, including Closed cycles.
    // Tech-Ed and Comp Manager may edit only an Active cycle.
    const cycleRowsForWrite = await getAllRows(app, "Appraisal_Cycle_Master");
    const budgetMasterRowsForWrite = await getAllRows(app, "Budget_Master");
    const budgetCycleRefsForWrite = new Set(
      budgetMasterRowsForWrite
        .map((row) =>
          cycleReference(value(row, "appraisal_cycle_id")).toLowerCase(),
        )
        .filter(Boolean),
    );
    const requestedCycleId = String(
      body.appraisal_cycle_id || body.cycle_id || "",
    ).trim();
    const requestedCycleKey = requestedCycleId.toLowerCase();
    // Location HR may perform the same budget operations as Global HR, but
    // only against a cycle belonging to its assigned location.
    const assignedLocation =
      a?.role === "locationHr" ? String(a.scope?.location || "").trim() : "";
    const locationRowsForWrite = assignedLocation
      ? await getAllRows(app, "Location_Master")
      : [];
    const normalizeLocationKey = (raw) =>
      String(raw || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    const aliasesForLocation = (raw) => {
      const key = normalizeLocationKey(raw);
      const row = locationRowsForWrite.find((item) =>
        [
          firstValue(item, ["location_name", "name", "location"]),
          firstValue(item, ["location_code", "code", "short_code"]),
          idOf(item),
        ].some((candidate) => normalizeLocationKey(candidate) === key),
      );
      return new Set(
        [
          raw,
          row && firstValue(row, ["location_name", "name", "location"]),
          row && firstValue(row, ["location_code", "code", "short_code"]),
          row && idOf(row),
        ]
          .map(normalizeLocationKey)
          .filter(Boolean),
      );
    };
    const assignedLocationAliases = assignedLocation
      ? aliasesForLocation(assignedLocation)
      : new Set();
    const cycleIsInAssignedLocation = (cycle) => {
      if (!assignedLocation) return true;
      const cycleLocation = String(
        firstValue(cycle || {}, [
          "location",
          "cycle_location",
          "cycleLocation",
        ]) || "",
      ).trim();
      if (
        !cycleLocation ||
        ["all", "all locations"].includes(cycleLocation.toLowerCase())
      )
        return false;
      const cycleAliases = aliasesForLocation(cycleLocation);
      return [...assignedLocationAliases].some((alias) =>
        cycleAliases.has(alias),
      );
    };
    const cycleHasBudgetMasterForWrite = (cycle) =>
      [cycleIdOf(cycle), cycleNameOf(cycle)].some((ref) =>
        budgetCycleRefsForWrite.has(
          String(ref || "")
            .trim()
            .toLowerCase(),
        ),
      );
    const isArchivedForWrite = (cycle) => {
      const status = String(
        firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
      )
        .trim()
        .toLowerCase();
      const archived = firstValue(cycle, [
        "archived",
        "is_archived",
        "isArchived",
      ]);
      const hidden = firstValue(cycle, ["hidden", "is_hidden"]);
      return (
        status === "archived" ||
        [true, 1, "true", "1", "yes"].includes(
          typeof archived === "string"
            ? archived.trim().toLowerCase()
            : archived,
        ) ||
        [true, 1, "true", "1", "yes"].includes(
          typeof hidden === "string" ? hidden.trim().toLowerCase() : hidden,
        )
      );
    };
    const selectedCycleForWrite = requestedCycleId
      ? cycleRowsForWrite.find((cycle) =>
          [cycleIdOf(cycle), cycleNameOf(cycle)].some(
            (ref) =>
              String(ref || "")
                .trim()
                .toLowerCase() === requestedCycleKey,
          ),
        ) || null
      : cycleRowsForWrite.find(
          (cycle) =>
            String(
              firstValue(cycle, [
                "status",
                "cycle_status",
                "appraisal_status",
              ]) || "",
            )
              .trim()
              .toLowerCase() === "active" &&
            cycleHasBudgetMasterForWrite(cycle) &&
            cycleIsInAssignedLocation(cycle),
        ) || null;
    if (
      assignedLocation &&
      selectedCycleForWrite &&
      !cycleIsInAssignedLocation(selectedCycleForWrite)
    ) {
      throw new access.HttpError(
        403,
        "You can manage budgets only for cycles in your assigned location: " +
          assignedLocation +
          ".",
      );
    }
    const selectedCycleIdForWrite = selectedCycleForWrite
      ? cycleIdOf(selectedCycleForWrite)
      : "";
    const selectedCycleStatusForWrite = String(
      firstValue(selectedCycleForWrite || {}, [
        "status",
        "cycle_status",
        "appraisal_status",
      ]) || "",
    )
      .trim()
      .toLowerCase();
    if (!selectedCycleForWrite || isArchivedForWrite(selectedCycleForWrite)) {
      throw new access.HttpError(
        409,
        "Select a valid, non-archived appraisal cycle.",
      );
    }
    if (
      selectedCycleStatusForWrite !== "active" &&
      !isHR(a.user) &&
      a?.role !== "locationHr"
    ) {
      throw new access.HttpError(
        403,
        "Closed appraisal cycles are read-only for Tech-Ed and Comp Manager.",
      );
    }
    if (
      !cycleHasBudgetMasterForWrite(selectedCycleForWrite) &&
      resource !== "master"
    ) {
      throw new access.HttpError(
        409,
        "The selected cycle has no Budget Master allocation.",
      );
    }
    const activeCycleIdForWrite = selectedCycleIdForWrite;
    const activeCycleNameForWrite = cycleNameOf(selectedCycleForWrite)
      .trim()
      .toLowerCase();
    if (
      requestedCycleId &&
      requestedCycleId !== activeCycleIdForWrite &&
      requestedCycleId.toLowerCase() !== activeCycleNameForWrite
    ) {
      throw new access.HttpError(
        409,
        "The budget row does not belong to the selected appraisal cycle.",
      );
    }
    if (id) {
      const tableId =
        resource === "master"
          ? "Budget_Master"
          : resource === "distribution"
            ? "Budget_Distribution"
            : resource === "comp" || resource === "compmanager"
              ? "Budget_Distribution_Comp"
              : "";
      if (tableId) {
        const targetRows = await getAllRows(app, tableId);
        const target = targetRows.find((row) => idOf(row) === id);
        let rowCycleId = String(
          value(target, "appraisal_cycle_id") || "",
        ).trim();
        if (
          !rowCycleId &&
          target &&
          (resource === "comp" || resource === "compmanager")
        ) {
          const parentId = String(
            value(target, "budget_distribution_id") || "",
          ).trim();
          const parent = (await getAllRows(app, "Budget_Distribution")).find(
            (row) => idOf(row) === parentId,
          );
          rowCycleId = String(value(parent, "appraisal_cycle_id") || "").trim();
        }
        const matchesActiveCycle =
          rowCycleId === activeCycleIdForWrite ||
          rowCycleId.toLowerCase() === activeCycleNameForWrite;
        if (!target || !matchesActiveCycle) {
          throw new access.HttpError(
            409,
            "This budget allocation belongs to a different appraisal cycle.",
          );
        }
      }
    }

    // Upsert cycle-scoped allocations using the actual foreign-key ROWIDs.
    // Budget_Master.appraisal_cycle_id and both cycle/parent columns are Data Store
    // foreign keys; the Tech-ED/Comp Manager varchar columns store business IDs.
    if (
      !id &&
      resource === "master" &&
      String(body.appraisal_cycle_id || "").trim()
    ) {
      if (
        a.enforced &&
        !Boolean(a.scope && a.scope.all) &&
        !isHR(a.user) &&
        a.role !== "locationHr"
      ) {
        throw new access.HttpError(
          403,
          "Only HR or Location HR can update Budget Master.",
        );
      }
      if (!a.enforced && a.role !== "locationHr") {
        const currentUser = await app.userManagement().getCurrentUser();
        if (!currentUser || !isHR(currentUser)) {
          return sendJson(res, 403, {
            success: false,
            message: "Only HR can update Budget Master.",
          });
        }
      }
      const cycleId = String(body.appraisal_cycle_id).trim();
      const existing = (await getAllRows(app, "Budget_Master")).find(
        (row) => cycleReference(value(row, "appraisal_cycle_id")) === cycleId,
      );
      if (existing) {
        // Setup/retry must be idempotent: never reset an existing location's
        // budget percentage, original snapshot, utilization, or applied amount
        // merely because the temporary cycle-setup button was clicked again.
      return sendJson(res, 200, {
          success: true,
          resource: "master",
          data: mapMaster(existing),
          existing: true,
        });
      } else {
        const masterTable = app.datastore().table(TABLES.master);
        const created = await masterTable.insertRow({
          appraisal_cycle_id: cycleId,
          budget_percentage: n(body.budget_percentage),
          budget_utilized: n(body.budget_utilized),
          org_budget_base: n(body.org_budget_base),
          calculated_budget: n(body.calculated_budget),
          applied_budget: n(body.applied_budget),
        });
        id = idOf(created);
      }
    }

    if (
      !id &&
      resource === "distribution" &&
      String(body.appraisal_cycle_id || "").trim() &&
      String(body.appraiser_tech_ed_id || "").trim()
    ) {
      const cycleId = String(body.appraisal_cycle_id).trim();
      const techEdId = String(body.appraiser_tech_ed_id)
        .trim()
        .split(/\s+-\s+/)[0]
        .slice(0, 20);
      if (
        a.enforced &&
        !Boolean(a.scope && a.scope.all) &&
        !isHR(a.user) &&
        a.role !== "locationHr" &&
        !matchesTechEdOwner(techEdId, a, await readTechEdOwners(app))
      ) {
        throw new access.HttpError(
          403,
          "You can only configure your own Tech-Ed budget.",
        );
      }
      if (a?.role !== "locationHr") {
        access.guard(a, () => access.requireAction(a, "changeBudgetConfig"));
      }
      const employeeMasterRowsForOwner = await getAllRows(app, "Employee_Master");
      const selectedOwner = employeeMasterRowsForOwner.find((employee) =>
        [readField(employee, ["emp_id", "employee_id"]), idOf(employee)]
          .some((identity) => ownerKey(identity) === ownerKey(techEdId)),
      );
      const selectedOwnerAliases = new Set([
        techEdId,
        selectedOwner && idOf(selectedOwner),
        selectedOwner && readField(selectedOwner, ["emp_id", "employee_id"]),
        selectedOwner && readField(selectedOwner, ["emp_name", "employee_name", "name"]),
      ].map(ownerKey).filter(Boolean));
      const existing = (await getAllRows(app, "Budget_Distribution")).find((row) =>
        String(value(row, "appraisal_cycle_id")) === cycleId &&
        [
          readField(row, ["appraiser_tech_ed", "appraiser_tech_ed_id", "tech_ed_id", "tech_ed"]),
        ].some((owner) => selectedOwnerAliases.has(ownerKey(referenceText(owner)))),
      );
      if (existing) {
        id = idOf(existing);
      } else {
        const distTable = app.datastore().table(TABLES.distribution);
        const calcField = pickColumn(
          await getColumnNames(distTable),
          ["calculated_budget", "claculated_budget"],
          "claculated_budget",
        );
        const employeeMasterRows = await getAllRows(app, "Employee_Master");
        const selectedTechEd = employeeMasterRows.find((employee) =>
          [
            readField(employee, ["emp_id", "employee_id"]),
            idOf(employee),
          ].some((identity) => ownerKey(identity) === ownerKey(techEdId)),
        );
        if (!selectedTechEd) {
          throw new access.HttpError(400, "The selected Tech-Ed employee was not found in Employee_Master.");
        }
        const distributionColumns = await getColumnNames(distTable);
        const hasColumn = (name) =>
          distributionColumns instanceof Set
            ? distributionColumns.has(name)
            : Array.isArray(distributionColumns)
              ? distributionColumns.some((column) => String(column).toLowerCase() === name.toLowerCase())
              : name === "appraiser_tech_ed_id";
        const insertData = {
          appraisal_cycle_id: cycleId,
          percentage:
            body.percentage === "" || body.percentage === undefined
              ? null
              : n(body.percentage),
          budget_base: n(body.budget_base),
          [calcField]: n(body.calculated_budget),
          applied_budget: n(body.applied_budget),
          total_utilization: n(body.total_utilization),
        };
        // Store both the stable employee ID and the actual Employee_Master
        // lookup ROWID when those columns exist in this Data Store schema.
        if (hasColumn("appraiser_tech_ed_id")) insertData.appraiser_tech_ed_id = techEdId;
        if (hasColumn("appraiser_tech_ed")) insertData.appraiser_tech_ed = idOf(selectedTechEd);
        if (!hasColumn("appraiser_tech_ed_id") && !hasColumn("appraiser_tech_ed")) {
          throw new Error("Budget_Distribution has no Tech-Ed owner column.");
        }
        const exceptionalError = await exceptionalAllocationError(app, {
          resource: "distribution",
          cycleId,
          amount: body.applied_budget,
        });
        if (exceptionalError) {
          return sendJson(res, 400, { success: false, message: exceptionalError });
        }
        const created = await distTable.insertRow(insertData);
        id = idOf(created);
      }
    }

    // A Comp Manager in the Tech-ED's team may have no Budget_Distribution_Comp
    // row yet: create it under the parent allocation, then update it below.
    if (
      !id &&
      (resource === "comp" || resource === "compmanager") &&
      body.budget_distribution_id &&
      String(body.comp_manager || "").trim()
    ) {
      const parentId = String(body.budget_distribution_id).trim();
      const compName = String(body.comp_manager).trim();
      const parent = (await getAllRows(app, "Budget_Distribution")).find(
        (row) => idOf(row) === parentId,
      );
      if (!parent) {
        return sendJson(res, 400, {
          success: false,
          message: "The parent Tech-Ed budget allocation was not found.",
        });
      }
      const parentCycleId = String(
        value(parent, "appraisal_cycle_id") || "",
      ).trim();
      if (
        parentCycleId !== activeCycleIdForWrite &&
        parentCycleId.toLowerCase() !== activeCycleNameForWrite
      ) {
        throw new access.HttpError(
          409,
          "Comp Manager budgets can only be created under the Active appraisal cycle.",
        );
      }
      const adminScope = Boolean(a && a.scope && a.scope.all);
      if (
        a.enforced &&
        !adminScope &&
        !matchesTechEdOwner(
          value(parent, "appraiser_tech_ed_id"),
          a,
          await readTechEdOwners(app),
        )
      ) {
        throw new access.HttpError(
          403,
          "You can only update Comp Manager budgets under your Tech-Ed.",
        );
      }
      const existingComp = (
        await getAllRows(app, "Budget_Distribution_Comp")
      ).find(
        (row) =>
          String(value(row, "budget_distribution_id")) === parentId &&
          ownerKey(value(row, "comp_manager")) === ownerKey(compName),
      );
      if (existingComp) {
        id = idOf(existingComp);
      } else {
        const compTable = app.datastore().table(TABLES.comp);
        const calcField = pickColumn(
          await getColumnNames(compTable),
          ["calculated_budget", "claculated_budget"],
          "calculated_budget",
        );
        const created = await compTable.insertRow({
          appraisal_cycle_id: String(value(parent, "appraisal_cycle_id")),
          budget_distribution_id: parentId,
          comp_manager: compName,
          percentage: 0,
          budget_base: n(body.budget_base),
          [calcField]: 0,
          applied_budget: 0,
          total_utilization: 0,
        });
        id = idOf(created);
        // Two saves at the same moment (double click, two tabs) can both miss
        // the row above and both insert. Keep the oldest row for this Comp
        // Manager under this Tech-Ed allocation and remove the others; every
        // such request ends up updating that same row.
        id = await keepOneCompRow(app, compTable, parentId, compName, id);
      }
    }
    if (!id)
      return sendJson(res, 400, {
        success: false,
        message: "Budget row id is required.",
      });

    const tables = {
      master: { table: TABLES.master, mapper: mapMaster },
      distribution: { table: TABLES.distribution, mapper: mapDistribution },
      comp: { table: TABLES.comp, mapper: mapComp },
      compmanager: { table: TABLES.comp, mapper: mapComp },
    };
    const target = tables[resource];
    if (!target)
      return sendJson(res, 400, {
        success: false,
        message: "Invalid budget resource.",
      });

    const isAdminScope = Boolean(a && a.scope && a.scope.all);
    if (!a.enforced) {
      const user = await app.userManagement().getCurrentUser();
      if (!user)
        return sendJson(res, 401, {
          success: false,
          message: "Authentication is required.",
        });
      if (!isHR(user) && resource === "master") {
        return sendJson(res, 403, {
          success: false,
          message: "Only HR can update Budget Master.",
        });
      }
    }

    const table = app.datastore().table(target.table);
    const currentRows = await getAllRows(
      app,
      Object.keys(TABLES).find((key) => TABLES[key] === target.table) ===
        "master"
        ? "Budget_Master"
        : Object.keys(TABLES).find((key) => TABLES[key] === target.table) ===
            "distribution"
          ? "Budget_Distribution"
          : "Budget_Distribution_Comp",
    );
    const current = currentRows.find((row) => idOf(row) === id);
    if (!current)
      return sendJson(res, 404, {
        success: false,
        message: "Budget row not found.",
      });

    if (resource === "comp" || resource === "compmanager") {
      const requestedPercentage = Object.prototype.hasOwnProperty.call(
        body,
        "percentage",
      )
        ? Number(body.percentage)
        : n(value(current, "percentage"));
      if (
        !Number.isFinite(requestedPercentage) ||
        requestedPercentage < 0 ||
        requestedPercentage > 100
      ) {
        return sendJson(res, 400, {
          success: false,
          message:
            "Comp Manager allotment percentage must be between 0 and 100.",
        });
      }

      const parentId = String(value(current, "budget_distribution_id") || "");
      const parentRows = await getAllRows(app, "Budget_Distribution");
      const parent = parentRows.find((row) => idOf(row) === parentId);
      if (!parent) {
        return sendJson(res, 400, {
          success: false,
          message: "The parent Tech-Ed budget allocation was not found.",
        });
      }

      // Business rule: a Comp Manager's Allot % is applied to that manager's
      // own team CTC base (Updated Budget = base x % / 100), and the Comp
      // Managers' budgets together may not exceed the Tech-Ed's Updated Budget.
      // The server recomputes the amount from its own stored base instead of
      // trusting the browser's applied_budget, so both sides always agree.
      const storedBase = n(value(current, "budget_base"));
      const rowBase = storedBase > 0 ? storedBase : n(body.budget_base);
      const requestedApplied = (rowBase * requestedPercentage) / 100;
      body.applied_budget = requestedApplied;
      // The stored base is refreshed from Appraisal_Sheet on every read; a
      // value posted by the browser must not overwrite it.
      if (storedBase > 0) delete body.budget_base;
      const siblings = await getAllRows(app, "Budget_Distribution_Comp");
      // Recalculate the Tech-Ed limit from its saved base and percentage.
      // applied_budget is a cached amount and may be stale if a prior refresh
      // did not run; the percentage formula is the source of truth.
      const parentBase = n(value(parent, "budget_base"));
      const parentPctRaw = value(parent, "percentage");
      const parentPctIsSet =
        parentPctRaw !== null &&
        parentPctRaw !== undefined &&
        String(parentPctRaw).trim() !== "";
      const calculatedParentBudget =
        parentBase > 0 && parentPctIsSet
          ? (parentBase * n(parentPctRaw)) / 100
          : n(value(parent, "applied_budget"));
      // Existing Comp Manager allocations are recomputed from their own base
      // and percentage. If a legacy row has no usable base/percentage snapshot,
      // count its saved applied amount instead of silently treating it as zero.
      const savedCompAllocation = (row) => {
        const base = n(value(row, "budget_base"));
        const pctRaw = value(row, "percentage");
        const pctIsSet =
          pctRaw !== null &&
          pctRaw !== undefined &&
          String(pctRaw).trim() !== "";
        return base > 0 && pctIsSet
          ? (base * n(pctRaw)) / 100
          : n(value(row, "applied_budget"));
      };
      const totalAfter =
        siblings
          .filter(
            (row) =>
              String(value(row, "budget_distribution_id") || "") === parentId &&
              idOf(row) !== id,
          )
          .filter((row) => {
            // A Comp Manager whose team is now empty holds no budget.
            const live = value(row, "current_headcount");
            return !(String(live).trim() !== "" && n(live) === 0);
          })
          .reduce((sum, row) => sum + savedCompAllocation(row), 0) +
        requestedApplied;
      const parentBudget = calculatedParentBudget;
      // One rupee of tolerance for floating point / rounding.
      if (totalAfter > parentBudget + 1) {
        return sendJson(res, 400, {
          success: false,
          message:
            "Allocation blocked: Comp Manager budgets would total " +
            Math.round(totalAfter).toLocaleString("en-IN") +
            ", exceeding the Tech-Ed's available budget of " +
            Math.round(parentBudget).toLocaleString("en-IN") +
            ". Reduce one or more Comp Manager percentages.",
        });
      }
    }

    if (a.enforced && !isAdminScope) {
      if (
        resource === "distribution" &&
        !matchesTechEdOwner(
          value(current, "appraiser_tech_ed_id"),
          a,
          await readTechEdOwners(app),
        )
      ) {
        throw new access.HttpError(
          403,
          "You can only update your own Tech-Ed budget.",
        );
      }
      if (resource === "comp" || resource === "compmanager") {
        const parentId = String(value(current, "budget_distribution_id") || "");
        const parents = await getAllRows(app, "Budget_Distribution");
        const parent = parents.find((row) => idOf(row) === parentId);
        if (
          !parent ||
          !matchesTechEdOwner(
            value(parent, "appraiser_tech_ed_id"),
            a,
            await readTechEdOwners(app),
          )
        ) {
          throw new access.HttpError(
            403,
            "You can only update Comp Manager budgets under your Tech-Ed.",
          );
        }
      }
      if (resource === "master" && !isHR(a.user)) {
        throw new access.HttpError(403, "Only HR can update Budget Master.");
      }
      // A Tech-Ed's own budget (their Budget_Distribution row) is set by HR.
      // The Tech-Ed allots it onward on the Comp Manager rows, whose total
      // is capped at this budget above.
      if (
        resource === "distribution" &&
        a.role !== "hr" &&
        a.role !== "locationHr" &&
        [
          "percentage",
          "budget_base",
          "applied_budget",
          "calculated_budget",
          "claculated_budget",
        ].some((key) => Object.prototype.hasOwnProperty.call(body, key))
      ) {
        throw new access.HttpError(
          403,
          "Only HR can change a Tech-Ed's budget.",
        );
      }
    }

    if (
      (resource === "master" || resource === "distribution") &&
      Object.prototype.hasOwnProperty.call(body, "applied_budget")
    ) {
      const exceptionalError = await exceptionalAllocationError(app, {
        resource,
        cycleId: value(current, "appraisal_cycle_id"),
        excludeId: id,
        amount: body.applied_budget,
      });
      if (exceptionalError) {
        return sendJson(res, 400, { success: false, message: exceptionalError });
      }
    }

    const fieldsByResource = {
      master: [
        "budget_percentage",
        "org_budget_base",
        "budget_utilized",
        "calculated_budget",
        "applied_budget",
      ],
      distribution: [
        "percentage",
        "budget_base",
        "total_utilization",
        "applied_budget",
        "appraisal_cycle_id",
        "appraiser_tech_ed_id",
      ],
      comp: [
        "percentage",
        "budget_base",
        "total_utilization",
        "applied_budget",
        "comp_manager",
        "budget_distribution_id",
        "appraisal_cycle_id",
      ],
    };
    const fields = [
      ...fieldsByResource[resource === "compmanager" ? "comp" : resource],
    ];
    let resourceColumns = null;
    if (
      resource === "distribution" ||
      resource === "comp" ||
      resource === "compmanager"
    ) {
      const columns = await getColumnNames(table);
      resourceColumns = columns;
      const fallback =
        resource === "distribution" ? "claculated_budget" : "calculated_budget";
      fields.push(
        pickColumn(
          columns,
          ["calculated_budget", "claculated_budget"],
          fallback,
        ),
      );
    }
    const update = { ROWID: id };
    fields.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        update[key] = body[key];
        // Store the stable business employee ID in the varchar Tech-Ed field,
        // even when the UI submits the friendly "Employee ID - Name" label.
        if (resource === "distribution" && key === "appraiser_tech_ed_id") {
          update[key] = String(body[key] || "")
            .trim()
            .split(/\s+-\s+/)[0]
            .slice(0, 20);
        }
      }
      // Frontend uses calculated_budget. Persist to whichever calculated
      // amount column actually exists in this Data Store table.
      if (
        (key === "claculated_budget" || key === "calculated_budget") &&
        Object.prototype.hasOwnProperty.call(body, "calculated_budget")
      ) {
        update[key] = body.calculated_budget;
      }
    });

    const changed = Object.keys(update).filter((key) => key !== "ROWID");
    if (!changed.length)
      return sendJson(res, 400, {
        success: false,
        message: "No budget fields were provided.",
      });

    access.guard(a, function () {
      if (
        resource === "master" ||
        resource === "distribution" ||
        resource === "comp" ||
        resource === "compmanager"
      ) {
        if (
          changed.some((key) =>
            [
              "budget_percentage",
              "org_budget_base",
              "budget_base",
              "percentage",
              "calculated_budget",
              "claculated_budget",
              "applied_budget",
            ].includes(key),
          )
        ) {
          try {
            access.requireAction(a, "changeBudgetConfig");
          } catch (e) {
            if (!(e instanceof access.HttpError)) throw e;
          }
        }
        if (
          changed.some((key) =>
            ["budget_utilized", "total_utilization"].includes(key),
          )
        ) {
          try {
            access.requireAction(a, "allotNextLevel");
          } catch (e) {
            if (!(e instanceof access.HttpError)) throw e;
          }
        }
      }
    });

    const updated = await table.updateRow(update);
    return sendJson(res, 200, {
      success: true,
      resource,
      data: target.mapper(updated),
    });
  } catch (error) {
    if (error instanceof access.HttpError) return sendAccessError(res, error);
    console.error("budgetmasterapi:", error);
    return sendJson(res, 500, {
      success: false,
      message: error && error.message ? error.message : "Budget API failed.",
    });
  }
};