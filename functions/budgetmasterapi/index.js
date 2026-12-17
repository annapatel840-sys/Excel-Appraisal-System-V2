// "use strict";

// const zlib = require("zlib");
// const catalyst = require("zcatalyst-sdk-node");
// const access = require("./accessCore");

// // These IDs are the Data Store table IDs from Catalyst Console → Data Store.
// const TABLES = {
//   master: "74008000000034565", // Budget_Master
//   distribution: "74008000000033809", // Budget_Distribution
//   comp: "74008000000023149", // Budget_Distribution_Comp
//   payroll: "74008000000035326", // Payroll_Data
//   cycles: "74008000000034190", // Appraisal_Cycle_Master
//   eligibility: "74008000000057046", // Eligibility_List
//   locations: "74008000000022481", // Location_Master
// };

// // CORS headers come from Catalyst (Authorized Domains); setting them here too
// // gives the browser two Access-Control-Allow-Origin values and it rejects the response.
// function sendJson(res, status, body) {
//   res.writeHead(status, { "Content-Type": "application/json" });
//   res.end(JSON.stringify(body));
// }

// // The budget GET carries the ~3,000-row employee roster (~2.6 MB of JSON).
// // Gzip it when the caller asks (gz=1) and the browser accepts gzip, the same
// // way employeesapi and payrollcycleapi do; level 1 takes tens of milliseconds.
// const GZIP_MIN_BYTES = 32 * 1024;
// function sendJsonCompressed(req, res, status, body) {
//   let wantsGzip = false;
//   try {
//     wantsGzip =
//       new URL(String(req.url || "/"), "http://local").searchParams.get("gz") ===
//         "1" &&
//       /\bgzip\b/i.test(
//         String((req.headers && req.headers["accept-encoding"]) || ""),
//       );
//   } catch (_) {}
//   const text = JSON.stringify(body);
//   if (wantsGzip && Buffer.byteLength(text) >= GZIP_MIN_BYTES) {
//     res.writeHead(status, {
//       "Content-Type": "application/json; charset=utf-8",
//       "Content-Encoding": "gzip",
//       Vary: "Accept-Encoding",
//     });
//     return res.end(zlib.gzipSync(text, { level: 1 }));
//   }
//   res.writeHead(status, { "Content-Type": "application/json" });
//   return res.end(text);
// }

// function value(row, key) {
//   return row && row[key] !== undefined && row[key] !== null ? row[key] : "";
// }

// // Catalyst lookup columns may be returned as a scalar ROWID or an object.
// // Normalize both forms before mapping the parent/child budget relationship.
// function referenceText(raw) {
//   if (raw === null || raw === undefined) return "";
//   if (typeof raw !== "object") return String(raw).trim();
//   for (const key of [
//     "emp_id",
//     "employee_id",
//     "ROWID",
//     "rowid",
//     "id",
//     "value",
//     "display_value",
//     "displayValue",
//     "name",
//     "assignment",
//   ]) {
//     const resolved = raw[key];
//     if (resolved !== null && resolved !== undefined && String(resolved).trim())
//       return referenceText(resolved);
//   }
//   return "";
// }

// // Original Count must come only from a dedicated snapshot field. Generic
// // headcount is mutable in legacy deployments and therefore cannot be treated
// // as an original baseline. If the schema has neither snapshot field, return
// // blank so the API can report the missing persistence capability rather than
// // displaying a count that changes with the live team.
// function originalHeadcountValue(row) {
//   const keys = Object.keys(row || {});
//   const keyFor = (name) => keys.find((key) => key.toLowerCase() === name);
//   for (const name of ["original_headcount", "allocation_headcount"]) {
//     const key = keyFor(name);
//     if (key && row[key] !== "" && row[key] !== null && row[key] !== undefined) {
//       return row[key];
//     }
//   }
//   return "";
// }

// function n(v) {
//   if (typeof v === "number") return Number.isFinite(v) ? v : 0;
//   if (v === null || v === undefined || v === "") return 0;
//   // Catalyst imports can return Indian-grouped values such as "12,34,567.50".
//   // Number("12,34,567.50") is NaN, which previously silently became zero.
//   let text = String(v).trim();
//   const negative = /^\(.*\)$/.test(text);
//   // "1.25 L" / "1.25 Lakh" = 1,25,000; "2 Cr" / "2 Crore" = 2,00,00,000.
//   const unit = text.match(/(lakhs?|lacs?|l|crores?|cr)\.?\s*\)?$/i);
//   const scale = !unit ? 1 : /^c/i.test(unit[1]) ? 1e7 : 1e5;
//   if (unit) text = text.slice(0, unit.index);
//   text = text
//     .replace(/[₹,\s]/g, "")
//     .replace(/^(?:INR|Rs\.?)/i, "")
//     .replace(/[^0-9.+-]/g, "");
//   const parsed = Number(text) * scale;
//   if (!Number.isFinite(parsed)) return 0;
//   return negative ? -Math.abs(parsed) : parsed;
// }

// function idOf(row) {
//   return String(value(row, "ROWID") || value(row, "rowid") || "");
// }

// function mapMaster(row) {
//   const calculated = n(value(row, "calculated_budget"));
//   const applied = n(value(row, "applied_budget"));
//   const utilized = n(
//     firstNonZeroValue(row, [
//       "budget_utilized",
//       "total_utilization",
//       "utilized_amount",
//       "utilized",
//     ]),
//   );
//   return {
//     // Catalyst system columns, so every screen can show "Last updated".
//     updated_at: String(
//       value(row, "MODIFIEDTIME") || value(row, "CREATEDTIME") || "",
//     ),
//     created_at: String(value(row, "CREATEDTIME") || ""),
//     id: idOf(row),
//     appraisal_cycle_id: cycleReference(value(row, "appraisal_cycle_id")),
//     budget_percentage: n(value(row, "budget_percentage")),
//     budget_percentage_is_set:
//       value(row, "budget_percentage") !== "" &&
//       value(row, "budget_percentage") !== null &&
//       value(row, "budget_percentage") !== undefined,
//     org_budget_base: n(value(row, "org_budget_base")),
//     original_budget_base: n(
//       value(row, "original_budget_base") || value(row, "original_base"),
//     ),
//     current_budget_base: n(
//       value(row, "current_budget_base") || value(row, "current_base"),
//     ),
//     // Original Count is read only from its dedicated immutable snapshot column.
//     original_headcount: originalHeadcountValue(row),
//     original_headcount_is_persisted: originalHeadcountValue(row) !== "",
//     headcount: firstValue(row, ["headcount"]),
//     current_headcount: firstValue(row, ["current_headcount"]),
//     budget_utilized: utilized,
//     calculated_budget: calculated,
//     applied_budget: applied,
//     budget_remaining: applied - utilized,
//     utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,

//     // Compatibility aliases for existing budget screens. These fields are
//     // not stored in Budget_Master; they are derived or kept in browser state.
//     budget_amount: calculated,
//     additional_budget: 0,
//     updated_budget: applied,
//     status: "Active",
//     tech_ed_id: "",
//   };
// }

// function mapDistribution(row) {
//   const calculated = n(
//     firstNonZeroValue(row, ["calculated_budget", "claculated_budget"]),
//   );
//   const dedicatedOriginalCount = originalHeadcountValue(row);
//   const applied = n(value(row, "applied_budget"));
//   const utilized = n(
//     firstNonZeroValue(row, [
//       "total_utilization",
//       "budget_utilized",
//       "utilized_amount",
//       "utilized",
//     ]),
//   );
//   return {
//     // Catalyst system columns, so every screen can show "Last updated".
//     updated_at: String(
//       value(row, "MODIFIEDTIME") || value(row, "CREATEDTIME") || "",
//     ),
//     created_at: String(value(row, "CREATEDTIME") || ""),
//     id: idOf(row),
//     appraisal_cycle_id: cycleReference(value(row, "appraisal_cycle_id")),
//     // Preserve Catalyst lookup references as their actual ROWID/display value.
//     // String(object) becomes "[object Object]", which breaks Tech-Ed ownership
//     // filtering and hides the parent's own allocation from the signed-in user.
//     // Normalize the Tech-Ed owner from whichever legacy/current column is
//     // populated. Some existing Budget_Distribution rows store the owner under
//     // tech_ed_id / tech_ed / appraiser_tech_ed rather than appraiser_tech_ed_id.
//     // Budget_Distribution's actual Tech-Ed lookup column is appraiser_tech_ed.
//     // Keep it canonical; the *_id and tech_ed names are compatibility aliases.
//     appraiser_tech_ed: referenceText(value(row, "appraiser_tech_ed")),
//     appraiser_tech_ed_id: referenceText(
//       readField(row, [
//         "appraiser_tech_ed",
//         "appraiser_tech_ed_id",
//         "tech_ed_id",
//         "tech_ed",
//       ]),
//     ),
//     tech_ed_id: referenceText(
//       readField(row, [
//         "appraiser_tech_ed",
//         "tech_ed_id",
//         "appraiser_tech_ed_id",
//       ]),
//     ),
//     tech_ed: referenceText(readField(row, ["appraiser_tech_ed", "tech_ed"])),
//     percentage:
//       value(row, "percentage") === "" ||
//       value(row, "percentage") === null ||
//       value(row, "percentage") === undefined
//         ? null
//         : n(value(row, "percentage")),
//     percentage_is_set:
//       value(row, "percentage") !== "" &&
//       value(row, "percentage") !== null &&
//       value(row, "percentage") !== undefined,
//     budget_base: n(value(row, "budget_base")),
//     original_budget_base: n(value(row, "original_budget_base")),
//     original_base: n(value(row, "original_base")),
//     current_budget_base: n(value(row, "current_budget_base")),
//     current_base: n(value(row, "current_base")),
//     original_headcount: dedicatedOriginalCount,
//     original_headcount_is_persisted: dedicatedOriginalCount !== "",
//     current_headcount: firstValue(row, ["current_headcount"]),
//     headcount: firstValue(row, ["headcount"]),
//     calculated_budget: calculated,
//     total_utilization: utilized,
//     applied_budget: applied,
//     utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,
//   };
// }

// function mapComp(row) {
//   const applied = n(value(row, "applied_budget"));
//   const utilized = n(
//     firstNonZeroValue(row, [
//       "total_utilization",
//       "budget_utilized",
//       "utilized_amount",
//       "utilized",
//     ]),
//   );
//   return {
//     // Catalyst system columns, so every screen can show "Last updated".
//     updated_at: String(
//       value(row, "MODIFIEDTIME") || value(row, "CREATEDTIME") || "",
//     ),
//     created_at: String(value(row, "CREATEDTIME") || ""),
//     id: idOf(row),
//     comp_manager: referenceText(value(row, "comp_manager")),
//     percentage: n(value(row, "percentage")),
//     percentage_is_set:
//       value(row, "percentage") !== "" &&
//       value(row, "percentage") !== null &&
//       value(row, "percentage") !== undefined,
//     budget_base: n(value(row, "budget_base")),
//     calculated_budget: n(
//       firstNonZeroValue(row, ["calculated_budget", "claculated_budget"]),
//     ),
//     calculated_budget_is_set:
//       (value(row, "calculated_budget") !== "" &&
//         value(row, "calculated_budget") !== null &&
//         value(row, "calculated_budget") !== undefined) ||
//       (value(row, "claculated_budget") !== "" &&
//         value(row, "claculated_budget") !== null &&
//         value(row, "claculated_budget") !== undefined),
//     total_utilization: utilized,
//     applied_budget: applied,
//     budget_distribution_id: referenceText(value(row, "budget_distribution_id")),
//     appraisal_cycle_id: cycleReference(value(row, "appraisal_cycle_id")),
//     original_budget_base: n(
//       value(row, "original_budget_base") || value(row, "original_base"),
//     ),
//     current_budget_base: n(
//       value(row, "current_budget_base") || value(row, "current_base"),
//     ),
//     original_headcount: originalHeadcountValue(row),
//     original_headcount_is_persisted: originalHeadcountValue(row) !== "",
//     headcount: firstValue(row, ["headcount"]),
//     current_headcount: firstValue(row, ["current_headcount"]),
//     utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,
//   };
// }

// function getUserField(user, key) {
//   if (user && user[key] !== undefined && user[key] !== null)
//     return String(user[key]).trim();
//   return "";
// }

// function getUserRole(user) {
//   let role = "";
//   if (user && user.role_details) role = user.role_details.role_name || "";
//   if (!role && user) role = user.role_name || "";
//   if (!role && user) role = user.role || "";
//   return String(role).trim().toLowerCase();
// }

// function isHR(user) {
//   const role = getUserRole(user);
//   return role === "hr" || role.indexOf("hr") !== -1;
// }

// function getUserValues(user) {
//   const values = [];
//   ["user_id", "email", "email_id", "display_name", "name"].forEach((key) => {
//     const v = getUserField(user, key).toLowerCase();
//     if (v) values.push(v);
//   });
//   const full = (
//     getUserField(user, "first_name") +
//     " " +
//     getUserField(user, "last_name")
//   )
//     .trim()
//     .toLowerCase();
//   if (full) values.push(full);
//   return values;
// }

// function matchesOwner(owner, a) {
//   const text = referenceText(owner).trim().toLowerCase().replace(/\s+/g, " ");
//   if (!text || !a || !a.user) return false;

//   // Catalyst session payloads differ by login provider/version: some expose
//   // empId, others emp_id / employee_id / ROWID. Include all stable aliases so
//   // an allocation saved against the Employee_Master ID is visible to its owner.
//   const userValues = [
//     ...getUserValues(a.user),
//     a.user.empId,
//     a.user.emp_id,
//     a.user.employeeId,
//     a.user.employee_id,
//     a.user.row_id,
//     a.user.ROWID,
//     a.user.id,
//   ]
//     .map((value) =>
//       referenceText(value).trim().toLowerCase().replace(/\s+/g, " "),
//     )
//     .filter(Boolean);

//   // Appraiser values use "Employee ID - Full Name". Employee IDs may
//   // themselves contain hyphens (e.g. WIS-1234), so split only on the
//   // spaced separator, never on a hyphen inside the ID.
//   const parts = text.split(/\s+-\s+/);
//   const ownerId = parts.length > 1 ? parts[0].trim() : text;
//   const ownerName = parts.length > 1 ? parts.slice(1).join(" - ").trim() : "";
//   return userValues.some(
//     (value) =>
//       value === text || value === ownerId || (ownerName && value === ownerName),
//   );
// }

// async function checkAccess(req) {
//   const userApp = catalyst.initialize(req);
//   const adminApp = catalyst.initialize(req, { scope: "admin" });
//   try {
//     const params = req.queryParams || req.query || {};
//     const urlParams = new URL(String(req.url || "/"), "http://local")
//       .searchParams;
//     const body = req.body && typeof req.body === "object" ? req.body : {};
//     const context = {
//       location:
//         params.location || urlParams.get("location") || body.location || "",
//       cycleId:
//         body.cycle_id ||
//         body.appraisal_cycle_id ||
//         body.cycleId ||
//         params.cycleId ||
//         params.cycle_id ||
//         urlParams.get("cycleId") ||
//         urlParams.get("cycle_id") ||
//         "",
//     };
//     return await access.check(userApp, adminApp, context);
//   } catch (error) {
//     if (access.isEnforced()) throw error;
//     console.log("ACCESS dry-run: access check failed:", error && error.message);
//     return { dryRun: true, enforced: false, denied: error };
//   }
// }

// function requireBudgetScreen(a, level) {
//   access.guard(a, function () {
//     const keys = ["budgetAllocation", "budgetDistribution"];
//     let ok = false;
//     keys.some((key) => {
//       try {
//         access.requireScreen(a, key, level);
//         ok = true;
//         return true;
//       } catch (error) {
//         if (error instanceof access.HttpError) return false;
//         throw error;
//       }
//     });
//     if (!ok)
//       throw new access.HttpError(
//         403,
//         "You do not have access to this budget screen.",
//       );
//   });
// }

// // Catalyst answers 429 "Concurrency limit reached" when too many Data Store
// // calls run at once; wait briefly and retry instead of failing the screen.
// async function whenNotBusy(fn) {
//   for (let attempt = 0; ; attempt += 1) {
//     try {
//       return await fn();
//     } catch (error) {
//       const busy =
//         error &&
//         (error.statusCode === 429 || error.code === "TOO_MANY_REQUESTS");
//       if (!busy || attempt >= 3) throw error;
//       await new Promise((resolve) =>
//         setTimeout(resolve, 250 * (attempt + 1) + Math.random() * 250),
//       );
//     }
//   }
// }

// // Budget_Distribution_Comp rows of one Comp Manager under one Tech-Ed
// // allocation: keeps the oldest (lowest ROWID), deletes the rest, returns the
// // kept row's id (fallbackId if the re-read fails).
// async function keepOneCompRow(app, compTable, parentId, compName, fallbackId) {
//   let rows;
//   try {
//     rows = (await getAllRows(app, "Budget_Distribution_Comp")).filter(
//       (row) =>
//         String(value(row, "budget_distribution_id")) === String(parentId) &&
//         ownerKey(value(row, "comp_manager")) === ownerKey(compName),
//     );
//   } catch (error) {
//     console.warn(
//       "Could not re-check Comp Manager budget rows:",
//       error?.message || error,
//     );
//     return fallbackId;
//   }
//   if (!rows.length) return fallbackId;
//   rows.sort((a, b) => (BigInt(idOf(a)) < BigInt(idOf(b)) ? -1 : 1));
//   const keep = idOf(rows[0]);
//   for (const extra of rows.slice(1)) {
//     try {
//       await compTable.deleteRow(idOf(extra));
//     } catch (error) {
//       // Another request removing the same duplicate is fine.
//       console.warn(
//         "Could not remove duplicate Comp Manager budget row " +
//           idOf(extra) +
//           ":",
//         error?.message || error,
//       );
//     }
//   }
//   return keep;
// }

// async function getAllRows(app, tableName) {
//   const rows = [];
//   const zcql = app.zcql();
//   let last = "0";

//   // Budget tables are small today, but keep the read paged so this remains safe
//   // when the cycle history grows. ZCQL avoids the Data Store getPagedRows
//   // request hanging on this Advanced I/O endpoint.
//   for (let guard = 0; guard < 10000; guard += 1) {
//     const query =
//       "SELECT * FROM " +
//       tableName +
//       " WHERE ROWID > " +
//       last +
//       " ORDER BY ROWID ASC LIMIT 300";
//     const result = await whenNotBusy(() => zcql.executeZCQLQuery(query));
//     const page = (result || []).map(
//       (item) => (item && (item[tableName] || Object.values(item)[0])) || {},
//     );

//     rows.push(...page);

//     if (page.length < 300) break;

//     let max = last;
//     for (const row of page) {
//       const id = String(row.ROWID || "");
//       try {
//         if (BigInt(id) > BigInt(max)) max = id;
//       } catch (_) {}
//     }
//     if (max === last) break;
//     last = max;
//   }

//   return rows;
// }

// function parseJson(text) {
//   if (!String(text || "").trim()) return {};
//   try {
//     return JSON.parse(text);
//   } catch (_) {
//     return {};
//   }
// }

// function parseBody(req) {
//   if (req.body && typeof req.body === "object")
//     return Promise.resolve(req.body);
//   if (typeof req.body === "string") return Promise.resolve(parseJson(req.body));
//   if (typeof req.on !== "function" || req.readableEnded)
//     return Promise.resolve({});
//   return new Promise((resolve, reject) => {
//     let text = "";
//     req.on("data", (chunk) => {
//       text += chunk.toString();
//     });
//     req.on("end", () => resolve(parseJson(text)));
//     req.on("error", reject);
//   });
// }

// function sendAccessError(res, error) {
//   return sendJson(res, error.status || 403, {
//     success: false,
//     message: error.message,
//     enforced: true,
//   });
// }

// async function readBundle(app) {
//   // Catalyst COMPONENT concurrency is shared across datastore scans. Read these
//   // paged tables sequentially instead of starting three scans at once.
//   const masterRows = await getAllRows(app, "Budget_Master");
//   const distributionRows = await getAllRows(app, "Budget_Distribution");
//   const compRows = await getAllRows(app, "Budget_Distribution_Comp");

//   const byRowId = (rows) =>
//     new Map(rows.map((row) => [idOf(row), row]).filter(([id]) => id));
//   return {
//     master: masterRows.map(mapMaster),
//     techEd: distributionRows.map(mapDistribution),
//     compManager: compRows.map(mapComp),
//     // Stored rows as read, so the recalculation can skip writes that would
//     // not change anything (see skipUnchangedWrites).
//     raw: {
//       master: byRowId(masterRows),
//       distribution: byRowId(distributionRows),
//       comp: byRowId(compRows),
//     },
//   };
// }

// // Shared, short-lived snapshot of the source tables used by Budget Master.
// // Access is still checked on every request and filterOwn() still runs for the
// // current user. A write request invalidates this cache before it can read or
// // change any budget values.
// const BUDGET_READ_CACHE_MS = 15000;
// let budgetReadCache = null;
// let budgetReadLoading = null;
// let budgetReadCacheVersion = 0;

// function invalidateBudgetReadCache() {
//   budgetReadCacheVersion += 1;
//   budgetReadCache = null;
//   budgetReadLoading = null;
// }

// function cloneBudgetBundle(bundle) {
//   const cloneRows = (rows) => (rows || []).map((row) => ({ ...row }));
//   const cloneMap = (map) =>
//     new Map(Array.from(map || [], ([key, row]) => [key, { ...row }]));
//   return {
//     master: cloneRows(bundle.master),
//     techEd: cloneRows(bundle.techEd),
//     compManager: cloneRows(bundle.compManager),
//     raw: {
//       master: cloneMap(bundle.raw?.master),
//       distribution: cloneMap(bundle.raw?.distribution),
//       comp: cloneMap(bundle.raw?.comp),
//     },
//   };
// }

// async function readBudgetSourceSnapshot(app) {
//   if (
//     budgetReadCache &&
//     Date.now() - budgetReadCache.at < BUDGET_READ_CACHE_MS
//   ) {
//     return budgetReadCache.snapshot;
//   }
//   if (budgetReadLoading) return budgetReadLoading;
//   const cacheVersion = budgetReadCacheVersion;
//   budgetReadLoading = (async () => {
//     const rawBundle = await readBundle(app);
//     const sourceRows = {};
//     const readSource = async (key, tableName, optional) => {
//       const read = getAllRows(app, tableName);
//       sourceRows[key] = await (optional ? read.catch(() => []) : read);
//     };
//     await Promise.all([
//       readSource("appraisalRows", "Appraisal_Sheet", false),
//       readSource("payrollRows", "Payroll_Data", false),
//     ]);
//     await Promise.all([
//       readSource("masterEmployeeRows", "Employee_Master", true),
//       readSource("eligibilityRows", "Eligibility_List", true),
//     ]);
//     await readSource("cycleRows", "Appraisal_Cycle_Master", false);
//     await readSource("locationRows", "Location_Master", true);
//     const snapshot = { rawBundle, sourceRows };
//     if (cacheVersion === budgetReadCacheVersion) {
//       budgetReadCache = { at: Date.now(), snapshot };
//     }
//     return snapshot;
//   })();
//   try {
//     return await budgetReadLoading;
//   } finally {
//     budgetReadLoading = null;
//   }
// }

// // Budget GET recalculates on every load. Writing back values that are already
// // stored costs one Data Store round trip per row; skip those updates.
// function sameStoredValue(stored, next) {
//   if (stored === next) return true;
//   const blank = (value) =>
//     value === null || value === undefined || String(value).trim() === "";
//   if (blank(stored) && blank(next)) return true;
//   if (blank(stored) || blank(next)) return false;
//   const a = Number(stored);
//   const b = Number(next);
//   if (Number.isFinite(a) && Number.isFinite(b)) {
//     return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
//   }
//   return String(stored).trim() === String(next).trim();
// }

// // Per-request write counters, returned with the GET response timing so a slow
// // budget load can be traced without the function logs.
// const WRITE_STATS = { written: 0, skipped: 0, ms: 0, fields: {} };

// // The Data Store garbles a decimal amount of 1 crore or more that has a
// // fractional part: 29415758.4 is stored as 2.9415, 17078436.27 as 1.7078
// // (whole numbers such as 29166568 are stored correctly). That corrupted the
// // saved budgets (e.g. an Original Budget of 1.86 shown as "2") and, because
// // the stored value never matched the recalculated one, made every budget GET
// // re-save ~23 rows. Budgets are shown in whole rupees, so round such amounts
// // to whole rupees before they are written.
// const DATASTORE_SAFE_DECIMAL_LIMIT = 1e7;
// function storableRow(row) {
//   if (!row || typeof row !== "object") return row;
//   let copy = null;
//   for (const key of Object.keys(row)) {
//     const v = row[key];
//     if (
//       typeof v === "number" &&
//       Number.isFinite(v) &&
//       !Number.isInteger(v) &&
//       Math.abs(v) >= DATASTORE_SAFE_DECIMAL_LIMIT
//     ) {
//       if (!copy) copy = { ...row };
//       copy[key] = Math.round(v);
//     }
//   }
//   return copy || row;
// }

// function skipUnchangedWrites(table, rawById) {
//   if (!rawById) return table;
//   return new Proxy(table, {
//     get(target, prop) {
//       if (prop === "insertRow") {
//         return (row) => target.insertRow(storableRow(row));
//       }
//       if (prop !== "updateRow") {
//         const member = target[prop];
//         return typeof member === "function" ? member.bind(target) : member;
//       }
//       return async (requested) => {
//         const update = storableRow(requested);
//         const raw = rawById.get(String((update && update.ROWID) || ""));
//         const unchanged =
//           raw &&
//           Object.keys(update).every(
//             (key) =>
//               key === "ROWID" ||
//               (Object.prototype.hasOwnProperty.call(raw, key) &&
//                 sameStoredValue(raw[key], update[key])),
//           );
//         if (unchanged) {
//           WRITE_STATS.skipped += 1;
//           return { ...raw };
//         }
//         // Field names only (never values): this goes back to every budget viewer.
//         Object.keys(update).forEach((key) => {
//           if (
//             key !== "ROWID" &&
//             !(
//               raw &&
//               Object.prototype.hasOwnProperty.call(raw, key) &&
//               sameStoredValue(raw[key], update[key])
//             )
//           ) {
//             WRITE_STATS.fields[key] = (WRITE_STATS.fields[key] || 0) + 1;
//           }
//         });
//         const writeStartedAt = Date.now();
//         const saved = await target.updateRow(update);
//         WRITE_STATS.written += 1;
//         WRITE_STATS.ms += Date.now() - writeStartedAt;
//         if (raw) Object.assign(raw, update);
//         return saved;
//       };
//     },
//   });
// }

// function normalizedIdentity(raw) {
//   if (raw === null || raw === undefined) return "";
//   if (typeof raw === "object") {
//     for (const key of [
//       "emp_id",
//       "employee_id",
//       "ROWID",
//       "rowid",
//       "id",
//       "value",
//       "name",
//     ]) {
//       if (raw[key] !== undefined && raw[key] !== null) {
//         const found = normalizedIdentity(raw[key]);
//         if (found) return found;
//       }
//     }
//     return "";
//   }
//   return String(raw)
//     .trim()
//     .split(/\s+-\s+/)[0]
//     .trim()
//     .toLowerCase();
// }

// function cycleNameOf(cycle) {
//   return String(
//     firstValue(cycle, [
//       "cycle_name",
//       "cycleName",
//       "name",
//       "appraisal_year",
//       "appraisalYear",
//     ]) || "",
//   ).trim();
// }

// function cycleIdOf(cycle) {
//   return String(firstValue(cycle, ["ROWID", "rowid", "id", "ID"]) || "").trim();
// }

// function isHistoricalCycle(cycle) {
//   const status = String(
//     firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
//   )
//     .trim()
//     .toLowerCase();
//   const archivedValue = firstValue(cycle, [
//     "archived",
//     "is_archived",
//     "isArchived",
//   ]);
//   const archived = [true, 1, "true", "1", "yes", "archived"].includes(
//     typeof archivedValue === "string"
//       ? archivedValue.trim().toLowerCase()
//       : archivedValue,
//   );
//   // Closed is not history. Only an explicitly archived cycle may supply
//   // prior payroll, appraisal, or budget history to a newer location cycle.
//   return archived || status === "archived";
// }

// function isReusableSharedSourceCycle(cycle) {
//   return isHistoricalCycle(cycle);
// }

// function cycleRank(cycle) {
//   const dateValue = firstValue(cycle, [
//     "start_date",
//     "startDate",
//     "effective_date",
//     "effectiveDate",
//   ]);
//   if (dateValue) {
//     const timestamp = Date.parse(String(dateValue));
//     if (Number.isFinite(timestamp)) return timestamp;
//   }
//   const name = cycleNameOf(cycle);
//   const monthYear = name.match(
//     /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s,]*(\d{2,4})\b/i,
//   );
//   if (monthYear) {
//     const month = [
//       "jan",
//       "feb",
//       "mar",
//       "apr",
//       "may",
//       "jun",
//       "jul",
//       "aug",
//       "sep",
//       "oct",
//       "nov",
//       "dec",
//     ].indexOf(monthYear[1].slice(0, 3).toLowerCase());
//     let year = Number(monthYear[2]);
//     if (year < 100) year += 2000;
//     return new Date(year, month, 1).getTime();
//   }
//   const yearMatch = name.match(/(?:19|20)\d{2}/);
//   return yearMatch ? new Date(Number(yearMatch[0]), 0, 1).getTime() : 0;
// }

// function cycleYearOf(cycle) {
//   const name = cycleNameOf(cycle);
//   const year = name.match(/(?:19|20)\d{2}/);
//   if (year) return year[0];
//   const shortYear = name.match(
//     /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s]*(\d{2})/i,
//   );
//   return shortYear ? "20" + shortYear[1] : "";
// }

// // Is `candidate` a PREVIOUS cycle of `current`? Normally: its start date ranks
// // before the current cycle's. An Exceptional cycle runs after the Annual cycle
// // of its own year, but its own start date can be earlier than that Annual
// // cycle's, so a date comparison alone skips the just-archived Annual cycle and
// // falls back to an older one. For Exceptional, an Annual cycle of the same or
// // an earlier year (other than the cycle itself) is a previous cycle. This is
// // the same rule employeesapi uses for the Appraisal Sheet, so Org Budget Base
// // equals the sheet's Previous Total Rewards total.
// function isPreviousCycleOf(candidate, current) {
//   if (!candidate || !current) return false;
//   const candidateRank = cycleRank(candidate);
//   const currentRank = cycleRank(current);
//   if (candidateRank > 0 && currentRank > 0 && candidateRank < currentRank)
//     return true;
//   if (!/\bexceptional\b/i.test(cycleNameOf(current))) return false;
//   const candidateId = cycleIdOf(candidate);
//   const currentId = cycleIdOf(current);
//   if (candidateId && currentId && candidateId === currentId) return false;
//   if (
//     cycleNameOf(candidate).toLowerCase() === cycleNameOf(current).toLowerCase()
//   )
//     return false;
//   const candidateYear = Number(cycleYearOf(candidate));
//   const currentYear = Number(cycleYearOf(current));
//   return (
//     /\bannual\b/i.test(cycleNameOf(candidate)) &&
//     !/new[\s_-]*joiners?/i.test(cycleNameOf(candidate)) &&
//     candidateYear > 0 &&
//     currentYear > 0 &&
//     candidateYear <= currentYear
//   );
// }

// function cycleReference(raw) {
//   if (raw === null || raw === undefined) return "";
//   if (typeof raw === "object") {
//     return String(
//       raw.ROWID ??
//         raw.rowid ??
//         raw.id ??
//         raw.ID ??
//         raw.value ??
//         raw.appraisal_cycle_name ??
//         raw.cycle_name ??
//         "",
//     ).trim();
//   }
//   return String(raw).trim();
// }

// function currentCtc(row) {
//   const stored = firstValue(row, [
//     "total_ctc_with_rewards",
//     "total_CTC_with_rewards",
//     "total_ctc",
//     "new_ctc",
//     "newCTC",
//     "totalCTCWithRewards",
//     "total_ctc_with_rewards_current",
//   ]);
//   if (stored !== "" && stored !== null && stored !== undefined) {
//     const parsed = Number(String(stored).replace(/[₹,\s]/g, ""));
//     if (Number.isFinite(parsed)) return parsed;
//   }
//   // Match employeesapi: if the stored total is blank/invalid, reconstruct from
//   // current Appraisal Sheet components rather than treating invalid text as 0.
//   // The current Appraisal Sheet computes Total CTC with Rewards as next-year
//   // base salary plus total bonus: (current base + hike) + (allocated PB + new PB + new RB).
//   const base = n(
//     firstValue(row, [
//       "current_annual_base_pay",
//       "currentAnnualBasePay",
//       "current_base_pay",
//       "base_pay",
//     ]),
//   );
//   const hike = n(
//     firstValue(row, ["hike_amount", "hikeAmount", "current_hike_amount"]),
//   );
//   const storedTotalPb = firstValue(row, ["total_pb", "totalPB"]);
//   const pb =
//     storedTotalPb !== "" &&
//     storedTotalPb !== null &&
//     storedTotalPb !== undefined
//       ? n(storedTotalPb)
//       : n(
//           firstValue(row, [
//             "allocated_pb_amount",
//             "allocatedPBAmount",
//             "target_pb_allocated_for_may",
//             "targetPBAllocatedForMay",
//           ]),
//         ) +
//         n(
//           firstValue(row, [
//             "new_pb_to_be_offered",
//             "newPBToBeOffered",
//             "current_performance_bonus",
//           ]),
//         );
//   const retention = n(
//     firstValue(row, ["new_rb", "newRB", "current_retention_bonus"]),
//   );
//   return base + hike + pb + retention;
// }

