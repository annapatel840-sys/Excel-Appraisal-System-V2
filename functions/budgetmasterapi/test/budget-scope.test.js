/* budgetmasterapi GET: the big tables are read for the SELECTED cycle only.
   Run: node test/budget-scope.test.js */
"use strict";

const assert = require("assert");
const Module = require("module");
const path = require("path");
const { runQuery } = require("./zcql-mock");

const TABLE_IDS = {
  "74008000000034565": "Budget_Master",
  "74008000000033809": "Budget_Distribution",
  "74008000000023149": "Budget_Distribution_Comp",
  "74008000000035326": "Payroll_Data",
  74008000000034190: "Appraisal_Cycle_Master",
};

// schema: table -> [{ column_name, data_type }]. Omit it to exercise the
// "schema unknown" full-read fallback.
function makeStore(data, schema) {
  let seq = 5000;
  const tables = {};
  Object.entries(data).forEach(([name, rows]) => {
    tables[name] = rows.map((r) => ({ ROWID: String(++seq), ...r }));
  });
  const tableApi = (name) => ({
    getAllColumns: async () => (schema && schema[name]) || [],
    insertRow: async (row) => {
      const r = { ...row, ROWID: String(++seq) };
      (tables[name] = tables[name] || []).push(r);
      return { ...r };
    },
    updateRow: async (row) => {
      const r = (tables[name] || []).find((x) => x.ROWID === String(row.ROWID));
      if (r) Object.assign(r, row);
      return { ...r };
    },
  });
  const app = {
    zcql: () => ({ executeZCQLQuery: async (sql) => runQuery(tables, sql) }),
    datastore: () => ({ table: (id) => tableApi(TABLE_IDS[id] || id) }),
    userManagement: () => ({
      getCurrentUser: async () => ({
        user_id: "1",
        email_id: "hr@x.com",
        role_details: { role_name: "HR" },
      }),
    }),
  };
  return { tables, app };
}

function load(store) {
  const dir = path.resolve(__dirname, "..");
  Object.keys(require.cache).forEach((k) => {
    if (k.startsWith(dir) && !k.includes("node_modules") && !k.includes("/test/"))
      delete require.cache[k];
  });
  class HttpError extends Error {
    constructor(status, msg) {
      super(msg);
      this.status = status;
    }
  }
  const accessStub = {
    HttpError,
    check: async () => ({ dryRun: true, enforced: false, scope: { all: true } }),
    isEnforced: () => false,
    guard: (a, fn) => fn(),
    requireScreen: () => {},
    requireAction: () => {},
    bumpVersion: async () => {},
  };
  const orig = Module._load;
  Module._load = function (req, ...rest) {
    if (req === "zcatalyst-sdk-node") return { initialize: () => store.app };
    if (req === "./accessCore") return accessStub;
    return orig.call(this, req, ...rest);
  };
  try {
    return require("../index.js");
  } finally {
    Module._load = orig;
  }
}

function get(api, query = "") {
  return new Promise((resolve, reject) => {
    const req = { method: "GET", url: "/" + query, headers: {}, on() {} };
    const res = {
      statusCode: 0,
      writeHead(s) {
        this.statusCode = s;
      },
      setHeader() {},
      end(t) {
        resolve({ status: this.statusCode, json: JSON.parse(t) });
      },
    };
    api(req, res).catch(reject);
  });
}

const FK = "foreign key";
const SCHEMA = {
  Appraisal_Sheet: [
    { column_name: "emp_id", data_type: "varchar" },
    { column_name: "appraisal_cycle_id", data_type: FK },
  ],
  Payroll_Data: [
    { column_name: "emp_id", data_type: FK },
    { column_name: "appraisal_cycle_name", data_type: FK },
  ],
  Eligibility_List: [
    { column_name: "appraisal_cycle_id", data_type: FK },
    { column_name: "emp_id", data_type: "varchar" },
  ],
};

