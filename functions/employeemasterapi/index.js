"use strict";

/* ACCESS CONTROL: ./accessCore.js is a byte-for-byte copy of
   functions/accessapi/accessCore.js and MUST stay identical to it
   (every Catalyst function deploys separately). Edit the accessapi copy,
   then copy it here. See docs/ACCESS_SPEC.md. */

const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");

// ============================================================
// TABLE IDs
// ============================================================

const EMPLOYEE_MASTER_TABLE_ID = "74008000000035727";
const EMPLOYEES_TABLE_ID = "74008000000039094";
const DELEGATION_TABLE_ID = "74008000000036124";
const APPRAISAL_CYCLE_TABLE_ID = "74008000000034190";
// ============================================================
// TABLE NAME
// ============================================================

const EMPLOYEE_MASTER_TABLE_NAME = "Employee_Master";

// ============================================================
// CORS
// ============================================================

function setCorsHeaders(res) {
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, OPTIONS",
  );

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, Authorization",
  );

  res.setHeader("Access-Control-Max-Age", "86400");
}

// ============================================================
// JSON RESPONSE
// ============================================================

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}

// ============================================================
// ACCESS CONTROL (docs/ACCESS_SPEC.md)
//
// Employee_Master is HR master data: GET = view, writes = edit on the
// HR-only screen 'employeeMaster'. No non-HR screen in src/ calls this
// function (the roster / eligibility pages read through employeesapi).
// Dry run (ACCESS_ENFORCE != 'true'): legacy behaviour, refusals only logged.
// Every write raises the access version (Employee_Master drives identity).
// ============================================================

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

// ============================================================
// READ REQUEST BODY
// ============================================================