// function previousCtc(record) {
//   const raw = firstValue(record, [
//     "total_ctc_with_rewards",
//     "total_CTC_with_rewards",
//     "totalCTCWithRewards",
//     "total_ctc",
//     "new_ctc",
//     "newCTC",
//   ]);
//   if (raw !== "" && raw !== null && raw !== undefined) {
//     const parsed = Number(String(raw).replace(/[₹,\s]/g, ""));
//     // employeesapi ignores a payroll row with a non-numeric stored total too.
//     if (Number.isFinite(parsed)) return parsed;
//     return null;
//   }

//   // Payroll rows may not persist the computed total column. Recreate the same
//   // Total CTC with Rewards formula from that historical row's own values.
//   const componentFields = [
//     "current_annual_base_pay",
//     "currentAnnualBasePay",
//     "current_base_pay",
//     "base_pay",
//     "basePay",
//     "hike_amount",
//     "hikeAmount",
//     "current_hike_amount",
//     "allocated_pb_amount",
//     "allocatedPBAmount",
//     "allocated_pb",
//     "target_pb_allocated_for_may",
//     "new_pb_to_be_offered",
//     "newPBToBeOffered",
//     "performance_bonus",
//     "total_pb",
//     "new_rb",
//     "newRB",
//     "retention_bonus",
//   ];
//   const hasComponents = componentFields.some((name) => {
//     const rawValue = firstValue(record, [name]);
//     return rawValue !== "" && rawValue !== null && rawValue !== undefined;
//   });
//   if (!hasComponents) return null;
//   const base = n(
//     firstValue(record, [
//       "current_annual_base_pay",
//       "currentAnnualBasePay",
//       "current_base_pay",
//       "base_pay",
//       "basePay",
//     ]),
//   );
//   const hike = n(
//     firstValue(record, ["hike_amount", "hikeAmount", "current_hike_amount"]),
//   );
//   const storedTotalPb = firstValue(record, ["total_pb", "totalPB"]);
//   const pb =
//     storedTotalPb !== "" &&
//     storedTotalPb !== null &&
//     storedTotalPb !== undefined
//       ? n(storedTotalPb)
//       : n(
//           firstValue(record, [
//             "allocated_pb_amount",
//             "allocatedPBAmount",
//             "allocated_pb",
//             "target_pb_allocated_for_may",
//           ]),
//         ) +
//         n(
//           firstValue(record, [
//             "new_pb_to_be_offered",
//             "newPBToBeOffered",
//             "performance_bonus",
//           ]),
//         );
//   const retention = n(
//     firstValue(record, ["new_rb", "newRB", "retention_bonus"]),
//   );
//   return base + hike + pb + retention;
// }

// function readField(row, candidates) {
//   if (!row) return "";
//   const keys = Object.keys(row);
//   for (const candidate of candidates) {
//     if (
//       row[candidate] !== undefined &&
//       row[candidate] !== null &&
//       String(row[candidate]).trim()
//     ) {
//       return row[candidate];
//     }
//     const key = keys.find(
//       (item) => item.toLowerCase() === candidate.toLowerCase(),
//     );
//     if (
//       key &&
//       row[key] !== undefined &&
//       row[key] !== null &&
//       String(row[key]).trim()
//     ) {
//       return row[key];
//     }
//   }
//   return "";
// }

// function buildTechEdCandidateDirectory(masterRows = [], selectedLocation = "", locationRows = []) {
//   const normalizeLocation = (raw) =>
//     referenceText(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//   const selectedKey = normalizeLocation(selectedLocation);
//   const selectedLocationRow = selectedKey
//     ? locationRows.find((location) =>
//         [
//           firstValue(location, ["location_name", "name", "location"]),
//           firstValue(location, ["location_code", "code", "short_code"]),
//           idOf(location),
//         ].some((candidate) => normalizeLocation(candidate) === selectedKey),
//       )
//     : null;
//   const allowedLocationAliases = new Set([
//     selectedLocation,
//     selectedLocationRow && firstValue(selectedLocationRow, ["location_name", "name", "location"]),
//     selectedLocationRow && firstValue(selectedLocationRow, ["location_code", "code", "short_code"]),
//     selectedLocationRow && idOf(selectedLocationRow),
//   ].map(normalizeLocation).filter(Boolean));

//   return masterRows.map((employee) => {
//     const employeeId = String(readField(employee, ["emp_id", "empId", "employee_id"]) || "").trim();
//     const name = String(readField(employee, ["emp_name", "employee_name", "name"]) || "").trim();
//     const status = String(readField(employee, ["emp_status", "status", "employment_status", "employee_status"]) || "").trim().toLowerCase();
//     const location = readField(employee, [
//       "location", "work_location", "location_name", "location_code",
//       "location_id", "system_location", "emp_location",
//     ]);
//     if (!employeeId || ["inactive", "terminated", "resigned", "left", "separated"].includes(status)) return null;
//     if (allowedLocationAliases.size && !allowedLocationAliases.has(normalizeLocation(location))) return null;
//     return {
//       assignment: employeeId && name ? employeeId + " - " + name : employeeId || name,
//       row_id: idOf(employee),
//       employee_id: employeeId,
//       name,
//       email: String(readField(employee, ["email_id", "email", "work_email"]) || "").trim().toLowerCase(),
//     };
//   }).filter(Boolean);
// }

// async function readTechEdOwners(app, sourceRows) {
//   // Reuse rows from the GET calculation when available. Write authorization
//   // paths may call this helper independently, so retain a safe sequential
//   // fallback for those requests.
//   const employeeRows = sourceRows
//     ? sourceRows.masterEmployeeRows
//     : await getAllRows(app, "Employee_Master");
//   const appraisalRows = sourceRows
//     ? sourceRows.appraisalRows
//     : await getAllRows(app, "Appraisal_Sheet");
//   const ownerDirectory = employeeRows.map((employee) => ({
//     row_id: idOf(employee),
//     employee_id: String(
//       readField(employee, ["emp_id", "employee_id"]) || "",
//     ).trim(),
//     name: String(
//       readField(employee, ["emp_name", "employee_name", "name"]) || "",
//     ).trim(),
//     email: String(
//       readField(employee, ["email_id", "email", "work_email"]) || "",
//     )
//       .trim()
//       .toLowerCase(),
//   }));
//   const employeeByRowId = new Map(
//     ownerDirectory.map((employee) => [employee.row_id, employee]),
//   );
//   const employeeById = new Map(
//     ownerDirectory
//       .filter((employee) => employee.employee_id)
//       .map((employee) => [employee.employee_id.toLowerCase(), employee]),
//   );
//   const employeeByName = new Map(
//     ownerDirectory
//       .filter((employee) => employee.name)
//       .map((employee) => [employee.name.toLowerCase(), employee]),
//   );
//   const owners = new Map();
//   // The rows are already complete and paged by getAllRows().
//   appraisalRows.forEach((row) => {
//     // Prefer the current Employee_Master foreign-key assignment over
//     // legacy display-text columns. The legacy text can remain populated after
//     // reassignment and otherwise makes Team Size count the employee under the
//     // previous Tech-Ed.
//     // Delegation approvals write the current lookup to appraiser_tech_ed.
//     // Prefer it over legacy text/lookup aliases that may still hold the old
//     // Tech-Ed after reassignment.
//     // Appraisal_Sheet's current Tech-Ed assignment is appraiser_tech_ed.
//     // Do not let the similarly named appraiser_tech_ed1 (legacy/alternate
//     // lookup) override it and produce a different employee ID in the directory.
//     const rawAssignment = referenceText(
//       readField(row, [
//         // appraiser_tech_ed is the configured Tech-Ed owner field.
//         // Resolve its lookup/display value against Employee_Master.
//         "appraiser_tech_ed",
//         "appraiser_tech_ed_row_id",
//         "appraiser_tech_ed_id",
//         "appraiser_teched",
//         "tech_ed_id",
//         "tech_ed",
//       ]),
//     );
//     if (!rawAssignment) return;

//     const assignmentParts = rawAssignment.split(/\s+-\s+/);
//     const employee =
//       employeeByRowId.get(rawAssignment) ||
//       employeeById.get(assignmentParts[0].trim().toLowerCase()) ||
//       employeeByName.get(rawAssignment.toLowerCase()) ||
//       employeeByName.get(
//         (assignmentParts.length > 1
//           ? assignmentParts.slice(1).join(" - ")
//           : rawAssignment
//         ).toLowerCase(),
//       );
//     const assignment = employee
//       ? employee.employee_id && employee.name
//         ? employee.employee_id + " - " + employee.name
//         : employee.employee_id || employee.name || rawAssignment
//       : assignmentParts.length > 1
//         ? assignmentParts[0] + " - " + assignmentParts.slice(1).join(" - ")
//         : rawAssignment;
//     const key = employee
//       ? (employee.employee_id || employee.row_id).toLowerCase()
//       : rawAssignment.toLowerCase();
//     if (!owners.has(key)) {
//       owners.set(key, {
//         assignment,
//         row_id: employee ? employee.row_id : "",
//         employee_id: employee ? employee.employee_id : "",
//         name: employee ? employee.name : "",
//         email: employee ? employee.email : "",
//       });
//     }
//   });
//   return Array.from(owners.values());
// }

// async function readEmployeeRoster(app) {
//   // Keep COMPONENT datastore requests serialized; each getAllRows call can
//   // issue multiple paged ZCQL requests.
//   const allAppraisalRows = await getAllRows(app, "Appraisal_Sheet");
//   const masterRows = await getAllRows(app, "Employee_Master");
//   const cycleRows = await getAllRows(app, "Appraisal_Cycle_Master").catch(
//     () => [],
//   );

//   // The budget roster must be sourced only from the generated Appraisal_Sheet
//   // for the Active cycle. Employee_Master-only people and archived-cycle rows
//   // must never create Comp Manager allocations on the Tech-Ed screen.
//   const activeCycle = cycleRows.find(
//     (cycle) =>
//       String(
//         readField(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
//       )
//         .trim()
//         .toLowerCase() === "active" &&
//       ![true, 1, "true", "1", "yes"].includes(
//         typeof cycle.archived === "string"
//           ? cycle.archived.trim().toLowerCase()
//           : cycle.archived,
//       ) &&
//       ![true, 1, "true", "1", "yes"].includes(
//         typeof cycle.hidden === "string"
//           ? cycle.hidden.trim().toLowerCase()
//           : cycle.hidden,
//       ),
//   );
//   if (!activeCycle) return [];

//   const activeCycleId = cycleIdOf(activeCycle);
//   const activeCycleName = cycleNameOf(activeCycle).toLowerCase();
//   const sheetCycleReference = (row) =>
//     cycleReference(
//       readField(row, [
//         "cycle_id",
//         "appraisal_cycle_id",
//         "appraisal_cycle_name",
//         "cycleId",
//         "appraisalCycleId",
//         "appraisalCycleName",
//       ]),
//     );
//   const hasTaggedRows = allAppraisalRows.some((row) =>
//     Boolean(sheetCycleReference(row)),
//   );
//   const currentAppraisalRows = allAppraisalRows.filter((row) => {
//     const reference = sheetCycleReference(row);
//     if (!reference) return !hasTaggedRows;
//     return (
//       reference === activeCycleId ||
//       (activeCycleName && reference.toLowerCase() === activeCycleName)
//     );
//   });

//   const masterById = new Map(
//     masterRows.map((row) => [
//       String(readField(row, ["emp_id", "employee_id"]))
//         .trim()
//         .toLowerCase(),
//       row,
//     ]),
//   );
//   const masterByRowId = new Map(masterRows.map((row) => [idOf(row), row]));
//   const masterByName = new Map(
//     masterRows
//       .map((row) => [
//         String(readField(row, ["emp_name", "employee_name", "name"]) || "")
//           .trim()
//           .toLowerCase()
//           .replace(/\s+/g, " "),
//         row,
//       ])
//       .filter(([name]) => Boolean(name)),
//   );
//   const formatTechEdAssignment = (raw) => {
//     const assignment = String(raw || "").trim();
//     if (!assignment) return "";
//     const parts = assignment.split(/\s+-\s+/);
//     const linked =
//       masterByRowId.get(assignment) ||
//       masterById.get(parts[0].trim().toLowerCase()) ||
//       masterByName.get(assignment.toLowerCase()) ||
//       masterByName.get(
//         (parts.length > 1
//           ? parts.slice(1).join(" - ")
//           : assignment
//         ).toLowerCase(),
//       );
//     const linkedId = String(
//       linked
//         ? readField(linked, ["emp_id", "employee_id"]) || ""
//         : parts.length > 1
//           ? parts[0]
//           : "",
//     ).trim();
//     const linkedName = String(
//       linked
//         ? readField(linked, ["emp_name", "employee_name", "name"]) || ""
//         : parts.length > 1
//           ? parts.slice(1).join(" - ")
//           : "",
//     ).trim();
//     return linkedId && linkedName
//       ? linkedId + " - " + linkedName
//       : linkedId || linkedName || assignment;
//   };
//   const appraisalById = new Map();
//   currentAppraisalRows.forEach((row) => {
//     const key = String(readField(row, ["emp_id", "employee_id"]) || "")
//       .trim()
//       .toLowerCase();
//     // Appraisal_Sheet rows may contain legacy duplicates. ZCQL pages are
//     // read in ROWID order, so keep the latest row for each employee rather
//     // than allowing an older archived assignment to win.
//     if (key) appraisalById.set(key, row);
//   });
//   // Never add every Employee_Master record to the appraisal roster. Only
//   // employees actually present in the current generated sheet belong here.
//   const allIds = new Set(appraisalById.keys());
//   return Array.from(allIds)
//     .map((key) => {
//       const row = appraisalById.get(key) || {};
//       const master = masterById.get(key) || {};
//       const id = String(
//         readField(row, ["emp_id", "employee_id"]) ||
//           readField(master, ["emp_id", "employee_id"]),
//       ).trim();
//       // Match employeesapi: the current FK is authoritative. Older text
//       // assignment columns may still contain the previous Tech-Ed after a
//       // reassignment, so they must only be used as fallbacks.
//       const assignment = referenceText(
//         // Delegation approvals persist the current Tech-Ed lookup in
//         // Appraisal_Sheet.appraiser_tech_ed. Catalyst can return that lookup
//         // as an object rather than a scalar ROWID; normalize it before lookup.
//         readField(row, [
//           // Resolve the configured Appraisal_Sheet.appraiser_tech_ed field first.
//           "appraiser_tech_ed",
//           "appraiser_tech_ed_row_id",
//           "appraiser_tech_ed_appraisal_sheet",
//           "appraiser_tech_ed_id",
//           "appraiser_teched",
//           "tech_ed_id",
//           "tech_ed",
//         ]) ||
//           readField(master, [
//             "appraiser_tech_ed",
//             "appraiser_tech_ed_row_id",
//             "appraiser_tech_ed_id",
//             "appraiser_teched",
//             "tech_ed_id",
//             "tech_ed",
//           ]),
//       );
//       const managerRaw = referenceText(
//         readField(row, [
//           "comp_manager",
//           "comp_manager_id",
//           "comp_manager_name",
//           "director",
//         ]) ||
//           readField(master, [
//             "comp_manager",
//             "comp_manager_id",
//             "comp_manager_name",
//             "director",
//           ]),
//       );
//       const managerKey = managerRaw
//         .split(/\s+-\s+/)[0]
//         .trim()
//         .toLowerCase();
//       const managerNameKey = managerRaw
//         .trim()
//         .toLowerCase()
//         .replace(/\s+/g, " ");
//       const managerRow =
//         masterById.get(managerKey) ||
//         masterByRowId.get(managerKey) ||
//         masterByRowId.get(managerRaw) ||
//         masterById.get(managerRaw.toLowerCase()) ||
//         masterByName.get(managerKey) ||
//         masterByName.get(managerNameKey);
//       const managerId = managerRow
//         ? String(readField(managerRow, ["emp_id", "employee_id"]) || "").trim()
//         : "";
//       const managerName = managerRow
//         ? String(
//             readField(managerRow, ["emp_name", "employee_name", "name"]) || "",
//           ).trim()
//         : "";
//       const displayManager =
//         managerId && managerName
//           ? managerId + " - " + managerName
//           : managerName || managerRaw;
//       const masterStatus = String(
//         readField(master, ["emp_status", "status"]) || "",
//       ).trim();
//       const sheetStatus = String(
//         readField(row, ["emp_status", "status"]) || "",
//       ).trim();
//       // Budget headcount must use the same operational population as the
//       // Appraisal Sheet: a master-inactive OR sheet-inactive employee is not
//       // counted, even if the other table still says Active.
//       const employeeStatus =
//         masterStatus.toLowerCase() === "inactive" ||
//         sheetStatus.toLowerCase() === "inactive"
//           ? "Inactive"
//           : masterStatus || sheetStatus;
//       const rawEligibility = String(
//         readField(master, [
//           "eligible_status",
//           "eligibility_status",
//           "eligibility",
//           "eligible",
//         ]) ||
//           readField(row, [
//             "eligible_status",
//             "eligibility_status",
//             "eligibility",
//             "eligible",
//           ]) ||
//           "",
//       )
//         .trim()
//         .toLowerCase()
//         .replace(/[ _-]+/g, "");
//       // Preserve an explicit Eligible/Not Eligible decision. On older Employee_Master
//       // schemas with no eligibility field, use the established Active fallback.
//       const eligibleStatus = ["eligible", "yes", "true", "1"].includes(
//         rawEligibility,
//       )
//         ? "eligible"
//         : ["noteligible", "no", "false", "0", "ineligible"].includes(
//               rawEligibility,
//             )
//           ? "not eligible"
//           : // normalizeStatus is not defined in this function; compare directly.
//             String(employeeStatus || "")
//                 .trim()
//                 .toLowerCase() === "active"
//             ? "eligible"
//             : "not eligible";
//       return {
//         row_id: idOf(master),
//         emp_id: id,
//         name: String(
//           readField(master, ["emp_name", "employee_name", "name"]) ||
//             readField(row, ["emp_name", "employee_name", "name"]) ||
//             id,
//         ),
//         appraiser_tech_ed: formatTechEdAssignment(assignment),
//         comp_manager: managerRaw,
//         comp_manager_display: displayManager,
//         // Return appraisal amounts with the roster so utilization does not depend
//         // on a separate employee endpoint's view or field projection.
//         hike_amount: Number(
//           readField(row, [
//             "hike_amount",
//             "hikeAmount",
//             "current_hike_amount",
//           ]) || 0,
//         ),
//         new_pb_to_be_offered: Number(
//           readField(row, [
//             "new_pb_to_be_offered",
//             "newPBToBeOffered",
//             "performance_bonus",
//             "current_performance_bonus",
//           ]) || 0,
//         ),
//         new_rb: Number(
//           readField(row, [
//             "new_rb",
//             "newRB",
//             "retention_bonus",
//             "current_retention_bonus",
//           ]) || 0,
//         ),
//         joining_bonus: Number(
//           readField(row, [
//             "joining_bonus",
//             "joiningBonus",
//             "current_joining_bonus",
//           ]) || 0,
//         ),
//         pb_to_be_paid: Number(
//           readField(row, [
//             "pb_to_be_paid",
//             "previous_year_performance_bonus",
//             "previous_year_pb",
//             "previous_pb",
//           ]) || 0,
//         ),
//         rb_to_be_paid: Number(
//           readField(row, [
//             "rb_to_be_paid",
//             "previous_year_retention_bonus",
//             "previous_year_rb",
//             "previous_rb",
//           ]) || 0,
//         ),
//         previous_year_joining_bonus: Number(
//           readField(row, [
//             "previous_year_joining_bonus",
//             "previous_year_jb",
//             "previous_joining_bonus",
//           ]) || 0,
//         ),
//         appraiser_tech_ed_row_id: referenceText(
//           readField(row, [
//             "appraiser_tech_ed",
//             "appraiser_tech_ed_row_id",
//             "appraiser_tech_ed",
//           ]),
//         ),
//         status: employeeStatus,
//         eligible_status: eligibleStatus,
//       };
//     })
//     .filter((row) => row.emp_id);
// }

// function matchesTechEdOwner(owner, a, techEdOwners = []) {
//   // Catalyst lookup fields may arrive as ROWIDs, display strings, or lookup
//   // objects. Resolve each representation before comparing it with the login.
//   const raw = referenceText(owner);
//   if (!raw) return false;
//   if (matchesOwner(raw, a)) return true;
//   const key = ownerKey(raw);
//   if (!key) return false;
//   return techEdOwners.some((item) => {
//     const aliases = [
//       item.employee_id,
//       item.row_id,
//       item.ROWID,
//       item.assignment,
//       item.name,
//       item.email,
//       item.email_id,
//     ]
//       .map((value) => ownerKey(referenceText(value)))
//       .filter(Boolean);
//     return (
//       aliases.includes(key) && matchesOwner(referenceText(item.assignment), a)
//     );
//   });
// }

// function filterOwn(
//   bundle,
//   a,
//   techEdOwners = [],
//   employeeMasterRows = [],
//   appraisalSheetRows = [],
//   sessionUser = null,
//   requestedLocation = "",
// ) {
//   if (!a || !a.enforced || (a.scope && a.scope.all)) return bundle;

//   // HR owns the Org -> Tech-Ed allocation workflow. Access scopes may limit
//   // employee screens, but must not hide Tech-Ed allocation rows from HR.
//   // The bundle is already restricted to the requested active cycle/location.
//   if (a.role === "hr" || isHR(a.user) || a.role === "locationHr") return bundle;

//   const employeeRoster = bundle.employeeRoster || [];
//   if (a.role === "compMgr") {
//     // Keep the employee roster scoped by access, but resolve the parent
//     // Tech-Ed from the saved child allocation relationship first. Deriving
//     // the parent only from employeeRoster fails when that roster is restricted
//     // or newly delegated employees have not entered that scope yet.
//     const teamIds = new Set((a.scope?.empIds || []).map((id) => ownerKey(id)));
//     const ownEmployees = employeeRoster.filter((employee) =>
//       teamIds.has(ownerKey(employee.emp_id || employee.employee_id)),
//     );
//     const managerAliases = new Set(
//       [
//         a.user?.empId,
//         a.user?.emp_id,
//         a.user?.employeeId,
//         a.user?.employee_id,
//         a.user?.row_id,
//         a.user?.ROWID,
//         a.user?.name,
//         a.user?.email,
//         a.user?.email_id,
//       ]
//         .flatMap((value) => {
//           const text = referenceText(value).toLowerCase();
//           return text ? [text, ownerKey(text)] : [];
//         })
//         .filter(Boolean),
//     );
//     // Resolve the signed-in Comp Manager through Employee_Master so the child
//     // allocation can match whether comp_manager stores EMP ID, lookup ROWID,
//     // full display label, name, or email.
//     const managerMasterRow = employeeMasterRows.find((employee) => {
//       const aliases = [
//         employee.emp_id,
//         employee.employee_id,
//         employee.ROWID,
//         employee.rowid,
//         employee.emp_name,
//         employee.employee_name,
//         employee.name,
//         employee.email_id,
//         employee.email,
//         employee.work_email,
//       ].flatMap((value) => {
//         const text = referenceText(value).toLowerCase();
//         return text ? [text, ownerKey(text)] : [];
//       });
//       return aliases.some((alias) => managerAliases.has(alias));
//     });
//     const addManagerMasterAliases = (managerRow) => {
//       if (!managerRow) return;
//       [
//         managerRow.emp_id,
//         managerRow.employee_id,
//         managerRow.ROWID,
//         managerRow.rowid,
//         managerRow.emp_name,
//         managerRow.employee_name,
//         managerRow.name,
//         managerRow.email_id,
//         managerRow.email,
//         managerRow.work_email,
//       ].forEach((value) => {
//         const text = referenceText(value).toLowerCase();
//         if (text) {
//           managerAliases.add(text);
//           managerAliases.add(ownerKey(text));
//         }
//       });
//     };
//     addManagerMasterAliases(managerMasterRow);

//     // The signed-in Comp Manager's access scope is the authoritative list of
//     // their employees. Resolve the manager assignment on those employees too.
//     // This links the manager to the same child allocation shown in the
//     // Tech-Ed Budget Distribution list even if Catalyst session identity uses
//     // a different ID/email form from Budget_Distribution_Comp.comp_manager.
//     const addAssignedManager = (rawValue) => {
//       const assigned = referenceText(rawValue);
//       if (!assigned) return;
//       const text = assigned.toLowerCase();
//       managerAliases.add(text);
//       managerAliases.add(ownerKey(text));
//       const linked = employeeMasterRows.find((master) => {
//         const aliases = [
//           master.emp_id,
//           master.employee_id,
//           master.ROWID,
//           master.rowid,
//           master.emp_name,
//           master.employee_name,
//           master.name,
//           master.email_id,
//           master.email,
//           master.work_email,
//         ].flatMap((value) => {
//           const alias = referenceText(value).toLowerCase();
//           return alias ? [alias, ownerKey(alias)] : [];
//         });
//         return aliases.includes(text) || aliases.includes(ownerKey(text));
//       });
//       addManagerMasterAliases(linked);
//     };

//     // readBundle intentionally contains only the three budget tables, so its
//     // employeeRoster is empty. Build the manager relationship from the actual
//     // active access scope + Appraisal_Sheet rows loaded for this request.
//     // This is the reliable link: scoped employee -> assigned Comp Manager ->
//     // Employee_Master identity -> Budget_Distribution_Comp child row.
//     const scopedEmployeeKeys = new Set(
//       (a.scope?.empIds || [])
//         .map((id) => referenceText(id).toLowerCase())
//         .filter(Boolean),
//     );
//     const masterAliasesByEmployee = employeeMasterRows.map((employee) => ({
//       employee,
//       aliases: [
//         employee.emp_id,
//         employee.employee_id,
//         employee.ROWID,
//         employee.rowid,
//       ]
//         .map((value) => referenceText(value).toLowerCase())
//         .filter(Boolean),
//     }));
//     const scopedMasterRows = masterAliasesByEmployee.filter(({ aliases }) =>
//       aliases.some((alias) => scopedEmployeeKeys.has(alias)),
//     );
//     const scopedEmployeeAliases = new Set(
//       scopedMasterRows.flatMap(({ aliases }) => aliases),
//     );
//     const assignmentFields = [
//       "comp_manager",
//       "comp_manager_id",
//       "comp_manager_row_id",
//       "comp_manager_emp_id",
//       "comp_manager_name",
//       "comp_manager_display",
//       "compManager",
//       "compManagerId",
//       // Employee_Master / legacy Appraisal_Sheet uses Director as the
//       // Comp Manager assignment when comp_manager is not populated.
//       "director",
//     ];
//     appraisalSheetRows.forEach((sheetRow) => {
//       const rawEmployee = referenceText(
//         firstValue(sheetRow, [
//           "emp_id",
//           "empId",
//           "employee_id",
//           "employeeId",
//           "employee_id_text",
//         ]) || idOf(sheetRow),
//       ).toLowerCase();
//       const linkedEmployee = employeeMasterRows.find((employee) => {
//         const aliases = [
//           employee.emp_id,
//           employee.employee_id,
//           employee.ROWID,
//           employee.rowid,
//         ]
//           .map((value) => referenceText(value).toLowerCase())
//           .filter(Boolean);
//         return aliases.includes(rawEmployee);
//       });
//       const belongsToScope =
//         scopedEmployeeKeys.has(rawEmployee) ||
//         scopedEmployeeAliases.has(rawEmployee) ||
//         (linkedEmployee &&
//           scopedMasterRows.some((item) => item.employee === linkedEmployee));
//       if (!belongsToScope) return;
//       assignmentFields.forEach((field) =>
//         addAssignedManager(firstValue(sheetRow, [field])),
//       );
//     });
//     ownEmployees.forEach((employee) => {
//       assignmentFields.forEach((field) => addAssignedManager(employee[field]));
//     });
//     const isOwnCompAllocation = (row) => {
//       const raw = referenceText(row.comp_manager).toLowerCase();
//       if (!raw) return false;
//       const aliases = [raw, ownerKey(raw)];
//       // Also resolve a stored lookup ROWID/employee ID/name through the same
//       // Employee_Master directory, then compare canonical manager identities.
//       const linked = employeeMasterRows.find((employee) => {
//         const employeeAliases = [
//           employee.emp_id,
//           employee.employee_id,
//           employee.ROWID,
//           employee.rowid,
//           employee.emp_name,
//           employee.employee_name,
//           employee.name,
//           employee.email_id,
//           employee.email,
//           employee.work_email,
//         ].flatMap((value) => {
//           const text = referenceText(value).toLowerCase();
//           return text ? [text, ownerKey(text)] : [];
//         });
//         return aliases.some((alias) => employeeAliases.includes(alias));
//       });
//       if (linked) {
//         [
//           linked.emp_id,
//           linked.employee_id,
//           linked.ROWID,
//           linked.rowid,
//           linked.emp_name,
//           linked.employee_name,
//           linked.name,
//           linked.email_id,
//           linked.email,
//           linked.work_email,
//         ].forEach((value) => {
//           const text = referenceText(value).toLowerCase();
//           if (text) aliases.push(text, ownerKey(text));
//         });
//       }
//       return aliases.some((alias) => managerAliases.has(alias));
//     };
//     const ownSavedCompRows = bundle.compManager.filter(isOwnCompAllocation);
//     const savedParentIds = new Set(
//       ownSavedCompRows
//         .map((row) => String(row.budget_distribution_id || "").trim())
//         .filter(Boolean),
//     );

//     // Preferred route: Budget_Distribution_Comp -> budget_distribution_id
//     // -> Budget_Distribution, matching the hierarchy used by Tech-Ed.
//     let techEd = savedParentIds.size
//       ? bundle.techEd.filter((row) =>
//           savedParentIds.has(String(row.id || "").trim()),
//         )
//       : [];

//     // Normal budget data remains limited to this manager's own allocation.
//     // Sibling rows are exposed separately and only under parent Tech-Eds where
//     // this manager has an allocation, solely for the transfer destination list.
//     const transferCompManager = bundle.compManager.filter((row) =>
//       savedParentIds.has(String(row.budget_distribution_id || "").trim()),
//     );
//     let compManager = ownSavedCompRows;

//     // Compatibility fallback for older rows without a usable parent link.
//     if (!techEd.length) {
//       const techOwnerKeys = new Set(
//         ownEmployees
//           .map((employee) => {
//             const raw =
//               employee.appraiser_tech_ed_row_id ||
//               employee.appraiser_tech_ed_appraisal_sheet ||
//               employee.appraiser_tech_ed ||
//               employee.appraiser_tech_ed_id ||
//               employee.appraiser_tech_ed ||
//               "";
//             const key = ownerKey(raw);
//             const linked = techEdOwners.find((item) =>
//               [
//                 item.row_id,
//                 item.ROWID,
//                 item.employee_id,
//                 item.assignment,
//                 item.name,
//               ].some((alias) => ownerKey(alias) === key),
//             );
//             return ownerKey(linked?.assignment || raw);
//           })
//           .filter(Boolean),
//       );
//       techEd = bundle.techEd.filter((row) => {
//         const raw = row.appraiser_tech_ed_id || "";
//         const key = ownerKey(raw);
//         const linked = techEdOwners.find((item) =>
//           [
//             item.row_id,
//             item.ROWID,
//             item.employee_id,
//             item.assignment,
//             item.name,
//           ].some((alias) => ownerKey(alias) === key),
//         );
//         return techOwnerKeys.has(ownerKey(linked?.assignment || raw));
//       });
//       const allowedDistributionIds = new Set(techEd.map((row) => row.id));
//       compManager = bundle.compManager.filter(
//         (row) =>
//           allowedDistributionIds.has(String(row.budget_distribution_id)) &&
//           isOwnCompAllocation(row),
//       );
//     }

//     const cycleIds = new Set(techEd.map((row) => row.appraisal_cycle_id));
//     const master = bundle.master.filter((row) =>
//       cycleIds.has(row.appraisal_cycle_id),
//     );
//     return {
//       master,
//       techEd,
//       compManager,
//       // Do not expose sibling allocations for the removed Comp Manager transfer feature.
//       transferCompManager: [],
//       employeeRoster: ownEmployees,
//     };
//   }

