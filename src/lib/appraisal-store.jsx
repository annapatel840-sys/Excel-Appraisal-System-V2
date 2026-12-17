// import { hikeAmountFromPct, hikePctFromAmount, roundPct } from "./hike-math";
// import { jsx as _jsx } from "react/jsx-runtime";
// import {
//   createContext,
//   useCallback,
//   useContext,
//   useEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";

// import { COLUMNS, normalizeManagerRating } from "./appraisal-data";
// import { catalystFetch, catalystFunctionUrl } from "./catalyst-api";
// import { useCatalystUser } from "./catalyst-auth";
// import { getViewAsSelected, useViewAs } from "./view-as-store";
// import { invalidatePayrollCycleReads } from "./payroll-cycle-api";
// import { fetchAppraisalRoster, invalidateEmployeeRoster, isActiveEligible } from "./employee-roster";
// import { readSheetSnapshot, snapshotKey, writeSheetSnapshot } from "./roster-snapshot";

// const CURRENT_USER = "Unknown user";
// // Set from Appraisal_Cycle_Master before loading or saving current-cycle data.
// let APPRAISAL_YEAR = "";
// // The browser copy of the audit trail belongs to one signed-in user (it holds
// // salary changes) and is removed on sign-out (see clearBrowserData).
// export const AUDIT_LOCAL_STORAGE_PREFIX = "appraisal.auditTrail.v2:";
// // Older builds kept one copy for everybody on the browser.
// const LEGACY_AUDIT_LOCAL_STORAGE_KEY = "appraisal.auditTrail.v1";
// const AUDIT_LOCAL_STORAGE_LIMIT = 5000;
// const auditStorageKey = (scope) =>
//   AUDIT_LOCAL_STORAGE_PREFIX + String(scope || "anonymous").trim().toLowerCase();

// const parseAuditEntries = (raw) => {
//   const parsed = raw ? JSON.parse(raw) : [];
//   return Array.isArray(parsed)
//     ? parsed.filter((entry) => entry && entry.empId && entry.field).slice(0, AUDIT_LOCAL_STORAGE_LIMIT)
//     : [];
// };

// // userName: the signed-in user's display name, to keep their own unsaved
// // entries from the shared legacy copy; everything else in it is dropped.
// const readLocalAuditTrail = (scope, userName) => {
//   try {
//     if (typeof window === "undefined") return [];
//     const own = parseAuditEntries(window.localStorage.getItem(auditStorageKey(scope)));
//     const legacyRaw = window.localStorage.getItem(LEGACY_AUDIT_LOCAL_STORAGE_KEY);
//     if (legacyRaw === null) return own;
//     window.localStorage.removeItem(LEGACY_AUDIT_LOCAL_STORAGE_KEY);
//     const name = String(userName || "").trim().toLowerCase();
//     const unsavedOwn = name
//       ? parseAuditEntries(legacyRaw).filter(
//           (entry) => entry.saved === false && String(entry.user || "").trim().toLowerCase() === name,
//         )
//       : [];
//     return own.concat(unsavedOwn).slice(0, AUDIT_LOCAL_STORAGE_LIMIT);
//   } catch (_) {
//     return [];
//   }
// };

// // The most recent edit is remembered in browser storage the moment it is made,
// // so the Appraisal Sheet's "Last Edited" button works after a refresh/re-login.
// export const LAST_EDIT_STORAGE_KEY = "appraisal.lastEdit.v2";
// const rememberLastEdit = (entry) => {
//   try {
//     if (typeof window === "undefined" || !entry?.empId) return;
//     window.localStorage.setItem(
//       LAST_EDIT_STORAGE_KEY,
//       JSON.stringify({
//         empId: String(entry.empId).trim(),
//         at: entry.at || new Date().toISOString(),
//       }),
//     );
//   } catch (_) {
//     /* storage unavailable */
//   }
// };

// const currentCycleAudit = (entries) => {
//   if (!APPRAISAL_YEAR) return [];
//   return (Array.isArray(entries) ? entries : []).filter((entry) =>
//     String(entry?.appraisalYear || entry?.cycleName || entry?.cycle || "").trim() === APPRAISAL_YEAR
//   );
// };

// const writeLocalAuditTrail = (scope, entries) => {
//   try {
//     if (typeof window === "undefined") return;
//     const safeEntries = (Array.isArray(entries) ? entries : []).slice(0, AUDIT_LOCAL_STORAGE_LIMIT);
//     window.localStorage.setItem(auditStorageKey(scope), JSON.stringify(safeEntries));
//   } catch (error) {
//     // Keep the in-memory audit trail alive if browser storage is disabled/full.
//     console.warn("Could not persist the appraisal audit trail in localStorage:", error);
//   }
// };

// const mergeAuditEntries = (serverEntries, localEntries) => {
//   const merged = new Map();
//   // Add local-only records first, then let the server's canonical record
//   // replace it when the same ID exists.
//   [...(localEntries || []), ...(serverEntries || [])].forEach((entry) => {
//     if (!entry || !entry.id) return;
//     const id = String(entry.id);
//     if (!merged.has(id)) merged.set(id, entry);
//     else merged.set(id, { ...merged.get(id), ...entry });
//   });
//   return Array.from(merged.values()).sort((a, b) => {
//     const at = new Date(a.at).getTime();
//     const bt = new Date(b.at).getTime();
//     return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
//   }).slice(0, AUDIT_LOCAL_STORAGE_LIMIT);
// };

// // CHANGED: grid edits no longer write to Payroll_Data (history). The current
// // cycle row in the History panel is computed live from the sheet, and writing
// // with the hardcoded "Apr-26" label created a duplicate history row.
// // Set to true to turn history writes back on.
// const WRITE_CURRENT_CYCLE_HISTORY = false;

// const AppraisalContext = createContext(null);

// let seq = 0;

// const nextId = () => `a${Date.now()}-${seq++}`;

// /* ============================================================
// CATALYST API
// ============================================================ */

// /* Client Rating is a numeric decimal field only.
//    Client feedback is stored separately and must not be appended to this value. */
// function formatClientRating(rating) {
//   if (rating === null || rating === undefined || String(rating).trim() === "") return "";
//   const n = Number(rating);
//   return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "";
// }

// const EMPLOYEE_API_URL = catalystFunctionUrl("employeesapi");
// const AUDIT_API_URL = catalystFunctionUrl("appraisalauditapi");
// const APPRAISAL_HISTORY_API_URL = catalystFunctionUrl("appraisalhistoryapi");
// /* ============================================================
// EMPLOYEE SAVE QUEUE
// ============================================================ */

// const employeeSaveQueues = new Map();

// /* ============================================================
// REACT → CATALYST EMPLOYEE FIELD MAPPING
// ============================================================ */

// const REACT_TO_CATALYST_FIELD = {
//   empId: "emp_id",
//   name: "name",
//   designation: "designation",
//   reportingManager: "reporting_manager",
//   compManager: "comp_manager",
//   appraiserTechED: "appraiser_tech_ed",

//   wissenExperience: "wissen_experience",
//   totalExperience: "total_experience",

//   lastAppraisalDate: "last_appraisal_date",
//   managerRating: "manager_rating",
//   interviewCount: "interview_count",

//   rrPercent: "rr_percent",
//   grossMargin: "gross_margin",

//   rbToBePaid: "rb_to_be_paid",
//   monthRB: "month_rb",

//   pbToBePaid: "pb_to_be_paid",
//   monthPB: "month_pb",

//   currentAnnualBasePay: "current_annual_base_pay",
//   targetPBAllocatedForMay: "target_pb_allocated_for_may",
//   allocatedPBAmount: "allocated_pb_amount",

//   pbInstallment: "pb_installment",

//   newPBToBeOffered: "new_pb_to_be_offered",
//   newPBInstallment: "new_pb_installment",

//   newRB: "new_rb",

//   hikeAmount: "hike_amount",
//   hikePct: "hike_pct",

//   targetPBNextYear: "target_pb_next_year",

//   eligibleForPromotion: "eligible_for_promotion",
//   newTitle: "new_title",
//   atRisk: "at_risk",

//   manager: "manager",
//   department: "department",
//   targetPBCriteria: "target_PB_criteria",
//   // compManagerRewards: "comp_manager_rewards",
//   // CHANGED: the grid column key is compManagerRemarks; it is stored in the
//   // comp_manager_rewards column (the one employeesapi ALLOWED_FIELDS lists).
//   // If your Data Store column has a different name, change it here AND in
//   // employeesapi ALLOWED_FIELDS.
//   compManagerRemarks: "comp_manager_remarks",

//   status: "status",
// };

// /* ============================================================
// REACT → PREVIOUS APPRAISAL FIELD MAPPING
// ============================================================ */

// const REACT_TO_HISTORY_FIELD = {
//   currentAnnualBasePay: "base_pay",

//   targetPBAllocatedForMay: "allocated_pb",

//   pbInstallment: "allocated_pb_installment",

//   pbToBePaid: "performance_bonus",

//   newPBInstallment: "performance_bonus_installment",

//   newRB: "retention_bonus",

//   totalOfPB: "total_pb",

//   totalBonus: "total_bonus",

//   hikeAmount: "hike_amount",

//   hikePct: "hike_pct",

//   eligibleForPromotion: "promotion",

//   newTitle: "title",

//   targetPBNextYear: "target_performance_agreed",

//   rating: "rating",

//   managerRating: "manager_rating",
// };

// /* ============================================================
// NUMERIC FIELDS
// ============================================================ */

// const NUMERIC_FIELDS = new Set([
//   "wissenExperience",
//   "totalExperience",
//   "interviewCount",
//   "rrPercent",
//   "grossMargin",
//   "rbToBePaid",
//   "pbToBePaid",
//   "currentAnnualBasePay",
//   "targetPBAllocatedForMay",
//   "allocatedPBAmount",
//   "newPBToBeOffered",
//   "newRB",
//   "hikeAmount",
//   "hikePct",
//   "targetPBNextYear",
//   "rating",
// ]);

// /* ============================================================
// FIELD LABEL
// ============================================================ */

// const labelOf = (key) => {
//   const column = COLUMNS.find((item) => item.key === key);

//   return column?.label || String(key);
// };

// // Audit rows store the column label; this goes back to the column key.
// export const keyOfLabel = (label) => {
//   const column = COLUMNS.find((item) => item.label === label);

//   return column ? column.key : "";
// };

// /* ============================================================
// VALUE NORMALIZATION
// ============================================================ */

// const normalizeValueForCatalyst = (key, value) => {
//   // pb_installment / new_pb_installment are int columns: an empty value must
//   // go out as 0 (shown as empty in the UI), never as "".
//   if (
//     (key === "pbInstallment" || key === "newPBInstallment") &&
//     (value === "" || value === null || value === undefined)
//   ) {
//     return 0;
//   }

//   if (value === "" || value === null || value === undefined) {
//     return value;
//   }

//   if (key === "hikeAmount") {
//     const n = Number(value);

//     return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
//   }

//   if (NUMERIC_FIELDS.has(key)) {
//     const numberValue = Number(value);

//     return Number.isFinite(numberValue) ? numberValue : 0;
//   }

//   return value;
// };

// /* ============================================================
// HISTORY VALUE NORMALIZATION
// ============================================================ */

// const normalizeHistoryValue = (key, value) => {
//   if (value === "" || value === null || value === undefined) {
//     return value;
//   }

//   if (NUMERIC_FIELDS.has(key)) {
//     const numberValue = Number(value);

//     return Number.isFinite(numberValue) ? numberValue : 0;
//   }

//   return value;
// };

// /* ============================================================
// CATALYST EMPLOYEE → REACT EMPLOYEE
// ============================================================ */

// // Comp Manager is stored in mixed shapes ("EMP060", "Ravi Rao",
// // "EMP060 - Ravi Rao"). The grid shows one consistent "ID - Name": resolve an
// // ID or a UNIQUE name against the employees that were loaded; anything that
// // cannot be resolved is shown as stored. Raw value is kept in compManagerRaw.
// const resolveCompManagers = (list) => {
//   const clean = (v) => String(v || "").trim().replace(/\s+/g, " ").toLowerCase();
//   const byId = new Map();
//   const byName = new Map();

//   list.forEach((e) => {
//     const id = clean(e.empId);
//     const name = clean(e.name);
//     if (id) byId.set(id, e);
//     if (name) byName.set(name, byName.has(name) ? null : e);
//   });

//   const label = (e) =>
//     e.empId && e.name ? `${e.empId} - ${e.name}` : e.name || e.empId;

//   return list.map((e) => {
//     const shown = e.compManagerChecked
//       ? String(e.compManagerDisplay || "").trim()
//       : String(e.compManagerDisplay || e.compManager || "").trim();
//     let resolved = shown;

//     if (shown) {
//       const leftId = clean(shown.split(/\s+-\s+/)[0]);
//       const found =
//         (shown.includes(" - ") && byId.get(leftId)) ||
//         byId.get(clean(shown)) ||
//         byName.get(clean(shown)) ||
//         null;
//       if (found) resolved = label(found);
//     }

//     return { ...e, compManagerRaw: e.compManager, compManager: resolved };
//   });
// };

// const mapCatalystEmployee = (employee, index) => {
//   const id =
//     employee.ROWID ||
//     employee.rowid ||
//     employee.id ||
//     employee.emp_id ||
//     `employee-${index + 1}`;

//   return {
//     id: String(id),

//     empId: String(employee.emp_id || ""),
//     name: String(employee.name || ""),
//     designation: String(employee.designation || ""),
//     sourceOfHire: String(employee.source_of_hire || ""),

//     reportingManager: String(employee.reporting_manager_display || employee.reporting_manager_name || employee.reporting_manager || ""),
//     compManager: String(employee.comp_manager || ""),
//     // The server sends comp_manager_display already checked against Employee
//     // Master ("ID - Name", or blank when not a real employee). Use it as is.
//     compManagerDisplay: "comp_manager_display" in employee
//       ? String(employee.comp_manager_display || "")
//       : String(employee.comp_manager_name || employee.comp_manager || ""),
//     compManagerChecked: "comp_manager_display" in employee,
//     // appraiser_tech_ed1 is a lookup FK in some API responses; prefer the
//     // resolved Appraisal Sheet assignment so the grid shows Employee ID - Name.
//     // Never show a bare Employee_Master ROWID (e.g. 74008000000027046) as the name.
//     appraiserTechED: [
//       employee.appraiser_tech_ed_appraisal_sheet,
//       employee.appraiser_tech_ed,
//     ].map((v) => String(v || "").trim()).find((v) => v && !/^[0-9]{6,}$/.test(v)) || "",

//     wissenExperience: Number(employee.wissen_experience || 0),
//     totalExperience: Number(employee.total_experience || 0),

//     // The "Last Appraisal" column is a date field, never the archived cycle name.
//     lastAppraisalDate: String(employee.last_appraisal_date || employee.lastAppraisalDate || ""),
//     previousAppraisalTotalCtcWithRewards: Number(employee.previous_appraisal_total_ctc_with_rewards ?? employee.Previous_Appraisal_total_CTC_with_rewards ?? 0),
//     // Previous cycle's bonuses, fetched from the last closed Payroll_Data row by
//     // employeesapi. Read-only inputs for the Total Bonus / Total Rewards Hike
//     // columns - not mapped to any save field, so they are never written back.
//     previousYearJoiningBonus: Number(employee.previous_year_joining_bonus || 0),
//     previousYearPerformanceBonus: Number(employee.previous_year_performance_bonus || 0),
//     previousYearRetentionBonus: Number(employee.previous_year_retention_bonus || 0),
//     doj: String(employee.date_of_join || ""),

//     rating:
//       employee.rating !== null &&
//       employee.rating !== undefined &&
//       String(employee.rating).trim() !== ""
//         ? Number(employee.rating)
//         : "",

//     managerRating: normalizeManagerRating(employee.manager_rating),
//     interviewCount: Number(employee.interview_count || 0),

//     rrPercent: Number(employee.rr_percent ?? employee.revenue_released ?? employee.rr ?? 0),
//     grossMargin: Number(employee.gross_margin ?? employee.grossMargin ?? 0),
//     yoeRatio: employee.yoe_ratio ?? employee.yoeRatio ?? "",

//     // Feedback_And_Rating values are stored with database field names, while
//     // the grid columns use camelCase keys. Map the source fields explicitly so
//     // populated backend values are actually rendered in the Appraisal Sheet.
//     costCenterClient: String(
//       employee.CostCenter_Client ??
//         employee.cost_center_client ??
//         employee.costcenter_client ??
//         employee.costCenterClient ??
//         "",
//     ),
//     managerFeedback: String(
//       employee.manager_feedback ??
//         employee.managerFeedback ??
//         "",
//     ),
//     clientManager: String(
//       employee.client_manager_feedback ??
//         employee.clientManagerFeedback ??
//         employee.clientManager ??
//         "",
//     ),
//     clientRating: String(
//       employee.client_rating ??
//         employee.clientRating ??
//         "",
//     ),

//     rbToBePaid: Number(employee.rb_to_be_paid || 0),
//     monthRB: String(employee.month_rb || ""),

//     pbToBePaid: Number(employee.pb_to_be_paid || 0),
//     monthPB: String(employee.month_pb || ""),

//     currentAnnualBasePay: Number(employee.current_annual_base_pay || 0),

//     targetPBAllocatedForMay: Number(employee.target_pb_allocated_for_may || 0),

//     allocatedPBAmount: Number(employee.allocated_pb_amount || 0),

//     pbInstallment: String(employee.pb_installment || ""),

//     newPBToBeOffered: Number(employee.new_pb_to_be_offered || 0),

//     newPBInstallment: String(employee.new_pb_installment || ""),

//     newRB: Number(employee.new_rb || 0),
//     joiningBonus: Number(employee.joining_bonus || 0),

//     hikeAmount: Number(Number(employee.hike_amount || 0).toFixed(2)),
//     hikePct: Number(employee.hike_pct || 0),

//     targetPBNextYear: Number(employee.target_pb_next_year || 0),

//     eligibleForPromotion: String(employee.eligible_for_promotion || ""),

//     newTitle: String(employee.new_title || ""),
//     atRisk: String(employee.at_risk || ""),

//     // CHANGED: these two grid columns were never read back from the API.
//     targetPBCriteria: String(employee.target_PB_criteria || ""),
//     // Previous-year criteria for the "Set Target Criteria" column. Uses a
//     // dedicated field when the API sends one, otherwise the value as loaded.
//     setTargetCriteria: String(
//       employee.previous_target_pb_criteria ??
//         employee.target_pb_criteria ??
//         employee.current_target_pb_criteria ??
//         employee.target_PB_criteria ??
//         "",
//     ),
//     compManagerRemarks: String(
//       employee.comp_manager_rewards || employee.comp_manager_remarks || "",
//     ),

