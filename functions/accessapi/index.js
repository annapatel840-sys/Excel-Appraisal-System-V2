/* =====================================================================
   accessapi — Catalyst Advanced I/O function (Node.js) for the Access screen
   (HR Operations → Access). Spec: docs/ACCESS_SPEC.md.

   All access rules live in accessCore.js (copy that file into the other functions).
   Endpoints (JSON; the user always comes from the Catalyst session; every response has `enforced`):
     GET  /version              tiny check — the page downloads data only when this changes
     GET  /me                   what the signed-in user may do (every screen calls this)
     GET  /admin/state          HR: everything the Access screen shows
     POST /apply                HR: pending changes + reason, all or nothing; raises the version
     POST /catalog              HR: add / rename / deactivate screens, actions, fields
     POST /seed                 HR / App Administrator: first run
     GET  /cycles               HR: appraisal cycles + active cycle id
     GET  /delegation?cycle=    HR: Delegation rows of a cycle
     POST /delegation/fill      HR: { cycleId, replace } fill Delegation from the hierarchy
   HR-only endpoints are enforced regardless of ACCESS_ENFORCE (nothing legacy to preserve).
   ===================================================================== */
"use strict";

const express = require("express");
const catalyst = require("zcatalyst-sdk-node");
const A = require("./accessCore");
const {
  T,
  HttpError,
  nowDT,
  today,
  q,
  bool,
  norm,
  ID_RE,
  DATE_RE,
  selectAll,
  SETTINGS,
} = A;

const app = express();
app.use(express.json({ limit: "1mb" }));

const BATCH = 200; // Data Store insertRows / deleteRows limit

const DELEGATION_DATA_TABLE_ID = "74008000000036124";
const APPRAISAL_SHEET_TABLE_ID = "74008000000039094";
const AUDIT_TABLE_ID = "74008000000034940"; // Appraisal_Audit
const AUDIT_TABLE_NAME = "Appraisal_Audit";
// Every Delegation change (Comp. Manager / Appraiser Tech-ED) is appended to
// Appraisal_Audit with this source so the Team Changes screen can list it.
// batch_id = "delegation:<cycleId>:<timestamp>".
const TEAM_CHANGE_SOURCE = "Delegation";
const TEAM_CHANGE_FIELDS = {
  comp_manager: "Comp. Manager",
  appraiser_tech_ed: "Appraiser Tech-ED",
};

// Append team-change rows. Never throws: the assignment itself is already
// saved, and a failed log write must not turn a good save into an error.
async function recordTeamChanges(ap, rows) {
  const list = (rows || []).filter(
    (r) =>
      r &&
      r.emp_id &&
      r.field_name &&
      String(r.old_value || "") !== String(r.new_value || ""),
  );
  if (!list.length) return 0;
  try {
    const table = ap.admin.datastore().table(AUDIT_TABLE_ID);
    const payload = list.map((r) => ({
      emp_id: String(r.emp_id).slice(0, 100),
      employee_name: String(r.employee_name || "").slice(0, 200),
      field_name: r.field_name,
      old_value: String(r.old_value || "").slice(0, 250),
      new_value: String(r.new_value || "").slice(0, 250),
      changed_by: String(r.changed_by || "").slice(0, 200),
      changed_at: r.changed_at || nowDT(),
      source: TEAM_CHANGE_SOURCE,
      batch_id: String(r.batch_id || "").slice(0, 100),
      appraisal_year: String(r.appraisal_year || "").slice(0, 100),
    }));
    for (let i = 0; i < payload.length; i += BATCH) {
      await A.whenNotBusy(() => table.insertRows(payload.slice(i, i + BATCH)));
    }
    return payload.length;
  } catch (error) {
    console.error(
      "Team change log write failed (assignment was saved):",
      error,
    );
    return 0;
  }
}

async function upsertDelegationData(
  ap,
  { cycleId, empId, status, field, assignment, updatedBy },
) {
  const cycleKey = String(cycleId || "").trim();
  const employeeKey = String(empId || "").trim();
  if (!cycleKey || !employeeKey)
    throw new HttpError(
      422,
      "Cycle and employee are required to save Delegation data.",
    );

  const zcql = ap.admin.zcql();
  const employeeConfig = SETTINGS.employeeMaster;
  const masters = await selectAll(zcql, employeeConfig.table);
  const master = masters.find(
    (row) =>
      String(row[employeeConfig.empId] || "")
        .trim()
        .toLowerCase() === employeeKey.toLowerCase() ||
      String(row.ROWID || "").trim() === employeeKey,
  );
  if (!master)
    throw new HttpError(
      404,
      "Employee " + employeeKey + " was not found in Employee Master.",
    );

  const masterRowId = String(master.ROWID || master.rowid || "").trim();
  if (!masterRowId)
    throw new HttpError(422, "Employee Master record has no row ID.");
  const datastore = ap.admin.datastore();
  const table = datastore.table(DELEGATION_DATA_TABLE_ID);
  const existingRows = await selectAll(
    zcql,
    SETTINGS.delegation.table,
    SETTINGS.delegation.cycleColumn + " = '" + q(cycleKey) + "'",
  );
  const existing = existingRows.find(
    (row) =>
      String(row.emp_id || "").trim() === masterRowId ||
      String(row.emp_id || "")
        .trim()
        .toLowerCase() === employeeKey.toLowerCase(),
  );
  const row = {
    cycle_id: cycleKey,
    emp_id: masterRowId,
    status: String(status || existing?.status || "Pending"),
    updated_by: String(updatedBy || "").trim(),
    updated_at: nowDT(),
  };

  if (existing?.previous_comp_manager)
    row.previous_comp_manager = existing.previous_comp_manager;
  if (existing?.previous_appraiser_tech_ed)
    row.previous_appraiser_tech_ed = existing.previous_appraiser_tech_ed;
  if (field === "comp" && assignment !== undefined)
    row.comp_manager = String(assignment || "").trim();
  if (field === "app" && assignment !== undefined)
    row.appraiser_tech_ed = String(assignment || "").trim();

  if (existing) {
    const rowId = String(existing.ROWID || existing.rowid || "").trim();
    if (!rowId)
      throw new HttpError(500, "Existing Delegation record has no ROWID.");
    await table.updateRow({ ...row, ROWID: rowId });
  } else {
    if (!row.comp_manager)
      row.comp_manager = String(master.comp_manager || "").trim();
    if (!row.appraiser_tech_ed)
      row.appraiser_tech_ed = String(master.appraiser_tech_ed || "").trim();
    row.previous_comp_manager = "";
    row.previous_appraiser_tech_ed = "";
    await table.insertRow(row);
  }
}

function apps(req) {
  return {
    user: catalyst.initialize(req),
    admin: catalyst.initialize(req, { scope: "admin" }),
  };
}
function asyncRoute(fn) {
  return (req, res) =>
    Promise.resolve()
      .then(() => fn(req, res))
      .catch((err) => sendError(res, err));
}
// Rule messages come back as HTTP 200 with ok:false so the browser console stays clean.
function sendError(res, err) {
  const enforced = A.isEnforced();
  if (err instanceof HttpError)
    return res
      .status(200)
      .json({ ok: false, status: err.status, error: err.message, enforced });
  console.error(err); // server-side log only (Catalyst function logs)
  res.status(500).json({
    ok: false,
    status: 500,
    error: "Server error. Please try again.",
    enforced,
  });
}
function send(res, body) {
  res.json(Object.assign({ ok: true, enforced: A.isEnforced() }, body));
}
async function requireHR(ap) {
  const me = await A.get(ap.user, ap.admin);
  if (me.role !== "hr") throw new HttpError(403, "Only HR Admin can do this.");
  return me;
}
async function requireHRorLocationHR(ap) {
  const me = await A.get(ap.user, ap.admin);
  if (me.role !== "hr" && me.role !== "locationHr")
    throw new HttpError(
      403,
      "Only Global HR or Location HR can open this Access screen.",
    );
  return me;
}
async function insertMany(table, rows) {
  const out = [];
  for (let i = 0; i < rows.length; i += BATCH) {
    const r = await table.insertRows(rows.slice(i, i + BATCH));
    out.push(...(Array.isArray(r) ? r : []));
  }
  return out;
}
async function deleteMany(table, ids) {
  for (let i = 0; i < ids.length; i += BATCH)
    await table.deleteRows(ids.slice(i, i + BATCH));
}
const SYS_COLS = ["ROWID", "CREATORID", "CREATEDTIME", "MODIFIEDTIME"];
const strip = (r) =>
  Object.fromEntries(
    Object.entries(r).filter(([k]) => SYS_COLS.indexOf(k) < 0),
  );

/* GET /version — anyone signed in */
app.get(
  "/version",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const u = await ap.user.userManagement().getCurrentUser();
    if (!u) throw new HttpError(401, "Please sign in.");
    send(res, { version: await A.currentVersion(ap.admin) });
  }),
);

/* GET /me — in dry run a refusal is answered the same way (ok:false), the UI shows it. */
app.get(
  "/me",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const a = await A.check(ap.user, ap.admin);
    if (a.denied)
      return res.status(200).json({
        ok: false,
        status: a.denied.status,
        error: a.denied.message,
        enforced: false,
      });
    const { dryRun, ...rest } = a; // eslint-disable-line no-unused-vars
    send(res, rest);
  }),
);

/* ---------------------------------------------------------------------
   Catalyst role changes → audit trail (roles are given in Catalyst, not here)
   --------------------------------------------------------------------- */
async function catalystUsers(cat) {
  try {
    const all = await cat.userManagement().getAllUsers();
    return (all || []).map((u) => ({
      email: String(u.email_id || "").toLowerCase(),
      role: u.role_details && u.role_details.role_name,
      name: [u.first_name, u.last_name].filter(Boolean).join(" "),
      id: String(u.user_id || ""),
      // Catalyst reports ACTIVE / DISABLED; anything else (or missing) counts as active.
      active: !/disab|inactive/i.test(String(u.status || "")),
    }));
  } catch (e) {
    return null;
  } // not available: skip the comparison
}
async function syncCatalystRoles(adm, roles, users, by) {
  if (!users) return false;
  const zcql = adm.zcql(),
    ds = adm.datastore();
  const tracked = new Set(
    roles
      .filter((r) => r.source === "catalyst" && !r.retired && r.catalystRole)
      .map((r) => r.catalystRole),
  );
  SETTINGS.bootstrapHrRoles.forEach((r) => tracked.add(r));
  const nowHeld = {};
  users.forEach((u) => {
    if (u.email && tracked.has(u.role)) nowHeld[u.email] = u;
  });
  const seen = await selectAll(zcql, T.seen);
  const seenBy = Object.fromEntries(seen.map((s) => [s.email, s]));
  let changed = false;
  const at = nowDT(),
    log = ds.table(T.log);
  for (const email of Object.keys(nowHeld)) {
    const s = seenBy[email],
      u = nowHeld[email];
    if (!s || s.role_name !== u.role) {
      changed = true;
      if (s)
        await ds
          .table(T.seen)
          .updateRow({ ROWID: s.ROWID, role_name: u.role, seen_at: at });
      else
        await ds
          .table(T.seen)
          .insertRow({ email, role_name: u.role, seen_at: at });
      await log.insertRow({
        changed_at: at,
        changed_by: "Catalyst",
        kind: "catalyst",
        target: u.name || email,
        role: "",
        old_value: s ? s.role_name : "",
        new_value: u.role + " (Catalyst role)",
        reason: "Seen on load — role given in Catalyst",
        batch_id: "CAT" + Date.now(),
      });
    }
  }
  for (const s of seen) {
    if (!nowHeld[s.email]) {
      changed = true;
      await ds.table(T.seen).deleteRow(s.ROWID);
      await log.insertRow({
        changed_at: at,
        changed_by: "Catalyst",
        kind: "catalyst",
        target: s.email,
        role: "",
        old_value: s.role_name + " (Catalyst role)",
        new_value: "(removed)",
        reason: "Seen on load — role removed in Catalyst",
        batch_id: "CAT" + Date.now(),
      });
    }
  }
  if (changed) await A.bumpVersion(adm, by, "Catalyst role change");
  return changed;
}

/* Shared Appraisal Sheet column order (set by HR, seen by every login, view and location).
   Kept in the existing AccessLog table, like the delegation request queue below, so no new
   table is needed. AccessLog.reason may be a short column, so one save is written as several
   small rows (same batch_id "CO-<time>", piece number in `target`, piece of the JSON list of
   column keys in `reason`, the location in `role`). The newest batch of a location that reads back
   complete wins; older ones are removed. */
// Short on purpose: AccessLog.kind is a short column (about 20 characters), so a long
// label is cut off and the rows can no longer be found. Rows whose kind starts with
// this text (including cut-off ones from earlier tries) all count as ours.
const SHEET_ORDER_KIND = "sheet-order";
const SHEET_ORDER_PIECE = 80;

const sheetOrderRows = async (ap) =>
  (await selectAll(ap.admin.zcql(), T.log)).filter((row) =>
    String(row.kind || "")
      .trim()
      .startsWith(SHEET_ORDER_KIND),
  );

// The order is kept per location: the location name ("All" = All Locations) is saved
// in the row's `role` column. Rows saved before locations existed have role "hr".
const sheetLocation = (value) =>
  String(value || "")
    .trim()
    .slice(0, 60) || "All";
const rowLocation = (row) =>
  String(row.role || "")
    .trim()
    .toLowerCase();
const rowsOfLocation = (rows, location) =>
  rows.filter(
    (row) => rowLocation(row) === sheetLocation(location).toLowerCase(),
  );

// Batches, newest first, each rebuilt to { batch, rows, order } (order is [] when incomplete).
const sheetOrderBatches = (rows) => {
  const byBatch = new Map();
  rows.forEach((row) => {
    const id = String(row.batch_id || "");
    if (!byBatch.has(id)) byBatch.set(id, []);
    byBatch.get(id).push(row);
  });
  const stamp = (id) => Number(String(id).replace(/\D/g, "")) || 0;
  return Array.from(byBatch.entries())
    .sort((x, y) => stamp(y[0]) - stamp(x[0]))
    .map(([batch, list]) => {
      const text = list
        .slice()
        .sort((x, y) => Number(x.target) - Number(y.target))
        .map((row) => String(row.reason || ""))
        .join("");
      let order = [];
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed))
          order = parsed.filter((key) => typeof key === "string" && key);
      } catch (_) {}
      return { batch, rows: list, order };
    });
};

app.get(
  "/sheet-layout",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const a = await A.check(ap.user, ap.admin);
    if (a.denied) throw a.denied;
    const rows = rowsOfLocation(
      await sheetOrderRows(ap),
      req.query && req.query.location,
    );
    const good = sheetOrderBatches(rows).find((entry) => entry.order.length);
    send(res, {
      found: rows.length,
      order: good ? good.order : [],
      updatedBy: good ? good.rows[0].changed_by || "" : "",
      updatedAt: good ? good.rows[0].changed_at || "" : "",
    });
  }),
);

