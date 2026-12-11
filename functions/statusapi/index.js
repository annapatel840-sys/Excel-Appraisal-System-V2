"use strict";
/* statusapi - Configuration > Statuses, table Exceptional_Statuses.
   GET             -> { success, data:[rows] }        one ZCQL read
   GET ?view=ping  -> health check, no login or database work
   POST {steps}    -> a step with ROWID is updated, without it is inserted
                      (one bulk call each, no read first); returns { ids:{step_name:ROWID} }
   POST {remove}   -> deletes that ROWID. Inactive = is_active:false. ROWIDs stay strings (too big for a JS number). */
const catalyst = require("zcatalyst-sdk-node");
const access = require("./accessCore");
const { guarded } = require("./guard");

const TABLE = "Exceptional_Statuses";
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
    access.guard(a, () => access.requireScreen(a, "employeeMaster", req.method === "GET" ? "view" : "edit"));
    if (req.method === "POST") {
      const { steps, remove, matrix } = await readBody(req);
      if (Array.isArray(matrix)) {
        const store = adminApp.datastore().table("Approval_Matrix");
        const old = (await store.getAllRows()).find((r) => r.process === "Counter Offer");
        const row = { process: "Counter Offer", matrix_data: JSON.stringify(matrix), updated_by: String(a?.user?.email || "") };
        await guarded(() => (old ? store.updateRow({ ...row, ROWID: old.ROWID }) : store.insertRow(row)), "Saving Approval_Matrix");
        return send(res, 200, { success: true });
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