//     manager: String(employee.manager || ""),
//     department: String(employee.department || ""),

//     status: String(employee.status || "Active"),

//     eligibility: String(employee.eligible_status || ""),

//     creatorId: employee.CREATORID || null,
//     createdTime: employee.CREATEDTIME || null,
//     modifiedTime: employee.MODIFIEDTIME || null,
//   };
// };

// /* ============================================================
// API RESPONSE PARSER
// ============================================================ */

// const parseApiResponse = async (response, apiName) => {
//   let result;

//   try {
//     result = await response.json();
//   } catch {
//     throw new Error(`${apiName} returned invalid JSON.`);
//   }

//   let payload = result;

//   if (typeof result?.output === "string") {
//     try {
//       payload = JSON.parse(result.output);
//     } catch {
//       throw new Error(`${apiName} returned invalid JSON output.`);
//     }
//   }

//   if (!response.ok) {
//     throw new Error(
//       payload?.message || `${apiName} failed with status ${response.status}.`,
//     );
//   }

//   if (!payload?.success) {
//     throw new Error(
//       payload?.message || `${apiName} returned an unsuccessful response.`,
//     );
//   }

//   return payload;
// };

// /* ============================================================
// FETCH EMPLOYEE PAGE
// ============================================================ */

// const fetchEmployeePageFromCatalyst = async (
//   page = 1,
//   limit = 30,
//   status = "",
//   eligible = "",
// ) => {
//   const url = new URL(EMPLOYEE_API_URL);

//   url.searchParams.set("page", String(page));
//   url.searchParams.set("limit", String(limit));
//   // Re-read cycle-specific payroll history after a payroll upload instead of
//   // allowing an intermediary/browser cache to reuse the previous appraisal row.
//   url.searchParams.set("_ts", String(Date.now()));

//   const viewAs = getViewAsSelected();
//   if (viewAs) url.searchParams.set("viewAs", viewAs);

//   if (status) {
//     url.searchParams.set("status", status);
//   }

//   if (eligible) {
//     url.searchParams.set("eligible", eligible);
//   }

//   const response = await catalystFetch(url.toString(), {
//     method: "GET",
//     cache: "no-store",
//   });

//   const payload = await parseApiResponse(response, "Employee API");

//   return {
//     data: Array.isArray(payload.data) ? payload.data : [],
//     pagination: payload.pagination || {},
//     counts: payload.counts || {},
//   };
// };

// /* ============================================================
// FETCH ONE EMPLOYEE (used to REVERT on save failure and to
// check for an existing employee before create)

// The Employee API ignores `emp_id` as a filter, but `search`
// matches emp_id substrings, so search and page through the
// results until an exact emp_id match is found.
// ============================================================ */

// const fetchEmployeeByIdFromCatalyst = async (empId) => {
//   const targetId = String(empId).trim();

//   let page = 1;
//   let totalPages = 1;

//   do {
//     const url = new URL(EMPLOYEE_API_URL);

//     url.searchParams.set("search", targetId);
//     url.searchParams.set("page", String(page));
//     url.searchParams.set("limit", "100");

//     const response = await catalystFetch(url.toString(), {
//       method: "GET",
//       cache: "no-store",
//     });

//     const payload = await parseApiResponse(response, "Employee API");

//     const employees = Array.isArray(payload.data) ? payload.data : [];

//     const employee = employees.find(
//       (item) => String(item.emp_id || "").trim() === targetId,
//     );

//     if (employee) {
//       return employee;
//     }

//     totalPages = Math.max(1, Number(payload.pagination?.totalPages || 1));
//     page += 1;
//   } while (page <= totalPages);

//   throw new Error(`Employee ${empId} was not returned from the database.`);
// };

// /* ============================================================
// SAVE EMPLOYEE CHANGE
// ============================================================ */

// // oldValue: what the grid showed before the edit. employeesapi refuses the save
// // (409) when the stored value has changed since, i.e. someone else saved first.
// const saveEmployeeChangeToCatalyst = async ({ empId, key, newValue, oldValue }) => {
//   const catalystField = REACT_TO_CATALYST_FIELD[key];

//   if (!catalystField) {
//     throw new Error(`No Catalyst field mapping found for React field: ${key}`);
//   }

//   const catalystValue = normalizeValueForCatalyst(key, newValue);

//   const response = await catalystFetch(EMPLOYEE_API_URL, {
//     method: "PATCH",
//     headers: {
//       "Content-Type": "application/json",
//       Accept: "application/json",
//     },
//     body: JSON.stringify({
//       emp_id: String(empId),
//       [catalystField]: catalystValue,
//       expected: { [catalystField]: normalizeValueForCatalyst(key, oldValue) },
//     }),
//   });

//   const payload = await parseApiResponse(response, "Employee API");

//   return payload.data;
// };

// /* ============================================================
// SAVE PREVIOUS APPRAISAL CHANGE
// ============================================================ */

// const savePreviousAppraisalChangeToCatalyst = async ({
//   empId,
//   key,
//   newValue,
// }) => {
//   if (!WRITE_CURRENT_CYCLE_HISTORY) {
//     return null;
//   }

//   const historyField = REACT_TO_HISTORY_FIELD[key];

//   if (!historyField) {
//     return null;
//   }

//   const historyValue = normalizeHistoryValue(key, newValue);

//   const response = await catalystFetch(APPRAISAL_HISTORY_API_URL, {
//     method: "PATCH",
//     headers: {
//       "Content-Type": "application/json",
//       Accept: "application/json",
//     },
//     body: JSON.stringify({
//       emp_id: String(empId),
//       appraisal_year: APPRAISAL_YEAR,
//       [historyField]: historyValue,
//     }),
//   });

//   const payload = await parseApiResponse(response, "Appraisal History API");

//   return payload.data || null;
// };

// /* ============================================================
// SAVE MULTIPLE PREVIOUS APPRAISAL CHANGES
// ============================================================ */

// const savePreviousAppraisalChangesToCatalyst = async ({
//   empId,
//   fieldValues,
// }) => {
//   if (!WRITE_CURRENT_CYCLE_HISTORY) {
//     return null;
//   }

//   const historyPayload = {
//     emp_id: String(empId),
//     appraisal_year: APPRAISAL_YEAR,
//   };

//   let hasHistoryField = false;

//   Object.entries(fieldValues).forEach(([key, value]) => {
//     const historyField = REACT_TO_HISTORY_FIELD[key];

//     if (!historyField) {
//       return;
//     }

//     historyPayload[historyField] = normalizeHistoryValue(key, value);

//     hasHistoryField = true;
//   });

//   if (!hasHistoryField) {
//     return null;
//   }

//   const response = await catalystFetch(APPRAISAL_HISTORY_API_URL, {
//     method: "PATCH",
//     headers: {
//       "Content-Type": "application/json",
//       Accept: "application/json",
//     },
//     body: JSON.stringify(historyPayload),
//   });

//   const payload = await parseApiResponse(response, "Appraisal History API");

//   return payload.data || null;
// };

// /* CREATE EMPLOYEE */
// const createEmployeeInCatalyst = async (fieldValues) => {
//   const payload = {};

//   Object.entries(fieldValues).forEach(([key, value]) => {
//     const catalystField = REACT_TO_CATALYST_FIELD[key];

//     if (
//       !catalystField ||
//       value === "" ||
//       value === null ||
//       value === undefined
//     ) {
//       return;
//     }

//     payload[catalystField] = normalizeValueForCatalyst(key, value);
//   });

//   const response = await catalystFetch(EMPLOYEE_API_URL, {
//     method: "POST",
//     headers: { "Content-Type": "application/json", Accept: "application/json" },
//     body: JSON.stringify(payload),
//   });

//   const result = await parseApiResponse(response, "Employee API");

//   const record = Array.isArray(result.data) ? result.data[0] : result.data;

//   // catalyst-shaped object so mapCatalystEmployee() can read it
//   return { ...payload, ...(record || {}) };
// };

// /* ============================================================
// EMPLOYEE SAVE QUEUE
// ============================================================ */

// const queueEmployeeSave = (empId, saveFunction) => {
//   const employeeKey = String(empId);

//   const previousPromise =
//     employeeSaveQueues.get(employeeKey) || Promise.resolve();

//   const nextPromise = previousPromise.catch(() => {}).then(saveFunction);

//   // Store the exact promise we compare against, and swallow its rejection
//   // here so the queue tail never surfaces as an unhandled rejection.
//   const tail = nextPromise.catch(() => {});

//   employeeSaveQueues.set(employeeKey, tail);

//   tail.then(() => {
//     if (employeeSaveQueues.get(employeeKey) === tail) {
//       employeeSaveQueues.delete(employeeKey);
//     }
//   });

//   return nextPromise;
// };

// /* ============================================================
// AUDIT RESPONSE → REACT
// ============================================================ */

// const mapAuditFromCatalyst = (record, index = 0) => {
//   const row =
//     record?.Appraisal_Audit || record?.appraisal_audit || record || {};

//   const changedAt =
//     row.changed_at ||
//     row.changedAt ||
//     row.at ||
//     row.CREATEDTIME ||
//     new Date().toISOString();

//   return {
//     id: String(
//       row.ROWID || row.rowid || row.id || `audit-${Date.now()}-${index}`,
//     ),

//     at: changedAt,

//     user: String(row.changed_by || row.changedBy || row.user || CURRENT_USER),

//     empId: String(row.emp_id || row.empId || ""),

//     employeeName: String(
//       row.employee_name || row.employeeName || row.name || "",
//     ),

//     field: String(row.field_name || row.fieldName || row.field || ""),

//     from: String(row.old_value || row.oldValue || row.from || ""),

//     to: String(row.new_value || row.newValue || row.to || ""),

//     source: String(row.source || "manual"),

//     batchId: String(row.batch_id || row.batchId || ""),

//     // Missing cycle metadata must remain missing; do not relabel old audit
//     // entries as belonging to whichever cycle happens to be Active today.
//     appraisalYear: String(row.appraisal_year || row.appraisalYear || ""),

//     saved: true,
//   };
// };

// /* ============================================================
// FETCH AUDIT HISTORY FROM CATALYST
// ============================================================ */

// const fetchAuditHistoryFromCatalyst = async (empId = "", extra = null) => {
//   const url = new URL(AUDIT_API_URL);

//   url.searchParams.set("limit", String((extra && extra.limit) || 500));

//   if (extra && extra.source) {
//     url.searchParams.set("source", String(extra.source));
//   }

//   if (extra && extra.appraisalYear) {
//     url.searchParams.set("appraisal_year", String(extra.appraisalYear));
//   }

//   if (String(empId).trim()) {
//     url.searchParams.set("emp_id", String(empId).trim());
//   }

//   url.searchParams.set("_ts", String(Date.now()));

//   const response = await catalystFetch(url.toString(), {
//     method: "GET",
//     cache: "no-store",
//     headers: {
//       Accept: "application/json",
//       "Cache-Control": "no-cache",
//       Pragma: "no-cache",
//     },
//   });

//   const payload = await parseApiResponse(response, "Audit API");

//   const records = Array.isArray(payload.data) ? payload.data : [];

//   const mappedRecords = records
//     .map((record, index) => mapAuditFromCatalyst(record, index))
//     .filter((record) => record.empId && record.field);

//   mappedRecords.sort((a, b) => {
//     const aTime = new Date(a.at).getTime();
//     const bTime = new Date(b.at).getTime();

//     if (Number.isNaN(aTime) || Number.isNaN(bTime)) {
//       return 0;
//     }

//     return bTime - aTime;
//   });

//   return mappedRecords;
// };

// /* ============================================================
// CREATE AUDIT RECORDS IN CATALYST
// ============================================================ */

// const createAuditRecordsInCatalyst = async (entries) => {
//   if (!Array.isArray(entries) || !entries.length) {
//     return [];
//   }

//   const payload = entries.map((entry) => ({
//     emp_id: String(entry.empId || ""),

//     employee_name: String(entry.employeeName || ""),

//     field_name: String(entry.field || ""),

//     old_value: String(entry.from || ""),

//     new_value: String(entry.to || ""),

//     changed_by: String(entry.user || CURRENT_USER),

//     changed_at: entry.at || new Date().toISOString(),

//     source: String(entry.source || "manual"),

//     batch_id: String(entry.batchId || ""),

//     appraisal_year: String(entry.appraisalYear || APPRAISAL_YEAR),
//   }));

//   const response = await catalystFetch(AUDIT_API_URL, {
//     method: "POST",
//     headers: {
//       Accept: "application/json",
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify(payload),
//   });

//   const responseText = await response.text();

//   let result = null;

//   try {
//     result = responseText ? JSON.parse(responseText) : null;
//   } catch {
//     result = null;
//   }

//   if (!response.ok) {
//     throw new Error(
//       result?.message ||
//         result?.error ||
//         responseText ||
//         `Audit API failed with status ${response.status}`,
//     );
//   }

//   if (!result?.success) {
//     throw new Error(
//       result?.message || result?.error || "Failed to create audit records.",
//     );
//   }

//   const insertedRecords = Array.isArray(result.data) ? result.data : [];

//   if (insertedRecords.length) {
//     return insertedRecords.map((record, index) =>
//       mapAuditFromCatalyst(record, index),
//     );
//   }

//   return entries.map((entry, index) =>
//     mapAuditFromCatalyst(
//       {
//         ...entry,
//         emp_id: entry.empId,
//         employee_name: entry.employeeName,
//         field_name: entry.field,
//         old_value: entry.from,
//         new_value: entry.to,
//         changed_by: entry.user,
//         changed_at: entry.at,
//         batch_id: entry.batchId,
//         appraisal_year: entry.appraisalYear || APPRAISAL_YEAR,
//       },
//       index,
//     ),
//   );
// };

// /* ============================================================
// PENDING (UNSAVED) CELL TRACKING
// ============================================================ */

// const markPendingCells = (pending, empId, keys) => {
//   keys.forEach((key) => {
//     const cellKey = `${empId}:${key}`;

//     pending.set(cellKey, (pending.get(cellKey) || 0) + 1);
//   });
// };

// const clearPendingCells = (pending, empId, keys) => {
//   keys.forEach((key) => {
//     const cellKey = `${empId}:${key}`;
//     const count = (pending.get(cellKey) || 0) - 1;

//     if (count > 0) {
//       pending.set(cellKey, count);
//     } else {
//       pending.delete(cellKey);
//     }
//   });
// };

// // Keep the local value of every cell that still has a save in flight.
// const mergePendingCells = (freshRows, currentRows, pending) => {
//   if (!pending.size) {
//     return freshRows;
//   }

//   const pendingByEmp = new Map();

//   pending.forEach((_, cellKey) => {
//     const splitAt = cellKey.lastIndexOf(":");
//     const empId = cellKey.slice(0, splitAt);
//     const keys = pendingByEmp.get(empId) || [];

//     keys.push(cellKey.slice(splitAt + 1));
//     pendingByEmp.set(empId, keys);
//   });

//   const currentByEmp = new Map(
//     currentRows.map((row) => [String(row.empId), row]),
//   );

//   return freshRows.map((row) => {
//     const keys = pendingByEmp.get(String(row.empId));
//     const current = currentByEmp.get(String(row.empId));

//     if (!keys || !current) {
//       return row;
//     }

//     const merged = { ...row };

//     keys.forEach((key) => {
//       merged[key] = current[key];
//     });

//     return merged;
//   });
// };

// /* ============================================================
// HIKE % ↔ HIKE AMOUNT (same maths as the grid's inline edits)
// ============================================================ */

// const linkedHikeValues = (row, key, value) => {
//   if (value === "" || value === null || value === undefined) {
//     return { hikeAmount: "", hikePct: "" };
//   }

//   const basePay = Number(row.currentAnnualBasePay || 0);

//   if (key === "hikePct") {
//     const pct = roundPct(Number(value) || 0);

//     return {
//       hikePct: pct,
//       hikeAmount: hikeAmountFromPct(basePay, pct),
//     };
//   }

//   const amount = Number((Number(value) || 0).toFixed(2));

//   const pct = hikePctFromAmount(basePay, amount);

//   return { hikeAmount: amount, hikePct: pct };
// };

// /* ============================================================
// PROVIDER
// ============================================================ */

// export function AppraisalProvider({ children }) {
//   const authenticatedUser = useCatalystUser();
//   const currentUserName =
//     authenticatedUser?.name || authenticatedUser?.email || CURRENT_USER;

//     const { effectiveId: viewAsId } = useViewAs();

//   // HR users have universal appraisal visibility:
//   // no status/eligibility restriction is applied to their employee data.
//   const isHRUser =
//     String(authenticatedUser?.role || "")
//       .trim()
//       .toLowerCase() === "hr";

//   const rosterCacheScope = String(authenticatedUser?.email || authenticatedUser?.id || authenticatedUser?.user_id || "anonymous").trim().toLowerCase();
//   const [rows, setRows] = useState([]);
//   // While the rows on screen come from the browser's saved copy (see
//   // roster-snapshot.js) and the fresh roster has not arrived yet, edits are
//   // refused: they would be made against values that may have changed.
//   const [showingSaved, setShowingSaved] = useState(false);
//   const showingSavedRef = useRef(false);
//   showingSavedRef.current = showingSaved;
//   // Set once a roster from the server has been applied; a saved copy read
//   // after that is ignored.
//   const freshAppliedRef = useRef(false);
//   // Saved-copy key (user + View-as) of the roster now on screen.
//   const loadedSnapshotKeyRef = useRef("");
//   /*
//   rowsRef always holds the latest rows. Every row mutation goes
//   through updateRows(), which computes the next array from the
//   ref synchronously, so several edits in one event handler
//   (import loop, paste, column bulk edit) each see the previous
//   edit and each get their own audit/persistence entries.
//   */
//   const rowsRef = useRef(rows);
//   rowsRef.current = rows;

//   const updateRows = useCallback((updater) => {
//     const next = updater(rowsRef.current);
//     rowsRef.current = next;
//     setRows(next);
//     return next;
//   }, []);

//   // `${empId}:${field}` -> number of saves still in flight.
//   const pendingCellsRef = useRef(new Map());

//   const loadSeqRef = useRef(0);

//   // The provider wraps every screen, but only screens that read appraisal
//   // data (useAppraisal) need it. Nothing loads until the first such screen
//   // mounts; screens that only call refreshEmployees (useAppraisalRefresh)
//   // do not trigger a load.
//   const [dataWanted, setDataWanted] = useState(false);
//   const dataWantedRef = useRef(false);
//   const requestData = useCallback(() => {
//     if (dataWantedRef.current) return;
//     dataWantedRef.current = true;
//     setDataWanted(true);
//   }, []);

//   const [audit, setAudit] = useState(() => readLocalAuditTrail(rosterCacheScope, currentUserName));
//   // Prevent the initial remote audit fetch from running more than once.
//   const initialAuditLoadStartedRef = useRef(false);