app.post(
  "/sheet-layout",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const a = await A.check(ap.user, ap.admin);
    if (a.denied) throw a.denied;
    if (a.role !== "hr")
      throw new HttpError(403, "Only HR Admin can change the column order.");
    const body = req.body || {};
    const order = Array.isArray(body.order) ? body.order : null;
    if (
      !order ||
      order.length < 2 ||
      order.length > 300 ||
      order.some((key) => typeof key !== "string" || !key || key.length > 80)
    )
      throw new HttpError(422, "Send the full list of column keys.");
    const unique = order.filter((key, index) => order.indexOf(key) === index);
    const location = sheetLocation(body.location);
    const table = ap.admin.datastore().table(T.log);
    const text = JSON.stringify(unique);
    const batch = "CO-" + Date.now();
    const at = nowDT();
    const pieces = [];
    for (let i = 0; i < text.length; i += SHEET_ORDER_PIECE)
      pieces.push(text.slice(i, i + SHEET_ORDER_PIECE));
    await insertMany(
      table,
      pieces.map((piece, index) => ({
        changed_at: at,
        changed_by: a.user.email || "",
        kind: SHEET_ORDER_KIND,
        target: String(index),
        role: location,
        old_value: "",
        new_value: "",
        reason: piece,
        batch_id: batch,
      })),
    );
    // Read it back: if a piece was cut short or not kept, say so now instead of
    // letting the order silently revert on refresh.
    const allRows = await sheetOrderRows(ap);
    const saved = rowsOfLocation(allRows, location);
    const mine = sheetOrderBatches(saved).find(
      (entry) => entry.batch === batch,
    );
    if (!mine || JSON.stringify(mine.order) !== JSON.stringify(unique))
      throw new HttpError(
        500,
        "The column order was not saved correctly (wrote " +
          pieces.length +
          " pieces, read back " +
          (mine ? mine.rows.length : 0) +
          (mine
            ? " with " +
              mine.rows.reduce(
                (n, row) => n + String(row.reason || "").length,
                0,
              )
            : "") +
          " of " +
          text.length +
          " characters). Please tell the developer.",
      );
    // Keep only the newest batch of this location, and drop rows saved before
    // locations existed (best effort: a failed clean-up never fails the save).
    try {
      const ids = [
        ...saved.filter((row) => String(row.batch_id || "") !== batch),
        ...allRows.filter((row) => rowLocation(row) === "hr"),
      ]
        .map((row) => row.ROWID)
        .filter((id, index, list) => id && list.indexOf(id) === index);
      if (ids.length) await deleteMany(table, ids);
    } catch (err) {
      console.error(err);
    }
    send(res, { order: unique });
  }),
);

/* Shared request queue for delegation and screen requests.
   Persisted in the existing AccessLog table so all users/devices see the same queue. */
const DELEGATION_REQUEST_PREFIX = "delegation-request:";

function delegationStatusFromKind(kind) {
  const suffix = String(kind || "")
    .trim()
    .slice(DELEGATION_REQUEST_PREFIX.length)
    .toLowerCase();
  // Older AccessLog records use P/A/R while newer records use full words.
  if (suffix === "p" || suffix === "pending") return "pending";
  if (suffix === "a" || suffix === "approved") return "approved";
  if (suffix === "r" || suffix === "rejected") return "rejected";
  return suffix;
}

function decodeDelegationRequest(row) {
  let meta = {};
  try {
    meta = JSON.parse(row.old_value || "{}");
  } catch (_) {}
  const status = delegationStatusFromKind(row.kind);
  return {
    id: String(row.batch_id || row.ROWID),
    no: String(row.batch_id || row.ROWID),
    rowId: row.target || "",
    empId: row.target || "",
    empName: meta.empName || row.target || "",
    requestType:
      meta.requestType || (meta.field === "screen" ? "screen" : "delegation"),
    cycleId: String(meta.cycleId || ""),
    field: meta.field || "",
    oldId: meta.oldId || "",
    newId: row.new_value || "",
    reason: row.reason || "",
    byId: meta.byId || row.changed_by || "",
    byName: meta.byName || row.role || row.changed_by || "Application user",
    requestedRole: meta.requestedRole || "",
    on: row.changed_at,
    status: status
      ? status.charAt(0).toUpperCase() + status.slice(1)
      : "Pending",
    decidedBy: meta.decidedBy || "",
    decidedOn: meta.decidedOn || "",
    remarks: meta.remarks || "",
  };
}

app.get(
  "/delegation/requests",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const a = await A.check(ap.user, ap.admin);
    if (a.denied) throw a.denied;
    if (!["hr", "techEd", "compMgr", "locationHr"].includes(a.role))
      throw new HttpError(403, "You do not have access to the request queue.");
    // The active-cycle lookup and the AccessLog scan are independent: read them together.
    const activeCyclePromise =
      a.role === "locationHr"
        ? (async () => {
            const zcql = ap.admin.zcql();
            const [cycles, locations] = await Promise.all([
              selectAll(zcql, A.SETTINGS.cycle.table),
              selectAll(zcql, "Location_Master").catch(() => []),
            ]);
            const assigned = String(a.scope?.location || "")
              .trim()
              .toLowerCase();
            const requestedCycleType = String(
              new URL(req.url, "https://x").searchParams.get("cycleType") || "",
            )
              .trim()
              .toLowerCase();
            const locationRow = locations.find(
              (row) =>
                String(row.location_name || "")
                  .trim()
                  .toLowerCase() === assigned ||
                String(row.location_code || "")
                  .trim()
                  .toLowerCase() === assigned,
            );
            const aliases = new Set(
              [
                assigned,
                String(locationRow?.location_name || "")
                  .trim()
                  .toLowerCase(),
                String(locationRow?.location_code || "")
                  .trim()
                  .toLowerCase(),
                String(locationRow?.ROWID || locationRow?.rowid || "")
                  .trim()
                  .toLowerCase(),
              ].filter(Boolean),
            );
            const cfg = A.SETTINGS.cycle;
            const matches = cycles.filter(
              (cycle) =>
                String(cycle[cfg.statusColumn] || "")
                  .trim()
                  .toLowerCase() === String(cfg.activeValue).toLowerCase() &&
                aliases.has(
                  String(
                    cycle.location ||
                      cycle.cycle_location ||
                      cycle.cycleLocation ||
                      "",
                  )
                    .trim()
                    .toLowerCase(),
                ) &&
                (!requestedCycleType ||
                  String(cycle.cycle_type || cycle.cycleType || "")
                    .trim()
                    .toLowerCase() === requestedCycleType),
            );
            matches.sort((left, right) =>
              String(
                right.CREATEDTIME || right.createdtime || "",
              ).localeCompare(
                String(left.CREATEDTIME || left.createdtime || ""),
              ),
            );
            return matches[0]
              ? String(matches[0].ROWID || matches[0].rowid || "")
              : "";
          })()
        : A.activeCycleIds(ap.admin.zcql());
    const [activeCycleValue, rows] = await Promise.all([
      activeCyclePromise,
      selectAll(ap.admin.zcql(), T.log),
    ]);
    // Every location can have its own Active cycle. HR, Tech-ED and Comp Manager see the requests of ALL of
    // them (a request is tagged with one cycle id, so reading only the first Active cycle hid the rest).
    const activeCycleList = (
      Array.isArray(activeCycleValue) ? activeCycleValue : [activeCycleValue]
    )
      .map((value) => String(value || "").trim())
      .filter(Boolean);
    const activeCycleId = activeCycleList[0] || "";
    const activeCycleSet = new Set(activeCycleList);
    // Delegation requests are working data for one cycle. With no Active cycle,
    // the current request queue is intentionally empty; older cycle requests stay
    // in AccessLog for history and are never shown as current requests.
    if (!activeCycleId) {
      send(res, { requests: [] });
      return;
    }
    const latestById = new Map();
    const compareRequestEvents = (x, y) => {
      const byTime = String(x.changed_at || "").localeCompare(
        String(y.changed_at || ""),
      );
      if (byTime) return byTime;
      return String(x.ROWID || "").localeCompare(
        String(y.ROWID || ""),
        undefined,
        { numeric: true },
      );
    };
    rows
      .filter((r) => String(r.kind || "").startsWith(DELEGATION_REQUEST_PREFIX))
      .sort(compareRequestEvents)
      .forEach((row) => {
        const key = String(row.batch_id || row.ROWID || "");
        if (!key) return;
        const previous = latestById.get(key);
        const currentStatus = delegationStatusFromKind(row.kind);
        const previousStatus = previous
          ? delegationStatusFromKind(previous.kind)
          : "";
        const isDecision =
          currentStatus === "approved" || currentStatus === "rejected";
        const previousIsPending = previousStatus === "pending";
        const previousIsDecision =
          previousStatus === "approved" || previousStatus === "rejected";
        if (
          !previous ||
          (isDecision && previousIsPending) ||
          (isDecision === previousIsDecision &&
            compareRequestEvents(previous, row) <= 0)
        ) {
          latestById.set(key, row);
        }
      });
    const requests = Array.from(latestById.values())
      .map(decodeDelegationRequest)
      .filter(
        (r) =>
          activeCycleSet.has(String(r.cycleId || "").trim()) &&
          (a.role === "hr" ||
            (a.role === "locationHr"
              ? A.inScope(a, r.empId)
              : String(r.byId).toLowerCase() ===
                String(a.user.email || "").toLowerCase())),
      )
      .sort((x, y) => String(y.on).localeCompare(String(x.on)));
    send(res, { requests });
  }),
);

app.post(
  "/delegation/requests",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const a = await A.check(ap.user, ap.admin);
    if (a.denied) throw a.denied;
    if (!["hr", "techEd", "compMgr"].includes(a.role))
      throw new HttpError(
        403,
        "You do not have access to submit or view requests.",
      );
    const body = req.body || {};
    const table = ap.admin.datastore().table(T.log);
    const action = String(body.action || "submit").toLowerCase();

    if (action === "submit") {
      const requestType = String(
        body.requestType || (body.field === "screen" ? "screen" : "delegation"),
      ).toLowerCase();
      const empId = String(body.empId || body.rowId || "").trim();
      const field = String(body.field || "").trim();
      const newId = String(body.newId || "").trim();
      const reason = String(body.reason || "").trim();
      if (!empId || !reason)
        throw new HttpError(422, "Employee and reason are required.");
      if (requestType === "delegation") {
        if (!["comp", "app"].includes(field) || !newId)
          throw new HttpError(422, "Choose an assignment and a new value.");
        if (a.role !== "hr" && !A.inScope(a, empId))
          throw new HttpError(
            403,
            "You do not have access to employee " + empId + ".",
          );
      } else if (requestType === "screen") {
        if (!["hr", "techEd", "compMgr"].includes(a.role))
          throw new HttpError(403, "Your role cannot submit screen requests.");
      } else {
        throw new HttpError(422, "Unsupported request type.");
      }
      const activeCycleId = String(
        (await A.activeCycleId(ap.admin.zcql())) || "",
      ).trim();
      if (!activeCycleId) {
        throw new HttpError(
          409,
          "Create and activate an appraisal cycle before submitting delegation requests.",
        );
      }
      const id =
        "DR-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
      const at = nowDT();
      const byName = String(
        body.byName || a.user.name || a.user.email || "Application user",
      );
      await upsertDelegationData(ap, {
        cycleId: activeCycleId,
        empId,
        status: "Pending",
        updatedBy: a.user.email || byName,
      });
      await table.insertRow({
        changed_at: at,
        changed_by: a.user.email || "",
        kind: DELEGATION_REQUEST_PREFIX + "pending",
        target: empId,
        role: byName,
        old_value: JSON.stringify({
          requestType,
          cycleId: activeCycleId,
          field: requestType === "screen" ? "screen" : field,
          oldId: String(body.oldId || ""),
          empName: String(body.empName || empId),
          byId: a.user.email || "",
          byName,
          requestedRole: a.role,
        }),
        new_value: requestType === "screen" ? "" : newId,
        reason: reason.slice(0, 500),
        batch_id: id,
      });
      send(res, { request: { id, no: id } });
      return;
    }

    if (action === "decide") {
      if (a.role !== "hr")
        throw new HttpError(
          403,
          "Only HR Admin can approve or reject requests.",
        );
      const id = String(body.id || "").trim();
      const status = String(body.status || "").toLowerCase();
      const remarks = String(body.remarks || "").trim();
      if (!id || !["approved", "rejected"].includes(status))
        throw new HttpError(422, "Request and decision are required.");
      const all = await selectAll(ap.admin.zcql(), T.log);
      const requestStatus = (r) => delegationStatusFromKind(r.kind);
      const isPending = (r) => requestStatus(r) === "pending";
      const isDecision = (r) =>
        ["approved", "rejected"].includes(requestStatus(r));

      // New requests use the stable DR-* batch_id. Resolve that identifier
      // first and keep all decision checks scoped to the same batch_id.
      // Only fall back to AccessLog ROWID for legacy clients that send a
      // numeric row ID; never mix ROWID matches into a DR-* request.
      let row = all.find(
        (r) => String(r.batch_id || "").trim() === id && isPending(r),
      );
      let requestKey = id;
      if (!row && /^\d+$/.test(id)) {
        row = all.find(
          (r) => String(r.ROWID || "").trim() === id && isPending(r),
        );
        if (row) requestKey = String(row.batch_id || row.ROWID || "").trim();
      }
      const requestEvents = all.filter(
        (r) => String(r.batch_id || "").trim() === requestKey,
      );
      const decisionAlreadyRecorded = requestEvents.some(isDecision);
      if (!row || decisionAlreadyRecorded)
        throw new HttpError(
          409,
          !row
            ? "Pending request not found. Refresh the request list and try again."
            : "This request already has a recorded decision. Refresh the request list.",
        );
      let meta = {};
      try {
        meta = JSON.parse(row.old_value || "{}");
      } catch (_) {}

      // Approved delegation requests update only the Delegation snapshot.
      // They must never mutate Employee_Master or Appraisal_Sheet: the explicit
      // Generate Appraisal Sheet action is the sole operation that applies assignments.
      if (
        status === "approved" &&
        String(meta.requestType || "delegation").toLowerCase() !== "screen"
      ) {
        const empId = String(row.target || "").trim();
        const newId = String(row.new_value || "").trim();
        const rawField = String(meta.field || "")
          .trim()
          .toLowerCase()
          .replace(/[\s-]+/g, "_");
        const field = ["comp", "comp_manager", "compmanager"].includes(rawField)
          ? "comp"
          : [
                "app",
                "appraiser_tech_ed",
                "appraiserteched",
                "tech_ed_appraiser",
              ].includes(rawField)
            ? "app"
            : rawField;
        if (!empId || !newId || !["comp", "app"].includes(field)) {
          throw new HttpError(
            422,
            "The delegation request is missing its employee, field, or new assignment.",
          );
        }
        await upsertDelegationData(ap, {
          cycleId: String(meta.cycleId || "").trim(),
          empId,
          status: "Approved",
          field,
          assignment: newId,
          updatedBy: a.user.email || a.user.name || "",
        });
        // Approved Tech-Ed requests are team changes too.
        try {
          const cycleKey = String(meta.cycleId || "").trim();
          const labelOf = async (value) => {
            const raw = String(value || "").trim();
            if (!raw || /\s+-\s+/.test(raw)) return raw;
            const found = await selectAll(
              ap.admin.zcql(),
              SETTINGS.employeeMaster.table,
              SETTINGS.employeeMaster.empId + " = '" + q(raw) + "'",
            );
            const person = found[0];
            if (!person) return raw;
            return (
              String(person[SETTINGS.employeeMaster.empId] || "").trim() +
              " - " +
              String(person[SETTINGS.employeeMaster.name] || "").trim()
            );
          };
          const empMaster = (
            await selectAll(
              ap.admin.zcql(),
              SETTINGS.employeeMaster.table,
              SETTINGS.employeeMaster.empId + " = '" + q(empId) + "'",
            )
          )[0];
          await recordTeamChanges(ap, [
            {
              emp_id: empId,
              employee_name: String(
                empMaster?.[SETTINGS.employeeMaster.name] || meta.empName || "",
              ),
              field_name:
                field === "comp" ? "comp_manager" : "appraiser_tech_ed",
              old_value: await labelOf(meta.oldId),
              new_value: await labelOf(newId),
              changed_by: String(
                meta.byName || row.role || row.changed_by || a.user.email || "",
              ),
              batch_id: "delegation:" + cycleKey + ":" + Date.now(),
              appraisal_year: "",
            },
          ]);
        } catch (logError) {
          console.error(
            "Approved delegation; team change log failed:",
            logError,
          );
        }
        // Version invalidation is helpful but must not turn a successful
        // assignment update into a failed approval if AccessVersion is locked.
        try {
          await A.bumpVersion(
            ap.admin,
            a.user.email || "",
            "Delegation approved for " + empId,
          );
        } catch (versionError) {
          console.error(
            "Delegation approved; access version refresh failed:",
            versionError,
          );
        }
      }

      if (
        status === "rejected" &&
        String(meta.requestType || "delegation").toLowerCase() !== "screen"
      ) {
        await upsertDelegationData(ap, {
          cycleId: String(meta.cycleId || "").trim(),
          empId: String(row.target || "").trim(),
          status: "Rejected",
          updatedBy: a.user.email || a.user.name || "",
        });
      }
      meta.decidedBy = a.user.name || a.user.email;
      meta.decidedOn = nowDT();
      meta.remarks = remarks;
      // Append a decision event instead of updating the original AccessLog row.
      // GET collapses events by request ID, preserving one visible request while
      // avoiding update-privilege failures on the shared queue.
      await table.insertRow({
        changed_at: meta.decidedOn,
        changed_by: a.user.email || "",
        kind: DELEGATION_REQUEST_PREFIX + status,
        target: row.target || "",
        role: row.role || "",
        old_value: JSON.stringify(meta),
        new_value: row.new_value || "",
        reason: row.reason || "",
        batch_id: id,
      });
      send(res, { id, status });
      return;
    }
    throw new HttpError(422, "Unsupported request action.");
  }),
);