function readRequestBody(req) {
  return new Promise(function (resolve, reject) {
    let body = "";

    req.on("data", function (chunk) {
      body += chunk.toString();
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

    req.on("error", function (error) {
      reject(error);
    });
  });
}

// ============================================================
// STATUS NORMALIZATION
// ============================================================

// Catalyst Data Store DateTime columns require "YYYY-MM-DD HH:mm:ss" text in IST.
// ISO strings and JavaScript Date objects are rejected by this table schema.
function dataStoreNow(date = new Date()) {
  return new Date(date.getTime() + 330 * 60 * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);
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

// ============================================================
// ALLOWED EMPLOYEE MASTER FIELDS
// ============================================================

const ALLOWED_FIELDS = [
  "emp_name",
  "designation",
  "department",
  "repo_manager",
  "director",
  "appraiser_tech_ed",
  "email_id",
  "date_of_join",
  "emp_status",
  "emp_type",
  "wissen_experience",
  "total_experience",
  "cost_center",
  "current_salary",
  "location",
  "last_appraisal_month_year",
  "source_of_hire",
  "Band",
  "Skill_Type",
  "Exit_Date",
  "emp_id",
];

// Employee_Master column -> field name in Access -> Fields -> Employee Master.
const FIELD_ACCESS_LABEL = {
  emp_name: "Employee Name",
  designation: "Designation",
  department: "Department",
  repo_manager: "Reporting Manager",
  director: "Director",
  appraiser_tech_ed: "Appraiser Tech-ED",
  email_id: "Email ID",
  date_of_join: "Date of Joining",
  emp_status: "Employee Status",
  status: "Employee Status",
  emp_type: "Employee Type",
  wissen_experience: "Organization Experience",
  total_experience: "Total Experience",
  cost_center: "Cost Center",
  current_salary: "Current Salary",
  location: "Location",
  last_appraisal_month_year: "Last Appraisal Month/Year",
  exit_date: "Exit Date",
  Exit_Date: "Exit Date",
};

const NUMERIC_FIELDS = new Set([
  "wissen_experience",
  "total_experience",
  "current_salary",
]);

function normalizeEmployeeMasterDate(value) {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const text = String(value).trim();
  if (!text) return null;

  // YYYY-MM-DD (optionally followed by a time).
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const date = new Date(y, m - 1, d);
    if (
      date.getFullYear() === y &&
      date.getMonth() === m - 1 &&
      date.getDate() === d
    ) {
      return date;
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY.
  match = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[T\s].*)?$/);
  if (match) {
    const d = Number(match[1]);
    const m = Number(match[2]);
    const y = Number(match[3]);
    const date = new Date(y, m - 1, d);
    if (
      date.getFullYear() === y &&
      date.getMonth() === m - 1 &&
      date.getDate() === d
    ) {
      return date;
    }
  }

  // Excel serial date.
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial > 0 && serial < 2958466) {
      const date = new Date(1899, 11, 30 + Math.floor(serial));
      if (!Number.isNaN(date.getTime())) return date;
    }
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeLastAppraisalMonthYear(value) {
  if (value === null || value === undefined) return value;
  const text = String(value).trim();
  if (!text) return text;

  // Already in the expected display/storage format, e.g. Mar-26.
  if (/^[A-Za-z]{3,9}[\s-]+\d{2,4}$/.test(text)) return text;

  let year = 0;
  let month = 0;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (match) {
    year = Number(match[1]);
    month = Number(match[2]);
  } else {
    match = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if (match) {
      month = Number(match[2]);
      year = Number(match[3]);
    }
  }

  if (!year || month < 1 || month > 12) return value;
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return monthNames[month - 1] + "-" + String(year).slice(-2);
}

function normalizeEmployeeMasterData(data) {
  const normalized = {};

  // Never pass undefined / empty values to Catalyst Data Store.
  Object.keys(data || {}).forEach(function (field) {
    const value = data[field];

    if (value === undefined || value === null) return;
    if (typeof value === "string" && value.trim() === "") return;

    normalized[field] = value;
  });

  if (Object.prototype.hasOwnProperty.call(normalized, "date_of_join")) {
    const normalizedDate = normalizeEmployeeMasterDate(
      normalized.date_of_join,
    );

    if (normalizedDate) {
      // Catalyst Node SDK Date columns require a JavaScript Date value.
      normalized.date_of_join = normalizedDate;
    } else {
      delete normalized.date_of_join;
    }
  }

  if (Object.prototype.hasOwnProperty.call(normalized, "Exit_Date")) {
    const normalizedExit = normalizeEmployeeMasterDate(normalized.Exit_Date);

    if (normalizedExit) {
      // Date column: the Catalyst Node SDK needs a JavaScript Date value.
      normalized.Exit_Date = normalizedExit;
    } else {
      delete normalized.Exit_Date;
    }
  }

  if (Object.prototype.hasOwnProperty.call(normalized, "last_appraisal_month_year")) {
    normalized.last_appraisal_month_year = normalizeLastAppraisalMonthYear(
      normalized.last_appraisal_month_year,
    );
  }

  NUMERIC_FIELDS.forEach(function (field) {
    if (!Object.prototype.hasOwnProperty.call(normalized, field)) return;

    const value = normalized[field];
    const number = Number(
      String(value).replace(/[₹,%\s]/g, "").trim(),
    );

    if (!Number.isFinite(number)) {
      throw new Error(field + " must be a number.");
    }

    normalized[field] = number;
  });

  return normalized;
}

function pickAllowedFields(body) {
  const data = {};

  ALLOWED_FIELDS.forEach(function (field) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = body[field];
    }
  });

  return normalizeEmployeeMasterData(data);
}

// ============================================================
// GET ALL EMPLOYEE MASTER RECORDS
//
// Used only for import/update operations.
// GET pagination does NOT use this function.
// ============================================================

async function getAllRoster(table) {
  let allRows = [];
  let nextToken;
  let moreRecords = true;

  while (moreRecords) {
    const options = {
      maxRows: 200,
    };

    if (nextToken) {
      options.nextToken = nextToken;
    }

    const result = await table.getPagedRows(options);

    allRows = allRows.concat(result.data || []);

    moreRecords = result.more_records === true;
    nextToken = result.next_token;
  }

  return allRows;
}

// ============================================================
// GET ALL EMPLOYEES
//
// Used for import/update synchronization.
// ============================================================

async function getAllEmployees(employeesTable) {
  let allRows = [];
  let nextToken;
  let moreRecords = true;

  while (moreRecords) {
    const options = {
      maxRows: 200,
    };

    if (nextToken) {
      options.nextToken = nextToken;
    }

    const result = await employeesTable.getPagedRows(options);

    allRows = allRows.concat(result.data || []);

    moreRecords = result.more_records === true;
    nextToken = result.next_token;
  }

  return allRows;
}

// ============================================================
// BUILD EMPLOYEE MAP
// ============================================================