//   // Browser-local fallback makes the audit trail survive refreshes even when
//   // appraisalauditapi or its backing table is unavailable. Remote records are
//   // merged with these entries instead of erasing locally retained history.
//   useEffect(() => {
//     writeLocalAuditTrail(rosterCacheScope, audit);
//   }, [audit, rosterCacheScope]);

//   const [modifiedLive, setModified] = useState({});

//   const [loading, setLoading] = useState(true);

//   const [error, setError] = useState("");

//   // Last save failure, for the UI to show. Cleared by clearSaveError().
//   const [saveError, setSaveError] = useState("");

//   const clearSaveError = useCallback(() => setSaveError(""), []);

//   const [employeeCounts, setEmployeeCounts] = useState({ total: 0, active: 0, inactive: 0 });

//   /* ==========================================================
//   LOAD EMPLOYEES

//   Each load gets a sequence number; only the latest one may
//   apply its result. On error the existing rows are kept. Cells
//   with a save still in flight keep their local (optimistic)
//   value instead of the server copy.
//   ========================================================== */

//   const loadEmployees = useCallback(async () => {
//     const requestId = ++loadSeqRef.current;

//     try {
//       setLoading(true);
//       setError("");

//       // The cycle list, the roster and Feedback are independent requests, so
//       // they run together. No Active cycle means the working Appraisal Sheet
//       // and its local audit trail are empty; archived payroll/history stay
//       // stored and are not used as a fallback for current-cycle data.
//       // Only active-cycle employees explicitly marked Eligible appear here.
//       // Employee Master and Payroll remain separate persistent data sources.
//       // The full roster request is shared with the Budget store; the same
//       // status=active / eligible=eligible rule employeesapi applies is applied
//       // here (counts are the unfiltered scope counts either way).
//       // Manager Rating comes from the Feedback_And_Rating table (current
//       // cycle). If that table cannot be read, the sheet still loads.
//       // The employeesapi roster already includes current-cycle feedback
//       // fields. Avoid a second full Feedback_And_Rating API request.
//       const viewAs = getViewAsSelected();
//       const roster = await fetchAppraisalRoster({ viewAs });

//       if (requestId !== loadSeqRef.current) {
//         return;
//       }

//       freshAppliedRef.current = true;
//       loadedSnapshotKeyRef.current = snapshotKey(rosterCacheScope, viewAs);
//       setShowingSaved(false);

//       const activeCycle = roster.activeCycle;
//       APPRAISAL_YEAR = String(activeCycle?.name || activeCycle?.cycle_name || activeCycle?.appraisal_year || "").trim();
//       if (!activeCycle || !APPRAISAL_YEAR) {
//         updateRows(() => []);
//         setEmployeeCounts({ total: 0, active: 0, inactive: 0 });
//         setAudit([]);
//         setError("No active appraisal cycle. The current Appraisal Sheet is empty.");
//         return;
//       }
//       setAudit((previous) => currentCycleAudit(previous));

//       const result = {
//         employees: roster.employees.filter(isActiveEligible),
//         counts: roster.counts,
//         pagination: roster.pagination,
//       };
//       const employees = mergePendingCells(
//         resolveCompManagers(result.employees.map(mapCatalystEmployee)),
//         rowsRef.current,
//         pendingCellsRef.current,
//       );

//       updateRows(() => employees);

//       setEmployeeCounts({
//         total: Number(result.counts?.total || 0),
//         active: Number(result.counts?.active || 0),
//         inactive: Number(result.counts?.inactive || 0),
//       });

//       if (!employees.length) {
//         setError(
//           isHRUser
//             ? "No employees found in Catalyst Data Store."
//             : "No active employees found in Catalyst Data Store.",
//         );
//       }
//     } catch (err) {
//       if (requestId !== loadSeqRef.current) {
//         return;
//       }

//       console.error("Failed to load employees:", err);

//       setError(err?.message || "Failed to load employees from Catalyst.");
//     } finally {
//       if (requestId === loadSeqRef.current) {
//         setLoading(false);
//       }
//     }
//   // }, [isHRUser, updateRows]);
//   }, [isHRUser, updateRows, viewAsId, rosterCacheScope]);

//   /* ==========================================================
//   INITIAL EMPLOYEE LOAD
//   ========================================================== */

//   useEffect(() => {
//     if (!dataWanted) return undefined;
//     loadEmployees();

//     return () => {
//       // Invalidate the in-flight load.
//       loadSeqRef.current += 1;
//     };
//   }, [loadEmployees, dataWanted]);

//   // Show the saved copy while the first roster loads. Same key as the roster
//   // request: the signed-in user and the View-as choice it was loaded under.
//   const sheetSnapshotKey = snapshotKey(rosterCacheScope, getViewAsSelected());
//   useEffect(() => {
//     if (!dataWanted || freshAppliedRef.current) return undefined;
//     let cancelled = false;
//     readSheetSnapshot(sheetSnapshotKey).then((snapshot) => {
//       if (cancelled || !snapshot || freshAppliedRef.current || rowsRef.current.length) return;
//       if (!APPRAISAL_YEAR) APPRAISAL_YEAR = String(snapshot.appraisalYear || "");
//       updateRows(() => snapshot.rows);
//       setEmployeeCounts({
//         total: Number(snapshot.counts?.total || 0),
//         active: Number(snapshot.counts?.active || 0),
//         inactive: Number(snapshot.counts?.inactive || 0),
//       });
//       setShowingSaved(true);
//     });
//     return () => {
//       cancelled = true;
//     };
//   }, [dataWanted, sheetSnapshotKey, updateRows]);

//   // Keep the saved copy in step with what the user sees (fresh loads and
//   // their own edits), written a moment after the rows stop changing. It is
//   // saved under the View-as choice the rows were loaded for, so switching
//   // View-as never files the previous role's rows under the new one.
//   useEffect(() => {
//     const key = loadedSnapshotKeyRef.current;
//     if (!freshAppliedRef.current || showingSaved || !key) return undefined;
//     const timer = setTimeout(() => {
//       writeSheetSnapshot(key, {
//         rows: rowsRef.current,
//         counts: employeeCounts,
//         appraisalYear: APPRAISAL_YEAR,
//       });
//     }, 2000);
//     return () => clearTimeout(timer);
//   }, [rows, employeeCounts, showingSaved]);

//   useEffect(() => {
//     // Before any screen has asked for appraisal data there is nothing to
//     // refresh; the first load reads current data anyway.
//     const refreshAfterPayrollChange = async () => {
//       if (!dataWantedRef.current) return;
//       await loadEmployees();
//       await refreshAuditHistory();
//     };
//     const refreshAfterFeedbackChange = async () => {
//       if (!dataWantedRef.current) return;
//       await loadEmployees();
//       await refreshAuditHistory();
//     };
//     const refreshAfterCycleChange = async () => {
//       if (!dataWantedRef.current) return;
//       // Clear the prior cycle synchronously before querying the new status.
//       APPRAISAL_YEAR = "";
//       updateRows(() => []);
//       setEmployeeCounts({ total: 0, active: 0, inactive: 0 });
//       setAudit([]);
//       await loadEmployees();
//       await refreshAuditHistory();
//     };
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:payroll-data-updated", refreshAfterPayrollChange);
//       window.addEventListener("appraisal:feedback-data-updated", refreshAfterFeedbackChange);
//       window.addEventListener("appraisal:cycle-updated", refreshAfterCycleChange);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener("appraisal:payroll-data-updated", refreshAfterPayrollChange);
//         window.removeEventListener("appraisal:feedback-data-updated", refreshAfterFeedbackChange);
//         window.removeEventListener("appraisal:cycle-updated", refreshAfterCycleChange);
//       }
//     };
//   // refreshAuditHistory is a stable useCallback; it is initialized before effects run.
//   // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [loadEmployees]);



//   /* ==========================================================
//   REFRESH AUDIT HISTORY
//   ========================================================== */

//   /* Every Bulk Edit apply / restore of the current cycle, straight from the
//      server, so the Bulk Edit history survives a refresh or a new login. */
//   const fetchBulkHistory = useCallback(async () => {
//     if (!APPRAISAL_YEAR) return [];
//     return currentCycleAudit(
//       await fetchAuditHistoryFromCatalyst("", {
//         source: "Bulk edit,Bulk restore",
//         appraisalYear: APPRAISAL_YEAR,
//         limit: 20000,
//       }),
//     );
//   }, []);

//   const refreshAuditHistory = useCallback(async (empId = "") => {
//     try {
//       const records = currentCycleAudit(await fetchAuditHistoryFromCatalyst(empId));

//       setAudit((previous) => {
//         const currentPrevious = currentCycleAudit(previous);
//         if (!String(empId).trim()) {
//           return mergeAuditEntries(records, currentPrevious);
//         }

//         const otherEmployees = currentPrevious.filter(
//           (item) => String(item.empId) !== String(empId),
//         );
//         return mergeAuditEntries(records, [
//           ...otherEmployees,
//           ...currentPrevious.filter((item) => String(item.empId) === String(empId)),
//         ]);
//       });

//       return records;
//     } catch (err) {
//       console.error("Failed to refresh audit history:", err);

//       return [];
//     }
//   }, []);

//   /* ==========================================================
//   INITIAL AUDIT LOAD
//   ========================================================== */

//   useEffect(() => {
//     // Wait until the main Appraisal Sheet roster has finished loading.
//     // The active cycle name is already set by loadEmployees from employeesapi,
//     // so do not make another payrollcycleapi request just for the audit trail.
//     if (!dataWanted || loading || initialAuditLoadStartedRef.current) return;
//     // No cycle known: the roster load failed (it keeps the audit trail and
//     // shows an error) or found no Active cycle (it already cleared the trail).
//     // Either way, wait: a later successful load runs this effect again. Never
//     // empty the browser copy here - it may hold edits not yet on the server.
//     if (!APPRAISAL_YEAR) return;

//     initialAuditLoadStartedRef.current = true;

//     const loadAudit = async () => {
//       try {
//         const records = await fetchAuditHistoryFromCatalyst();

//         setAudit((previous) =>
//           mergeAuditEntries(currentCycleAudit(records), currentCycleAudit(previous)),
//         );
//       } catch (err) {
//         // Audit history is supplementary; it must never delay the main sheet.
//         // Keep the browser-local audit trail if the remote request is unavailable.
//         console.warn("Audit history is temporarily unavailable:", err);
//       }
//     };

//     void loadAudit();
//   }, [dataWanted, loading]);

//   /* ==========================================================
//   REJECT FIELDS WITH NO DATABASE COLUMN

//   Some UI fields have no column in the Employee API yet. Reject
//   those edits up front with a visible error instead of applying
//   them optimistically and silently reverting after the save throws.
//   ========================================================== */

//   const rejectUnmappedFields = useCallback((keys) => {
//     const unmapped = keys.filter((key) => !REACT_TO_CATALYST_FIELD[key]);

//     if (!unmapped.length) {
//       return false;
//     }

//     const message = `${unmapped
//       .map(labelOf)
//       .join(", ")} cannot be saved yet: there is no matching database column.`;

//     console.error(message);

//     setSaveError(message);

//     return true;
//   }, []);

//   // Hike Amount / Hike % are number columns: an empty value is refused by the
//   // Data Store, so it is never sent (every screen, import and paste included).
//   const rejectEmptyHike = useCallback((fieldValues) => {
//     const empty = ["hikeAmount", "hikePct"].filter(
//       (key) => Object.prototype.hasOwnProperty.call(fieldValues, key) &&
//         String(fieldValues[key] ?? "").trim() === "",
//     );
//     if (!empty.length) return false;
//     setSaveError(`${empty.map(labelOf).join(", ")} cannot be empty. Enter 0 if you want no hike.`);
//     return true;
//   }, []);

//   // Edits wait until the fresh roster has replaced the saved copy.
//   const rejectWhileShowingSaved = useCallback(() => {
//     if (!showingSavedRef.current) return false;
//     setSaveError("The latest Appraisal Sheet data is still loading. Try again in a moment.");
//     return true;
//   }, []);

//   /* ==========================================================
//   SAVE FAILURE HANDLING

//   - Employee PATCH failed: restore the failed fields from the
//     database (unless a newer save for that cell is in flight)
//     and drop the optimistic audit entries.
//   - Employee PATCH succeeded but history/audit failed: the value
//     IS stored, so keep the audit entries and flag them unsaved.
//   Either way the failure is surfaced through `saveError`.
//   ========================================================== */

//   const handleSaveFailure = useCallback(
//     async ({ empId, keys, auditEntries, employeeSaved, failure }) => {
//       const reason = failure?.message || "Unknown error.";
//       const fields = keys.map(labelOf).join(", ");
//       const entryIds = new Set(auditEntries.map((entry) => entry.id));

//       if (employeeSaved) {
//         console.error(
//           `History/audit save failed for ${empId} (${fields}):`,
//           failure,
//         );

//         setAudit((prev) =>
//           prev.map((item) =>
//             entryIds.has(item.id)
//               ? { ...item, saved: false, saveFailed: true, saveError: reason }
//               : item,
//           ),
//         );

//         setSaveError(
//           `${fields} for ${empId} was saved, but its history/audit record failed: ${reason}`,
//         );

//         return;
//       }

//       console.error(`Employee save failed for ${empId} (${fields}):`, failure);

//       setAudit((prev) => prev.filter((item) => !entryIds.has(item.id)));

//       // Only restore cells that have no newer save still in flight.
//       const restoreKeys = keys.filter(
//         (key) => (pendingCellsRef.current.get(`${empId}:${key}`) || 0) <= 1,
//       );

//       try {
//         const currentEmployee = mapCatalystEmployee(
//           await fetchEmployeeByIdFromCatalyst(empId),
//           0,
//         );

//         updateRows((prev) =>
//           prev.map((row) => {
//             if (String(row.empId) !== String(empId)) {
//               return row;
//             }

//             const restored = { ...row };

//             restoreKeys.forEach((key) => {
//               restored[key] = currentEmployee[key];
//             });

//             return restored;
//           }),
//         );

//         setSaveError(
//           `Could not save ${fields} for ${empId}: ${reason} The stored value was restored.`,
//         );
//       } catch (refreshError) {
//         console.error("Could not restore employee from database:", refreshError);

//         setSaveError(
//           `Could not save ${fields} for ${empId}: ${reason} Reload to see the stored value.`,
//         );
//       }
//     },
//     [updateRows],
//   );

//   /* ==========================================================
//   APPLY EDITS — SINGLE FIELD

//   IMPORTANT:
//   We no longer re-fetch the employee from Catalyst after a
//   successful save. The optimistic value already applied to
//   `rows` IS the value we just told the backend to store, so
//   there is nothing more accurate to fetch. Re-fetching here
//   used to race with the write and could silently revert a
//   field to a stale value (this is what broke Hike Amount ->
//   Hike % syncing) — and it added a full extra round trip to
//   every single edit, making the grid feel slow.

//   On FAILURE we still re-fetch, to resync the UI with whatever
//   the database actually has.

//   Next rows / audit entries are computed synchronously from
//   rowsRef (not inside a React state updater), so consecutive
//   calls in the same tick compose and all of them persist.
//   ========================================================== */

//   const applyEdits = useCallback((ids, key, compute, source, batchId) => {
//     if (rejectWhileShowingSaved() || rejectUnmappedFields([key])) {
//       return 0;
//     }

//     const entries = [];
//     const touched = {};
//     const persistenceQueue = [];

//     const nextRows = rowsRef.current.map((row) => {
//       if (!ids.includes(row.id)) {
//         return row;
//       }

//       const next = compute(row);

//       const before = row[key];

//       if (String(before || "") === String(next || "")) {
//         return row;
//       }

//       const entry = {
//         id: nextId(),
//         at: new Date().toISOString(),
//         user: currentUserName,
//         empId: row.empId,
//         employeeName: row.name,
//         field: labelOf(key),
//         from: String(before || ""),
//         to: String(next || ""),
//         source: source || "Inline edit",
//         ...(batchId ? { batchId } : {}),
//         appraisalYear: APPRAISAL_YEAR,
//         saved: false,
//       };

//       entries.push(entry);

//       touched[`${row.id}:${key}`] = true;

//       persistenceQueue.push({
//         empId: row.empId,
//         key,
//         newValue: next,
//         oldValue: before,
//         auditEntry: entry,
//       });

//       return {
//         ...row,
//         [key]: next,
//       };
//     });

//     if (!entries.length) {
//       return 0;
//     }

//     updateRows(() => nextRows);

//     rememberLastEdit(entries[entries.length - 1]);
//     setAudit((prev) => [...entries.slice().reverse(), ...prev]);

//     setModified((prev) => ({
//       ...prev,
//       ...touched,
//     }));

//     persistenceQueue.forEach(({ empId, key, newValue, oldValue, auditEntry }) => {
//       markPendingCells(pendingCellsRef.current, empId, [key]);

//       void queueEmployeeSave(empId, async () => {
//         let employeeSaved = false;

//         try {
//           await saveEmployeeChangeToCatalyst({ empId, key, newValue, oldValue });

//           employeeSaved = true;

//           if (REACT_TO_HISTORY_FIELD[key]) {
//             await savePreviousAppraisalChangeToCatalyst({
//               empId,
//               key,
//               newValue,
//             });
//           }

//           const insertedAudit = await createAuditRecordsInCatalyst([
//             auditEntry,
//           ]);

//           if (insertedAudit.length) {
//             setAudit((prev) =>
//               prev.map((item) =>
//                 item.id === auditEntry.id ? insertedAudit[0] : item,
//               ),
//             );
//           } else {
//             setAudit((prev) =>
//               prev.map((item) =>
//                 item.id === auditEntry.id
//                   ? { ...item, to: String(newValue || ""), saved: true }
//                   : item,
//               ),
//             );
//           }
//         } catch (failure) {
//           await handleSaveFailure({
//             empId,
//             keys: [key],
//             auditEntries: [auditEntry],
//             employeeSaved,
//             failure,
//           });
//         } finally {
//           clearPendingCells(pendingCellsRef.current, empId, [key]);
//         }
//       });
//     });

//     return entries.length;
//   }, [currentUserName, rejectUnmappedFields, rejectWhileShowingSaved, updateRows, handleSaveFailure]);

//   /* ==========================================================
//   APPLY LINKED FIELDS EDIT
//   HIKE % ↔ HIKE AMOUNT

//   Same principle as applyEdits: no re-fetch on success. Both
//   fields are already saved atomically (one PATCH carries both),
//   so both optimistic values are trusted as-is.
//   ========================================================== */

//   const applyLinkedFieldsEdit = useCallback(
//     (id, fieldValues, source = "Inline edit", batchId) => {
//       if (rejectWhileShowingSaved() || rejectUnmappedFields(Object.keys(fieldValues))) {
//         return 0;
//       }

