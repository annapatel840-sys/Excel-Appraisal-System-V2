/* Dashboard settings tests (payrollcycleapi, resource=dashsettings).
   In-memory Data Store. Run: node test/dashsettings.test.js */
'use strict';

const assert = require('assert');
const Module = require('module');
const path = require('path');

const NOTES_TABLE = '74008000000495355';
const MASTER_TABLE = '74008000000035727';

function makeStore() {
  let seq = 5000;
  const tables = {};
  const table = (id) => {
    if (tables[id]) return tables[id];
    const rows = [];
    tables[id] = {
      rows,
      getAllColumns: async () => [],
      getPagedRows: async () => ({ data: rows.map((r) => ({ ...r })), more_records: false }),
      insertRow: async (row) => { const r = { ...row, ROWID: String(++seq) }; rows.push(r); return { ...r }; },
      updateRow: async (row) => { const r = rows.find((x) => x.ROWID === String(row.ROWID)); Object.assign(r, row); return { ...r }; },
      deleteRow: async (rid) => { const i = rows.findIndex((x) => x.ROWID === String(rid)); rows.splice(i, 1); return true; },
    };
    return tables[id];
  };
  return { tables, table };
}

function load(store, user) {
  const dir = path.resolve(__dirname, '..');
  Object.keys(require.cache).forEach((k) => { if (k.startsWith(dir) && !k.includes('node_modules')) delete require.cache[k]; });
  const catalystStub = {
    initialize: () => ({
      datastore: () => ({ table: (id) => store.table(id) }),
      userManagement: () => ({ getCurrentUser: async () => user }),
    }),
  };
  class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const accessStub = {
    HttpError,
    check: async () => ({ dryRun: true, enforced: false }),
    isEnforced: () => false,
    guard: (a, fn) => fn(),
    requireScreen: () => {},
    requireEditFields: () => {},
    bumpVersion: async () => {},
  };
  const orig = Module._load;
  Module._load = function (req, parent, ...rest) {
    if (req === 'zcatalyst-sdk-node') return catalystStub;
    if (req === './accessCore') return accessStub;
    return orig.call(this, req, parent, ...rest);
  };
  try { return require('../index.js'); } finally { Module._load = orig; }
}

function call(api, method, query, body) {
  const qs = new URLSearchParams({ resource: 'dashsettings', ...(query || {}) }).toString();
  return new Promise((resolve, reject) => {
    const req = { method, url: '/?' + qs, body: body || (method === 'POST' ? {} : undefined), on() {} };
    const res = { status: 0, writeHead(s) { this.status = s; }, end(text) { resolve({ status: this.status, json: JSON.parse(text) }); } };
    api(req, res).catch(reject);
  });
}

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n   ', e.message); }
}

const techEd = { user_id: '9', first_name: 'Ashok', last_name: 'Kumar', email_id: 'ashok@x.com', role_details: { role_name: 'Tech-ED' } };
const hr = { user_id: '1', first_name: 'Hr', last_name: 'User', email_id: 'hr@x.com', role_details: { role_name: 'HR' } };

function seedMaster(store) {
  store.table(MASTER_TABLE).rows.push(
    { ROWID: '1', emp_id: 'EMP0051', email_id: 'ashok@x.com', emp_status: 'Active' },
    { ROWID: '2', emp_id: 'EMP0001', email_id: 'hr@x.com', emp_status: 'Active' },
  );
}

(async () => {
  const store = makeStore();
  const rowsOf = () => store.table(NOTES_TABLE).rows;
  const apiA = load(store, hr);
  const big = JSON.stringify({ a: 'x'.repeat(9500) });

  await t('a saved setting is read back by the same login', async () => {
    let r = await call(apiA, 'POST', {}, { action: 'save', location: 'India', name: 'checks:hr', value: '{"hi":120}' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
    r = await call(apiA, 'GET', { location: 'india' });
    assert.deepStrictEqual(r.json.data.settings, { 'checks:hr': '{"hi":120}' });
  });

  await t('saving again replaces, never piles up rows', async () => {
    await call(apiA, 'POST', {}, { action: 'save', location: 'India', name: 'checks:hr', value: '{"hi":130}' });
    assert.strictEqual(rowsOf().length, 1);
    const r = await call(apiA, 'GET', { location: 'India' });
    assert.strictEqual(r.json.data.settings['checks:hr'], '{"hi":130}');
  });

  await t('a large setting is cut into pieces and joined back', async () => {
    await call(apiA, 'POST', {}, { action: 'save', location: 'India', name: 'guidance', value: big });
    assert.strictEqual(rowsOf().filter((x) => x.Batch_ID === 'guidance').length, 3);
    const r = await call(apiA, 'GET', { location: 'India' });
    assert.strictEqual(r.json.data.settings.guidance, big);
    await call(apiA, 'POST', {}, { action: 'save', location: 'India', name: 'guidance', value: '{}' });
    assert.strictEqual(rowsOf().filter((x) => x.Batch_ID === 'guidance').length, 1);
  });

  await t('settings are per location', async () => {
    const r = await call(apiA, 'GET', { location: 'UK' });
    assert.deepStrictEqual(r.json.data.settings, {});
  });

  await t('the same login on another browser sees the saved settings; another login does not', async () => {
    const same = load(store, hr);
    const r1 = await call(same, 'GET', { location: 'India' });
    assert.strictEqual(r1.json.data.settings['checks:hr'], '{"hi":130}');
    const other = load(store, { ...hr, user_id: '2', email_id: 'other@x.com' });
    const r2 = await call(other, 'GET', { location: 'India' });
    assert.deepStrictEqual(r2.json.data.settings, {});
  });

  await t('a Tech-Ed login can save its own dashboard settings', async () => {
    const api = load(store, techEd);
    const r = await call(api, 'POST', {}, { action: 'save', location: 'India', name: 'checks:ted', value: '{"a":1}' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.json));
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();