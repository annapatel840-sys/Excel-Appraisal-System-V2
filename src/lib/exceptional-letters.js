import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { fetchAppraisalRoster } from "@/lib/employee-roster";
import { mapCatalystEmployee } from "@/lib/appraisal-store";
import { cycleLocationOf } from "@/lib/location-store";
import { showNotice } from "@/lib/show-notice";
import { getExceptionalBonusSummary } from "@/components/exceptional/ExceptionalBonusView";
import { fetchEmployeeMasterEmployees } from "@/lib/employee-master-data";
import { generateLettersForExceptional, setSheetEmails, sheetRowsForLetters, sheetRowsMissingEmail } from "@/lib/letters-store";

/*
 * Exceptional cycle letters.
 *
 * An Annual cycle makes all its letters when the cycle is closed. An Exceptional
 * cycle does not wait for that: the moment an appraisal gets its FINAL approval
 * (the last stage of the Approval Matrix, usually HR) the letter of THAT employee
 * is made, and every other employee gets theirs the same way, when their own
 * appraisal is finally approved.
 *
 * The letter is made from the approved record (Exceptional_Appraisal_Sheet +
 * Exceptional_Bonus_Details) with the same Letter Rules and Templates as every
 * other cycle: rules of cycle type "Exceptional" (or "Any") apply. Sending stays
 * a separate step on the Letters screen.
 */

const norm = (value) => String(value ?? "").trim().toLowerCase();
const keyOf = (record) => norm(record?.emp_id || record?.empId);
const num = (value) => Number(value) || 0;

function parseJson(text) {
  try {
    return JSON.parse(text || "{}") || {};
  } catch (_) {
    return {};
  }
}

// An Exceptional appraisal approval that has finished: Approved at the last stage.
export function isFinalAppraisalApproval(request) {
  if (norm(request?.request_status) !== "approved") return false;
  const approval = request?.approval || parseJson(request?.request_data).approval;
  const type = String(parseJson(request?.request_data).approvalType || (request?.approval ? "APPRAISAL" : "")).toUpperCase();
  if (type !== "APPRAISAL") return false;
  return !approval || approval.outcome === "approved" || !approval.current;
}

async function loadCycle(cycleId) {
  const list = await payrollCycleRequest("cycles", { fresh: true });
  const cycle = (Array.isArray(list) ? list : []).find((item) => String(item?.id ?? item?.ROWID) === String(cycleId));
  if (!cycle) throw new Error("The Exceptional cycle could not be found.");
  return {
    id: String(cycle.id ?? cycle.ROWID),
    name: cycle.name || cycle.cycle_name || "",
    effective: cycle.effective || "",
    start: cycle.start || "",
    location: cycleLocationOf(cycle),
    type: "Exceptional",
  };
}

// Full employee details (base pay, e-mail, joining date ...) when the roster can be read;
// the letter is still made from the Exceptional record alone when it cannot.
async function rosterByEmployee(location) {
  try {
    const roster = await fetchAppraisalRoster({ location, cycleType: "Exceptional" });
    return new Map((roster.employees || []).map((employee) => [keyOf(employee), employee]));
  } catch (_) {
    return new Map();
  }
}

const emailOfRaw = (raw) => String(raw?.email_id || raw?.email || raw?.official_email || "").trim();

// E-mail of an employee: from the roster row when it has one, else from the Employee Master.
async function lookupEmail(empId, raw) {
  const direct = emailOfRaw(raw);
  if (direct) return direct;
  try {
    const found = await fetchEmployeeMasterEmployees({ search: String(empId), limit: 10 });
    const hit = (found.data || []).find((e) => norm(e.empId) === norm(empId));
    return String(hit?.managerMail || "").trim(); // Employee Master keeps the employee's own address in "Email ID"
  } catch (_) {
    return "";
  }
}

// Letters rows made before the address was known get it now, so Send works.
async function fillMissingEmails(cycle, actor) {
  const ids = sheetRowsMissingEmail(cycle.id);
  if (!ids.length) return;
  const roster = await rosterByEmployee(cycle.location);
  const emails = {};
  for (const id of ids) emails[norm(id)] = await lookupEmail(id, roster.get(norm(id)));
  setSheetEmails(cycle.id, emails, actor);
}