//       const entries = [];
//       const touched = {};
//       let targetRow = null;

//       const nextRows = rowsRef.current.map((row) => {
//         if (row.id !== id) {
//           return row;
//         }

//         targetRow = row;

//         const nextRow = {
//           ...row,
//         };

//         Object.entries(fieldValues).forEach(([key, next]) => {
//           const before = row[key];

//           if (String(before || "") === String(next || "")) {
//             return;
//           }

//           const entry = {
//             id: nextId(),
//             at: new Date().toISOString(),
//             user: currentUserName,
//             empId: row.empId,
//             employeeName: row.name,
//             field: labelOf(key),
//             from: String(before || ""),
//             to: String(next || ""),
//             source,
//             ...(batchId ? { batchId } : {}),
//             appraisalYear: APPRAISAL_YEAR,
//             saved: false,
//           };

//           entries.push(entry);

//           touched[`${row.id}:${key}`] = true;

//           nextRow[key] = next;
//         });

//         return nextRow;
//       });

//       if (!entries.length || !targetRow) {
//         return 0;
//       }

//       updateRows(() => nextRows);

//       rememberLastEdit(entries[entries.length - 1]);
//       setAudit((prev) => [...entries.slice().reverse(), ...prev]);

//       setModified((prev) => ({
//         ...prev,
//         ...touched,
//       }));

//       const empId = targetRow.empId;
//       const keys = Object.keys(fieldValues);

//       markPendingCells(pendingCellsRef.current, empId, keys);

//       void queueEmployeeSave(empId, async () => {
//         let employeeSaved = false;

//         try {
//           const catalystPayload = {};
//           // Values shown before the edit, for employeesapi's check that no
//           // one else saved these fields in the meantime.
//           const expected = {};

//           Object.entries(fieldValues).forEach(([key, next]) => {
//             catalystPayload[REACT_TO_CATALYST_FIELD[key]] =
//               normalizeValueForCatalyst(key, next);
//             expected[REACT_TO_CATALYST_FIELD[key]] =
//               normalizeValueForCatalyst(key, targetRow[key]);
//           });

//           const response = await catalystFetch(EMPLOYEE_API_URL, {
//             method: "PATCH",
//             headers: {
//               "Content-Type": "application/json",
//               Accept: "application/json",
//             },
//             body: JSON.stringify({
//               emp_id: String(empId),
//               ...catalystPayload,
//               expected,
//             }),
//           });

//           await parseApiResponse(response, "Employee API");

//           employeeSaved = true;

//           await savePreviousAppraisalChangesToCatalyst({
//             empId,
//             fieldValues,
//           });

//           const insertedAudit = await createAuditRecordsInCatalyst(entries);

//           if (insertedAudit.length === entries.length) {
//             setAudit((prev) =>
//               prev.map((item) => {
//                 const entryIndex = entries.findIndex(
//                   (entry) => entry.id === item.id,
//                 );

//                 if (entryIndex === -1) {
//                   return item;
//                 }

//                 return {
//                   ...item,
//                   ...insertedAudit[entryIndex],
//                   saved: true,
//                 };
//               }),
//             );
//           } else {
//             setAudit((prev) =>
//               prev.map((item) =>
//                 entries.some((entry) => entry.id === item.id)
//                   ? { ...item, saved: true }
//                   : item,
//               ),
//             );
//           }
//         } catch (failure) {
//           await handleSaveFailure({
//             empId,
//             keys,
//             auditEntries: entries,
//             employeeSaved,
//             failure,
//           });
//         } finally {
//           clearPendingCells(pendingCellsRef.current, empId, keys);
//         }
//       });

//       return entries.length;
//     },
//     [currentUserName, rejectUnmappedFields, rejectWhileShowingSaved, updateRows, handleSaveFailure],
//   );

//   /* ==========================================================
//   SINGLE CELL UPDATE
//   ========================================================== */

//   const updateCell = useCallback(
//     (id, key, value, source = "Inline edit") => {
//       if (rejectEmptyHike({ [key]: value })) return 0;
//       return applyEdits([id], key, () => value, source);
//     },
//     [applyEdits, rejectEmptyHike],
//   );

//   /* ==========================================================
//   LINKED CELLS UPDATE
//   ========================================================== */

//   const updateLinkedCells = useCallback(
//     (id, fieldValues, source = "Inline edit") => {
//       if (rejectEmptyHike(fieldValues || {})) return 0;
//       return applyLinkedFieldsEdit(id, fieldValues, source);
//     },
//     [applyLinkedFieldsEdit, rejectEmptyHike],
//   );

//   /* ==========================================================
//   BULK UPDATE

//   Hike Amount / Hike % go through the same linked calculation
//   as inline edits so the other field is recalculated too.
//   ========================================================== */

//   const bulkUpdate = useCallback(
//     (ids, key, mode, value, opts) => {
//       // The Bulk Edit screen passes its own batch id and source so one Apply
//       // is one history entry (and one Restore puts the whole thing back).
//       const batchId = (opts && opts.batchId) || nextId();
//       const editSource = (opts && opts.source) || "Bulk edit";

//       const computeNext = (row, roundValue) => {
//         if (mode === "set") {
//           return value;
//         }

//         const current = Number(row[key]) || 0;

//         const numericValue = Number(value) || 0;

//         if (mode === "increaseAmount") {
//           return roundValue(current + numericValue);
//         }

//         return roundValue(current * (1 + numericValue / 100));
//       };

//       if (key === "hikeAmount" || key === "hikePct") {
//         // Percentages keep 2 decimals; amounts are whole numbers.
//         const roundValue =
//           key === "hikePct"
//             ? (number) => Number(number.toFixed(2))
//             : (number) => Number(number.toFixed(2));

//         let changedRows = 0;

//         rowsRef.current
//           .filter((row) => ids.includes(row.id))
//           .forEach((row) => {
//             const changed = applyLinkedFieldsEdit(
//               row.id,
//               linkedHikeValues(row, key, computeNext(row, roundValue)),
//               editSource,
//               batchId,
//             );

//             if (changed) {
//               changedRows += 1;
//             }
//           });

//         return changedRows;
//       }

//       return applyEdits(
//         ids,
//         key,
//         (row) => computeNext(row, Math.round),
//         editSource,
//         batchId,
//       );
//     },
//     [applyEdits, applyLinkedFieldsEdit],
//   );

//   /* ==========================================================
//   UPDATE EMPLOYEE STATUS
//   ========================================================== */

//   const updateEmployeeStatus = useCallback(
//     async (empId, status) => {
//       const normalizedStatus =
//         String(status).toLowerCase() === "inactive" ? "Inactive" : "Active";

//       const currentEmployee = rows.find(
//         (row) => String(row.empId) === String(empId),
//       );

//       const previousStatus = String(currentEmployee?.status || "");

//       if (previousStatus === normalizedStatus) {
//         return currentEmployee;
//       }

//       const response = await catalystFetch(EMPLOYEE_API_URL, {
//         method: "PATCH",
//         headers: {
//           "Content-Type": "application/json",
//           Accept: "application/json",
//         },
//         body: JSON.stringify({
//           emp_id: String(empId),
//           status: normalizedStatus,
//         }),
//       });

//       await parseApiResponse(response, "Employee API");

//       if (normalizedStatus === "Inactive") {
//         updateRows((prev) =>
//           prev.filter((row) => String(row.empId) !== String(empId)),
//         );
//       } else {
//         updateRows((prev) =>
//           prev.map((row) =>
//             String(row.empId) === String(empId)
//               ? { ...row, status: normalizedStatus }
//               : row,
//           ),
//         );
//       }

//       const wasActive = previousStatus.toLowerCase() === "active";

//       setEmployeeCounts((prev) => {
//         if (wasActive && normalizedStatus === "Inactive") {
//           return {
//             ...prev,
//             active: Math.max(0, prev.active - 1),
//             inactive: prev.inactive + 1,
//           };
//         }

//         if (!wasActive && normalizedStatus === "Active") {
//           return {
//             ...prev,
//             active: prev.active + 1,
//             inactive: Math.max(0, prev.inactive - 1),
//           };
//         }

//         return prev;
//       });

//       const statusAudit = {
//         id: nextId(),
//         at: new Date().toISOString(),
//         user: currentUserName,
//         empId: String(empId),
//         employeeName: String(currentEmployee?.name || ""),
//         field: labelOf("status"),
//         from: previousStatus,
//         to: normalizedStatus,
//         source: "Status change",
//         appraisalYear: APPRAISAL_YEAR,
//         saved: false,
//       };

//       try {
//         const insertedAudit = await createAuditRecordsInCatalyst([statusAudit]);

//         setAudit((prev) => [
//           insertedAudit.length
//             ? insertedAudit[0]
//             : { ...statusAudit, saved: true },
//           ...prev,
//         ]);
//       } catch (auditError) {
//         console.error("Status audit save failed:", auditError);

//         setAudit((prev) => [{ ...statusAudit, saved: false }, ...prev]);
//       }

//       return currentEmployee;
//     },
//     [rows, currentUserName, updateRows, rejectWhileShowingSaved],
//   );

//   /* ==========================================================
//   HISTORY FOR EMPLOYEE
//   ========================================================== */

//   const historyFor = useCallback(
//     (empId) => {
//       return audit
//         .filter((item) => String(item.empId) === String(empId))
//         .sort((a, b) => {
//           const aTime = new Date(a.at).getTime();
//           const bTime = new Date(b.at).getTime();

//           if (Number.isNaN(aTime) || Number.isNaN(bTime)) {
//             return 0;
//           }

//           return bTime - aTime;
//         });
//     },
//     [audit],
//   );

//   /* ==========================================================
//   APPRAISAL HISTORY
//   ========================================================== */

//   const appraisalHistoryFor = useCallback((employee) => {
//     if (!employee) {
//       return [];
//     }

//     const possibleHistory =
//       employee.history ||
//       employee.appraisalHistory ||
//       employee.appraisal_history ||
//       employee.previousYears ||
//       employee.previousYearHistory ||
//       [];

//     return Array.isArray(possibleHistory) ? possibleHistory : [];
//   }, []);

//   /* ==========================================================
//   REFRESH EMPLOYEES
//   ========================================================== */

//   // An explicit refresh always reads from the server, never a shared copy.
//   // Before any screen has loaded appraisal data there is nothing to refresh.
//   const refreshEmployees = useCallback(async () => {
//     if (!dataWantedRef.current) return;
//     invalidateEmployeeRoster();
//     invalidatePayrollCycleReads();
//     await loadEmployees();
//   }, [loadEmployees]);

//   const createEmployees = useCallback(async (employees) => {
//     const created = [];
//     const failed = [];

//     for (const fieldValues of employees) {
//       const empId = String(fieldValues.empId || "").trim();

//       try {
//         if (!empId) {
//           throw new Error("Missing EMP ID.");
//         }

//         // don't duplicate someone who exists in the DB but isn't in the sheet
//         let alreadyExists = false;

//         try {
//           await fetchEmployeeByIdFromCatalyst(empId);
//           alreadyExists = true;
//         } catch {
//           alreadyExists = false;
//         }

//         if (alreadyExists) {
//           throw new Error(
//             "Already exists in the database (inactive or not eligible) — not created.",
//           );
//         }

//         const record = await createEmployeeInCatalyst({
//           status: "Active",
//           ...fieldValues,
//         });

//         const employee = mapCatalystEmployee(record, 0);

//         updateRows((prev) => [...prev, employee]);

//         setEmployeeCounts((prev) => ({
//           ...prev,
//           total: prev.total + 1,
//           active: prev.active + 1,
//         }));

//         try {
//           await savePreviousAppraisalChangesToCatalyst({ empId, fieldValues });
//         } catch (historyError) {
//           console.error("History save failed for new employee:", historyError);
//         }

//         const auditEntry = {
//           id: nextId(),
//           at: new Date().toISOString(),
//           user: currentUserName,
//           empId,
//           employeeName: employee.name,
//           field: "Employee",
//           from: "",
//           to: "Created",
//           source: "Import",
//           appraisalYear: APPRAISAL_YEAR,
//           saved: false,
//         };

//         try {
//           const inserted = await createAuditRecordsInCatalyst([auditEntry]);

//           setAudit((prev) => [
//             inserted.length ? inserted[0] : { ...auditEntry, saved: true },
//             ...prev,
//           ]);
//         } catch {
//           setAudit((prev) => [auditEntry, ...prev]);
//         }

//         created.push(empId);
//       } catch (err) {
//         failed.push({
//           empId,
//           message: err?.message || "Failed to create employee.",
//         });
//       }
//     }

//     return { created, failed };
//   }, [currentUserName, updateRows]);

//   /* ==========================================================
//   CONTEXT VALUE
//   ========================================================== */

//   // Yellow "edited" cells = edited this session + everything already in this
//   // cycle's audit trail, so they survive a refresh or a fresh login.
//   const modified = useMemo(() => {
//     const rowIdByEmp = new Map();
//     rows.forEach((row) => {
//       const emp = String(row.empId || "").trim();
//       if (emp) rowIdByEmp.set(emp, row.id);
//     });

//     const keyByName = new Map();
//     COLUMNS.forEach((column) => {
//       if (!column.editable || column.computed) return;
//       keyByName.set(String(column.key).trim().toLowerCase(), column.key);
//       keyByName.set(String(labelOf(column.key)).trim().toLowerCase(), column.key);
//     });

//     // Audit entries saved before the column renames carry the old labels.
//     [
//       ["pb to be paid", "pbToBePaid"],
//       ["rb to be paid", "rbToBePaid"],
//       ["performance bonus (pb)", "allocatedPBAmount"],
//       ["retention bonus (rb)", "newRB"],
//     ].forEach(([name, key]) => keyByName.set(name, key));

//     const fromAudit = {};
//     (Array.isArray(audit) ? audit : []).forEach((entry) => {
//       const rowId = rowIdByEmp.get(String(entry?.empId || "").trim());
//       const key = keyByName.get(String(entry?.field || "").trim().toLowerCase());
//       if (rowId !== undefined && key) fromAudit[`${rowId}:${key}`] = true;
//     });

//     return { ...fromAudit, ...modifiedLive };
//   }, [audit, rows, modifiedLive]);

//   const value = useMemo(
//     () => ({
//       rows,
//       audit,
//       modified,
//       loading,
//       showingSaved,
//       error,
//       saveError,
//       clearSaveError,
//       employeeCounts,
//       updateCell,
//       updateLinkedCells,
//       bulkUpdate,
//       updateEmployeeStatus,
//       historyFor,
//       appraisalHistoryFor,
//       refreshEmployees,
//       refreshAuditHistory,
//       fetchBulkHistory,
//       requestData,
//     }),
//     [
//       rows,
//       audit,
//       modified,
//       loading,
//       showingSaved,
//       error,
//       saveError,
//       clearSaveError,
//       employeeCounts,
//       updateCell,
//       updateLinkedCells,
//       bulkUpdate,
//       updateEmployeeStatus,
//       historyFor,
//       appraisalHistoryFor,
//       refreshEmployees,
//       refreshAuditHistory,
//       fetchBulkHistory,
//       requestData,
//     ],
//   );

//   return _jsx(AppraisalContext.Provider, {
//     value,
//     children,
//   });
// }

// /* ============================================================
// HOOK
// ============================================================ */

// // Reading appraisal data starts the provider's load (once).
// export function useAppraisal() {
//   const ctx = useContext(AppraisalContext);
//   const requestData = ctx?.requestData;

//   useEffect(() => {
//     if (requestData) requestData();
//   }, [requestData]);

//   if (!ctx) {
//     throw new Error("useAppraisal must be used inside AppraisalProvider");
//   }

//   return ctx;
// }

// // For screens that only refresh appraisal data after their own saves:
// // returns refreshEmployees without starting a load.
// export function useAppraisalRefresh() {
//   const ctx = useContext(AppraisalContext);

//   if (!ctx) {
//     throw new Error("useAppraisalRefresh must be used inside AppraisalProvider");
//   }

//   return { refreshEmployees: ctx.refreshEmployees };
// }

import { hikeAmountFromPct, hikePctFromAmount, roundPct } from "./hike-math";
import { jsx as _jsx } from "react/jsx-runtime";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { COLUMNS, normalizeManagerRating } from "./appraisal-data";
import { catalystFetch, catalystFunctionUrl, onCatalystWrite } from "./catalyst-api";

// Import history of the current cycle, shared for 60 s so opening the
// Appraisal Sheet again does not re-read it. Any save (an Import Apply or
// Undo included) clears it.
const IMPORT_HISTORY_SHARED_MS = 60000;
let importHistoryShared = null; // { key, startedAt, promise }
onCatalystWrite(() => {
  importHistoryShared = null;
});
import { useCatalystUser } from "./catalyst-auth";
import { useAccess } from "./access-store";
import { getViewAsSelected, roleIdOf, useViewAs } from "./view-as-store";
import { configureLastEditSync, recordLastEdit } from "./last-edit-sync";
import { invalidatePayrollCycleReads } from "./payroll-cycle-api";
import { fetchAppraisalRoster, invalidateEmployeeRoster, isActiveEligible } from "./employee-roster";
import { readSheetSnapshot, snapshotKey, writeSheetSnapshot } from "./roster-snapshot";
import { filterByLocation, useSelectedLocation } from "./location-store";
import { useSelectedCycleType } from "./cycle-type-store";

const CURRENT_USER = "Unknown user";
// Set from Appraisal_Cycle_Master before loading or saving current-cycle data.
let APPRAISAL_YEAR = "";
let APPRAISAL_CYCLE_ID = "";
let APPRAISAL_LOCATION = "";
// Cycle type (Annual / Exceptional) of APPRAISAL_CYCLE_ID.
let APPRAISAL_CYCLE_TYPE = "";
// The browser copy of the audit trail belongs to one signed-in user (it holds
// salary changes) and is removed on sign-out (see clearBrowserData).
export const AUDIT_LOCAL_STORAGE_PREFIX = "appraisal.auditTrail.v2:";
// Older builds kept one copy for everybody on the browser.
const LEGACY_AUDIT_LOCAL_STORAGE_KEY = "appraisal.auditTrail.v1";
const AUDIT_LOCAL_STORAGE_LIMIT = 5000;
const auditStorageKey = (scope) =>
  AUDIT_LOCAL_STORAGE_PREFIX + String(scope || "anonymous").trim().toLowerCase();

const parseAuditEntries = (raw) => {
  const parsed = raw ? JSON.parse(raw) : [];
  return Array.isArray(parsed)
    ? parsed.filter((entry) => entry && entry.empId && entry.field).slice(0, AUDIT_LOCAL_STORAGE_LIMIT)
    : [];
};