//   // Different schema versions / Catalyst lookup responses have used
//   // different Tech-Ed owner columns. Check every populated alias rather than
//   // relying on appraiser_tech_ed_id alone (which can be blank or stale).
//   const techEdOwnerFields = [
//     "appraiser_tech_ed",
//     "appraiser_tech_ed_id",
//     "tech_ed_id",
//     "tech_ed",
//     "appraiser_tech_ed_row_id",
//     "appraiser_tech_ed_appraisal_sheet",
//     "appraiser_tech_ed_name",
//     "appraiser_tech_ed_display",
//   ];
//   // Budget_Distribution.appraiser_tech_ed is a lookup, so a row can hold the
//   // Employee_Master ROWID rather than "EMP002" or the name. Give the login its
//   // Employee_Master ROWID so those rows are recognised as the login's own.
//   const loginEmpKey = String(a.user?.empId || "")
//     .trim()
//     .toLowerCase();
//   const loginEmail = String(a.user?.email || "")
//     .trim()
//     .toLowerCase();
//   // The access check only knows the login email. When that email is not the
//   // one stored in Employee_Master, fall back to the Catalyst session's own
//   // name/email so the Tech-ED is still recognised as the owner of its row.
//   const sessionNames = [
//     [sessionUser?.first_name, sessionUser?.last_name].filter(Boolean).join(" "),
//     sessionUser?.display_name,
//     sessionUser?.user_name,
//     sessionUser?.name,
//   ]
//     .map((v) =>
//       String(v || "")
//         .trim()
//         .toLowerCase()
//         .replace(/\s+/g, " "),
//     )
//     .filter(Boolean);
//   const sessionEmail = String(sessionUser?.email_id || sessionUser?.email || "")
//     .trim()
//     .toLowerCase();
//   const masterEmpId = (employee) =>
//     String(firstValue(employee, ["emp_id", "empId", "employee_id"]) || "")
//       .trim()
//       .toLowerCase();
//   const masterEmail = (employee) =>
//     String(firstValue(employee, ["email_id", "email", "work_email"]) || "")
//       .trim()
//       .toLowerCase();
//   const masterName = (employee) =>
//     String(firstValue(employee, ["emp_name", "employee_name", "name"]) || "")
//       .trim()
//       .toLowerCase()
//       .replace(/\s+/g, " ");
//   const masterRowId = (employee) =>
//     String(employee?.ROWID || employee?.rowid || employee?.id || "").trim();
//   const sessionIds = [
//     a.user?.row_id,
//     a.user?.ROWID,
//     a.user?.id,
//     a.user?.user_id,
//   ].map((value) => String(value || "").trim().toLowerCase()).filter(Boolean);
//   const masters = employeeMasterRows || [];
//   // Resolve the account to Employee_Master using the strongest identity
//   // first. A Catalyst login can expose a TST/test empId while its email and
//   // display name identify the real EMP employee. A single OR-based find lets
//   // an earlier TST row win before the email match is examined.
//   const normalizeLocationKey = (raw) =>
//     String(referenceText(raw) || "")
//       .trim()
//       .toLowerCase()
//       .replace(/[^a-z0-9]/g, "");
//   const employeeLocation = (employee) =>
//     normalizeLocationKey(
//       firstValue(employee, [
//         "location",
//         "location_name",
//         "work_location",
//         "emp_location",
//         "employee_location",
//         "base_location",
//       ]),
//     );
//   const requestedLocationKey = normalizeLocationKey(requestedLocation);
//   const inRequestedLocation = (employee) =>
//     !requestedLocationKey ||
//     !employeeLocation(employee) ||
//     employeeLocation(employee) === requestedLocationKey;
//   const chooseIdentityMatch = (matches) => {
//     if (!matches.length) return null;
//     const locationMatches = matches.filter(inRequestedLocation);
//     // Duplicate names/emails across locations are distinct employees. Never
//     // pick the first Employee_Master row when the active location identifies
//     // a different record.
//     if (locationMatches.length === 1) return locationMatches[0];
//     if (locationMatches.length > 1) {
//       const exactId = locationMatches.find(
//         (employee) => masterEmpId(employee) === loginEmpKey,
//       );
//       return exactId || null;
//     }
//     return matches.length === 1 ? matches[0] : null;
//   };
//   const byEmail = (email) =>
//     email
//       ? chooseIdentityMatch(
//           masters.filter((employee) => masterEmail(employee) === email),
//         )
//       : null;
//   const bySessionRowId = sessionIds.length
//     ? chooseIdentityMatch(
//         masters.filter((employee) =>
//           sessionIds.includes(masterRowId(employee).toLowerCase()),
//         ),
//       )
//     : null;
//   const byEmployeeId = loginEmpKey
//     ? chooseIdentityMatch(
//         masters.filter((employee) => masterEmpId(employee) === loginEmpKey),
//       )
//     : null;
//   let loginMaster =
//     bySessionRowId ||
//     byEmployeeId ||
//     byEmail(sessionEmail) ||
//     byEmail(loginEmail) ||
//     null;
//   if (!loginMaster && sessionNames.length) {
//     const byName = masters.filter((employee) =>
//       sessionNames.includes(masterName(employee)),
//     );
//     // Only trust a name that identifies exactly one employee.
//     if (byName.length === 1) loginMaster = byName[0];
//   }
//   const aTech =
//     loginMaster && idOf(loginMaster)
//       ? {
//           ...a,
//           user: {
//             ...a.user,
//             // Employee_Master is the canonical identity for the budget lookup.
//             // Do not keep a different Catalyst login alias (for example TST002)
//             // in empId/row_id when this user resolves to the EMP record.
//             row_id: idOf(loginMaster),
//             ROWID: idOf(loginMaster),
//             id: idOf(loginMaster),
//             empId: String(firstValue(loginMaster, ["emp_id", "empId", "employee_id"]) || ""),
//             emp_id: String(firstValue(loginMaster, ["emp_id", "empId", "employee_id"]) || ""),
//             employee_id: String(firstValue(loginMaster, ["emp_id", "empId", "employee_id"]) || ""),
//             name: String(
//               firstValue(loginMaster, ["emp_name", "employee_name", "name"]) ||
//                 a.user?.name ||
//                 "",
//             ),
//           },
//         }
//       : a;
//   const rowMatchesTechEdLogin = (row) =>
//     techEdOwnerFields.some((field) =>
//       matchesTechEdOwner(row?.[field], aTech, techEdOwners),
//     );
//   const techEd = bundle.techEd.filter(rowMatchesTechEdLogin);
//   const allowedDistributionIds = new Set(
//     techEd.map((row) => String(row.id || row.ROWID || "")),
//   );
//   const compManager = bundle.compManager.filter((row) =>
//     allowedDistributionIds.has(String(row.budget_distribution_id || "")),
//   );
//   const cycleIds = new Set(
//     techEd.map((row) => String(row.appraisal_cycle_id || "")),
//   );
//   const master = bundle.master.filter((row) =>
//     cycleIds.has(String(row.appraisal_cycle_id || "")),
//   );
//   const ownTechEmployees = employeeRoster.filter(rowMatchesTechEdLogin);
//   return {
//     master,
//     techEd,
//     compManager,
//     transferCompManager: compManager,
//     employeeRoster: ownTechEmployees,
//   };
// }

// function ownerKey(raw) {
//   const text = String(raw || "")
//     .trim()
//     .toLowerCase()
//     .replace(/\s+/g, " ");
//   const parts = text.split(/\s+-\s+/);
//   return (parts.length > 1 ? parts[0] : text).trim();
// }

// // Each row's keys by lower-case name (the first key for each name, as a scan
// // of Object.keys would find). firstValue runs several times for every row of
// // thousands; lower-casing every key on every call was most of the budget
// // calculation's time. Keys added to a row later come after the existing ones,
// // so a found key is still the first match; a name not found is looked up again
// // once the row has gained keys.
// const rowKeyIndexes = new WeakMap();
// function ownKeyCount(row) {
//   let count = 0;
//   for (const key in row)
//     if (Object.prototype.hasOwnProperty.call(row, key)) count += 1;
//   return count;
// }
// function findKey(row, name) {
//   if (!row || typeof row !== "object") return undefined;
//   const lower = name.toLowerCase();
//   let index = rowKeyIndexes.get(row);
//   if (index) {
//     const hit = index.byLower.get(lower);
//     if (hit !== undefined && Object.prototype.hasOwnProperty.call(row, hit))
//       return hit;
//     if (ownKeyCount(row) === index.size) return undefined;
//   }
//   const keys = Object.keys(row);
//   index = { size: keys.length, byLower: new Map() };
//   keys.forEach((key) => {
//     const keyLower = key.toLowerCase();
//     if (!index.byLower.has(keyLower)) index.byLower.set(keyLower, key);
//   });
//   rowKeyIndexes.set(row, index);
//   return index.byLower.get(lower);
// }

// function firstValue(row, names) {
//   for (const name of names) {
//     const hit = findKey(row, name);
//     if (
//       hit &&
//       row[hit] !== null &&
//       row[hit] !== undefined &&
//       String(row[hit]).trim() !== ""
//     )
//       return row[hit];
//   }
//   return "";
// }

// function firstNonZeroValue(row, names) {
//   for (const name of names) {
//     const hit = findKey(row, name);
//     if (
//       !hit ||
//       row[hit] === null ||
//       row[hit] === undefined ||
//       String(row[hit]).trim() === ""
//     )
//       continue;
//     const parsed = n(row[hit]);
//     if (parsed !== 0) return row[hit];
//   }
//   return firstValue(row, names);
// }

// function cycleDate(row) {
//   const raw = firstValue(row, [
//     "effective_date",
//     "effectiveDate",
//     "start_date",
//     "startDate",
//   ]);
//   const match = String(raw || "").match(/^\d{4}-\d{2}-\d{2}/);
//   if (match) return match[0];
//   const name = String(
//     firstValue(row, ["cycle_name", "cycleName", "name", "appraisal_year"]) ||
//       "",
//   );
//   const yearMatch = name.match(/(?:^|\D)(20\d{2}|\d{2})(?:\D|$)/);
//   if (yearMatch) {
//     const y =
//       yearMatch[1].length === 2
//         ? 2000 + Number(yearMatch[1])
//         : Number(yearMatch[1]);
//     const monthMatch = name.match(
//       /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i,
//     );
//     const months = [
//       "jan",
//       "feb",
//       "mar",
//       "apr",
//       "may",
//       "jun",
//       "jul",
//       "aug",
//       "sep",
//       "oct",
//       "nov",
//       "dec",
//     ];
//     const month = monthMatch
//       ? months.indexOf(monthMatch[1].slice(0, 3).toLowerCase()) + 1
//       : 1;
//     return (
//       String(y).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-01"
//     );
//   }
//   return "";
// }

// // Table schemas almost never change, but fetching them is a Catalyst round trip on
// // every budget GET. Keep a successful answer for a few minutes per warm instance.
// const COLUMN_CACHE = new Map();
// const COLUMN_CACHE_MS = 5 * 60 * 1000;
// async function getColumnNames(table) {
//   const startedAt = Date.now();
//   const cacheKey = String(
//     (table && (table.identifier || table._identifier)) || "",
//   );
//   const cached = cacheKey && COLUMN_CACHE.get(cacheKey);
//   if (cached && Date.now() - cached.at < COLUMN_CACHE_MS) return cached.names;
//   try {
//     const columns = await table.getAllColumns();
//     const names = new Set(
//       (columns || [])
//         .map((column) => String(column.column_name || column.name || "").trim())
//         .filter(Boolean),
//     );
//     if (cacheKey && names.size)
//       COLUMN_CACHE.set(cacheKey, { at: Date.now(), names });
//     return names.size ? names : null;
//   } catch (_) {
//     return null;
//   } finally {
//     WRITE_STATS.columnsMs = Math.max(
//       WRITE_STATS.columnsMs || 0,
//       Date.now() - startedAt,
//     );
//   }
// }

// function pickColumn(columns, candidates, fallback) {
//   if (!columns) return fallback;
//   return candidates.find((name) => columns.has(name)) || fallback;
// }

// async function calculateBudgetBases(
//   app,
//   bundle,
//   techEdOwners = [],
//   sourceRows,
//   selectedLocation = "",
//   selectedCycleType = "",
// ) {
//   // Reuse the single serialized source-table read set for both calculations
//   // and owner/employee roster construction. Do not start parallel Data Store
//   // scans: Catalyst COMPONENT limits can reject overlapping paged requests.
//   const {
//     appraisalRows,
//     masterEmployeeRows,
//     payrollRows,
//     cycleRows,
//     eligibilityRows,
//     locationRows = [],
//   } = sourceRows;
//   if (
//     !appraisalRows.length &&
//     String(selectedCycleType || "").trim().toLowerCase() !== "exceptional"
//   ) {
//     throw new Error(
//       "Appraisal_Sheet returned no rows; cannot calculate budget bases.",
//     );
//   }
//   // Same rule as employeesapi: Appraisal_Sheet first, Employee_Master as the
//   // fallback (Comp Manager = director when the sheet has no comp_manager).
//   const masterByEmployee = new Map();
//   const masterByRowId = new Map();
//   const masterByName = new Map();
//   masterEmployeeRows.forEach((row) => {
//     const empId = String(
//       firstValue(row, ["emp_id", "empId", "employee_id"]) || "",
//     ).trim();
//     const name = String(
//       firstValue(row, ["emp_name", "employee_name", "name"]) || "",
//     ).trim();
//     const rowId = idOf(row);
//     if (empId) masterByEmployee.set(empId.toLowerCase(), row);
//     if (rowId) masterByRowId.set(rowId, row);
//     if (name) masterByName.set(name.toLowerCase(), row);
//   });
//   // Appraisal_Sheet assignment columns can contain Employee_Master.ROWID
//   // foreign keys. Budget_Distribution stores stable business employee IDs.
//   const resolvePersonId = (raw) => {
//     const value =
//       raw && typeof raw === "object"
//         ? raw.ROWID ||
//           raw.rowid ||
//           raw.id ||
//           raw.value ||
//           raw.display_value ||
//           raw.name ||
//           ""
//         : raw;
//     const text = String(value || "").trim();
//     if (!text) return "";
//     const split = text.split(/\s+-\s+/);
//     if (split.length > 1) return split[0].trim();
//     const person =
//       masterByRowId.get(text) ||
//       masterByEmployee.get(text.toLowerCase()) ||
//       masterByName.get(text.toLowerCase());
//     return person
//       ? String(
//           firstValue(person, ["emp_id", "empId", "employee_id"]) ||
//             idOf(person) ||
//             text,
//         ).trim()
//       : text;
//   };

//   const cycleById = new Map(
//     cycleRows.map((cycle) => [cycleIdOf(cycle), cycle]).filter(([id]) => id),
//   );
//   const cycleByName = new Map(
//     cycleRows
//       .map((cycle) => [cycleNameOf(cycle).toLowerCase(), cycle])
//       .filter(([name]) => name),
//   );

//   // Appraisal_Sheet can retain rows from closed cycles. Restrict the budget
//   // roster to rows for the current Active cycle so old rows/duplicates cannot
//   // inflate the Org Budget Base.
//   const isActiveCycle = (cycle) =>
//     String(
//       firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
//     )
//       .trim()
//       .toLowerCase() === "active" &&
//     ![true, "true", "1", "yes"].includes(
//       typeof firstValue(cycle, ["archived", "is_archived", "isArchived"]) ===
//         "string"
//         ? String(firstValue(cycle, ["archived", "is_archived", "isArchived"]))
//             .trim()
//             .toLowerCase()
//         : firstValue(cycle, ["archived", "is_archived", "isArchived"]),
//     );
//   // Budget_Master's selected cycle is the authority for the budget screen.
//   // Do not accidentally calculate from another Active cycle when legacy data
//   // has more than one active cycle row.
//   const budgetCycleRefs = new Set(
//     bundle.master
//       .map((master) => cycleReference(master.appraisal_cycle_id).toLowerCase())
//       .filter(Boolean),
//   );
//   const cycleAliasesFor = (cycle) => {
//     const name = cycleNameOf(cycle);
//     const location = locationText(
//       firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
//     );
//     return [
//       cycleIdOf(cycle),
//       firstValue(cycle, [
//         "id",
//         "ID",
//         "cycle_id",
//         "appraisal_cycle_id",
//         "cycleId",
//         "appraisalCycleId",
//       ]),
//       name,
//       firstValue(cycle, ["appraisal_year", "appraisalYear"]),
//       location && name ? location + " - " + name : "",
//     ]
//       .map(cycleReference)
//       .filter(Boolean)
//       .map((ref) => ref.trim().toLowerCase());
//   };
//   const hasBudgetMaster = (cycle) =>
//     cycleAliasesFor(cycle).some((ref) => budgetCycleRefs.has(ref));
//   // Every cycle is location-scoped. Select the Active cycle linked to its own
//   // Budget_Master record; do not privilege a legacy unscoped cycle.
//   const requestedLocation = String(selectedLocation || "").trim();
//   const hasLocationSelection = Boolean(requestedLocation);
//   const allLocationsSelected =
//     hasLocationSelection &&
//     ["all", "all locations"].includes(requestedLocation.toLowerCase());
//   const normalizeLocationKey = (value) =>
//     String(value ?? "")
//       .trim()
//       .toLowerCase()
//       .replace(/[^a-z0-9]/g, "");
//   const locationText = (raw) => {
//     if (raw && typeof raw === "object") {
//       return String(
//         raw.location_name ||
//           raw.location_code ||
//           raw.name ||
//           raw.display_value ||
//           raw.value ||
//           raw.ROWID ||
//           raw.rowid ||
//           raw.id ||
//           "",
//       ).trim();
//     }
//     return String(raw || "").trim();
//   };
//   const locationAliases = new Set(
//     hasLocationSelection && !allLocationsSelected
//       ? [requestedLocation].map(normalizeLocationKey).filter(Boolean)
//       : [],
//   );
//   // Resolve Location Master aliases when the caller explicitly selects a
//   // location. If it does not, the single Active cycle linked to Budget_Master
//   // is authoritative; this keeps the one-Active-cycle workflow working even
//   // when the budget request does not carry a location query parameter.
//   const addLocationAliases = (location) => {
//     if (!location) return;
//     const aliases = [
//       firstValue(location, ["location_name", "name", "location"]),
//       firstValue(location, ["location_code", "code", "short_code"]),
//       idOf(location),
//     ]
//       .map(normalizeLocationKey)
//       .filter(Boolean);
//     aliases.forEach((alias) => locationAliases.add(alias));
//   };
//   if (hasLocationSelection && !allLocationsSelected) {
//     const matchedLocation = locationRows.find((location) => {
//       const aliases = [
//         firstValue(location, ["location_name", "name", "location"]),
//         firstValue(location, ["location_code", "code", "short_code"]),
//         idOf(location),
//       ]
//         .map(normalizeLocationKey)
//         .filter(Boolean);
//       return aliases.some((alias) => locationAliases.has(alias));
//     });
//     addLocationAliases(matchedLocation);
//   }
//   // Cycle type chosen in the header (Annual, Mid-Year, Exceptional, New Joiner).
//   // When the request names none, every type is considered as before.
//   const requestedCycleType = String(selectedCycleType || "")
//     .trim()
//     .toLowerCase();
//   const cycleTypeOfBudgetCycle = (cycle) => {
//     const explicit = String(
//       firstValue(cycle, ["cycle_type", "type", "cycleType"]) || "",
//     )
//       .trim()
//       .toLowerCase();
//     const name = cycleNameOf(cycle)
//       .replace(/^.+?\s+-\s+(?=(annual|mid-year|exceptional|new joiner)\b)/i, "")
//       .trim()
//       .toLowerCase();
//     const source = explicit || name;
//     const match = source.match(/\b(annual|mid-year|exceptional|new joiner)\b/);
//     return match ? match[1] : "annual";
//   };
//   const matchesBudgetLocation = (cycle) => {
//     // Resolve the selected active cycle independently of Budget_Master. A newly
//     // created cycle must still be discoverable before its first budget row exists.
//     if (
//       requestedCycleType &&
//       cycleTypeOfBudgetCycle(cycle) !== requestedCycleType.toLowerCase()
//     )
//       return false;
//     const cycleLocation = (
//       locationText(
//         firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
//       ) || "All"
//     ).toLowerCase();
//     const normalizedCycleLocation =
//       !cycleLocation || ["all", "all locations"].includes(cycleLocation)
//         ? "all"
//         : normalizeLocationKey(cycleLocation);
//     if (!hasLocationSelection) return true;
//     if (allLocationsSelected) return normalizedCycleLocation === "all";
//     return locationAliases.has(normalizedCycleLocation);
//   };
//   const activeSheetCycle =
//     cycleRows.find(
//       (cycle) => isActiveCycle(cycle) && matchesBudgetLocation(cycle),
//     ) ||
//     cycleRows
//       .filter(
//         (cycle) =>
//           String(
//             firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) ||
//               "",
//           )
//             .trim()
//             .toLowerCase() === "closed" &&
//           ![true, 1, "true", "1", "yes"].includes(
//             typeof firstValue(cycle, [
//               "archived",
//               "is_archived",
//               "isArchived",
//             ]) === "string"
//               ? String(
//                   firstValue(cycle, ["archived", "is_archived", "isArchived"]),
//                 )
//                   .trim()
//                   .toLowerCase()
//               : firstValue(cycle, ["archived", "is_archived", "isArchived"]),
//           ) &&
//           ![true, 1, "true", "1", "yes"].includes(
//             typeof firstValue(cycle, ["hidden", "is_hidden"]) === "string"
//               ? String(firstValue(cycle, ["hidden", "is_hidden"]))
//                   .trim()
//                   .toLowerCase()
//               : firstValue(cycle, ["hidden", "is_hidden"]),
//           ) &&
//           matchesBudgetLocation(cycle),
//       )
//       .sort((a, b) => cycleRank(b) - cycleRank(a))[0] ||
//     null;
//   const activeCycleLocation = locationText(
//     firstValue(activeSheetCycle, [
//       "location",
//       "cycle_location",
//       "cycleLocation",
//     ]),
//   );
//   const activeCycleIsLocationScoped =
//     Boolean(activeCycleLocation) &&
//     !["all", "all locations"].includes(activeCycleLocation.toLowerCase());
//   if (!hasLocationSelection && activeCycleIsLocationScoped) {
//     const normalizedActiveLocation = normalizeLocationKey(activeCycleLocation);
//     locationAliases.add(normalizedActiveLocation);
//     const matchedLocation = locationRows.find((location) => {
//       const aliases = [
//         firstValue(location, ["location_name", "name", "location"]),
//         firstValue(location, ["location_code", "code", "short_code"]),
//         idOf(location),
//       ]
//         .map(normalizeLocationKey)
//         .filter(Boolean);
//       return aliases.includes(normalizedActiveLocation);
//     });
//     addLocationAliases(matchedLocation);
//   }
//   const activeSheetCycleId = activeSheetCycle
//     ? cycleIdOf(activeSheetCycle)
//     : "";
//   const activeSheetCycleName = activeSheetCycle
//     ? cycleNameOf(activeSheetCycle)
//     : "";

//   // Every active location/cycle needs its own Budget_Master parent row. Older
//   // code required that row before it could discover the active cycle, leaving
//   // new cycles with an empty roster and a zero Org Budget Base. Create only the
//   // missing parent; never reset an existing budget percentage or allocation.
//   if (
//     activeSheetCycle &&
//     !bundle.master.some((master) =>
//       cycleAliasesFor(activeSheetCycle).includes(
//         cycleReference(master.appraisal_cycle_id).trim().toLowerCase(),
//       ),
//     )
//   ) {
//     const createdMaster = await app.datastore().table(TABLES.master).insertRow({
//       appraisal_cycle_id: activeSheetCycleId,
//       budget_percentage: 0,
//       budget_utilized: 0,
//       org_budget_base: 0,
//       calculated_budget: 0,
//       applied_budget: 0,
//     });
//     const mappedMaster = mapMaster(createdMaster);
//     bundle.master.push(mappedMaster);
//     if (bundle.raw?.master)
//       bundle.raw.master.set(mappedMaster.id, createdMaster);
//   }
//   // Exceptional Budget is a fixed-amount Org -> Tech-Ed allocation.
//   // Do not run Annual's Appraisal_Sheet percentage/base recalculation here:
//   // it would overwrite the HR-entered Org amount and Tech-Ed allocations.
//   if (requestedCycleType === "exceptional") {
//     const exceptionalAliases = new Set(
//       activeSheetCycle ? cycleAliasesFor(activeSheetCycle) : [],
//     );
//     bundle.master = (bundle.master || []).filter((row) =>
//       exceptionalAliases.has(
//         cycleReference(row.appraisal_cycle_id).trim().toLowerCase(),
//       ),
//     );
//     bundle.techEd = (bundle.techEd || []).filter((row) =>
//       exceptionalAliases.has(
//         cycleReference(row.appraisal_cycle_id).trim().toLowerCase(),
//       ),
//     );

//     // Exceptional utilisation comes from the Exceptional appraisal and
//     // consolidated PB/RB records, never from the Annual Appraisal_Sheet.
//     const exceptionalAppraisals = await getAllRows(app, "Exceptional_Appraisal_Sheet");
//     const exceptionalBonuses = await getAllRows(app, "Bonus_Details");
//     const masterByEmployeeId = new Map();
//     const masterByRowId = new Map();
//     masterEmployeeRows.forEach((employee) => {
//       const empId = String(firstValue(employee, ["emp_id", "employee_id", "empId"]) || "").trim().toLowerCase();
//       const rowId = idOf(employee);
//       if (empId) masterByEmployeeId.set(empId, employee);
//       if (rowId) masterByRowId.set(rowId, employee);
//     });
//     const employeeIdOf = (row) =>
//       String(firstValue(row, ["emp_id", "employee_id", "employeeId", "empId"]) || "").trim();
//     const masterForExceptionalEmployee = (row) => {
//       const raw = referenceText(firstValue(row, ["employee_id", "employee_master_id", "emp_id"]));
//       const empId = employeeIdOf(row).toLowerCase();
//       return masterByEmployeeId.get(empId) || masterByEmployeeId.get(raw.toLowerCase()) || masterByRowId.get(raw) || null;
//     };
//     const techEdIdForEmployee = (row) => {
//       const master = masterForExceptionalEmployee(row);
//       const raw = referenceText(
//         firstValue(row, ["appraiser_tech_ed", "appraiser_tech_ed_id", "tech_ed_id", "tech_ed"]) ||
//         firstValue(master, ["appraiser_tech_ed", "appraiser_tech_ed_id", "appraiser_teched", "tech_ed_id", "tech_ed"]),
//       );
//       if (!raw) return "";
//       const parts = raw.split(/\s+-\s+/);
//       const linked = masterByRowId.get(raw) ||
//         masterByEmployeeId.get(parts[0].toLowerCase()) ||
//         masterEmployeeRows.find((employee) =>
//           String(firstValue(employee, ["emp_name", "employee_name", "name"]) || "").trim().toLowerCase() ===
//           (parts.length > 1 ? parts.slice(1).join(" - ") : raw).toLowerCase(),
//         );
//       return String(firstValue(linked, ["emp_id", "employee_id", "empId"]) || parts[0] || raw).trim();
//     };
//     const utilizationByEmployee = new Map();
//     exceptionalBonuses.forEach((row) => {
//       const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
//       if (!exceptionalAliases.has(cycleRef)) return;
//       if (String(row.record_type || "").trim().toUpperCase() !== "CONSOLIDATED") return;
//       const employeeId = employeeIdOf(row).toLowerCase();
//       if (!employeeId) return;
//       utilizationByEmployee.set(employeeId, n(row.budget_delta));
//     });
//     // If a consolidated bonus row has not been saved yet, retain the appraisal
//     // hike amount as the minimum known Exceptional utilisation.
//     exceptionalAppraisals.forEach((row) => {
//       const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
//       if (!exceptionalAliases.has(cycleRef)) return;
//       const employeeId = employeeIdOf(row).toLowerCase();
//       if (!employeeId || utilizationByEmployee.has(employeeId)) return;
//       utilizationByEmployee.set(employeeId, n(row.hike_amount));
//     });
//     const utilizedByTechEd = new Map();
//     for (const [employeeId, utilized] of utilizationByEmployee) {
//       const source = exceptionalAppraisals.find((row) =>
//         exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()) &&
//         employeeIdOf(row).toLowerCase() === employeeId,
//       ) || exceptionalBonuses.find((row) =>
//         exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()) &&
//         employeeIdOf(row).toLowerCase() === employeeId &&
//         String(row.record_type || "").trim().toUpperCase() === "CONSOLIDATED",
//       );
//       if (!source) continue;
//       const techEdId = techEdIdForEmployee(source);
//       if (!techEdId) continue;
//       const key = ownerKey(techEdId);
//       utilizedByTechEd.set(key, (utilizedByTechEd.get(key) || 0) + utilized);
//     }
//     const distributionTable = app.datastore().table(TABLES.distribution);
//     let orgUtilized = 0;
//     for (const row of bundle.techEd) {
//       const techKey = ownerKey(row.appraiser_tech_ed_id);
//       const utilized = utilizedByTechEd.get(techKey) || 0;
//       orgUtilized += utilized;
//       if (Math.abs(n(row.total_utilization) - utilized) > 0.01) {
//         await distributionTable.updateRow({
//           ROWID: row.id,
//           total_utilization: utilized,
//         });
//       }
//       row.total_utilization = utilized;
//     }
//     const master = bundle.master.find((row) =>
//       exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()),
//     );
//     if (master) {
//       if (Math.abs(n(master.budget_utilized) - orgUtilized) > 0.01) {
//         await app.datastore().table(TABLES.master).updateRow({
//           ROWID: master.id,
//           budget_utilized: orgUtilized,
//         });
//       }
//       master.budget_utilized = orgUtilized;
//     }

//     // Comp Manager distribution is intentionally not part of Exceptional Budget.
//     bundle.compManager = [];
//     bundle.employeeRoster = [];
//     bundle.active_appraisal_cycle_id = activeSheetCycleId;
//     bundle.diagnostics = {
//       cycleType: "Exceptional",
//       allocationModel: "fixed-amount",
//       orgBudgetRows: bundle.master.length,
//       techEdAllocations: bundle.techEd.length,
//       exceptionalEmployeesWithUtilization: utilizationByEmployee.size,
//     };
//     return bundle;
//   }

//   const sheetCycleFields = [
//     "cycle_id",
//     "appraisal_cycle_id",
//     "appraisal_cycle_name",
//     "cycleId",
//     "appraisalCycleId",
//     "appraisalCycleName",
//     "cycle",
//     "appraisal_cycle",
//     "appraisal_id",
//     "appraisalId",
//     "cycle_master_id",
//     "appraisal_cycle_master_id",
//   ];
//   const sheetCycleReferences = (row) =>
//     sheetCycleFields
//       .map((field) => cycleReference(row && row[field]))
//       .filter(Boolean)
//       .map((ref) => ref.trim().toLowerCase());
//   const activeSheetCycleAliases = new Set(
//     activeSheetCycle ? cycleAliasesFor(activeSheetCycle) : [],
//   );
//   const cycleScopedSheetRows = activeSheetCycle
//     ? appraisalRows.filter((row) =>
//         sheetCycleReferences(row).some((ref) =>
//           activeSheetCycleAliases.has(ref),
//         ),
//       )
//     : [];
//   // Legacy deployments may have one sheet roster with no cycle key. Use that
//   // only when the Active cycle has no explicitly tagged rows.
//   const hasCycleTaggedSheetRows = appraisalRows.some(
//     (row) => sheetCycleReferences(row).length > 0,
//   );
//   const unscopedSheetRows = appraisalRows.filter(
//     (row) => sheetCycleReferences(row).length === 0,
//   );
//   // Appraisal_Sheet is the generated roster for the active appraisal cycle in
//   // this deployment. Some existing rows store cycle references in legacy formats
//   // that do not exactly match the cycle master ID/name. If strict matching yields
//   // no rows, do not silently treat the roster as empty (which zeroes Org Budget
//   // Base and team headcounts); use the available generated sheet rows instead.
//   let currentAppraisalRows = !activeSheetCycle
//     ? []
//     : cycleScopedSheetRows.length
//       ? cycleScopedSheetRows
//       : !hasCycleTaggedSheetRows
//         ? unscopedSheetRows
//         : [];

//   const employeeKeyFor = (raw) => {
//     const identity = normalizedIdentity(raw);
//     if (!identity) return "";
//     const master =
//       masterByRowId.get(identity) ||
//       masterByEmployee.get(identity) ||
//       masterByName.get(identity);
//     return String(
//       master
//         ? firstValue(master, ["emp_id", "empId", "employee_id"]) || idOf(master)
//         : identity,
//     )
//       .trim()
//       .toLowerCase();
//   };

//   // Location cycles created from an already-configured Annual cycle reuse that
//   // original cycle's Appraisal_Sheet/payroll history. If the new cycle has no
//   // separately tagged sheet rows yet, reuse only the matching location's rows
//   // from the unscoped source cycle; never borrow another location's employees.
//   if (
//     activeSheetCycle &&
//     !currentAppraisalRows.length &&
//     (activeCycleIsLocationScoped ||
//       (hasLocationSelection && !allLocationsSelected))
//   ) {
//     const cycleLocation = locationText(
//       firstValue(activeSheetCycle, [
//         "location",
//         "cycle_location",
//         "cycleLocation",
//       ]),
//     );
//     const currentName = cycleNameOf(activeSheetCycle);
//     const canonicalName = currentName
//       .toLowerCase()
//       .startsWith((cycleLocation + " - ").toLowerCase())
//       ? currentName.slice(cycleLocation.length + 3)
//       : currentName;
//     const sourceCycle = cycleRows.find((candidate) => {
//       const candidateLocation = locationText(
//         firstValue(candidate, ["location", "cycle_location", "cycleLocation"]),
//       );
//       const candidateLocationKey = normalizeLocationKey(candidateLocation);
//       const candidateIsUnscoped =
//         !candidateLocation ||
//         ["all", "alllocations"].includes(candidateLocationKey);
//       return (
//         isReusableSharedSourceCycle(candidate) &&
//         candidateIsUnscoped &&
//         cycleYearOf(candidate) === cycleYearOf(activeSheetCycle) &&
//         cycleNameOf(candidate).toLowerCase() === canonicalName.toLowerCase()
//       );
//     });
//     if (sourceCycle) {
//       const sourceId = cycleIdOf(sourceCycle);
//       const sourceName = cycleNameOf(sourceCycle).toLowerCase();
//       const sourceCycleAliases = new Set(cycleAliasesFor(sourceCycle));
//       currentAppraisalRows = appraisalRows.filter((row) => {
//         const references = sheetCycleReferences(row);
//         if (!references.some((reference) => sourceCycleAliases.has(reference)))
//           return false;
//         const empId = employeeKeyFor(
//           firstValue(row, ["emp_id", "empId", "employee_id", "employeeId"]),
//         );
//         const masterRow = masterByEmployee.get(empId) || {};
//         const rawEmployeeLocation =
//           firstValue(row, [
//             "location",
//             "work_location",
//             "location_name",
//             "location_code",
//           ]) ||
//           firstValue(masterRow, [
//             "location",
//             "work_location",
//             "location_name",
//             "location_code",
//           ]);
//         return locationAliases.has(
//           normalizeLocationKey(locationText(rawEmployeeLocation)),
//         );
//       });
//     }
//   }

