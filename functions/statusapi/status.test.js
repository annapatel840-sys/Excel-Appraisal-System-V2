// Run with:  node --test functions/statusapi/test/status.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const calls = [];
const app = {
  zcql: () => ({ executeZCQLQuery: async () => [{ Exceptional_Statuses: { ROWID: "74008000000666001", step_name: "Draft", can_edit: "true" } }] }),
  datastore: () => ({ table: () => ({
    updateRows: async (rows) => { calls.push(["update", rows]); return rows; },
    insertRows: async (rows) => { calls.push(["insert", rows]); return rows.map((r) => ({ ...r, ROWID: "74008000000666002" })); },
  }) }),
};
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name === "zcatalyst-sdk-node") return { initialize: () => app };
  if (name === "./accessCore") return { check: async () => ({}), guard: () => {}, requireScreen: () => {} };
  return load.call(this, name, ...rest);
};
const api = require("../index.js");
const run = async (method, body) => {
  let out;
  await api({ method, url: "/", body }, { writeHead() {}, end: (v) => (out = JSON.parse(v)) });
  return out;
};

test("reads rows with their ROWID", async () => {
  const { data } = await run("GET");
  assert.equal(data[0].ROWID, "74008000000666001");
  assert.equal(data[0].can_edit, true);
});

test("updates by ROWID and inserts the rest", async () => {
  const out = await run("POST", { steps: [{ ROWID: "74008000000666001", step_name: "Draft" }, { step_name: "On hold" }] });
  assert.deepEqual(calls.map((c) => c[0]), ["update", "insert"]);
  assert.equal(calls[0][1][0].ROWID, "74008000000666001");
  assert.deepEqual(out.ids, { "On hold": "74008000000666002" });
});