// userName: the signed-in user's display name, to keep their own unsaved
// entries from the shared legacy copy; everything else in it is dropped.
const readLocalAuditTrail = (scope, userName) => {
  try {
    if (typeof window === "undefined") return [];
    const own = parseAuditEntries(window.localStorage.getItem(auditStorageKey(scope)));
    const legacyRaw = window.localStorage.getItem(LEGACY_AUDIT_LOCAL_STORAGE_KEY);
    if (legacyRaw === null) return own;
    window.localStorage.removeItem(LEGACY_AUDIT_LOCAL_STORAGE_KEY);
    const name = String(userName || "").trim().toLowerCase();
    const unsavedOwn = name
      ? parseAuditEntries(legacyRaw).filter(
          (entry) => entry.saved === false && String(entry.user || "").trim().toLowerCase() === name,
        )
      : [];
    return own.concat(unsavedOwn).slice(0, AUDIT_LOCAL_STORAGE_LIMIT);
  } catch (_) {
    return [];
  }
};

// The most recent edit is remembered in browser storage the moment it is made,
// so the Appraisal Sheet's "Last Edited" button works after a refresh/re-login.
// The latest edit is kept per location + cycle: one employee for an inline
// edit, every employee of the batch for a Bulk Edit (see last-edit-sync.js).
// A Tech-Ed login also saves it to the LastEdit_MyNotes table.
export { LAST_EDIT_STORAGE_KEY } from "./last-edit-sync";
const rememberLastEdit = (entries) => recordLastEdit(entries);

const currentCycleAudit = (entries) => {
  if (!APPRAISAL_YEAR) return [];
  return (Array.isArray(entries) ? entries : []).filter((entry) =>
    String(entry?.appraisalYear || entry?.cycleName || entry?.cycle || "").trim() === APPRAISAL_YEAR
  );
};

const writeLocalAuditTrail = (scope, entries) => {
  try {
    if (typeof window === "undefined") return;
    const safeEntries = (Array.isArray(entries) ? entries : []).slice(0, AUDIT_LOCAL_STORAGE_LIMIT);
    window.localStorage.setItem(auditStorageKey(scope), JSON.stringify(safeEntries));
  } catch (error) {
    // Keep the in-memory audit trail alive if browser storage is disabled/full.
    console.warn("Could not persist the appraisal audit trail in localStorage:", error);
  }
};

const mergeAuditEntries = (serverEntries, localEntries) => {
  const merged = new Map();
  // Add local-only records first, then let the server's canonical record
  // replace it when the same ID exists.
  [...(localEntries || []), ...(serverEntries || [])].forEach((entry) => {
    if (!entry || !entry.id) return;
    const id = String(entry.id);
    if (!merged.has(id)) merged.set(id, entry);
    else merged.set(id, { ...merged.get(id), ...entry });
  });
  return Array.from(merged.values()).sort((a, b) => {
    const at = new Date(a.at).getTime();
    const bt = new Date(b.at).getTime();
    return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
  }).slice(0, AUDIT_LOCAL_STORAGE_LIMIT);
};

// CHANGED: grid edits no longer write to Payroll_Data (history). The current
// cycle row in the History panel is computed live from the sheet, and writing
// with the hardcoded "Apr-26" label created a duplicate history row.
// Set to true to turn history writes back on.
const WRITE_CURRENT_CYCLE_HISTORY = false;

const AppraisalContext = createContext(null);

let seq = 0;

const nextId = () => `a${Date.now()}-${seq++}`;
// Import batches keep a real 0 in the audit text (not blank) so "Undo last import" can put 0 back.
const isImportBatch = (batchId) => String(batchId || "").includes("IMP-");
const auditText = (value, exact) => (exact && value === 0 ? "0" : String(value || ""));

/* ============================================================
CATALYST API
============================================================ */

/* Client Rating is a numeric decimal field only.
   Client feedback is stored separately and must not be appended to this value. */
function formatClientRating(rating) {
  if (rating === null || rating === undefined || String(rating).trim() === "") return "";
  const n = Number(rating);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "";
}

const EMPLOYEE_API_URL = catalystFunctionUrl("employeesapi");
const AUDIT_API_URL = catalystFunctionUrl("appraisalauditapi");
const APPRAISAL_HISTORY_API_URL = catalystFunctionUrl("appraisalhistoryapi");
/* ============================================================
EMPLOYEE SAVE QUEUE
============================================================ */

const employeeSaveQueues = new Map();

/* ============================================================
REACT → CATALYST EMPLOYEE FIELD MAPPING
============================================================ */

const REACT_TO_CATALYST_FIELD = {
  empId: "emp_id",
  name: "name",
  designation: "designation",
  reportingManager: "reporting_manager",
  compManager: "comp_manager",
  appraiserTechED: "appraiser_tech_ed",

  wissenExperience: "wissen_experience",
  totalExperience: "total_experience",

  lastAppraisalDate: "last_appraisal_date",
  managerRating: "manager_rating",
  interviewCount: "interview_count",

  rrPercent: "rr_percent",
  grossMargin: "gross_margin",

  rbToBePaid: "rb_to_be_paid",
  monthRB: "month_rb",

  pbToBePaid: "pb_to_be_paid",
  monthPB: "month_pb",

  currentAnnualBasePay: "current_annual_base_pay",
  targetPBAllocatedForMay: "target_pb_allocated_for_may",
  allocatedPBAmount: "allocated_pb_amount",

  pbInstallment: "pb_installment",

  newPBToBeOffered: "new_pb_to_be_offered",
  newPBInstallment: "new_pb_installment",

  newRB: "new_rb",

  hikeAmount: "hike_amount",
  hikePct: "hike_pct",

  targetPBNextYear: "target_pb_next_year",

  eligibleForPromotion: "eligible_for_promotion",
  newTitle: "new_title",
  atRisk: "at_risk",

  manager: "manager",
  department: "department",
  targetPBCriteria: "target_PB_criteria",
  // compManagerRewards: "comp_manager_rewards",
  // CHANGED: the grid column key is compManagerRemarks; it is stored in the
  // comp_manager_rewards column (the one employeesapi ALLOWED_FIELDS lists).
  // If your Data Store column has a different name, change it here AND in
  // employeesapi ALLOWED_FIELDS.
  compManagerRemarks: "comp_manager_remarks",

  status: "status",
};

/* ============================================================
REACT → PREVIOUS APPRAISAL FIELD MAPPING
============================================================ */

const REACT_TO_HISTORY_FIELD = {
  currentAnnualBasePay: "base_pay",

  targetPBAllocatedForMay: "allocated_pb",

  pbInstallment: "allocated_pb_installment",

  pbToBePaid: "performance_bonus",

  newPBInstallment: "performance_bonus_installment",

  newRB: "retention_bonus",

  totalOfPB: "total_pb",

  totalBonus: "total_bonus",

  hikeAmount: "hike_amount",

  hikePct: "hike_pct",

  eligibleForPromotion: "promotion",

  newTitle: "title",

  targetPBNextYear: "target_performance_agreed",

  rating: "rating",

  managerRating: "manager_rating",
};

/* ============================================================
NUMERIC FIELDS
============================================================ */

const NUMERIC_FIELDS = new Set([
  "wissenExperience",
  "totalExperience",
  "interviewCount",
  "rrPercent",
  "grossMargin",
  "rbToBePaid",
  "pbToBePaid",
  "currentAnnualBasePay",
  "targetPBAllocatedForMay",
  "allocatedPBAmount",
  "newPBToBeOffered",
  "newRB",
  "hikeAmount",
  "hikePct",
  "targetPBNextYear",
  "rating",
]);

/* ============================================================
FIELD LABEL
============================================================ */

const labelOf = (key) => {
  const column = COLUMNS.find((item) => item.key === key);

  return column?.label || String(key);
};

// Audit rows store the column label; this goes back to the column key.
export const keyOfLabel = (label) => {
  const column = COLUMNS.find((item) => item.label === label);

  return column ? column.key : "";
};

/* ============================================================
VALUE NORMALIZATION
============================================================ */

const normalizeValueForCatalyst = (key, value) => {
  // pb_installment / new_pb_installment are int columns: an empty value must
  // go out as 0 (shown as empty in the UI), never as "".
  if (
    (key === "pbInstallment" || key === "newPBInstallment") &&
    (value === "" || value === null || value === undefined)
  ) {
    return 0;
  }

  if (value === "" || value === null || value === undefined) {
    return value;
  }

  if (key === "hikeAmount") {
    const n = Number(value);

    return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
  }

  if (NUMERIC_FIELDS.has(key)) {
    const numberValue = Number(value);

    return Number.isFinite(numberValue) ? numberValue : 0;
  }

  return value;
};

/* ============================================================
HISTORY VALUE NORMALIZATION
============================================================ */

const normalizeHistoryValue = (key, value) => {
  if (value === "" || value === null || value === undefined) {
    return value;
  }

  if (NUMERIC_FIELDS.has(key)) {
    const numberValue = Number(value);

    return Number.isFinite(numberValue) ? numberValue : 0;
  }

  return value;
};

/* ============================================================
CATALYST EMPLOYEE → REACT EMPLOYEE
============================================================ */

// Comp Manager is stored in mixed shapes ("EMP060", "Ravi Rao",
// "EMP060 - Ravi Rao"). The grid shows one consistent "ID - Name": resolve an
// ID or a UNIQUE name against the employees that were loaded; anything that
// cannot be resolved is shown as stored. Raw value is kept in compManagerRaw.
const resolveCompManagers = (list) => {
  const clean = (v) => String(v || "").trim().replace(/\s+/g, " ").toLowerCase();
  const byId = new Map();
  const byName = new Map();

  list.forEach((e) => {
    const id = clean(e.empId);
    const name = clean(e.name);
    if (id) byId.set(id, e);
    if (name) byName.set(name, byName.has(name) ? null : e);
  });

  const label = (e) =>
    e.empId && e.name ? `${e.empId} - ${e.name}` : e.name || e.empId;

  return list.map((e) => {
    const shown = e.compManagerChecked
      ? String(e.compManagerDisplay || "").trim()
      : String(e.compManagerDisplay || e.compManager || "").trim();
    let resolved = shown;

    if (shown) {
      const leftId = clean(shown.split(/\s+-\s+/)[0]);
      const found =
        (shown.includes(" - ") && byId.get(leftId)) ||
        byId.get(clean(shown)) ||
        byName.get(clean(shown)) ||
        null;
      if (found) resolved = label(found);
    }

    return { ...e, compManagerRaw: e.compManager, compManager: resolved };
  });
};

export const mapCatalystEmployee = (employee, index) => {
  const id =
    employee.ROWID ||
    employee.rowid ||
    employee.id ||
    employee.emp_id ||
    `employee-${index + 1}`;

  return {
    id: String(id),

    empId: String(employee.emp_id || ""),
    name: String(employee.name || ""),
    designation: String(employee.designation || ""),
    sourceOfHire: String(employee.source_of_hire || ""),

    reportingManager: String(
      employee.reporting_manager || employee.reporting_manager_display || employee.repo_manager || "",
    ),
    compManager: String(employee.comp_manager || ""),
    // The server sends comp_manager_display already checked against Employee
    // Master ("ID - Name", or blank when not a real employee). Use it as is.
    compManagerDisplay: "comp_manager_display" in employee
      ? String(employee.comp_manager_display || "")
      : String(employee.comp_manager_name || employee.comp_manager || ""),
    compManagerChecked: "comp_manager_display" in employee,
    // appraiser_tech_ed1 is a lookup FK in some API responses; prefer the
    // resolved Appraisal Sheet assignment so the grid shows Employee ID - Name.
    // Never show a bare Employee_Master ROWID (e.g. 74008000000027046) as the name.
    appraiserTechED: [
      employee.appraiser_tech_ed_appraisal_sheet,
      employee.appraiser_tech_ed,
    ].map((v) => String(v || "").trim()).find((v) => v && !/^[0-9]{6,}$/.test(v)) || "",

    wissenExperience: Number(employee.wissen_experience || 0),
    totalExperience: Number(employee.total_experience || 0),

    // The "Last Appraisal" column is a date field, never the archived cycle name.
    lastAppraisalDate: String(employee.last_appraisal_date || employee.lastAppraisalDate || ""),
    prevAppraisalCycle: String(
      employee.last_appraisal_cycle_name ||
        employee.lastAppraisalCycleName ||
        employee.prev_appraisal_cycle ||
        employee.prevAppraisalCycle ||
        "",
    ),
    previousAppraisalTotalCtcWithRewards: Number(employee.previous_appraisal_total_ctc_with_rewards ?? employee.Previous_Appraisal_total_CTC_with_rewards ?? 0),
    // Previous cycle's bonuses, fetched from the last closed Payroll_Data row by
    // employeesapi. Read-only inputs for the Total Bonus / Total Rewards Hike
    // columns - not mapped to any save field, so they are never written back.
    previousYearJoiningBonus: Number(employee.previous_year_joining_bonus || 0),
    previousYearPerformanceBonus: Number(employee.previous_year_performance_bonus || 0),
    previousYearRetentionBonus: Number(employee.previous_year_retention_bonus || 0),
    bonusSourceCycleName: String(employee.bonus_source_cycle_name || employee.bonusSourceCycleName || ""),
    doj: String(employee.date_of_join || ""),

    rating:
      employee.rating !== null &&
      employee.rating !== undefined &&
      String(employee.rating).trim() !== ""
        ? Number(employee.rating)
        : "",

    managerRating: normalizeManagerRating(employee.manager_rating),
    interviewCount: Number(employee.interview_count || 0),

    rrPercent: Number(employee.rr_percent ?? employee.revenue_released ?? employee.rr ?? 0),
    grossMargin: Number(employee.gross_margin ?? employee.grossMargin ?? 0),
    yoeRatio: employee.yoe_ratio ?? employee.yoeRatio ?? "",

    // Feedback_And_Rating values are stored with database field names, while
    // the grid columns use camelCase keys. Map the source fields explicitly so
    // populated backend values are actually rendered in the Appraisal Sheet.
    costCenterClient: String(
      employee.CostCenter_Client ??
        employee.cost_center_client ??
        employee.costcenter_client ??
        employee.costCenterClient ??
        "",
    ),
    managerFeedback: String(
      employee.manager_feedback ??
        employee.managerFeedback ??
        "",
    ),
    clientManager: String(
      employee.client_manager_feedback ??
        employee.clientManagerFeedback ??
        employee.clientManager ??
        "",
    ),
    clientRating: String(
      employee.client_rating ??
        employee.clientRating ??
        "",
    ),

    rbToBePaid: Number(employee.rb_to_be_paid || 0),
    monthRB: String(employee.month_rb || ""),

    pbToBePaid: Number(employee.pb_to_be_paid || 0),
    monthPB: String(employee.month_pb || ""),

    currentAnnualBasePay: Number(employee.current_annual_base_pay || 0),

    targetPBAllocatedForMay: Number(employee.target_pb_allocated_for_may || 0),

    allocatedPBAmount: Number(employee.allocated_pb_amount || 0),

    pbInstallment: String(employee.pb_installment || ""),

    newPBToBeOffered: Number(employee.new_pb_to_be_offered || 0),

    newPBInstallment: String(employee.new_pb_installment || ""),

    newRB: Number(employee.new_rb || 0),
    joiningBonus: Number(employee.joining_bonus || 0),

    hikeAmount: Number(Number(employee.hike_amount || 0).toFixed(2)),
    hikePct: Number(employee.hike_pct || 0),

    targetPBNextYear: Number(employee.target_pb_next_year || 0),

    eligibleForPromotion: String(employee.eligible_for_promotion || ""),

    newTitle: String(employee.new_title || ""),
    atRisk: String(employee.at_risk || ""),

    // CHANGED: these two grid columns were never read back from the API.
    targetPBCriteria: String(employee.target_PB_criteria || ""),
    // Previous-year criteria for the "Set Target Criteria" column. Uses a
    // dedicated field when the API sends one, otherwise the value as loaded.
    setTargetCriteria: String(
      employee.previous_target_pb_criteria ??
        employee.target_pb_criteria ??
        employee.current_target_pb_criteria ??
        employee.target_PB_criteria ??
        "",
    ),
    compManagerRemarks: String(
      employee.comp_manager_rewards || employee.comp_manager_remarks || "",
    ),

    manager: String(employee.manager || ""),
    department: String(employee.department || ""),
    // Employee Master location; the global location filter compares against it.
    location: String(employee.location || employee.work_location || ""),

    status: String(employee.status || "Active"),

    eligibility: String(employee.eligible_status || ""),

    creatorId: employee.CREATORID || null,
    createdTime: employee.CREATEDTIME || null,
    modifiedTime: employee.MODIFIEDTIME || null,
  };
};

/* ============================================================
API RESPONSE PARSER
============================================================ */

const parseApiResponse = async (response, apiName) => {
  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(`${apiName} returned invalid JSON.`);
  }

  let payload = result;

  if (typeof result?.output === "string") {
    try {
      payload = JSON.parse(result.output);
    } catch {
      throw new Error(`${apiName} returned invalid JSON output.`);
    }
  }

  if (!response.ok) {
    throw new Error(
      payload?.message || `${apiName} failed with status ${response.status}.`,
    );
  }

  if (!payload?.success) {
    throw new Error(
      payload?.message || `${apiName} returned an unsuccessful response.`,
    );
  }

  return payload;
};

/* ============================================================
FETCH EMPLOYEE PAGE
============================================================ */

const fetchEmployeePageFromCatalyst = async (
  page = 1,
  limit = 30,
  status = "",
  eligible = "",
) => {
  const url = new URL(EMPLOYEE_API_URL);

  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));
  // Re-read cycle-specific payroll history after a payroll upload instead of
  // allowing an intermediary/browser cache to reuse the previous appraisal row.
  url.searchParams.set("_ts", String(Date.now()));

  const viewAs = getViewAsSelected();
  if (viewAs) url.searchParams.set("viewAs", viewAs);

  if (status) {
    url.searchParams.set("status", status);
  }

  if (eligible) {
    url.searchParams.set("eligible", eligible);
  }

  const response = await catalystFetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });

  const payload = await parseApiResponse(response, "Employee API");

  return {
    data: Array.isArray(payload.data) ? payload.data : [],
    pagination: payload.pagination || {},
    counts: payload.counts || {},
  };
};

/* ============================================================
FETCH ONE EMPLOYEE (used to REVERT on save failure and to
check for an existing employee before create)

The Employee API ignores `emp_id` as a filter, but `search`
matches emp_id substrings, so search and page through the
results until an exact emp_id match is found.
============================================================ */

