// "use strict";

// /* ACCESS CONTROL: ./accessCore.js is a byte-for-byte copy of
//    functions/accessapi/accessCore.js and MUST stay identical to it
//    (every Catalyst function deploys separately). Edit the accessapi copy,
//    then copy it here. See docs/ACCESS_SPEC.md. */

// const catalyst = require("zcatalyst-sdk-node");
// const access = require("./accessCore");

// const AUDIT_TABLE_ID = "74008000000034940";

// const DEFAULT_LIMIT = 100;
// const MAX_LIMIT = 500;
// const DATASTORE_PAGE_SIZE = 200;

// // Audit history is optional to the appraisal grid, but a transient 429 must
// // not turn its initial load into a permanent failure.
// let auditReadQueue = Promise.resolve();
// async function readAuditPage(table, options) {
//   let release;
//   const previous = auditReadQueue;
//   auditReadQueue = new Promise((resolve) => {
//     release = resolve;
//   });
//   await previous;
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
//         if (!transient || attempt >= 4) throw error;
//         const delay = 400 * 2 ** attempt + Math.floor(Math.random() * 250);
//         console.warn("Retrying audit Data Store read, attempt", attempt + 1);
//         await new Promise((resolve) => setTimeout(resolve, delay));
//       }
//     }
//   } finally {
//     release();
//   }
// }

// /* ============================================================
//    SEND JSON RESPONSE
//    ============================================================ */

// function sendJson(res, statusCode, body) {
//   res.writeHead(statusCode, {
//     "Content-Type": "application/json",
//     "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
//     "Access-Control-Allow-Headers":
//       "Content-Type, Authorization, X-Requested-With",
//   });

//   res.end(JSON.stringify(body));
// }

// /* ============================================================
//    ACCESS CONTROL (docs/ACCESS_SPEC.md)

//    GET  → action viewAudit; enforced: only rows of employees in scope
//           (system rows such as emp_id 'CYCLE' only for HR Admin).
//    POST → every emp_id in scope (system rows only HR Admin); enforced:
//           changed_by is the signed-in user, not the client value.
//    Dry run (ACCESS_ENFORCE != 'true'): legacy behaviour, refusals logged.
//    ============================================================ */

// // Audit rows that are not about one employee (written by payrollcycleapi etc.).
// const SYSTEM_EMP_IDS = new Set(["", "CYCLE", "SYSTEM", "ALL"]);

// function isSystemEmpId(empId) {
//   return SYSTEM_EMP_IDS.has(
//     String(empId || "")
//       .trim()
//       .toUpperCase(),
//   );
// }

// function isHrAdmin(a) {
//   return Boolean(a && a.role === "hr");
// }

// function canSeeAuditEmp(a, empId) {
//   if (isSystemEmpId(empId)) return isHrAdmin(a);
//   return access.inScope(a, empId);
// }

// async function checkAccess(req) {
//   const userApp = catalyst.initialize(req);
//   const adminApp = catalyst.initialize(req, { scope: "admin" });

//   try {
//     return await access.check(userApp, adminApp);
//   } catch (error) {
//     if (access.isEnforced()) throw error;
//     // Dry run must never change legacy behaviour, even if access data is unreadable.
//     console.log("ACCESS dry-run: access check failed:", error && error.message);
//     return { dryRun: true, enforced: false, denied: error };
//   }
// }

// function requireAuditEmpIds(a, empIds) {
//   const refused = empIds.filter((empId) => !canSeeAuditEmp(a, empId));

//   if (refused.length) {
//     throw new access.HttpError(
//       403,
//       "You do not have access to audit records of: " +
//         Array.from(new Set(refused.map((v) => v || "(blank)"))).join(", ") +
//         ".",
//     );
//   }
// }

// /* ============================================================
//    GET QUERY PARAMETERS
//    ============================================================ */

// function getQueryParams(req) {
//   if (req.queryParams) {
//     return req.queryParams;
//   }

//   const url = String(req.url || "");
//   const queryIndex = url.indexOf("?");

//   if (queryIndex === -1) {
//     return {};
//   }

//   const queryString = url.substring(queryIndex + 1);
//   const params = new URLSearchParams(queryString);
//   const result = {};

//   params.forEach(function (value, key) {
//     result[key] = value;
//   });

//   return result;
// }

// /* ============================================================
//    READ REQUEST BODY
//    ============================================================ */

// function readBody(req) {
//   return new Promise(function (resolve, reject) {
//     let body = "";

//     req.on("data", function (chunk) {
//       body += chunk;
//     });

//     req.on("end", function () {
//       if (!body.trim()) {
//         resolve({});
//         return;
//       }

//       try {
//         resolve(JSON.parse(body));
//       } catch (error) {
//         reject(new Error("Invalid JSON request body."));
//       }
//     });

//     req.on("error", function (error) {
//       reject(error);
//     });
//   });
// }

// /* ============================================================
//    INTEGER HELPER
//    ============================================================ */

// function getPositiveInteger(value, fallback) {
//   const number = Number(value);

//   if (!isFinite(number)) {
//     return fallback;
//   }

//   const integer = Math.floor(number);

//   if (integer < 1) {
//     return 1;
//   }

//   return integer;
// }

// /* ============================================================
//    DATETIME
//    ============================================================ */

// function formatDateTime(date) {
//   const year = date.getFullYear();
//   const month = String(date.getMonth() + 1).padStart(2, "0");
//   const day = String(date.getDate()).padStart(2, "0");
//   const hours = String(date.getHours()).padStart(2, "0");
//   const minutes = String(date.getMinutes()).padStart(2, "0");
//   const seconds = String(date.getSeconds()).padStart(2, "0");

//   return (
//     year + "-" + month + "-" + day + " " + hours + ":" + minutes + ":" + seconds
//   );
// }