// One Letters row ("people" row) of an approved employee.
function letterRow({ cycle, record, bonuses, raw }) {
  const employee = mapCatalystEmployee(
    {
      ...raw,
      emp_id: record.emp_id,
      name: raw.name || record.employee_name || "",
      designation: raw.designation || record.designation || "",
      location: raw.location || raw.work_location || cycle.location,
    },
    0,
  );
  const withBonus = { empId: record.emp_id, appraisalRecord: record, bonusRecords: bonuses };
  const pb = getExceptionalBonusSummary(withBonus, "PB");
  const rb = getExceptionalBonusSummary(withBonus, "RB");
  const hike = num(record.hike_amount);
  const newBaseSaved = num(record.new_base_salary);
  const basePay = employee.currentAnnualBasePay || (newBaseSaved ? newBaseSaved - hike : 0);
  const source = {
    ...employee,
    email: raw.email_id || raw.email || raw.official_email || "",
    currentAnnualBasePay: basePay,
    hikeAmount: hike,
    hikePct: num(record.hike_percentage) || (basePay ? +((hike / basePay) * 100).toFixed(2) : 0),
    newPBToBeOffered: pb.newAmount,
    newRB: rb.newAmount,
    targetPBNextYear: num(record.target_pb_next_year),
    newTitle: record.new_title || "",
    compManagerRemarks: record.reason || "",
    monthRB: rb.requestRecords[0]?.payment_month || "",
    eligibleForPromotion: record.new_title && record.new_title !== employee.designation ? "Yes" : employee.eligibleForPromotion,
  };
  const [row] = sheetRowsForLetters([source], cycle.id, "");
  row.v.newBase = newBaseSaved || basePay + hike;
  row.v.effDate = String(record.effective_date || "");
  row.v.pbMonths = pb.requestRecords
    .filter((item) => item.payment_month)
    .map((item) => [String(item.payment_month), num(item.installment_amount)]);
  row.v.rbMonth = source.monthRB;
  row.v.emLocation = row.v.emLocation || cycle.location;
  return row;
}

/**
 * Make the letters of Exceptional appraisals that are finally approved.
 *   cycleId  the Exceptional cycle
 *   empIds   only these employees (the one just approved); omitted = every finally
 *            approved employee of the cycle that has no letter yet
 *   actor    name written to the letter audit
 *   quiet    no notice when there was nothing to do
 *   catchUp  the Letters screen was opened: skip employees who already have a letter row
 *            in ANY status (Dropped / Replaced included), so refreshing never adds duplicates
 * Never throws: the approval has already been saved, so a letter problem is reported
 * and the letter can still be made later from Letters (Exceptional).
 */
export async function generateExceptionalLetters({ cycleId, empIds, actor = "HR", quiet = false, catchUp = false } = {}) {
  try {
    if (!cycleId) return null;
    const wanted = Array.isArray(empIds) && empIds.length ? new Set(empIds.map(norm)) : null;
    const cycle = await loadCycle(cycleId);
    const [data, requests] = await Promise.all([
      payrollCycleRequest("exceptional-data", { fresh: true, query: { cycleId } }),
      payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId } }),
    ]);
    const appraisals = Array.isArray(data?.appraisal) ? data.appraisal : [];
    const bonuses = Array.isArray(data?.bonuses) ? data.bonuses : [];
    const approved = new Set(
      (Array.isArray(requests) ? requests : []).filter(isFinalAppraisalApproval).map(keyOf).filter(Boolean),
    );
    const todo = appraisals.filter((record) => {
      const key = keyOf(record);
      return key && approved.has(key) && (!wanted || wanted.has(key)) && norm(record.appraisal_status) === "approved";
    });
    if (!todo.length) {
      await fillMissingEmails(cycle, actor).catch(() => {});
      if (!quiet) showNotice("No finally approved Exceptional appraisal is waiting for a letter.");
      return { created: 0 };
    }
    const roster = await rosterByEmployee(cycle.location);
    const rows = todo.map((record) =>
      letterRow({
        cycle,
        record,
        bonuses: bonuses.filter((item) => keyOf(item) === keyOf(record)),
        raw: roster.get(keyOf(record)) || {},
      }),
    );
    const out = await generateLettersForExceptional(cycle, actor, rows, { catchUp });
    await fillMissingEmails(cycle, actor).catch(() => {});
    if (out.created || out.regenerated) {
      showNotice(
        `Letter generated for ${rows.map((r) => r.name || r.id).join(", ")}.` +
          (out.saved ? "" : ` It could not be saved to the server yet (${out.saveError}); open Letters to retry.`),
      );
    } else if (out.noRule || out.noTemplate) {
      const v = rows[0]?.v || {};
      showNotice(
        out.noRule
          ? `No Letter Rule with Cycle Type "Exceptional" (or "Any") matches this appraisal (Promotion ${v.promo || "No"}, Hike ${v.hikeAmt || 0}, PB ${v.newPB || 0}, RB ${v.newRB || 0}), so no letter was made. Add one in Letters > Letter Rules, then open Letters (Exceptional).`
          : "The Letter Rule has no active template for this location, so no letter was made. Check Letters > Templates.",
      );
    } else if (!quiet) {
      showNotice("The letter for this employee already exists.");
    }
    return out;
  } catch (error) {
    showNotice(`The approval is saved, but the letter could not be generated: ${error?.message || error}. It can be generated from Letters (Exceptional).`);
    return null;
  }
}

/* Call after an approve / reject / send back response of exceptional-requests: when it was the
   FINAL approval of an appraisal, make that employee's letter. */
export async function afterExceptionalReview(result, { cycleId, actor } = {}) {
  if (!result || !isFinalAppraisalApproval(result)) return null;
  const id = cycleId || String(result.appraisal_cycle_id?.ROWID || result.appraisal_cycle_id || "");
  return generateExceptionalLetters({ cycleId: id, empIds: [result.emp_id], actor });
}