const fetchEmployeeByIdFromCatalyst = async (empId) => {
  const targetId = String(empId).trim();

  let page = 1;
  let totalPages = 1;

  do {
    const url = new URL(EMPLOYEE_API_URL);

    url.searchParams.set("search", targetId);
    url.searchParams.set("page", String(page));
    url.searchParams.set("limit", "100");

    const response = await catalystFetch(url.toString(), {
      method: "GET",
      cache: "no-store",
    });

    const payload = await parseApiResponse(response, "Employee API");

    const employees = Array.isArray(payload.data) ? payload.data : [];

    const employee = employees.find(
      (item) => String(item.emp_id || "").trim() === targetId,
    );

    if (employee) {
      return employee;
    }

    totalPages = Math.max(1, Number(payload.pagination?.totalPages || 1));
    page += 1;
  } while (page <= totalPages);

  throw new Error(`Employee ${empId} was not returned from the database.`);
};

/* ============================================================
SAVE EMPLOYEE CHANGE
============================================================ */

// oldValue: what the grid showed before the edit. employeesapi refuses the save
// (409) when the stored value has changed since, i.e. someone else saved first.
const saveEmployeeChangeToCatalyst = async ({ empId, appraisalRowId, key, newValue, oldValue }) => {
  const catalystField = REACT_TO_CATALYST_FIELD[key];

  if (!catalystField) {
    throw new Error(`No Catalyst field mapping found for React field: ${key}`);
  }

  const catalystValue = normalizeValueForCatalyst(key, newValue);

  const response = await catalystFetch(EMPLOYEE_API_URL, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      emp_id: String(empId),
      // Pass the exact Appraisal_Sheet ROWID shown in the grid. The API still
      // validates employee + active cycle before writing, but this avoids
      // ambiguous employee-only lookup when the employee has multiple rows.
      appraisal_row_id: String(appraisalRowId || ""),
      appraisal_year: APPRAISAL_YEAR,
      cycle_id: APPRAISAL_CYCLE_ID,
      location: APPRAISAL_LOCATION,
      [catalystField]: catalystValue,
      expected: { [catalystField]: normalizeValueForCatalyst(key, oldValue) },
    }),
  });

  const payload = await parseApiResponse(response, "Employee API");

  return payload.data;
};

/* ============================================================
SAVE PREVIOUS APPRAISAL CHANGE
============================================================ */

const savePreviousAppraisalChangeToCatalyst = async ({
  empId,
  key,
  newValue,
}) => {
  if (!WRITE_CURRENT_CYCLE_HISTORY) {
    return null;
  }

  const historyField = REACT_TO_HISTORY_FIELD[key];

  if (!historyField) {
    return null;
  }

  const historyValue = normalizeHistoryValue(key, newValue);

  const response = await catalystFetch(APPRAISAL_HISTORY_API_URL, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      emp_id: String(empId),
      appraisal_year: APPRAISAL_YEAR,
      [historyField]: historyValue,
    }),
  });

  const payload = await parseApiResponse(response, "Appraisal History API");

  return payload.data || null;
};

/* ============================================================
SAVE MULTIPLE PREVIOUS APPRAISAL CHANGES
============================================================ */

const savePreviousAppraisalChangesToCatalyst = async ({
  empId,
  fieldValues,
}) => {
  if (!WRITE_CURRENT_CYCLE_HISTORY) {
    return null;
  }

  const historyPayload = {
    emp_id: String(empId),
    appraisal_year: APPRAISAL_YEAR,
  };

  let hasHistoryField = false;

  Object.entries(fieldValues).forEach(([key, value]) => {
    const historyField = REACT_TO_HISTORY_FIELD[key];

    if (!historyField) {
      return;
    }

    historyPayload[historyField] = normalizeHistoryValue(key, value);

    hasHistoryField = true;
  });

  if (!hasHistoryField) {
    return null;
  }

  const response = await catalystFetch(APPRAISAL_HISTORY_API_URL, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(historyPayload),
  });

  const payload = await parseApiResponse(response, "Appraisal History API");

  return payload.data || null;
};

/* CREATE EMPLOYEE */
const createEmployeeInCatalyst = async (fieldValues) => {
  const payload = {};

  Object.entries(fieldValues).forEach(([key, value]) => {
    const catalystField = REACT_TO_CATALYST_FIELD[key];

    if (
      !catalystField ||
      value === "" ||
      value === null ||
      value === undefined
    ) {
      return;
    }

    payload[catalystField] = normalizeValueForCatalyst(key, value);
  });

  const response = await catalystFetch(EMPLOYEE_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });

  const result = await parseApiResponse(response, "Employee API");

  const record = Array.isArray(result.data) ? result.data[0] : result.data;

  // catalyst-shaped object so mapCatalystEmployee() can read it
  return { ...payload, ...(record || {}) };
};

/* ============================================================
EMPLOYEE SAVE QUEUE
============================================================ */

const queueEmployeeSave = (empId, saveFunction) => {
  const employeeKey = String(empId);

  const previousPromise =
    employeeSaveQueues.get(employeeKey) || Promise.resolve();

  const nextPromise = previousPromise.catch(() => {}).then(saveFunction);

  // Store the exact promise we compare against, and swallow its rejection
  // here so the queue tail never surfaces as an unhandled rejection.
  const tail = nextPromise.catch(() => {});

  employeeSaveQueues.set(employeeKey, tail);

  tail.then(() => {
    if (employeeSaveQueues.get(employeeKey) === tail) {
      employeeSaveQueues.delete(employeeKey);
    }
  });

  return nextPromise;
};

/* ============================================================
AUDIT RESPONSE → REACT
============================================================ */

const mapAuditFromCatalyst = (record, index = 0) => {
  const row =
    record?.Appraisal_Audit || record?.appraisal_audit || record || {};

  const changedAt =
    row.changed_at ||
    row.changedAt ||
    row.at ||
    row.CREATEDTIME ||
    new Date().toISOString();

  return {
    id: String(
      row.ROWID || row.rowid || row.id || `audit-${Date.now()}-${index}`,
    ),

    at: changedAt,

    user: String(row.changed_by || row.changedBy || row.user || CURRENT_USER),

    empId: String(row.emp_id || row.empId || ""),

    employeeName: String(
      row.employee_name || row.employeeName || row.name || "",
    ),

    field: String(row.field_name || row.fieldName || row.field || ""),

    from: String(row.old_value || row.oldValue || row.from || ""),

    to: String(row.new_value || row.newValue || row.to || ""),

    source: String(row.source || "manual"),

    batchId: String(row.batch_id || row.batchId || ""),

    // Missing cycle metadata must remain missing; do not relabel old audit
    // entries as belonging to whichever cycle happens to be Active today.
    appraisalYear: String(row.appraisal_year || row.appraisalYear || ""),

    saved: true,
  };
};

/* ============================================================
FETCH AUDIT HISTORY FROM CATALYST
============================================================ */

const fetchAuditHistoryFromCatalyst = async (empId = "", extra = null) => {
  const url = new URL(AUDIT_API_URL);

  url.searchParams.set("limit", String((extra && extra.limit) || 500));

  if (extra && extra.source) {
    url.searchParams.set("source", String(extra.source));
  }

  if (extra && extra.appraisalYear) {
    url.searchParams.set("appraisal_year", String(extra.appraisalYear));
  }

  if (String(empId).trim()) {
    url.searchParams.set("emp_id", String(empId).trim());
  }

  url.searchParams.set("_ts", String(Date.now()));

  const response = await catalystFetch(url.toString(), {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    },
  });

  const payload = await parseApiResponse(response, "Audit API");

  const records = Array.isArray(payload.data) ? payload.data : [];

  const mappedRecords = records
    .map((record, index) => mapAuditFromCatalyst(record, index))
    .filter((record) => record.empId && record.field);

  mappedRecords.sort((a, b) => {
    const aTime = new Date(a.at).getTime();
    const bTime = new Date(b.at).getTime();

    if (Number.isNaN(aTime) || Number.isNaN(bTime)) {
      return 0;
    }

    return bTime - aTime;
  });

  return mappedRecords;
};

/* ============================================================
CREATE AUDIT RECORDS IN CATALYST
============================================================ */

