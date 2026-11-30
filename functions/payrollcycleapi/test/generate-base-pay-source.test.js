/* Generate Appraisal Sheet sets Current Annual Base Pay to the New Base Pay of
   the employee's most recently finalized earlier cycle, whatever its type.
   Regression: India - Annual 2029 ignored an Exceptional 2027 raise (archived
   after Annual 2027) for employees with no 2028 cycle, because only last
   year's Exceptional cycle was considered.
   Run: node test/generate-base-pay-source.test.js */
'use strict';

const assert = require('assert');
const Module = require('module');
const path = require('path');

const T = {
  sheet: '74008000000039094', master: '74008000000035727', payroll: '74008000000035326',
  cycles: '74008000000034190', audit: '74008000000034940', feedback: '74008000000022041',
  elig: '74008000000057046', delegation: '74008000000036124',
};

const CYCLE = 'C29';
let DB;
let seq;
function seed() {
  seq = 0;
  const ids = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'];
  const master = ids.map((id, i) => ({
    ROWID: 'M' + (i + 1), emp_id: id, emp_name: 'Employee ' + id, emp_status: 'Active',
    designation: 'Software Engineer', location: 'India', director: 'E1', appraiser_tech_ed: 'E1',
  }));
  const cycle = (ROWID, cycle_name, changed_at, extra = {}) => ({
    ROWID, cycle_name, status: 'Closed', archived: true, location: 'India', changed_at, ...extra,
  });
  DB = {
    [T.cycles]: [
      cycle('A25', 'India - Annual 2025', '2026-12-15 10:00:00', { effective_date: '2025-04-01' }), // imported later
      cycle('NJ27', 'India - New Joiner 2027', '2026-11-24 16:57:50', { effective_date: '2027-04-01' }),
      cycle('A27', 'India - Annual 2027', '2026-11-27 11:37:10', { effective_date: '2027-04-01' }),
      cycle('X27', 'India - Exceptional 2027', '2026-11-27 16:28:28', { effective_date: '2026-04-01' }),
      cycle('A28', 'India - Annual 2028', '2026-11-30 11:50:06', { effective_date: '2027-04-01' }),
      cycle('X28', 'India - Exceptional 2028', '2026-11-30 11:57:43', { effective_date: '2028-04-01' }),
      { ROWID: CYCLE, cycle_name: 'India - Annual 2029', status: 'Active', archived: false, location: 'India', start_date: '2029-04-01', effective_date: '2030-04-01' },
    ],
    Designations: [{ ROWID: 'DS1', cycle_id: CYCLE, name: 'Software Engineer', next_type: 'F', status: 'Active' }],
    [T.master]: master,
    [T.elig]: master.map((m, i) => ({ ROWID: 'EL' + i, appraisal_cycle_id: CYCLE, employee_master_id: m.ROWID, emp_id: m.emp_id, eligibility_status: 'Eligible', eligibility_source: 'Manual' })),
    [T.payroll]: [],
    [T.feedback]: master.map((m, i) => ({ ROWID: 'F' + i, emp_ID: m.ROWID, appraisal_cycle_name: CYCLE, manager_feedback: 'Good', manager_rating: 4 })),
    [T.delegation]: master.map((m, i) => ({ ROWID: 'D' + i, cycle_id: CYCLE, emp_id: m.ROWID, comp_manager: 'E1', appraiser_tech_ed: 'E1' })),
    [T.sheet]: [],
    [T.audit]: [],
  };
  const pay = (emp, cycleId, current, next) =>
    DB[T.payroll].push({ ROWID: 'P' + (DB[T.payroll].length + 1), emp_id: master.find((m) => m.emp_id === emp).ROWID, appraisal_cycle_name: cycleId, current_annual_base_pay: current, new_base_pay: next });
  // E1: Annual 2027 then an Exceptional 2027 raise, no 2028 cycle (the live bug).
  pay('E1', 'A27', 417500, 605400); pay('E1', 'X27', 605400, 730700);
  // E2: Annual 2028 then Exceptional 2028.
  pay('E2', 'A28', 623600, 873000); pay('E2', 'X28', 873000, 881000);
  // E3: Annual 2028 only.
  pay('E3', 'A28', 590200, 826300);
  // E4: an older Exceptional 2027 raise, then Annual 2028.
  pay('E4', 'X27', 526400, 684300); pay('E4', 'A28', 684300, 958000);
  // E5: only a New Joiner 2027 cycle.
  pay('E5', 'NJ27', 448000, 448000);
  // E6: Annual 2028, plus an old Annual 2025 imported later (newer changed_at).
  pay('E6', 'A25', 100000, 120000); pay('E6', 'A28', 700000, 812000);
  // E7: the newest cycle has no usable New Base Pay, so the next one is used.
  pay('E7', 'A28', 500000, 600000); pay('E7', 'X28', 600000, 0);
}