/* ---------------------------------------------------------------------
   GET /admin/state — HR (always fresh reads, not the cache)
   --------------------------------------------------------------------- */
app.get(
  "/admin/state",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const accessMe = await requireHRorLocationHR(ap);
    const zcql = ap.admin.zcql();
    const me = accessMe;
    const [C, roles, cycleId, emRows, users] = await Promise.all([
      A.loadCatalog(zcql),
      A.loadRoles(zcql),
      A.activeCycleId(zcql),
      selectAll(zcql, SETTINGS.employeeMaster.table),
      catalystUsers(ap.admin),
    ]);
    if (me.role !== "locationHr")
      await syncCatalystRoles(ap.admin, roles, users, me.user.email);
    // People are listed for the cycle chosen on the screen (?cycle=), else the Active one.
    // Effective access still uses the Active cycle only (deleg).
    const askedCycle = String((req.query && req.query.cycle) || "").trim();
    const listCycleId =
      askedCycle && ID_RE.test(askedCycle) ? askedCycle : cycleId;
    const [deleg, listDeleg, m, v, overrides, log] = await Promise.all([
      A.loadDelegation(zcql, cycleId),
      listCycleId === cycleId ? null : A.loadDelegation(zcql, listCycleId),
      A.loadMatrix(zcql, C, roles),
      A.getVersion(zcql),
      selectAll(zcql, T.override),
      selectAll(zcql, T.log),
    ]);
    const shown = listDeleg || deleg;
    const locationAssignmentRows = await locationHrTable(ap.admin)
      .then((t) => selectAll(zcql, t.name))
      .catch((e) => {
        console.error("Location HR table read failed", e);
        return [];
      });
    const locationByEmployeeRowId = new Map();
    locationAssignmentRows.forEach((row) => {
      const value = row.employee_id;
      const rowId =
        value && typeof value === "object"
          ? value.ROWID || value.rowid || value.id || value.value
          : value;
      if (rowId)
        locationByEmployeeRowId.set(
          String(rowId).trim(),
          String(row.assigned_location || "").trim(),
        );
    });
    delete m.rowids;
    delete m.locRowids;

    // People = Delegation (Tech ED / Comp Manager) + Catalyst role holders + anyone with an override
    const em = {};
    emRows.forEach((r) => {
      const p = A.emRow(r);
      if (p.empId) em[norm(p.empId)] = p;
    });
    const emByEmail = {};
    const emByName = {};
    const ambiguousEmNames = new Set();
    const personNameKey = (value) =>
      String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .replace(/\\s+/g, " ")
        .trim();
    Object.values(em).forEach((p) => {
      p.assignedLocation = String(p.location || "").trim();
      if (p.email) emByEmail[p.email] = p;
      const nameKey = personNameKey(p.name);
      if (!nameKey) return;
      if (emByName[nameKey]) ambiguousEmNames.add(nameKey);
      else emByName[nameKey] = p;
    });
    ambiguousEmNames.forEach((key) => delete emByName[key]);
    const tracked = new Set(
      roles
        .filter((r) => r.source === "catalyst" && !r.retired && r.catalystRole)
        .map((r) => r.catalystRole),
    );
    const people = {};
    function add(empId) {
      const k = norm(empId);
      if (!people[k])
        people[k] = em[k]
          ? Object.assign({}, em[k])
          : {
              empId: String(empId),
              name: String(empId),
              email: "",
              active: true,
              inEM: false,
            };
      const p = people[k];
      p.techEdTeam = shown.techEd[k] || 0;
      p.compMgrTeam = shown.compMgr[k] || 0;
      return p;
    }
    Object.keys(shown.techEd).concat(Object.keys(shown.compMgr)).forEach(add);
    // Every Catalyst app user is listed, with their Catalyst role (tracked or not).
    (users || []).forEach((u) => {
      // Email is the primary identity link. Catalyst sometimes returns a
      // different/blank email alias for the same login, so use an exact,
      // unique full-name match as a safe fallback. Never guess when Employee
      // Master contains duplicate names.
      const p =
        emByEmail[
          String(u.email || "")
            .trim()
            .toLowerCase()
        ] ||
        (ambiguousEmNames.has(personNameKey(u.name))
          ? null
          : emByName[personNameKey(u.name)]);
      const row = p
        ? add(p.empId)
        : (people[norm(u.email)] = people[norm(u.email)] || {
            empId: u.email,
            name: u.name || u.email,
            email: u.email,
            active: true,
            inEM: false,
          });
      if (p && !row.email)
        row.email = String(u.email || "")
          .trim()
          .toLowerCase();
      row.catalystRole = u.role || "";
      row.catalystUser = true;
      row.catalystUserId = u.id || "";
      row.catalystEmail = u.email || "";
      row.catalystActive = u.active !== false;
      row.assignedLocation =
        p && p.rowId ? locationByEmployeeRowId.get(String(p.rowId)) || "" : "";
      if (!row.name || row.name === row.empId) row.name = u.name || row.name;
    });
    // Location HR must see the same complete Users, role matrix, Actions,
    // Fields, Overrides and Audit data as Global HR. The only difference is
    // write authorization, enforced separately in POST /apply.
    const scopedOverrides = overrides.filter((o) => !bool(o.removed));
    scopedOverrides.forEach((o) => add(o.emp_id));
    const scopedPeople = Object.values(people);
    const scopedLog = log;
    const responseRoles = roles;
    const responseMatrix = m;

    send(res, {
      build: "upload-only-fields-2026-11-24",
      version: v.version,
      me: me.user,
      accessRole: me.role,
      assignedLocation: me.assignedLocation || "",
      cycleId,
      today: today(),
      catalog: { screens: C.screens, actions: C.actions, fields: C.fields },
      roles: responseRoles.map((r) => ({
        key: r.key,
        label: r.label,
        source: r.source,
        catalystRole: r.catalystRole,
        seesAll: !!r.seesAll,
        fixed: !!r.fixed,
        retired: !!r.retired,
      })),
      matrix: responseMatrix,
      people: scopedPeople,
      usersLoaded: users !== null, // false = Catalyst user list could not be read
      deleg: { techEd: deleg.techEd, compMgr: deleg.compMgr },
      listCycleId,
      listCycleActive: !!cycleId && listCycleId === cycleId,
      listDeleg: { techEd: shown.techEd, compMgr: shown.compMgr },
      overrides: scopedOverrides.map((o) => ({
        id: String(o.ROWID),
        empId: o.emp_id,
        type: o.ov_type,
        key: o.target_key || "",
        value: o.ov_type === "action" ? bool(o.value) : o.value,
        to: o.end_date ? String(o.end_date).slice(0, 10) : "",
        reason: o.reason || "",
        by: o.set_by || "",
        at: String(o.set_at || "").slice(0, 10),
      })),
      log: scopedLog
        .filter(
          (l) => !String(l.kind || "").startsWith(DELEGATION_REQUEST_PREFIX),
        )
        .slice(-500)
        .reverse()
        .map((l) => ({
          at: l.changed_at,
          by: l.changed_by,
          kind: l.kind,
          target: l.target,
          role: l.role,
          from: l.old_value,
          to: l.new_value,
          reason: l.reason,
        })),
      catalystCheck: users ? "ok" : "skipped",
    });
  }),
);

/* ---------------------------------------------------------------------
   POST /apply — HR. { reason, changes: [...] }
     { kind:'screen'|'action'|'field', role, key, to }
     { kind:'roleAdd', role:{ label, catalystRole, seesAll } }
     { kind:'roleRetire', key }
     { kind:'ovAdd', ov:{ empId, type, key, value, to, reason } }
     { kind:'ovRemove', id }
   Everything is checked first; if any check fails nothing is saved. If a write fails,
   this batch's writes are undone. The access version is raised once.
   --------------------------------------------------------------------- */