// function normalizeDateTime(value) {
//   if (!value) {
//     return formatDateTime(new Date());
//   }

//   const date = new Date(value);

//   if (isNaN(date.getTime())) {
//     throw new Error("Invalid changed_at datetime: " + String(value));
//   }

//   return formatDateTime(date);
// }

// /* ============================================================
//    NORMALIZE AUDIT RESPONSE
//    ============================================================ */

// function normalizeAuditResponse(row) {
//   row = row || {};

//   return {
//     ROWID: row.ROWID || row.rowid || "",

//     emp_id: row.emp_id || "",

//     employee_name: row.employee_name || "",

//     field_name: row.field_name || "",

//     old_value:
//       row.old_value !== undefined && row.old_value !== null
//         ? String(row.old_value)
//         : "",

//     new_value:
//       row.new_value !== undefined && row.new_value !== null
//         ? String(row.new_value)
//         : "",

//     changed_by: row.changed_by || "",

//     changed_at: row.changed_at || "",

//     source: row.source || "",

//     batch_id: row.batch_id || "",

//     appraisal_year: row.appraisal_year || "",

//     CREATEDTIME: row.CREATEDTIME || "",

//     MODIFIEDTIME: row.MODIFIEDTIME || "",
//   };
// }

// /* ============================================================
//    NORMALIZE AUDIT INPUT
//    ============================================================ */

// function normalizeAuditPayload(item) {
//   const row = item || {};

//   const empId = row.emp_id || row.empId || "";

//   const employeeName = row.employee_name || row.employeeName || row.name || "";

//   const fieldName = row.field_name || row.fieldName || row.field || "";

//   const oldValue =
//     row.old_value !== undefined
//       ? row.old_value
//       : row.oldValue !== undefined
//         ? row.oldValue
//         : row.from !== undefined
//           ? row.from
//           : "";

//   const newValue =
//     row.new_value !== undefined
//       ? row.new_value
//       : row.newValue !== undefined
//         ? row.newValue
//         : row.to !== undefined
//           ? row.to
//           : "";

//   const changedBy = row.changed_by || row.changedBy || row.user || "system";

//   const changedAt = row.changed_at || row.changedAt || row.at || "";

//   const source = row.source || "manual";

//   const batchId = row.batch_id || row.batchId || "";

//   const appraisalYear = row.appraisal_year || row.appraisalYear || "Apr-26";

//   return {
//     emp_id: String(empId).trim(),

//     employee_name: String(employeeName).trim(),

//     field_name: String(fieldName).trim(),

//     old_value:
//       oldValue === null || oldValue === undefined ? "" : String(oldValue),

//     new_value:
//       newValue === null || newValue === undefined ? "" : String(newValue),

//     changed_by: String(changedBy).trim(),

//     changed_at: normalizeDateTime(changedAt),

//     source: String(source).trim(),

//     batch_id: String(batchId).trim(),

//     appraisal_year: String(appraisalYear).trim(),
//   };
// }

// /* ============================================================
//    GET AUDIT HISTORY
//    ============================================================ */

// async function getAuditHistory(req, res, a) {
//   // Authorized by the caller's access check; the admin scope reads and
//   // writes, so Data Store roles need no direct table access.
//   const datastore = catalyst.initialize(req, { scope: "admin" }).datastore();

//   const table = datastore.table(AUDIT_TABLE_ID);

//   const params = getQueryParams(req);

//   const empId = String(params.emp_id || params.empId || "").trim();

//   access.guard(a, () => {
//     if (empId) {
//       // Employee-specific audit reads remain restricted to the signed-in
//       // user's existing employee scope.
//       requireAuditEmpIds(a, [empId]);
//       return;
//     }
//     // The UI's initial history load requests the collection. Permit that
//     // read to appraisal users, but the response below is still filtered to
//     // access.inScope(a, row.emp_id); system rows remain HR-only.
//     const allowed = ["appraisalSheet", "detailScreen"].some((screen) => {
//       try {
//         access.requireScreen(a, screen, "view");
//         return true;
//       } catch (error) {
//         if (error instanceof access.HttpError) return false;
//         throw error;
//       }
//     });
//     if (!allowed) {
//       throw new access.HttpError(
//         403,
//         "You do not have access to audit history.",
//       );
//     }
//   });

//   const appraisalYear = String(
//     params.appraisal_year || params.appraisalYear || "",
//   ).trim();

//   const requestedLimit = getPositiveInteger(params.limit, DEFAULT_LIMIT);

//   const limit = Math.min(requestedLimit, MAX_LIMIT);

//   console.log("==============================================");
//   console.log("AUDIT GET");
//   console.log("TABLE:", AUDIT_TABLE_ID);
//   console.log("EMP ID:", empId || "ALL");
//   console.log("YEAR:", appraisalYear || "ALL");
//   console.log("LIMIT:", limit);
//   console.log("==============================================");

//   /*
//    * Fetch enough pages so filtering happens against
//    * the complete available audit history.
//    */

//   let allRows = [];
//   let nextToken = null;

//   while (true) {
//     const options = {
//       maxRows: DATASTORE_PAGE_SIZE,
//     };

//     if (nextToken) {
//       options.nextToken = nextToken;
//     }

//     const result = await readAuditPage(table, options);

//     const pageRows = Array.isArray(result.data) ? result.data : [];

//     allRows = allRows.concat(pageRows);

//     console.log(
//       "AUDIT PAGE FETCHED:",
//       pageRows.length,
//       "TOTAL:",
//       allRows.length,
//     );

//     if (result.more_records !== true || !result.next_token) {
//       break;
//     }

//     nextToken = result.next_token;
//   }

//   console.log("AUDIT TOTAL DATASTORE ROWS:", allRows.length);

//   /* ==========================================================
//      FILTER
//      ========================================================== */