// Selected cycle: Annual 2026 (Active). E1-E4 are on its sheet. E9 only exists
// on the Annual 2025 sheet. Payroll for the Mid-Year 2026 cycle must be ignored.
function dataset() {
  const data = {
    Budget_Master: [{ appraisal_cycle_id: "", budget_percentage: 8 }],
    Budget_Distribution: [],
    Budget_Distribution_Comp: [],
    Employee_Master: ["E1", "E2", "E3", "E4", "E9"].map((id) => ({
      emp_id: id,
      emp_name: "Emp " + id,
      emp_status: "Active",
      eligibility: "Eligible",
    })),
    Eligibility_List: [],
    Payroll_Data: [],
    Appraisal_Cycle_Master: [
      { cycle_name: "Annual 2025", start_date: "2025-04-01", status: "Archived", archived: true },
      { cycle_name: "Annual 2026", start_date: "2026-04-01", status: "Active" },
      { cycle_name: "Mid-Year 2026", start_date: "2026-10-01", status: "Closed" },
    ],
    Appraisal_Sheet: [],
  };
  const store = makeStore(data, SCHEMA);
  return store;
}

function populate(store) {
  const T = store.tables;
  const c25 = T.Appraisal_Cycle_Master[0].ROWID;
  const c26 = T.Appraisal_Cycle_Master[1].ROWID;
  const cMid = T.Appraisal_Cycle_Master[2].ROWID;
  T.Budget_Master[0].appraisal_cycle_id = c26;
  let seq = 0;
  const rowOf = (id) => T.Employee_Master.find((r) => r.emp_id === id).ROWID;
  const sheet = (id, cycle, status, prev) => ({
    ROWID: String(70000 + ++seq),
    emp_id: id,
    appraisal_cycle_id: cycle,
    appraiser_tech_ed: "T1",
    comp_manager: "C1",
    status: "Active",
    eligible_status: status,
    ...(prev !== undefined ? { Previous_Appraisal_total_CTC_with_rewards: prev } : {}),
  });
  T.Appraisal_Sheet.push(
    sheet("E1", c26, "Eligible"),
    sheet("E2", c26, "Eligible"),
    sheet("E3", c26, "Eligible", 300000),
    sheet("E4", c26, "Not Eligible", 999999),
    sheet("E9", c25, "Eligible", 777777),
  );
  const pay = (key, cycle, f) => ({
    ROWID: String(80000 + ++seq),
    emp_id: key,
    appraisal_cycle_name: cycle,
    ...f,
  });
  T.Payroll_Data.push(
    // business-ID keyed lookup value is irrelevant here: emp_id is the
    // Employee_Master ROWID, like the lookup column in production.
    pay(rowOf("E1"), c25, { base_pay: 1000000, hike_amount: 100000, performance_bonus: 50000 }),
    pay(rowOf("E2"), c25, { base_pay: 500000 }),
    pay(rowOf("E1"), cMid, { base_pay: 9999999 }), // Mid-Year: not a source
    pay(rowOf("E9"), c25, { base_pay: 5000000 }), // not on the selected sheet
  );
  return { c25, c26, cMid };
}

let pass = 0;
let fail = 0;
async function t(name, fn) {
  try {
    await fn();
    pass++;
    console.log("PASS", name);
  } catch (e) {
    fail++;
    console.log("FAIL", name, "\n   ", e.message);
  }
}

// E1 1,150,000 (payroll) + E2 500,000 (payroll keyed by Employee_Master ROWID)
// + E3 300,000 (sheet value, no payroll). E4 is Not Eligible, E9 is on another cycle.
const EXPECTED = 1150000 + 500000 + 300000;