function table(tid) {
  if (!DB[tid]) DB[tid] = [];
  const rows = DB[tid];
  const add = (r) => { const x = { ...r, ROWID: String(r.ROWID || 'R' + (++seq)) }; rows.push(x); return { ...x }; };
  const upd = (u) => { const r = rows.find((x) => x.ROWID === String(u.ROWID)); Object.assign(r, u); return { ...r }; };
  return {
    getAllColumns: async () => (tid === T.sheet
      ? ['emp_id', 'name', 'designation', 'department', 'emp_master_row_id', 'cycle_id', 'status', 'eligible_status',
          'comp_manager', 'appraiser_tech_ed', 'manager_rating', 'current_annual_base_pay']
      : []).map((c) => ({ column_name: c })),
    getPagedRows: async (o = {}) => {
      const start = Number(o.nextToken || 0);
      const size = o.maxRows || 200;
      const more = start + size < rows.length;
      return { data: rows.slice(start, start + size).map((r) => ({ ...r })), more_records: more, next_token: more ? String(start + size) : null };
    },
    insertRows: async (list) => list.map(add),
    updateRows: async (list) => list.map(upd),
    insertRow: async (r) => add(r),
    updateRow: async (u) => upd(u),
    deleteRows: async (ids) => { ids.forEach((x) => { const i = rows.findIndex((r) => r.ROWID === String(x)); if (i >= 0) rows.splice(i, 1); }); return true; },
  };
}

function load() {
  const dir = path.resolve(__dirname, '..');
  Object.keys(require.cache).forEach((k) => { if (k.startsWith(dir) && !k.includes('node_modules')) delete require.cache[k]; });
  class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const accessStub = {
    HttpError,
    check: async () => ({ enforced: true, role: 'hr', scope: { all: true }, user: { email: 'hr@x.com', name: 'HR' } }),
    isEnforced: () => true,
    guard: (x, fn) => fn(),
    requireScreen: () => {},
    bumpVersion: async () => {},
  };
  const catalystStub = {
    initialize: () => ({
      datastore: () => ({ table }),
      userManagement: () => ({ getCurrentUser: async () => ({ user_id: '1', email_id: 'hr@x.com', first_name: 'HR', role_details: { role_name: 'HR' } }) }),
    }),
  };
  const orig = Module._load;
  Module._load = function (req, parent, ...rest) {
    if (req === 'zcatalyst-sdk-node') return catalystStub;
    if (req === './accessCore') return accessStub;
    return orig.call(this, req, parent, ...rest);
  };
  try { return require('../index.js'); } finally { Module._load = orig; }
}

function generate(cycleId = CYCLE) {
  const api = load();
  return new Promise((resolve, reject) => {
    const req = { method: 'POST', url: '/?resource=generate-sheet', body: { cycleId }, headers: {}, on() {} };
    const res = { status: 0, setHeader() {}, writeHead(s) { this.status = s; }, end(text) { resolve({ status: this.status, json: JSON.parse(text) }); } };
    api(req, res).catch(reject);
  });
}
const baseOf = (empId) => DB[T.sheet].find((r) => r.emp_id === empId && r.cycle_id === CYCLE)?.current_annual_base_pay;

let pass = 0, fail = 0;
async function t(name, fn) { try { seed(); await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n   ', String(e.stack).split('\n').slice(0, 3).join(' | ')); } }

(async () => {
  console.warn = () => {};
  console.log = ((orig) => (...a) => { if (typeof a[0] === 'string' && /^(PASS|FAIL|\d+ passed)/.test(a[0])) orig(...a); })(console.log);
  console.error = () => {};

  let result;
  await t('generate succeeds', async () => {
    result = await generate();
    assert.strictEqual(result.status, 200, JSON.stringify(result.json).slice(0, 400));
  });

  const cases = [
    ['an Exceptional raise two years back, after that year\'s Annual, is used (no cycle last year)', 'E1', 730700],
    ['last year\'s Exceptional after last year\'s Annual is used', 'E2', 881000],
    ['last year\'s Annual is used', 'E3', 826300],
    ['a newer-year Annual beats an older Exceptional', 'E4', 958000],
    ['a New Joiner cycle is used when it is the only earlier cycle', 'E5', 448000],
    ['an old cycle imported later does not count as the newest', 'E6', 812000],
    ['a newest cycle with no usable New Base Pay falls back to the next one', 'E7', 600000],
  ];
  for (const [name, emp, expected] of cases) {
    await t(name, async () => {
      const r = await generate();
      assert.strictEqual(r.status, 200, JSON.stringify(r.json).slice(0, 400));
      assert.strictEqual(Number(baseOf(emp)), expected);
    });
  }

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