//   let filteredRows = allRows.filter(function (row) {
//     // Enforced: only audit rows the user may see (counted after this filter).
//     if (a && a.enforced && !canSeeAuditEmp(a, row.emp_id)) {
//       return false;
//     }

//     if (empId) {
//       const rowEmpId = String(row.emp_id || "").trim();

//       if (rowEmpId.toLowerCase() !== empId.toLowerCase()) {
//         return false;
//       }
//     }

//     if (appraisalYear) {
//       const rowYear = String(row.appraisal_year || "").trim();

//       if (rowYear.toLowerCase() !== appraisalYear.toLowerCase()) {
//         return false;
//       }
//     }

//     return true;
//   });

//   /* ==========================================================
//      SORT NEWEST FIRST
//      ========================================================== */

//   filteredRows.sort(function (a, b) {
//     const dateA = new Date(a.changed_at || a.CREATEDTIME || 0).getTime();

//     const dateB = new Date(b.changed_at || b.CREATEDTIME || 0).getTime();

//     return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
//   });

//   /* ==========================================================
//      LIMIT AFTER FILTERING
//      ========================================================== */

//   const limitedRows = filteredRows.slice(0, limit);

//   const data = limitedRows.map(function (row) {
//     return normalizeAuditResponse(row);
//   });

//   console.log("AUDIT MATCHING ROWS:", filteredRows.length);

//   console.log("AUDIT RETURNING ROWS:", data.length);

//   sendJson(res, 200, {
//     success: true,
//     count: data.length,
//     total: filteredRows.length,
//     data: data,
//   });
// }

// /* ============================================================
//    CREATE AUDIT RECORDS
//    ============================================================ */

// async function createAuditRecords(req, res, a) {
//   // Authorized by the caller's access check; the admin scope reads and
//   // writes, so Data Store roles need no direct table access.
//   const datastore = catalyst.initialize(req, { scope: "admin" }).datastore();

//   const body = await readBody(req);

//   console.log("==============================================");
//   console.log("AUDIT POST RECEIVED");
//   console.log("BODY:", JSON.stringify(body));
//   console.log("TABLE:", AUDIT_TABLE_ID);
//   console.log("==============================================");

//   let incoming;

//   if (Array.isArray(body)) {
//     incoming = body;
//   } else if (Array.isArray(body.data)) {
//     incoming = body.data;
//   } else if (Array.isArray(body.rows)) {
//     incoming = body.rows;
//   } else if (Array.isArray(body.audits)) {
//     incoming = body.audits;
//   } else {
//     incoming = [body];
//   }

//   if (!incoming.length) {
//     sendJson(res, 400, {
//       success: false,
//       message: "No audit records were provided.",
//     });

//     return;
//   }

//   console.log("AUDIT INCOMING COUNT:", incoming.length);

//   const rowsToInsert = [];
//   const skipped = [];

//   incoming.forEach(function (item, index) {
//     try {
//       const audit = normalizeAuditPayload(item);

//       if (!audit.emp_id) {
//         skipped.push({
//           index: index,
//           reason: "emp_id is required.",
//         });

//         return;
//       }

//       if (!audit.field_name) {
//         skipped.push({
//           index: index,
//           emp_id: audit.emp_id,
//           reason: "field_name is required.",
//         });

//         return;
//       }

//       rowsToInsert.push({
//         emp_id: audit.emp_id,

//         employee_name: audit.employee_name,

//         field_name: audit.field_name,

//         old_value: audit.old_value,

//         new_value: audit.new_value,

//         changed_by: audit.changed_by,

//         changed_at: audit.changed_at,

//         source: audit.source,

//         batch_id: audit.batch_id,

//         appraisal_year: audit.appraisal_year,
//       });
//     } catch (error) {
//       skipped.push({
//         index: index,
//         reason: error.message || "Invalid audit record.",
//       });
//     }
//   });

//   if (!rowsToInsert.length) {
//     sendJson(res, 400, {
//       success: false,
//       message: "No valid audit records were provided.",
//       skipped: skipped,
//     });

//     return;
//   }

//   /* ==========================================================
//      ACCESS: every employee in scope (system rows: HR Admin only);
//      enforced → changed_by = signed-in user.
//      ========================================================== */

//   access.guard(a, () =>
//     requireAuditEmpIds(
//       a,
//       rowsToInsert.map((row) => row.emp_id),
//     ),
//   );

//   if (a && a.enforced) {
//     const actor = (a.user && (a.user.email || a.user.name)) || "";
//     rowsToInsert.forEach((row) => {
//       row.changed_by = actor;
//     });
//   }

//   console.log("AUDIT VALID ROW COUNT:", rowsToInsert.length);

//   console.log("AUDIT INSERT PAYLOAD:", JSON.stringify(rowsToInsert));

//   const table = datastore.table(AUDIT_TABLE_ID);

//   try {
//     const insertedRows = await table.insertRows(rowsToInsert);

//     console.log("AUDIT INSERT RESULT:", JSON.stringify(insertedRows));

//     const insertedArray = Array.isArray(insertedRows) ? insertedRows : [];

//     const data = insertedArray.map(function (row) {
//       return normalizeAuditResponse(row);
//     });

//     console.log("AUDIT INSERTED COUNT:", data.length);

//     sendJson(res, 200, {
//       success: true,

//       message: data.length + " audit record(s) created successfully.",

//       count: data.length,

//       data: data,

//       skipped: skipped.length,

//       skippedRecords: skipped,
//     });
//   } catch (error) {
//     console.error("AUDIT DATASTORE INSERT ERROR:", error);

//     sendJson(res, 500, {
//       success: false,

//       message: "Failed to insert audit records into Data Store.",

//       error: error.message || String(error),

//       skipped: skipped.length,