app.post(
  "/apply",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHRorLocationHR(ap);
    const isLocationHr = me.role === "locationHr";
    const zcql = ap.admin.zcql();
    const body = req.body || {};
    const reason = String(body.reason || "").trim();
    if (!reason)
      throw new HttpError(422, "Please give a reason for the change.");
    if (reason.length > 500)
      throw new HttpError(422, "Reason is too long (500 characters max).");
    const changes = Array.isArray(body.changes) ? body.changes : [];
    if (!changes.length) throw new HttpError(422, "No changes to apply.");
    if (changes.length > 500)
      throw new HttpError(422, "Too many changes in one go (500 max).");

    const [C, roles, cycleId, ovRows] = await Promise.all([
      A.loadCatalog(zcql),
      A.loadRoles(zcql),
      A.activeCycleId(zcql),
      selectAll(zcql, T.override),
    ]);
    const [deleg, m] = await Promise.all([
      A.loadDelegation(zcql, cycleId),
      A.loadMatrix(zcql, C, roles),
    ]);
    const roleBy = Object.fromEntries(roles.map((r) => [r.key, r]));
    const newRoles = {};
    const ops = [],
      logs = [],
      at = nowDT(),
      batch = "B" + Date.now();
    const lvl = (k, v) => (k === "action" ? (v ? "Yes" : "No") : String(v));
    const locAssigns = []; // Location HR user -> System Location, written after validation

    changes.forEach((c, i) => {
      c = c || {};
      const where = "Change " + (i + 1) + ": ";
      if (c.kind === "locAssign") {
        if (isLocationHr)
          throw new HttpError(
            403,
            where + "Location HR can change only role permission settings.",
          );
        locAssigns.push({ email: c.email, location: c.location });
        return;
      }
      if (isLocationHr) {
        if (!["screen", "action", "field"].includes(c.kind))
          throw new HttpError(
            403,
            where + "Location HR can change only role permission settings.",
          );
        if (!["techEd", "compMgr"].includes(String(c.role || "")))
          throw new HttpError(
            403,
            where +
              "Location HR can edit only Tech-ED and Comp Manager permissions.",
          );
        if (
          c.kind === "screen" &&
          String(c.location || "")
            .trim()
            .toLowerCase() !==
            String(me.assignedLocation || "")
              .trim()
              .toLowerCase()
        )
          throw new HttpError(
            403,
            where +
              "You can change screen permissions only for your assigned location.",
          );
      }
      if (c.kind === "roleAdd") {
        const r = c.role || {};
        const label = String(r.label || "").trim(),
          cr = String(r.catalystRole || "").trim();
        if (!label || label.length > 60)
          throw new HttpError(422, where + "enter the role name.");
        if (!cr || cr.length > 60)
          throw new HttpError(422, where + "enter the Catalyst role name.");
        const all = roles.concat(Object.values(newRoles));
        if (
          all.some(
            (x) =>
              !x.retired &&
              (String(x.label).toLowerCase() === label.toLowerCase() ||
                (x.catalystRole &&
                  x.catalystRole.toLowerCase() === cr.toLowerCase())),
          )
        )
          throw new HttpError(
            409,
            where + "a role with this name or Catalyst role already exists.",
          );
        const key =
          "r_" +
          label.replace(/[^A-Za-z0-9]/g, "").slice(0, 20) +
          "_" +
          (Date.now() % 100000) +
          i;
        newRoles[key] = {
          key,
          label,
          source: "catalyst",
          catalystRole: cr,
          seesAll: !!r.seesAll,
          fixed: false,
        };
        if (r.key) newRoles[r.key] = newRoles[key]; // page's temporary key → new role
        ops.push({
          table: T.role,
          op: "insert",
          row: {
            role_key: key,
            label,
            catalyst_role: cr,
            sees_all: !!r.seesAll,
            retired: false,
            updated_by: me.user.email,
            updated_at: at,
          },
        });
        logs.push({
          kind: "role",
          target: label,
          role: "",
          old_value: "",
          new_value: "Added (Catalyst role: " + cr + ")",
        });
        return;
      }
      if (c.kind === "roleRetire") {
        const r = roleBy[c.key];
        if (!r) throw new HttpError(404, where + "role not found.");
        if (r.fixed)
          throw new HttpError(
            409,
            where + r.label + " is built in and can’t be retired.",
          );
        ops.push(
          r.rowid
            ? {
                table: T.role,
                op: "update",
                row: {
                  ROWID: r.rowid,
                  retired: true,
                  updated_by: me.user.email,
                  updated_at: at,
                },
                before: { ROWID: r.rowid, retired: false },
              }
            : {
                table: T.role,
                op: "insert",
                row: {
                  role_key: r.key,
                  label: r.label,
                  catalyst_role: r.catalystRole || "",
                  sees_all: !!r.seesAll,
                  retired: true,
                  updated_by: me.user.email,
                  updated_at: at,
                },
              },
        );
        logs.push({
          kind: "role",
          target: r.label,
          role: "",
          old_value: "Active",
          new_value: "Retired",
        });
        return;
      }
      if (c.kind === "screen" || c.kind === "action" || c.kind === "field") {
        const nr = newRoles[c.role];
        const rk = nr ? nr.key : c.role;
        if (!roleBy[rk] && !nr)
          throw new HttpError(422, where + "unknown role.");
        if (roleBy[rk] && roleBy[rk].retired)
          throw new HttpError(409, where + "that role is retired.");
        if (c.kind === "screen") {
          const s = C.screenBy[c.key];
          if (!s) throw new HttpError(422, where + "unknown screen.");
          if (s.hrOnly)
            throw new HttpError(
              409,
              where + s.label + " is HR only and locked.",
            );
          if (A.LEVELS.indexOf(c.to) < 0)
            throw new HttpError(422, where + "use None, View or Edit.");
          // A location change is its own RoleScreen row: screen_key '<screen>@@<location>'.
          const loc = String(c.location || "").trim();
          const sk = loc ? c.key + "@@" + loc : c.key;
          const locOld =
            loc && m.locScreens[rk] && m.locScreens[rk][loc]
              ? m.locScreens[rk][loc][c.key]
              : undefined;
          const id = loc
              ? m.locRowids.screen[rk + "|" + sk]
              : m.rowids.screen[rk + "|" + c.key],
            old =
              locOld !== undefined
                ? locOld
                : m.screens[rk]
                  ? m.screens[rk][c.key]
                  : "none";
          const row = {
            role_key: rk,
            screen_key: sk,
            level: c.to,
            updated_by: me.user.email,
            updated_at: at,
          };
          ops.push(
            id
              ? {
                  table: T.screen,
                  op: "update",
                  row: Object.assign({ ROWID: id }, row),
                  before: { ROWID: id, level: old },
                }
              : { table: T.screen, op: "insert", row },
          );
          logs.push({
            kind: "screen",
            target: loc ? c.key + " @ " + loc : c.key,
            role: rk,
            old_value: old,
            new_value: c.to,
          });
        } else if (c.kind === "action") {
          const a = C.actionBy[c.key];
          if (!a) throw new HttpError(422, where + "unknown action.");
          if (a.fixed)
            throw new HttpError(
              409,
              where + a.label + " is fixed (" + a.fixed + ").",
            );
          const to = bool(c.to),
            id = m.rowids.action[rk + "|" + c.key],
            old = m.actions[rk] ? !!m.actions[rk][c.key] : false;
          const row = {
            role_key: rk,
            action_key: c.key,
            allowed: to,
            updated_by: me.user.email,
            updated_at: at,
          };
          ops.push(
            id
              ? {
                  table: T.action,
                  op: "update",
                  row: Object.assign({ ROWID: id }, row),
                  before: { ROWID: id, allowed: old },
                }
              : { table: T.action, op: "insert", row },
          );
          logs.push({
            kind: "action",
            target: c.key,
            role: rk,
            old_value: lvl("action", old),
            new_value: lvl("action", to),
          });
        } else {
          const f = C.fieldBy[c.key];
          if (!f) throw new HttpError(422, where + "unknown field.");
          if (f.kind === "calc")
            throw new HttpError(
              409,
              where +
                f.label +
                " is calculated — it follows the columns it is built from.",
            );
          if (f.kind === "pair")
            throw new HttpError(
              409,
              where +
                f.label +
                " always follows " +
                ((C.fieldBy[f.pairOf] || {}).label || f.pairOf) +
                ".",
            );
          if (A.LIMITS.indexOf(c.to) < 0)
            throw new HttpError(422, where + "use Edit, Read or Hidden.");
          if (f.kind !== "input" && c.to === "edit")
            throw new HttpError(
              409,
              where +
                f.label +
                " can never be edited (" +
                (f.kind === "upload" ? "upload only" : "from the masters") +
                ").",
            );
          const id = m.rowids.field[rk + "|" + c.key],
            old = m.fields[rk] ? m.fields[rk][c.key] : "read";
          const row = {
            role_key: rk,
            field_key: c.key,
            access_limit: c.to,
            updated_by: me.user.email,
            updated_at: at,
          };
          ops.push(
            id
              ? {
                  table: T.field,
                  op: "update",
                  row: Object.assign({ ROWID: id }, row),
                  before: { ROWID: id, access_limit: old },
                }
              : { table: T.field, op: "insert", row },
          );
          logs.push({
            kind: "field",
            target: c.key,
            role: rk,
            old_value: old,
            new_value: c.to,
          });
        }
        return;
      }
      if (c.kind === "ovAdd") {
        const o = c.ov || {};
        const empId = String(o.empId || "").trim();
        if (!ID_RE.test(empId))
          throw new HttpError(422, where + "pick a person.");
        if (A.OV_TYPES.indexOf(o.type) < 0)
          throw new HttpError(422, where + "unknown override type.");
        if (o.to && (!DATE_RE.test(o.to) || o.to < today()))
          throw new HttpError(
            422,
            where + "the end date must be today or later.",
          );
        let key = "",
          value = "",
          text = "";
        if (o.type === "screen") {
          const s = C.screenBy[o.key];
          if (!s) throw new HttpError(422, where + "unknown screen.");
          if (s.hrOnly)
            throw new HttpError(
              409,
              where + s.label + " is HR only — it can’t be overridden.",
            );
          if (A.LEVELS.indexOf(o.value) < 0)
            throw new HttpError(422, where + "use None, View or Edit.");
          key = o.key;
          value = o.value;
          text = s.label + ": " + value;
        } else if (o.type === "action") {
          const a = C.actionBy[o.key];
          if (!a) throw new HttpError(422, where + "unknown action.");
          if (a.fixed)
            throw new HttpError(
              409,
              where + a.label + " is fixed — it can’t be overridden.",
            );
          key = o.key;
          value = bool(o.value) ? "true" : "false";
          text = a.label + ": " + (value === "true" ? "Yes" : "No");
        } else if (o.type === "field") {
          const f = C.fieldBy[o.key];
          if (!f) throw new HttpError(422, where + "unknown field.");
          if (f.kind === "calc" || f.kind === "pair")
            throw new HttpError(
              409,
              where +
                f.label +
                " follows other columns — override those instead.",
            );
          if (A.LIMITS.indexOf(o.value) < 0)
            throw new HttpError(422, where + "use Edit, Read or Hidden.");
          if (f.kind !== "input" && o.value === "edit")
            throw new HttpError(409, where + f.label + " can never be edited.");
          key = o.key;
          value = o.value;
          text = f.label + ": " + value;
        } else if (o.type === "role") {
          const r = roleBy[o.value];
          if (!r || r.retired)
            throw new HttpError(422, where + "pick an active role.");
          value = r.key;
          text = "Role: " + r.label;
        } else {
          const tk = String(o.key || "").trim();
          if (!ID_RE.test(tk) || !A.hasTeam(deleg, tk))
            throw new HttpError(
              422,
              where + "that person has no team in Delegation.",
            );
          if (norm(tk) === norm(empId))
            throw new HttpError(422, where + "that is the person’s own team.");
          key = tk;
          value = "add";
          text = "+ team of " + tk;
        }
        ops.push({
          table: T.override,
          op: "insert",
          row: {
            emp_id: empId,
            ov_type: o.type,
            target_key: key,
            value,
            end_date: o.to || null,
            reason: String(o.reason || reason).slice(0, 300),
            set_by: me.user.email,
            set_at: at,
            removed: false,
          },
        });
        logs.push({
          kind: "override",
          target: empId,
          role: "",
          old_value: "",
          new_value: text + (o.to ? " (till " + o.to + ")" : " (no end date)"),
        });
        return;
      }
      if (c.kind === "ovRemove") {
        const o = ovRows.find(
          (x) => String(x.ROWID) === String(c.id) && !bool(x.removed),
        );
        if (!o) throw new HttpError(404, where + "override not found.");
        ops.push({
          table: T.override,
          op: "update",
          row: {
            ROWID: o.ROWID,
            removed: true,
            removed_by: me.user.email,
            removed_at: at,
          },
          before: {
            ROWID: o.ROWID,
            removed: false,
            removed_by: "",
            removed_at: null,
          },
        });
        logs.push({
          kind: "override",
          target: o.emp_id,
          role: "",
          old_value: o.ov_type + " " + (o.target_key || o.value),
          new_value: "(removed)",
        });
        return;
      }
      throw new HttpError(422, where + "unknown change.");
    });

    // Validate every Location HR assignment before anything is written.
    const locPlans = [];
    for (const la of locAssigns)
      locPlans.push(await resolveLocationHrAssignment(ap, la.email, la.location));

    // write, undoing this batch if a write fails
    const ds = ap.admin.datastore(),
      done = [];
    try {
      for (const o of ops) {
        const t = ds.table(o.table);
        if (o.op === "insert") {
          const r = await t.insertRow(o.row);
          done.push({ table: o.table, op: "insert", ROWID: r.ROWID });
        } else {
          await t.updateRow(o.row);
          done.push({ table: o.table, op: "update", before: o.before });
        }
      }
    } catch (err) {
      for (const d of done.reverse()) {
        try {
          // Undo in the table this write went to (RoleScreen, FieldAccess,
          // AccessOverride, …), not the Delegation table.
          const t = ds.table(d.table);
          if (d.op === "insert") await t.deleteRow(d.ROWID);
          else await t.updateRow(d.before);
        } catch (e) {
          console.error("undo failed", e);
        }
      }
      console.error("apply failed, batch undone", err);
      throw new HttpError(
        500,
        "Saving failed; nothing was changed. Please try again.",
      );
    }
    let locApplied = 0;
    for (const plan of locPlans) {
      const r = await commitLocationHrAssignment(ap, me, plan, reason, batch);
      if (r.changed) locApplied++;
    }
    const logT = ds.table(T.log);
    await insertMany(
      logT,
      logs.map((l) =>
        Object.assign(
          {
            changed_at: at,
            changed_by: me.user.email,
            reason,
            batch_id: batch,
          },
          l,
        ),
      ),
    );
    const version = await A.bumpVersion(
      ap.admin,
      me.user.email,
      "Access screen: " + reason,
    );
    send(res, { applied: ops.length + locApplied, batch, version });
  }),
);

/* ---------------------------------------------------------------------
   POST /catalog — HR. Add a screen / action / field, rename it, or set active:false.
   { items: [ { type, key, label, group, hrOnly, fixed, note, kind, deps:[...], pairOf, sort, active } ] }
   A new screen starts as None for every role (HR Admin: Edit).
   --------------------------------------------------------------------- */
app.post(
  "/catalog",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const zcql = ap.admin.zcql();
    const items = Array.isArray((req.body || {}).items) ? req.body.items : [];
    if (!items.length) throw new HttpError(422, "No items.");
    const rows = await selectAll(zcql, T.catalog);
    if (!rows.length) throw new HttpError(409, "Run /seed first.");
    const by = Object.fromEntries(
      rows.map((r) => [r.item_type + "|" + r.item_key, r]),
    );
    items.forEach((it) => {
      if (["screen", "action", "field"].indexOf(it && it.type) < 0)
        throw new HttpError(422, "type must be screen, action or field.");
      if (!/^[A-Za-z][A-Za-z0-9]{1,49}$/.test(String(it.key || "")))
        throw new HttpError(
          422,
          "key must be letters and digits, e.g. bellCurve.",
        );
      if (
        it.type === "field" &&
        ["master", "input", "upload", "calc", "pair"].indexOf(it.kind) < 0
      )
        throw new HttpError(
          422,
          "field kind must be master, input, upload, calc or pair.",
        );
    });
    const t = ap.admin.datastore().table(T.catalog),
      at = nowDT();
    let n = 0;
    for (const it of items) {
      const row = {
        item_type: it.type,
        item_key: it.key,
        label: String(it.label || it.key).slice(0, 120),
        grp: String(it.group || "").slice(0, 60),
        hr_only: !!it.hrOnly,
        fixed_note: String(it.fixed || "").slice(0, 120),
        note: String(it.note || "").slice(0, 200),
        field_kind: it.kind || "",
        deps: (it.deps || []).join(","),
        pair_of: it.pairOf || "",
        sort_order: Number(it.sort) || 9999,
        active: it.active !== false,
        updated_by: me.user.email,
        updated_at: at,
      };
      const old = by[it.type + "|" + it.key];
      if (old) await t.updateRow(Object.assign({ ROWID: old.ROWID }, row));
      else await t.insertRow(row);
      n++;
    }
    const version = await A.bumpVersion(
      ap.admin,
      me.user.email,
      "Catalogue change",
    );
    send(res, { saved: n, version });
  }),
);

/* POST /seed — first run: catalogue + starting role settings + version row. Safe to run twice. */
app.post(
  "/seed",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const zcql = ap.admin.zcql(),
      ds = ap.admin.datastore(),
      at = nowDT();
    let n = 0;
    if (!(await selectAll(zcql, T.catalog)).length) {
      const cat = A.START_CATALOG.map((c) => ({
        item_type: c.type,
        item_key: c.key,
        label: c.label,
        grp: c.group || "",
        hr_only: !!c.hrOnly,
        fixed_note: c.fixed || "",
        note: c.note || "",
        field_kind: c.kind || "",
        deps: (c.deps || []).join(","),
        pair_of: c.pairOf || "",
        sort_order: c.sort,
        active: true,
        updated_by: me.user.email,
        updated_at: at,
      }));
      await insertMany(ds.table(T.catalog), cat);
      n += cat.length;
      const scr = [],
        act = [];
      for (const c of A.START_CATALOG) {
        ["hr", "techEd", "compMgr"].forEach((r, ri) => {
          if (c.type === "screen" && !c.hrOnly)
            scr.push({
              role_key: r,
              screen_key: c.key,
              level: c.d[ri],
              updated_by: me.user.email,
              updated_at: at,
            });
          if (c.type === "action" && !c.fixed)
            act.push({
              role_key: r,
              action_key: c.key,
              allowed: !!c.d[ri],
              updated_by: me.user.email,
              updated_at: at,
            });
        });
      }
      await insertMany(ds.table(T.screen), scr);
      await insertMany(ds.table(T.action), act);
      n += scr.length + act.length;
    }
    if (!(await selectAll(zcql, T.version)).length) {
      await ds.table(T.version).insertRow({
        version_key: "ACCESS",
        version: 1,
        changed_by: me.user.email,
        changed_at: at,
        why: "Seed",
      });
      n++;
    }
    A.resetCache();
    send(res, { rowsWritten: n });
  }),
);

/* ---------------------------------------------------------------------
   GET /cycles — HR
   --------------------------------------------------------------------- */
app.get(
  "/cycles",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    await requireHR(ap);
    const c = SETTINGS.cycle;
    const rows = await selectAll(ap.admin.zcql(), c.table);
    const cycles = rows.map((r) => ({
      id: String(r[c.idColumn]),
      name: r[c.nameColumn] || "",
      status: r[c.statusColumn] || "",
    }));
    const active = cycles.find((x) => x.status === c.activeValue);
    send(res, { cycles, activeCycleId: active ? active.id : null });
  }),
);

/* GET /delegation?cycle=<id> — HR */
app.get(
  "/delegation",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    await requireHR(ap);
    const zcql = ap.admin.zcql();
    const cycleId =
      String((req.query && req.query.cycle) || "").trim() ||
      (await A.activeCycleId(zcql));
    if (!cycleId)
      throw new HttpError(422, "No cycle given and no Active cycle.");
    if (!ID_RE.test(cycleId)) throw new HttpError(422, "Invalid cycle id.");
    const c = SETTINGS.cycle,
      d = SETTINGS.delegation,
      e = SETTINGS.employeeMaster;
    const [cycleRows, emRows] = await Promise.all([
      selectAll(zcql, c.table, c.idColumn + " = " + cycleId),
      selectAll(zcql, e.table),
    ]);
    const cycleRowId = String(cycleRows[0]?.[c.idColumn] || cycleId).trim();
    const lookupId = (value) => {
      if (value === undefined || value === null) return "";
      if (typeof value === "object") {
        return String(
          value.ROWID ||
            value.rowid ||
            value.id ||
            value.ID ||
            value.value ||
            value.lookup_id ||
            "",
        ).trim();
      }
      return String(value).trim();
    };
    // Lookup columns may be returned by Catalyst as either a ROWID string
    // or an expanded object. Query by cycle first; if ZCQL returns no rows
    // for a lookup comparison, safely filter the Delegation rows by the
    // resolved cycle ROWID instead of showing an empty screen.
    let rows = await selectAll(
      zcql,
      d.table,
      d.cycleColumn + " = '" + q(cycleRowId) + "'",
    );
    if (!rows.length) {
      const allDelegationRows = await selectAll(zcql, d.table);
      rows = allDelegationRows.filter(
        (row) => lookupId(row[d.cycleColumn]) === cycleRowId,
      );
    }
    const masterByRowId = new Map();
    const masterByEmpId = new Map();
    emRows.forEach((r) => {
      const empId = String(r[e.empId] || "").trim();
      const rowId = String(r.ROWID || r.rowid || "").trim();
      if (rowId) masterByRowId.set(rowId, r);
      if (empId) masterByEmpId.set(norm(empId), r);
    });
    const employeeFor = (value) =>
      masterByRowId.get(lookupId(value)) ||
      masterByEmpId.get(norm(lookupId(value))) ||
      null;
    const displayId = (value) => {
      const master = employeeFor(value);
      return master ? String(master[e.empId] || "").trim() : lookupId(value);
    };
    const displayName = (value) => {
      const master = employeeFor(value);
      return master ? String(master[e.name] || "") : "";
    };
    send(res, {
      cycleId,
      rows: rows.map((r) => ({
        id: String(r.ROWID),
        cycleId: lookupId(r[d.cycleColumn]),
        empId: displayId(r[d.empId]),
        empName: displayName(r[d.empId]),
        compManagerId: lookupId(r[d.compManagerId]),
        compManagerName: displayName(r[d.compManagerId]),
        appraiserTechEdId: lookupId(r[d.appraiserTechEdId]),
        appraiserTechEdName: displayName(r[d.appraiserTechEdId]),
        updatedBy: r.updated_by || "",
        updatedAt: r.updated_at || "",
      })),
    });
  }),
);

