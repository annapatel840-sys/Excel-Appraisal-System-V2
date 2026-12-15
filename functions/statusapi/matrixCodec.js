"use strict";

/*
 * One Approval_Matrix row = one approval level of the "Counter Offer" flow.
 *   process      "Counter Offer"
 *   matrix_data  the level as short JSON (the column is a varchar, so the keys are one letter)
 *   trigger_name which trigger's approval flow the level belongs to ("Tech-ED" when empty)
 *   updated_by   the email of whoever last saved
 * The order of the levels is the "s" number inside matrix_data.
 */

const PROCESS = "Counter Offer";
// Which trigger a flow belongs to lives in the trigger_name column (varchar). A row with that column
// empty (every row saved before the column existed) belongs to the default trigger, Tech-ED.
const DEFAULT_TRIGGER = "Tech-ED";
const MAX_DATA = Number(process.env.MATRIX_DATA_MAX) || 255; // length of the matrix_data column
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ACTS = [["approve", "a"], ["reject", "r"], ["back", "b"], ["remove", "x"]];

class MatrixError extends Error {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const cleanTrigger = (v) => text(v, 60) || DEFAULT_TRIGGER;
const triggerOf = (row) => cleanTrigger(row.trigger_name);
const sameTrigger = (a, b) => cleanTrigger(a).toLowerCase() === cleanTrigger(b).toLowerCase();

// UI level -> the text saved in matrix_data.
function encodeLevel(level, seq) {
  const at = `Level ${seq}`;
  const label = text(level.label, 40);
  if (!label) throw new MatrixError(`${at}: add a level name.`);
  const who = level.who === "named" ? "n" : "r";
  const emails = [...new Set(
    (who === "n" ? [level.email] : Array.isArray(level.emails) ? level.emails : [])
      .map((e) => text(e, 100).toLowerCase()).filter(Boolean),
  )];
  if (!emails.length) throw new MatrixError(`${at} (${label}): no approver email. Pick a role that has people, or enter an email.`);
  const bad = emails.find((e) => !EMAIL_RE.test(e));
  if (bad) throw new MatrixError(`${at} (${label}): "${bad}" is not a valid email.`);
  const acts = ACTS.filter(([k]) => level.acts?.[k]).map(([, c]) => c).join("");
  if (!acts.includes("a") && !acts.includes("r")) throw new MatrixError(`${at} (${label}): allow at least Approve or Reject.`);
  const th = !!level.th;
  const val = Number(level.val) || 0;
  if (th && !(val > 0)) throw new MatrixError(`${at} (${label}): enter the threshold value.`);
  const data = { s: seq, l: label, w: who, e: emails, a: acts };
  if (who === "r") data.r = text(level.role, 60);
  else data.n = text(level.name, 60);
  if (th) Object.assign(data, { t: 1, o: text(level.on || "delta", 8), y: level.type === "pct" ? "pct" : "amt", v: val });
  const json = JSON.stringify(data);
  if (json.length > MAX_DATA) {
    throw new MatrixError(`${at} (${label}) needs ${json.length} characters but the matrix_data column holds ${MAX_DATA}. Raise the column's max length in Catalyst, or use fewer approvers on this level.`);
  }
  return json;
}

// matrix_data -> the level the page and the approval code use. Null when it cannot be read.
function decodeLevel(row) {
  let d;
  try { d = JSON.parse(row.matrix_data || "null"); } catch (_) { return null; }
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const acts = String(d.a ?? "arb");
  return {
    rowId: String(row.ROWID ?? ""),
    trigger: triggerOf(row),
    seq: Number(d.s) || 0,
    label: d.l || "",
    who: d.w === "n" ? "named" : "role",
    role: d.r || "",
    name: d.n || "",
    email: d.w === "n" ? (d.e || [])[0] || "" : "",
    emails: d.e || [],
    th: !!d.t,
    on: d.o || "delta",
    type: d.y === "pct" ? "pct" : "amt",
    val: Number(d.v) || 0,
    acts: Object.fromEntries(ACTS.map(([k, c]) => [k, acts.includes(c)])),
  };
}

// The levels of one trigger's flow, in order, from the rows of the table.
// trigger "all" returns every trigger's levels (each level says which trigger it belongs to).
function levelsFromRows(rows, trigger = DEFAULT_TRIGGER) {
  const all = String(trigger).toLowerCase() === "all";
  return rows
    .filter((r) => r.process === PROCESS && (all || sameTrigger(r.trigger_name, trigger)))
    .map(decodeLevel)
    .filter(Boolean)
    .sort((a, b) => a.trigger.localeCompare(b.trigger) || a.seq - b.seq);
}

module.exports = { PROCESS, DEFAULT_TRIGGER, cleanTrigger, sameTrigger, MatrixError, encodeLevel, decodeLevel, levelsFromRows };