//       skippedRecords: skipped,
//     });
//   }
// }

// /* ============================================================
//    MAIN FUNCTION
//    ============================================================ */

// module.exports = async function (req, res) {
//   const method = String(req.method || "GET").toUpperCase();

//   console.log("==============================================");
//   console.log("APPRAISAL AUDIT API");
//   console.log("METHOD:", method);
//   console.log("URL:", req.url);
//   console.log("TABLE:", AUDIT_TABLE_ID);
//   console.log("==============================================");

//   try {
//     if (method === "OPTIONS") {
//       sendJson(res, 200, {
//         success: true,
//       });

//       return;
//     }

//     // Enforced → 401/403 here; dry run → never refuses.
//     const a = await checkAccess(req);

//     if (method === "GET") {
//       await getAuditHistory(req, res, a);

//       return;
//     }

//     if (method === "POST") {
//       await createAuditRecords(req, res, a);

//       return;
//     }

//     sendJson(res, 405, {
//       success: false,

//       message: "Method " + method + " not allowed.",
//     });
//   } catch (error) {
//     if (error instanceof access.HttpError) {
//       sendJson(res, error.status || 403, {
//         success: false,
//         message: error.message,
//         enforced: true,
//       });

//       return;
//     }

//     console.error("APPRAISAL AUDIT API ERROR:", error);

//     sendJson(res, 500, {
//       success: false,

//       message: error.message || "Internal server error.",

//       error: error.stack || String(error),
//     });
//   }
// };

"use strict";

/* ACCESS CONTROL: ./accessCore.js is a byte-for-byte copy of
   functions/accessapi/accessCore.js and MUST stay identical to it
   (every Catalyst function deploys separately). Edit the accessapi copy,
   then copy it here. See docs/ACCESS_SPEC.md. */

const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");

const AUDIT_TABLE_ID = "74008000000034940";
const APPRAISAL_SHEET_TABLE_ID = "74008000000039094";
const EMPLOYEE_MASTER_TABLE_ID = "74008000000035727";

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const DATASTORE_PAGE_SIZE = 200;

// Raw audit rows are shared briefly within a warm function instance. Filtering
// and authorization still run for every request, so one user's visibility is
// never reused for another user. Successful inserts invalidate this snapshot.
const AUDIT_ROWS_CACHE_MS = 15000;
let auditRowsCache = null;
let auditRowsLoading = null;
let auditRowsCacheVersion = 0;

function invalidateAuditRowsCache() {
  auditRowsCacheVersion += 1;
  auditRowsCache = null;
  auditRowsLoading = null;
}

async function getCachedAuditRows(table) {
  if (auditRowsCache && Date.now() - auditRowsCache.at < AUDIT_ROWS_CACHE_MS) {
    return auditRowsCache.rows;
  }
  if (auditRowsLoading) return auditRowsLoading;
  const cacheVersion = auditRowsCacheVersion;
  auditRowsLoading = (async () => {
    const rows = [];
    let nextToken = null;
    while (true) {
      const options = { maxRows: DATASTORE_PAGE_SIZE };
      if (nextToken) options.nextToken = nextToken;
      const result = await readAuditPage(table, options);
      const pageRows = Array.isArray(result.data) ? result.data : [];
      rows.push(...pageRows);
      if (result.more_records !== true || !result.next_token) break;
      nextToken = result.next_token;
    }
    if (cacheVersion === auditRowsCacheVersion) {
      auditRowsCache = { at: Date.now(), rows };
    }
    return rows;
  })();
  try {
    return await auditRowsLoading;
  } finally {
    auditRowsLoading = null;
  }
}

// Audit history is optional to the appraisal grid, but a transient 429 must
// not turn its initial load into a permanent failure.
let auditReadQueue = Promise.resolve();

async function readAuditPage(table, options) {
  let release;
  const previous = auditReadQueue;
  auditReadQueue = new Promise((resolve) => {
    release = resolve;
  });

  await previous;

  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await table.getPagedRows(options);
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

        if (!transient || attempt >= 4) throw error;

        const delay = 400 * 2 ** attempt + Math.floor(Math.random() * 250);
        console.warn("Retrying audit Data Store read, attempt", attempt + 1);

        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  } finally {
    release();
  }
}

/* ============================================================
   NEWEST-FIRST AUDIT READ (ZCQL)
   The GET used to download the whole Appraisal_Audit table (~18,000 rows,
   ~90 sequential pages, ~2.4 s) and then keep the newest 500. ZCQL now sorts
   by changed_at and applies the emp_id / source / appraisal_year filters, and
   reading stops as soon as enough rows pass the same filters as before.
   ============================================================ */

const AUDIT_TABLE_NAME = "Appraisal_Audit";
const ZCQL_CHUNK_ROWS = 300; // ZCQL returns at most 300 rows per query.

function zcqlText(value) {
  const text = String(value);
  // Unusual characters: let the caller fall back to the full read.
  if (/['\\]/.test(text)) throw new Error("Unsupported audit filter value");
  return "'" + text + "'";
}

async function runAuditZcql(zcql, query) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const result = await zcql.executeZCQLQuery(query);
      return (Array.isArray(result) ? result : []).map(
        (item) => (item && item[AUDIT_TABLE_NAME]) || item,
      );
    } catch (error) {
      const message = String((error && error.message) || "").toLowerCase();
      const transient =
        /concurrency limit|too many requests|temporarily unavailable|timed out|429|502|503|504/.test(
          message,
        );
      if (!transient || attempt >= 3) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 300 * 2 ** attempt + Math.floor(Math.random() * 200)),
      );
    }
  }
}

