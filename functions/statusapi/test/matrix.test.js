// Run with:  node --test functions/statusapi/test/matrix.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

let rows = [];
const log = [];
const table = {
  getAllRows: async () => rows.map((r) => ({ ...r })),
  insertRows: async (list) => list.map((r, i) => { const row = { ...r, ROWID: String(900 + rows.length + i) }; rows.push(row); log.push("insert"); return row; }),
  updateRows: async (list) => { list.forEach((u) => Object.assign(rows.find((r) => r.ROWID === u.ROWID), u)); log.push("update"); return list; },
  deleteRow: async (id) => { rows = rows.filter((r) => r.ROWID !== id); log.push("delete"); },
};
const app = { datastore: () => ({ table: (name) => { assert.equal(name, "Approval_Matrix"); return table; } }) };
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name === "zcatalyst-sdk-node") return { initialize: () => app };
  if (name === "./accessCore") return { check: async () => ({ user: { email: "hr@x.com" } }), guard: () => {}, requireScreen: () => {} };
  return load.call(this, name, ...rest);
};
const api = require("../index.js");
const run = async (method, url, body) => {
  let out, code;
  await api({ method, url, body }, { writeHead: (c) => (code = c), end: (v) => (out = JSON.parse(v)) });
  return { code, ...out };
};
const level = (o = {}) => ({ label: "HR", who: "role", role: "HR Partner", emails: ["a@x.com"], th: false, acts: { approve: true, reject: true, back: true }, ...o });

test("add: inserts one row per level with its order", async () => {
  const r = await run("POST", "/", { levels: [level(), level({ label: "Finance", th: true, type: "amt", val: 300000, emails: ["f@x.com"] })] });
  assert.equal(r.success, true);
  assert.equal(r.rowIds.length, 2);
  assert.deepEqual(rows.map((x) => JSON.parse(x.matrix_data).s), [1, 2]);
  assert.equal(rows[0].process, "Counter Offer");
  assert.equal(rows[0].updated_by, "hr@x.com");
});

test("read: levels come back in order with the page's field names", async () => {
  const r = await run("GET", "/?view=matrix");
  assert.deepEqual(r.data.map((l) => l.label), ["HR", "Finance"]);
  assert.equal(r.data[1].th, true);
  assert.equal(r.data[1].val, 300000);
  assert.deepEqual(r.data[0].acts, { approve: true, reject: true, back: true, remove: false });
});

test("edit + reorder: only changed rows are updated", async () => {
  const [a, b] = (await run("GET", "/?view=matrix")).data;
  log.length = 0;
  await run("POST", "/", { levels: [{ ...b, rowId: b.rowId }, { ...a, rowId: a.rowId, label: "HR Lead" }] });
  assert.deepEqual(log, ["update"]);
  const again = (await run("GET", "/?view=matrix")).data;
  assert.deepEqual(again.map((l) => l.label), ["Finance", "HR Lead"]);
});

test("delete: a level missing from the list is removed from the table", async () => {
  const [a] = (await run("GET", "/?view=matrix")).data;
  log.length = 0;
  await run("POST", "/", { levels: [a] });
  assert.ok(log.includes("delete"));
  assert.equal(rows.length, 1);
});

test("rejects a level with no approver email, and one too long for the column", async () => {
  const noEmail = await run("POST", "/", { levels: [level({ emails: [] })] });
  assert.equal(noEmail.code, 400);
  assert.match(noEmail.message, /no approver email/);
  const long = await run("POST", "/", { levels: [level({ emails: Array.from({ length: 12 }, (_, i) => `person${i}@company.com`) })] });
  assert.equal(long.code, 400);
  assert.match(long.message, /matrix_data column/);
  assert.equal(rows.length, 1);
});

test("trigger: a second trigger has its own rows and never touches Tech-ED's", async () => {
  rows = [];
  await run("POST", "/", { levels: [level()] }); // no trigger -> Tech-ED
  await run("POST", "/", { trigger: "Location HR", levels: [level({ label: "Finance", emails: ["f@x.com"] })] });
  assert.deepEqual(rows.map((r) => r.trigger_name), ["Tech-ED", "Location HR"]);
  assert.deepEqual((await run("GET", "/?view=matrix")).data.map((l) => l.label), ["HR"]); // default read = Tech-ED
  assert.deepEqual((await run("GET", "/?view=matrix&trigger=Location%20HR")).data.map((l) => l.label), ["Finance"]);
  const all = (await run("GET", "/?view=matrix&trigger=all")).data;
  assert.deepEqual(all.map((l) => l.trigger), ["Location HR", "Tech-ED"]);
  // saving Tech-ED again leaves the other trigger alone
  const [t] = (await run("GET", "/?view=matrix")).data;
  await run("POST", "/", { trigger: "Tech-ED", levels: [t, level({ label: "HR Head", emails: ["h@x.com"] })] });
  assert.equal((await run("GET", "/?view=matrix&trigger=Location%20HR")).data.length, 1);
  // removing a trigger = saving it with no levels
  await run("POST", "/", { trigger: "Location HR", levels: [] });
  assert.deepEqual(rows.map((r) => r.trigger_name), ["Tech-ED", "Tech-ED"]);
});

test("trigger: rows saved before the column existed count as Tech-ED", async () => {
  rows = [{ ROWID: "1", process: "Counter Offer", matrix_data: JSON.stringify({ s: 1, l: "Old", w: "r", r: "HR", e: ["o@x.com"], a: "arb" }) }];
  assert.deepEqual((await run("GET", "/?view=matrix")).data.map((l) => l.label), ["Old"]);
  assert.equal((await run("GET", "/?view=matrix&trigger=Other")).data.length, 0);
});