function buildEmployeeMap(employeeRows) {
  const map = new Map();

  employeeRows.forEach(function (row) {
    const empId = String(row.emp_id || "")
      .trim()
      .toLowerCase();

    if (!empId) {
      return;
    }

    const rowId = row.ROWID || row.rowid;

    if (!rowId) {
      return;
    }

    map.set(empId, row);
  });

  return map;
}

// ============================================================
// FIND EMPLOYEE BY EMP ID
// ============================================================

function findEmployeeByEmpId(employeeMap, empId) {
  const key = String(empId || "")
    .trim()
    .toLowerCase();

  return employeeMap.get(key) || null;
}

// ============================================================
// SYNCHRONIZE STATUS TO EMPLOYEES TABLE
// ============================================================

async function synchronizeEmployeeStatus(
  employeesTable,
  employeeMap,
  empId,
  normalizedStatus,
  masterRowId,
) {
  const employee = findEmployeeByEmpId(employeeMap, empId);

  if (!employee) {
    return {
      success: false,
      found: false,
      message: "Employee " + empId + " was not found in Employees table.",
    };
  }

  const rowId = employee.ROWID || employee.rowid;

  if (!rowId) {
    throw new Error("Employees ROWID not found for " + empId);
  }

  // Reactivating an employee must not resurrect an old Appraisal Sheet
  // row. Keep its Inactive marker until the explicit Generate Appraisal Sheet
  // action rebuilds that employee's current-cycle row.
  const keepSheetHidden =
    normalizedStatus === "Active" &&
    normalizeStatus(employee.status) === "Inactive";
  await employeesTable.updateRow({
    ROWID: rowId,
    ...(keepSheetHidden ? {} : { status: normalizedStatus }),
    emp_master_row_id: masterRowId,
  });

  return {
    success: true,
    found: true,
    emp_id: empId,
    status: normalizedStatus,
  };
}

// ============================================================
// BUILD SEARCH CONDITION
// ============================================================

function buildSearchCondition(search) {
  if (!search) {
    return "";
  }

  const escaped = search.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

  return (
    "(emp_id LIKE '%" +
    escaped +
    "%' OR " +
    "emp_name LIKE '%" +
    escaped +
    "%' OR " +
    "designation LIKE '%" +
    escaped +
    "%' OR " +
    "department LIKE '%" +
    escaped +
    "%')"
  );
}

// ============================================================
// BUILD WHERE CONDITION
// ============================================================

function buildWhereCondition(search, statusParam) {
  const conditions = [];

  const searchCondition = buildSearchCondition(search);

  if (searchCondition) {
    conditions.push(searchCondition);
  }

  if (statusParam && statusParam !== "all") {
    if (statusParam === "active") {
      conditions.push("emp_status = 'Active'");
    }

    if (statusParam === "inactive") {
      conditions.push("emp_status = 'Inactive'");
    }
  }

  if (!conditions.length) {
    return "";
  }

  return " WHERE " + conditions.join(" AND ");
}

// ============================================================
// EXTRACT COUNT
// ============================================================

function extractCount(result) {
  if (!Array.isArray(result) || !result.length) {
    return 0;
  }

  const row = result[0] || {};

  const possibleKeys = ["COUNT(ROWID)", "COUNT(*)", "count", "COUNT"];

  for (const key of possibleKeys) {
    if (row[key] !== undefined && row[key] !== null) {
      return Number(row[key]) || 0;
    }
  }

  const values = Object.values(row);

  if (values.length) {
    return Number(values[0]) || 0;
  }

  return 0;
}

// ============================================================
// GET EMPLOYEE MASTER
//
// IMPORTANT:
//
// This GET no longer loads the entire Employee_Master table.
//
// It fetches only the requested page.
//
// Counts are calculated separately.
// ============================================================