async function readNewestMatchingAuditRows(req, filters, matches, limit) {
  const zcql = catalyst.initialize(req, { scope: "admin" }).zcql();
  const where = [];
  if (filters.empId) where.push("emp_id = " + zcqlText(filters.empId));
  if (filters.source) where.push("source = " + zcqlText(filters.source));
  if (filters.appraisalYear)
    where.push("appraisal_year = " + zcqlText(filters.appraisalYear));
  const base =
    "SELECT * FROM " +
    AUDIT_TABLE_NAME +
    (where.length ? " WHERE " + where.join(" AND ") : "") +
    // Same tie order as the old full read (rows with the same changed_at, e.g.
    // one bulk edit, stay in insert order), so the same 500 rows are returned.
    " ORDER BY changed_at DESC, ROWID ASC LIMIT ";

  const rows = [];
  let offset = 0;
  // First round covers the usual 500-row request; later rounds read 4 chunks
  // at a time (only needed when access scoping hides most rows).
  for (let round = 0; round < 1000; round += 1) {
    const parallel = round === 0 ? 2 : 4;
    const pages = await Promise.all(
      Array.from({ length: parallel }, (_, index) =>
        runAuditZcql(
          zcql,
          // ZCQL's LIMIT start is 1-based (LIMIT 0,n and LIMIT 1,n are the
          // same rows), so the row after `offset` rows is offset + 1.
          base +
            (offset + index * ZCQL_CHUNK_ROWS + 1) +
            "," +
            ZCQL_CHUNK_ROWS,
        ),
      ),
    );
    offset += parallel * ZCQL_CHUNK_ROWS;
    let exhausted = false;
    for (const page of pages) {
      for (const row of page) if (matches(row)) rows.push(row);
      if (page.length < ZCQL_CHUNK_ROWS) {
        exhausted = true;
        break;
      }
    }
    if (exhausted || rows.length >= limit) break;
  }
  return rows;
}

/* ============================================================
   SEND JSON RESPONSE
   ============================================================ */

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Requested-With",
  });

  res.end(JSON.stringify(body));
}

/* ============================================================
   ACCESS CONTROL
   ============================================================ */

const SYSTEM_EMP_IDS = new Set(["", "CYCLE", "SYSTEM", "ALL"]);

function isSystemEmpId(empId) {
  return SYSTEM_EMP_IDS.has(
    String(empId || "")
      .trim()
      .toUpperCase(),
  );
}

function isHrAdmin(a) {
  return Boolean(a && a.role === "hr");
}

function canSeeAuditEmp(a, empId, techEdOwnedEmpIds) {
  if (isSystemEmpId(empId)) return isHrAdmin(a);

  if (access.inScope(a, empId)) return true;

  return Boolean(
    techEdOwnedEmpIds &&
    techEdOwnedEmpIds.has(
      String(empId || "")
        .trim()
        .toLowerCase(),
    ),
  );
}

// Read every page from a Data Store table.
async function readAllTableRows(table) {
  const rows = [];
  let nextToken = null;

  while (true) {
    const options = { maxRows: DATASTORE_PAGE_SIZE };

    if (nextToken) options.nextToken = nextToken;

    const result = await readAuditPage(table, options);
    const page = Array.isArray(result.data) ? result.data : [];

    rows.push(...page);

    if (result.more_records !== true || !result.next_token) break;

    nextToken = result.next_token;
  }

  return rows;
}

