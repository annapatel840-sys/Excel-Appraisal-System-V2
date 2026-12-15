"use strict";
/* statusapi - Configuration > Statuses, table Exceptional_Statuses.
   GET             -> { success, data:[rows] }        one ZCQL read
   GET ?view=ping  -> health check, no login or database work
   POST {steps}    -> a step with ROWID is updated, without it is inserted
                      (one bulk call each, no read first); returns { ids:{step_name:ROWID} }
   POST {remove}   -> deletes that ROWID. Inactive = is_active:false. ROWIDs stay strings (too big for a JS number).

   Approval Matrix (table Approval_Matrix: process, trigger_name, matrix_data, updated_by; one row per approval level):
   GET ?view=matrix                 -> { success, data:[levels in order] } for the Tech-ED trigger (the default)
   GET ?view=matrix&trigger=<name>  -> the levels of that trigger; trigger=all returns every trigger's levels
   POST {trigger, levels}           -> makes that trigger's rows match this ordered list (insert / update / delete);
                                       returns { rowIds } in the same order. trigger defaults to Tech-ED. */
const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");
const { guarded } = require("./guard");
const { PROCESS, cleanTrigger, sameTrigger, encodeLevel, levelsFromRows } = require("./matrixCodec");

const TABLE = "Exceptional_Statuses";
const MATRIX_TABLE = "Approval_Matrix";
const TEXT = { step_name: 50, description: 255, shown_as: 50, colour: 7, budget_bucket: 20 };

const send = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve, reject) => {
  if (req.body && typeof req.body === "object") return resolve(req.body);
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch (e) { reject(e); } });
  req.on("error", reject);
});
const isTrue = (v) => v === true || v === "true";

