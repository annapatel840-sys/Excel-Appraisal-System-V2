import { useCallback, useEffect, useMemo, useState } from "react";

import { readStore, STORE_KEYS, titleCase } from "@/components/employee-master/exceptionalConfigStore";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import {
  buildExceptionalAggregateRecord,
  getExceptionalBonusSummary,
  mergeBonusDraft,
  schedulePayload,
} from "@/components/exceptional/ExceptionalBonusView";

// Tech-ED "Send for approval" flow. ONE pop-up on every Exceptional screen
// (Appraisal Sheet and Detailed Screen): budget impact, reason, effective month,
// justification and the approval route, with a single "Send for approval" button.
const employeeKey = (value) =>
  String(value?.emp_id || value?.empId || value?.employee_master_id || "").trim().toLowerCase();

// Saves the PB/RB schedule + appraisal details and submits the request.
// Shared by the Appraisal Sheet and the Detailed Screen so both behave the same.
//   employee: the row; data: { appraisal, bonuses }; request: its current request row
export async function submitExceptionalForApproval({ cycleId, employee, data, request = {}, details = {} }) {
  const empId = employee.empId || employee.emp_id;
  const key = employeeKey(employee);
  const appraisalRecord = (data.appraisal || []).find((item) => employeeKey(item) === key) || {};
  // Stored rows + the Detailed Screen's draft: the draft is written to Bonus_Details only here, on send.
  const bonusRecords = mergeBonusDraft((data.bonuses || []).filter((item) => employeeKey(item) === key), details.bonusDraft);
  const draftRows = (details.bonusDraft || []).filter((item) => String(item.record_type || "").trim().toUpperCase() !== "CONSOLIDATED");
  const summaryRow = {
    ...employee,
    empId,
    appraisalRecord,
    bonusRecords,
    consolidatedBonus: (data.consolidatedBonus || []).find((row) =>
      employeeKey(row) === key &&
      String(row.appraisal_cycle_id?.ROWID || row.appraisal_cycle_id?.rowid || row.appraisal_cycle_id?.id || row.appraisal_cycle_id || "") === String(cycleId)),
    requestRecord: request,
  };
  const pb = getExceptionalBonusSummary(summaryRow, "PB");
  const rb = getExceptionalBonusSummary(summaryRow, "RB");
  // New Exceptional PB/RB months are explicit user selections. Never
  // silently reuse an Annual installment month for a new request.
  const selectedPBMonth =
    pb.requestRecords.find((record) => String(record.payment_month || "").trim())?.payment_month ||
    appraisalRecord.pb_month || employee.monthPB || employee.pb_month || "";
  const selectedRBMonth =
    rb.requestRecords.find((record) => String(record.payment_month || "").trim())?.payment_month ||
    appraisalRecord.rb_month || employee.monthRB || employee.rb_month || "";
  if (pb.newAmount > 0 && !String(selectedPBMonth || "").trim()) {
    throw new Error("Select a month for New PB before sending for approval.");
  }
  if (rb.newAmount > 0 && !String(selectedRBMonth || "").trim()) {
    throw new Error("Select a month for New RB before sending for approval.");
  }

  const scheduleRows = [];
  if (!pb.requestRecords.length && pb.newAmount > 0) {
    scheduleRows.push(schedulePayload(summaryRow, "PB", null, {
      source: "Exceptional request",
      installment_no: 1,
      payment_month: selectedPBMonth,
      installment_amount: pb.newAmount,
      new_request_amount: pb.newAmount,
      payment_status: "Pending",
    }));
  }
  if (!rb.requestRecords.length && rb.newAmount > 0) {
    scheduleRows.push(schedulePayload(summaryRow, "RB", null, {
      source: "Exceptional request",
      installment_no: 1,
      payment_month: selectedRBMonth,
      installment_amount: rb.newAmount,
      new_request_amount: rb.newAmount,
      payment_status: "Pending",
      retention_period_months: rb.retention || employee.retentionPeriodMonths || 0,
      repay_if_leaves: Boolean(rb.repay || employee.repayIfLeaves),
    }));
  }

  const aggregate = buildExceptionalAggregateRecord(summaryRow, "PB", pb.newAmount);
  await payrollCycleRequest("exceptional-data", {
    method: "POST",
    body: { cycleId, recordType: "BONUS", records: [...draftRows, ...scheduleRows, aggregate] },
  });
  if (details.reason || details.effective || details.offer) {
    await payrollCycleRequest("exceptional-data", {
      method: "POST",
      body: {
        cycleId,
        recordType: "APPRAISAL",
        records: [{
          emp_id: empId,
          ...(details.reason ? { reason: details.reason } : {}),
          ...(details.offer ? { offer_ctc: details.offer } : {}),
          ...(details.effective ? { effective_date: details.effective } : {}),
        }],
      },
    });
  }
  await payrollCycleRequest("exceptional-requests", {
    method: "POST",
    body: {
      action: "submit_appraisal",
      cycleId,
      empId,
      request_reason: details.reason || undefined,
      justification: details.justification || undefined,
      effective_date: details.effective || undefined,
    },
  });
}
const inr = (value) => {
  const number = Math.round(Number(value) || 0);
  return (number < 0 ? "-" : "") + Math.abs(number).toLocaleString("en-IN");
};
const signed = (value) => (Number(value) >= 0 ? "+" : "-") + inr(Math.abs(value));
const DEFAULT_REASONS = [
  "Competing offer in hand",
  "Retention risk (no offer yet)",
  "Market correction",
  "Promotion / scope change",
];
// Title Case for display, including text after "(" ("Retention Risk (No Offer Yet)").
const tc = (text) => titleCase(text).replace(/\(([a-z])/g, (_, c) => "(" + c.toUpperCase());
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Months from the current one to the end of the financial year (April-March).
function openMonths() {
  const now = new Date();
  const out = [];
  let year = now.getFullYear();
  let month = now.getMonth();
  const endYear = month >= 3 ? year + 1 : year;
  while (year < endYear || (year === endYear && month <= 2)) {
    out.push({
      value: year + "-" + String(month + 1).padStart(2, "0") + "-01",
      label: MONTH_NAMES[month] + "-" + String(year).slice(2),
    });
    month += 1;
    if (month > 11) { month = 0; year += 1; }
  }
  return out;
}

// Approval route = the levels saved in HR Operations > Approval Matrix (Approval_Matrix table,
// "Counter Offer" flow), read live from the server. A level with a threshold only applies
// when the request's amount reaches it.
async function fetchMatrixLevels(trigger) {
  const url = new URL(catalystFunctionUrl("statusapi"));
  url.searchParams.set("view", "matrix");
  // The route belongs to whoever starts the request: Tech-ED by default, else the Approval Matrix trigger tab (e.g. Location HR).
  url.searchParams.set("trigger", trigger || "Tech-ED");
  const response = await catalystFetch(url);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) throw new Error(body?.message || "HTTP " + response.status);
  return Array.isArray(body.data) ? body.data : [];
}