function normalizeTechEdText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function currentUserEmployeeMasterRowId(user, masterRows) {
  const emails = [user && user.email_id, user && user.email]
    .map((value) =>
      String(value || "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);

  const empId = String((user && (user.empId || user.emp_id)) || "")
    .trim()
    .toLowerCase();

  const currentUserRow = (masterRows || []).find((row) => {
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

  return currentUserRow
    ? String(currentUserRow.ROWID || currentUserRow.rowid || "").trim()
    : "";
}

function getTechEdUserAliases(user) {
  const firstName = user && user.first_name ? user.first_name : "";
  const lastName = user && user.last_name ? user.last_name : "";

  return [
    user && user.user_id,
    user && user.empId,
    user && user.emp_id,
    user && user.email_id,
    user && user.email,
    user && user.display_name,
    user && user.name,
    firstName,
    lastName,
    [firstName, lastName].filter(Boolean).join(" "),
  ]
    .map(normalizeTechEdText)
    .filter(Boolean);
}

function resolveTechEdOwnerRowId(values, masterByEmpId, masterByRowId) {
  for (const rawValue of values) {
    if (rawValue === null || rawValue === undefined) continue;

    const raw = String(rawValue).trim();
    if (!raw) continue;

    // New lookup values store Employee_Master.ROWID directly.
    if (/^[0-9]+$/.test(raw) && masterByRowId.has(raw)) {
      return raw;
    }

    // Legacy values store "EMPxxxx - Name" or the employee ID.
    const ownerEmpId = raw
      .split(/\s+-\s+/)[0]
      .trim()
      .toLowerCase();
    const owner = masterByEmpId.get(ownerEmpId);

    const ownerRowId = owner && String(owner.ROWID || owner.rowid || "").trim();

    if (ownerRowId) return ownerRowId;
  }

  return "";
}

/*
 * Match the ownership rule used by employeesapi:
 *   Appraisal_Sheet.appraiser_tech_ed1 (Employee_Master ROWID) is authoritative;
 *   legacy appraiser_tech_ed text is resolved through Employee_Master.emp_id.
 * The Employee_Master assignment is retained as a compatibility fallback.
 */
async function getTechEdOwnedEmpIds(req, a, onlyEmpIds) {
  const owned = new Set();

  if (!a || !a.enforced || a.role !== "techEd" || (a.scope && a.scope.all)) {
    return owned;
  }

  const datastore = catalyst
    .initialize(req, {
      scope: "admin",
    })
    .datastore();

  const [appraisalRows, masterRows] = await Promise.all([
    readAllTableRows(datastore.table(APPRAISAL_SHEET_TABLE_ID)),
    readAllTableRows(datastore.table(EMPLOYEE_MASTER_TABLE_ID)),
  ]);

  const masterByEmpId = new Map();
  const masterByRowId = new Map();

  masterRows.forEach((row) => {
    const empId = String(row.emp_id || "")
      .trim()
      .toLowerCase();
    const rowId = String(row.ROWID || row.rowid || "").trim();

    if (empId) masterByEmpId.set(empId, row);
    if (rowId) masterByRowId.set(rowId, row);
  });

  const myRowId = currentUserEmployeeMasterRowId(a.user, masterRows);
  const aliases = getTechEdUserAliases(a.user);

  const requested =
    Array.isArray(onlyEmpIds) && onlyEmpIds.length
      ? new Set(
          onlyEmpIds.map((id) =>
            String(id || "")
              .trim()
              .toLowerCase(),
          ),
        )
      : null;

  appraisalRows.forEach((sheetRow) => {
    const empId = String(sheetRow.emp_id || "").trim();
    const key = empId.toLowerCase();

    if (!empId || (requested && !requested.has(key))) return;

    const master = masterByEmpId.get(key) || {};

    const ownerRowId = resolveTechEdOwnerRowId(
      [
        sheetRow.appraiser_tech_ed1,
        sheetRow.appraiser_tech_ed,
        master.appraiser_tech_ed1,
        master.appraiser_tech_ed,
      ],
      masterByEmpId,
      masterByRowId,
    );

    if (myRowId && ownerRowId) {
      if (ownerRowId === myRowId) owned.add(key);
      return;
    }

    // Same legacy text fallback as employeesapi when no lookup ROWID exists.
    const legacyAssignment = normalizeTechEdText(
      sheetRow.appraiser_tech_ed || master.appraiser_tech_ed || "",
    );

    if (
      legacyAssignment &&
      aliases.some(
        (alias) =>
          legacyAssignment === alias ||
          legacyAssignment.includes(alias) ||
          alias.includes(legacyAssignment),
      )
    ) {
      owned.add(key);
    }
  });

  return owned;
}
/* ============================================================
   ACCESS CHECK
   ============================================================ */

async function checkAccess(req) {
  const userApp = catalyst.initialize(req);
  const adminApp = catalyst.initialize(req, { scope: "admin" });

  try {
    return await access.check(userApp, adminApp);
  } catch (error) {
    if (access.isEnforced()) throw error;

    console.log("ACCESS dry-run: access check failed:", error && error.message);

    return {
      dryRun: true,
      enforced: false,
      denied: error,
    };
  }
}

function requireAuditEmpIds(a, empIds) {
  const refused = empIds.filter((empId) => !canSeeAuditEmp(a, empId));

  if (refused.length) {
    throw new access.HttpError(
      403,
      "You do not have access to audit records of: " +
        Array.from(new Set(refused.map((v) => v || "(blank)"))).join(", ") +
        ".",
    );
  }
}

/* ============================================================
   GET QUERY PARAMETERS
   ============================================================ */

function getQueryParams(req) {
  if (req.queryParams) {
    return req.queryParams;
  }

  const url = String(req.url || "");
  const queryIndex = url.indexOf("?");

  if (queryIndex === -1) {
    return {};
  }

  const queryString = url.substring(queryIndex + 1);
  const params = new URLSearchParams(queryString);
  const result = {};

  params.forEach(function (value, key) {
    result[key] = value;
  });

  return result;
}

/* ============================================================
   READ REQUEST BODY
   ============================================================ */

function readBody(req) {
  // Handle Buffer before the generic object check.
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(req.body)) {
    const raw = req.body.toString("utf8");

    if (!raw.trim()) return Promise.resolve({});

    try {
      return Promise.resolve(JSON.parse(raw));
    } catch (error) {
      return Promise.reject(new Error("Invalid JSON request body."));
    }
  }

  // Catalyst may already have parsed the request body.
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      if (!req.body.trim()) return Promise.resolve({});

      try {
        return Promise.resolve(JSON.parse(req.body));
      } catch (error) {
        return Promise.reject(new Error("Invalid JSON request body."));
      }
    }

    if (typeof req.body === "object") {
      return Promise.resolve(req.body);
    }
  }

  // Fallback: read the incoming stream.
  return new Promise(function (resolve, reject) {
    let body = "";

    req.on("data", function (chunk) {
      body += chunk;
    });

    req.on("end", function () {
      if (!body.trim()) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("Invalid JSON request body."));
      }
    });

    req.on("error", reject);
  });
}

/* ============================================================
   INTEGER HELPER
   ============================================================ */

function getPositiveInteger(value, fallback) {
  const number = Number(value);

  if (!isFinite(number)) {
    return fallback;
  }

  const integer = Math.floor(number);

  if (integer < 1) {
    return 1;
  }

  return integer;
}

/* ============================================================
   DATETIME
   ============================================================ */

function formatDateTime(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");

  return (
    year + "-" + month + "-" + day + " " + hours + ":" + minutes + ":" + seconds
  );
}

function normalizeDateTime(value) {
  if (!value) {
    return formatDateTime(new Date());
  }

  const date = new Date(value);

  if (isNaN(date.getTime())) {
    throw new Error("Invalid changed_at datetime: " + String(value));
  }

  return formatDateTime(date);
}

/* ============================================================
   NORMALIZE AUDIT RESPONSE
   ============================================================ */