async function getRoster(req, res, table, a) {
  const url = new URL(req.url, "https://" + (req.headers.host || "localhost"));
  const pageValue = parseInt(url.searchParams.get("page"), 10);
  const limitValue = parseInt(url.searchParams.get("limit"), 10);
  const page = Math.max(1, pageValue || 1);
  const limit = Math.min(100, Math.max(1, limitValue || 20));
  const search = String(url.searchParams.get("search") || "").trim().toLowerCase();
  const statusParam = String(url.searchParams.get("status") || "").trim().toLowerCase();
  // Location HR is already restricted by the alias-aware Employee_Master scope below.
// Do not apply a second raw-string location comparison here: assigned location may be
// a Location Master name while Employee_Master stores its code (or vice versa).
const locationParam = String(a?.role === "locationHr" ? "" : (url.searchParams.get("location") || "")).trim().toLowerCase();

  // Employee_Master is a persistent master, not a per-cycle staging table.
  // Older imports may have created duplicate rows for the same business ID.
  // Build a canonical, unique roster before filtering, counting and paginating
  // so duplicates cannot inflate the UI's employee count or repeat across pages.
  const allRows = await getAllRoster(table);
  const latestByEmpId = new Map();
  const withoutEmpId = [];
  const rowTime = (row) => String(row?.MODIFIEDTIME || row?.CREATEDTIME || row?.ROWID || "");
  allRows.forEach((row) => {
    const key = String(row?.emp_id || row?.employee_id || "").trim().toLowerCase();
    if (!key) {
      withoutEmpId.push(row);
      return;
    }
    const previous = latestByEmpId.get(key);
    if (!previous || rowTime(row).localeCompare(rowTime(previous), undefined, { numeric: true }) >= 0) {
      latestByEmpId.set(key, row);
    }
  });
  const allUniqueRows = [...latestByEmpId.values(), ...withoutEmpId];
  const uniqueRows = a?.role === "locationHr" ? allUniqueRows.filter((row) => access.inScope(a, row.emp_id || row.employee_id || row.ROWID || row.rowid)) : allUniqueRows;
  const filteredRows = uniqueRows.filter((row) => {
    const status = String(row?.emp_status || row?.status || "Active").trim().toLowerCase();
    if (statusParam === "active" && status !== "active") return false;
    if (statusParam === "inactive" && status !== "inactive") return false;
    if (locationParam) {
      const location = String(row?.location || row?.work_location || "").trim().toLowerCase();
      if (location !== locationParam) return false;
    }
    if (search) {
      const searchable = [row?.emp_id, row?.employee_id, row?.emp_name, row?.designation, row?.department]
        .map((value) => String(value || "").toLowerCase()).join(" ");
      if (!searchable.includes(search)) return false;
    }
    return true;
  });
  const totalCount = uniqueRows.length;
  const activeCount = uniqueRows.filter((row) =>
    String(row?.emp_status || row?.status || "Active").trim().toLowerCase() === "active"
  ).length;
  const inactiveCount = uniqueRows.filter((row) =>
    String(row?.emp_status || row?.status || "").trim().toLowerCase() === "inactive"
  ).length;
  const filteredCount = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(filteredCount / limit));
  const safePage = Math.min(page, totalPages);
  const finalData = filteredRows.slice((safePage - 1) * limit, safePage * limit);

  sendJson(res, 200, {
    success: true,
    data: finalData,
    pagination: {
      page: safePage,
      limit,
      totalCount: filteredCount,
      totalPages,
      returnedCount: finalData.length,
    },
    counts: { total: totalCount, active: activeCount, inactive: inactiveCount },
  });
}

// ============================================================
// CREATE / IMPORT EMPLOYEE MASTER
// ============================================================