//   // Scope roster membership to this function's Appraisal_Sheet read. The
//   // similarly named appraisalById map belongs to readEmployeeRoster and is
//   // not in scope here.
//   const appraisalEmployeeIds = new Set(
//     currentAppraisalRows
//       .map((row) => {
//         const rawId = String(
//           firstValue(row, [
//             "emp_id",
//             "empId",
//             "employee_id",
//             "employeeId",
//             "employee_id_text",
//           ]) || idOf(row),
//         ).trim();
//         return employeeKeyFor(rawId);
//       })
//       .filter(Boolean),
//   );
//   const cycleReferenceForRow = (row) =>
//     cycleReference(
//       firstValue(row, [
//         "appraisal_cycle_name",
//         "appraisal_cycle_id",
//         "appraisalCycleId",
//         "cycle_id",
//         "appraisalCycleName",
//         "cycle_name",
//       ]),
//     );
//   const currentCycleFor = (cycleId) =>
//     cycleById.get(String(cycleId)) ||
//     cycleByName.get(String(cycleId).toLowerCase()) ||
//     null;
//   const cycleMatchesEmployeeLocation = (
//     cycle,
//     employeeMasterRow,
//     fallbackLocation = "",
//   ) => {
//     const masterLocationValues = [
//       "location",
//       "work_location",
//       "location_name",
//       "location_code",
//       "emp_location",
//       "system_location",
//       "location_id",
//       "work_location_id",
//       "system_location_id",
//     ]
//       .map((field) =>
//         normalizeLocationKey(
//           locationText(firstValue(employeeMasterRow, [field])),
//         ),
//       )
//       .filter(Boolean);
//     const employeeLocationAliases = new Set(masterLocationValues);
//     if (employeeLocationAliases.size) {
//       const locationRecord = locationRows.find((location) => {
//         const aliases = [
//           firstValue(location, ["location_name", "name", "location"]),
//           firstValue(location, ["location_code", "code", "short_code"]),
//           idOf(location),
//         ].map(normalizeLocationKey);
//         return masterLocationValues.some((masterAlias) =>
//           aliases.includes(masterAlias),
//         );
//       });
//       if (locationRecord) {
//         [
//           firstValue(locationRecord, ["location_name", "name", "location"]),
//           firstValue(locationRecord, ["location_code", "code", "short_code"]),
//           idOf(locationRecord),
//         ]
//           .map(normalizeLocationKey)
//           .filter(Boolean)
//           .forEach((alias) => employeeLocationAliases.add(alias));
//       }
//     } else if (fallbackLocation) {
//       employeeLocationAliases.add(normalizeLocationKey(fallbackLocation));
//     }
//     const candidateLocation = normalizeLocationKey(
//       locationText(
//         firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
//       ),
//     );
//     return (
//       !candidateLocation ||
//       ["all", "alllocations"].includes(candidateLocation) ||
//       employeeLocationAliases.has(candidateLocation)
//     );
//   };
//   const previousCycleFor = (cycleId, employeeMasterRow = {}) => {
//     const current = currentCycleFor(cycleId);
//     if (!current) return null;
//     const currentLocation = locationText(
//       firstValue(current, ["location", "cycle_location", "cycleLocation"]),
//     );
//     const currentName = cycleNameOf(current);
//     const canonicalName =
//       currentLocation &&
//       currentName
//         .toLowerCase()
//         .startsWith((currentLocation + " - ").toLowerCase())
//         ? currentName.slice(currentLocation.length + 3)
//         : currentName;
//     // A location-specific Annual 2027 cycle continues the original Annual 2027
//     // source cycle. Reuse that same-year source before considering older cycles.
//     if (currentLocation && canonicalName) {
//       const sameYearSource = cycleRows.find((candidate) => {
//         const candidateLocation = locationText(
//           firstValue(candidate, [
//             "location",
//             "cycle_location",
//             "cycleLocation",
//           ]),
//         ).toLowerCase();
//         const candidateIsUnscoped =
//           !candidateLocation ||
//           ["all", "all locations", "alllocations"].includes(candidateLocation);
//         return (
//           isReusableSharedSourceCycle(candidate) &&
//           candidateIsUnscoped &&
//           cycleYearOf(candidate) === cycleYearOf(current) &&
//           cycleNameOf(candidate).toLowerCase() === canonicalName.toLowerCase()
//         );
//       });
//       if (sameYearSource) return sameYearSource;
//     }
//     const earlier = cycleRows
//       .filter(
//         (cycle) =>
//           isHistoricalCycle(cycle) &&
//           /\bannual\b/i.test(cycleNameOf(cycle)) &&
//           !/new[\s_-]*joiners?/i.test(cycleNameOf(cycle)),
//       )
//       .filter(
//         (cycle) =>
//           isPreviousCycleOf(cycle, current) &&
//           cycleMatchesEmployeeLocation(
//             cycle,
//             employeeMasterRow,
//             currentLocation,
//           ),
//       )
//       .sort((a, b) => cycleRank(b) - cycleRank(a));
//     return earlier[0] || null;
//   };
//   const historyRowsByCycleAndEmployee = new Map();
//   payrollRows.forEach((historyRow) => {
//     const employeeKey = employeeKeyFor(
//       firstValue(historyRow, ["emp_id", "employee_id", "emp_code", "empId"]),
//     );
//     const cycleRef = cycleReferenceForRow(historyRow);
//     const referencedCycle =
//       cycleById.get(cycleRef) || cycleByName.get(cycleRef.toLowerCase());
//     const cycleKey = referencedCycle
//       ? cycleIdOf(referencedCycle) || cycleNameOf(referencedCycle).toLowerCase()
//       : cycleRef.toLowerCase();
//     if (!employeeKey || !cycleKey) return;
//     const key = cycleKey + "::" + employeeKey;
//     // Match Appraisal Sheet enrichment: a newer blank/invalid payroll row must
//     // not hide an older usable Total CTC with Rewards for the same employee/cycle.
//     if (previousCtc(historyRow) === null) return;
//     const previous = historyRowsByCycleAndEmployee.get(key);
//     const rowTime = String(
//       historyRow.MODIFIEDTIME ||
//         historyRow.CREATEDTIME ||
//         historyRow.ROWID ||
//         "",
//     );
//     const previousTime = previous
//       ? String(
//           previous.MODIFIEDTIME || previous.CREATEDTIME || previous.ROWID || "",
//         )
//       : "";
//     if (
//       !previous ||
//       rowTime.localeCompare(previousTime, undefined, { numeric: true }) >= 0
//     )
//       historyRowsByCycleAndEmployee.set(key, historyRow);
//   });

//   // Keep a separate latest-payroll index for previous-year bonus fields.
//   // A payroll row can have valid PB/RB values even when its CTC total/components
//   // are blank, so do not discard it using the CTC-only validation above.
//   const payrollRowsByCycleAndEmployee = new Map();
//   payrollRows.forEach((historyRow) => {
//     const employeeKey = employeeKeyFor(
//       firstValue(historyRow, ["emp_id", "employee_id", "emp_code", "empId"]),
//     );
//     const cycleRef = cycleReferenceForRow(historyRow);
//     const referencedCycle =
//       cycleById.get(cycleRef) || cycleByName.get(cycleRef.toLowerCase());
//     const cycleKey = referencedCycle
//       ? cycleIdOf(referencedCycle) || cycleNameOf(referencedCycle).toLowerCase()
//       : cycleRef.toLowerCase();
//     if (!employeeKey || !cycleKey) return;
//     const key = cycleKey + "::" + employeeKey;
//     const previous = payrollRowsByCycleAndEmployee.get(key);
//     const rowTime = String(
//       historyRow.MODIFIEDTIME ||
//         historyRow.CREATEDTIME ||
//         historyRow.ROWID ||
//         "",
//     );
//     const previousTime = previous
//       ? String(
//           previous.MODIFIEDTIME || previous.CREATEDTIME || previous.ROWID || "",
//         )
//       : "";
//     if (
//       !previous ||
//       rowTime.localeCompare(previousTime, undefined, { numeric: true }) >= 0
//     ) {
//       payrollRowsByCycleAndEmployee.set(key, historyRow);
//     }
//   });

//   // The active / previous cycle is the same for every row: work it out once
//   // (it was recomputed - a cycle sort included - for each of thousands of rows).
//   // The selected location's Budget_Master-linked Active cycle is the
//   // only valid current cycle for this request. Never choose the first Active
//   // cycle globally: several location cycles are intentionally Active together.
//   const activeCycleRow = activeSheetCycle || null;
//   const currentCycleId =
//     cycleIdOf(activeCycleRow) ||
//     String(bundle.master[0]?.appraisal_cycle_id || "");
//   const currentCycle = currentCycleFor(currentCycleId);
//   const currentCycleName = cycleNameOf(currentCycle) || currentCycleId;
//   const currentYearFull = currentCycleName.match(/(?:19|20)\d{2}/);
//   const currentYearShort = currentCycleName.match(
//     /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-\s]*(\d{2})/i,
//   );
//   const currentYear = currentYearFull
//     ? currentYearFull[0]
//     : currentYearShort
//       ? "20" + currentYearShort[1]
//       : currentCycleName;

//   // ---------------------------------------------------------------------
//   // Appraisal Sheet parity: "Previous Total Rewards".
//   //
//   // Org Budget Base MUST equal the sum of the Previous Total Rewards column
//   // shown on the Appraisal Sheet. The sheet (employeesapi) resolves that
//   // number per employee as:
//   //   1. shared-source-cycle payroll (location cycles), if its CTC > 0
//   //   2. same-year archived New Joiner payroll, if its CTC > 0
//   //   3. the employee's top-ranked archived PREVIOUS cycle payroll of ANY
//   //      type (latest row of that cycle; a blank latest row is NOT skipped)
//   //   4. the sheet row's own current Total CTC with Rewards
//   // Earlier code here used its own chain (Annual-only previous cycle, older
//   // payroll rows skipping blanks, current-cycle payroll, stale stored sheet
//   // value...), which drifted from the sheet and inflated the base.
//   // ---------------------------------------------------------------------
//   const parityCurrentCycle = activeCycleRow || currentCycle || null;
//   const parityCurrentId = String(currentCycleId || "").trim();
//   const parityCurrentRank = parityCurrentCycle
//     ? cycleRank(parityCurrentCycle)
//     : 0;
//   const parityCurrentIsExceptional = Boolean(
//     parityCurrentCycle &&
//     /\bexceptional\b/i.test(cycleNameOf(parityCurrentCycle)),
//   );
//   const parityYearOf = (cycle) =>
//     (cycleNameOf(cycle).match(/(?:19|20)\d{2}/) || [""])[0];
//   const parityLocationText = (raw) => {
//     if (raw && typeof raw === "object") {
//       return String(
//         raw.location_name ||
//           raw.location_code ||
//           raw.name ||
//           raw.display_value ||
//           raw.value ||
//           raw.ROWID ||
//           raw.rowid ||
//           raw.id ||
//           "",
//       ).trim();
//     }
//     return String(raw || "").trim();
//   };
//   const parityLocationOf = (cycle) =>
//     parityLocationText(
//       firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
//     ).toLowerCase();
//   const parityLocationAliases = (raw) => {
//     const value = parityLocationText(raw);
//     if (!value) return new Set();
//     const key = (item) => normalizeLocationKey(item);
//     const candidates = new Set(
//       [key(value), ...value.split(/[\s,;|\/()\[\]{}-]+/).map(key)].filter(
//         Boolean,
//       ),
//     );
//     const aliases = new Set(candidates);
//     locationRows.forEach((location) => {
//       const rowAliases = [
//         firstValue(location, ["location_name", "name", "location"]),
//         firstValue(location, ["location_code", "code", "short_code"]),
//         idOf(location),
//       ]
//         .map(key)
//         .filter(Boolean);
//       if (rowAliases.some((alias) => candidates.has(alias))) {
//         rowAliases.forEach((alias) => aliases.add(alias));
//       }
//     });
//     return aliases;
//   };
//   const parityIsUnscoped = (location) =>
//     !location || ["all", "all locations", "alllocations"].includes(location);
//   const parityCanonicalName = (cycle) => {
//     const name = cycleNameOf(cycle);
//     const location = locationText(
//       firstValue(cycle, ["location", "cycle_location", "cycleLocation"]),
//     );
//     const prefix = location ? location + " - " : "";
//     if (prefix && name.toLowerCase().startsWith(prefix.toLowerCase()))
//       return name.slice(prefix.length).trim().toLowerCase();
//     return name
//       .replace(/^All Locations\s+-\s+/i, "")
//       .trim()
//       .toLowerCase();
//   };
//   const parityCurrentLocation = parityLocationOf(parityCurrentCycle);
//   const paritySharedSourceCycle =
//     parityCurrentCycle &&
//     parityCurrentLocation &&
//     !parityIsUnscoped(parityCurrentLocation)
//       ? cycleRows.find(
//           (candidate) =>
//             parityIsUnscoped(parityLocationOf(candidate)) &&
//             isHistoricalCycle(candidate) &&
//             parityYearOf(candidate) === parityYearOf(parityCurrentCycle) &&
//             parityCanonicalName(candidate) ===
//               parityCanonicalName(parityCurrentCycle),
//         ) || null
//       : null;
//   const paritySharedSourceId = paritySharedSourceCycle
//     ? cycleIdOf(paritySharedSourceCycle)
//     : "";
//   const parityIsPreviousCycle = (cycle, rank) => {
//     if (parityCurrentRank <= 0 || rank < parityCurrentRank) return true;
//     if (!parityCurrentIsExceptional || !cycle) return false;
//     if (cycleIdOf(cycle) === parityCurrentId) return false;
//     const year = Number(parityYearOf(cycle));
//     return (
//       /\bannual\b/i.test(cycleNameOf(cycle)) &&
//       year > 0 &&
//       year <= Number(currentYear)
//     );
//   };
//   const parityEmployeeLocations = (masterRow) => {
//     const aliases = new Set();
//     [
//       "location",
//       "location_name",
//       "location_code",
//       "work_location",
//       "emp_location",
//       "system_location",
//       "location_id",
//       "work_location_id",
//       "system_location_id",
//     ].forEach((field) => {
//       parityLocationAliases(firstValue(masterRow, [field])).forEach((alias) =>
//         aliases.add(alias),
//       );
//     });
//     if (aliases.size) return aliases;
//     return parityLocationAliases(parityCurrentLocation);
//   };
//   const parityLocationMatches = (cycle, masterRow) => {
//     const location = parityLocationOf(cycle);
//     if (parityIsUnscoped(location)) return true;
//     const cycleAliases = parityLocationAliases(location);
//     const employeeAliases = parityEmployeeLocations(masterRow);
//     return [...cycleAliases].some((alias) => employeeAliases.has(alias));
//   };
//   // employee key -> Map(cycle id -> latest payroll row of that cycle)
//   const parityPayrollByEmployee = new Map();
//   payrollRows.forEach((record) => {
//     const employeeKey = employeeKeyFor(
//       firstValue(record, ["emp_id", "employee_id", "emp_code", "empId"]),
//     );
//     const cycleRef = cycleReferenceForRow(record);
//     if (!employeeKey || !cycleRef) return;
//     const cycle =
//       cycleById.get(cycleRef) || cycleByName.get(cycleRef.toLowerCase());
//     if (!cycle) return;
//     const cycleKey = cycleIdOf(cycle) || cycleRef;
//     const rowTime = String(
//       record.MODIFIEDTIME || record.CREATEDTIME || record.ROWID || "",
//     );
//     const perCycle = parityPayrollByEmployee.get(employeeKey) || new Map();
//     const existing = perCycle.get(cycleKey);
//     if (
//       !existing ||
//       rowTime.localeCompare(existing.rowTime, undefined, { numeric: true }) > 0
//     )
//       perCycle.set(cycleKey, { row: record, rowTime, cycle, cycleKey });
//     parityPayrollByEmployee.set(employeeKey, perCycle);
//   });
//   const parityNewestFirst = (a, b) =>
//     cycleRank(b.cycle) - cycleRank(a.cycle) ||
//     b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true });
//   // Returns { value, source } exactly as the Appraisal Sheet would show it.
//   const sheetParityPreviousCtc = (employeeKey, masterRow, sheetRowCtc) => {
//     const items = Array.from(
//       (parityPayrollByEmployee.get(employeeKey) || new Map()).values(),
//     ).map((item) => ({
//       ...item,
//       locationMatches: parityLocationMatches(item.cycle, masterRow),
//     }));
//     const sharedSource = paritySharedSourceId
//       ? items
//           .filter((item) => item.cycleKey === paritySharedSourceId)
//           .sort((a, b) =>
//             b.rowTime.localeCompare(a.rowTime, undefined, { numeric: true }),
//           )[0] || null
//       : null;
//     const sameYearNewJoiner =
//       items
//         .filter(
//           (item) =>
//             item.locationMatches &&
//             /new[\s_-]*joiners?/i.test(cycleNameOf(item.cycle)) &&
//             parityYearOf(item.cycle) !== "" &&
//             parityYearOf(item.cycle) === String(currentYear) &&
//             isHistoricalCycle(item.cycle) &&
//             !["cancelled", "canceled"].includes(
//               String(
//                 firstValue(item.cycle, [
//                   "status",
//                   "cycle_status",
//                   "appraisal_status",
//                 ]) || "",
//               )
//                 .trim()
//                 .toLowerCase(),
//             ),
//         )
//         .sort(parityNewestFirst)[0] || null;
//     const priorAnnual =
//       items
//         .filter(
//           (item) =>
//             item.locationMatches &&
//             /\bannual\b/i.test(cycleNameOf(item.cycle)) &&
//             parityIsPreviousCycle(item.cycle, cycleRank(item.cycle)) &&
//             isHistoricalCycle(item.cycle),
//         )
//         .sort(parityNewestFirst)[0] || null;
//     // Top-ranked archived previous cycle of any type (sheet's historyByEmployee).
//     const prior =
//       items
//         .filter(
//           (item) =>
//             item.cycleKey !== parityCurrentId &&
//             item.locationMatches &&
//             isHistoricalCycle(item.cycle) &&
//             parityIsPreviousCycle(item.cycle, cycleRank(item.cycle)),
//         )
//         .sort(parityNewestFirst)[0] || null;
//     const currentPayroll = (
//       parityPayrollByEmployee.get(employeeKey) || new Map()
//     ).get(parityCurrentId);
//     const selectedPayrollRow =
//       sharedSource?.row ||
//       sameYearNewJoiner?.row ||
//       priorAnnual?.row ||
//       currentPayroll?.row ||
//       null;
//     const selectedCtc = selectedPayrollRow
//       ? previousCtc(selectedPayrollRow)
//       : null;
//     if (sharedSource && selectedCtc !== null && selectedCtc > 0)
//       return { value: selectedCtc, source: "shared" };
//     if (sameYearNewJoiner && selectedCtc !== null && selectedCtc > 0)
//       return { value: selectedCtc, source: "new-joiner" };
//     const priorCtc = prior ? previousCtc(prior.row) : null;
//     if (priorCtc !== null && priorCtc > 0)
//       return { value: priorCtc, source: "prior" };
//     // Payroll history exists but its total is blank: the sheet shows the row's
//     // own current CTC and does not reach back to an older payroll row.
//     const hasHistory = Boolean(sharedSource || sameYearNewJoiner || prior);
//     return {
//       value: sheetRowCtc,
//       source: hasHistory ? "current-after-history" : "current",
//     };
//   };

//   const appraisalByEmployee = new Map();
//   currentAppraisalRows.forEach((row) => {
//     const rawEmployeeId = String(
//       firstValue(row, [
//         "emp_id",
//         "empId",
//         "employee_id",
//         "employeeId",
//         "employee_id_text",
//       ]) || idOf(row),
//     ).trim();
//     const employeeId = employeeKeyFor(rawEmployeeId);
//     if (!employeeId) return;
//     const techEdFields = [
//       "appraiser_tech_ed",
//       "appraiser_tech_ed_appraisal_sheet",
//       "appraiser_tech_ed_row_id",
//       "appraiser_tech_ed_id",
//       "appraiser_tech_ed",
//       "appraiser_teched",
//       "appraiserTechED",
//       "appraiserTechEd",
//       "tech_ed",
//       "tech_ed_id",
//       "techED",
//       "techEd",
//     ];
//     const masterRow = masterByEmployee.get(employeeId) || {};
//     // Prior cycle is employee-location specific: one location's archived cycle
//     // must never become another location's payroll/history source.
//     const previousCycle = previousCycleFor(currentCycleId, masterRow);
//     const previousCycleId = previousCycle
//       ? cycleIdOf(previousCycle) || cycleNameOf(previousCycle).toLowerCase()
//       : "";
//     const rawTechEd = referenceText(
//       firstValue(row, techEdFields) ||
//         firstValue(masterRow, techEdFields) ||
//         "",
//     );
//     const techEd = resolvePersonId(rawTechEd);
//     const rawCompManager = referenceText(
//       firstValue(row, [
//         "delegation_comp_manager",
//         "delegation_comp_manager_id",
//         "comp_manager",
//         "comp_manager_id",
//         "comp_manager_name",
//         "comp_manager_emp_id",
//         "compManager",
//         "compManagerId",
//       ]) ||
//         firstValue(masterRow, [
//           "delegation_comp_manager",
//           "delegation_comp_manager_id",
//           "comp_manager",
//           "director",
//         ]) ||
//         "",
//     );
//     // Budget_Distribution_Comp stores the stable Employee ID. Appraisal
//     // Sheet may hold a lookup ROWID or a display label, so resolve it before
//     // building Tech-Ed + Comp Manager allocation keys.
//     const compManager = resolvePersonId(rawCompManager);
//     const managerLookup = rawCompManager.split(/\s+-\s+/)[0].trim();
//     const managerRow =
//       masterByRowId.get(rawCompManager) ||
//       masterByEmployee.get(managerLookup.toLowerCase()) ||
//       masterByRowId.get(managerLookup) ||
//       masterByName.get(rawCompManager.toLowerCase());
//     const managerId = String(
//       managerRow
//         ? firstValue(managerRow, ["emp_id", "empId", "employee_id"])
//         : "",
//     ).trim();
//     const managerName = String(
//       managerRow
//         ? firstValue(managerRow, ["emp_name", "employee_name", "name"])
//         : "",
//     ).trim();
//     const compManagerDisplay =
//       managerId && managerName
//         ? managerId + " - " + managerName
//         : managerName || rawCompManager;
//     const historyKey = previousCycleId + "::" + employeeId;
//     const previousRecord = previousCycle
//       ? historyRowsByCycleAndEmployee.get(historyKey) ||
//         historyRowsByCycleAndEmployee.get(
//           cycleNameOf(previousCycle).toLowerCase() + "::" + employeeId,
//         )
//       : null;
//     const previousPayrollRecord = previousCycle
//       ? payrollRowsByCycleAndEmployee.get(historyKey) ||
//         payrollRowsByCycleAndEmployee.get(
//           cycleNameOf(previousCycle).toLowerCase() + "::" + employeeId,
//         )
//       : null;
//     // Match employeesapi's per-employee CTC source order. Employees who joined
//     // during this appraisal year use their same-year closed New Joiner payroll
//     // record first; all others use their latest closed Annual payroll record.
//     const sameYearNewJoinerPayrollRecord =
//       cycleRows
//         .filter((candidate) => {
//           const candidateName = cycleNameOf(candidate);
//           const candidateYear = cycleYearOf(candidate);
//           const candidateStatus = String(candidate.status || "")
//             .trim()
//             .toLowerCase();
//           const hidden = [true, 1, "true", "1", "yes"].includes(
//             typeof candidate.hidden === "string"
//               ? candidate.hidden.trim().toLowerCase()
//               : candidate.hidden,
//           );
//           // Same-year New Joiner payroll is a historical source only after the
//           // cycle is explicitly archived.
//           return (
//             /new[\s_-]*joiners?/i.test(candidateName) &&
//             candidateYear === currentYear &&
//             cycleMatchesEmployeeLocation(
//               candidate,
//               masterRow,
//               activeCycleIsLocationScoped ? activeCycleLocation : "",
//             ) &&
//             isHistoricalCycle(candidate) &&
//             !hidden &&
//             !["cancelled", "canceled"].includes(candidateStatus)
//           );
//         })
//         .map((candidate) => {
//           const candidateId = cycleIdOf(candidate);
//           const candidateName = cycleNameOf(candidate).toLowerCase();
//           const payroll =
//             payrollRowsByCycleAndEmployee.get(
//               candidateId + "::" + employeeId,
//             ) ||
//             payrollRowsByCycleAndEmployee.get(
//               candidateName + "::" + employeeId,
//             );
//           return payroll
//             ? { cycle: candidate, payroll, value: previousCtc(payroll) }
//             : null;
//         })
//         .filter((item) => item && item.value !== null && item.value > 0)
//         .sort((a, b) => cycleRank(b.cycle) - cycleRank(a.cycle))[0] || null;
//     // PB/RB source remains the employee's prior closed payroll, with the
//     // current-cycle upload as fallback for New Joiners.
//     const currentCyclePayrollRecord =
//       payrollRowsByCycleAndEmployee.get(currentCycleId + "::" + employeeId) ||
//       payrollRowsByCycleAndEmployee.get(
//         cycleNameOf(activeCycleRow).toLowerCase() + "::" + employeeId,
//       ) ||
//       null;
//     const bonusPayrollRecord =
//       previousPayrollRecord || currentCyclePayrollRecord;
//     const currentCtcValue = currentCtc(row);
//     const sheetPreviousRaw = firstValue(row, [
//       "Previous_Appraisal_total_CTC_with_rewards",
//       "previous_appraisal_total_ctc_with_rewards",
//       "previous_year_CTC_with_rewards",
//       "previousAppraisalTotalCtcWithRewards",
//     ]);
//     const sheetPreviousCtc =
//       sheetPreviousRaw === "" ||
//       sheetPreviousRaw === null ||
//       sheetPreviousRaw === undefined
//         ? null
//         : n(sheetPreviousRaw);
//     // Reconstruct the grid's previous total rewards from the same payroll
//     // history source. A stored sheet value is only a legacy fallback when no
//     // usable payroll source exists; it must not override current history.
//     const currentCyclePayrollCtc = currentCyclePayrollRecord
//       ? previousCtc(currentCyclePayrollRecord)
//       : null;
//     // Match employeesapi's live Appraisal Sheet resolver: a matching shared
//     // source payroll wins; otherwise same-year New Joiner payroll, then the
//     // latest earlier Archived Annual payroll. previousCycleFor() may also
//     // return an older Annual cycle, so do not automatically put that record
//     // ahead of a same-year New Joiner record.
//     const previousPayrollCtc = previousPayrollRecord
//       ? previousCtc(previousPayrollRecord)
//       : null;
//     const previousCycleLocation = String(
//       firstValue(previousCycle, [
//         "location",
//         "cycle_location",
//         "cycleLocation",
//       ]) || "",
//     ).trim();
//     const currentCanonicalName = cycleNameOf(activeCycleRow)
//       .toLowerCase()
//       .startsWith((activeCycleLocation + " - ").toLowerCase())
//       ? cycleNameOf(activeCycleRow)
//           .slice(activeCycleLocation.length + 3)
//           .toLowerCase()
//       : cycleNameOf(activeCycleRow).toLowerCase();
//     const previousCycleIsSharedSource =
//       activeCycleIsLocationScoped &&
//       (!previousCycleLocation ||
//         ["all", "all locations", "alllocations"].includes(
//           previousCycleLocation.toLowerCase(),
//         )) &&
//       cycleYearOf(previousCycle) === cycleYearOf(activeCycleRow) &&
//       cycleNameOf(previousCycle).toLowerCase() === currentCanonicalName &&
//       isReusableSharedSourceCycle(previousCycle);
//     const sheetParity = sheetParityPreviousCtc(
//       employeeId,
//       masterRow,
//       currentCtcValue,
//     );
//     // Use the Appraisal Sheet's own resolution whenever it produced a usable
//     // number; the legacy chain below only fills genuinely empty cases.
//     // Employees with no usable payroll history ("current" source) keep the
//     // stored/current fallback below: the sheet persists its displayed value
//     // for them, so the stored column already equals what the sheet shows.
//     const parityCtc =
//       sheetParity.source !== "current" &&
//       Number.isFinite(sheetParity.value) &&
//       sheetParity.value > 0
//         ? sheetParity.value
//         : null;
//     const payrollCtcFallback =
//       parityCtc ??
//       (previousCycleIsSharedSource && previousPayrollCtc > 0
//         ? previousPayrollCtc
//         : null) ??
//       sameYearNewJoinerPayrollRecord?.value ??
//       previousPayrollCtc ??
//       (previousRecord ? previousCtc(previousRecord) : null) ??
//       currentCyclePayrollCtc ??
//       (sheetPreviousCtc !== null && sheetPreviousCtc > 0
//         ? sheetPreviousCtc
//         : null) ??
//       (currentCtcValue > 0 ? currentCtcValue : null) ??
//       (currentCtc(masterRow) > 0 ? currentCtc(masterRow) : null);
//     // Keep the Appraisal Sheet's displayed Previous Total CTC with Rewards
//     // sourced from the resolved payroll history. This value may differ from the
//     // generated row's stored snapshot after later payroll enrichment.
//     const previousAppraisalCtc =
//       Number.isFinite(Number(payrollCtcFallback)) &&
//       Number(payrollCtcFallback) > 0
//         ? Number(payrollCtcFallback)
//         : sheetPreviousCtc !== null && sheetPreviousCtc > 0
//           ? sheetPreviousCtc
//           : 0;
//     // Budget Master must use the same resolved Previous Total CTC with
//     // Rewards value that the Appraisal Sheet displays. For location-specific
//     // cycles, this can be newer than a stale value stored on the generated
//     // sheet row (for example, the shared archived Annual payroll source).
//     const budgetBaseValue = previousAppraisalCtc;
//     const lastAppraisalLabel = sameYearNewJoinerPayrollRecord
//       ? cycleNameOf(sameYearNewJoinerPayrollRecord.cycle)
//       : previousRecord
//         ? cycleNameOf(previousCycle)
//         : "New - " + currentYear;
//     const basePay = n(
//       firstValue(row, [
//         "previous_year_base_pay",
//         "previousYearBasePay",
//         "last_year_base_pay",
//         "lastYearBasePay",
//         "previous_annual_base_pay",
//         "previousAnnualBasePay",
//         "current_annual_base_pay",
//         "currentAnnualBasePay",
//         "current_base_pay",
//         "currentBasePay",
//         "base_pay",
//         "basePay",
//         "annual_base_pay",
//         "annualBasePay",
//       ]),
//     );
//     const allocatedPB = n(
//       firstValue(row, [
//         "allocated_pb_amount",
//         "allocatedPBAmount",
//         "pb_to_be_paid",
//         "pbToBePaid",
//         "target_pb_allocated_for_may",
//         "targetPBAllocatedForMay",
//         "allocated_pb",
//         "allocatedPB",
//         "total_pb",
//         "totalPB",
//       ]),
//     );
//     // The generated Appraisal_Sheet row is the exact roster/value set shown
//     // to HR. Prefer its eligibility/status fields when present; Employee_Master
//     // can be stale after the cycle eligibility step has generated the sheet.
//     const sheetEligibilityRaw = String(
//       firstValue(row, [
//         "eligibility",
//         "eligible_status",
//         "eligibility_status",
//         "eligible",
//       ]) || "",
//     ).trim();
//     const rawEligibility = String(
//       sheetEligibilityRaw ||
//         firstValue(masterRow, [
//           "eligibility",
//           "eligible_status",
//           "eligibility_status",
//           "eligible",
//         ]) ||
//         "",
//     )
//       .trim()
//       .toLowerCase()
//       .replace(/[ _-]+/g, "");
//     const masterStatus = String(
//       firstValue(masterRow, ["emp_status", "status", "employee_status"]) || "",
//     )
//       .trim()
//       .toLowerCase();
//     // The generated Appraisal_Sheet status is authoritative when populated,
//     // because it is the roster for this cycle. Fall back to Employee_Master only
//     // for legacy sheet rows without a status; this still excludes employees
//     // whose master record was made Inactive before the sheet captured status.
//     const rawStatus = String(
//       firstValue(row, ["emp_status", "status", "employee_status"]) ||
//         firstValue(masterRow, ["emp_status", "status", "employee_status"]) ||
//         "",
//     )
//       .trim()
//       .toLowerCase();
//     const sheetEligibilityExplicit = Boolean(sheetEligibilityRaw);
//     const explicitEligible = ["eligible", "yes", "true", "1"].includes(
//       rawEligibility,
//     );
//     // Match employeesapi/Appraisal Sheet: Active AND explicitly Eligible.
//     // Blank eligibility is not an implicit yes.
//     const eligible = rawStatus === "active" && explicitEligible;
//     const amount = (aliases) => n(firstNonZeroValue(row, aliases));
//     const currentHike = amount([
//       "hike_amount",
//       "hikeAmount",
//       "current_hike_amount",
//     ]);
//     const previousHike = amount([
//       "previous_year_hike_amount",
//       "previousYearHikeAmount",
//       "previous_hike_amount",
//       "last_year_hike_amount",
//     ]);
//     const currentPerformance = amount([
//       "new_pb_to_be_offered",
//       "newPBToBeOffered",
//       "current_performance_bonus",
//       "performance_bonus_current_year",
//       "target_pb_allocated_for_may",
//       "targetPBAllocatedForMay",
//       "allocated_pb_amount",
//       "allocatedPBAmount",
//       "target_pb_next_year",
//       "targetPBNextYear",
//     ]);
//     const currentRetention = amount([
//       "new_rb",
//       "newRB",
//       "current_retention_bonus",
//       "retention_bonus_current_year",
//     ]);
//     const currentJoining = amount([
//       "joining_bonus",
//       "joiningBonus",
//       "current_joining_bonus",
//     ]);
//     // PB/RB to be paid are historical amounts. Read them only from the
//     // employee's latest prior Closed/Archived/Completed Payroll_Data row;
//     // current Appraisal_Sheet values belong to this cycle and must not leak
//     // into the previous-year fields.
//     const previousPerformance = bonusPayrollRecord
//       ? n(
//           firstValue(bonusPayrollRecord, [
//             "pb_to_be_paid",
//             "pbToBePaid",
//             "previous_year_performance_bonus",
//             "previous_year_pb",
//             "previous_pb",
//             "performance_bonus",
//             "performance_bonus_amount",
//             "target_pb_allocated_for_may",
//             "targetPBAllocatedForMay",
//             "allocated_pb_amount",
//             "allocatedPBAmount",
//             "allocated_pb",
//             "total_pb",
//             "totalPB",
//           ]),
//         )
//       : 0;
//     const previousRetention = bonusPayrollRecord
//       ? n(
//           firstValue(bonusPayrollRecord, [
//             "rb_to_be_paid",
//             "rbToBePaid",
//             "previous_year_retention_bonus",
//             "previous_year_rb",
//             "previous_rb",
//             "retention_bonus",
//             "retention_bonus_amount",
//             "new_rb",
//             "newRB",
//           ]),
//         )
//       : 0;
//     const previousJoining = amount([
//       "previous_year_joining_bonus",
//       "previous_year_jb",
//       "previous_joining_bonus",
//       "joining_bonus_previous_year",
//     ]);
//     const lastYearExpenses =
//       basePay +
//       previousHike +
//       previousPerformance +
//       previousRetention +
//       previousJoining;
//     const personName = String(
//       firstValue(masterRow, ["emp_name", "employee_name", "name"]) ||
//         firstValue(row, ["name", "emp_name", "employee_name"]) ||
//         employeeId,
//     ).trim();
//     // Keep one current Appraisal_Sheet row per employee and include only the
//     // fields the Tech-Ed budget page needs; this avoids a second full table scan
//     // and avoids relying on employee-screen field permissions for money fields.
//     appraisalByEmployee.set(employeeId, {
//       employeeId,
//       in_appraisal_sheet: appraisalEmployeeIds.has(
//         String(employeeId).trim().toLowerCase(),
//       ),
//       employee_master_row_id: idOf(masterRow),
//       emp_id: String(
//         firstValue(row, ["emp_id", "empId", "employee_id"]) ||
//           firstValue(masterRow, ["emp_id", "employee_id"]) ||
//           employeeId,
//       ).trim(),
//       name: personName,
//       techEd,
//       appraiser_tech_ed: techEd,
//       appraiser_tech_ed_appraisal_sheet: techEd,
//       compManager,
//       comp_manager: rawCompManager,
//       comp_manager_display: compManagerDisplay,
//       eligible,
//       sheet_eligibility_explicit: sheetEligibilityExplicit,
//       status: rawStatus,
//       master_status: masterStatus,
//       eligible_status: eligible ? "eligible" : "not eligible",
//       base: previousAppraisalCtc,
//       budget_base_value: budgetBaseValue,
//       // Previous-cycle expense is a separate allocation base: base pay +
//       // previous hike + previous PB/RB/JB for this employee.
//       last_year_expenses: lastYearExpenses,
//       current_ctc: currentCtcValue,
//       // Preserve the Appraisal_Sheet value separately so cycle enrichment
//       // cannot replace the canonical budget base with a blank/current payroll value.
//       sheet_previous_appraisal_ctc: sheetPreviousCtc,
//       previous_appraisal_total_ctc_with_rewards: previousAppraisalCtc,
//       Previous_Appraisal_total_CTC_with_rewards: previousAppraisalCtc,
//       last_appraisal_date: lastAppraisalLabel,
//       last_appraisal_cycle_name: lastAppraisalLabel,
//       hike_amount: currentHike,
//       new_pb_to_be_offered: currentPerformance,
//       current_performance_bonus: currentPerformance,
//       target_pb_allocated_for_may: amount([
//         "target_pb_allocated_for_may",
//         "targetPBAllocatedForMay",
//       ]),
//       allocated_pb_amount: amount(["allocated_pb_amount", "allocatedPBAmount"]),
//       target_pb_next_year: amount(["target_pb_next_year", "targetPBNextYear"]),
//       new_rb: currentRetention,
//       joining_bonus: currentJoining,
//       pb_to_be_paid: previousPerformance,
//       previous_year_performance_bonus: previousPerformance,
//       rb_to_be_paid: previousRetention,
//       previous_year_retention_bonus: previousRetention,
//       previous_year_joining_bonus: previousJoining,
//       // Match Appraisal Sheet BudgetStatsBar exactly:
//       // Consumed = Hike Amount + Allocated PB Amount + New RB.
//       // Do not subtract prior-year bonus payments or include target PB/JB.
//       utilized_amount:
//         currentHike +
//         amount(["allocated_pb_amount", "allocatedPBAmount"]) +
//         currentRetention,
//     });
//   });
//   const employees = Array.from(appraisalByEmployee.values());