const createAuditRecordsInCatalyst = async (entries) => {
  if (!Array.isArray(entries) || !entries.length) {
    return [];
  }

  const payload = entries.map((entry) => ({
    emp_id: String(entry.empId || ""),

    employee_name: String(entry.employeeName || ""),

    field_name: String(entry.field || ""),

    old_value: String(entry.from || ""),

    new_value: String(entry.to || ""),

    changed_by: String(entry.user || CURRENT_USER),

    changed_at: entry.at || new Date().toISOString(),

    source: String(entry.source || "manual"),

    batch_id: String(entry.batchId || ""),

    appraisal_year: String(entry.appraisalYear || APPRAISAL_YEAR),
  }));

  const response = await catalystFetch(AUDIT_API_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const responseText = await response.text();

  let result = null;

  try {
    result = responseText ? JSON.parse(responseText) : null;
  } catch {
    result = null;
  }

  if (!response.ok) {
    throw new Error(
      result?.message ||
        result?.error ||
        responseText ||
        `Audit API failed with status ${response.status}`,
    );
  }

  if (!result?.success) {
    throw new Error(
      result?.message || result?.error || "Failed to create audit records.",
    );
  }

  const insertedRecords = Array.isArray(result.data) ? result.data : [];

  if (insertedRecords.length) {
    return insertedRecords.map((record, index) =>
      mapAuditFromCatalyst(record, index),
    );
  }

  return entries.map((entry, index) =>
    mapAuditFromCatalyst(
      {
        ...entry,
        emp_id: entry.empId,
        employee_name: entry.employeeName,
        field_name: entry.field,
        old_value: entry.from,
        new_value: entry.to,
        changed_by: entry.user,
        changed_at: entry.at,
        batch_id: entry.batchId,
        appraisal_year: entry.appraisalYear || APPRAISAL_YEAR,
      },
      index,
    ),
  );
};

/* ============================================================
PENDING (UNSAVED) CELL TRACKING
============================================================ */

const markPendingCells = (pending, empId, keys) => {
  keys.forEach((key) => {
    const cellKey = `${empId}:${key}`;

    pending.set(cellKey, (pending.get(cellKey) || 0) + 1);
  });
};

const clearPendingCells = (pending, empId, keys) => {
  keys.forEach((key) => {
    const cellKey = `${empId}:${key}`;
    const count = (pending.get(cellKey) || 0) - 1;

    if (count > 0) {
      pending.set(cellKey, count);
    } else {
      pending.delete(cellKey);
    }
  });
};

// Keep the local value of every cell that still has a save in flight.
const mergePendingCells = (freshRows, currentRows, pending) => {
  if (!pending.size) {
    return freshRows;
  }

  const pendingByEmp = new Map();

  pending.forEach((_, cellKey) => {
    const splitAt = cellKey.lastIndexOf(":");
    const empId = cellKey.slice(0, splitAt);
    const keys = pendingByEmp.get(empId) || [];

    keys.push(cellKey.slice(splitAt + 1));
    pendingByEmp.set(empId, keys);
  });

  const currentByEmp = new Map(
    currentRows.map((row) => [String(row.empId), row]),
  );

  return freshRows.map((row) => {
    const keys = pendingByEmp.get(String(row.empId));
    const current = currentByEmp.get(String(row.empId));

    if (!keys || !current) {
      return row;
    }

    const merged = { ...row };

    keys.forEach((key) => {
      merged[key] = current[key];
    });

    return merged;
  });
};

/* ============================================================
HIKE % ↔ HIKE AMOUNT (same maths as the grid's inline edits)
============================================================ */

const linkedHikeValues = (row, key, value) => {
  if (value === "" || value === null || value === undefined) {
    return { hikeAmount: "", hikePct: "" };
  }

  const basePay = Number(row.currentAnnualBasePay || 0);

  if (key === "hikePct") {
    const pct = roundPct(Number(value) || 0);

    return {
      hikePct: pct,
      hikeAmount: hikeAmountFromPct(basePay, pct),
    };
  }

  const amount = Number((Number(value) || 0).toFixed(2));

  const pct = hikePctFromAmount(basePay, amount);

  return { hikeAmount: amount, hikePct: pct };
};

/* ============================================================
PROVIDER
============================================================ */

export function AppraisalProvider({ children }) {
  const authenticatedUser = useCatalystUser();
  const access = useAccess();
  const [selectedLocation] = useSelectedLocation();
  const [selectedCycleType] = useSelectedCycleType();
  const isLocationHr =
    access.role === "locationHr" ||
    String(authenticatedUser?.role || authenticatedUser?.role_details?.role_name || "")
      .trim().toLowerCase().replace(/[^a-z0-9]/g, "") === "locationhr";
  const effectiveLocation =
    isLocationHr
      ? String(access.scope?.location || access.assignedLocation || "Location HR")
      : selectedLocation;
  // Set during render (not in an effect) so the Appraisal Sheet, which mounts
  // before this provider's effects run, already reads the right place.
  configureLastEditSync({
    enabled: roleIdOf(authenticatedUser?.role) === "teched",
    getContext: () => ({
      location: APPRAISAL_LOCATION || String(effectiveLocation || ""),
      cycle: APPRAISAL_YEAR,
    }),
  });
  const currentUserName =
    authenticatedUser?.name || authenticatedUser?.email || CURRENT_USER;

    const { effectiveId: viewAsId } = useViewAs();

  // HR users have universal appraisal visibility:
  // no status/eligibility restriction is applied to their employee data.
  const isHRUser =
    access.role === "hr" ||
    access.role === "locationHr" ||
    String(authenticatedUser?.role || "").trim().toLowerCase() === "hr" ||
    String(authenticatedUser?.role_details?.role_name || "").trim().toLowerCase() === "location hr";

  const rosterCacheScope = String(authenticatedUser?.email || authenticatedUser?.id || authenticatedUser?.user_id || "anonymous").trim().toLowerCase();
  const [rows, setRows] = useState([]);
  const [cycleStatus, setCycleStatus] = useState("");
  // Closed cycle: read-only for every role, HR included (HR reopens it in Appraisal Cycle Master).
  const readOnlyCycle = cycleStatus.toLowerCase() === "closed";

  // While the rows on screen come from the browser's saved copy (see
  // roster-snapshot.js) and the fresh roster has not arrived yet, edits are
  // refused: they would be made against values that may have changed.
  const [showingSaved, setShowingSaved] = useState(false);
  const showingSavedRef = useRef(false);
  showingSavedRef.current = showingSaved;
  // Set once a roster from the server has been applied; a saved copy read
  // after that is ignored.
  const freshAppliedRef = useRef(false);
  // Saved-copy key (user + View-as) of the roster now on screen.
  const loadedSnapshotKeyRef = useRef("");
  /*
  rowsRef always holds the latest rows. Every row mutation goes
  through updateRows(), which computes the next array from the
  ref synchronously, so several edits in one event handler
  (import loop, paste, column bulk edit) each see the previous
  edit and each get their own audit/persistence entries.
  */
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const updateRows = useCallback((updater) => {
    const next = updater(rowsRef.current);
    rowsRef.current = next;
    setRows(next);
    return next;
  }, []);

  // `${empId}:${field}` -> number of saves still in flight.
  const pendingCellsRef = useRef(new Map());

  const loadSeqRef = useRef(0);

  // The provider wraps every screen, but only screens that read appraisal
  // data (useAppraisal) need it. Nothing loads until the first such screen
  // mounts; screens that only call refreshEmployees (useAppraisalRefresh)
  // do not trigger a load.
  const [dataWanted, setDataWanted] = useState(false);
  const dataWantedRef = useRef(false);
  const requestData = useCallback(() => {
    if (dataWantedRef.current) return;
    dataWantedRef.current = true;
    setDataWanted(true);
  }, []);

  const [audit, setAudit] = useState(() => readLocalAuditTrail(rosterCacheScope, currentUserName));
  // Prevent the initial remote audit fetch from running more than once.
  const initialAuditLoadStartedRef = useRef(false);

  // Browser-local fallback makes the audit trail survive refreshes even when
  // appraisalauditapi or its backing table is unavailable. Remote records are
  // merged with these entries instead of erasing locally retained history.
  useEffect(() => {
    writeLocalAuditTrail(rosterCacheScope, audit);
  }, [audit, rosterCacheScope]);

  const [modifiedLive, setModified] = useState({});

  const [loading, setLoading] = useState(true);
  const loadingRef = useRef(true);
  loadingRef.current = loading;

  const [error, setError] = useState("");

  // Last save failure, for the UI to show. Cleared by clearSaveError().
  const [saveError, setSaveError] = useState("");

  const clearSaveError = useCallback(() => setSaveError(""), []);

  const [employeeCounts, setEmployeeCounts] = useState({ total: 0, active: 0, inactive: 0 });

  /* ==========================================================
  LOAD EMPLOYEES

  Each load gets a sequence number; only the latest one may
  apply its result. On error the existing rows are kept. Cells
  with a save still in flight keep their local (optimistic)
  value instead of the server copy.
  ========================================================== */

  const loadEmployees = useCallback(async () => {
    const requestId = ++loadSeqRef.current;

    try {
      // Keep the synchronous ref aligned with the request lifecycle so an
      // edit is blocked only while the fresh roster request is truly running.
      loadingRef.current = true;
      setLoading(true);
      setError("");
      setSaveError("");

      // The cycle list, the roster and Feedback are independent requests, so
      // they run together. No Active cycle means the working Appraisal Sheet
      // and its local audit trail are empty; archived payroll/history stay
      // stored and are not used as a fallback for current-cycle data.
      // Only active-cycle employees explicitly marked Eligible appear here.
      // Employee Master and Payroll remain separate persistent data sources.
      // The full roster request is shared with the Budget store; the same
      // status=active / eligible=eligible rule employeesapi applies is applied
      // here (counts are the unfiltered scope counts either way).
      // Manager Rating comes from the Feedback_And_Rating table (current
      // cycle). If that table cannot be read, the sheet still loads.
      // The employeesapi roster already includes current-cycle feedback
      // fields. Avoid a second full Feedback_And_Rating API request.
      const viewAs = getViewAsSelected();
      const roster = await fetchAppraisalRoster({
        viewAs,
        location: effectiveLocation,
        cycleType: selectedCycleType,
        cacheScope: rosterCacheScope,
      });

      if (requestId !== loadSeqRef.current) {
        return;
      }

      freshAppliedRef.current = true;
      loadedSnapshotKeyRef.current = snapshotKey(
        `${rosterCacheScope}::${String(effectiveLocation || "All").trim().toLowerCase()}::${selectedCycleType.toLowerCase()}`,
        viewAs,
      );
      showingSavedRef.current = false;
      setShowingSaved(false);

      const activeCycle = roster.activeCycle;
      setCycleStatus(String(activeCycle?.status || ""));
      APPRAISAL_CYCLE_ID = String(activeCycle?.id || activeCycle?.ROWID || activeCycle?.rowid || "").trim();
      APPRAISAL_LOCATION = String(activeCycle?.location || effectiveLocation || "").trim();
      APPRAISAL_YEAR = String(activeCycle?.name || activeCycle?.cycle_name || activeCycle?.appraisal_year || "").trim();
      APPRAISAL_CYCLE_TYPE = activeCycle ? String(selectedCycleType || "").trim() : "";
      if (!activeCycle || !APPRAISAL_YEAR) {
        setCycleStatus("");
        updateRows(() => []);
        setEmployeeCounts({ total: 0, active: 0, inactive: 0 });
        setAudit([]);
        setError(`No active or closed ${selectedCycleType} appraisal cycle is available for this location.`);
        return;
      }
      setAudit((previous) => currentCycleAudit(previous));

      const result = {
        employees: roster.employees.filter(isActiveEligible),
        counts: roster.counts,
        pagination: roster.pagination,
      };
      const employees = mergePendingCells(
        resolveCompManagers(result.employees.map(mapCatalystEmployee)),
        rowsRef.current,
        pendingCellsRef.current,
      );

      updateRows(() => employees);

      setEmployeeCounts({
        total: Number(result.counts?.total || 0),
        active: Number(result.counts?.active || 0),
        inactive: Number(result.counts?.inactive || 0),
      });

      // An Exceptional cycle has no Appraisal_Sheet / eligibility roster of its
      // own: ExceptionalSheetPage builds its rows from the exceptional-data and
      // exceptional-requests APIs, so an empty store roster is expected there
      // and is not an error. (Annual-style "no employees" banner would show
      // above a populated Exceptional grid.)
      const isExceptionalType = String(selectedCycleType || "").trim().toLowerCase() === "exceptional";
      if (!employees.length && !isExceptionalType) {
        setError(
          isHRUser
            ? "No employees found in Catalyst Data Store."
            : "No active employees found in Catalyst Data Store.",
        );
      }
    } catch (err) {
      if (requestId !== loadSeqRef.current) {
        return;
      }

      console.error("Failed to load employees:", err);

      setError(err?.message || "Failed to load employees from Catalyst.");
    } finally {
      if (requestId === loadSeqRef.current) {
        loadingRef.current = false;
        setLoading(false);
        setSaveError("");
      }
    }
  // }, [isHRUser, updateRows]);
  }, [isHRUser, updateRows, viewAsId, rosterCacheScope, effectiveLocation, selectedCycleType]);

  /* ==========================================================
  INITIAL EMPLOYEE LOAD
  ========================================================== */

  useEffect(() => {
    if (!dataWanted) return undefined;
    loadEmployees();

    return () => {
      // Invalidate the in-flight load.
      loadSeqRef.current += 1;
    };
  }, [loadEmployees, dataWanted]);

  // Show the saved copy while the first roster loads. Same key as the roster
  // request: the signed-in user and the View-as choice it was loaded under.
  const sheetSnapshotKey = snapshotKey(
    `${rosterCacheScope}::${String(effectiveLocation || "All").trim().toLowerCase()}::${selectedCycleType.toLowerCase()}`,
    getViewAsSelected(),
  );
  useEffect(() => {
    if (!dataWanted || freshAppliedRef.current) return undefined;
    let cancelled = false;
    readSheetSnapshot(sheetSnapshotKey).then((snapshot) => {
      if (cancelled || !snapshot || freshAppliedRef.current || rowsRef.current.length) return;
      if (!APPRAISAL_YEAR) APPRAISAL_YEAR = String(snapshot.appraisalYear || "");
      updateRows(() => snapshot.rows);
      setEmployeeCounts({
        total: Number(snapshot.counts?.total || 0),
        active: Number(snapshot.counts?.active || 0),
        inactive: Number(snapshot.counts?.inactive || 0),
      });
      showingSavedRef.current = true;
      setShowingSaved(true);
    });
    return () => {
      cancelled = true;
    };
  }, [dataWanted, sheetSnapshotKey, updateRows]);

  // Keep the saved copy in step with what the user sees (fresh loads and
  // their own edits), written a moment after the rows stop changing. It is
  // saved under the View-as choice the rows were loaded for, so switching
  // View-as never files the previous role's rows under the new one.
  useEffect(() => {
    const key = loadedSnapshotKeyRef.current;
    if (!freshAppliedRef.current || showingSaved || !key) return undefined;
    const timer = setTimeout(() => {
      writeSheetSnapshot(key, {
        rows: rowsRef.current,
        counts: employeeCounts,
        appraisalYear: APPRAISAL_YEAR,
      });
    }, 2000);
    return () => clearTimeout(timer);
  }, [rows, employeeCounts, showingSaved]);

  useEffect(() => {
    // Before any screen has asked for appraisal data there is nothing to
    // refresh; the first load reads current data anyway.
    const refreshAfterPayrollChange = async () => {
      if (!dataWantedRef.current) return;
      await loadEmployees();
      await refreshAuditHistory();
    };
    const refreshAfterFeedbackChange = async () => {
      if (!dataWantedRef.current) return;
      await loadEmployees();
      await refreshAuditHistory();
    };
    const refreshAfterCycleChange = async () => {
      if (!dataWantedRef.current) return;
      // Clear the prior cycle synchronously before querying the new status.
      APPRAISAL_YEAR = "";
      APPRAISAL_CYCLE_ID = "";
      APPRAISAL_CYCLE_TYPE = "";
      APPRAISAL_LOCATION = "";
      updateRows(() => []);
      setEmployeeCounts({ total: 0, active: 0, inactive: 0 });
      setAudit([]);
      await loadEmployees();
      await refreshAuditHistory();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("appraisal:payroll-data-updated", refreshAfterPayrollChange);
      window.addEventListener("appraisal:feedback-data-updated", refreshAfterFeedbackChange);
      window.addEventListener("appraisal:cycle-updated", refreshAfterCycleChange);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("appraisal:payroll-data-updated", refreshAfterPayrollChange);
        window.removeEventListener("appraisal:feedback-data-updated", refreshAfterFeedbackChange);
        window.removeEventListener("appraisal:cycle-updated", refreshAfterCycleChange);
      }
    };
  // refreshAuditHistory is a stable useCallback; it is initialized before effects run.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadEmployees]);



  /* ==========================================================
  REFRESH AUDIT HISTORY
  ========================================================== */

  /* Every Bulk Edit apply / restore of the current cycle, straight from the
     server, so the Bulk Edit history survives a refresh or a new login. */
  const fetchBulkHistory = useCallback(async () => {
    if (!APPRAISAL_YEAR) return [];
    return currentCycleAudit(
      await fetchAuditHistoryFromCatalyst("", {
        source: "Bulk edit,Bulk restore",
        appraisalYear: APPRAISAL_YEAR,
        limit: 20000,
      }),
    );
  }, []);

  const refreshAuditHistory = useCallback(async (empId = "") => {
    try {
      const records = currentCycleAudit(await fetchAuditHistoryFromCatalyst(empId));

      setAudit((previous) => {
        const currentPrevious = currentCycleAudit(previous);
        if (!String(empId).trim()) {
          return mergeAuditEntries(records, currentPrevious);
        }

        const otherEmployees = currentPrevious.filter(
          (item) => String(item.empId) !== String(empId),
        );
        return mergeAuditEntries(records, [
          ...otherEmployees,
          ...currentPrevious.filter((item) => String(item.empId) === String(empId)),
        ]);
      });

      return records;
    } catch (err) {
      console.error("Failed to refresh audit history:", err);

      return [];
    }
  }, []);

  /* ==========================================================
  INITIAL AUDIT LOAD
  ========================================================== */

  useEffect(() => {
    // Wait until the main Appraisal Sheet roster has finished loading.
    // The active cycle name is already set by loadEmployees from employeesapi,
    // so do not make another payrollcycleapi request just for the audit trail.
    if (!dataWanted || loading || initialAuditLoadStartedRef.current) return;
    // No cycle known: the roster load failed (it keeps the audit trail and
    // shows an error) or found no Active cycle (it already cleared the trail).
    // Either way, wait: a later successful load runs this effect again. Never
    // empty the browser copy here - it may hold edits not yet on the server.
    if (!APPRAISAL_YEAR) return;

    initialAuditLoadStartedRef.current = true;

    const loadAudit = async () => {
      try {
        const records = await fetchAuditHistoryFromCatalyst();

        setAudit((previous) =>
          mergeAuditEntries(currentCycleAudit(records), currentCycleAudit(previous)),
        );
      } catch (err) {
        // Audit history is supplementary; it must never delay the main sheet.
        // Keep the browser-local audit trail if the remote request is unavailable.
        console.warn("Audit history is temporarily unavailable:", err);
      }
    };

    void loadAudit();
  }, [dataWanted, loading]);

  /* ==========================================================
  REJECT FIELDS WITH NO DATABASE COLUMN

  Some UI fields have no column in the Employee API yet. Reject
  those edits up front with a visible error instead of applying
  them optimistically and silently reverting after the save throws.
  ========================================================== */

  const rejectUnmappedFields = useCallback((keys) => {
    const unmapped = keys.filter((key) => !REACT_TO_CATALYST_FIELD[key]);

    if (!unmapped.length) {
      return false;
    }

    const message = `${unmapped
      .map(labelOf)
      .join(", ")} cannot be saved yet: there is no matching database column.`;

    console.error(message);

    setSaveError(message);

    return true;
  }, []);

  // Access -> Fields tab: a field this role may only read (or cannot see) is never
  // saved, whichever screen asks (Appraisal Sheet, Detailed Screen, Bulk Edit,
  // Import). Second safeguard: the screens already lock these fields, and the
  // server refuses them too. Keys that are not access-controlled stay allowed.
  const accessRef = useRef(access);
  accessRef.current = access;
  const rejectLockedFields = useCallback((keys) => {
    const current = accessRef.current;
    const locked = (keys || []).filter((key) => !current.canEditField(key));
    if (!locked.length) return false;
    setSaveError(
      `${locked.map(labelOf).join(", ")} cannot be changed: your access to ${
        locked.length > 1 ? "these fields is" : "this field is"
      } read-only or hidden.`,
    );
    return true;
  }, []);

  // Hike Amount / Hike % are number columns: an empty value is refused by the
  // Data Store, so it is never sent (every screen, import and paste included).
  const rejectEmptyHike = useCallback((fieldValues) => {
    const empty = ["hikeAmount", "hikePct"].filter(
      (key) => Object.prototype.hasOwnProperty.call(fieldValues, key) &&
        String(fieldValues[key] ?? "").trim() === "",
    );
    if (!empty.length) return false;
    setSaveError(`${empty.map(labelOf).join(", ")} cannot be empty. Enter 0 if you want no hike.`);
    return true;
  }, []);

  // A saved roster is read-only only while the fresh request is actually
  // running. If the request has already settled, allow the server-side ROWID,
  // active-cycle and expected-value checks to decide whether this edit is safe;
  // otherwise one failed refresh would leave the sheet permanently uneditable.
  const rejectWhileShowingSaved = useCallback(() => {
    if (readOnlyCycle) {
      setSaveError("This appraisal cycle is Closed and read-only. Reopen it in Appraisal Cycle Master to make changes.");
      return true;
    }
    if (!showingSavedRef.current || !loadingRef.current) return false;
    setSaveError("The latest Appraisal Sheet data is still loading. Try again in a moment.");
    return true;
  }, [readOnlyCycle]);

  /* ==========================================================
  SAVE FAILURE HANDLING

  - Employee PATCH failed: restore the failed fields from the
    database (unless a newer save for that cell is in flight)
    and drop the optimistic audit entries.
  - Employee PATCH succeeded but history/audit failed: the value
    IS stored, so keep the audit entries and flag them unsaved.
  Either way the failure is surfaced through `saveError`.
  ========================================================== */

  const handleSaveFailure = useCallback(
    async ({ empId, keys, auditEntries, employeeSaved, failure }) => {
      const reason = failure?.message || "Unknown error.";
      const fields = keys.map(labelOf).join(", ");
      const entryIds = new Set(auditEntries.map((entry) => entry.id));

      if (employeeSaved) {
        console.error(
          `History/audit save failed for ${empId} (${fields}):`,
          failure,
        );

        setAudit((prev) =>
          prev.map((item) =>
            entryIds.has(item.id)
              ? { ...item, saved: false, saveFailed: true, saveError: reason }
              : item,
          ),
        );

        setSaveError(
          `${fields} for ${empId} was saved, but its history/audit record failed: ${reason}`,
        );

        return;
      }

      console.error(`Employee save failed for ${empId} (${fields}):`, failure);

      setAudit((prev) => prev.filter((item) => !entryIds.has(item.id)));

      // Only restore cells that have no newer save still in flight.
      const restoreKeys = keys.filter(
        (key) => (pendingCellsRef.current.get(`${empId}:${key}`) || 0) <= 1,
      );

      try {
        const currentEmployee = mapCatalystEmployee(
          await fetchEmployeeByIdFromCatalyst(empId),
          0,
        );

        updateRows((prev) =>
          prev.map((row) => {
            if (String(row.empId) !== String(empId)) {
              return row;
            }

            const restored = { ...row };

            restoreKeys.forEach((key) => {
              restored[key] = currentEmployee[key];
            });

            return restored;
          }),
        );

        setSaveError(
          `Could not save ${fields} for ${empId}: ${reason} The stored value was restored.`,
        );
      } catch (refreshError) {
        console.error("Could not restore employee from database:", refreshError);

        setSaveError(
          `Could not save ${fields} for ${empId}: ${reason} Reload to see the stored value.`,
        );
      }
    },
    [updateRows],
  );

  /* ==========================================================
  APPLY EDITS — SINGLE FIELD

  IMPORTANT:
  We no longer re-fetch the employee from Catalyst after a
  successful save. The optimistic value already applied to
  `rows` IS the value we just told the backend to store, so
  there is nothing more accurate to fetch. Re-fetching here
  used to race with the write and could silently revert a
  field to a stale value (this is what broke Hike Amount ->
  Hike % syncing) — and it added a full extra round trip to
  every single edit, making the grid feel slow.

  On FAILURE we still re-fetch, to resync the UI with whatever
  the database actually has.

  Next rows / audit entries are computed synchronously from
  rowsRef (not inside a React state updater), so consecutive
  calls in the same tick compose and all of them persist.
  ========================================================== */

  const applyEdits = useCallback((ids, key, compute, source, batchId) => {
    if (rejectWhileShowingSaved() || rejectUnmappedFields([key]) || rejectLockedFields([key])) {
      return 0;
    }

    const entries = [];
    const touched = {};
    const persistenceQueue = [];

    const nextRows = rowsRef.current.map((row) => {
      if (!ids.includes(row.id)) {
        return row;
      }

      const next = compute(row);

      const before = row[key];

      if (String(before || "") === String(next || "")) {
        return row;
      }

      const entry = {
        id: nextId(),
        at: new Date().toISOString(),
        user: currentUserName,
        empId: row.empId,
        employeeName: row.name,
        field: labelOf(key),
        from: auditText(before, isImportBatch(batchId)),
        to: auditText(next, isImportBatch(batchId)),
        source: source || "Inline edit",
        ...(batchId ? { batchId } : {}),
        appraisalYear: APPRAISAL_YEAR,
        saved: false,
      };

      entries.push(entry);

      touched[`${row.id}:${key}`] = true;

      persistenceQueue.push({
        empId: row.empId,
        appraisalRowId: row.id,
        key,
        newValue: next,
        oldValue: before,
        auditEntry: entry,
      });

      return {
        ...row,
        [key]: next,
      };
    });

    if (!entries.length) {
      return 0;
    }

    updateRows(() => nextRows);

    rememberLastEdit(entries);
    setAudit((prev) => [...entries.slice().reverse(), ...prev]);

    setModified((prev) => ({
      ...prev,
      ...touched,
    }));

    persistenceQueue.forEach(({ empId, appraisalRowId, key, newValue, oldValue, auditEntry }) => {
      markPendingCells(pendingCellsRef.current, empId, [key]);

      void queueEmployeeSave(empId, async () => {
        let employeeSaved = false;

        try {
          await saveEmployeeChangeToCatalyst({ empId, appraisalRowId, key, newValue, oldValue });

          employeeSaved = true;

          if (REACT_TO_HISTORY_FIELD[key]) {
            await savePreviousAppraisalChangeToCatalyst({
              empId,
              key,
              newValue,
            });
          }

          const insertedAudit = await createAuditRecordsInCatalyst([
            auditEntry,
          ]);

          if (insertedAudit.length) {
            setAudit((prev) =>
              prev.map((item) =>
                item.id === auditEntry.id ? insertedAudit[0] : item,
              ),
            );
          } else {
            setAudit((prev) =>
              prev.map((item) =>
                item.id === auditEntry.id
                  ? { ...item, to: String(newValue || ""), saved: true }
                  : item,
              ),
            );
          }
        } catch (failure) {
          await handleSaveFailure({
            empId,
            keys: [key],
            auditEntries: [auditEntry],
            employeeSaved,
            failure,
          });
        } finally {
          clearPendingCells(pendingCellsRef.current, empId, [key]);
        }
      });
    });

    return entries.length;
  }, [currentUserName, rejectUnmappedFields, rejectLockedFields, rejectWhileShowingSaved, updateRows, handleSaveFailure]);

  /* ==========================================================
  APPLY LINKED FIELDS EDIT
  HIKE % ↔ HIKE AMOUNT

  Same principle as applyEdits: no re-fetch on success. Both
  fields are already saved atomically (one PATCH carries both),
  so both optimistic values are trusted as-is.
  ========================================================== */

  const applyLinkedFieldsEdit = useCallback(
    (id, fieldValues, source = "Inline edit", batchId) => {
      if (
        rejectWhileShowingSaved() ||
        rejectUnmappedFields(Object.keys(fieldValues)) ||
        rejectLockedFields(Object.keys(fieldValues))
      ) {
        return 0;
      }

      const entries = [];
      const touched = {};
      let targetRow = null;

      const nextRows = rowsRef.current.map((row) => {
        if (row.id !== id) {
          return row;
        }

        targetRow = row;

        const nextRow = {
          ...row,
        };

        Object.entries(fieldValues).forEach(([key, next]) => {
          const before = row[key];

          if (String(before || "") === String(next || "")) {
            return;
          }

          const entry = {
            id: nextId(),
            at: new Date().toISOString(),
            user: currentUserName,
            empId: row.empId,
            employeeName: row.name,
            field: labelOf(key),
            from: auditText(before, isImportBatch(batchId)),
            to: auditText(next, isImportBatch(batchId)),
            source,
            ...(batchId ? { batchId } : {}),
            appraisalYear: APPRAISAL_YEAR,
            saved: false,
          };

          entries.push(entry);

          touched[`${row.id}:${key}`] = true;

          nextRow[key] = next;
        });

        return nextRow;
      });

      if (!entries.length || !targetRow) {
        return 0;
      }

      updateRows(() => nextRows);

      rememberLastEdit(entries);
      setAudit((prev) => [...entries.slice().reverse(), ...prev]);

      setModified((prev) => ({
        ...prev,
        ...touched,
      }));

      const empId = targetRow.empId;
      const keys = Object.keys(fieldValues);

      markPendingCells(pendingCellsRef.current, empId, keys);

      void queueEmployeeSave(empId, async () => {
        let employeeSaved = false;

        try {
          const catalystPayload = {};
          // Values shown before the edit, for employeesapi's check that no
          // one else saved these fields in the meantime.
          const expected = {};

          Object.entries(fieldValues).forEach(([key, next]) => {
            catalystPayload[REACT_TO_CATALYST_FIELD[key]] =
              normalizeValueForCatalyst(key, next);
            expected[REACT_TO_CATALYST_FIELD[key]] =
              normalizeValueForCatalyst(key, targetRow[key]);
          });

          const response = await catalystFetch(EMPLOYEE_API_URL, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              emp_id: String(empId),
              // Hike % and Hike Amount are saved together through this path;
              // include the same exact Appraisal_Sheet ROWID as single-cell edits.
              appraisal_row_id: String(targetRow.id || ""),
              appraisal_year: APPRAISAL_YEAR,
              cycle_id: APPRAISAL_CYCLE_ID,
              location: APPRAISAL_LOCATION,
              // Same cycle as single-cell saves. Without it the server used
              // the first Active cycle (UK) for every location.
              appraisal_year: APPRAISAL_YEAR,
              cycle_id: APPRAISAL_CYCLE_ID,
              location: APPRAISAL_LOCATION,
              appraisal_row_id: String(targetRow.id || ""),
              ...catalystPayload,
              expected,
            }),
          });

          await parseApiResponse(response, "Employee API");

          employeeSaved = true;

          await savePreviousAppraisalChangesToCatalyst({
            empId,
            fieldValues,
          });

          const insertedAudit = await createAuditRecordsInCatalyst(entries);

          if (insertedAudit.length === entries.length) {
            setAudit((prev) =>
              prev.map((item) => {
                const entryIndex = entries.findIndex(
                  (entry) => entry.id === item.id,
                );

                if (entryIndex === -1) {
                  return item;
                }

                return {
                  ...item,
                  ...insertedAudit[entryIndex],
                  saved: true,
                };
              }),
            );
          } else {
            setAudit((prev) =>
              prev.map((item) =>
                entries.some((entry) => entry.id === item.id)
                  ? { ...item, saved: true }
                  : item,
              ),
            );
          }
        } catch (failure) {
          await handleSaveFailure({
            empId,
            keys,
            auditEntries: entries,
            employeeSaved,
            failure,
          });
        } finally {
          clearPendingCells(pendingCellsRef.current, empId, keys);
        }
      });

      return entries.length;
    },
    [currentUserName, rejectUnmappedFields, rejectLockedFields, rejectWhileShowingSaved, updateRows, handleSaveFailure],
  );

  /* ==========================================================
  SINGLE CELL UPDATE
  ========================================================== */

  const updateCell = useCallback(
    (id, key, value, source = "Inline edit") => {
      if (rejectEmptyHike({ [key]: value })) return 0;
      return applyEdits([id], key, () => value, source);
    },
    [applyEdits, rejectEmptyHike],
  );

  /* ==========================================================
  LINKED CELLS UPDATE
  ========================================================== */

  const updateLinkedCells = useCallback(
    (id, fieldValues, source = "Inline edit", batchId) => {
      if (rejectEmptyHike(fieldValues || {})) return 0;
      return applyLinkedFieldsEdit(id, fieldValues, source, batchId);
    },
    [applyLinkedFieldsEdit, rejectEmptyHike],
  );

  /* ==========================================================
  IMPORT HISTORY + UNDO LAST IMPORT

  Every Import Apply is one batch (batchId "IMP-...", source "Import") in the
  audit trail of the current cycle (the cycle name already carries the
  location). Undo writes the old values back as a batch "R-IMP-..." with source
  "Import undo". A cell edited by someone after the import is left as it is.
  ========================================================== */

  const getImportScope = useCallback(
    () => ({ cycle: APPRAISAL_YEAR, location: APPRAISAL_LOCATION }),
    [],
  );

  const fetchImportHistory = useCallback(async () => {
    if (!APPRAISAL_YEAR) return [];
    const key = APPRAISAL_YEAR;
    if (
      !importHistoryShared ||
      importHistoryShared.key !== key ||
      Date.now() - importHistoryShared.startedAt > IMPORT_HISTORY_SHARED_MS
    ) {
      const entry = { key, startedAt: Date.now(), promise: null };
      entry.promise = fetchAuditHistoryFromCatalyst("", {
        source: "Import,Import undo",
        appraisalYear: key,
        limit: 20000,
      }).catch((error) => {
        if (importHistoryShared === entry) importHistoryShared = null;
        throw error;
      });
      importHistoryShared = entry;
    }
    const records = await importHistoryShared.promise;
    return currentCycleAudit(Array.isArray(records) ? records.slice() : records);
  }, []);

  const undoImportBatch = useCallback(
    (batch) => {
      const result = { rows: 0, cells: 0, kept: 0, skipped: 0 };
      if (!batch || !batch.id || !Array.isArray(batch.entries) || !batch.entries.length) return result;
      if (rejectWhileShowingSaved()) return result;

      const empKey = (v) => String(v || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      const numeric = new Set(["currency", "number", "decimal", "percent"]);
      const byEmp = new Map();
      batch.entries.forEach((entry) => {
        const key = keyOfLabel(entry.field);
        if (!key) {
          result.skipped += 1;
          return;
        }
        const k = empKey(entry.empId);
        if (!byEmp.has(k)) byEmp.set(k, []);
        byEmp.get(k).push({ ...entry, key });
      });

      const undoBatchId = "R-" + batch.id;

      byEmp.forEach((list, k) => {
        const row = rowsRef.current.find((item) => empKey(item.empId) === k);
        if (!row) {
          result.skipped += list.length;
          return;
        }
        const values = {};
        list.forEach((entry) => {
          // Only put back a value that is still the one the import wrote.
          if (auditText(row[entry.key], true) !== String(entry.to ?? "")) {
            result.kept += 1;
            return;
          }
          const column = COLUMNS.find((item) => item.key === entry.key);
          const from = String(entry.from ?? "");
          if (column && numeric.has(column.type)) {
            if (from === "") {
              // Hike fields cannot be blank (the Data Store refuses it).
              if (entry.key === "hikeAmount" || entry.key === "hikePct") {
                result.skipped += 1;
                return;
              }
              values[entry.key] = "";
              return;
            }
            const number = Number(from);
            if (!Number.isFinite(number)) {
              result.skipped += 1;
              return;
            }
            values[entry.key] = number;
            return;
          }
          values[entry.key] = from === "" ? null : from;
        });
        if (!Object.keys(values).length) return;
        const written = applyLinkedFieldsEdit(row.id, values, "Import undo", undoBatchId);
        if (written) {
          result.rows += 1;
          result.cells += written;
        } else {
          result.skipped += Object.keys(values).length;
        }
      });

      return result;
    },
    [applyLinkedFieldsEdit, rejectWhileShowingSaved],
  );

  /* ==========================================================
  BULK UPDATE

  Hike Amount / Hike % go through the same linked calculation
  as inline edits so the other field is recalculated too.
  ========================================================== */

  const bulkUpdate = useCallback(
    (ids, key, mode, value, opts) => {
      // The Bulk Edit screen passes its own batch id and source so one Apply
      // is one history entry (and one Restore puts the whole thing back).
      const batchId = (opts && opts.batchId) || nextId();
      const editSource = (opts && opts.source) || "Bulk edit";

      const computeNext = (row, roundValue) => {
        if (mode === "set") {
          return value;
        }

        const current = Number(row[key]) || 0;

        const numericValue = Number(value) || 0;

        if (mode === "increaseAmount") {
          return roundValue(current + numericValue);
        }

        return roundValue(current * (1 + numericValue / 100));
      };

      if (key === "hikeAmount" || key === "hikePct") {
        // Percentages keep 2 decimals; amounts are whole numbers.
        const roundValue =
          key === "hikePct"
            ? (number) => Number(number.toFixed(2))
            : (number) => Number(number.toFixed(2));

        let changedRows = 0;

        rowsRef.current
          .filter((row) => ids.includes(row.id))
          .forEach((row) => {
            const changed = applyLinkedFieldsEdit(
              row.id,
              linkedHikeValues(row, key, computeNext(row, roundValue)),
              editSource,
              batchId,
            );

            if (changed) {
              changedRows += 1;
            }
          });

        return changedRows;
      }

      return applyEdits(
        ids,
        key,
        (row) => computeNext(row, Math.round),
        editSource,
        batchId,
      );
    },
    [applyEdits, applyLinkedFieldsEdit],
  );

  /* ==========================================================
  UPDATE EMPLOYEE STATUS
  ========================================================== */

  const updateEmployeeStatus = useCallback(
    async (empId, status) => {
      if (rejectWhileShowingSaved()) return null;
      const normalizedStatus =
        String(status).toLowerCase() === "inactive" ? "Inactive" : "Active";

      const currentEmployee = rows.find(
        (row) => String(row.empId) === String(empId),
      );

      const previousStatus = String(currentEmployee?.status || "");

      if (previousStatus === normalizedStatus) {
        return currentEmployee;
      }

      const response = await catalystFetch(EMPLOYEE_API_URL, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          emp_id: String(empId),
          cycle_id: APPRAISAL_CYCLE_ID,
          status: normalizedStatus,
        }),
      });

      await parseApiResponse(response, "Employee API");

      if (normalizedStatus === "Inactive") {
        updateRows((prev) =>
          prev.filter((row) => String(row.empId) !== String(empId)),
        );
      } else {
        updateRows((prev) =>
          prev.map((row) =>
            String(row.empId) === String(empId)
              ? { ...row, status: normalizedStatus }
              : row,
          ),
        );
      }

      const wasActive = previousStatus.toLowerCase() === "active";

      setEmployeeCounts((prev) => {
        if (wasActive && normalizedStatus === "Inactive") {
          return {
            ...prev,
            active: Math.max(0, prev.active - 1),
            inactive: prev.inactive + 1,
          };
        }

        if (!wasActive && normalizedStatus === "Active") {
          return {
            ...prev,
            active: prev.active + 1,
            inactive: Math.max(0, prev.inactive - 1),
          };
        }

        return prev;
      });

      const statusAudit = {
        id: nextId(),
        at: new Date().toISOString(),
        user: currentUserName,
        empId: String(empId),
        employeeName: String(currentEmployee?.name || ""),
        field: labelOf("status"),
        from: previousStatus,
        to: normalizedStatus,
        source: "Status change",
        appraisalYear: APPRAISAL_YEAR,
        saved: false,
      };

      try {
        const insertedAudit = await createAuditRecordsInCatalyst([statusAudit]);

        setAudit((prev) => [
          insertedAudit.length
            ? insertedAudit[0]
            : { ...statusAudit, saved: true },
          ...prev,
        ]);
      } catch (auditError) {
        console.error("Status audit save failed:", auditError);

        setAudit((prev) => [{ ...statusAudit, saved: false }, ...prev]);
      }

      return currentEmployee;
    },
    [rows, currentUserName, updateRows, rejectWhileShowingSaved],
  );

  /* ==========================================================
  HISTORY FOR EMPLOYEE
  ========================================================== */

  const historyFor = useCallback(
    (empId) => {
      return audit
        .filter((item) => String(item.empId) === String(empId))
        .sort((a, b) => {
          const aTime = new Date(a.at).getTime();
          const bTime = new Date(b.at).getTime();

          if (Number.isNaN(aTime) || Number.isNaN(bTime)) {
            return 0;
          }

          return bTime - aTime;
        });
    },
    [audit],
  );

  /* ==========================================================
  APPRAISAL HISTORY
  ========================================================== */

  const appraisalHistoryFor = useCallback((employee) => {
    if (!employee) {
      return [];
    }

    const possibleHistory =
      employee.history ||
      employee.appraisalHistory ||
      employee.appraisal_history ||
      employee.previousYears ||
      employee.previousYearHistory ||
      [];

    return Array.isArray(possibleHistory) ? possibleHistory : [];
  }, []);

  /* ==========================================================
  REFRESH EMPLOYEES
  ========================================================== */

  // An explicit refresh always reads from the server, never a shared copy.
  // Before any screen has loaded appraisal data there is nothing to refresh.
  const refreshEmployees = useCallback(async () => {
    if (!dataWantedRef.current) return;
    invalidateEmployeeRoster();
    invalidatePayrollCycleReads();
    await loadEmployees();
  }, [loadEmployees]);

  const createEmployees = useCallback(async (employees) => {
    const created = [];
    const failed = [];

    for (const fieldValues of employees) {
      const empId = String(fieldValues.empId || "").trim();

      try {
        if (!empId) {
          throw new Error("Missing EMP ID.");
        }

        // don't duplicate someone who exists in the DB but isn't in the sheet
        let alreadyExists = false;

        try {
          await fetchEmployeeByIdFromCatalyst(empId);
          alreadyExists = true;
        } catch {
          alreadyExists = false;
        }

        if (alreadyExists) {
          throw new Error(
            "Already exists in the database (inactive or not eligible) — not created.",
          );
        }

        const record = await createEmployeeInCatalyst({
          status: "Active",
          ...fieldValues,
        });

        const employee = mapCatalystEmployee(record, 0);

        updateRows((prev) => [...prev, employee]);

        setEmployeeCounts((prev) => ({
          ...prev,
          total: prev.total + 1,
          active: prev.active + 1,
        }));

        try {
          await savePreviousAppraisalChangesToCatalyst({ empId, fieldValues });
        } catch (historyError) {
          console.error("History save failed for new employee:", historyError);
        }

        const auditEntry = {
          id: nextId(),
          at: new Date().toISOString(),
          user: currentUserName,
          empId,
          employeeName: employee.name,
          field: "Employee",
          from: "",
          to: "Created",
          source: "Import",
          appraisalYear: APPRAISAL_YEAR,
          saved: false,
        };

        try {
          const inserted = await createAuditRecordsInCatalyst([auditEntry]);

          setAudit((prev) => [
            inserted.length ? inserted[0] : { ...auditEntry, saved: true },
            ...prev,
          ]);
        } catch {
          setAudit((prev) => [auditEntry, ...prev]);
        }

        created.push(empId);
      } catch (err) {
        failed.push({
          empId,
          message: err?.message || "Failed to create employee.",
        });
      }
    }

    return { created, failed };
  }, [currentUserName, updateRows]);

  /* ==========================================================
  CONTEXT VALUE
  ========================================================== */

  // Yellow "edited" cells = edited this session + everything already in this
  // cycle's audit trail, so they survive a refresh or a fresh login.
  const modified = useMemo(() => {
    const rowIdByEmp = new Map();
    rows.forEach((row) => {
      const emp = String(row.empId || "").trim();
      if (emp) rowIdByEmp.set(emp, row.id);
    });

    const keyByName = new Map();
    COLUMNS.forEach((column) => {
      if (!column.editable || column.computed) return;
      keyByName.set(String(column.key).trim().toLowerCase(), column.key);
      keyByName.set(String(labelOf(column.key)).trim().toLowerCase(), column.key);
    });

    // Audit entries saved before the column renames carry the old labels.
    [
      ["pb to be paid", "pbToBePaid"],
      ["rb to be paid", "rbToBePaid"],
      ["performance bonus (pb)", "allocatedPBAmount"],
      ["retention bonus (rb)", "newRB"],
    ].forEach(([name, key]) => keyByName.set(name, key));

    const fromAudit = {};
    (Array.isArray(audit) ? audit : []).forEach((entry) => {
      const rowId = rowIdByEmp.get(String(entry?.empId || "").trim());
      const key = keyByName.get(String(entry?.field || "").trim().toLowerCase());
      if (rowId !== undefined && key) fromAudit[`${rowId}:${key}`] = true;
    });

    return { ...fromAudit, ...modifiedLive };
  }, [audit, rows, modifiedLive]);

  // Every screen reads the rows already narrowed to the selected location
  // (Appraisal Sheet, Detail Screen, Bulk Edit, Dashboard, Budget screens,
  // Tech-ED / Comp Manager logins). The full list stays in rowsRef so saves,
  // imports and audit keep working on the complete data.
  const locationRows = useMemo(
    () => filterByLocation(rows, effectiveLocation),
    [rows, effectiveLocation],
  );

  const value = useMemo(
    () => ({
      rows: locationRows,
      allRows: rows,
      selectedLocation: effectiveLocation,
      cycleId: APPRAISAL_CYCLE_ID,
      cycleType: APPRAISAL_CYCLE_TYPE,
      cycleStatus,
      readOnlyCycle,
      audit,
      modified,
      loading,
      showingSaved,
      error,
      saveError,
      clearSaveError,
      employeeCounts,
      updateCell,
      updateLinkedCells,
      bulkUpdate,
      updateEmployeeStatus,
      historyFor,
      appraisalHistoryFor,
      refreshEmployees,
      refreshAuditHistory,
      fetchBulkHistory,
      requestData,
      fetchImportHistory,
      undoImportBatch,
      getImportScope,
    }),
    [
      locationRows,
      rows,
      effectiveLocation,
      APPRAISAL_CYCLE_ID,
      APPRAISAL_CYCLE_TYPE,
      cycleStatus,
      readOnlyCycle,
      audit,
      modified,
      loading,
      showingSaved,
      error,
      saveError,
      clearSaveError,
      employeeCounts,
      updateCell,
      updateLinkedCells,
      bulkUpdate,
      updateEmployeeStatus,
      historyFor,
      appraisalHistoryFor,
      refreshEmployees,
      refreshAuditHistory,
      fetchBulkHistory,
      requestData,
      fetchImportHistory,
      undoImportBatch,
      getImportScope,
    ],
  );

  return _jsx(AppraisalContext.Provider, {
    value,
    children,
  });
}

/* ============================================================
HOOK
============================================================ */

// Reading appraisal data starts the provider's load (once).
export function useAppraisal() {
  const ctx = useContext(AppraisalContext);
  const requestData = ctx?.requestData;

  useEffect(() => {
    if (requestData) requestData();
  }, [requestData]);

  if (!ctx) {
    throw new Error("useAppraisal must be used inside AppraisalProvider");
  }

  return ctx;
}

// For screens that only refresh appraisal data after their own saves:
// returns refreshEmployees without starting a load.
export function useAppraisalRefresh() {
  const ctx = useContext(AppraisalContext);

  if (!ctx) {
    throw new Error("useAppraisalRefresh must be used inside AppraisalProvider");
  }

  return { refreshEmployees: ctx.refreshEmployees };
}