async function createRoster(req, res, table, employeesTable, afterWrite, a) {
  const body = await readRequestBody(req);

  const rawIncoming = Array.isArray(body.employees)
    ? body.employees
    : Array.isArray(body)
      ? body
      : [body];

  // Keep one import item per business employee ID. If a file repeats an ID,
  // the last row wins rather than creating multiple master records in one batch.
  const incomingByEmpId = new Map();
  const incomingWithoutId = [];
  rawIncoming.forEach((item) => {
    const empId = String(item?.emp_id || "").trim().toLowerCase();
    if (!empId) incomingWithoutId.push(item);
    else incomingByEmpId.set(empId, item);
  });
  const incoming = [...incomingByEmpId.values(), ...incomingWithoutId];

  if (!incoming.length) {
    return sendJson(res, 400, {
      success: false,
      message: "No employee records were provided.",
    });
  }

  const existingRows = await getAllRoster(table);

  const existingByEmpId = new Map();
  const existingRowTime = (row) =>
    String(row?.MODIFIEDTIME || row?.CREATEDTIME || row?.ROWID || "");

  existingRows.forEach(function (row) {
    const key = String(row.emp_id || "")
      .trim()
      .toLowerCase();

    if (key) {
      const previous = existingByEmpId.get(key);
      if (
        !previous ||
        existingRowTime(row).localeCompare(existingRowTime(previous), undefined, { numeric: true }) >= 0
      ) {
        existingByEmpId.set(key, row);
      }
    }
  });

  if (a?.role === "locationHr") {
    const locationRows = await getAllRoster(
      catalyst.initialize(req, { scope: "admin" }).datastore().table("74008000000022481"),
    );
    const locationKey = (raw) => String(raw || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const aliasesFor = (raw) => {
      const wanted = locationKey(raw);
      const match = locationRows.find((row) => [
        row.location_name, row.location_code, row.ROWID, row.rowid, row.name, row.code,
      ].some((value) => locationKey(value) === wanted));
      return new Set([raw, match?.location_name, match?.location_code, match?.ROWID || match?.rowid].map(locationKey).filter(Boolean));
    };
    const assignedAliases = aliasesFor(a.scope?.location || "");
    const outside = incoming.filter((record) => {
      const empId = String(record?.emp_id || "").trim().toLowerCase();
      const existing = existingByEmpId.get(empId);
      if (existing && !access.inScope(a, existing.emp_id || existing.ROWID || existing.rowid)) return true;
      const recordLocation = record?.location || record?.location_name || record?.location_code || record?.work_location || "";
      if (!recordLocation && existing) return false;
      const recordAliases = aliasesFor(recordLocation);
      return !assignedAliases.size || ![...assignedAliases].some((alias) => recordAliases.has(alias));
    });
    if (outside.length) {
      throw new access.HttpError(403, "Employee Master upload can include only employees in your assigned location. New employees must have the assigned location set.");
    }
  }

  // Employee Master is the source of truth for roster imports. A new
  // Employee Master ID does not need to exist in Employees first; the
  // corresponding Employees row is created automatically below.
  const employeeRows = await getAllEmployees(employeesTable);

  const employeeMap = buildEmployeeMap(employeeRows);

  const rowsToInsert = [];
  const rowsToUpdate = [];
  const employeeRowsToInsert = [];
  const skipped = [];
  const statusChanges = [];

  incoming.forEach(function (item) {
    const record = item || {};

    const empId = String(record.emp_id || "").trim();

    if (!empId) {
      skipped.push({
        emp_id: "",
        reason: "emp_id is missing.",
      });
      return;
    }

    const data = pickAllowedFields(record);

    if (data.emp_status !== undefined) {
      const normalized = normalizeStatus(data.emp_status);
      data.emp_status = normalized || "Active";
    }

    const masterStatus = data.emp_status || "Active";
    const existing = existingByEmpId.get(empId.toLowerCase());
    const employee = findEmployeeByEmpId(employeeMap, empId);

    if (existing) {
      const masterRowId = existing.ROWID || existing.rowid;

      if (!masterRowId) {
        skipped.push({
          emp_id: empId,
          reason: "Existing Employee_Master row has no ROWID.",
        });
        return;
      }

      rowsToUpdate.push({
        ROWID: masterRowId,
        ...data,
      });

      if (!employee) {
        employeeRowsToInsert.push({
          emp_id: empId,
          name: data.emp_name || "",
          designation: data.designation || "",
          department: data.department || "",
          status: masterStatus,
          emp_master_row_id: masterRowId,
        });
      }

      if (data.emp_status !== undefined) {
        statusChanges.push({
          empId: empId,
          status: masterStatus,
        });
      }

      return;
    }

    rowsToInsert.push({
      emp_id: empId,
      emp_status: masterStatus,
      ...data,
    });
  });

  let insertedRows = [];
  let updatedRows = [];

  if (rowsToInsert.length) {
    insertedRows = await table.insertRows(rowsToInsert);
  }

  if (rowsToUpdate.length) {
    updatedRows = await table.updateRows(rowsToUpdate);
  }

  // Build the latest master map so newly-created master rows can be linked
  // to their corresponding Employees rows.
  const updatedMasterRows = await getAllRoster(table);
  const masterByEmpId = new Map(
    updatedMasterRows.map(function (row) {
      return [
        String(row.emp_id || "").trim().toLowerCase(),
        row,
      ];
    }),
  );

  // Create Employees rows for brand-new Employee Master IDs, and also repair
  // an Employee Master record whose child Employees row was missing.
  const newEmployeeRows = [];

  rowsToInsert.forEach(function (row) {
    const empId = String(row.emp_id || "").trim();
    const master = masterByEmpId.get(empId.toLowerCase());

    if (master) {
      newEmployeeRows.push({
        emp_id: empId,
        name: row.emp_name || "",
        designation: row.designation || "",
        department: row.department || "",
        status: row.emp_status || "Active",
        emp_master_row_id: master.ROWID || master.rowid,
      });
    }
  });

  employeeRowsToInsert.forEach(function (row) {
    newEmployeeRows.push(row);
  });

  let insertedEmployeeRows = [];

  if (newEmployeeRows.length) {
    insertedEmployeeRows = await employeesTable.insertRows(newEmployeeRows);
  }

  // Refresh the Employees map after inserts so status/reference
  // synchronization works for both old and newly-created employees.
  const latestEmployeeRows = await getAllEmployees(employeesTable);
  const latestEmployeeMap = buildEmployeeMap(latestEmployeeRows);

  const affectedEmpIds = new Set();

  rowsToInsert.forEach(function (row) {
    if (row.emp_id) affectedEmpIds.add(String(row.emp_id).trim());
  });

  rowsToUpdate.forEach(function (row) {
    const existing = existingRows.find(function (item) {
      return String(item.ROWID || item.rowid) === String(row.ROWID);
    });

    if (existing && existing.emp_id) {
      affectedEmpIds.add(String(existing.emp_id).trim());
    }
  });

  employeeRowsToInsert.forEach(function (row) {
    if (row.emp_id) affectedEmpIds.add(String(row.emp_id).trim());
  });

  for (const empId of affectedEmpIds) {
    const master = masterByEmpId.get(empId.toLowerCase());
    const employee = findEmployeeByEmpId(latestEmployeeMap, empId);

    const parentRowId = master && (master.ROWID || master.rowid);
    const childRowId = employee && (employee.ROWID || employee.rowid);

    if (!parentRowId || !childRowId) {
      throw new Error(
        "Unable to synchronize Employee_Master reference for " + empId,
      );
    }

    await employeesTable.updateRow({
      ROWID: childRowId,
      emp_master_row_id: parentRowId,
    });
  }

  const statusSyncResults = [];

  for (const statusChange of statusChanges) {
    const master = masterByEmpId.get(statusChange.empId.toLowerCase());
    const masterRowId = master && (master.ROWID || master.rowid);

    if (!masterRowId) {
      throw new Error(
        "Employee_Master ROWID not found for " + statusChange.empId,
      );
    }

    const result = await synchronizeEmployeeStatus(
      employeesTable,
      latestEmployeeMap,
      statusChange.empId,
      statusChange.status,
      masterRowId,
    );

    statusSyncResults.push(result);
  }

  if (afterWrite && (rowsToInsert.length || rowsToUpdate.length)) {
    await afterWrite("Employee_Master import");
  }

  sendJson(res, 200, {
    success: true,

    message:
      "Roster import completed. " +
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
      insertedEmployeeRows: insertedEmployeeRows,
      statusSyncResults: statusSyncResults,
    },
  });
}