(async () => {
  await t("Org Budget Base = sum of Previous Total Rewards of eligible employees on the selected cycle's sheet", async () => {
    const store = dataset();
    populate(store);
    runQuery.log.length = 0;
    const r = await get(load(store));
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.strictEqual(r.json.master[0].org_budget_base, EXPECTED);
    const roster = r.json.employeeRoster.filter(
      (e) =>
        e.in_appraisal_sheet &&
        String(e.status).toLowerCase() === "active" &&
        String(e.eligible_status).toLowerCase() === "eligible",
    );
    assert.deepStrictEqual(roster.map((e) => e.emp_id).sort(), ["E1", "E2", "E3"]);
    assert.strictEqual(
      roster.reduce((s, e) => s + e.previous_appraisal_total_ctc_with_rewards, 0),
      r.json.master[0].org_budget_base,
      "Org Budget Base must equal the roster's Previous Total Rewards sum",
    );
  });

  await t("Appraisal_Sheet is queried by cycle - never read in full", async () => {
    const store = dataset();
    const { c26 } = populate(store);
    runQuery.log.length = 0;
    const r = await get(load(store));
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    const sheetQueries = runQuery.log.filter((q) => /FROM Appraisal_Sheet/i.test(q));
    assert.ok(sheetQueries.length >= 1);
    sheetQueries.forEach((q) =>
      assert.ok(
        new RegExp("appraisal_cycle_id IN \\(" + c26 + "\\)").test(q),
        "unfiltered Appraisal_Sheet read: " + q,
      ),
    );
  });

  await t("Payroll_Data is fetched only for the sheet's employees and relevant cycles", async () => {
    const store = dataset();
    const { c25, c26, cMid } = populate(store);
    runQuery.log.length = 0;
    await get(load(store));
    const payrollQueries = runQuery.log.filter((q) => /FROM Payroll_Data/i.test(q));
    assert.ok(payrollQueries.length >= 1);
    const e9 = store.tables.Employee_Master.find((r) => r.emp_id === "E9").ROWID;
    payrollQueries.forEach((q) => {
      assert.ok(!q.includes(e9), "E9 is not on the selected sheet: " + q);
      assert.ok(q.includes("appraisal_cycle_name IN ("), q);
      assert.ok(q.includes(c25) && q.includes(c26), q);
      assert.ok(!new RegExp("[(,]" + cMid + "[,)]").test(q), "Mid-Year cycle must not be queried: " + q);
    });
  });

  await t("Eligibility_List is read for the selected cycle only", async () => {
    const store = dataset();
    const { c26 } = populate(store);
    runQuery.log.length = 0;
    await get(load(store));
    const q = runQuery.log.filter((x) => /FROM Eligibility_List/i.test(x));
    assert.ok(q.length >= 1);
    q.forEach((x) => assert.ok(x.includes("appraisal_cycle_id IN (" + c26 + ")"), x));
  });

  await t("scoped read gives exactly the same budget as the full-table fallback", async () => {
    const scoped = dataset();
    populate(scoped);
    const a = await get(load(scoped));

    const full = makeStore(
      Object.fromEntries(
        Object.entries(dataset().tables).map(([k, v]) => [k, v.map(({ ROWID, ...x }) => x)]),
      ),
      null, // no schema -> unscoped fallback
    );
    populate(full);
    const b = await get(load(full));
    assert.strictEqual(a.status, 200);
    assert.strictEqual(b.status, 200);
    assert.strictEqual(a.json.master[0].org_budget_base, b.json.master[0].org_budget_base);
    assert.strictEqual(a.json.master[0].org_budget_base, EXPECTED);
    assert.deepStrictEqual(
      a.json.employeeRoster.map((e) => [e.emp_id, e.previous_appraisal_total_ctc_with_rewards]),
      b.json.employeeRoster.map((e) => [e.emp_id, e.previous_appraisal_total_ctc_with_rewards]),
    );
  });

  await t("Exceptional requests never read the Annual Appraisal_Sheet / payroll / eligibility", async () => {
    const store = dataset();
    populate(store);
    runQuery.log.length = 0;
    const r = await get(load(store), "?cycleType=Exceptional");
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    assert.ok(!runQuery.log.some((q) => /FROM (Appraisal_Sheet|Payroll_Data|Eligibility_List)/i.test(q)));
  });

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();