/* ---------------------------------------------------------------------
   POST /delegation/fill { cycleId, replace } — HR
   Tech ED: Employee_Master.appraiser_tech_ed "EMP0051 - Ashok Kumar" → EMP0051
            (Appraisal_Sheet.appraiser_tech_ed when the employee is not in Employee_Master)
   Comp Manager: Appraisal_Sheet.comp_manager name → unique Employee_Master.emp_name → emp_id.
   Ambiguous / unmatched values are reported, never guessed.
   --------------------------------------------------------------------- */
const EMP_REF_RE = /^\s*([A-Za-z]+\d+)\s*-/;
const nameKey = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
function tally(map, key, extra) {
  const x = map.get(key) || Object.assign({ count: 0 }, extra);
  x.count++;
  map.set(key, x);
}

/* POST /delegation/save — HR / Tech-Ed save to Delegation and update existing Appraisal_Sheet rows only. Never creates sheet rows. */
app.post(
  "/delegation/save",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await A.check(ap.user, ap.admin);
    if (me.denied) throw me.denied;
    if (!["hr", "techEd"].includes(me.role)) {
      throw new HttpError(
        403,
        "Only HR Admin or Tech-Ed can save Delegation assignments.",
      );
    }

    const body = req.body || {};
    const cycleId = String(body.cycleId || "").trim();
    const changes = Array.isArray(body.changes)
      ? body.changes
      : [
          {
            empId: body.empId,
            field: body.field,
            assignment: body.assignment,
            reason: body.reason,
          },
        ];
    if (!cycleId || !/^\d{1,30}$/.test(cycleId)) {
      throw new HttpError(422, "A valid appraisal cycle is required.");
    }
    if (!changes.length || changes.length > 1000) {
      throw new HttpError(
        422,
        "Provide between 1 and 1000 Delegation changes.",
      );
    }

    const normalizedChanges = changes.map((change, index) => {
      const empId = String(change?.empId || "").trim();
      const field = String(change?.field || "")
        .trim()
        .toLowerCase();
      const assignment = String(change?.assignment || "").trim();
      if (!empId || !["comp", "app"].includes(field) || !assignment) {
        throw new HttpError(
          422,
          "Change " +
            (index + 1) +
            " needs an employee, assignment field, and new assignment.",
        );
      }
      // Tech-ED users may reassign only the Comp. Manager for employees
      // currently mapped to them. Appraiser Tech-ED changes remain HR-only.
      if (me.role === "techEd" && field !== "comp") {
        throw new HttpError(
          403,
          "Tech-Ed can change only the Comp. Manager for employees mapped to them.",
        );
      }
      return { empId, field, assignment };
    });

    const zcql = ap.admin.zcql();
    const d = SETTINGS.delegation;
    const e = SETTINGS.employeeMaster;
    // Read each source table once for the whole Save operation. Previously the
    // browser called this endpoint once per changed cell, repeating three full
    // table scans for every employee and exhausting the shared COMPONENT limit.
    const [masters, queriedDelegationRows, sheetRows, cycles] =
      await Promise.all([
        selectAll(zcql, e.table),
        selectAll(zcql, d.table, d.cycleColumn + " = '" + q(cycleId) + "'"),
        selectAll(
          zcql,
          SETTINGS.appraisalSheet.table,
          "cycle_id = '" + q(cycleId) + "'",
        ),
        selectAll(
          zcql,
          SETTINGS.cycle.table,
          SETTINGS.cycle.idColumn + " = " + cycleId,
        ),
      ]);
    // Delegation.cycle_id is a Catalyst lookup. If ZCQL's lookup comparison
    // returns no rows, read and filter by the resolved lookup ROWID instead
    // of inserting duplicate rows for employees already delegated.
    const lookupReferenceId = (value) => {
      if (value && typeof value === "object") {
        return String(
          value.ROWID ??
            value.rowid ??
            value.id ??
            value.ID ??
            value.value ??
            value.lookup_id ??
            "",
        ).trim();
      }
      return String(value ?? "").trim();
    };
    const delegationRows = queriedDelegationRows.length
      ? queriedDelegationRows
      : (await selectAll(zcql, d.table)).filter(
          (row) => lookupReferenceId(row[d.cycleColumn]) === String(cycleId),
        );
    const cycleStatus = String(cycles[0]?.[SETTINGS.cycle.statusColumn] || "")
      .trim()
      .toLowerCase();
    if (!cycles.length) {
      throw new HttpError(404, "Appraisal cycle not found.");
    }
    // Closed cycles remain fully manageable by HR. Tech-Ed and Comp Manager
    // are restricted to viewing them; only HR may save closed-cycle delegation.
    if (cycleStatus !== "active" && me.role !== "hr") {
      throw new HttpError(
        403,
        "Closed appraisal cycles are read-only for Tech-Ed and Comp Manager.",
      );
    }
    if (
      ["archived", "hidden"].includes(cycleStatus) ||
      cycles[0]?.archived === true ||
      cycles[0]?.hidden === true
    ) {
      throw new HttpError(409, "Archived appraisal cycles cannot be changed.");
    }

    const masterByEmployeeId = new Map(
      masters
        .map((row) => [
          String(row[e.empId] || "")
            .trim()
            .toLowerCase(),
          row,
        ])
        .filter(([id]) => id),
    );
    const masterByRowId = new Map(
      masters
        .map((row) => [String(row.ROWID || row.rowid || "").trim(), row])
        .filter(([id]) => id),
    );
    const selectedEmployeeId = (assignment) => {
      const parts = assignment.match(/^\s*(.*?)\s+-\s+(.*?)\s*$/);
      return (parts ? parts[1] : assignment).trim().toLowerCase();
    };
    // lookupReferenceId above also normalizes employee lookup references.
    const managerEmployeeId = (value) => {
      const raw = String(value || "").trim();
      if (!raw) return "";
      const id = selectedEmployeeId(raw);
      if (masterByEmployeeId.has(id)) return id;
      const byRowId = masterByRowId.get(raw);
      if (byRowId)
        return String(byRowId[e.empId] || "")
          .trim()
          .toLowerCase();
      const byName = masters.filter(
        (row) =>
          String(row[e.name] || "")
            .trim()
            .toLowerCase() === raw.toLowerCase(),
      );
      return byName.length === 1
        ? String(byName[0][e.empId] || "")
            .trim()
            .toLowerCase()
        : id;
    };
    const sheetByEmployeeId = new Map();
    sheetRows.forEach((row) => {
      const id = String(row[SETTINGS.appraisalSheet.empId] || "")
        .trim()
        .toLowerCase();
      if (id && !sheetByEmployeeId.has(id)) sheetByEmployeeId.set(id, row);
    });
    const delegationByEmployeeId = new Map();
    delegationRows.forEach((row) => {
      const storedEmployeeKey = lookupReferenceId(row[d.empId]);
      const master =
        masterByRowId.get(storedEmployeeKey) ||
        masterByEmployeeId.get(storedEmployeeKey.toLowerCase());
      const id = String(master?.[e.empId] || "")
        .trim()
        .toLowerCase();
      if (id && !delegationByEmployeeId.has(id))
        delegationByEmployeeId.set(id, row);
    });
    if (me.role === "techEd") {
      const myEmployeeId = String(me.user.empId || "")
        .trim()
        .toLowerCase();
      for (const change of normalizedChanges) {
        const master = masterByEmployeeId.get(change.empId.toLowerCase());
        const sheet = sheetByEmployeeId.get(change.empId.toLowerCase());
        const delegation = master
          ? delegationByEmployeeId.get(change.empId.toLowerCase())
          : null;
        const currentTechEd =
          delegation?.[d.appraiserTechEdId] ||
          sheet?.appraiser_tech_ed ||
          sheet?.appraiser_tech_ed1 ||
          master?.appraiser_tech_ed ||
          "";
        const assignedTechEdId = managerEmployeeId(currentTechEd);
        // Delegation scope is based only on the employee's current Tech-ED
        // assignment. A broader screen/access scope must not expose another
        // Tech-ED's team in this facility.
        if (!myEmployeeId || assignedTechEdId !== myEmployeeId) {
          throw new HttpError(
            403,
            "You can change Comp. Managers only for employees mapped to you. Employee " +
              change.empId +
              " is outside your Tech-ED team.",
          );
        }
      }
    } else if (me.role !== "hr") {
      for (const change of normalizedChanges) {
        if (!A.inScope(me, change.empId)) {
          throw new HttpError(
            403,
            "You do not have access to employee " + change.empId + ".",
          );
        }
      }
    }
    const selectedIds = new Set(
      normalizedChanges.map((change) => selectedEmployeeId(change.assignment)),
    );
    for (const id of selectedIds) {
      if (!masterByEmployeeId.has(id)) {
        throw new HttpError(
          422,
          "Selected assignment " +
            id +
            " could not be matched to Employee Master.",
        );
      }
    }

    const existingByMasterId = new Map();
    const existingByEmployeeId = new Map();
    const allRowsByMasterId = new Map();
    const rowRecency = (row) =>
      String(
        row?.updated_at ||
          row?.MODIFIEDTIME ||
          row?.modifiedtime ||
          row?.CREATEDTIME ||
          row?.createdtime ||
          row?.ROWID ||
          "",
      );
    const preferLatest = (map, key, row) => {
      if (!key) return;
      const previous = map.get(key);
      if (!previous || rowRecency(row) >= rowRecency(previous))
        map.set(key, row);
    };
    delegationRows.forEach((row) => {
      const storedKey = lookupReferenceId(row[d.empId]);
      if (!storedKey) return;
      preferLatest(existingByMasterId, storedKey, row);

      const master =
        masterByRowId.get(storedKey) ||
        masterByEmployeeId.get(storedKey.toLowerCase());
      const employeeId = String(master?.[e.empId] || storedKey)
        .trim()
        .toLowerCase();
      preferLatest(existingByEmployeeId, employeeId, row);
      // Keep every row of this employee in this cycle. If duplicates already
      // exist, Save updates all of them so the Delegation screen (first row),
      // Generate (last row) and this Save (latest row) can never disagree.
      const canonicalMasterId = String(
        master?.ROWID ?? master?.rowid ?? storedKey,
      ).trim();
      const sameEmployeeRows = allRowsByMasterId.get(canonicalMasterId) || [];
      sameEmployeeRows.push(row);
      allRowsByMasterId.set(canonicalMasterId, sameEmployeeRows);
    });

    // "EMP001 - Name" label for an Employee ID, Employee_Master ROWID or
    // already-formatted value, so Team Changes reads the same as the grid.
    const personLabel = (value) => {
      const raw = String(value || "").trim();
      if (!raw) return "";
      if (/\s+-\s+/.test(raw)) return raw;
      const person =
        masterByEmployeeId.get(raw.toLowerCase()) || masterByRowId.get(raw);
      if (!person) return raw;
      const id = String(person[e.empId] || "").trim();
      const name = String(person[e.name] || "").trim();
      return id && name ? id + " - " + name : name || id || raw;
    };
    // Snapshot "from" values BEFORE the patches below overwrite the maps.
    const previousByChange = new Map();
    for (const change of normalizedChanges) {
      const master = masterByEmployeeId.get(change.empId.toLowerCase());
      const masterRowId = String(master?.ROWID || master?.rowid || "").trim();
      const delegationRow =
        existingByMasterId.get(masterRowId) ||
        existingByEmployeeId.get(change.empId.toLowerCase());
      const sheetRow = sheetByEmployeeId.get(change.empId.toLowerCase());
      const delegationColumn =
        change.field === "comp" ? d.compManagerId : d.appraiserTechEdId;
      const sheetColumn =
        change.field === "comp" ? "comp_manager" : "appraiser_tech_ed";
      previousByChange.set(
        change,
        personLabel(delegationRow?.[delegationColumn]) ||
          personLabel(sheetRow?.[sheetColumn]) ||
          "",
      );
    }

    const patchByEmployee = new Map();
    for (const change of normalizedChanges) {
      const master = masterByEmployeeId.get(change.empId.toLowerCase());
      if (!master)
        throw new HttpError(
          404,
          "Employee " + change.empId + " was not found in Employee Master.",
        );
      const masterRowId = String(master.ROWID || master.rowid || "").trim();
      if (!masterRowId)
        throw new HttpError(
          422,
          "Employee Master record for " + change.empId + " has no row ID.",
        );
      const key = masterRowId;
      const existing =
        existingByMasterId.get(masterRowId) ||
        existingByEmployeeId.get(change.empId.toLowerCase());
      let entry = patchByEmployee.get(key);
      if (!entry) {
        const patch = {
          cycle_id: cycleId,
          emp_id: masterRowId,
          status: "Active",
          updated_by: me.user.email || me.user.name || "",
          updated_at: nowDT(),
        };
        if (existing)
          patch.ROWID = String(existing.ROWID || existing.rowid || "");
        else {
          patch.previous_comp_manager = "";
          patch.previous_appraiser_tech_ed = "";
        }
        entry = { existing: !!existing, patch, masterRowId };
        patchByEmployee.set(key, entry);
      }
      // Delegation assignment columns are text employee IDs, not display
      // labels. The UI sends "EMP001 - Name"; persist the canonical ID so
      // every reader (including HR refreshes and Appraisal Sheet generation)
      // resolves the same saved assignment consistently.
      const selectedMaster = masterByEmployeeId.get(
        selectedEmployeeId(change.assignment),
      );
      if (!selectedMaster) {
        throw new HttpError(
          422,
          "Selected assignment for " +
            change.empId +
            " could not be matched to Employee Master.",
        );
      }
      entry.patch[
        change.field === "comp" ? d.compManagerId : d.appraiserTechEdId
      ] = String(selectedMaster[e.empId] || "").trim();
      existingByMasterId.set(masterRowId, entry.patch);
    }

    const updates = [];
    const inserts = [];
    for (const entry of patchByEmployee.values()) {
      if (entry.existing) {
        updates.push(entry.patch);
        // Apply the same assignment to any duplicate Delegation rows of this
        // employee and cycle instead of leaving an older row to be read.
        const patchRowId = String(entry.patch.ROWID || "");
        (allRowsByMasterId.get(entry.masterRowId) || []).forEach((row) => {
          const duplicateRowId = String(row.ROWID || row.rowid || "").trim();
          if (duplicateRowId && duplicateRowId !== patchRowId) {
            updates.push({ ...entry.patch, ROWID: duplicateRowId });
          }
        });
      } else inserts.push(entry.patch);
    }
    const table = ap.admin.datastore().table(DELEGATION_DATA_TABLE_ID);
    for (let i = 0; i < updates.length; i += BATCH) {
      await A.whenNotBusy(() => table.updateRows(updates.slice(i, i + BATCH)));
    }
    for (let i = 0; i < inserts.length; i += BATCH) {
      await A.whenNotBusy(() => table.insertRows(inserts.slice(i, i + BATCH)));
    }

    // Saving Delegation must never write Appraisal_Sheet. The explicit
    // Generate Appraisal Sheet action is the only operation that applies these
    // assignments to the current cycle's sheet.
    const sheetUpdates = [];

    if (me.role === "techEd") {
      const sheetUpdatesByRowId = new Map();
      for (const change of normalizedChanges) {
        // Tech-ED can change only Comp. Manager. Ignore all other fields.
        if (change.field !== "comp") continue;
        const employeeKey = change.empId.toLowerCase();
        const existingSheetRow = sheetByEmployeeId.get(employeeKey);
        //Never create an Appraisal_Sheet row from Tech-ED save.
        if (!existingSheetRow) continue;

        const selectedId = selectedEmployeeId(change.assignment);
        const selectedEmployee = masterByEmployeeId.get(selectedId);

        if (!selectedEmployee) {
          throw new HttpError(
            422,
            `Comp. Manager for ${change.empId} could not be matched to Employee Master.`,
          );
        }

        const sheetRowId = String(
          existingSheetRow.ROWID || existingSheetRow.rowid || "",
        ).trim();

        if (!sheetRowId) continue;

        sheetUpdatesByRowId.set(sheetRowId, {
          ROWID: sheetRowId,
          comp_manager: String(selectedEmployee[e.empId] || "").trim(),
        });
      }

      sheetUpdates.push(...sheetUpdatesByRowId.values());

      const sheetTable = ap.admin.datastore().table(APPRAISAL_SHEET_TABLE_ID);

      for (let i = 0; i < sheetUpdates.length; i += BATCH) {
        await A.whenNotBusy(() =>
          sheetTable.updateRows(sheetUpdates.slice(i, i + BATCH)),
        );
      }
    }

    // Record who moved from where to where, for the Team Changes screen.
    const changedAt = nowDT();
    const changeBatch = "delegation:" + cycleId + ":" + Date.now();
    const cycleLabel = String(
      cycles[0]?.[SETTINGS.cycle.nameColumn] || "",
    ).trim();
    const teamChangesLogged = await recordTeamChanges(
      ap,
      normalizedChanges.map((change) => {
        const master = masterByEmployeeId.get(change.empId.toLowerCase());
        const selected = masterByEmployeeId.get(
          selectedEmployeeId(change.assignment),
        );
        return {
          emp_id: String(master?.[e.empId] || change.empId).trim(),
          employee_name: String(master?.[e.name] || "").trim(),
          field_name:
            change.field === "comp" ? "comp_manager" : "appraiser_tech_ed",
          old_value: previousByChange.get(change) || "",
          new_value: selected
            ? personLabel(String(selected[e.empId] || "").trim())
            : change.assignment,
          changed_by: me.user.email || me.user.name || "",
          changed_at: changedAt,
          batch_id: changeBatch,
          appraisal_year: cycleLabel,
        };
      }),
    );

    try {
      await A.bumpVersion(
        ap.admin,
        me.user.email || "",
        "Delegation saved for " + normalizedChanges.length + " assignment(s)",
      );
    } catch (error) {
      console.error("Delegation saved; access version refresh failed:", error);
    }
    send(res, {
      cycleId,
      savedTo: "Delegation",
      saved: normalizedChanges.length,
      employeesUpdated: patchByEmployee.size,
      inserted: inserts.length,
      updated: updates.length,
      sheetRowsUpdated: sheetUpdates.length,
      teamChangesLogged,
    });
  }),
);