//   // Eligibility_List is cycle-scoped. Key by both Employee_Master ROWID and
//   // business Employee ID so foreign-key and legacy rows resolve consistently.
//   const eligibilityByCycleAndEmployee = new Map();
//   eligibilityRows.forEach((record) => {
//     const rawCycleId = cycleReference(
//       firstValue(record, ["appraisal_cycle_id", "cycle_id", "cycleId"]),
//     );
//     const referencedCycle =
//       cycleById.get(rawCycleId) || cycleByName.get(rawCycleId.toLowerCase());
//     const cycleAliases = [
//       rawCycleId,
//       referencedCycle ? cycleIdOf(referencedCycle) : "",
//       referencedCycle ? cycleNameOf(referencedCycle) : "",
//     ]
//       .filter(Boolean)
//       .map((alias) => String(alias).trim().toLowerCase());
//     const masterId = cycleReference(
//       firstValue(record, [
//         "employee_master_id",
//         "employee_master_row_id",
//         "employeeMasterRowId",
//       ]),
//     ).toLowerCase();
//     const empId = employeeKeyFor(
//       firstValue(record, ["emp_id", "employee_id", "emp_code", "empId"]),
//     );
//     const raw = String(
//       firstValue(record, [
//         "eligibility_status",
//         "eligible_status",
//         "eligibility",
//       ]) || "",
//     )
//       .trim()
//       .toLowerCase()
//       .replace(/[ _-]+/g, "");
//     if (!rawCycleId || !raw) return;
//     // Pending/awaiting-criteria records must not silently fall back to the
//     // Employee_Master value; only an explicit Eligible decision participates.
//     const eligible = ["eligible", "yes", "true", "1"].includes(raw);
//     const status = eligible ? "eligible" : "not eligible";
//     cycleAliases.forEach((cycleAlias) => {
//       if (masterId)
//         eligibilityByCycleAndEmployee.set(cycleAlias + "::row:" + masterId, {
//           eligible,
//           status,
//           record,
//         });
//       if (empId)
//         eligibilityByCycleAndEmployee.set(cycleAlias + "::emp:" + empId, {
//           eligible,
//           status,
//           record,
//         });
//     });
//   });
//   const cycleEligibilityFor = (employee, cycleId) => {
//     const rawId = cycleReference(cycleId);
//     const cycle = currentCycleFor(rawId);
//     const aliases = [
//       rawId,
//       cycle ? cycleIdOf(cycle) : "",
//       cycle ? cycleNameOf(cycle) : "",
//     ]
//       .filter(Boolean)
//       .map((alias) => String(alias).trim().toLowerCase());
//     const masterId = String(employee.employee_master_row_id || "")
//       .trim()
//       .toLowerCase();
//     const empId = String(employee.employeeId || employee.emp_id || "")
//       .trim()
//       .toLowerCase();
//     for (const alias of aliases) {
//       const match =
//         (masterId
//           ? eligibilityByCycleAndEmployee.get(alias + "::row:" + masterId)
//           : null) ||
//         (empId
//           ? eligibilityByCycleAndEmployee.get(alias + "::emp:" + empId)
//           : null);
//       if (match) return match;
//     }
//     return null;
//   };

//   // Count all distinct employees in the cycle's Eligibility_List. This is
//   // used only to recognize legacy Original Count snapshots that mistakenly
//   // counted the entire list instead of the generated Appraisal_Sheet roster.
//   const eligibleListCountForCycle = (targetCycleId) => {
//     const targetCycle = currentCycleFor(cycleReference(targetCycleId));
//     const targetAliases = new Set(
//       [
//         cycleReference(targetCycleId),
//         targetCycle ? cycleIdOf(targetCycle) : "",
//         targetCycle ? cycleNameOf(targetCycle) : "",
//       ]
//         .filter(Boolean)
//         .map((alias) => String(alias).trim().toLowerCase()),
//     );
//     const employeeIds = new Set();
//     eligibilityRows.forEach((record) => {
//       const rawCycle = cycleReference(
//         firstValue(record, ["appraisal_cycle_id", "cycle_id", "cycleId"]),
//       );
//       const referencedCycle =
//         cycleById.get(rawCycle) || cycleByName.get(rawCycle.toLowerCase());
//       const recordAliases = [
//         rawCycle,
//         referencedCycle ? cycleIdOf(referencedCycle) : "",
//         referencedCycle ? cycleNameOf(referencedCycle) : "",
//       ]
//         .filter(Boolean)
//         .map((alias) => String(alias).trim().toLowerCase());
//       if (!recordAliases.some((alias) => targetAliases.has(alias))) return;
//       const employeeId = employeeKeyFor(
//         firstValue(record, ["emp_id", "employee_id", "emp_code", "empId"]),
//       );
//       if (employeeId) employeeIds.add(employeeId);
//     });
//     return employeeIds.size;
//   };

//   const appraisalEmployees = employees.filter(
//     (employee) => employee.in_appraisal_sheet,
//   );
//   const withBase = appraisalEmployees.filter(
//     (employee) => employee.base > 0,
//   ).length;
//   const withTechEd = appraisalEmployees.filter(
//     (employee) => employee.techEd,
//   ).length;
//   bundle.diagnostics = {
//     appraisalRows: currentAppraisalRows.length,
//     employees: appraisalEmployees.length,
//     employeesWithBase: withBase,
//     employeesWithTechEd: withTechEd,
//     budgetMasterCycles: bundle.master.filter((m) =>
//       String(m.appraisal_cycle_id || "").trim(),
//     ).length,
//     baseColumns:
//       "Eligible current-cycle Appraisal_Sheet employees only; per-employee shared source, same-year New Joiner or latest earlier Archived Annual Payroll_Data CTC",
//   };
//   if (!bundle.diagnostics.budgetMasterCycles) {
//     bundle.diagnostics.warning =
//       "No Budget_Master row has an appraisal cycle, so no budget base was calculated. Add a Budget_Master row for the cycle (appraisal_cycle_id) first.";
//   } else if (!withBase) {
//     bundle.diagnostics.warning = `None of the ${appraisalEmployees.length} Appraisal Sheet employees has a stored Previous_Appraisal_total_CTC_with_rewards value, so the Org Budget Base is 0. Check the generated Appraisal_Sheet rows.`;
//   } else if (withBase < appraisalEmployees.length) {
//     bundle.diagnostics.warning = `${appraisalEmployees.length - withBase} of ${appraisalEmployees.length} Appraisal Sheet employees have no usable previous-cycle or current-cycle CTC for their individual team details. Org Budget Base counts only stored Appraisal_Sheet previous rewards values.`;
//   }
//   if (!withTechEd) {
//     bundle.diagnostics.warning =
//       (bundle.diagnostics.warning ? bundle.diagnostics.warning + " " : "") +
//       "No employee in Appraisal_Sheet has an Appraiser Tech-ED, so no Tech-ED gets a base.";
//   }

//   const techLabels = new Map();
//   const compLabels = new Map();
//   employees.forEach((employee) => {
//     const techKey = ownerKey(employee.techEd);
//     const compKey = ownerKey(employee.compManager);
//     if (techKey && !techLabels.has(techKey))
//       techLabels.set(techKey, employee.techEd);
//     if (techKey && compKey && !compLabels.has(techKey + "::" + compKey)) {
//       compLabels.set(techKey + "::" + compKey, {
//         techEdKey: techKey,
//         compKey,
//         techEdName: employee.techEd,
//         // Keep the stable ID as the stored owner key, but return the resolved
//         // Employee ID - Name label separately for consistent UI display.
//         name: employee.comp_manager_display || employee.compManager,
//       });
//     }
//   });

//   // Keep stable Employee IDs in varchar allocation columns. Display labels
//   // (Employee ID - Name) are resolved by the frontend from Employee_Master.
//   // Build an alias index so legacy ROWID-backed allocation rows match the same
//   // canonical employee ID and do not create a second allocation for that person.
//   const techAliasToKey = new Map();
//   techEdOwners.forEach((item) => {
//     const key = String(item.employee_id || ownerKey(item.assignment) || "")
//       .trim()
//       .toLowerCase();
//     if (key && !techLabels.has(key))
//       techLabels.set(
//         key,
//         String(item.employee_id || item.assignment || key).trim(),
//       );
//     [item.employee_id, item.row_id, item.ROWID, item.assignment, item.name]
//       .filter(Boolean)
//       .forEach((alias) => {
//         techAliasToKey.set(ownerKey(alias), key);
//       });
//   });
//   const canonicalTechKey = (raw) => {
//     const key = ownerKey(raw);
//     return techAliasToKey.get(key) || key;
//   };

//   // Updates that would store the same values are skipped (no round trip).
//   const raw = bundle.raw || {};
//   const distributionTable = skipUnchangedWrites(
//     app.datastore().table(TABLES.distribution),
//     raw.distribution,
//   );
//   const compTable = skipUnchangedWrites(
//     app.datastore().table(TABLES.comp),
//     raw.comp,
//   );
//   const masterTable = skipUnchangedWrites(
//     app.datastore().table(TABLES.master),
//     raw.master,
//   );
//   const [distributionColumns, compColumns, masterColumns] = await Promise.all([
//     getColumnNames(distributionTable),
//     getColumnNames(compTable),
//     getColumnNames(masterTable),
//   ]);
//   const distCalcField = pickColumn(
//     distributionColumns,
//     ["calculated_budget", "claculated_budget"],
//     "claculated_budget",
//   );
//   // Budget_Distribution's configured owner column is appraiser_tech_ed.
//   // Use the real schema column for newly created parent rows; writing only to
//   // appraiser_tech_ed_id leaves the canonical owner blank in existing schemas.
//   const distOwnerField = pickColumn(
//     distributionColumns,
//     ["appraiser_tech_ed", "appraiser_tech_ed_id", "tech_ed_id", "tech_ed"],
//     "appraiser_tech_ed",
//   );
//   const compCalcField = pickColumn(
//     compColumns,
//     ["calculated_budget", "claculated_budget"],
//     "calculated_budget",
//   );
//   const masterCalcField = pickColumn(
//     masterColumns,
//     ["calculated_budget"],
//     "calculated_budget",
//   );

//   const persistOptional = async (table, rowId, columns, candidates, val) => {
//     if (!rowId) return false;
//     // Never send a guessed field name to Catalyst: a missing column makes the
//     // whole budget calculation return HTTP 500. Use a confirmed schema field;
//     // if metadata is unavailable, try only the canonical first candidate.
//     if (columns && columns.size) {
//       const knownField = candidates
//         .map((candidate) =>
//           Array.from(columns).find(
//             (column) => column.toLowerCase() === candidate.toLowerCase(),
//           ),
//         )
//         .find(Boolean);
//       if (!knownField) return false;
//       await table.updateRow({ ROWID: rowId, [knownField]: val });
//       return true;
//     }
//     // Empty schema metadata means "unknown", not "no columns". Probe the
//     // dedicated snapshot first, then the legacy field without failing the API.
//     for (const candidate of candidates) {
//       try {
//         const updated = await table.updateRow({
//           ROWID: rowId,
//           [candidate]: val,
//         });
//         const returnedKey = Object.keys(updated || {}).find(
//           (key) => key.toLowerCase() === candidate.toLowerCase(),
//         );
//         // Some deployments silently ignore unknown columns instead of rejecting
//         // the update. Do not claim a snapshot was saved unless the returned row
//         // confirms that the dedicated field actually exists and holds the value.
//         if (
//           returnedKey &&
//           updated[returnedKey] !== null &&
//           updated[returnedKey] !== undefined &&
//           String(updated[returnedKey]) === String(val)
//         ) {
//           return true;
//         }
//       } catch (_) {
//         // Continue to the next candidate supported by this Data Store table.
//       }
//     }
//     return false;
//   };

//   // Resolve each Budget_Master row against its own immediately preceding cycle.
//   // The active-cycle roster remains the API display roster, but historical budget
//   // rows must not accidentally reuse the active cycle's prior-CTC values.
//   const employeesForBudgetCycle = (targetCycleId) => {
//     const currentCycle = currentCycleFor(targetCycleId);
//     const currentRank = currentCycle
//       ? cycleRank(currentCycle)
//       : cycleRank({ cycle_name: targetCycleId });
//     const closedCycles = cycleRows
//       .filter((cycle) => isHistoricalCycle(cycle))
//       .filter((cycle) =>
//         currentCycle
//           ? isPreviousCycleOf(cycle, currentCycle)
//           : cycleRank(cycle) > 0 &&
//             currentRank > 0 &&
//             cycleRank(cycle) < currentRank,
//       )
//       .sort((a, b) => cycleRank(b) - cycleRank(a));
//     return employees.map((employee) => {
//       const employeeKey = String(employee.employeeId || employee.emp_id || "")
//         .trim()
//         .toLowerCase();
//       let priorCycleName = "";
//       for (const closedCycle of closedCycles) {
//         const cycleId = cycleIdOf(closedCycle);
//         const cycleName = cycleNameOf(closedCycle);
//         const historyKey =
//           (cycleId || cycleName.toLowerCase()) + "::" + employeeKey;
//         const previousRecord =
//           historyRowsByCycleAndEmployee.get(historyKey) ||
//           historyRowsByCycleAndEmployee.get(
//             cycleName.toLowerCase() + "::" + employeeKey,
//           );
//         if (!previousRecord) continue;
//         const value = previousCtc(previousRecord);
//         if (value === null) continue;
//         priorCycleName = cycleName;
//         break;
//       }
//       // Use the exact previous-appraisal CTC-with-rewards value already
//       // resolved for this Appraisal_Sheet employee. It prefers the stored
//       // Previous_Appraisal_total_CTC_with_rewards column and uses the existing
//       // employee-level fallback only when that sheet value is genuinely blank.
//       // Do not independently select another cycle's payroll row here: that
//       // produced a different Org Budget Base from the Appraisal Sheet total.
//       const base = employee.base;
//       const cycleEligibility = cycleEligibilityFor(employee, targetCycleId);
//       // Eligibility_List is the source of truth for each appraisal cycle.
//       // Missing/Pending rows are not eligible, matching Appraisal Sheet's
//       // explicit eligible filter instead of falling back to stale master data.
//       // Match the Appraisal Sheet filter exactly: a cycle-specific Eligibility_List
//       // decision wins; when no decision exists, use the same Active + explicit/fallback
//       // eligibility rule as employeesapi so Org Base includes exactly displayed staff.
//       // Eligibility_List is the live membership source for this cycle:
//       // approved additions/removals there must immediately change the budget roster.
//       // Fall back to the Appraisal_Sheet eligibility field only for legacy rows
//       // that have no matching cycle-specific Eligibility_List record.
//       // The generated Appraisal_Sheet row is authoritative for this cycle.
//       // Employee_Master may be stale after eligibility/cycle generation.
//       const employeeStatus = String(
//         employee.status || employee.master_status || "",
//       )
//         .trim()
//         .toLowerCase();
//       const active = !employeeStatus || employeeStatus === "active";
//       const eligible =
//         active &&
//         (cycleEligibility ? cycleEligibility.eligible : employee.eligible);
//       return {
//         ...employee,
//         eligible,
//         eligible_status: cycleEligibility
//           ? cycleEligibility.status
//           : employee.eligible_status,
//         base,
//         previous_appraisal_total_ctc_with_rewards: base,
//         Previous_Appraisal_total_CTC_with_rewards: base,
//         last_appraisal_date: priorCycleName || employee.last_appraisal_date,
//         last_appraisal_cycle_name:
//           priorCycleName || employee.last_appraisal_cycle_name,
//       };
//     });
//   };
//   // The UI headcount roster must use the same cycle-scoped Eligibility_List
//   // decision as budget aggregation, not stale Employee_Master eligibility aliases.
//   const availableRosterCycles = cycleRows.filter((cycle) => {
//     const status = String(
//       firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
//     )
//       .trim()
//       .toLowerCase();
//     const archived = [true, 1, "true", "1", "yes"].includes(
//       typeof cycle.archived === "string"
//         ? cycle.archived.trim().toLowerCase()
//         : cycle.archived,
//     );
//     const hidden = [true, 1, "true", "1", "yes"].includes(
//       typeof cycle.hidden === "string"
//         ? cycle.hidden.trim().toLowerCase()
//         : cycle.hidden,
//     );
//     return ["active", "closed"].includes(status) && !archived && !hidden;
//   });
//   const selectedRosterCycle =
//     availableRosterCycles.find(
//       (cycle) => cycleIdOf(cycle) === activeSheetCycleId,
//     ) || null;
//   // Keep the selected Closed cycle's existing roster visible until Archive.
//   // Closed allocations are never recalculated: the write loop below still
//   // recalculates only explicitly Active cycles.
//   const rosterCycleId = cycleIdOf(selectedRosterCycle);
//   bundle.active_appraisal_cycle_id = rosterCycleId;
//   const rosterForCycle = rosterCycleId
//     ? employeesForBudgetCycle(rosterCycleId)
//     : [];
//   bundle.employeeRoster = rosterForCycle
//     .filter((employee) => employee.in_appraisal_sheet)
//     .map((employee) => ({
//       emp_id: employee.emp_id,
//       name: employee.name,
//       appraiser_tech_ed: employee.appraiser_tech_ed,
//       appraiser_tech_ed_appraisal_sheet:
//         employee.appraiser_tech_ed_appraisal_sheet,
//       comp_manager: employee.comp_manager,
//       comp_manager_display: employee.comp_manager_display,
//       status: employee.status,
//       eligible: employee.eligible,
//       eligibility: employee.eligible_status,
//       eligible_status: employee.eligible_status,
//       in_appraisal_sheet: Boolean(employee.in_appraisal_sheet),
//       budget_base:
//         employee.previous_appraisal_total_ctc_with_rewards ?? employee.base,
//       previous_appraisal_total_ctc_with_rewards:
//         employee.previous_appraisal_total_ctc_with_rewards,
//       Previous_Appraisal_total_CTC_with_rewards:
//         employee.Previous_Appraisal_total_CTC_with_rewards,
//       last_appraisal_date: employee.last_appraisal_date,
//       last_appraisal_cycle_name: employee.last_appraisal_cycle_name,
//       hike_amount: employee.hike_amount,
//       new_pb_to_be_offered: employee.new_pb_to_be_offered,
//       current_performance_bonus: employee.current_performance_bonus,
//       target_pb_allocated_for_may: employee.target_pb_allocated_for_may,
//       allocated_pb_amount: employee.allocated_pb_amount,
//       target_pb_next_year: employee.target_pb_next_year,
//       new_rb: employee.new_rb,
//       joining_bonus: employee.joining_bonus,
//       pb_to_be_paid: employee.pb_to_be_paid,
//       previous_year_performance_bonus: employee.previous_year_performance_bonus,
//       rb_to_be_paid: employee.rb_to_be_paid,
//       previous_year_retention_bonus: employee.previous_year_retention_bonus,
//       previous_year_joining_bonus: employee.previous_year_joining_bonus,
//       utilized_amount: employee.utilized_amount,
//     }));

//   // Normalize every returned allocation row to the cycle's canonical ROWID.
//   // Budget tables may contain cycle names while the active-cycle API returns ROWIDs;
//   // mismatched aliases made the dashboard sum all cycles or select the wrong budget.
//   const canonicalizeCycle = (row) => {
//     const raw = cycleReference(row.appraisal_cycle_id).trim();
//     if (!raw) return;
//     const rawKey = raw.toLowerCase();
//     // Budget rows from location-scoped cycles may store "Location - Cycle Name".
//     // Resolve the same aliases used by cycle selection so budget-store receives
//     // the canonical Cycle Master ROWID expected by its cycle filters.
//     const cycle =
//       currentCycleFor(raw) ||
//       cycleRows.find((candidate) =>
//         cycleAliasesFor(candidate).includes(rawKey),
//       ) ||
//       null;
//     if (cycle) row.appraisal_cycle_id = cycleIdOf(cycle) || raw;
//   };
//   bundle.master.forEach(canonicalizeCycle);
//   bundle.techEd.forEach(canonicalizeCycle);
//   bundle.compManager.forEach(canonicalizeCycle);

//   for (const master of bundle.master) {
//     const cycleId = String(master.appraisal_cycle_id || "").trim();
//     if (!cycleId) continue;
//     // Only the Active cycle's budget is recalculated and saved. Closed and
//     // archived cycles keep the values stored while they were current; they
//     // used to be rewritten on every load with the Active cycle's roster.
//     const masterCycle = currentCycleFor(cycleId);
//     // Only recalculate the location/cycle selected for this request. Other
//     // location cycles may also be Active and must retain their own budget data.
//     // With no cycle resolved for this request the roster is empty, so a
//     // recalculation would save a zero base over every other Active cycle.
//     if (!activeSheetCycle || cycleId !== activeSheetCycleId) continue;
//     const masterCycleHidden = [true, 1, "true", "1", "yes"].includes(
//       typeof masterCycle?.hidden === "string"
//         ? masterCycle.hidden.trim().toLowerCase()
//         : masterCycle?.hidden,
//     );
//     // A cycle reference that matches no cycle row (legacy data) is still
//     // calculated as before.
//     if (masterCycle && (!isActiveCycle(masterCycle) || masterCycleHidden))
//       continue;
//     const employees = employeesForBudgetCycle(cycleId);
//     // Only employees eligible in THIS appraisal cycle participate in the
//     // Appraisal Sheet and organization/Tech-ED budget bases. Changes in the
//     // Eligibility List are picked up on the next calculation/read.

//     // Reconstruct the legacy pre-fix count from Employee_Master + this cycle's
//     // Eligibility_List. The current roster is strictly Appraisal_Sheet rows; the
//     // legacy count is used ONLY to recognize and repair an inflated old snapshot.
//     const currentEmployeeById = new Map(
//       employees.map((employee) => [
//         String(employee.employeeId || employee.emp_id || "")
//           .trim()
//           .toLowerCase(),
//         employee,
//       ]),
//     );
//     const legacyCycleEmployees = masterEmployeeRows.map((masterRow) => {
//       const empId = String(
//         firstValue(masterRow, ["emp_id", "empId", "employee_id"]) || "",
//       ).trim();
//       if (!empId) return null;
//       const sheetEmployee = currentEmployeeById.get(empId.toLowerCase());
//       const candidate = sheetEmployee || {
//         employee_master_row_id: idOf(masterRow),
//         employeeId: empId,
//         emp_id: empId,
//       };
//       const cycleEligibility = cycleEligibilityFor(candidate, cycleId);
//       const rawEligibility = String(
//         firstValue(masterRow, [
//           "eligibility",
//           "eligible_status",
//           "eligibility_status",
//           "eligible",
//         ]) || "",
//       )
//         .trim()
//         .toLowerCase()
//         .replace(/[ _-]+/g, "");
//       const rawStatus = String(
//         firstValue(masterRow, ["emp_status", "status", "employee_status"]) ||
//           "",
//       )
//         .trim()
//         .toLowerCase();
//       const explicitlyEligible = ["eligible", "yes", "true", "1"].includes(
//         rawEligibility,
//       );
//       const eligible = cycleEligibility
//         ? cycleEligibility.eligible
//         : sheetEmployee
//           ? sheetEmployee.eligible
//           : rawStatus === "active" && explicitlyEligible;
//       const rawTech = firstValue(masterRow, [
//         "appraiser_tech_ed",
//         "appraiser_tech_ed_row_id",
//         "appraiser_tech_ed_id",
//         "appraiser_tech_ed",
//         "appraiser_teched",
//         "tech_ed",
//         "tech_ed_id",
//       ]);
//       const rawComp = firstValue(masterRow, [
//         "comp_manager",
//         "comp_manager_id",
//         "comp_manager_name",
//         "director",
//       ]);
//       return {
//         eligible,
//         inEligibilityList: Boolean(cycleEligibility),
//         techEd: sheetEmployee?.techEd || resolvePersonId(rawTech),
//         compManager: sheetEmployee?.compManager || String(rawComp || "").trim(),
//       };
//     });
//     // Appraisal_Sheet defines the roster. Apply the cycle decision when present,
//     // otherwise use the sheet/master eligibility fields, and always honor the
//     // Employee_Master active status used by the Appraisal Sheet API.
//     const appraisalSheetEmployees = employees.filter(
//       (employee) => employee && employee.in_appraisal_sheet,
//     );

//     // Current Count is a literal count of rows in the active cycle's
//     // Appraisal_Sheet, grouped by the Tech-Ed assigned on each sheet row.
//     // Do not filter by Active/Eligible and do not deduplicate employee IDs:
//     // the requested Current Count is the live sheet row count. This map is
//     // separate from the deduplicated employee roster used for budget math.
//     const employeeByIdForSheetCount = new Map(
//       employees.map((employee) => [
//         String(employee.employeeId || employee.emp_id || "")
//           .trim()
//           .toLowerCase(),
//         employee,
//       ]),
//     );
//     const techSheetCurrentCounts = new Map();
//     currentAppraisalRows.forEach((sheetRow) => {
//       const rawEmployeeId = String(
//         firstValue(sheetRow, [
//           "emp_id",
//           "empId",
//           "employee_id",
//           "employeeId",
//           "employee_id_text",
//         ]) || idOf(sheetRow),
//       ).trim();
//       const employee = employeeByIdForSheetCount.get(
//         employeeKeyFor(rawEmployeeId),
//       );
//       // Delegation approval writes the current lookup to appraiser_tech_ed.
//       // Legacy aliases may still carry the previous Tech-Ed assignment.
//       const rawTechEd =
//         firstValue(sheetRow, [
//           "appraiser_tech_ed",
//           "appraiser_tech_ed_appraisal_sheet",
//           "appraiser_tech_ed_row_id",
//           "appraiser_tech_ed_id",
//           "appraiser_tech_ed",
//           "appraiser_teched",
//           "appraiserTechED",
//           "appraiserTechEd",
//           "tech_ed",
//           "tech_ed_id",
//           "techED",
//           "techEd",
//         ]) || employee?.techEd;
//       const techKey = canonicalTechKey(resolvePersonId(rawTechEd));
//       if (!techKey) return;
//       techSheetCurrentCounts.set(
//         techKey,
//         (techSheetCurrentCounts.get(techKey) || 0) + 1,
//       );
//     });
//     // Match the Appraisal Sheet page's exact roster filter (src/routes/sheet.jsx):
//     // active status AND explicit Eligible value from the generated sheet roster.
//     // Do not re-apply Eligibility_List through cycleEligibilityFor here; that
//     // second lookup can disagree with the already-generated rows and change the
//     // budget total while the Appraisal Sheet's Total row stays the same.
//     // Match the Appraisal Sheet's actual frontend filter exactly:
//     // isActiveEligible() checks response status + eligible_status. Do not
//     // substitute Employee_Master status or re-resolve Eligibility_List here;
//     // those sources can disagree with the generated sheet visible to HR.
//     const cycleFilteredEmployees = appraisalSheetEmployees.filter(
//       (employee) =>
//         String(employee.status || "")
//           .trim()
//           .toLowerCase() === "active" &&
//         String(employee.eligible_status || "")
//           .trim()
//           .toLowerCase() === "eligible",
//     );
//     // Keep the legacy explicit sheet/master eligibility roster for
//     // eligibility-based calculations. Org/Tech-Ed/Comp Manager budget bases
//     // use the complete generated Appraisal Sheet roster below.
//     const eligibleEmployees = appraisalSheetEmployees.filter((employee) => {
//       const employeeStatus = String(employee.status || employee.master_status)
//         .trim()
//         .toLowerCase();
//       return employeeStatus === "active" && Boolean(employee.eligible);
//     });
//     const legacyEligibilityCount = eligibleListCountForCycle(cycleId);

//     // All three levels use the same Previous Total Rewards CTC value shown
//     // by the generated Appraisal Sheet. This keeps Org, Tech-Ed and Comp
//     // Manager bases reconcilable for every selected cycle.
//     // Use the exact resolved value displayed in the Appraisal Sheet.
//     // Do not prefer budget_base_value from the stored snapshot: it can be
//     // stale for location cycles whose displayed value is enriched from the
//     // matching shared/archived payroll history.
//     const sheetBaseValue = (employee) =>
//       n(
//         employee?.previous_appraisal_total_ctc_with_rewards ??
//           employee?.Previous_Appraisal_total_CTC_with_rewards ??
//           employee?.base,
//       );