// ============================================================
// UPDATE EMPLOYEE MASTER EMPLOYEE
// ============================================================

async function updateRosterEmployee(req, res, table, employeesTable, afterWrite, a) {
  const body = await readRequestBody(req);

  // Only fields the role may edit (Access -> Fields -> Employee Master) can be changed.
  if (a) {
    const changed = Array.from(new Set(
      Object.keys(body)
        .filter(function (key) { return FIELD_ACCESS_LABEL[key]; })
        .map(function (key) { return FIELD_ACCESS_LABEL[key]; }),
    ));
    access.guard(a, function () {
      access.requireEditFields(a, "employeeMaster", changed);
    });
  }

  const empId = String(body.emp_id || "").trim();

  if (!empId) {
    return sendJson(res, 400, {
      success: false,
      message: "emp_id is required.",
    });
  }

  const rows = await getAllRoster(table);

  const existingRow = rows.find(function (row) {
    return (
      String(row.emp_id || "")
        .trim()
        .toLowerCase() === empId.toLowerCase()
    );
  });

  if (!existingRow) {
    return sendJson(res, 404, {
      success: false,
      message: "Employee " + empId + " not found in Employee_Master.",
    });
  }
  if (a?.role === "locationHr" && !access.inScope(a, empId))
    throw new access.HttpError(403, "You can update only employees in your assigned location.");

  const masterRowId = existingRow.ROWID || existingRow.rowid;

  if (!masterRowId) {
    throw new Error("Employee_Master ROWID not found for " + empId);
  }

  // The table ID historically called "Employees" is the appraisal-sheet
  // table in this project. It can contain zero, one, or several cycle rows
  // for a master employee. Status changes must update the master regardless
  // of whether an appraisal row exists; never create a synthetic sheet row.
  const employeeRows = await getAllEmployees(employeesTable);
  const matchingEmployeeRows = employeeRows.filter(function (row) {
    return String(row.emp_id || "").trim().toLowerCase() === empId.toLowerCase();
  });
  const employeeMap = buildEmployeeMap(employeeRows);
  const employee = findEmployeeByEmpId(employeeMap, empId);

  // ==========================================================
  // STATUS UPDATE
  // ==========================================================

  const hasStatus = Object.prototype.hasOwnProperty.call(body, "emp_status") ||
    Object.prototype.hasOwnProperty.call(body, "status");

  if (hasStatus) {
    const normalized = normalizeStatus(
      body.emp_status !== undefined ? body.emp_status : body.status,
    );

    if (!normalized) {
      return sendJson(res, 400, {
        success: false,
        message: 'emp_status must be either "Active" or "Inactive".',
      });
    }

    // Employee_Master is the authoritative roster. Persist the status there
    // first; Appraisal_Sheet rows are optional cycle records, not a required
    // child employee record.
    await table.updateRow({
      ROWID: masterRowId,
      emp_status: normalized,
    });

    let synchronizedRows = 0;
    for (const row of matchingEmployeeRows) {
      const rowId = row.ROWID || row.rowid;
      if (!rowId) continue;
      // On reactivation, leave existing Appraisal_Sheet rows Inactive. They
      // become visible again only when Generate Appraisal Sheet explicitly
      // writes status: Active for the selected cycle.
      const keepSheetHidden =
        normalized === "Active" && normalizeStatus(row.status) === "Inactive";
      await employeesTable.updateRow({
        ROWID: rowId,
        ...(keepSheetHidden ? {} : { status: normalized }),
        emp_master_row_id: masterRowId,
      });
      synchronizedRows += 1;
    }

    // An inactive employee's current and historical Delegation snapshots must
    // not become current again merely because Employee_Master is reactivated.
    // Generate Delegation replaces the selected cycle with fresh Active rows.
    if (normalized === "Inactive") {
      const adminApp = catalyst.initialize(req, { scope: "admin" });
      const datastore = adminApp.datastore();
      const delegationTable = datastore.table(DELEGATION_TABLE_ID);
      const [delegationRows, cycleRows] = await Promise.all([
        (async () => {
          try {
            const queryText =
              "SELECT * FROM Delegation WHERE emp_id = '" +
              String(masterRowId).replace(/'/g, "\\'") +
              "'";
            const result = await adminApp.zcql().executeZCQLQuery(queryText);
            return (result || []).map(
              (item) => item?.Delegation || Object.values(item || {})[0] || {},
            );
          } catch (error) {
            console.warn(
              "Delegation lookup by Employee_Master row ID failed; using paged fallback:",
              error?.message || error,
            );
            return getAllRoster(delegationTable);
          }
        })(),
        getAllRoster(datastore.table(APPRAISAL_CYCLE_TABLE_ID)),
      ]);
      // Preserve closed / archived cycle history. Only deactivate snapshots
      // belonging to cycles that are currently operational.
      const activeCycleIds = new Set(
        cycleRows
          .filter((cycle) => {
            const status = String(
              cycle.status || cycle.cycle_status || "",
            ).trim().toLowerCase();
            const archived = ["true", "1", "yes"].includes(
              String(cycle.archived || "").trim().toLowerCase(),
            );
            const hidden = ["true", "1", "yes"].includes(
              String(cycle.hidden || "").trim().toLowerCase(),
            );
            return status === "active" && !archived && !hidden;
          })
          .map((cycle) =>
            String(cycle.ROWID || cycle.rowid || cycle.id || "").trim(),
          )
          .filter(Boolean),
      );
      const matchingDelegations = delegationRows.filter((row) => {
        const employeeRef =
          row.emp_id && typeof row.emp_id === "object"
            ? String(row.emp_id.ROWID || row.emp_id.rowid || row.emp_id.id || "")
            : String(row.emp_id || "");
        const cycleRef =
          row.cycle_id && typeof row.cycle_id === "object"
            ? String(row.cycle_id.ROWID || row.cycle_id.rowid || row.cycle_id.id || "")
            : String(row.cycle_id || "");
        return (
          employeeRef.trim() === String(masterRowId).trim() &&
          activeCycleIds.has(cycleRef.trim())
        );
      });
      for (const delegation of matchingDelegations) {
        const delegationRowId = delegation.ROWID || delegation.rowid;
        if (!delegationRowId) continue;
        if (normalizeStatus(delegation.status) === "Inactive") continue;
        await delegationTable.updateRow({
          ROWID: delegationRowId,
          status: "Inactive",
          updated_at: dataStoreNow(),
          updated_by: a?.user?.email || "Employee Master",
        });
      }
    }

    if (afterWrite) await afterWrite("Employee_Master status changed: " + empId);

    return sendJson(res, 200, {
      success: true,
      message: "Employee status updated successfully.",
      data: {
        emp_id: empId,
        emp_status: normalized,
        employees_status: synchronizedRows ? normalized : null,
        synchronizedRows: synchronizedRows,
      },
    });
  }

  // Non-status master edits retain the existing requirement for an
  // appraisal-sheet row, so this targeted status repair does not alter the
  // behavior or validation of other Employee Master field edits.
  if (!employee) {
    return sendJson(res, 404, {
      success: false,
      message: "Employee " + empId + " not found in Employees table.",
    });
  }

  const employeeRowId = employee.ROWID || employee.rowid;

  if (!employeeRowId) {
    throw new Error("Employees ROWID not found for " + empId);
  }

  // ==========================================================
  // GENERIC EMPLOYEE MASTER UPDATE
  // ==========================================================

  const updateData = pickAllowedFields(body);

  if (Object.keys(updateData).length === 0) {
    return sendJson(res, 400, {
      success: false,
      message: "No valid fields were provided.",
    });
  }

  await table.updateRow({
    ROWID: masterRowId,
    ...updateData,
  });

  await employeesTable.updateRow({
    ROWID: employeeRowId,
    emp_master_row_id: masterRowId,
  });

  if (afterWrite) await afterWrite("Employee_Master updated: " + empId);

  sendJson(res, 200, {
    success: true,
    message: "Employee updated successfully.",
    data: {
      emp_id: empId,
      ...updateData,
    },
  });
}

// ============================================================
// CATALYST ADVANCED I/O ENTRY
// ============================================================

module.exports = async function (req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.statusCode = 200;

    res.end(
      JSON.stringify({
        success: true,
      }),
    );

    return;
  }

  try {
    // Access first: enforced → 401/403 here; dry run → never refuses.
    const a = await checkAccess(req);
    const isRead = req.method === "GET";

    access.guard(a, function () {
      access.requireScreen(a, "employeeMaster", isRead ? "view" : "edit");
    });

    const afterWrite = function (why) {
      return bumpAccessVersion(req, a, why);
    };

    // Access control is enforced above using the authenticated user.
    // Use the Catalyst admin datastore scope for the actual Employee Master
    // write so Data Store "App User" table permissions cannot block a valid
    // HR import with a 500 response.
    const writeApp = catalyst.initialize(req, { scope: "admin" });
    // Reads use the admin scope too, so Data Store roles need no table access.
    const writeDatastore = writeApp.datastore();
    const datastore = writeDatastore;

    const table = writeDatastore.table(EMPLOYEE_MASTER_TABLE_ID);
    const employeesTable = writeDatastore.table(EMPLOYEES_TABLE_ID);

    // GET reads only from Employee_Master.
    if (req.method === "GET") {
      await getRoster(req, res, table, a);
      return;
    }

    // POST imports Employee_Master records.
    if (req.method === "POST") {
      await createRoster(req, res, table, employeesTable, afterWrite, a);
      return;
    }

    // PUT / PATCH updates Employee_Master.
    if (req.method === "PUT" || req.method === "PATCH") {
      await updateRosterEmployee(req, res, table, employeesTable, afterWrite, a);
      return;
    }

    sendJson(res, 405, {
      success: false,
      message: "Method " + req.method + " not allowed.",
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

    console.error("employee-master-api ERROR:", error);

    sendJson(res, 500, {
      success: false,
      message:
        error && error.message ? error.message : "Internal server error.",
    });
  }
};