module.exports = async (req, res) => {
  if (req.method === "GET" && String(req.url).includes("view=ping")) return send(res, 200, { success: true });
  if (req.method !== "GET" && req.method !== "POST") return send(res, 405, { success: false, message: "Method not allowed." });
  try {
    const userApp = catalyst.initialize(req);
    const adminApp = catalyst.initialize(req, { scope: "admin" });
    const a = await access.check(userApp, adminApp);
    // Reading the approval route is allowed for anyone who works on appraisals (the Tech-ED sees it
    // in the Send for approval pop-up); everything else on this API stays HR Operations only.
    const matrixRead = req.method === "GET" && String(req.url).includes("view=matrix");
    access.guard(a, () => {
      if (!matrixRead) return access.requireScreen(a, "employeeMaster", req.method === "GET" ? "view" : "edit");
      for (const key of ["employeeMaster", "appraisalSheet", "detailScreen"]) {
        try { return access.requireScreen(a, key, "view"); } catch (err) { if (key === "detailScreen") throw err; }
      }
    });
    if (req.method === "POST") {
      const { steps, remove, levels, trigger: postTrigger } = await readBody(req);
      if (Array.isArray(levels)) {
        // Approval Matrix page: the full, ordered list of levels. The table is made to match it:
        // levels with a rowId are updated (only if changed), new ones inserted, missing ones deleted.
        if (levels.length > 20) return send(res, 400, { success: false, message: "Too many approval levels (20 at most)." });
        const trigger = cleanTrigger(postTrigger);
        const wanted = levels.map((level, i) => ({ rowId: /^\d+$/.test(String(level.rowId || "")) ? String(level.rowId) : "", data: encodeLevel(level, i + 1) }));
        const store = adminApp.datastore().table(MATRIX_TABLE);
        const existing = (await guarded(() => store.getAllRows(), `Reading ${MATRIX_TABLE}`)).filter((r) => r.process === PROCESS && sameTrigger(r.trigger_name, trigger));
        const byId = new Map(existing.map((r) => [String(r.ROWID), r]));
        const by = String(a?.user?.email || "").slice(0, 100);
        const updates = wanted
          .filter((w) => w.rowId && byId.has(w.rowId) && byId.get(w.rowId).matrix_data !== w.data)
          .map((w) => ({ ROWID: w.rowId, process: PROCESS, trigger_name: trigger, matrix_data: w.data, updated_by: by }));
        const fresh = wanted.filter((w) => !w.rowId || !byId.has(w.rowId));
        const keep = new Set(wanted.filter((w) => w.rowId && byId.has(w.rowId)).map((w) => w.rowId));
        if (updates.length) await guarded(() => store.updateRows(updates), `Updating ${MATRIX_TABLE}`);
        const added = fresh.length
          ? await guarded(() => store.insertRows(fresh.map((w) => ({ process: PROCESS, trigger_name: trigger, matrix_data: w.data, updated_by: by }))), `Adding to ${MATRIX_TABLE}`)
          : [];
        fresh.forEach((w, i) => { w.rowId = String(added[i]?.ROWID || ""); });
        for (const r of existing) {
          if (!keep.has(String(r.ROWID))) await guarded(() => store.deleteRow(String(r.ROWID)), `Deleting from ${MATRIX_TABLE}`);
        }
        return send(res, 200, { success: true, rowIds: wanted.map((w) => w.rowId) });
      }
      if (remove !== undefined) {
        if (!/^\d+$/.test(String(remove))) return send(res, 400, { success: false, message: "Invalid ROWID." });
        await guarded(() => adminApp.datastore().table(TABLE).deleteRow(String(remove)), `Deleting from ${TABLE}`);
        return send(res, 200, { success: true });
      }
      if (!Array.isArray(steps) || !steps.length || steps.length > 50) return send(res, 400, { success: false, message: "No steps to save." });
      const inserts = [];
      const updates = [];
      for (const s of steps) {
        const row = {};
        for (const [k, max] of Object.entries(TEXT)) row[k] = String(s[k] ?? "").trim().slice(0, max);
        if (!row.step_name) return send(res, 400, { success: false, message: "Step name is required." });
        row.can_edit = isTrue(s.can_edit);
        row.is_system = isTrue(s.is_system);
        row.is_active = s.is_active === undefined || isTrue(s.is_active);
        row.sort_order = Number(s.sort_order) || 0;
        row.updated_by = String(a?.user?.email || "").slice(0, 100);
        if (/^\d+$/.test(String(s.ROWID || ""))) updates.push({ ...row, ROWID: String(s.ROWID) });
        else inserts.push(row);
      }
      const table = adminApp.datastore().table(TABLE);
      if (updates.length) await guarded(() => table.updateRows(updates), `Updating ${TABLE}`);
      const added = inserts.length ? await guarded(() => table.insertRows(inserts), `Adding to ${TABLE}`) : [];
      return send(res, 200, { success: true, ids: Object.fromEntries(added.map((r) => [r.step_name, String(r.ROWID)])) });
    }
    if (String(req.url).includes("view=matrix")) {
      const rows = await guarded(() => adminApp.datastore().table(MATRIX_TABLE).getAllRows(), `Reading ${MATRIX_TABLE}`);
      const asked = new URL(String(req.url), "http://local").searchParams.get("trigger");
      return send(res, 200, { success: true, data: levelsFromRows(rows, asked ? cleanTrigger(asked) : undefined) });
    }
    const found = await guarded(() => adminApp.zcql().executeZCQLQuery(`SELECT * FROM ${TABLE} LIMIT 0, 300`), `Reading ${TABLE}`);
    const data = found
      .map((item) => item[TABLE] || item)
      .map((r) => ({ ...r, can_edit: isTrue(r.can_edit), is_system: isTrue(r.is_system), is_active: isTrue(r.is_active) }))
      .sort((x, y) => Number(x.sort_order) - Number(y.sort_order));
    return send(res, 200, { success: true, data });
  } catch (error) {
    console.error("statusapi:", error);
    return send(res, error.statusCode || error.status || 500, { success: false, message: error.message || "Request failed." });
  }
};