//     // Org Budget Base, Tech-Ed bases, Comp Manager bases and Current Count
//     // must use exactly the same live roster: employees currently Active and
//     // Eligible in the generated Appraisal Sheet. When an employee is removed
//     // from this operational roster (or re-added and made Eligible), their
//     // previous Total CTC is removed from (or added back to) every live base.
//     // Original Budget / Original Count remain separate first-allocation snapshots.
//     const orgBaseRowsByEmployee = new Map();
//     cycleFilteredEmployees.forEach((employee) => {
//       const employeeId = String(
//         firstValue(employee, ["emp_id", "employeeId", "employee_id"]) ||
//           employee.employeeId ||
//           "",
//       ).trim();
//       if (!employeeId) return;
//       orgBaseRowsByEmployee.set(employeeId.toLowerCase(), {
//         employeeId,
//         ctc: sheetBaseValue(employee),
//         hasPreviousCtc: sheetBaseValue(employee) > 0,
//         sheetPreviousCtc: n(employee.sheet_previous_appraisal_ctc),
//       });
//     });
//     const orgBaseRows = Array.from(orgBaseRowsByEmployee.values());
//     const orgBase = orgBaseRows.reduce((sum, row) => sum + row.ctc, 0);
//     bundle.diagnostics = {
//       ...(bundle.diagnostics || {}),
//       budgetBaseSource:
//         "all current-cycle generated Appraisal_Sheet employees using the same enriched Previous_Appraisal_total_CTC_with_rewards values returned by the Appraisal Sheet; no Active/Eligible filter",
//       budgetBaseSheetRows: currentAppraisalRows.length,
//       budgetBaseGeneratedEmployees: orgBaseRows.length,
//       budgetBaseRosterEmployees: appraisalSheetEmployees.length,
//       budgetBaseEligibleRows: cycleFilteredEmployees.length,
//       budgetBaseCycleEligibilityRows: orgBaseRows.length,
//       budgetBaseEligibilityFilterDelta: 0,
//       budgetBaseRowsWithCtc: orgBaseRows.filter((row) => row.ctc > 0).length,
//       budgetBaseStoredCtcRows: orgBaseRows.filter(
//         (row) => row.sheetPreviousCtc > 0,
//       ).length,
//       budgetBaseRawCtcSum: orgBase,
//       budgetBaseMissingEmployeeIds: orgBaseRows
//         .filter((row) => !row.hasPreviousCtc)
//         .map((row) => row.employeeId)
//         .slice(0, 20),
//       employeesWithBase: orgBaseRows.filter((row) => row.hasPreviousCtc).length,
//       baseColumns:
//         "current-cycle generated Appraisal_Sheet employees who are Active and Eligible; same live roster as Current Count; each employee contributes their enriched previous_appraisal_total_ctc_with_rewards",
//       budgetBaseSheetRowCountMismatch:
//         currentAppraisalRows.length !== legacyEligibilityCount,
//     };
//     const missingOrgBaseRows = orgBaseRows.filter(
//       (row) => !row.hasPreviousCtc,
//     ).length;
//     if (orgBaseRows.length && missingOrgBaseRows) {
//       bundle.diagnostics.warning =
//         missingOrgBaseRows === orgBaseRows.length
//           ? `None of the ${orgBaseRows.length} generated Appraisal Sheet employees has a usable Previous_Appraisal_total_CTC_with_rewards value. Org Budget Base is 0; check their matching archived/shared payroll source records.`
//           : `${missingOrgBaseRows} of ${orgBaseRows.length} generated Appraisal Sheet employees have no usable Previous_Appraisal_total_CTC_with_rewards value. Org Budget Base includes the available employee values.`;
//     }
//     const techBases = new Map(
//       Array.from(techLabels.keys(), (key) => [
//         key,
//         { base: 0, count: 0, utilized: 0 },
//       ]),
//     );
//     const compBases = new Map(
//       Array.from(compLabels.keys(), (key) => [
//         key,
//         { base: 0, count: 0, utilized: 0 },
//       ]),
//     );
//     // Original Count must use the same raw generated Appraisal_Sheet roster
//     // as Current Count. The enriched employee list can have owner aliases that
//     // do not match the canonical Tech-Ed key, incorrectly producing zero here.
//     // Seed the immutable baseline from the raw sheet-row count map; once saved,
//     // positive snapshots are never recalculated.
//     // Team Size and Original Count must come from the raw generated
//     // Appraisal_Sheet rows. The enriched employee list is for budget math only:
//     // newly added employees can have a lookup ROWID in the sheet while their
//     // enriched Tech-Ed/Comp Manager aliases are not yet populated.
//     const techRosterCounts = new Map(techSheetCurrentCounts);
//     const compRosterCounts = new Map();
//     const rawSheetEmployeeById = new Map(
//       employees.map((employee) => [
//         employeeKeyFor(employee.employeeId || employee.emp_id || ""),
//         employee,
//       ]),
//     );
//     currentAppraisalRows.forEach((sheetRow) => {
//       const rawEmployeeId =
//         firstValue(sheetRow, [
//           "emp_id",
//           "empId",
//           "employee_id",
//           "employeeId",
//           "employee_id_text",
//         ]) || idOf(sheetRow);
//       const employee = rawSheetEmployeeById.get(employeeKeyFor(rawEmployeeId));
//       // Use the current Appraisal_Sheet assignments saved by Delegation.
//       // Stale compatibility columns must not win over these live fields.
//       const rawTechEd =
//         firstValue(sheetRow, [
//           "appraiser_tech_ed",
//           "appraiser_tech_ed_appraisal_sheet",
//           "appraiser_tech_ed_row_id",
//           "appraiser_tech_ed_id",
//           "appraiser_tech_ed",
//           "appraiser_teched",
//           "appraiserTechED",
//           "appraiserTechEd",
//           "tech_ed",
//           "tech_ed_id",
//           "techED",
//           "techEd",
//         ]) || employee?.techEd;
//       const techKey = canonicalTechKey(resolvePersonId(rawTechEd));
//       const rawCompManager =
//         firstValue(sheetRow, [
//           "comp_manager",
//           "comp_manager_id",
//           "comp_manager_row_id",
//           "comp_manager_name",
//           "comp_manager_emp_id",
//           "delegation_comp_manager",
//           "delegation_comp_manager_id",
//           "compManager",
//           "compManagerId",
//         ]) || employee?.compManager;
//       const compKey = ownerKey(resolvePersonId(rawCompManager));
//       if (!techKey || !compKey) return;
//       const pairKey = techKey + "::" + compKey;
//       compRosterCounts.set(pairKey, (compRosterCounts.get(pairKey) || 0) + 1);
//     });
//     // Make the Tech-Ed row count authoritative from raw sheet rows too.
//     techBases.forEach((stats, techKey) => {
//       stats.count = techRosterCounts.get(canonicalTechKey(techKey)) || 0;
//     });
//     compBases.forEach((stats, pairKey) => {
//       stats.count = compRosterCounts.get(pairKey) || 0;
//     });
//     let orgUtilized = 0;

//     // Tech-Ed and Comp Manager allocation bases must reconcile to Org Budget
//     // Base, so they also include every generated Appraisal Sheet employee.
//     // This is deliberately independent of status/eligibility filters.
//     appraisalSheetEmployees.forEach((employee) => {
//       const techKey = ownerKey(employee.techEd);
//       const compKey = ownerKey(employee.compManager);
//       if (techKey) {
//         const tech = techBases.get(techKey) || {
//           base: 0,
//           count: 0,
//           utilized: 0,
//         };
//         tech.base += sheetBaseValue(employee);
//         techBases.set(techKey, tech);
//       }
//       if (techKey && compKey) {
//         const key = techKey + "::" + compKey;
//         const comp = compBases.get(key) || { base: 0, count: 0, utilized: 0 };
//         comp.base += sheetBaseValue(employee);
//         compBases.set(key, comp);
//       }
//     });

//     // Use the exact per-employee utilisation amount already calculated from
//     // Appraisal_Sheet components above. This keeps Org, Tech-ED and Comp
//     // Manager roll-ups identical to Appraisal Sheet utilisation.
//     // Current Count and utilisation use the same Active + Eligible roster.
//     cycleFilteredEmployees.forEach((employee) => {
//       const techKey = ownerKey(employee.techEd);
//       const compKey = ownerKey(employee.compManager);
//       const consumed = n(employee.utilized_amount);
//       orgUtilized += consumed;
//       if (techKey) {
//         const tech = techBases.get(techKey) || {
//           base: 0,
//           count: 0,
//           utilized: 0,
//         };
//         tech.current = (tech.current || 0) + 1;
//         tech.utilized += consumed;
//         techBases.set(techKey, tech);
//       }
//       if (techKey && compKey) {
//         const key = techKey + "::" + compKey;
//         const comp = compBases.get(key) || { base: 0, count: 0, utilized: 0 };
//         comp.current = (comp.current || 0) + 1;
//         comp.utilized += consumed;
//         compBases.set(key, comp);
//       }
//     });

//     // Upsert missing Tech-ED owners for this appraisal cycle.
//     for (const [techKey, ownerName] of techLabels) {
//       let row = bundle.techEd.find(
//         (item) =>
//           String(item.appraisal_cycle_id) === cycleId &&
//           canonicalTechKey(item.appraiser_tech_ed_id) === techKey,
//       );
//       // techLabels lists Tech-EDs from every cycle's Appraisal Sheet. Only
//       // create a row for one who has employees in this cycle; otherwise each
//       // load adds an empty row for another location's Tech-ED (e.g. TST002 in
//       // the India cycle), which also makes same-name logins ambiguous.
//       const ownerStats = techBases.get(techKey);
//       const ownerHasTeamInCycle =
//         Boolean(ownerStats) &&
//         (Number(ownerStats.count) > 0 ||
//           Number(ownerStats.current) > 0 ||
//           n(ownerStats.base) > 0);
//       if (!row && !ownerHasTeamInCycle) continue;
//       if (!row) {
//         const created = await distributionTable.insertRow({
//           appraisal_cycle_id: cycleId,
//           // Keep the business ID's original casing in Data Store and write it
//           // to the actual configured Tech-Ed owner column discovered above.
//           [distOwnerField]: String(
//             String(ownerName || techKey)
//               .split(/\s+-\s+/)[0]
//               .trim() || techKey,
//           ).slice(0, 20),
//           percentage: null,
//           budget_base: 0,
//           [distCalcField]: 0,
//           applied_budget: 0,
//           total_utilization: 0,
//         });
//         row = mapDistribution(created);
//         bundle.techEd.push(row);
//       }
//       const stats = techBases.get(techKey) || {
//         base: 0,
//         count: 0,
//         utilized: 0,
//       };
//       const rawPct =
//         row.percentage === null ||
//         row.percentage === undefined ||
//         row.percentage === ""
//           ? null
//           : n(row.percentage);
//       const orgPct = n(master.budget_percentage);
//       const orgPctSet = Boolean(master.budget_percentage_is_set);
//       const effectivePct = rawPct === null ? orgPct : rawPct;
//       const savedOriginalBase = n(
//         row.original_budget_base || row.original_base,
//       );
//       const savedOriginalBudget = n(row.calculated_budget);
//       // Older API builds saved base * (1 + percentage / 100). Normalize those
//       // legacy snapshots to the Budget Master formula: base * percentage / 100.
//       const snapshotBase =
//         savedOriginalBase > 0 ? savedOriginalBase : stats.base;
//       const normalizedOriginalBudget =
//         savedOriginalBudget > snapshotBase + 0.5
//           ? savedOriginalBudget - snapshotBase
//           : savedOriginalBudget;
//       const canCreateOriginal = rawPct !== null || orgPctSet;
//       const looksLikeCorruptTinySnapshot =
//         normalizedOriginalBudget > 0 &&
//         normalizedOriginalBudget < 1000 &&
//         stats.base >= 100000;
//       // Original allocation is an immutable snapshot after first capture.
//       // Eligibility, assignment, payroll and delegation changes affect only Updated Budget.
//       const hasOriginalSnapshot =
//         canCreateOriginal &&
//         !looksLikeCorruptTinySnapshot &&
//         normalizedOriginalBudget > 0;
//       const originalBase = hasOriginalSnapshot ? snapshotBase : stats.base;
//       const originalBudget = hasOriginalSnapshot
//         ? normalizedOriginalBudget
//         : canCreateOriginal
//           ? (originalBase * effectivePct) / 100
//           : 0;
//       const updatedBudget =
//         rawPct !== null || orgPctSet ? (stats.base * effectivePct) / 100 : 0;

//       const savedOriginalCountValue = row.original_headcount;
//       // Use the count accumulated in the exact same canonical Tech-Ed
//       // bucket as the budget base above. This avoids a second identity lookup
//       // against raw Appraisal_Sheet rows returning zero for valid owners.
//       // The immutable baseline must use the raw generated Appraisal_Sheet
//       // count. stats.count belongs to the enriched budget roster and can be
//       // zero for newly added employees whose lookup aliases are not enriched.
//       const rosterCount = Number(stats.count) || 0; // immutable baseline = raw generated Appraisal_Sheet rows
//       const savedOriginalCountNumber = n(savedOriginalCountValue);
//       // Repair a missing/zero baseline once from the generated roster. A
//       // positive saved baseline is immutable; later delegation/eligibility
//       // changes affect Current Count only.
//       const hasSavedOriginalCount =
//         savedOriginalCountValue !== null &&
//         savedOriginalCountValue !== undefined &&
//         String(savedOriginalCountValue).trim() !== "" &&
//         (savedOriginalCountNumber > 0 || rosterCount === 0);
//       const originalCountIsSet = hasSavedOriginalCount;
//       const savedOriginalCount = originalCountIsSet
//         ? savedOriginalCountNumber
//         : rosterCount;
//       const update = {
//         ROWID: row.id,
//         budget_base: stats.base,
//         [distCalcField]: originalBudget,
//         applied_budget: updatedBudget,
//         total_utilization: stats.utilized,
//       };
//       // Capture the initial Tech-Ed percentage only after HR has set the Org %.
//       // Once the original budget is saved, later percentage edits affect only applied_budget.
//       if (rawPct === null && orgPctSet) update.percentage = effectivePct;
//       if (distributionColumns) {
//         const originalBaseField = [
//           "original_budget_base",
//           "original_base",
//         ].find((key) => distributionColumns.has(key));
//         const overrideField = [
//           "override_percentage",
//           "allocation_percentage",
//         ].find((key) => distributionColumns.has(key));
//         if (
//           originalBaseField &&
//           canCreateOriginal &&
//           (!hasOriginalSnapshot || savedOriginalBase <= 0)
//         ) {
//           update[originalBaseField] = originalBase;
//         }
//         if (overrideField && rawPct === null)
//           update[overrideField] = effectivePct;
//       }
//       await distributionTable.updateRow(update);
//       // Persist the immutable Original Count centrally so every login sees
//       // the same baseline. Only initialize/repair a missing or zero value.
//       // Original Count is written ONCE (first time it is missing/zero) and is
//       // never recalculated afterwards. originalCountStored tells the UI whether
//       // the database really holds the snapshot.
//       let originalCountStored = hasSavedOriginalCount;
//       if (!hasSavedOriginalCount) {
//         const savedDedicated = await persistOptional(
//           distributionTable,
//           row.id,
//           distributionColumns,
//           ["original_headcount", "allocation_headcount"],
//           savedOriginalCount,
//         );
//         // Keep current_headcount as the shared immutable Original Count
//         // snapshot when this schema has no dedicated original_headcount field.
//         originalCountStored = Boolean(savedDedicated);
//         if (!originalCountStored) {
//           bundle.diagnostics = {
//             ...(bundle.diagnostics || {}),
//             originalCountNotPersisted:
//               "Budget_Distribution has no original_headcount/current_headcount column; add an Int column named original_headcount.",
//           };
//         }
//       }
//       // Current Count is a separate live value and is refreshed on every GET.
//       const currentSheetHeadcount = Number(stats.current) || 0;
//       await persistOptional(
//         distributionTable,
//         row.id,
//         distributionColumns,
//         ["current_headcount"],
//         currentSheetHeadcount,
//       );
//       await persistOptional(
//         distributionTable,
//         row.id,
//         distributionColumns,
//         ["current_budget_base"],
//         stats.base,
//       );
//       Object.assign(row, {
//         budget_base: stats.base,
//         original_budget_base: originalBase,
//         percentage: rawPct === null && !orgPctSet ? null : effectivePct,
//         override_percentage:
//           rawPct === null && !orgPctSet
//             ? null
//             : rawPct === null
//               ? effectivePct
//               : rawPct,
//         calculated_budget: originalBudget,
//         applied_budget: updatedBudget,
//         effective_percentage: effectivePct,
//         current_headcount: currentSheetHeadcount,
//         // The row was read before this refresh: return the base just saved,
//         // not the previous request's value.
//         current_budget_base: stats.base,
//         total_utilization: stats.utilized,
//         // Only return a baseline that is really stored. If the database could
//         // not store it, return blank (NOT today's live count) so the screens
//         // never show a baseline that moves together with Current Count.
//         original_headcount: originalCountStored ? savedOriginalCount : "",
//         original_headcount_is_persisted: originalCountStored,
//       });
//     }

//     // Transfer history is an additive budget adjustment on top of each
//     // manager's normal percentage allocation. This keeps received budget
//     // available for onward transfers even when employee moves change bases.
//     const compManagerTransferHistory = await getAllRows(
//       app,
//       "Comp_Manager_Transfer_History",
//     ).catch(() => []);
//     const transferHistoryTouchesComp = (transfer, techRaw, compRaw) => {
//       if (cycleReference(value(transfer, "appraisal_cycle_id")) !== cycleId)
//         return false;
//       const historyTechKey = canonicalTechKey(
//         resolvePersonId(value(transfer, "tech_ed_id")),
//       );
//       const currentTechKey = canonicalTechKey(resolvePersonId(techRaw));
//       if (historyTechKey !== currentTechKey) return false;
//       const currentCompKey = ownerKey(resolvePersonId(compRaw));
//       const sourceKey = ownerKey(
//         resolvePersonId(value(transfer, "source_comp_manager_id")),
//       );
//       const destinationKey = ownerKey(
//         resolvePersonId(value(transfer, "destination_comp_manager_id")),
//       );
//       return Boolean(
//         currentCompKey &&
//         (currentCompKey === sourceKey || currentCompKey === destinationKey),
//       );
//     };
//     // Upsert Comp Manager owners under their matching Tech-ED parent.
//     const touchedCompRowIds = new Set();
//     for (const [pairKey, details] of compLabels) {
//       const parent = bundle.techEd.find(
//         (item) =>
//           String(item.appraisal_cycle_id) === cycleId &&
//           ownerKey(item.appraiser_tech_ed_id) === details.techEdKey,
//       );
//       if (!parent) continue;
//       let row = bundle.compManager.find(
//         (item) =>
//           String(item.appraisal_cycle_id) === cycleId &&
//           String(item.budget_distribution_id) === String(parent.id) &&
//           ownerKey(item.comp_manager) === details.compKey,
//       );
//       if (!row) {
//         const created = await compTable.insertRow({
//           appraisal_cycle_id: cycleId,
//           budget_distribution_id: String(parent.id),
//           comp_manager: String(details.compKey || details.name).slice(0, 30),
//           // A new Comp Manager inherits the Tech-Ed's effective percentage,
//           // giving the assigned team an initial base-proportional allocation.
//           percentage: n(
//             parent.effective_percentage ??
//               parent.percentage ??
//               master.budget_percentage,
//           ),
//           budget_base: 0,
//           [compCalcField]: 0,
//           applied_budget: 0,
//           total_utilization: 0,
//         });
//         row = mapComp(created);
//         bundle.compManager.push(row);
//       }
//       touchedCompRowIds.add(String(row.id));
//       const stats = compBases.get(pairKey) || {
//         base: 0,
//         count: 0,
//         utilized: 0,
//       };
//       const pct = n(row.percentage);
//       const savedOriginalBase = n(
//         row.original_budget_base || row.original_base,
//       );
//       const savedOriginalBudget = n(row.calculated_budget);
//       // The Comp Manager original is immutable after first capture; current
//       // eligibility and assignment changes update only its live allocation.
//       const looksLikeCorruptTinySnapshot =
//         savedOriginalBudget > 0 &&
//         savedOriginalBudget < 1000 &&
//         stats.base >= 100000;
//       const hasOriginalSnapshot =
//         Boolean(row.calculated_budget_is_set) &&
//         savedOriginalBudget > 0 &&
//         !looksLikeCorruptTinySnapshot;
//       const originalBase = hasOriginalSnapshot
//         ? savedOriginalBase > 0
//           ? savedOriginalBase
//           : stats.base
//         : stats.base;
//       // Comp Manager % is an allocation share of the team CTC base, not an extra hike on top of that base.
//       const originalBudget = hasOriginalSnapshot
//         ? savedOriginalBudget
//         : (originalBase * pct) / 100;
//       // A transfer explicitly moves a fixed amount of budget. Keep that
//       // persisted amount stable across refreshes; ordinary, untouched manager
//       // allocations continue to recalculate from their team base and percent.
//       const hasTransferHistory = compManagerTransferHistory.some((transfer) =>
//         transferHistoryTouchesComp(
//           transfer,
//           details.techEdKey,
//           details.compKey,
//         ),
//       );
//       const updatedBudget = hasTransferHistory
//         ? n(row.applied_budget)
//         : (stats.base * pct) / 100;
//       const updatedPct =
//         hasTransferHistory && stats.base > 0
//           ? (updatedBudget / stats.base) * 100
//           : pct;
//       const savedOriginalCountValue = row.original_headcount;
//       const rosterCount = Number(stats.count) || 0; // immutable baseline = raw generated Appraisal_Sheet rows
//       const savedOriginalCountNumber = n(savedOriginalCountValue);
//       // Repair a missing/zero baseline once from the generated roster. A
//       // positive saved baseline remains immutable after delegation.
//       const hasSavedOriginalCount =
//         savedOriginalCountValue !== null &&
//         savedOriginalCountValue !== undefined &&
//         String(savedOriginalCountValue).trim() !== "" &&
//         (savedOriginalCountNumber > 0 || rosterCount === 0);
//       const originalCountIsSet = hasSavedOriginalCount;
//       const savedOriginalCount = originalCountIsSet
//         ? savedOriginalCountNumber
//         : rosterCount;
//       const update = {
//         ROWID: row.id,
//         budget_base: stats.base,
//         [compCalcField]: originalBudget,
//         applied_budget: updatedBudget,
//         total_utilization: stats.utilized,
//         ...(hasTransferHistory && stats.base > 0
//           ? { percentage: updatedPct }
//           : {}),
//       };
//       if (compColumns) {
//         const originalBaseField = [
//           "original_budget_base",
//           "original_base",
//         ].find((key) => compColumns.has(key));
//         if (
//           originalBaseField &&
//           (!hasOriginalSnapshot || savedOriginalBase <= 0)
//         ) {
//           update[originalBaseField] = originalBase;
//         }
//       }
//       await compTable.updateRow(update);
//       let compOriginalCountStored = hasSavedOriginalCount;
//       if (!hasSavedOriginalCount) {
//         const savedDedicated = await persistOptional(
//           compTable,
//           row.id,
//           compColumns,
//           ["original_headcount", "allocation_headcount"],
//           savedOriginalCount,
//         );
//         // Preserve current_headcount as the shared Original Count in
//         // legacy schemas without original_headcount/allocation_headcount.
//         compOriginalCountStored = Boolean(savedDedicated);
//         if (!compOriginalCountStored) {
//           bundle.diagnostics = {
//             ...(bundle.diagnostics || {}),
//             compOriginalCountNotPersisted:
//               "Budget_Distribution_Comp has no original_headcount/current_headcount column; add an Int column named original_headcount.",
//           };
//         }
//       }
//       await persistOptional(
//         compTable,
//         row.id,
//         compColumns,
//         ["current_headcount"],
//         Number(stats.current) || 0,
//       );
//       await persistOptional(
//         compTable,
//         row.id,
//         compColumns,
//         ["current_budget_base"],
//         stats.base,
//       );
//       Object.assign(row, {
//         budget_base: stats.base,
//         calculated_budget: originalBudget,
//         applied_budget: updatedBudget,
//         percentage: updatedPct,
//         // Return live Current Count to the response only; do not persist it
//         // over the legacy Original Count snapshot.
//         current_headcount: Number(stats.current) || 0,
//         current_budget_base: stats.base,
//         total_utilization: stats.utilized,
//         original_headcount: compOriginalCountStored ? savedOriginalCount : "",
//         original_headcount_is_persisted: compOriginalCountStored,
//         comp_manager_display: details.name || details.compKey,
//       });
//     }

//     // A Comp Manager whose whole team was delegated away (or became not
//     // eligible) is no longer in compLabels for this Tech-ED, so the loop above
//     // never refreshed that row. Its old applied_budget would stay in the
//     // Tech-ED's allotted total and block every new % change. Keep the row and
//     // its Original Count snapshot, but bring the live figures down to zero.
//     for (const staleRow of bundle.compManager) {
//       if (String(staleRow.appraisal_cycle_id) !== cycleId) continue;
//       if (touchedCompRowIds.has(String(staleRow.id))) continue;
//       if (!staleRow.id) continue;
//       if (
//         n(staleRow.budget_base) === 0 &&
//         n(staleRow.applied_budget) === 0 &&
//         staleRow.current_headcount !== "" &&
//         n(staleRow.current_headcount) === 0
//       )
//         continue;
//       const staleParent = bundle.techEd.find(
//         (parent) =>
//           String(parent.id) === String(staleRow.budget_distribution_id),
//       );
//       const staleHasTransferHistory = compManagerTransferHistory.some(
//         (transfer) =>
//           staleParent &&
//           transferHistoryTouchesComp(
//             transfer,
//             staleParent.appraiser_tech_ed_id,
//             staleRow.comp_manager,
//           ),
//       );
//       await compTable.updateRow({
//         ROWID: staleRow.id,
//         budget_base: 0,
//         ...(staleHasTransferHistory ? {} : { applied_budget: 0 }),
//         total_utilization: 0,
//       });
//       // A stale Comp Manager can have zero live employees after delegation.
//       // In legacy schemas current_headcount is the saved Original Count, so
//       // never zero it just because the live team is now empty.
//       const hasDedicatedCompSnapshot = compColumns
//         ? ["original_headcount", "allocation_headcount"].some((name) =>
//             Array.from(compColumns).some(
//               (column) => column.toLowerCase() === name,
//             ),
//           )
//         : false;
//       if (hasDedicatedCompSnapshot) {
//         await persistOptional(
//           compTable,
//           staleRow.id,
//           compColumns,
//           ["current_headcount"],
//           0,
//         );
//       }
//       await persistOptional(
//         compTable,
//         staleRow.id,
//         compColumns,
//         ["current_budget_base"],
//         0,
//       );
//       Object.assign(staleRow, {
//         budget_base: 0,
//         ...(staleHasTransferHistory ? {} : { applied_budget: 0 }),
//         total_utilization: 0,
//         current_headcount: 0,
//       });
//     }

//     // Org totals are the roll-up of the Tech-ED allocations. Preserve the
//     // original budget once captured; refresh the current/applied total each read.
//     const cycleTech = bundle.techEd.filter(
//       (row) => String(row.appraisal_cycle_id) === cycleId,
//     );
//     const previousOrgBase = n(master.org_budget_base);
//     const previousOrgOriginalRaw = n(master.calculated_budget);
//     const orgPct = n(master.budget_percentage);
//     const orgPctSet = Boolean(master.budget_percentage_is_set);
//     // Normalize legacy snapshots from base * (1 + %) to the canonical
//     // Budget Master calculation base * percentage / 100.
//     const savedOrgOriginalBase = n(
//       master.original_budget_base || master.original_base,
//     );
//     const orgSnapshotBase =
//       savedOrgOriginalBase > 0 ? savedOrgOriginalBase : orgBase;
//     const previousOrgOriginal =
//       previousOrgOriginalRaw > orgSnapshotBase + 0.5
//         ? previousOrgOriginalRaw - orgSnapshotBase
//         : previousOrgOriginalRaw;
//     const looksLikeCorruptTinyOrgSnapshot =
//       previousOrgOriginal > 0 &&
//       previousOrgOriginal < 1000 &&
//       orgBase >= 100000;
//     // Keep the original amount captured at first allocation. Eligibility and
//     // assignment changes affect the live base and Updated Budget only.
//     const hasOrgOriginalSnapshot =
//       orgPctSet && !looksLikeCorruptTinyOrgSnapshot && previousOrgOriginal > 0;
//     const orgOriginalBase = hasOrgOriginalSnapshot
//       ? savedOrgOriginalBase > 0
//         ? savedOrgOriginalBase
//         : orgBase
//       : orgBase;
//     const orgOriginal = hasOrgOriginalSnapshot
//       ? previousOrgOriginal
//       : orgPctSet
//         ? (orgOriginalBase * orgPct) / 100
//         : 0;
//     const orgUpdated = orgPctSet ? (orgBase * orgPct) / 100 : 0;
//     const savedOrgOriginalCountValue = master.original_headcount;
//     const hasSavedOrgOriginalCount =
//       savedOrgOriginalCountValue !== null &&
//       savedOrgOriginalCountValue !== undefined &&
//       String(savedOrgOriginalCountValue).trim() !== "" &&
//       (n(savedOrgOriginalCountValue) > 0 || currentAppraisalRows.length === 0);
//     // Org Original Count is a snapshot too. Never rewrite it on GET based on
//     // current eligibility or assignment data; those belong in Current Count.
//     const orgOriginalCountIsSet = hasSavedOrgOriginalCount;
//     const savedOrgOriginalCount = orgOriginalCountIsSet
//       ? n(savedOrgOriginalCountValue)
//       : currentAppraisalRows.length;
//     const orgFields = {
//       ROWID: master.id,
//       // Live sum of previous-appraisal Total CTC for the exact Active + Eligible current roster.
//       // The original snapshot belongs in original_budget_base/original_base.
//       org_budget_base: orgBase,
//       [masterCalcField]: orgOriginal,
//       applied_budget: orgUpdated,
//       budget_utilized: orgUtilized,
//     };
//     if (masterColumns) {
//       const originalBaseField = ["original_budget_base", "original_base"].find(
//         (key) => masterColumns.has(key),
//       );
//       if (
//         originalBaseField &&
//         orgPctSet &&
//         (!hasOrgOriginalSnapshot || savedOrgOriginalBase <= 0)
//       ) {
//         orgFields[originalBaseField] = orgOriginalBase;
//       }
//     }
//     await masterTable.updateRow(orgFields);
//     // Original Count and Current Count have separate Data Store columns.
//     // Save the original baseline only once; refresh the live count every GET.
//     let orgOriginalCountStored = hasSavedOrgOriginalCount;
//     if (!hasSavedOrgOriginalCount) {
//       orgOriginalCountStored = await persistOptional(
//         masterTable,
//         master.id,
//         masterColumns,
//         ["original_headcount"],
//         savedOrgOriginalCount,
//       );
//     }
//     await persistOptional(
//       masterTable,
//       master.id,
//       masterColumns,
//       ["current_headcount"],
//       cycleFilteredEmployees.length,
//     );
//     await persistOptional(
//       masterTable,
//       master.id,
//       masterColumns,
//       ["current_budget_base"],
//       orgBase,
//     );
//     Object.assign(master, {
//       org_budget_base: orgBase,
//       original_budget_base: orgOriginalBase,
//       calculated_budget: orgOriginal,
//       applied_budget: orgUpdated,
//       budget_utilized: orgUtilized,
//       current_budget_base: orgBase,
//       current_headcount: cycleFilteredEmployees.length,
//       original_headcount: orgOriginalCountStored ? savedOrgOriginalCount : "",
//     });
//   }

//   // Keep the cycle-scoped, Employee_Master-enriched roster built above.
//   // Replacing it with raw Appraisal_Sheet rows here discarded the resolved
//   // Comp Manager display identity and could mix employees from other cycles.
//   // filterOwn() uses this canonical roster to resolve a Comp Manager's
//   // current employees to their Tech-Ed parent allocation.

//   return bundle;
// }

// module.exports = async function (req, res) {
//   try {
//     const method = String(req.method || "GET").toUpperCase();
//     if (method === "OPTIONS") return sendJson(res, 200, { success: true });

//     const a = await checkAccess(req);
//     if (a?.role === "locationHr") {
//       const assigned = String(a.scope?.location || "").trim();
//       const requestUrl = new URL(String(req.url || "/"), "http://local");
//       const requestParams = req.queryParams || req.query || {};
//       const requested = String(
//         requestParams.location || requestUrl.searchParams.get("location") || "",
//       ).trim();
//       const locationRows = await getAllRows(
//         catalyst.initialize(req, { scope: "admin" }),
//         "Location_Master",
//       );
//       const key = (raw) =>
//         String(raw || "")
//           .trim()
//           .toLowerCase()
//           .replace(/[^a-z0-9]/g, "");
//       const aliases = (raw) => {
//         const wanted = key(raw);
//         const row = locationRows.find((item) =>
//           [
//             firstValue(item, ["location_name", "name", "location"]),
//             firstValue(item, ["location_code", "code", "short_code"]),
//             idOf(item),
//           ].some((candidate) => key(candidate) === wanted),
//         );
//         return new Set(
//           [
//             raw,
//             row && firstValue(row, ["location_name", "name", "location"]),
//             row && firstValue(row, ["location_code", "code", "short_code"]),
//             row && idOf(row),
//           ]
//             .map(key)
//             .filter(Boolean),
//         );
//       };
//       const assignedAliases = aliases(assigned);
//       const requestIsAllLocations = [
//         "all",
//         "all locations",
//         "alllocations",
//       ].includes(key(requested));
//       // Location HR's location is fixed by its assignment. Treat an "All"
//       // header selection as that assigned location, never as a global request.
//       const requestedAliases =
//         requested && !requestIsAllLocations
//           ? aliases(requested)
//           : assignedAliases;
//       if (
//         !assigned ||
//         ![...assignedAliases].some((alias) => requestedAliases.has(alias))
//       )
//         throw new access.HttpError(
//           403,
//           "You can access budget information only for your assigned location.",
//         );
//     }
//     requireBudgetScreen(a, method === "GET" ? "view" : "edit");

//     // Budget tables are accessed server-side after accessCore has already authorized
//     // the signed-in user. Use the admin-scoped Catalyst app here so Data Store
//     // App User table permissions cannot turn an authorized budget request into
//     // a 500 error.
//     const app = catalyst.initialize(req, { scope: "admin" });