/* GET /delegation/changes?cycleId= — Team Changes feed.
   Delegation saves (and approved Tech-Ed requests) are logged in
   Appraisal_Audit with source "Delegation". HR sees every change; Tech-Ed
   and Comp Manager see only the employees in their scope, or moves into /
   out of their own team (matched on the manager label). */
app.get(
  "/delegation/changes",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await A.check(ap.user, ap.admin);
    if (me.denied) throw me.denied;
    if (!["hr", "techEd", "compMgr"].includes(me.role)) {
      throw new HttpError(403, "You do not have access to Team Changes.");
    }
    let cycleId = String(req.query.cycleId || "").trim();
    if (!cycleId)
      cycleId = String((await A.activeCycleId(ap.admin.zcql())) || "").trim();
    if (!cycleId || !/^\d{1,30}$/.test(cycleId)) {
      send(res, { changes: [], cycleId: "" });
      return;
    }
    const zcql = ap.admin.zcql();
    const rows = await selectAll(
      zcql,
      AUDIT_TABLE_NAME,
      "source = '" + q(TEAM_CHANGE_SOURCE) + "'",
    );
    const prefix = "delegation:" + cycleId + ":";
    const myEmpId = String(me.user.empId || "")
      .trim()
      .toLowerCase();
    const myName = String(me.user.name || "")
      .trim()
      .toLowerCase();
    const mentionsMe = (label) => {
      const text = String(label || "")
        .trim()
        .toLowerCase();
      if (!text) return false;
      const id = (text.split(/\s+-\s+/)[0] || "").trim();
      return (
        (myEmpId && id === myEmpId) || (myName && text.endsWith(" - " + myName))
      );
    };
    const changes = rows
      .filter((row) => String(row.batch_id || "").startsWith(prefix))
      .filter((row) => TEAM_CHANGE_FIELDS[String(row.field_name || "")])
      .filter((row) => {
        if (me.role === "hr") return true;
        const empId = String(row.emp_id || "").trim();
        let inScope = false;
        try {
          inScope = A.inScope(me, empId);
        } catch (_) {}
        return (
          inScope || mentionsMe(row.old_value) || mentionsMe(row.new_value)
        );
      })
      .map((row) => ({
        id: String(row.ROWID || row.rowid || ""),
        date: String(row.changed_at || "").slice(0, 10),
        at: String(row.changed_at || ""),
        empId: String(row.emp_id || ""),
        name: String(row.employee_name || row.emp_id || ""),
        field: String(row.field_name || ""),
        fieldLabel: TEAM_CHANGE_FIELDS[String(row.field_name || "")],
        from: String(row.old_value || ""),
        to: String(row.new_value || ""),
        by: String(row.changed_by || ""),
      }))
      .sort((x, y) => String(y.at).localeCompare(String(x.at)));
    send(res, { changes, cycleId });
  }),
);
// Unexpected failures in Generate Delegation are returned with their reason (rule messages
// are untouched) so the screen can say what went wrong instead of "Server error".
const withReason = (label, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error(label, err);
    throw new HttpError(
      500,
      label + ": " + ((err && err.message) || "unexpected error"),
    );
  }
};
app.post(
  "/delegation/fill",
  asyncRoute(
    withReason("Delegation generation failed", async (req, res) => {
      const ap = apps(req);
      const me = await requireHRorLocationHR(ap);
      const zcql = ap.admin.zcql(),
        ds = ap.admin.datastore();
      const body = req.body || {};
      const cycleId = String(body.cycleId || "").trim();
      const replace = bool(body.replace);
      if (!cycleId || !/^\d{1,30}$/.test(cycleId))
        throw new HttpError(422, "Pick a cycle.");
      const c = SETTINGS.cycle,
        d = SETTINGS.delegation,
        e = SETTINGS.employeeMaster,
        s = SETTINGS.appraisalSheet;
      const cyc = await selectAll(zcql, c.table, c.idColumn + " = " + cycleId);
      if (!cyc.length) throw new HttpError(404, "Cycle not found.");
      if (me.role === "locationHr") {
        const lookupText = (value) => {
          if (value == null) return "";
          if (typeof value === "object") {
            return lookupText(value.ROWID ?? value.rowid ?? value.id ?? value.value ?? value.display_value ?? value.name ?? "");
          }
          return String(value).trim();
        };
        const cycleLocation = lookupText(cyc[0].location ?? cyc[0].location_id ?? cyc[0].cycle_location ?? cyc[0].location_name);
        const assignedLocation = lookupText(me.assignedLocation);
        let sameLocation = Boolean(cycleLocation && assignedLocation && norm(cycleLocation) === norm(assignedLocation));
        if (!sameLocation) {
          const locationRows = await selectAll(zcql, "Location_Master").catch(() => []);
          const resolveLocationId = (value) => {
            const raw = lookupText(value);
            const row = locationRows.find((item) =>
              lookupText(item.ROWID || item.rowid || item.id) === raw ||
              norm(item.location_name || item.name || "") === norm(raw) ||
              norm(item.location_code || "") === norm(raw)
            );
            return row ? lookupText(row.ROWID || row.rowid || row.id) : raw;
          };
          sameLocation = norm(resolveLocationId(cycleLocation)) === norm(resolveLocationId(assignedLocation));
        }
        if (!sameLocation)
          throw new HttpError(403, "Location HR can generate Delegation only for the assigned location.");
      }

      // Read the two cycle-scoped tables first. Appraisal_Sheet is historical
      // and grows every cycle, so it must never be scanned wholesale here.
      const [existing, eligibilityRows, emRows] = await Promise.all([
        selectAll(zcql, d.table, d.cycleColumn + " = '" + q(cycleId) + "'"),
        selectAll(
          zcql,
          "Eligibility_List",
          "appraisal_cycle_id = '" + q(cycleId) + "'",
        ),
        selectAll(zcql, e.table),
      ]);

      // Eligibility_List.emp_id is normally the business employee ID. Older
      // rows/imports can hold the Employee_Master lookup ROWID instead, while
      // employee_master_id is the explicit lookup column. Resolve all supported
      // forms to the canonical Employee_Master emp_id before building the roster.
      const masterByEmpId = new Map();
      const masterByRowId = new Map();
      emRows.forEach((master) => {
        const empId = String(master[e.empId] || "").trim();
        const rowId = String(master.ROWID || master.rowid || "").trim();
        if (empId) masterByEmpId.set(norm(empId), master);
        if (rowId) masterByRowId.set(rowId, master);
      });
      const eligibleStatus = (row) => {
        // Eligibility_List rows can contain both the current and legacy status
        // aliases. Prefer the first populated value, not merely the first
        // truthy property: an empty primary column must not hide "Eligible".
        const raw = [
          row?.eligibility_status,
          row?.eligible_status,
          row?.eligibility,
          row?.eligible,
        ].find(
          (value) =>
            value !== undefined &&
            value !== null &&
            String(value).trim() !== "",
        );
        const normalized = String(raw || "")
          .trim()
          .toLowerCase()
          .replace(/[ _-]+/g, "");
        return ["eligible", "yes", "true", "1"].includes(normalized);
      };
      const requestedEligibleIds = Array.from(
        new Set(
          eligibilityRows
            .filter(eligibleStatus)
            .map((row) => {
              const empRef = String(row.emp_id || "").trim();
              const masterRef = String(row.employee_master_id || "").trim();
              const master =
                masterByEmpId.get(norm(empRef)) ||
                masterByRowId.get(empRef) ||
                masterByRowId.get(masterRef) ||
                masterByEmpId.get(norm(masterRef));
              // A stale Eligible decision must never generate Delegation
              // for an employee who is currently Inactive in Employee_Master.
              const masterStatus = String(
                master?.emp_status ?? master?.status ?? "Active",
              )
                .trim()
                .toLowerCase();
              if (!master || masterStatus !== "active") return "";
              // Keep the business employee ID as a final lookup key. This also
              // covers rows whose optional lookup reference was not populated.
              const canonicalId = master[e.empId] || empRef;
              return masterByEmpId.has(norm(canonicalId))
                ? norm(canonicalId)
                : "";
            })
            .filter(Boolean),
        ),
      );
      if (!requestedEligibleIds.length) {
        throw new HttpError(
          422,
          "No employees are marked Eligible for this cycle. Apply the eligibility criteria first.",
        );
      }

      // Keep Employee_Master for manager-name resolution, but query Appraisal_Sheet
      // only for this cycle's eligible employees. The previous fallback fetched
      // every historical appraisal row when cycle-column filters returned none.
      // ZCQL allows at most 10 conditions in a WHERE clause (selectAll adds one more for
      // paging), so one condition per employee cannot be used. Look employees up with IN
      // lists (a single condition each); if IN is not accepted, fall back to OR groups of 8.
      const selectSheetRows = async () => {
        const out = [];
        const IN_CHUNK = 25,
          OR_CHUNK = 8;
        for (let i = 0; i < requestedEligibleIds.length; i += IN_CHUNK) {
          const ids = requestedEligibleIds.slice(i, i + IN_CHUNK);
          try {
            const where =
              s.empId +
              " IN (" +
              ids.map((id) => "'" + q(id) + "'").join(", ") +
              ")";
            out.push(...(await selectAll(zcql, s.table, where)));
          } catch (err) {
            console.error("sheet IN lookup failed, using OR groups", err);
            for (let j = 0; j < ids.length; j += OR_CHUNK) {
              const where = ids
                .slice(j, j + OR_CHUNK)
                .map((id) => s.empId + " = '" + q(id) + "'")
                .join(" OR ");
              out.push(...(await selectAll(zcql, s.table, where)));
            }
          }
        }
        return out;
      };
      const sheetRows = await selectSheetRows();
      // Employee_Master indexes
      const em = {},
        byName = {};
      emRows.forEach((r) => {
        const id = String(r[e.empId] || "").trim();
        if (!id) return;
        em[norm(id)] = { id, row: r };
        const k = nameKey(r[e.name]);
        if (k) (byName[k] = byName[k] || new Set()).add(id);
      });
      const sheet = {}; // last Appraisal_Sheet row per employee
      sheetRows.forEach((r) => {
        const id = String(r[s.empId] || "").trim();
        if (id) sheet[norm(id)] = r;
      });

      const unmatchedTech = new Map(),
        unmatchedComp = new Map(),
        ambiguousComp = new Map();
      const canon = (id) =>
        em[norm(id)] ? em[norm(id)].id : String(id).trim().toUpperCase();
      function techEdOf(empKey) {
        const raw = String(
          (em[empKey] && em[empKey].row.appraiser_tech_ed) ||
            (sheet[empKey] && sheet[empKey].appraiser_tech_ed) ||
            "",
        ).trim();
        if (!raw) return "";
        const mm = raw.match(EMP_REF_RE);
        if (mm) return canon(mm[1]);
        if (em[norm(raw)]) return em[norm(raw)].id; // a bare emp id
        tally(unmatchedTech, raw, { value: raw });
        return "";
      }
      function compMgrOf(empKey) {
        const raw = String(
          (sheet[empKey] && sheet[empKey].comp_manager) ||
            (em[empKey] &&
              (em[empKey].row.director || em[empKey].row.comp_manager)) ||
            "",
        ).trim();
        if (!raw) return "";
        const mm = raw.match(EMP_REF_RE);
        if (mm) return canon(mm[1]);
        if (em[norm(raw)]) return em[norm(raw)].id;
        const k = nameKey(raw.replace(EMP_REF_RE, ""));
        const hits = k && byName[k] ? Array.from(byName[k]) : [];
        if (hits.length === 1) return hits[0];
        if (hits.length > 1) {
          tally(ambiguousComp, raw, { name: raw, candidates: hits });
          return "";
        }
        tally(unmatchedComp, raw, { name: raw });
        return "";
      }

      // Delegation must be generated only from the active cycle's explicit
      // Eligibility_List decisions. Ignore inactive employees and any employee
      // without an Eligible decision; do not fall back to the full master roster.
      const eligibleIds = new Set(
        eligibilityRows
          .filter(eligibleStatus)
          .map((row) => {
            const empRef = String(row.emp_id || "").trim();
            const masterRef = String(row.employee_master_id || "").trim();
            const master =
              masterByEmpId.get(norm(empRef)) ||
              masterByRowId.get(empRef) ||
              masterByRowId.get(masterRef) ||
              masterByEmpId.get(norm(masterRef));
            const canonicalId = master ? master[e.empId] : empRef;
            return masterByEmpId.has(norm(canonicalId))
              ? norm(canonicalId)
              : "";
          })
          .filter(
            (id) =>
              id &&
              em[id] &&
              String(
                [em[id].row[e.status], em[id].row.status].find(
                  (value) =>
                    value !== undefined &&
                    value !== null &&
                    String(value).trim() !== "",
                ) || "Active",
              )
                .trim()
                .toLowerCase() === "active",
          ),
      );
      // Never replace a cycle's Delegation with an empty list.
      if (!eligibleIds.size)
        throw new HttpError(
          422,
          "No active employees are marked Eligible for this cycle. Apply the eligibility criteria first.",
        );
      const keys = Array.from(eligibleIds);
      // Delegation.emp_id is a lookup to Employee_Master and is stored as
      // the Employee_Master ROWID, while the fill keys above are employee IDs
      // such as EMP001. Index existing rows by the canonical employee ID so
      // repeated POST /delegation/fill calls with replace:false are idempotent.
      const employeeIdByMasterRowId = new Map();
      emRows.forEach((employee) => {
        const rowId = String(employee.ROWID || employee.rowid || "").trim();
        const employeeId = String(employee[e.empId] || "").trim();
        if (rowId && employeeId) {
          employeeIdByMasterRowId.set(rowId, employeeId);
        }
      });
      const existingBy = {};
      const duplicateExistingRowIds = [];
      const rowFreshness = (row) =>
        String(row.MODIFIEDTIME || row.CREATEDTIME || row.ROWID || "");
      existing.forEach((row) => {
        const storedEmployeeRef = String(row[d.empId] || "").trim();
        const canonicalEmployeeId =
          employeeIdByMasterRowId.get(storedEmployeeRef) ||
          (em[norm(storedEmployeeRef)] && em[norm(storedEmployeeRef)].id) ||
          storedEmployeeRef;
        const key = norm(canonicalEmployeeId);
        if (!key) return;
        const prior = existingBy[key];
        if (!prior) {
          existingBy[key] = row;
          return;
        }
        // Keep the newest row for this employee/cycle and remove stale duplicates.
        // This also repairs duplicates created by earlier non-idempotent fill calls.
        if (rowFreshness(row) > rowFreshness(prior)) {
          duplicateExistingRowIds.push(
            String(prior.ROWID || prior.rowid || "").trim(),
          );
          existingBy[key] = row;
        } else {
          duplicateExistingRowIds.push(
            String(row.ROWID || row.rowid || "").trim(),
          );
        }
      });
      const staleDuplicateIds = duplicateExistingRowIds.filter(Boolean);
      if (!replace && staleDuplicateIds.length) {
        await deleteMany(ds.table("74008000000036124"), staleDuplicateIds);
      }
      const at = nowDT();
      let techSet = 0,
        compSet = 0,
        skipped = 0,
        selfCleared = 0;
      const rows = [];
      keys.forEach((k) => {
        if (!replace && existingBy[k]) {
          skipped++;
          return;
        }
        const empId = em[k] ? em[k].id : String(sheet[k][s.empId]).trim();
        // Nobody appraises themselves. A self-assignment (e.g. Employee Master
        // names the employee as their own Tech-ED) falls back to the employee's
        // Employee Master director / Comp Manager; if that is also the employee,
        // or blank, the field is left empty for HR to assign.
        const isSelf = (id) => Boolean(id) && norm(id) === norm(empId);
        const masterRef = (raw) => {
          const text = String(raw || "").trim();
          if (!text) return "";
          const mm = text.match(EMP_REF_RE);
          if (mm) return canon(mm[1]);
          return em[norm(text)] ? em[norm(text)].id : "";
        };
        const masterRow = (em[k] && em[k].row) || {};
        let t = techEdOf(k),
          cm = compMgrOf(k);
        if (isSelf(t)) {
          const fallback =
            masterRef(masterRow.director) || masterRef(masterRow.comp_manager);
          t = isSelf(fallback) ? "" : fallback;
          selfCleared++;
        }
        if (isSelf(cm)) {
          const fallback =
            masterRef(masterRow.comp_manager) || masterRef(masterRow.director);
          cm = isSelf(fallback) ? "" : fallback;
          selfCleared++;
        }
        if (t) techSet++;
        if (cm) compSet++;
        // Delegation.cycle_id and Delegation.emp_id are lookup fields.
        // Store their Data Store ROWIDs; assignment columns are plain varchar fields
        // and store the selected employees' employee IDs.
        const employeeMasterRowId = String(
          (em[k] && (em[k].row.ROWID || em[k].row.rowid)) || "",
        ).trim();
        if (!employeeMasterRowId) {
          skipped++;
          return;
        }
        rows.push({
          [d.cycleColumn]: cycleId,
          [d.empId]: employeeMasterRowId,
          [d.compManagerId]: cm,
          [d.appraiserTechEdId]: t,
          director: String(
            (() => {
              const masterRow = (em[k] && em[k].row) || {};
              const directorKey = Object.keys(masterRow).find((key) =>
                [
                  "director",
                  "director_name",
                  "director name",
                  "director_full_name",
                ].includes(key.trim().toLowerCase()),
              );
              return directorKey ? masterRow[directorKey] : "";
            })() || "",
          ).trim(),
          previous_comp_manager: "",
          previous_appraiser_tech_ed: "",
          status: "Active",
          updated_by: me.user.email,
          updated_at: at,
        });
      });

      if (!rows.length) {
        throw new HttpError(
          422,
          "No Delegation rows could be prepared. The eligible employees could not be matched to active Employee Master records. Existing Delegation rows were left untouched.",
        );
      }

      const t = ds.table("74008000000036124");
      let deleted = 0,
        inserted = [];
      if (replace && existing.length) {
        await deleteMany(
          t,
          existing.map((r) => r.ROWID),
        );
        deleted = existing.length;
      }
      try {
        inserted = await insertMany(t, rows);
      } catch (err) {
        // best effort: undo partial insert and put the old rows back
        try {
          const mine = await selectAll(
            zcql,
            d.table,
            d.cycleColumn + " = '" + q(cycleId) + "'",
          );
          const old = new Set(existing.map((r) => String(r.ROWID)));
          await deleteMany(
            t,
            mine.filter((r) => !old.has(String(r.ROWID))).map((r) => r.ROWID),
          );
          if (replace && existing.length)
            await insertMany(t, existing.map(strip));
        } catch (e2) {
          console.error("delegation fill undo failed", e2);
        }
        console.error("delegation fill failed", err);
        throw new HttpError(
          500,
          "Saving Delegation failed; the previous rows were restored. Please try again.",
        );
      }
      const version = await A.bumpVersion(
        ap.admin,
        me.user.email,
        "Delegation filled for cycle " + cycleId,
      );
      send(res, {
        cycleId,
        replace,
        employees: keys.length,
        inserted: inserted.length || rows.length,
        deleted,
        skipped,
        techEdSet: techSet,
        compManagerSet: compSet,
        // Self-assignments replaced by the director / Comp Manager (or left empty).
        selfAssignmentsCleared: selfCleared,
        unmatched: {
          techEd: Array.from(unmatchedTech.values()),
          compManager: Array.from(unmatchedComp.values()),
        },
        ambiguous: { compManager: Array.from(ambiguousComp.values()) },
        version,
      });
    }),
  ),
);