function routeFromLevels(levels, { delta, hike }) {
  return (levels || [])
    .filter((level) => {
      if (!level.th) return true;
      const basis = level.on === "hk" ? hike : delta;
      return (Number(basis) || 0) >= (Number(level.val) || 0);
    })
    .map((level) => {
      const emails = level.who === "named" ? [level.email].filter(Boolean) : (level.emails || []).filter(Boolean);
      const name = level.who === "named" ? level.name : level.role;
      return { label: titleCase(level.label), name: titleCase(name || ""), email: emails.join(", ") };
    });
}

const OVERLAY = "fixed inset-0 z-[80] flex items-center justify-center bg-[#0f1f33]/45 p-4";
const BTN = "h-9 rounded-md border border-[#17365d] bg-white px-4 text-[13px] font-bold text-[#17365d] hover:bg-[#eef4fb]";
const BTN_P = "h-9 rounded-md border border-[#17365d] bg-[#17365d] px-4 text-[13px] font-bold text-white hover:bg-[#102a43] disabled:opacity-50";

export function useExceptionalSendFlow({ budget, onSend, trigger = "Tech-ED" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [justification, setJustification] = useState("");
  const [effective, setEffective] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({}); // { reason, effective, justification }
  const [blinkKey, setBlinkKey] = useState(0); // bumps on every failed click so the messages blink once
  const [busy, setBusy] = useState(false);
  const [matrixLevels, setMatrixLevels] = useState(null); // null = loading
  const [matrixError, setMatrixError] = useState("");
  const months = useMemo(openMonths, []);
  useEffect(() => {
    if (!isOpen) return undefined;
    let alive = true;
    setMatrixLevels(null);
    setMatrixError("");
    fetchMatrixLevels(trigger)
      .then((levels) => { if (alive) setMatrixLevels(levels); })
      .catch((err) => { if (alive) { setMatrixLevels([]); setMatrixError(err?.message || "Unable to read the Approval Matrix."); } });
    return () => { alive = false; };
  }, [isOpen, trigger]);
  const reasons = useMemo(() => {
    const list = readStore(STORE_KEYS.config, null)?.reasons;
    return Array.isArray(list) && list.length ? list : DEFAULT_REASONS;
  }, [isOpen]);

  // `info`: { employee, delta, hike, offer, lastYearCtc, route }
  const open = useCallback((info) => {
    const record = info.employee?.appraisalRecord || {};
    const request = info.employee?.requestRecord || {};
    setTarget(info);
    setReason(String(record.reason || request.request_reason || ""));
    setJustification(String(request.justification || ""));
    setEffective(String(request.effective_date || record.effective_date || "").slice(0, 10));
    setError("");
    setFieldErrors({});
    setIsOpen(true);
  }, []);
  const close = () => { setIsOpen(false); setTarget(null); setError(""); setFieldErrors({}); };

  const confirm = async () => {
    const missing = {};
    if (!reason) missing.reason = "Pick a reason.";
    if (!effective) missing.effective = "Pick the effective date.";
    if (!justification.trim()) missing.justification = "Add a justification.";
    if (Object.keys(missing).length) {
      setFieldErrors(missing);
      setBlinkKey((k) => k + 1);
      return;
    }
    setFieldErrors({});
    setError("");
    setBusy(true);
    try {
      await onSend(target, { reason, justification: justification.trim(), effective });
      close();
    } catch (err) {
      setError(err?.message || "Unable to send for approval.");
    } finally {
      setBusy(false);
    }
  };

  let dialog = null;
  if (isOpen && target) {
    const name = target.employee?.name || target.employee?.employee_name || target.employee?.empId;
    const empId = target.employee?.empId || target.employee?.emp_id;
    const offer = Number(target.offer) || 0;
    const last = Number(target.lastYearCtc) || 0;
    const rise = offer - last;
    const used = Number(budget?.used) || 0;
    const allocated = Number(budget?.allocated) || 0;
    const delta = Number(target.delta) || 0;
    const after = used + delta;
    const over = allocated > 0 && after > allocated;
    const tile = "rounded-lg border border-[#e1e8f0] px-4 py-3";
    const clear = (field) => setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    const msg = (field) => fieldErrors[field]
      ? <span key={blinkKey} className="exc-blink text-[12px] font-semibold text-[#B42318]">{fieldErrors[field]}</span>
      : null;
    const bad = (field) => (fieldErrors[field] ? " !border-[#B42318]" : "");
    const route = routeFromLevels(matrixLevels, { delta, hike: target.hike });
    const monthOptions = effective && !months.some((m) => m.value === effective)
      ? [{ value: effective, label: effective.slice(0, 7) }, ...months]
      : months;
    dialog = (
      <div className={OVERLAY} role="dialog" aria-modal="true" aria-label="Send for Approval" style={{ fontFamily: 'Inter, "Segoe UI", Arial, sans-serif' }}>
        <div className="max-h-[92vh] w-full max-w-[1000px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
          <style>{".exc-blink{display:inline-block;animation:excBlink .7s ease-in-out 1}@keyframes excBlink{0%{opacity:1}30%{opacity:0}60%{opacity:1}80%{opacity:.2}100%{opacity:1}}"}</style>
          <h3 className="text-[17px] font-extrabold text-[#102a43]">Send for Approval · {empId ? empId + " - " : ""}{name}</h3>
          <p className="mt-1 text-[12.5px] text-slate-500">Set when each hike takes effect and check the route. Each approver is emailed when the request reaches them. The Delta is reserved from the Exceptional budget when you send, and released only if it is rejected or withdrawn.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
            <div className={tile}><div className="text-[11px] font-bold text-slate-500">Utilised Before</div><div className="text-[20px] font-extrabold text-[#102a43]">{inr(used)}</div><div className="text-[11px] text-slate-500">{allocated ? ((used / allocated) * 100).toFixed(1) : "0.0"}%</div></div>
            <div className={tile}><div className="text-[11px] font-bold text-slate-500">This Request</div><div className="text-[20px] font-extrabold text-[#102a43]">{signed(delta)}</div></div>
            <div className={tile + (over ? " border-[#B42318]" : "")}><div className="text-[11px] font-bold text-slate-500">Utilised After</div><div className="text-[20px] font-extrabold text-[#102a43]">{inr(after)}</div><div className="text-[11px] text-slate-500">{allocated ? ((after / allocated) * 100).toFixed(1) : "0.0"}% of {inr(allocated)}</div></div>
            <div className={tile}><div className="text-[11px] font-bold text-slate-500">Remaining After</div><div className={"text-[20px] font-extrabold " + (over ? "text-[#B42318]" : "text-[#102a43]")}>{allocated - after < 0 ? "-" : ""}{inr(Math.abs(allocated - after))}</div></div>
          </div>
          {over ? <p className="mt-2 text-[12.5px] font-bold text-[#B42318]">This goes over the Exceptional budget. Approvers will see it flagged.</p> : null}
          <div className="mt-3 overflow-x-auto rounded-lg border border-[#c9d8ec]">
            <table className="w-full min-w-[760px] border-collapse text-[13px]">
              <thead className="bg-[#DFE8F3] text-[#102a43]">
                <tr>
                  <th className="px-3 py-2 text-left">Employee</th>
                  <th className="px-3 py-2 text-right">Hike Amount</th>
                  <th className="px-3 py-2 text-left">Effective Date</th>
                  <th className="px-3 py-2 text-right">Delta</th>
                  <th className="px-3 py-2 text-left">Approval Route</th>
                  <th className="px-3 py-2 text-left">Justification</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="px-3 py-2"><b>{empId} - {name}</b><div className="text-[11.5px] text-slate-500">{reason ? tc(reason) : "Reason Not Picked"}</div></td>
                  <td className="px-3 py-2 text-right">{inr(target.hike)}</td>
                  <td className="px-3 py-2">
                    <select value={effective} onChange={(e) => { setEffective(e.target.value); clear("effective"); }} className={"h-9 w-[130px] rounded-md border border-[#cfd8e3] bg-white px-2" + bad("effective")}>
                      <option value="">Select Month</option>
                      {monthOptions.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                    <div className="mt-1">{msg("effective")}</div>
                  </td>
                  <td className="px-3 py-2 text-right font-extrabold text-[#B54708]">{signed(delta)}</td>
                  <td className="px-3 py-2">
                    {matrixLevels === null
                      ? <span className="text-slate-500">Loading Route…</span>
                      : route.length
                        ? route.map((step, index) => (
                            <div key={index} className="whitespace-nowrap">{index + 1}. {step.label}</div>
                          ))
                        : <span className="text-[#B42318]">{matrixError || "No approval route is configured in the Approval Matrix."}</span>}
                  </td>
                  <td className="px-3 py-2">
                    {justification.trim()
                      ? <span className="rounded-full bg-[#DDF1E5] px-2 py-0.5 text-[11.5px] font-bold text-[#15803D]">Added</span>
                      : <span className="rounded-full bg-[#FDECEA] px-2 py-0.5 text-[11.5px] font-bold text-[#B42318]">Required</span>}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-3 grid items-stretch gap-3 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
            <div>
              <label className="block text-[13px] font-semibold text-[#102a43]"><span className="flex items-baseline gap-2">Reason {msg("reason")}</span>
                <select value={reason} onChange={(e) => { setReason(e.target.value); clear("reason"); }} className={"mt-1 h-10 w-full rounded-lg border border-[#cfd8e3] bg-white px-3 text-[14px] font-normal" + bad("reason")}>
                  <option value="">Pick a Reason</option>
                  {reasons.map((item) => <option key={item} value={item}>{tc(item)}</option>)}
                </select>
              </label>
              <div className="mt-2 rounded-lg border border-[#e1e8f0] bg-[#f6f8fb] p-3">
                <div className="text-[12.5px] text-slate-600">Offer CTC (Total CTC with Rewards)</div>
                <div className="text-[18px] font-extrabold text-[#102a43]">{inr(offer)}</div>
                {last ? (
                  <div className="text-[12px] text-slate-600">
                    Total Rewards Hike {signed(rise)} · <b className="text-[#15803D]">{((rise / last) * 100).toFixed(1)}%</b> Over Last Year’s {inr(last)}
                  </div>
                ) : null}
              </div>
            </div>
            <label className="flex min-h-0 flex-col text-[13px] font-semibold text-[#102a43]"><span className="flex items-baseline gap-2">Justification <small className="font-semibold text-[#B42318]">Required</small> {msg("justification")}</span>
              <textarea value={justification} onChange={(e) => { setJustification(e.target.value); clear("justification"); }} className={"mt-1 w-full flex-1 resize-none rounded-lg border border-[#cfd8e3] p-2 text-[14px] font-normal" + bad("justification")} />
            </label>
          </div>
          {error ? <p className="mt-2 text-[12.5px] font-semibold text-[#B42318]">{error}</p> : null}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={BTN} onClick={close} disabled={busy}>Cancel</button>
            <button type="button" className={BTN_P} onClick={confirm} disabled={busy}>{busy ? "Sending…" : "Send for Approval"}</button>
          </div>
        </div>
      </div>
    );
  }
  return { open, dialog, busy };
}