//     if (method === "GET") {
//       const budgetRequestStartedAt = Date.now();
//       const budgetStages = [];
//       WRITE_STATS.written = 0;
//       WRITE_STATS.skipped = 0;
//       WRITE_STATS.ms = 0;
//       WRITE_STATS.fields = {};
//       WRITE_STATS.columnsMs = 0;
//       const logBudgetStage = (stage, details = {}) => {
//         budgetStages.push(
//           stage + " @" + (Date.now() - budgetRequestStartedAt) + "ms",
//         );
//         console.info("[budgetmasterapi:get]", {
//           stage,
//           elapsedMs: Date.now() - budgetRequestStartedAt,
//           ...details,
//         });
//       };
//       logBudgetStage("request started");

//       // Keep this endpoint limited to the three budget tables. The frontend
//       // already loads the full employee roster through employeesapi; scanning
//       // both employee tables again here caused Catalyst's execution timeout.
//       // Avoid overlapping multiple datastore scans on the same request.
//       const cachedSource = await readBudgetSourceSnapshot(app);
//       const rawBundle = cloneBudgetBundle(cachedSource.rawBundle);
//       const sourceRows = cachedSource.sourceRows;
//       logBudgetStage("shared budget/source snapshot ready", {
//         masterRows: rawBundle.master.length,
//         techEdRows: rawBundle.techEd.length,
//         compManagerRows: rawBundle.compManager.length,
//         appraisalRows: sourceRows.appraisalRows.length,
//         payrollRows: sourceRows.payrollRows.length,
//       });
//       const techEdOwners = await readTechEdOwners(app, sourceRows);
//       logBudgetStage("Tech-Ed owners resolved", {
//         owners: techEdOwners.length,
//       });
//       const requestUrl = new URL(String(req.url || "/"), "http://local");
//       const requestParams = req.queryParams || req.query || {};
//       const requestedBudgetLocation = String(
//         a?.role === "locationHr"
//           ? a.scope?.location || ""
//           : requestParams.location ||
//               requestUrl.searchParams.get("location") ||
//               "",
//       ).trim();
//       let calculatedBundle = rawBundle;
//       try {
//         const requestedBudgetCycleType = String(
//           requestParams.cycleType ||
//             requestUrl.searchParams.get("cycleType") ||
//             "",
//         ).trim();
//         calculatedBundle = await calculateBudgetBases(
//           app,
//           rawBundle,
//           techEdOwners,
//           sourceRows,
//           requestedBudgetLocation,
//           requestedBudgetCycleType,
//         );
//         logBudgetStage("budget calculations and persistence complete", {
//           techEdRows: calculatedBundle.techEd.length,
//           compManagerRows: calculatedBundle.compManager.length,
//           activeCycleId: calculatedBundle.active_appraisal_cycle_id || "",
//         });
//         if (WRITE_STATS.written > 0) invalidateBudgetReadCache();
//       } catch (calculationError) {
//         // Never report a successful zero-budget response when source calculations
//         // failed. Return the actionable source/schema error to the frontend.
//         console.error("Budget base calculation failed:", calculationError);
//         return sendJson(res, 500, {
//           success: false,
//           message:
//             "Could not calculate budget from Appraisal_Sheet: " +
//             String(
//               (calculationError && calculationError.message) ||
//                 calculationError,
//             ),
//         });
//       }
//       // Resolve every Comp Manager allocation label from Employee_Master,
//       // not only managers present in the current Appraisal_Sheet roster.
//       // This applies uniformly to every location and keeps the stable Employee
//       // ID visible alongside the name (names alone are not unique).
//       const managerMasterRows = sourceRows.masterEmployeeRows || [];
//       const managerByEmployeeId = new Map();
//       const managerByRowId = new Map();
//       const managerByName = new Map();
//       managerMasterRows.forEach((employee) => {
//         const employeeId = String(
//           firstValue(employee, ["emp_id", "empId", "employee_id"]) || "",
//         ).trim();
//         const employeeName = String(
//           firstValue(employee, ["emp_name", "employee_name", "name"]) || "",
//         ).trim();
//         const rowId = idOf(employee);
//         if (employeeId)
//           managerByEmployeeId.set(employeeId.toLowerCase(), employee);
//         if (rowId) managerByRowId.set(String(rowId), employee);
//         if (employeeName)
//           managerByName.set(employeeName.toLowerCase(), employee);
//       });
//       // A Comp Manager who has since been deleted from Employee_Master is not
//       // sent back: the saved allocation row stays in Budget_Distribution_Comp
//       // (nothing is deleted from the table), but it no longer appears on the
//       // Budget Distribution screens. Only applied when Employee_Master was
//       // actually read, so a failed read never hides real allocations.
//       // Only a value that is an Employee ID (EMP004, LT02922) is judged this way; a manager
//       // saved by name (e.g. a director) is never hidden.
//       const managerFound = (row) => {
//         const rawManager = String(row.comp_manager || "").trim();
//         if (!rawManager) return true;
//         if (
//           !/^[A-Za-z]{1,6}\d{2,}$/.test(rawManager.split(/\s+-\s+/)[0].trim())
//         )
//           return true;
//         const parts = rawManager.split(/\s+-\s+/);
//         return Boolean(
//           managerByEmployeeId.get(parts[0].trim().toLowerCase()) ||
//           managerByRowId.get(parts[0].trim()) ||
//           managerByName.get(rawManager.toLowerCase()) ||
//           (parts.length > 1
//             ? managerByName.get(parts.slice(1).join(" - ").toLowerCase())
//             : null),
//         );
//       };
//       if (managerMasterRows.length) {
//         calculatedBundle.compManager = (
//           calculatedBundle.compManager || []
//         ).filter(managerFound);
//       }
//       calculatedBundle.compManager = (calculatedBundle.compManager || []).map(
//         (row) => {
//           const rawManager = String(row.comp_manager || "").trim();
//           if (!rawManager) return row;
//           const parts = rawManager.split(/\s+-\s+/);
//           const managerKey = parts[0].trim().toLowerCase();
//           const manager =
//             managerByEmployeeId.get(managerKey) ||
//             managerByRowId.get(parts[0].trim()) ||
//             managerByName.get(rawManager.toLowerCase()) ||
//             (parts.length > 1
//               ? managerByName.get(parts.slice(1).join(" - ").toLowerCase())
//               : null);
//           if (!manager) return row;
//           const employeeId = String(
//             firstValue(manager, ["emp_id", "empId", "employee_id"]) || "",
//           ).trim();
//           const employeeName = String(
//             firstValue(manager, ["emp_name", "employee_name", "name"]) || "",
//           ).trim();
//           return employeeId && employeeName
//             ? {
//                 ...row,
//                 comp_manager_display: employeeId + " - " + employeeName,
//               }
//             : row;
//         },
//       );

//       let sessionUser = null;
//       try {
//         sessionUser = await catalyst
//           .initialize(req)
//           .userManagement()
//           .getCurrentUser();
//       } catch (_) {
//         sessionUser = null;
//       }
//       const bundle = filterOwn(
//         calculatedBundle,
//         a,
//         techEdOwners,
//         sourceRows.masterEmployeeRows || [],
//         sourceRows.appraisalRows || [],
//         sessionUser,
//         requestedBudgetLocation,
//       );
//       let responseTechEdOwners = techEdOwners;
//       if (a?.role === "locationHr") {
//         const activeRef = cycleReference(
//           calculatedBundle.active_appraisal_cycle_id || "",
//         )
//           .trim()
//           .toLowerCase();
//         const activeCycleForBundle = (sourceRows.cycleRows || []).find(
//           (cycle) =>
//             cycleIdOf(cycle) ===
//             String(calculatedBundle.active_appraisal_cycle_id || ""),
//         );
//         const activeName = cycleNameOf(activeCycleForBundle || {})
//           .trim()
//           .toLowerCase();
//         const belongsToAssignedCycle = (row) => {
//           const ref = cycleReference(
//             value(row, "appraisal_cycle_id") || value(row, "cycle_id"),
//           )
//             .trim()
//             .toLowerCase();
//           return Boolean(
//             ref && (ref === activeRef || (activeName && ref === activeName)),
//           );
//         };
//         bundle.master = (bundle.master || []).filter(belongsToAssignedCycle);
//         bundle.techEd = (bundle.techEd || []).filter(belongsToAssignedCycle);
//         bundle.compManager = (bundle.compManager || []).filter(
//           belongsToAssignedCycle,
//         );
//         bundle.transferCompManager = (bundle.transferCompManager || []).filter(
//           belongsToAssignedCycle,
//         );
//         const rosterTechEd = new Set(
//           (bundle.employeeRoster || [])
//             .flatMap((employee) => [
//               ownerKey(employee.appraiser_tech_ed),
//               ownerKey(employee.appraiser_tech_ed_appraisal_sheet),
//             ])
//             .filter(Boolean),
//         );
//         if (calculatedBundle.diagnostics?.cycleType === "Exceptional") {
//           // Exceptional has no Annual Appraisal_Sheet roster. Resolve the Tech-Ed
//           // directory against Employee_Master and keep only owners in the assigned
//           // Location HR location instead of returning an empty or global list.
//           const normalizeLocation = (raw) =>
//             referenceText(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//           const selectedLocationRow = (sourceRows.locationRows || []).find((location) =>
//             [
//               firstValue(location, ["location_name", "name", "location"]),
//               firstValue(location, ["location_code", "code", "short_code"]),
//               idOf(location),
//             ].some((candidate) => normalizeLocation(candidate) === normalizeLocation(requestedBudgetLocation)),
//           );
//           const allowedLocationAliases = new Set([
//             requestedBudgetLocation,
//             selectedLocationRow && firstValue(selectedLocationRow, ["location_name", "name", "location"]),
//             selectedLocationRow && firstValue(selectedLocationRow, ["location_code", "code", "short_code"]),
//             selectedLocationRow && idOf(selectedLocationRow),
//           ].map(normalizeLocation).filter(Boolean));
//           const masterRows = sourceRows.masterEmployeeRows || [];
//           responseTechEdOwners = techEdOwners.filter((owner) => {
//             const master = masterRows.find((employee) =>
//               [
//                 firstValue(employee, ["emp_id", "employee_id"]),
//                 idOf(employee),
//               ].filter(Boolean).some((identity) =>
//                 [
//                   owner.employee_id,
//                   owner.row_id,
//                   owner.ROWID,
//                 ].filter(Boolean).some((alias) => normalizeLocation(identity) === normalizeLocation(alias)),
//               ),
//             );
//             if (!master) return false;
//             const ownerLocation = firstValue(master, [
//               "location",
//               "work_location",
//               "location_name",
//               "location_code",
//               "location_id",
//               "system_location",
//               "emp_location",
//             ]);
//             return allowedLocationAliases.has(normalizeLocation(ownerLocation));
//           });
//         } else {
//           responseTechEdOwners = techEdOwners.filter((owner) =>
//             [
//               owner.employee_id,
//               owner.row_id,
//               owner.ROWID,
//               owner.assignment,
//               owner.name,
//               owner.email,
//               owner.email_id,
//             ].some((value) => rosterTechEd.has(ownerKey(value))),
//           );
//         }
//       } else if (calculatedBundle.diagnostics?.cycleType === "Exceptional") {
//         // Global HR also sees only Tech-Eds belonging to the selected location.
//         const activeCycleForBundle = (sourceRows.cycleRows || []).find(
//           (cycle) => cycleIdOf(cycle) === String(calculatedBundle.active_appraisal_cycle_id || ""),
//         );
//         const selectedLocation =
//           requestedBudgetLocation ||
//           firstValue(activeCycleForBundle || {}, ["location", "cycle_location", "cycleLocation"]);
//         const normalizeLocation = (raw) =>
//           referenceText(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//         if (selectedLocation && !["all", "all locations"].includes(String(selectedLocation).trim().toLowerCase())) {
//           const selectedLocationRow = (sourceRows.locationRows || []).find((location) =>
//             [
//               firstValue(location, ["location_name", "name", "location"]),
//               firstValue(location, ["location_code", "code", "short_code"]),
//               idOf(location),
//             ].some((candidate) => normalizeLocation(candidate) === normalizeLocation(selectedLocation)),
//           );
//           const allowedLocationAliases = new Set([
//             selectedLocation,
//             selectedLocationRow && firstValue(selectedLocationRow, ["location_name", "name", "location"]),
//             selectedLocationRow && firstValue(selectedLocationRow, ["location_code", "code", "short_code"]),
//             selectedLocationRow && idOf(selectedLocationRow),
//           ].map(normalizeLocation).filter(Boolean));
//           const masterRows = sourceRows.masterEmployeeRows || [];
//           responseTechEdOwners = techEdOwners.filter((owner) => {
//             const master = masterRows.find((employee) =>
//               [
//                 firstValue(employee, ["emp_id", "employee_id"]),
//                 idOf(employee),
//               ].filter(Boolean).some((identity) =>
//                 [owner.employee_id, owner.row_id, owner.ROWID]
//                   .filter(Boolean)
//                   .some((alias) => normalizeLocation(identity) === normalizeLocation(alias)),
//               ),
//             );
//             if (!master) return false;
//             const ownerLocation = firstValue(master, [
//               "location", "work_location", "location_name", "location_code",
//               "location_id", "system_location", "emp_location",
//             ]);
//             return allowedLocationAliases.has(normalizeLocation(ownerLocation));
//           });
//         }
//       }
//       bundle.transferCompManager = (bundle.transferCompManager || []).map(
//         (row) => {
//           const rawOwner = String(row.comp_manager || "").trim();
//           const ownerPartsForIdentity = rawOwner.split(/\s+-\s+/);
//           const ownerIdForIdentity = ownerPartsForIdentity[0]
//             .trim()
//             .toLowerCase();
//           const ownerNameForIdentity =
//             ownerPartsForIdentity.length > 1
//               ? ownerPartsForIdentity.slice(1).join(" - ").trim().toLowerCase()
//               : "";
//           const signedInEmail = String(a.user?.email || a.user?.email_id || "")
//             .trim()
//             .toLowerCase();
//           const signedInName = String(
//             a.user?.name ||
//               a.user?.display_name ||
//               [a.user?.first_name, a.user?.last_name].filter(Boolean).join(" "),
//           )
//             .trim()
//             .toLowerCase();
//           const authenticatedEmployee = (
//             sourceRows.masterEmployeeRows || []
//           ).find((employee) => {
//             const employeeEmail = String(
//               firstValue(employee, [
//                 "email",
//                 "email_id",
//                 "work_email",
//                 "official_email",
//               ]) || "",
//             )
//               .trim()
//               .toLowerCase();
//             return signedInEmail && employeeEmail === signedInEmail;
//           });
//           const authenticatedEmployeeId = String(
//             firstValue(authenticatedEmployee, [
//               "emp_id",
//               "empId",
//               "employee_id",
//             ]) || "",
//           )
//             .trim()
//             .toLowerCase();
//           const isSignedInManager =
//             a.role === "compMgr" &&
//             Boolean(
//               (authenticatedEmployeeId &&
//                 ownerIdForIdentity === authenticatedEmployeeId) ||
//               (signedInName &&
//                 (ownerNameForIdentity === signedInName ||
//                   rawOwner.toLowerCase() === signedInName)),
//             );
//           const rawManager = String(row.comp_manager || "").trim();
//           if (!rawManager)
//             return { ...row, is_signed_in_manager: isSignedInManager };
//           const parts = rawManager.split(/\s+-\s+/);
//           const managerKey = parts[0].trim().toLowerCase();
//           const manager =
//             managerByEmployeeId.get(managerKey) ||
//             managerByRowId.get(parts[0].trim()) ||
//             managerByName.get(rawManager.toLowerCase()) ||
//             (parts.length > 1
//               ? managerByName.get(parts.slice(1).join(" - ").toLowerCase())
//               : null);
//           if (!manager)
//             return { ...row, is_signed_in_manager: isSignedInManager };
//           const employeeId = String(
//             firstValue(manager, ["emp_id", "empId", "employee_id"]) || "",
//           ).trim();
//           const employeeName = String(
//             firstValue(manager, ["emp_name", "employee_name", "name"]) || "",
//           ).trim();
//           return employeeId && employeeName
//             ? {
//                 ...row,
//                 comp_manager_display: employeeId + " - " + employeeName,
//                 is_signed_in_manager: isSignedInManager,
//               }
//             : { ...row, is_signed_in_manager: isSignedInManager };
//         },
//       );
//       const budgetCycleRefs = new Set(
//         (bundle.master || [])
//           .map((row) =>
//             String(row.appraisal_cycle_id || "")
//               .trim()
//               .toLowerCase(),
//           )
//           .filter(Boolean),
//       );
//       const isArchivedCycle = (cycle) => {
//         const status = String(
//           firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) ||
//             "",
//         )
//           .trim()
//           .toLowerCase();
//         const archived = firstValue(cycle, [
//           "archived",
//           "is_archived",
//           "isArchived",
//         ]);
//         const hidden = firstValue(cycle, ["hidden", "is_hidden"]);
//         return (
//           status === "archived" ||
//           [true, 1, "true", "1", "yes"].includes(
//             typeof archived === "string"
//               ? archived.trim().toLowerCase()
//               : archived,
//           ) ||
//           [true, 1, "true", "1", "yes"].includes(
//             typeof hidden === "string" ? hidden.trim().toLowerCase() : hidden,
//           )
//         );
//       };
//       // When the header names a Location / Cycle type, only that cycle may be
//       // shown. If that location has no such cycle (for example no Exceptional
//       // cycle yet), show nothing instead of falling back to another cycle such
//       // as the location's Annual cycle.
//       const displayRequestParams = req.queryParams || req.query || {};
//       const displayRequestUrl = new URL(String(req.url || "/"), "http://local");
//       const displayScopeRequested = Boolean(
//         String(
//           displayRequestParams.cycleType ||
//             displayRequestUrl.searchParams.get("cycleType") ||
//             "",
//         ).trim() ||
//         String(
//           displayRequestParams.location ||
//             displayRequestUrl.searchParams.get("location") ||
//             "",
//         ).trim(),
//       );
//       const displayCycle =
//         sourceRows.cycleRows.find(
//           (cycle) =>
//             cycleIdOf(cycle) ===
//             String(calculatedBundle.active_appraisal_cycle_id || ""),
//         ) ||
//         (displayScopeRequested
//           ? null
//           : sourceRows.cycleRows
//               .filter(
//                 (cycle) =>
//                   !isArchivedCycle(cycle) &&
//                   budgetCycleRefs.has(cycleIdOf(cycle).toLowerCase()),
//               )
//               .sort((left, right) => cycleRank(right) - cycleRank(left))[0] ||
//             null);
//       const displayCycleId = displayCycle ? cycleIdOf(displayCycle) : "";
//       logBudgetStage("response ready", {
//         returnedTechEdRows: bundle.techEd.length,
//         returnedCompManagerRows: bundle.compManager.length,
//         returnedRosterRows: (bundle.employeeRoster || []).length,
//       });
//       // Exceptional cycles have no Annual Appraisal_Sheet Tech-Ed assignments.
//       // Offer every active Employee_Master employee in the selected cycle location,
//       // so HR can choose the Tech-Ed owner before any Exceptional employees exist.
//       if (calculatedBundle.diagnostics?.cycleType === "Exceptional") {
//         const activeCycleForCandidates = (sourceRows.cycleRows || []).find(
//           (cycle) => cycleIdOf(cycle) === String(calculatedBundle.active_appraisal_cycle_id || ""),
//         );
//         const selectedLocationForCandidates =
//           requestedBudgetLocation ||
//           firstValue(activeCycleForCandidates || {}, ["location", "cycle_location", "cycleLocation"]);
//         responseTechEdOwners = buildTechEdCandidateDirectory(
//           sourceRows.masterEmployeeRows || [],
//           selectedLocationForCandidates,
//           sourceRows.locationRows || [],
//         );
//       }

//       return sendJsonCompressed(req, res, 200, {
//         success: true,
//         data: bundle.techEd,
//         master: bundle.master,
//         techEd: bundle.techEd,
//         compManager: bundle.compManager,
//         compManagerTransferOptions: bundle.transferCompManager || [],
//         techEdOwners: responseTechEdOwners,
//         employeeRoster: bundle.employeeRoster || [],
//         techEdCount: responseTechEdOwners.length,
//         diagnostics: calculatedBundle.diagnostics || null,
//         timing: { stages: budgetStages, writes: { ...WRITE_STATS } },
//         active_appraisal_cycle_id:
//           calculatedBundle.active_appraisal_cycle_id || "",
//         display_appraisal_cycle_id: displayCycleId,
//         more_records: false,
//         next_token: null,
//       });
//     }

//     if (method === "PUT") invalidateBudgetReadCache();

//     if (method !== "PUT") {
//       return sendJson(res, 405, {
//         success: false,
//         message: "Method not allowed",
//       });
//     }

//     // Comp Manager accounts no longer have Budget Distribution write actions.
//     // Their read-only allocation data remains available to shared appraisal calculations.
//     if (a?.role === "compMgr") {
//       throw new access.HttpError(
//         403,
//         "Budget Distribution is not available for Comp Manager accounts.",
//       );
//     }

//     const body = await parseBody(req);
//     const resource = String(body.resource || "master").toLowerCase();
//     let id = String(body.id || "").trim();

//     // HR may manage any non-archived cycle, including Closed cycles.
//     // Tech-Ed and Comp Manager may edit only an Active cycle.
//     const cycleRowsForWrite = await getAllRows(app, "Appraisal_Cycle_Master");
//     const budgetMasterRowsForWrite = await getAllRows(app, "Budget_Master");
//     const budgetCycleRefsForWrite = new Set(
//       budgetMasterRowsForWrite
//         .map((row) =>
//           cycleReference(value(row, "appraisal_cycle_id")).toLowerCase(),
//         )
//         .filter(Boolean),
//     );
//     const requestedCycleId = String(
//       body.appraisal_cycle_id || body.cycle_id || "",
//     ).trim();
//     const requestedCycleKey = requestedCycleId.toLowerCase();
//     // Location HR may perform the same budget operations as Global HR, but
//     // only against a cycle belonging to its assigned location.
//     const assignedLocation =
//       a?.role === "locationHr" ? String(a.scope?.location || "").trim() : "";
//     const locationRowsForWrite = assignedLocation
//       ? await getAllRows(app, "Location_Master")
//       : [];
//     const normalizeLocationKey = (raw) =>
//       String(raw || "")
//         .trim()
//         .toLowerCase()
//         .replace(/[^a-z0-9]/g, "");
//     const aliasesForLocation = (raw) => {
//       const key = normalizeLocationKey(raw);
//       const row = locationRowsForWrite.find((item) =>
//         [
//           firstValue(item, ["location_name", "name", "location"]),
//           firstValue(item, ["location_code", "code", "short_code"]),
//           idOf(item),
//         ].some((candidate) => normalizeLocationKey(candidate) === key),
//       );
//       return new Set(
//         [
//           raw,
//           row && firstValue(row, ["location_name", "name", "location"]),
//           row && firstValue(row, ["location_code", "code", "short_code"]),
//           row && idOf(row),
//         ]
//           .map(normalizeLocationKey)
//           .filter(Boolean),
//       );
//     };
//     const assignedLocationAliases = assignedLocation
//       ? aliasesForLocation(assignedLocation)
//       : new Set();
//     const cycleIsInAssignedLocation = (cycle) => {
//       if (!assignedLocation) return true;
//       const cycleLocation = String(
//         firstValue(cycle || {}, [
//           "location",
//           "cycle_location",
//           "cycleLocation",
//         ]) || "",
//       ).trim();
//       if (
//         !cycleLocation ||
//         ["all", "all locations"].includes(cycleLocation.toLowerCase())
//       )
//         return false;
//       const cycleAliases = aliasesForLocation(cycleLocation);
//       return [...assignedLocationAliases].some((alias) =>
//         cycleAliases.has(alias),
//       );
//     };
//     const cycleHasBudgetMasterForWrite = (cycle) =>
//       [cycleIdOf(cycle), cycleNameOf(cycle)].some((ref) =>
//         budgetCycleRefsForWrite.has(
//           String(ref || "")
//             .trim()
//             .toLowerCase(),
//         ),
//       );
//     const isArchivedForWrite = (cycle) => {
//       const status = String(
//         firstValue(cycle, ["status", "cycle_status", "appraisal_status"]) || "",
//       )
//         .trim()
//         .toLowerCase();
//       const archived = firstValue(cycle, [
//         "archived",
//         "is_archived",
//         "isArchived",
//       ]);
//       const hidden = firstValue(cycle, ["hidden", "is_hidden"]);
//       return (
//         status === "archived" ||
//         [true, 1, "true", "1", "yes"].includes(
//           typeof archived === "string"
//             ? archived.trim().toLowerCase()
//             : archived,
//         ) ||
//         [true, 1, "true", "1", "yes"].includes(
//           typeof hidden === "string" ? hidden.trim().toLowerCase() : hidden,
//         )
//       );
//     };
//     const selectedCycleForWrite = requestedCycleId
//       ? cycleRowsForWrite.find((cycle) =>
//           [cycleIdOf(cycle), cycleNameOf(cycle)].some(
//             (ref) =>
//               String(ref || "")
//                 .trim()
//                 .toLowerCase() === requestedCycleKey,
//           ),
//         ) || null
//       : cycleRowsForWrite.find(
//           (cycle) =>
//             String(
//               firstValue(cycle, [
//                 "status",
//                 "cycle_status",
//                 "appraisal_status",
//               ]) || "",
//             )
//               .trim()
//               .toLowerCase() === "active" &&
//             cycleHasBudgetMasterForWrite(cycle) &&
//             cycleIsInAssignedLocation(cycle),
//         ) || null;
//     if (
//       assignedLocation &&
//       selectedCycleForWrite &&
//       !cycleIsInAssignedLocation(selectedCycleForWrite)
//     ) {
//       throw new access.HttpError(
//         403,
//         "You can manage budgets only for cycles in your assigned location: " +
//           assignedLocation +
//           ".",
//       );
//     }
//     const selectedCycleIdForWrite = selectedCycleForWrite
//       ? cycleIdOf(selectedCycleForWrite)
//       : "";
//     const selectedCycleStatusForWrite = String(
//       firstValue(selectedCycleForWrite || {}, [
//         "status",
//         "cycle_status",
//         "appraisal_status",
//       ]) || "",
//     )
//       .trim()
//       .toLowerCase();
//     if (!selectedCycleForWrite || isArchivedForWrite(selectedCycleForWrite)) {
//       throw new access.HttpError(
//         409,
//         "Select a valid, non-archived appraisal cycle.",
//       );
//     }
//     if (
//       selectedCycleStatusForWrite !== "active" &&
//       !isHR(a.user) &&
//       a?.role !== "locationHr"
//     ) {
//       throw new access.HttpError(
//         403,
//         "Closed appraisal cycles are read-only for Tech-Ed and Comp Manager.",
//       );
//     }
//     if (
//       !cycleHasBudgetMasterForWrite(selectedCycleForWrite) &&
//       resource !== "master"
//     ) {
//       throw new access.HttpError(
//         409,
//         "The selected cycle has no Budget Master allocation.",
//       );
//     }
//     const activeCycleIdForWrite = selectedCycleIdForWrite;
//     const activeCycleNameForWrite = cycleNameOf(selectedCycleForWrite)
//       .trim()
//       .toLowerCase();
//     if (
//       requestedCycleId &&
//       requestedCycleId !== activeCycleIdForWrite &&
//       requestedCycleId.toLowerCase() !== activeCycleNameForWrite
//     ) {
//       throw new access.HttpError(
//         409,
//         "The budget row does not belong to the selected appraisal cycle.",
//       );
//     }
//     if (id) {
//       const tableId =
//         resource === "master"
//           ? "Budget_Master"
//           : resource === "distribution"
//             ? "Budget_Distribution"
//             : resource === "comp" || resource === "compmanager"
//               ? "Budget_Distribution_Comp"
//               : "";
//       if (tableId) {
//         const targetRows = await getAllRows(app, tableId);
//         const target = targetRows.find((row) => idOf(row) === id);
//         let rowCycleId = String(
//           value(target, "appraisal_cycle_id") || "",
//         ).trim();
//         if (
//           !rowCycleId &&
//           target &&
//           (resource === "comp" || resource === "compmanager")
//         ) {
//           const parentId = String(
//             value(target, "budget_distribution_id") || "",
//           ).trim();
//           const parent = (await getAllRows(app, "Budget_Distribution")).find(
//             (row) => idOf(row) === parentId,
//           );
//           rowCycleId = String(value(parent, "appraisal_cycle_id") || "").trim();
//         }
//         const matchesActiveCycle =
//           rowCycleId === activeCycleIdForWrite ||
//           rowCycleId.toLowerCase() === activeCycleNameForWrite;
//         if (!target || !matchesActiveCycle) {
//           throw new access.HttpError(
//             409,
//             "This budget allocation belongs to a different appraisal cycle.",
//           );
//         }
//       }
//     }

//     // Upsert cycle-scoped allocations using the actual foreign-key ROWIDs.
//     // Budget_Master.appraisal_cycle_id and both cycle/parent columns are Data Store
//     // foreign keys; the Tech-ED/Comp Manager varchar columns store business IDs.
//     if (
//       !id &&
//       resource === "master" &&
//       String(body.appraisal_cycle_id || "").trim()
//     ) {
//       if (
//         a.enforced &&
//         !Boolean(a.scope && a.scope.all) &&
//         !isHR(a.user) &&
//         a.role !== "locationHr"
//       ) {
//         throw new access.HttpError(
//           403,
//           "Only HR or Location HR can update Budget Master.",
//         );
//       }
//       if (!a.enforced && a.role !== "locationHr") {
//         const currentUser = await app.userManagement().getCurrentUser();
//         if (!currentUser || !isHR(currentUser)) {
//           return sendJson(res, 403, {
//             success: false,
//             message: "Only HR can update Budget Master.",
//           });
//         }
//       }
//       const cycleId = String(body.appraisal_cycle_id).trim();
//       const existing = (await getAllRows(app, "Budget_Master")).find(
//         (row) => cycleReference(value(row, "appraisal_cycle_id")) === cycleId,
//       );
//       if (existing) {
//         // Setup/retry must be idempotent: never reset an existing location's
//         // budget percentage, original snapshot, utilization, or applied amount
//         // merely because the temporary cycle-setup button was clicked again.
//       return sendJson(res, 200, {
//           success: true,
//           resource: "master",
//           data: mapMaster(existing),
//           existing: true,
//         });
//       } else {
//         const masterTable = app.datastore().table(TABLES.master);
//         const created = await masterTable.insertRow({
//           appraisal_cycle_id: cycleId,
//           budget_percentage: n(body.budget_percentage),
//           budget_utilized: n(body.budget_utilized),
//           org_budget_base: n(body.org_budget_base),
//           calculated_budget: n(body.calculated_budget),
//           applied_budget: n(body.applied_budget),
//         });
//         id = idOf(created);
//       }
//     }

//     if (
//       !id &&
//       resource === "distribution" &&
//       String(body.appraisal_cycle_id || "").trim() &&
//       String(body.appraiser_tech_ed_id || "").trim()
//     ) {
//       const cycleId = String(body.appraisal_cycle_id).trim();
//       const techEdId = String(body.appraiser_tech_ed_id)
//         .trim()
//         .split(/\s+-\s+/)[0]
//         .slice(0, 20);
//       if (
//         a.enforced &&
//         !Boolean(a.scope && a.scope.all) &&
//         !isHR(a.user) &&
//         a.role !== "locationHr" &&
//         !matchesTechEdOwner(techEdId, a, await readTechEdOwners(app))
//       ) {
//         throw new access.HttpError(
//           403,
//           "You can only configure your own Tech-Ed budget.",
//         );
//       }
//       if (a?.role !== "locationHr") {
//         access.guard(a, () => access.requireAction(a, "changeBudgetConfig"));
//       }
//       const employeeMasterRowsForOwner = await getAllRows(app, "Employee_Master");
//       const selectedOwner = employeeMasterRowsForOwner.find((employee) =>
//         [readField(employee, ["emp_id", "employee_id"]), idOf(employee)]
//           .some((identity) => ownerKey(identity) === ownerKey(techEdId)),
//       );
//       const selectedOwnerAliases = new Set([
//         techEdId,
//         selectedOwner && idOf(selectedOwner),
//         selectedOwner && readField(selectedOwner, ["emp_id", "employee_id"]),
//         selectedOwner && readField(selectedOwner, ["emp_name", "employee_name", "name"]),
//       ].map(ownerKey).filter(Boolean));
//       const existing = (await getAllRows(app, "Budget_Distribution")).find((row) =>
//         String(value(row, "appraisal_cycle_id")) === cycleId &&
//         [
//           readField(row, ["appraiser_tech_ed", "appraiser_tech_ed_id", "tech_ed_id", "tech_ed"]),
//         ].some((owner) => selectedOwnerAliases.has(ownerKey(referenceText(owner)))),
//       );
//       if (existing) {
//         id = idOf(existing);
//       } else {
//         const distTable = app.datastore().table(TABLES.distribution);
//         const calcField = pickColumn(
//           await getColumnNames(distTable),
//           ["calculated_budget", "claculated_budget"],
//           "claculated_budget",
//         );
//         const employeeMasterRows = await getAllRows(app, "Employee_Master");
//         const selectedTechEd = employeeMasterRows.find((employee) =>
//           [
//             readField(employee, ["emp_id", "employee_id"]),
//             idOf(employee),
//           ].some((identity) => ownerKey(identity) === ownerKey(techEdId)),
//         );
//         if (!selectedTechEd) {
//           throw new access.HttpError(400, "The selected Tech-Ed employee was not found in Employee_Master.");
//         }
//         const distributionColumns = await getColumnNames(distTable);
//         const hasColumn = (name) =>
//           distributionColumns instanceof Set
//             ? distributionColumns.has(name)
//             : Array.isArray(distributionColumns)
//               ? distributionColumns.some((column) => String(column).toLowerCase() === name.toLowerCase())
//               : name === "appraiser_tech_ed_id";
//         const insertData = {
//           appraisal_cycle_id: cycleId,
//           percentage:
//             body.percentage === "" || body.percentage === undefined
//               ? null
//               : n(body.percentage),
//           budget_base: n(body.budget_base),
//           [calcField]: n(body.calculated_budget),
//           applied_budget: n(body.applied_budget),
//           total_utilization: n(body.total_utilization),
//         };
//         // Store both the stable employee ID and the actual Employee_Master
//         // lookup ROWID when those columns exist in this Data Store schema.
//         if (hasColumn("appraiser_tech_ed_id")) insertData.appraiser_tech_ed_id = techEdId;
//         if (hasColumn("appraiser_tech_ed")) insertData.appraiser_tech_ed = idOf(selectedTechEd);
//         if (!hasColumn("appraiser_tech_ed_id") && !hasColumn("appraiser_tech_ed")) {
//           throw new Error("Budget_Distribution has no Tech-Ed owner column.");
//         }
//         const created = await distTable.insertRow(insertData);
//         id = idOf(created);
//       }
//     }