/* Global HR assigns system locations to Catalyst Location HR users.
   employee_id is a lookup to Employee_Master and must contain that row's ROWID.
   Split in two so the Access screen can queue the change as "pending" and write it
   only on Apply: resolveLocationHrAssignment() validates and writes nothing,
   commitLocationHrAssignment() does the writes + audit row. */
const LOCATION_HR_TABLE = "Location_HR_DetailsTable";
const LOCATION_HR_TABLE_ID_FALLBACK = "74008000000568347";

// Find the real Location HR table in THIS Catalyst environment. Table names/ids
// differ per environment, so list the datastore's tables and match, instead of
// trusting one hard-coded name or id. Returns { name, id } or throws with the
// list of tables that do exist.
let locationHrTableCache = null;
async function locationHrTable(adm) {
  if (locationHrTableCache) return locationHrTableCache;
  const compact = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let tables = [];
  try {
    tables = (await adm.datastore().getAllTables()) || [];
  } catch (e) {
    console.error("getAllTables failed", e);
  }
  const info = (t) => ({
    name: String(t.table_name || t.tableName || t.name || ""),
    id: String(t.table_id || t.tableId || t.id || ""),
  });
  const list = tables.map(info);
  const want = compact(process.env.LOCATION_HR_TABLE || LOCATION_HR_TABLE);
  const hit =
    list.find((t) => compact(t.name) === want) ||
    list.find((t) => t.id === (process.env.LOCATION_HR_TABLE_ID || LOCATION_HR_TABLE_ID_FALLBACK)) ||
    list.find((t) => /location/.test(compact(t.name)) && /hr/.test(compact(t.name)));
  if (hit) return (locationHrTableCache = hit);
  if (!list.length)
    return { name: LOCATION_HR_TABLE, id: LOCATION_HR_TABLE_ID_FALLBACK };
  throw new HttpError(
    500,
    "Could not find the Location HR table. Tables in this environment: " +
      list.map((t) => t.name).join(", "),
  );
}

async function resolveLocationHrAssignmentRaw(ap, emailInput, locationInput) {
  const email = String(emailInput || "")
    .trim()
    .toLowerCase();
  let location = String(locationInput || "").trim();
  if (!email || email.length > 254)
    throw new HttpError(422, "Choose a Location HR user.");
  const users = await catalystUsers(ap.admin);
  const catalystUser = (users || []).find(
    (u) => String(u.email || "").toLowerCase() === email,
  );
  if (
    !catalystUser ||
    String(catalystUser.role || "")
      .trim()
      .toLowerCase() !== "location hr"
  )
    throw new HttpError(
      403,
      "Only Catalyst users with the Location HR role can be assigned.",
    );
  const masters = await selectAll(
    ap.admin.zcql(),
    SETTINGS.employeeMaster.table,
  );
  const employee = masters.find(
    (row) =>
      String(row[SETTINGS.employeeMaster.email] || "")
        .trim()
        .toLowerCase() === email,
  );
  const employeeRowId = String(
    (employee && (employee.ROWID || employee.rowid)) || "",
  ).trim();
  if (location) {
    const locations = await selectAll(ap.admin.zcql(), "Location_Master");
    const matchedLocation = locations.find(
      (row) =>
        String(row.location_name || "")
          .trim()
          .toLowerCase() === location.toLowerCase() ||
        String(row.location_code || "")
          .trim()
          .toLowerCase() === location.toLowerCase(),
    );
    if (
      !matchedLocation ||
      String(matchedLocation.status || "Active")
        .trim()
        .toLowerCase() === "inactive"
    )
      throw new HttpError(
        422,
        "Choose an active location from Location Master.",
      );
    location = String(
      matchedLocation.location_name || matchedLocation.location_code || "",
    ).trim();
  }
  if (!employeeRowId)
    throw new HttpError(
      422,
      "This Location HR login must match an Employee Master record before a location can be assigned.",
    );
  if (
    String(employee[SETTINGS.employeeMaster.status] || "")
      .trim()
      .toLowerCase() !==
    String(SETTINGS.employeeMaster.activeValue || "Active")
      .trim()
      .toLowerCase()
  )
    throw new HttpError(
      422,
      "Only an active Employee Master user can be assigned as Location HR.",
    );
  return { email, location, employeeRowId };
}

async function commitLocationHrAssignmentRaw(ap, me, plan, reason, batchId) {
  const { email, location, employeeRowId } = plan;
  // Open the table by NAME. A hard-coded numeric table id only exists in one
  // Catalyst environment and made this endpoint fail with HTTP 500 elsewhere.
  const found = await locationHrTable(ap.admin);
  const table = ap.admin.datastore().table(found.id || found.name);
  const rows = await selectAll(ap.admin.zcql(), found.name);
  const matchingAssignments = rows
    .filter((row) => {
      const value = row.employee_id;
      const rowId =
        value && typeof value === "object"
          ? value.ROWID || value.rowid || value.id || value.value
          : value;
      return String(rowId || "").trim() === employeeRowId;
    })
    .sort(
      (left, right) =>
        Number(right.ROWID || right.rowid || 0) -
        Number(left.ROWID || left.rowid || 0),
    );
  const existing = matchingAssignments[0] || null;
  const previousLocation = String(
    (existing && existing.assigned_location) || "",
  ).trim();
  if (previousLocation === location) return { email, location, changed: false };
  if (!location) {
    for (const row of matchingAssignments)
      if (row.ROWID || row.rowid) await table.deleteRow(row.ROWID || row.rowid);
  } else {
    const record = {
      employee_id: employeeRowId,
      assigned_location: location,
      assigned_by: me.user.email || "",
      updated_at: nowDT(),
    };
    if (existing && (existing.ROWID || existing.rowid)) {
      const existingId = existing.ROWID || existing.rowid;
      await table.updateRow(Object.assign({ ROWID: existingId }, record));
      for (const duplicate of matchingAssignments.slice(1))
        if (duplicate.ROWID || duplicate.rowid)
          await table.deleteRow(duplicate.ROWID || duplicate.rowid);
    } else {
      await table.insertRow(record);
    }
  }
  await ap.admin
    .datastore()
    .table(T.log)
    .insertRow({
      changed_at: nowDT(),
      changed_by: me.user.email || "",
      kind: "locationHrAssignment",
      target: email,
      role: "Location HR",
      old_value: previousLocation,
      new_value: location,
      reason:
        reason ||
        (location
          ? "Global HR assigned Location HR location"
          : "Global HR removed Location HR location"),
      batch_id: batchId || "LHR" + Date.now(),
    });
  return { email, location, changed: true };
}

// Unexpected failures (a missing column, a bad value, a Catalyst error) used to
// surface only as "Server error". Log them and return the real reason instead.
async function withLocationHrError(step, fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error("Location HR assignment (" + step + ") failed", err);
    const detail = String(
      (err && (err.message || err.description || err.code)) ||
        (typeof err === "string" ? err : JSON.stringify(err || "")),
    ).slice(0, 300);
    throw new HttpError(
      500,
      "Location HR assignment failed while " + step + ": " + detail,
    );
  }
}
const resolveLocationHrAssignment = (ap, email, location) =>
  withLocationHrError("checking the user and location", () =>
    resolveLocationHrAssignmentRaw(ap, email, location),
  );
const commitLocationHrAssignment = (ap, me, plan, reason, batchId) =>
  withLocationHrError("saving to " + LOCATION_HR_TABLE, () =>
    commitLocationHrAssignmentRaw(ap, me, plan, reason, batchId),
  );

// Direct endpoint (kept for API callers). The Access screen itself now sends
// "locAssign" changes through POST /apply so a reason is required first.
app.post(
  "/location-hr/assignment",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const body = req.body || {};
    const plan = await resolveLocationHrAssignment(
      ap,
      body.email,
      body.location,
    );
    const result = await commitLocationHrAssignment(
      ap,
      me,
      plan,
      String(body.reason || "").trim().slice(0, 500),
    );
    if (result.changed)
      await A.bumpVersion(
        ap.admin,
        me.user.email,
        plan.location
          ? "Location HR assigned to " + plan.location
          : "Location HR assignment removed",
      );
    send(res, { email: plan.email, location: plan.location });
  }),
);

/* ---------------------------------------------------------------------
   Add User (Access → User tab → "Add User")
   HR picks an Employee Master person; the login is created in Catalyst
   Authentication with the "App User" role. The email may be corrected in the
   popup — on confirm it is saved to Employee_Master permanently.
   --------------------------------------------------------------------- */
const EMPLOYEE_MASTER_TABLE_ID = "74008000000035727";
// "App User" role id (Authentication → Roles). Ids differ per environment, so the
// role is looked up by name first; APP_USER_ROLE_ID / this id are the fallback.
const APP_USER_ROLE_NAME = "App User";
const APP_USER_ROLE_ID_FALLBACK = "74008000000027011";
const EMAIL_RE = /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]+$/;

async function appUserRoleId(adm) {
  try {
    const roles = await adm.userManagement().getAllRoles();
    const hit = (Array.isArray(roles) ? roles : []).find(
      (r) =>
        String(r.role_name || "")
          .trim()
          .toLowerCase() === APP_USER_ROLE_NAME.toLowerCase(),
    );
    if (hit && hit.role_id) return String(hit.role_id);
  } catch (e) {
    // fall through to the configured id
  }
  return String(process.env.APP_USER_ROLE_ID || APP_USER_ROLE_ID_FALLBACK);
}