function normalizeAuditResponse(row) {
  row = row || {};

  return {
    ROWID: row.ROWID || row.rowid || "",
    emp_id: row.emp_id || "",
    employee_name: row.employee_name || "",
    field_name: row.field_name || "",

    old_value:
      row.old_value !== undefined && row.old_value !== null
        ? String(row.old_value)
        : "",

    new_value:
      row.new_value !== undefined && row.new_value !== null
        ? String(row.new_value)
        : "",

    changed_by: row.changed_by || "",
    changed_at: row.changed_at || "",
    source: row.source || "",
    batch_id: row.batch_id || "",
    appraisal_year: row.appraisal_year || "",
    CREATEDTIME: row.CREATEDTIME || "",
    MODIFIEDTIME: row.MODIFIEDTIME || "",
  };
}

/* ============================================================
   NORMALIZE AUDIT INPUT
   ============================================================ */

function normalizeAuditPayload(item) {
  const row = item || {};

  const empId = row.emp_id || row.empId || "";

  const employeeName = row.employee_name || row.employeeName || row.name || "";

  const fieldName = row.field_name || row.fieldName || row.field || "";

  const oldValue =
    row.old_value !== undefined
      ? row.old_value
      : row.oldValue !== undefined
        ? row.oldValue
        : row.from !== undefined
          ? row.from
          : "";

  const newValue =
    row.new_value !== undefined
      ? row.new_value
      : row.newValue !== undefined
        ? row.newValue
        : row.to !== undefined
          ? row.to
          : "";

  const changedBy = row.changed_by || row.changedBy || row.user || "system";

  const changedAt = row.changed_at || row.changedAt || row.at || "";

  const source = row.source || "manual";
  const batchId = row.batch_id || row.batchId || "";

  const appraisalYear = row.appraisal_year || row.appraisalYear || "Apr-26";

  return {
    emp_id: String(empId).trim(),
    employee_name: String(employeeName).trim(),
    field_name: String(fieldName).trim(),

    old_value:
      oldValue === null || oldValue === undefined ? "" : String(oldValue),

    new_value:
      newValue === null || newValue === undefined ? "" : String(newValue),

    changed_by: String(changedBy).trim(),
    changed_at: normalizeDateTime(changedAt),
    source: String(source).trim(),
    batch_id: String(batchId).trim(),
    appraisal_year: String(appraisalYear).trim(),
  };
}
/* ============================================================
   GET AUDIT HISTORY
   ============================================================ */

async function getAuditHistory(req, res, a) {
  const datastore = catalyst.initialize(req, { scope: "admin" }).datastore();

  const table = datastore.table(AUDIT_TABLE_ID);
  const params = getQueryParams(req);

  const empId = String(params.emp_id || params.empId || "").trim();

  const techEdOwnedEmpIds = await getTechEdOwnedEmpIds(
    req,
    a,
    empId ? [empId] : null,
  );

  access.guard(a, () => {
    if (empId) {
      const refused = !canSeeAuditEmp(a, empId, techEdOwnedEmpIds);

      if (refused) {
        requireAuditEmpIds(a, [empId]);
      }

      return;
    }

    // Allow appraisal users to load the collection.
    // Returned records are still filtered by employee access.
    const allowed = ["appraisalSheet", "detailScreen"].some((screen) => {
      try {
        access.requireScreen(a, screen, "view");
        return true;
      } catch (error) {
        if (error instanceof access.HttpError) {
          return false;
        }

        throw error;
      }
    });

    if (!allowed) {
      throw new access.HttpError(
        403,
        "You do not have access to audit history.",
      );
    }
  });

  const appraisalYear = String(
    params.appraisal_year || params.appraisalYear || "",
  ).trim();

  const sourceFilter = String(params.source || "").trim().toLowerCase();

  const requestedLimit = getPositiveInteger(params.limit, DEFAULT_LIMIT);

  const limit = Math.min(requestedLimit, MAX_LIMIT);

  console.log("==============================================");
  console.log("AUDIT GET");
  console.log("TABLE:", AUDIT_TABLE_ID);
  console.log("EMP ID:", empId || "ALL");
  console.log("YEAR:", appraisalYear || "ALL");
  console.log("LIMIT:", limit);
  console.log("==============================================");


  /* ==========================================================
     FILTER
     ========================================================== */

  const matchesRequest = function (row) {
    if (a && a.enforced && !canSeeAuditEmp(a, row.emp_id, techEdOwnedEmpIds)) {
      return false;
    }

    if (empId) {
      const rowEmpId = String(row.emp_id || "").trim();

      if (rowEmpId.toLowerCase() !== empId.toLowerCase()) {
        return false;
      }
    }

    if (
      sourceFilter &&
      String(row.source || "").trim().toLowerCase() !== sourceFilter
    ) {
      return false;
    }

    if (appraisalYear) {
      const rowYear = String(row.appraisal_year || "").trim();

      if (rowYear.toLowerCase() !== appraisalYear.toLowerCase()) {
        return false;
      }
    }

    return true;
  };

  let filteredRows;
  try {
    filteredRows = await readNewestMatchingAuditRows(
      req,
      { empId, source: String(params.source || "").trim(), appraisalYear },
      matchesRequest,
      limit,
    );
  } catch (error) {
    console.warn(
      "Newest-first audit read failed; using the full read:",
      (error && error.message) || error,
    );
    filteredRows = (await getCachedAuditRows(table)).filter(matchesRequest);
  }

  /* ==========================================================
     SORT NEWEST FIRST
     ========================================================== */

  filteredRows.sort(function (a, b) {
    const dateA = new Date(a.changed_at || a.CREATEDTIME || 0).getTime();

    const dateB = new Date(b.changed_at || b.CREATEDTIME || 0).getTime();

    return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
  });

  /* ==========================================================
     LIMIT AFTER FILTERING
     ========================================================== */

  const limitedRows = filteredRows.slice(0, limit);

  const data = limitedRows.map(function (row) {
    return normalizeAuditResponse(row);
  });

  console.log("AUDIT MATCHING ROWS:", filteredRows.length);

  console.log("AUDIT RETURNING ROWS:", data.length);

  sendJson(res, 200, {
    success: true,
    count: data.length,
    total: filteredRows.length,
    data: data,
  });
}
/* ============================================================
   CREATE AUDIT RECORDS
   ============================================================ */