//     // A Comp Manager in the Tech-ED's team may have no Budget_Distribution_Comp
//     // row yet: create it under the parent allocation, then update it below.
//     if (
//       !id &&
//       (resource === "comp" || resource === "compmanager") &&
//       body.budget_distribution_id &&
//       String(body.comp_manager || "").trim()
//     ) {
//       const parentId = String(body.budget_distribution_id).trim();
//       const compName = String(body.comp_manager).trim();
//       const parent = (await getAllRows(app, "Budget_Distribution")).find(
//         (row) => idOf(row) === parentId,
//       );
//       if (!parent) {
//         return sendJson(res, 400, {
//           success: false,
//           message: "The parent Tech-Ed budget allocation was not found.",
//         });
//       }
//       const parentCycleId = String(
//         value(parent, "appraisal_cycle_id") || "",
//       ).trim();
//       if (
//         parentCycleId !== activeCycleIdForWrite &&
//         parentCycleId.toLowerCase() !== activeCycleNameForWrite
//       ) {
//         throw new access.HttpError(
//           409,
//           "Comp Manager budgets can only be created under the Active appraisal cycle.",
//         );
//       }
//       const adminScope = Boolean(a && a.scope && a.scope.all);
//       if (
//         a.enforced &&
//         !adminScope &&
//         !matchesTechEdOwner(
//           value(parent, "appraiser_tech_ed_id"),
//           a,
//           await readTechEdOwners(app),
//         )
//       ) {
//         throw new access.HttpError(
//           403,
//           "You can only update Comp Manager budgets under your Tech-Ed.",
//         );
//       }
//       const existingComp = (
//         await getAllRows(app, "Budget_Distribution_Comp")
//       ).find(
//         (row) =>
//           String(value(row, "budget_distribution_id")) === parentId &&
//           ownerKey(value(row, "comp_manager")) === ownerKey(compName),
//       );
//       if (existingComp) {
//         id = idOf(existingComp);
//       } else {
//         const compTable = app.datastore().table(TABLES.comp);
//         const calcField = pickColumn(
//           await getColumnNames(compTable),
//           ["calculated_budget", "claculated_budget"],
//           "calculated_budget",
//         );
//         const created = await compTable.insertRow({
//           appraisal_cycle_id: String(value(parent, "appraisal_cycle_id")),
//           budget_distribution_id: parentId,
//           comp_manager: compName,
//           percentage: 0,
//           budget_base: n(body.budget_base),
//           [calcField]: 0,
//           applied_budget: 0,
//           total_utilization: 0,
//         });
//         id = idOf(created);
//         // Two saves at the same moment (double click, two tabs) can both miss
//         // the row above and both insert. Keep the oldest row for this Comp
//         // Manager under this Tech-Ed allocation and remove the others; every
//         // such request ends up updating that same row.
//         id = await keepOneCompRow(app, compTable, parentId, compName, id);
//       }
//     }
//     if (!id)
//       return sendJson(res, 400, {
//         success: false,
//         message: "Budget row id is required.",
//       });

//     const tables = {
//       master: { table: TABLES.master, mapper: mapMaster },
//       distribution: { table: TABLES.distribution, mapper: mapDistribution },
//       comp: { table: TABLES.comp, mapper: mapComp },
//       compmanager: { table: TABLES.comp, mapper: mapComp },
//     };
//     const target = tables[resource];
//     if (!target)
//       return sendJson(res, 400, {
//         success: false,
//         message: "Invalid budget resource.",
//       });

//     const isAdminScope = Boolean(a && a.scope && a.scope.all);
//     if (!a.enforced) {
//       const user = await app.userManagement().getCurrentUser();
//       if (!user)
//         return sendJson(res, 401, {
//           success: false,
//           message: "Authentication is required.",
//         });
//       if (!isHR(user) && resource === "master") {
//         return sendJson(res, 403, {
//           success: false,
//           message: "Only HR can update Budget Master.",
//         });
//       }
//     }

//     const table = app.datastore().table(target.table);
//     const currentRows = await getAllRows(
//       app,
//       Object.keys(TABLES).find((key) => TABLES[key] === target.table) ===
//         "master"
//         ? "Budget_Master"
//         : Object.keys(TABLES).find((key) => TABLES[key] === target.table) ===
//             "distribution"
//           ? "Budget_Distribution"
//           : "Budget_Distribution_Comp",
//     );
//     const current = currentRows.find((row) => idOf(row) === id);
//     if (!current)
//       return sendJson(res, 404, {
//         success: false,
//         message: "Budget row not found.",
//       });

//     if (resource === "comp" || resource === "compmanager") {
//       const requestedPercentage = Object.prototype.hasOwnProperty.call(
//         body,
//         "percentage",
//       )
//         ? Number(body.percentage)
//         : n(value(current, "percentage"));
//       if (
//         !Number.isFinite(requestedPercentage) ||
//         requestedPercentage < 0 ||
//         requestedPercentage > 100
//       ) {
//         return sendJson(res, 400, {
//           success: false,
//           message:
//             "Comp Manager allotment percentage must be between 0 and 100.",
//         });
//       }

//       const parentId = String(value(current, "budget_distribution_id") || "");
//       const parentRows = await getAllRows(app, "Budget_Distribution");
//       const parent = parentRows.find((row) => idOf(row) === parentId);
//       if (!parent) {
//         return sendJson(res, 400, {
//           success: false,
//           message: "The parent Tech-Ed budget allocation was not found.",
//         });
//       }

//       // Business rule: a Comp Manager's Allot % is applied to that manager's
//       // own team CTC base (Updated Budget = base x % / 100), and the Comp
//       // Managers' budgets together may not exceed the Tech-Ed's Updated Budget.
//       // The server recomputes the amount from its own stored base instead of
//       // trusting the browser's applied_budget, so both sides always agree.
//       const storedBase = n(value(current, "budget_base"));
//       const rowBase = storedBase > 0 ? storedBase : n(body.budget_base);
//       const requestedApplied = (rowBase * requestedPercentage) / 100;
//       body.applied_budget = requestedApplied;
//       // The stored base is refreshed from Appraisal_Sheet on every read; a
//       // value posted by the browser must not overwrite it.
//       if (storedBase > 0) delete body.budget_base;
//       const siblings = await getAllRows(app, "Budget_Distribution_Comp");
//       // Recalculate the Tech-Ed limit from its saved base and percentage.
//       // applied_budget is a cached amount and may be stale if a prior refresh
//       // did not run; the percentage formula is the source of truth.
//       const parentBase = n(value(parent, "budget_base"));
//       const parentPctRaw = value(parent, "percentage");
//       const parentPctIsSet =
//         parentPctRaw !== null &&
//         parentPctRaw !== undefined &&
//         String(parentPctRaw).trim() !== "";
//       const calculatedParentBudget =
//         parentBase > 0 && parentPctIsSet
//           ? (parentBase * n(parentPctRaw)) / 100
//           : n(value(parent, "applied_budget"));
//       // Existing Comp Manager allocations are recomputed from their own base
//       // and percentage. If a legacy row has no usable base/percentage snapshot,
//       // count its saved applied amount instead of silently treating it as zero.
//       const savedCompAllocation = (row) => {
//         const base = n(value(row, "budget_base"));
//         const pctRaw = value(row, "percentage");
//         const pctIsSet =
//           pctRaw !== null &&
//           pctRaw !== undefined &&
//           String(pctRaw).trim() !== "";
//         return base > 0 && pctIsSet
//           ? (base * n(pctRaw)) / 100
//           : n(value(row, "applied_budget"));
//       };
//       const totalAfter =
//         siblings
//           .filter(
//             (row) =>
//               String(value(row, "budget_distribution_id") || "") === parentId &&
//               idOf(row) !== id,
//           )
//           .filter((row) => {
//             // A Comp Manager whose team is now empty holds no budget.
//             const live = value(row, "current_headcount");
//             return !(String(live).trim() !== "" && n(live) === 0);
//           })
//           .reduce((sum, row) => sum + savedCompAllocation(row), 0) +
//         requestedApplied;
//       const parentBudget = calculatedParentBudget;
//       // One rupee of tolerance for floating point / rounding.
//       if (totalAfter > parentBudget + 1) {
//         return sendJson(res, 400, {
//           success: false,
//           message:
//             "Allocation blocked: Comp Manager budgets would total " +
//             Math.round(totalAfter).toLocaleString("en-IN") +
//             ", exceeding the Tech-Ed's available budget of " +
//             Math.round(parentBudget).toLocaleString("en-IN") +
//             ". Reduce one or more Comp Manager percentages.",
//         });
//       }
//     }

//     if (a.enforced && !isAdminScope) {
//       if (
//         resource === "distribution" &&
//         !matchesTechEdOwner(
//           value(current, "appraiser_tech_ed_id"),
//           a,
//           await readTechEdOwners(app),
//         )
//       ) {
//         throw new access.HttpError(
//           403,
//           "You can only update your own Tech-Ed budget.",
//         );
//       }
//       if (resource === "comp" || resource === "compmanager") {
//         const parentId = String(value(current, "budget_distribution_id") || "");
//         const parents = await getAllRows(app, "Budget_Distribution");
//         const parent = parents.find((row) => idOf(row) === parentId);
//         if (
//           !parent ||
//           !matchesTechEdOwner(
//             value(parent, "appraiser_tech_ed_id"),
//             a,
//             await readTechEdOwners(app),
//           )
//         ) {
//           throw new access.HttpError(
//             403,
//             "You can only update Comp Manager budgets under your Tech-Ed.",
//           );
//         }
//       }
//       if (resource === "master" && !isHR(a.user)) {
//         throw new access.HttpError(403, "Only HR can update Budget Master.");
//       }
//       // A Tech-Ed's own budget (their Budget_Distribution row) is set by HR.
//       // The Tech-Ed allots it onward on the Comp Manager rows, whose total
//       // is capped at this budget above.
//       if (
//         resource === "distribution" &&
//         a.role !== "hr" &&
//         a.role !== "locationHr" &&
//         [
//           "percentage",
//           "budget_base",
//           "applied_budget",
//           "calculated_budget",
//           "claculated_budget",
//         ].some((key) => Object.prototype.hasOwnProperty.call(body, key))
//       ) {
//         throw new access.HttpError(
//           403,
//           "Only HR can change a Tech-Ed's budget.",
//         );
//       }
//     }

//     const fieldsByResource = {
//       master: [
//         "budget_percentage",
//         "org_budget_base",
//         "budget_utilized",
//         "calculated_budget",
//         "applied_budget",
//       ],
//       distribution: [
//         "percentage",
//         "budget_base",
//         "total_utilization",
//         "applied_budget",
//         "appraisal_cycle_id",
//         "appraiser_tech_ed_id",
//       ],
//       comp: [
//         "percentage",
//         "budget_base",
//         "total_utilization",
//         "applied_budget",
//         "comp_manager",
//         "budget_distribution_id",
//         "appraisal_cycle_id",
//       ],
//     };
//     const fields = [
//       ...fieldsByResource[resource === "compmanager" ? "comp" : resource],
//     ];
//     let resourceColumns = null;
//     if (
//       resource === "distribution" ||
//       resource === "comp" ||
//       resource === "compmanager"
//     ) {
//       const columns = await getColumnNames(table);
//       resourceColumns = columns;
//       const fallback =
//         resource === "distribution" ? "claculated_budget" : "calculated_budget";
//       fields.push(
//         pickColumn(
//           columns,
//           ["calculated_budget", "claculated_budget"],
//           fallback,
//         ),
//       );
//     }
//     const update = { ROWID: id };
//     fields.forEach((key) => {
//       if (Object.prototype.hasOwnProperty.call(body, key)) {
//         update[key] = body[key];
//         // Store the stable business employee ID in the varchar Tech-Ed field,
//         // even when the UI submits the friendly "Employee ID - Name" label.
//         if (resource === "distribution" && key === "appraiser_tech_ed_id") {
//           update[key] = String(body[key] || "")
//             .trim()
//             .split(/\s+-\s+/)[0]
//             .slice(0, 20);
//         }
//       }
//       // Frontend uses calculated_budget. Persist to whichever calculated
//       // amount column actually exists in this Data Store table.
//       if (
//         (key === "claculated_budget" || key === "calculated_budget") &&
//         Object.prototype.hasOwnProperty.call(body, "calculated_budget")
//       ) {
//         update[key] = body.calculated_budget;
//       }
//     });

//     const changed = Object.keys(update).filter((key) => key !== "ROWID");
//     if (!changed.length)
//       return sendJson(res, 400, {
//         success: false,
//         message: "No budget fields were provided.",
//       });

//     access.guard(a, function () {
//       if (
//         resource === "master" ||
//         resource === "distribution" ||
//         resource === "comp" ||
//         resource === "compmanager"
//       ) {
//         if (
//           changed.some((key) =>
//             [
//               "budget_percentage",
//               "org_budget_base",
//               "budget_base",
//               "percentage",
//               "calculated_budget",
//               "claculated_budget",
//               "applied_budget",
//             ].includes(key),
//           )
//         ) {
//           try {
//             access.requireAction(a, "changeBudgetConfig");
//           } catch (e) {
//             if (!(e instanceof access.HttpError)) throw e;
//           }
//         }
//         if (
//           changed.some((key) =>
//             ["budget_utilized", "total_utilization"].includes(key),
//           )
//         ) {
//           try {
//             access.requireAction(a, "allotNextLevel");
//           } catch (e) {
//             if (!(e instanceof access.HttpError)) throw e;
//           }
//         }
//       }
//     });

//     const updated = await table.updateRow(update);
//     return sendJson(res, 200, {
//       success: true,
//       resource,
//       data: target.mapper(updated),
//     });
//   } catch (error) {
//     if (error instanceof access.HttpError) return sendAccessError(res, error);
//     console.error("budgetmasterapi:", error);
//     return sendJson(res, 500, {
//       success: false,
//       message: error && error.message ? error.message : "Budget API failed.",
//     });
//   }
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

// Budget base configuration (Annual). HR either uses Previous Total Rewards
// as shown on the Appraisal Sheet, or picks fields that are summed from each
// employee's latest cycle in Payroll_Data. Stored on Budget_Master as text:
// "previous_total_rewards" or a comma list of the field keys below.
const PREVIOUS_TOTAL_REWARDS = "previous_total_rewards";
const BUDGET_BASE_FIELD_COLUMNS = {
  performance_bonus: "performance_bonus",
  hike_amount: "hike_amount",
  retention_bonus: "retention_bonus",
  target_performance_agreed: "target_performance_bonus_for_next_year",
  joining_bonus: "joining_bonus",
  rb_to_be_paid: "rb_to_be_paid",
  pb_to_be_paid: "pb_to_be_paid",
  current_annual_base_pay: "current_annual_base_pay",
};
const BUDGET_BASE_FIELD_KEYS = Object.keys(BUDGET_BASE_FIELD_COLUMNS);

// -> { mode: "" | "rewards" | "fields", fields: [], text }
function parseBudgetBaseFields(raw) {
  const parts = String(raw === null || raw === undefined ? "" : raw)
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (parts.includes(PREVIOUS_TOTAL_REWARDS))
    return { mode: "rewards", fields: [], text: PREVIOUS_TOTAL_REWARDS };
  const fields = BUDGET_BASE_FIELD_KEYS.filter((key) => parts.includes(key));
  if (!fields.length) return { mode: "", fields: [], text: "" };
  return { mode: "fields", fields, text: fields.join(",") };
}

// Payroll_Data values for every configurable field, from one history row.
function budgetBaseHistoryFields(row) {
  const out = {};
  BUDGET_BASE_FIELD_KEYS.forEach((key) => {
    out[key] = row ? n(value(row, BUDGET_BASE_FIELD_COLUMNS[key])) : 0;
  });
  return out;
}

function sumBudgetBaseFields(historyFields, fields) {
  return (fields || []).reduce(
    (sum, key) => sum + n(historyFields && historyFields[key]),
    0,
  );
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
    ...(() => {
      const config = parseBudgetBaseFields(value(row, "budget_base_fields"));
      const pctSet =
        value(row, "budget_percentage") !== "" &&
        value(row, "budget_percentage") !== null &&
        value(row, "budget_percentage") !== undefined;
      // Auto-created rows hold 0 %, which is not an applied Org %.
      const legacy =
        !config.mode && pctSet && n(value(row, "budget_percentage")) > 0;
      return {
        budget_base_fields: config.text,
        budget_base_mode: legacy ? "rewards" : config.mode,
        budget_base_field_list: config.fields,
        budget_base_configured: Boolean(config.mode) || legacy,
        budget_base_legacy: legacy,
      };
    })(),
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
  // Match employeesapi's authoritative payroll-parts calculation even when a
  // stored total exists but omitted Joining Bonus. Only rebuild when both PB
  // and RB source columns and a usable base pay are present.
  const payrollBase = firstValue(record, [
    "current_annual_base_pay",
    "currentAnnualBasePay",
    "current_base_pay",
    "base_pay",
    "basePay",
  ]);
  const totalPbRaw = firstValue(record, ["total_pb", "totalPB"]);
  const allocatedPbRaw = firstValue(record, [
    "allocated_pb_amount",
    "allocatedPBAmount",
    "allocated_pb",
    "target_pb_allocated_for_may",
  ]);
  const offeredPbRaw = firstValue(record, [
    "new_pb_to_be_offered",
    "newPBToBeOffered",
    "performance_bonus",
  ]);
  const payrollRB = firstValue(record, ["new_rb", "newRB", "retention_bonus"]);
  const payrollJoining = firstValue(record, ["joining_bonus", "joiningBonus"]);
  const payrollNewBase = firstValue(record, ["new_base_pay", "newBasePay"]);
  const payrollHike = firstValue(record, ["hike_amount", "hikeAmount"]);
  const parsedPayrollBase = n(payrollBase);
  const hasRewardComponents = [
    totalPbRaw,
    allocatedPbRaw,
    offeredPbRaw,
    payrollRB,
    payrollJoining,
    payrollNewBase,
    payrollHike,
  ].some((value) => value !== "" && value !== null && value !== undefined);
  if (
    payrollBase !== "" &&
    payrollBase !== null &&
    payrollBase !== undefined &&
    parsedPayrollBase > 0 &&
    hasRewardComponents
  ) {
    const newBase =
      payrollNewBase !== "" &&
      payrollNewBase !== null &&
      payrollNewBase !== undefined &&
      n(payrollNewBase) > 0
        ? n(payrollNewBase)
        : parsedPayrollBase + n(payrollHike);
    const pb =
      totalPbRaw !== "" && totalPbRaw !== null && totalPbRaw !== undefined
        ? n(totalPbRaw)
        : n(allocatedPbRaw) + n(offeredPbRaw);
    return newBase + pb + n(payrollRB) + n(payrollJoining);
  }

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
    "joining_bonus",
    "joiningBonus",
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
  const joining = n(
    firstValue(record, ["joining_bonus", "joiningBonus"]),
  );
  return base + hike + pb + retention + joining;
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
    const exceptionalBonuses = await getAllRows(app, "Bonus_Details");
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
    // Budget_Distribution may store the Tech-Ed lookup as Employee_Master
    // ROWID while the employee-side assignment resolves to a business ID.
    // Canonicalise both to the Employee ID before rolling up utilisation.
    const canonicalTechEdKey = (raw) => {
      const text = referenceText(raw);
      if (!text) return "";
      const parts = text.split(/\s+-\s+/);
      const linked = masterByRowId.get(text) ||
        masterByEmployeeId.get(parts[0].toLowerCase()) ||
        masterEmployeeRows.find((employee) =>
          String(firstValue(employee, ["emp_name", "employee_name", "name"]) || "").trim().toLowerCase() ===
          (parts.length > 1 ? parts.slice(1).join(" - ") : text).toLowerCase(),
        );
      return ownerKey(firstValue(linked, ["emp_id", "employee_id", "empId"]) || parts[0] || text);
    };
    // Exceptional budget is consumed only after the final HR approval.
    // Draft, pending, in-approval, sent-back, rejected and withdrawn requests
    // do not consume the organisation or Tech-Ed allocation.
    const COUNTED_EXCEPTIONAL_STATUSES = new Set(["approved"]);
    const exceptionalStatusByEmployee = new Map();
    exceptionalAppraisals.forEach((row) => {
      const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
      if (!exceptionalAliases.has(cycleRef)) return;
      const employeeId = employeeIdOf(row).toLowerCase();
      if (employeeId) exceptionalStatusByEmployee.set(employeeId, String(row.appraisal_status || "").trim().toLowerCase());
    });
    // Approval status alone is not enough: an employee made Inactive in
    // Employee_Master must release Exceptional utilisation immediately, while
    // retaining their appraisal/approval records for reactivation.
    const isCurrentlyActive = (employeeId) => {
      const masterEmployee = masterByEmployeeId.get(String(employeeId || "").toLowerCase());
      const appraisal = exceptionalAppraisals.find((row) =>
        exceptionalAliases.has(cycleReference(row.appraisal_cycle_id).trim().toLowerCase()) &&
        employeeIdOf(row).toLowerCase() === String(employeeId || "").toLowerCase(),
      );
      const liveStatus =
        firstValue(masterEmployee, ["emp_status", "status", "employee_status"]) ||
        firstValue(appraisal, ["emp_status", "status", "employee_status"]);
      return String(liveStatus || "").trim().toLowerCase() === "active";
    };
    const countsTowardExceptionalBudget = (employeeId) =>
      isCurrentlyActive(employeeId) &&
      COUNTED_EXCEPTIONAL_STATUSES.has(exceptionalStatusByEmployee.get(employeeId) || "draft");
    // Recalculate each approved employee from the current source fields.
    // Do not trust Bonus_Details.budget_delta as the sole source: it can be
    // stale when the hike was saved to Exceptional_Appraisal_Sheet separately.
    // The approved amount is current hike + current PB delta + current RB delta.
    const consolidatedByEmployee = new Map();
    exceptionalBonuses.forEach((row) => {
      const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
      if (!exceptionalAliases.has(cycleRef)) return;
      if (String(row.record_type || "").trim().toUpperCase() !== "CONSOLIDATED") return;
      const employeeId = employeeIdOf(row).toLowerCase();
      if (!employeeId) return;
      consolidatedByEmployee.set(employeeId, row);
    });
    const utilizationByEmployee = new Map();
    exceptionalAppraisals.forEach((row) => {
      const cycleRef = cycleReference(row.appraisal_cycle_id).trim().toLowerCase();
      if (!exceptionalAliases.has(cycleRef)) return;
      const employeeId = employeeIdOf(row).toLowerCase();
      if (!employeeId || !countsTowardExceptionalBudget(employeeId)) return;
      const consolidated = consolidatedByEmployee.get(employeeId);
      const hike = n(firstValue(row, ["hike_amount", "hikeAmount"]));
      // Exceptional utilisation is exactly the approved employee's Hike +
      // New PB + New RB. Prefer the dedicated Exceptional appraisal values;
      // use the consolidated Bonus_Details values only for older rows where
      // the appraisal columns have not yet been populated.
      const appraisalPB = firstValue(row, ["new_pb", "newPB"]);
      const appraisalRB = firstValue(row, ["new_rb", "newRB"]);
      const hasAppraisalBonus =
        (appraisalPB !== "" && appraisalPB !== null && appraisalPB !== undefined) ||
        (appraisalRB !== "" && appraisalRB !== null && appraisalRB !== undefined);
      const newPB = hasAppraisalBonus
        ? n(appraisalPB)
        : n(firstValue(consolidated, ["pb_new_amount", "pb_new", "pbNewAmount"]));
      const newRB = hasAppraisalBonus
        ? n(appraisalRB)
        : n(firstValue(consolidated, ["rb_new_amount", "rb_new", "rbNewAmount"]));
      utilizationByEmployee.set(employeeId, hike + newPB + newRB);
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
      const techKey = canonicalTechEdKey(row.appraiser_tech_ed_id);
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
  // Budget base configuration saved on this cycle's Budget_Master row.
  const activeBudgetMaster = activeCycleRow
    ? (bundle.master || []).find((row) =>
        cycleAliasesFor(activeCycleRow).includes(
          cycleReference(row.appraisal_cycle_id).trim().toLowerCase(),
        ),
      ) || null
    : null;
  const activeBaseConfig = parseBudgetBaseFields(
    activeBudgetMaster?.budget_base_fields,
  );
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
    // Configurable Budget Base fields are selected from the employee's
    // applicable prior payroll cycle, not automatically from the shared
    // location-cycle row used by the Appraisal Sheet's Previous Total Rewards.
    // For Annual 2026, for example, HR's selected fields must read India -
    // Annual 2025. Same-year New Joiner payroll remains the correct source for
    // employees who joined during the current appraisal year.
    const latestRow =
      sameYearNewJoiner?.row ||
      priorAnnual?.row ||
      prior?.row ||
      sharedSource?.row ||
      currentPayroll?.row ||
      null;
    if (sharedSource && selectedCtc !== null && selectedCtc > 0)
      return { value: selectedCtc, source: "shared", latestRow };
    if (sameYearNewJoiner && selectedCtc !== null && selectedCtc > 0)
      return { value: selectedCtc, source: "new-joiner", latestRow };
    // The selected prior Annual payroll is the same source employeesapi uses
    // for Previous Total Rewards. Prefer its freshly rebuilt parts (including
    // Joining Bonus) over a stale saved Appraisal_Sheet snapshot.
    if (priorAnnual && selectedCtc !== null && selectedCtc > 0)
      return { value: selectedCtc, source: "prior-annual", latestRow };
    const priorCtc = prior ? previousCtc(prior.row) : null;
    if (priorCtc !== null && priorCtc > 0)
      return { value: priorCtc, source: "prior", latestRow };
    // Payroll history exists but its total is blank: the sheet shows the row's
    // own current CTC and does not reach back to an older payroll row.
    const hasHistory = Boolean(sharedSource || sameYearNewJoiner || prior);
    return {
      value: sheetRowCtc,
      source: hasHistory ? "current-after-history" : "current",
      latestRow,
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
    // Employee_Master is the live source of employment status. A generated
    // Appraisal_Sheet row can retain the status captured when it was created,
    // so always prefer the current master value when deciding budget inclusion.
    const rawStatus = String(
      firstValue(masterRow, ["emp_status", "status", "employee_status"]) ||
        firstValue(row, ["emp_status", "status", "employee_status"]) ||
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
      budget_base_history_fields: budgetBaseHistoryFields(
        sheetParity.latestRow,
      ),
      config_budget_base:
        activeBaseConfig.mode === "fields"
          ? sumBudgetBaseFields(
              budgetBaseHistoryFields(sheetParity.latestRow),
              activeBaseConfig.fields,
            )
          : null,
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
      // The generated Appraisal_Sheet is the operational roster displayed
      // by the Appraisal Sheet page, but an eligibility change must reach the
      // budget immediately: the cycle's Eligibility_List decision wins over
      // the generated row's eligible_status. Making an employee Not Eligible
      // removes them from Org / Tech-ED / Comp Manager budget base, Updated
      // Budget and utilisation at once (Generate Appraisal Sheet is not
      // needed for the budget). Rows without a decision keep the sheet value.
      const employeeStatus = String(employee.status || "").trim().toLowerCase();
      const active = employeeStatus === "active";
      const eligible =
        active &&
        (cycleEligibility ? cycleEligibility.eligible : Boolean(employee.eligible));
      return {
        ...employee,
        eligible,
        eligible_status: cycleEligibility
          ? cycleEligibility.eligible
            ? "Eligible"
            : "Not Eligible"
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
        employee.config_budget_base ??
        employee.previous_appraisal_total_ctc_with_rewards ??
        employee.base,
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
    // When HR picked fields in Budget Configuration, the base is the sum of
    // those fields from the employee's latest cycle instead.
    const sheetBaseValue = (employee) =>
      employee?.config_budget_base !== null &&
      employee?.config_budget_base !== undefined
        ? n(employee.config_budget_base)
        : n(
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
    // Base, so they use the same Active + Eligible roster (including the live
    // Eligibility_List decision). A Not Eligible employee leaves their
    // Tech-ED's base and allocated budget immediately.
    cycleFilteredEmployees.forEach((employee) => {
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

    if (resource === "budgetconfig") {
      if (
        !(a?.role === "hr" || a?.role === "locationHr" || isHR(a?.user))
      ) {
        throw new access.HttpError(
          403,
          "Only HR can change the Budget Configuration.",
        );
      }
      const requested = Array.isArray(body.fields)
        ? body.fields
        : String(body.fields || "").split(",");
      const cleaned = requested
        .map((field) => String(field || "").trim().toLowerCase())
        .filter(Boolean);
      const unknown = cleaned.filter(
        (field) =>
          field !== PREVIOUS_TOTAL_REWARDS &&
          !BUDGET_BASE_FIELD_KEYS.includes(field),
      );
      if (unknown.length)
        throw new access.HttpError(
          400,
          "Unknown budget base field: " + unknown.join(", "),
        );
      if (cleaned.includes(PREVIOUS_TOTAL_REWARDS) && cleaned.length > 1)
        throw new access.HttpError(
          400,
          "Use either Previous Total Rewards or the individual fields, not both.",
        );
      const nextConfig = parseBudgetBaseFields(cleaned.join(","));
      if (!nextConfig.mode)
        throw new access.HttpError(
          400,
          "Select Previous Total Rewards or at least one field.",
        );

      const inCycleForWrite = (row) => {
        const ref = cycleReference(value(row, "appraisal_cycle_id"))
          .trim()
          .toLowerCase();
        return (
          ref === String(activeCycleIdForWrite).toLowerCase() ||
          ref === activeCycleNameForWrite
        );
      };
      const masterTableForConfig = app.datastore().table(TABLES.master);
      const masterColumnsForConfig = await getColumnNames(masterTableForConfig);
      if (
        masterColumnsForConfig &&
        !masterColumnsForConfig.has("budget_base_fields")
      )
        throw new access.HttpError(
          409,
          "Budget_Master has no budget_base_fields column yet.",
        );
      let masterRow = budgetMasterRowsForWrite.find(inCycleForWrite) || null;
      if (!masterRow) {
        masterRow = await masterTableForConfig.insertRow({
          appraisal_cycle_id: activeCycleIdForWrite,
          budget_utilized: 0,
          org_budget_base: 0,
          calculated_budget: 0,
          applied_budget: 0,
        });
      }
      const previousMapped = mapMaster(masterRow);
      const previousText = previousMapped.budget_base_legacy
        ? PREVIOUS_TOTAL_REWARDS
        : previousMapped.budget_base_fields;
      const changed = previousText !== nextConfig.text;

      const clearOriginals = (columns) => {
        const out = {};
        ["original_budget_base", "original_base", "original_headcount"].forEach(
          (key) => {
            if (!columns || columns.has(key)) out[key] = null;
          },
        );
        return out;
      };
      let clearedRows = 0;
      if (changed) {
        const distTable = app.datastore().table(TABLES.distribution);
        const compTableForConfig = app.datastore().table(TABLES.comp);
        const [distColumns, compColumnsForConfig] = await Promise.all([
          getColumnNames(distTable),
          getColumnNames(compTableForConfig),
        ]);
        const distRows = (await getAllRows(app, "Budget_Distribution")).filter(
          inCycleForWrite,
        );
        const distIds = new Set(distRows.map(idOf));
        const compRows = (
          await getAllRows(app, "Budget_Distribution_Comp")
        ).filter(
          (row) =>
            inCycleForWrite(row) ||
            distIds.has(referenceText(value(row, "budget_distribution_id"))),
        );
        const calcFields = (columns) =>
          ["calculated_budget", "claculated_budget"].filter(
            (key) => !columns || columns.has(key),
          );
        const resetRow = (row, columns) => {
          const out = { ROWID: idOf(row), percentage: null, applied_budget: 0 };
          calcFields(columns).forEach((key) => {
            out[key] = 0;
          });
          return { ...out, ...clearOriginals(columns) };
        };
        const inBatches = async (table, rows) => {
          for (let i = 0; i < rows.length; i += 100) {
            await table.updateRows(rows.slice(i, i + 100));
          }
        };
        await inBatches(
          distTable,
          distRows.map((row) => resetRow(row, distColumns)),
        );
        await inBatches(
          compTableForConfig,
          compRows.map((row) => resetRow(row, compColumnsForConfig)),
        );
        clearedRows = distRows.length + compRows.length;
      }
      const updatedMaster = await masterTableForConfig.updateRow({
        ROWID: idOf(masterRow),
        budget_base_fields: nextConfig.text,
        ...(changed
          ? {
              budget_percentage: null,
              calculated_budget: 0,
              applied_budget: 0,
              ...clearOriginals(masterColumnsForConfig),
            }
          : {}),
      });
      invalidateBudgetReadCache();
      return sendJson(res, 200, {
        success: true,
        resource,
        cleared: changed,
        clearedRows,
        data: mapMaster({ ...masterRow, ...updatedMaster }),
      });
    }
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