function splitName(full, fallback) {
  const parts = String(full || "")
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .filter(Boolean);
  if (!parts.length) return { first: fallback, last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

/* GET /users/employee-search?q= — Employee Master people matching a name or ID.
   Existing Catalyst users are returned with exists:true so the popup can grey them out. */
app.get(
  "/users/employee-search",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    await requireHR(ap);
    const term = String((req.query && req.query.q) || "")
      .trim()
      .toLowerCase();
    if (term.length < 2) return send(res, { results: [] });
    const users = await catalystUsers(ap.admin);
    if (users === null)
      throw new HttpError(
        503,
        "Could not read the existing login users from Catalyst. Please try again.",
      );
    const loginEmails = new Set(
      users.map((u) => String(u.email || "").toLowerCase()).filter(Boolean),
    );
    const e = SETTINGS.employeeMaster;
    const masters = await selectAll(ap.admin.zcql(), e.table);
    const results = [];
    for (const row of masters) {
      const p = A.emRow(row);
      if (!p.empId) continue;
      const hay = (String(p.name) + " " + p.empId).toLowerCase();
      if (hay.indexOf(term) < 0) continue;
      const exists = !!p.email && loginEmails.has(p.email);
      results.push({
        empId: p.empId,
        name: String(p.name || p.empId),
        email: p.email,
        active: p.active,
        exists,
      });
    }
    // Names that start with the search text first, then alphabetical.
    results.sort((a, b) => {
      const as =
        a.name.toLowerCase().startsWith(term) ||
        a.empId.toLowerCase().startsWith(term)
          ? 0
          : 1;
      const bs =
        b.name.toLowerCase().startsWith(term) ||
        b.empId.toLowerCase().startsWith(term)
          ? 0
          : 1;
      return as - bs || a.name.localeCompare(b.name);
    });
    send(res, { results: results.slice(0, 20) });
  }),
);

/* Find one Catalyst login by user id (and check the email matches). */
async function findLogin(ap, userId, email) {
  const users = await catalystUsers(ap.admin);
  if (users === null)
    throw new HttpError(
      503,
      "Could not read the login users from Catalyst. Please try again.",
    );
  const id = String(userId || "").trim();
  const mail = String(email || "")
    .trim()
    .toLowerCase();
  const hit = users.find(
    (u) => (id && u.id === id) || (!id && mail && u.email === mail),
  );
  if (!hit || !hit.id)
    throw new HttpError(
      404,
      "This user was not found in Catalyst Authentication.",
    );
  return hit;
}
async function logUserChange(ap, me, kind, target, oldValue, newValue, reason) {
  try {
    await ap.admin
      .datastore()
      .table(T.log)
      .insertRow({
        changed_at: nowDT(),
        changed_by: me.user.email || "",
        kind,
        target,
        role: "",
        old_value: oldValue,
        new_value: newValue,
        reason,
        batch_id: "USR" + Date.now(),
      });
    await A.bumpVersion(ap.admin, me.user.email, reason);
  } catch (err) {
    console.error(
      "User change audit/version write failed (change was made):",
      err,
    );
  }
}

/* POST /users/status { userId, email, active } — enable / disable the Catalyst login. HR Admin only. */
app.post(
  "/users/status",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const body = req.body || {};
    const active = body.active === true || body.active === "true";
    const target = await findLogin(ap, body.userId, body.email);
    if (
      target.email &&
      target.email === String(me.user.email || "").toLowerCase()
    )
      throw new HttpError(403, "You cannot deactivate your own login.");
    try {
      await ap.admin
        .userManagement()
        .updateUserStatus(target.id, active ? "enable" : "disable");
    } catch (err) {
      console.error("updateUserStatus failed:", err);
      throw new HttpError(
        502,
        "Could not change the user status in Catalyst Authentication.",
      );
    }
    await logUserChange(
      ap,
      me,
      "userStatus",
      target.email,
      target.active ? "Active" : "Inactive",
      active ? "Active" : "Inactive",
      "Global HR set " + target.email + (active ? " active" : " inactive"),
    );
    send(res, { email: target.email, active });
  }),
);

/* POST /users/delete { userId, email } — delete the Catalyst login. HR Admin only. */
app.post(
  "/users/delete",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const body = req.body || {};
    const target = await findLogin(ap, body.userId, body.email);
    if (
      target.email &&
      target.email === String(me.user.email || "").toLowerCase()
    )
      throw new HttpError(403, "You cannot delete your own login.");
    try {
      await ap.admin.userManagement().deleteUser(target.id);
    } catch (err) {
      console.error("deleteUser failed:", err);
      throw new HttpError(
        502,
        "Could not delete the user in Catalyst Authentication.",
      );
    }
    await logUserChange(
      ap,
      me,
      "userDeleted",
      target.email,
      target.role || "",
      "",
      "Global HR deleted the login " + target.email,
    );
    send(res, { email: target.email });
  }),
);

/* POST /users/add { empId, email } — HR Admin only. */
app.post(
  "/users/add",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const body = req.body || {};
    const empId = String(body.empId || "").trim();
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const roleKey = String(body.roleKey || "").trim();
    if (!empId) throw new HttpError(422, "Choose an employee.");
    if (!roleKey) throw new HttpError(422, "Choose an application role.");
    if (!email || email.length > 254 || !EMAIL_RE.test(email))
      throw new HttpError(422, "Enter a valid email address.");

    const e = SETTINGS.employeeMaster;
    const zcql = ap.admin.zcql();
    const rows = await selectAll(
      zcql,
      e.table,
      e.empId + " = '" + q(empId) + "'",
    );
    const master = rows.find(
      (r) =>
        String(r[e.empId] || "")
          .trim()
          .toLowerCase() === empId.toLowerCase(),
    );
    if (!master)
      throw new HttpError(
        404,
        "Employee " + empId + " was not found in Employee Master.",
      );
    const person = A.emRow(master);
    if (!person.rowId)
      throw new HttpError(422, "Employee Master record has no row ID.");
    if (!person.active)
      throw new HttpError(
        422,
        "Only an active Employee Master employee can be added as a user.",
      );

    const users = await catalystUsers(ap.admin);
    if (users === null)
      throw new HttpError(
        503,
        "Could not read the existing login users from Catalyst. Please try again.",
      );
    const loginEmails = new Set(
      users.map((u) => String(u.email || "").toLowerCase()).filter(Boolean),
    );
    if (
      loginEmails.has(email) ||
      (person.email && loginEmails.has(person.email))
    )
      throw new HttpError(
        409,
        person.name + " is already a user of this application.",
      );

    const previousEmail = person.email;
    const emailChanged = email !== previousEmail;
    if (emailChanged) {
      // One email = one person: the login is matched to Employee Master by email.
      const clash = (
        await selectAll(zcql, e.table, e.email + " = '" + q(email) + "'")
      ).find((r) => String(r.ROWID || r.rowid || "").trim() !== person.rowId);
      if (clash)
        throw new HttpError(
          409,
          "This email already belongs to " +
            String(clash[e.name] || clash[e.empId]) +
            " in Employee Master.",
        );
    }

    const [roleId, appRoles] = await Promise.all([
      appUserRoleId(ap.admin),
      A.loadRoles(zcql),
    ]);
    const selectedRole = appRoles.find((r) => r.key === roleKey && !r.retired);
    if (!selectedRole)
      throw new HttpError(422, "Choose a valid active application role.");
    const table = ap.admin.datastore().table(EMPLOYEE_MASTER_TABLE_ID);
    if (emailChanged)
      await table.updateRow({ ROWID: person.rowId, [e.email]: email });

    const nm = splitName(person.name, email.split("@")[0]);
    try {
      await ap.admin.userManagement().registerUser(
        { platform_type: "web" },
        {
          first_name: nm.first,
          last_name: nm.last,
          email_id: email,
          role_id: roleId,
        },
      );
    } catch (err) {
      // Do not leave Employee Master changed when the login could not be created.
      if (emailChanged) {
        try {
          await table.updateRow({
            ROWID: person.rowId,
            [e.email]: previousEmail,
          });
        } catch (revertErr) {
          console.error(
            "Could not restore Employee Master email after a failed Add User:",
            revertErr,
          );
        }
      }
      console.error("registerUser failed:", err);
      const detail = String(
        (err && (err.message || err.error_message)) || "",
      ).slice(0, 200);
      throw new HttpError(
        502,
        "Could not create the login in Catalyst Authentication" +
          (detail ? ": " + detail : "."),
      );
    }

    // Keep Catalyst Authentication as App User. Store the selected business
    // role as a person-level application override for accessCore to resolve.
    try {
      await ap.admin
        .datastore()
        .table(T.override)
        .insertRow({
          emp_id: person.empId,
          ov_type: "role",
          target_key: "",
          value: selectedRole.key,
          end_date: null,
          reason: "Application role assigned when user was created",
          set_by: me.user.email || "",
          set_at: nowDT(),
          removed: false,
        });
    } catch (err) {
      console.error(
        "Application role assignment failed after Catalyst user creation:",
        err,
      );
      throw new HttpError(
        500,
        "The Catalyst App User was created, but the application role could not be assigned. Contact Global HR before creating this user again.",
      );
    }

    // Audit + cache version. A failed log write must not turn a good add into an error.
    try {
      await ap.admin
        .datastore()
        .table(T.log)
        .insertRow({
          changed_at: nowDT(),
          changed_by: me.user.email || "",
          kind: "userAdded",
          target: email,
          role: selectedRole.label,
          old_value: emailChanged ? previousEmail : "",
          new_value: emailChanged ? email : "",
          reason:
            "Global HR added " +
            person.name +
            " (" +
            person.empId +
            ") as App User with application role " +
            selectedRole.label +
            (emailChanged ? "; Employee Master email changed" : ""),
          batch_id: "USR" + Date.now(),
        });
      await A.bumpVersion(ap.admin, me.user.email, "User added: " + email);
    } catch (err) {
      console.error(
        "Add User audit/version write failed (user was added):",
        err,
      );
    }
    send(res, {
      user: {
        empId: person.empId,
        name: person.name,
        email,
        role: APP_USER_ROLE_NAME,
        applicationRole: selectedRole.label,
      },
      emailChanged,
    });
  }),
);

/* POST /users/role { userId, email, empId, roleKey } — change the application role of a login user.
   HR Admin only. The roles are the same ones as the Screens tab columns:
   - a Catalyst-based role (HR Admin, Location HR, custom Catalyst roles): the login's Catalyst role is set
     to that role and any person-level role override is removed, so the Catalyst role is the single source;
   - a Delegation-based role (Tech-ED, Comp Manager): the login goes back to App User (only if it held a
     tracked Catalyst role) and one person-level "role" override carries the role. */
async function catalystRoleId(adm, roleName) {
  const roles = await adm.userManagement().getAllRoles();
  const hit = (Array.isArray(roles) ? roles : []).find(
    (r) =>
      String(r.role_name || "")
        .trim()
        .toLowerCase() ===
      String(roleName || "")
        .trim()
        .toLowerCase(),
  );
  return hit && hit.role_id ? String(hit.role_id) : "";
}
async function setLoginRole(adm, target, roleName) {
  const roleId =
    String(roleName).toLowerCase() === APP_USER_ROLE_NAME.toLowerCase()
      ? await appUserRoleId(adm)
      : await catalystRoleId(adm, roleName);
  if (!roleId)
    throw new HttpError(
      422,
      "The Catalyst role “" +
        roleName +
        "” was not found in Authentication → Roles.",
    );
  const nm = splitName(target.name, String(target.email || "").split("@")[0]);
  try {
    await adm.userManagement().updateUserDetails(target.id, {
      first_name: nm.first,
      last_name: nm.last,
      email_id: target.email,
      role_id: roleId,
    });
  } catch (err) {
    console.error("updateUserDetails (role) failed:", err);
    throw new HttpError(
      502,
      "Could not change the login role in Catalyst Authentication.",
    );
  }
}
app.post(
  "/users/role",
  asyncRoute(async (req, res) => {
    const ap = apps(req);
    const me = await requireHR(ap);
    const body = req.body || {};
    const roleKey = String(body.roleKey || "").trim();
    if (!roleKey) throw new HttpError(422, "Choose an application role.");
    const target = await findLogin(ap, body.userId, body.email);
    if (
      target.email &&
      target.email === String(me.user.email || "").toLowerCase()
    )
      throw new HttpError(403, "You cannot change your own role.");
    const zcql = ap.admin.zcql();
    const [roles, ovRows] = await Promise.all([
      A.loadRoles(zcql),
      selectAll(zcql, T.override),
    ]);
    const selectedRole = roles.find((r) => r.key === roleKey && !r.retired);
    if (!selectedRole)
      throw new HttpError(422, "Choose a valid active application role.");
    const empKey = String(body.empId || "").trim() || target.email;
    const mine = ovRows.filter(
      (o) =>
        String(o.emp_id || "")
          .trim()
          .toLowerCase() === empKey.toLowerCase() &&
        String(o.ov_type) === "role" &&
        !bool(o.removed),
    );
    const lc = (x) =>
      String(x || "")
        .trim()
        .toLowerCase();
    const currentCat = target.role || "";
    const trackedCatalyst = (name) =>
      roles.some(
        (r) =>
          r.source === "catalyst" &&
          r.catalystRole &&
          lc(r.catalystRole) === lc(name),
      ) || SETTINGS.bootstrapHrRoles.some((n) => lc(n) === lc(name));
    const viaCatalyst = selectedRole.source === "catalyst";
    if (viaCatalyst && !selectedRole.catalystRole)
      throw new HttpError(
        422,
        selectedRole.label +
          " has no Catalyst role set, so it cannot be assigned here.",
      );

    // Already in this state? Nothing to do.
    const same = viaCatalyst
      ? lc(currentCat) === lc(selectedRole.catalystRole) && !mine.length
      : mine.length === 1 &&
        mine[0].value === roleKey &&
        !trackedCatalyst(currentCat);
    if (same) {
      send(res, { empId: empKey, roleKey, unchanged: true });
      return;
    }

    const prevLabel = (() => {
      if (mine[0])
        return (
          (roles.find((r) => r.key === mine[0].value) || {}).label ||
          mine[0].value
        );
      const hit = roles.find(
        (r) =>
          r.source === "catalyst" &&
          r.catalystRole &&
          lc(r.catalystRole) === lc(currentCat),
      );
      return hit ? hit.label : currentCat || "No role";
    })();

    // 1) Catalyst login role (only when it has to change)
    let catalystChangedFrom = "";
    const wantCat = viaCatalyst
      ? selectedRole.catalystRole
      : trackedCatalyst(currentCat)
        ? APP_USER_ROLE_NAME
        : "";
    if (wantCat && lc(wantCat) !== lc(currentCat)) {
      await setLoginRole(ap.admin, target, wantCat);
      catalystChangedFrom = currentCat;
    }
    const undoCatalyst = async () => {
      if (catalystChangedFrom) {
        try {
          await setLoginRole(ap.admin, target, catalystChangedFrom);
        } catch (e) {
          console.error("Could not restore the Catalyst role:", e);
        }
      }
    };

    // 2) person-level role override: removed for a Catalyst-based role, one new row for a Delegation-based role
    const t = ap.admin.datastore().table(T.override);
    const at = nowDT();
    const marked = [];
    let insertedId = "";
    try {
      for (const o of mine) {
        await t.updateRow({
          ROWID: o.ROWID,
          removed: true,
          removed_by: me.user.email || "",
          removed_at: at,
        });
        marked.push(o);
      }
      if (!viaCatalyst) {
        const r = await t.insertRow({
          emp_id: empKey,
          ov_type: "role",
          target_key: "",
          value: selectedRole.key,
          end_date: null,
          reason: "Application role changed by Global HR",
          set_by: me.user.email || "",
          set_at: at,
          removed: false,
        });
        insertedId = r && r.ROWID;
      }
    } catch (err) {
      console.error("Role change failed; restoring:", err);
      for (const o of marked) {
        try {
          await t.updateRow({
            ROWID: o.ROWID,
            removed: false,
            removed_by: "",
            removed_at: null,
          });
        } catch (e) {
          /* best effort */
        }
      }
      await undoCatalyst();
      throw new HttpError(
        500,
        "Could not change the role. Nothing was changed.",
      );
    }
    await logUserChange(
      ap,
      me,
      "userRole",
      target.email,
      prevLabel,
      selectedRole.label,
      "Global HR changed the application role of " +
        target.email +
        " from " +
        prevLabel +
        " to " +
        selectedRole.label,
    );
    send(res, {
      empId: empKey,
      roleKey: selectedRole.key,
      role: selectedRole.label,
      id: insertedId || undefined,
    });
  }),
);

module.exports = app;