async function createAuditRecords(req, res, a) {
  // Authorized by the caller's access check; the admin scope reads and
  // writes, so Data Store roles need no direct table access.
  const datastore = catalyst.initialize(req, { scope: "admin" }).datastore();

  const body = await readBody(req);

  console.log("==============================================");
  console.log("AUDIT POST RECEIVED");
  console.log("BODY:", JSON.stringify(body));
  console.log("TABLE:", AUDIT_TABLE_ID);
  console.log("==============================================");

  let incoming;

  if (Array.isArray(body)) {
    incoming = body;
  } else if (Array.isArray(body.data)) {
    incoming = body.data;
  } else if (Array.isArray(body.rows)) {
    incoming = body.rows;
  } else if (Array.isArray(body.audits)) {
    incoming = body.audits;
  } else {
    incoming = [body];
  }

  if (!incoming.length) {
    sendJson(res, 400, {
      success: false,
      message: "No audit records were provided.",
    });

    return;
  }

  console.log("AUDIT INCOMING COUNT:", incoming.length);

  const rowsToInsert = [];
  const skipped = [];

  incoming.forEach(function (item, index) {
    try {
      const audit = normalizeAuditPayload(item);

      if (!audit.emp_id) {
        skipped.push({
          index: index,
          reason: "emp_id is required.",
        });

        return;
      }

      if (!audit.field_name) {
        skipped.push({
          index: index,
          emp_id: audit.emp_id,
          reason: "field_name is required.",
        });

        return;
      }

      rowsToInsert.push({
        emp_id: audit.emp_id,
        employee_name: audit.employee_name,
        field_name: audit.field_name,
        old_value: audit.old_value,
        new_value: audit.new_value,
        changed_by: audit.changed_by,
        changed_at: audit.changed_at,
        source: audit.source,
        batch_id: audit.batch_id,
        appraisal_year: audit.appraisal_year,
      });
    } catch (error) {
      skipped.push({
        index: index,
        reason: error.message || "Invalid audit record.",
      });
    }
  });

  if (!rowsToInsert.length) {
    sendJson(res, 400, {
      success: false,
      message: "No valid audit records were provided.",
      skipped: skipped,
    });

    return;
  }

  /* ==========================================================
     ACCESS: every employee in scope (system rows: HR Admin only);
     enforced → changed_by = signed-in user.
     ========================================================== */

  const requestedEmpIds = rowsToInsert.map((row) => row.emp_id);

  const techEdOwnedEmpIds = await getTechEdOwnedEmpIds(
    req,
    a,
    requestedEmpIds.filter((id) => !isSystemEmpId(id)),
  );

  access.guard(a, () => {
    const refused = requestedEmpIds.filter(
      (empId) => !canSeeAuditEmp(a, empId, techEdOwnedEmpIds),
    );

    if (refused.length) {
      requireAuditEmpIds(a, refused);
    }
  });

  if (a && a.enforced) {
    const actor = (a.user && (a.user.email || a.user.name)) || "";

    rowsToInsert.forEach((row) => {
      row.changed_by = actor;
    });
  }

  console.log("AUDIT VALID ROW COUNT:", rowsToInsert.length);
  console.log("AUDIT INSERT PAYLOAD:", JSON.stringify(rowsToInsert));

  const table = datastore.table(AUDIT_TABLE_ID);

  try {
    const insertedRows = await table.insertRows(rowsToInsert);
    invalidateAuditRowsCache();

    console.log("AUDIT INSERT RESULT:", JSON.stringify(insertedRows));

    const insertedArray = Array.isArray(insertedRows) ? insertedRows : [];

    const data = insertedArray.map(function (row) {
      return normalizeAuditResponse(row);
    });

    console.log("AUDIT INSERTED COUNT:", data.length);

    sendJson(res, 200, {
      success: true,
      message: data.length + " audit record(s) created successfully.",
      count: data.length,
      data: data,
      skipped: skipped.length,
      skippedRecords: skipped,
    });
  } catch (error) {
    console.error("AUDIT DATASTORE INSERT ERROR:", error);

    sendJson(res, 500, {
      success: false,
      message: "Failed to insert audit records into Data Store.",
      error: error.message || String(error),
      skipped: skipped.length,
      skippedRecords: skipped,
    });
  }
}

/* ============================================================
   MAIN FUNCTION
   ============================================================ */

module.exports = async function (req, res) {
  const method = String(req.method || "GET").toUpperCase();

  console.log("==============================================");
  console.log("APPRAISAL AUDIT API");
  console.log("METHOD:", method);
  console.log("URL:", req.url);
  console.log("TABLE:", AUDIT_TABLE_ID);
  console.log("==============================================");

  try {
    if (method === "OPTIONS") {
      sendJson(res, 200, {
        success: true,
      });

      return;
    }

    // Enforced → 401/403 here; dry run → never refuses.
    const a = await checkAccess(req);

    if (method === "GET") {
      await getAuditHistory(req, res, a);
      return;
    }

    if (method === "POST") {
      await createAuditRecords(req, res, a);
      return;
    }

    sendJson(res, 405, {
      success: false,
      message: "Method " + method + " not allowed.",
    });
  } catch (error) {
    if (error instanceof access.HttpError) {
      sendJson(res, error.status || 403, {
        success: false,
        message: error.message,
        enforced: true,
      });

      return;
    }

    console.error("APPRAISAL AUDIT API ERROR:", error);

    sendJson(res, 500, {
      success: false,
      message: error.message || "Internal server error.",
      error: error.stack || String(error),
    });
  }
};