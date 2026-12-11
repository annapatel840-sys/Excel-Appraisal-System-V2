import { useCallback, useMemo, useState } from "react";

import { loadMatrix, readStore, STORE_KEYS } from "@/components/employee-master/exceptionalConfigStore";

// Tech-ED "Send for approval" flow, like the reference prototype:
//   1. Request details (Reason, Offer CTC, Justification)
//   2. Send for approval (budget impact, effective month, approval route)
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

// Approval route from HR Operations > Approval Matrix ("Counter Offer" flow):
// every level that applies to this request's Delta, in order.
function routeFromMatrix(delta) {
  try {
    const matrix = loadMatrix();
    const flow = matrix.flows["Counter Offer"] || Object.values(matrix.flows)[0];
    return (flow?.levels || [])
      .filter((level) => !level.th || (Number(delta) || 0) >= (Number(level.val) || 0))
      .map((level) => {
        const person = level.who === "named" ? level : (matrix.roles || []).find((r) => r.role === level.role) || {};
        return { label: level.label, name: level.name || person.name || level.role || "", email: level.email || person.email || "" };
      });
  } catch {
    return [];
  }
}

const OVERLAY = "fixed inset-0 z-[80] flex items-center justify-center bg-[#0f1f33]/45 p-4";
const BTN = "h-9 rounded-md border border-[#17365d] bg-white px-4 text-[13px] font-bold text-[#17365d] hover:bg-[#eef4fb]";
const BTN_P = "h-9 rounded-md border border-[#17365d] bg-[#17365d] px-4 text-[13px] font-bold text-white hover:bg-[#102a43] disabled:opacity-50";

export function useExceptionalSendFlow({ budget, onSend }) {
  const [step, setStep] = useState(null); // null | "details" | "send"
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [justification, setJustification] = useState("");
  const [effective, setEffective] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const months = useMemo(openMonths, []);
  const reasons = useMemo(() => {
    const list = readStore(STORE_KEYS.config, null)?.reasons;
    return Array.isArray(list) && list.length ? list : DEFAULT_REASONS;
  }, [step]);

  // `info`: { employee, delta, hike, offer, lastYearCtc, route }
  const open = useCallback((info) => {
    const record = info.employee?.appraisalRecord || {};
    const request = info.employee?.requestRecord || {};
    setTarget(info);
    setReason(String(record.reason || request.request_reason || ""));
    setJustification(String(request.justification || ""));
    setEffective(String(request.effective_date || record.effective_date || "").slice(0, 10));
    setError("");
    setStep("details");
  }, []);
  const close = () => { setStep(null); setTarget(null); setError(""); };

  const confirm = async () => {
    if (!effective) { setError("Pick the effective date."); return; }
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
  if (step && target) {
    const name = target.employee?.name || target.employee?.employee_name || target.employee?.empId;
    const empId = target.employee?.empId || target.employee?.emp_id;
    if (step === "details") {
      const offer = Number(target.offer) || 0;
      const last = Number(target.lastYearCtc) || 0;
      const rise = offer - last;
      dialog = (
        <div className={OVERLAY} role="dialog" aria-modal="true" aria-label="Request details">
          <div className="w-full max-w-[470px] rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-[17px] font-extrabold text-[#102a43]">Request details · {name}</h3>
            <p className="mt-1 text-[13px] text-slate-500">Needed before this request goes for approval.</p>
            <label className="mt-4 block text-[13px] font-semibold text-[#102a43]">Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-[#cfd8e3] bg-white px-3 text-[14px] font-normal">
                <option value="">Pick a reason</option>
                {reasons.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <div className="mt-3 rounded-lg border border-[#e1e8f0] bg-[#f6f8fb] p-3">
              <div className="text-[12.5px] text-slate-600">Offer CTC (Total CTC with Rewards)</div>
              <div className="text-[20px] font-extrabold text-[#102a43]">{inr(offer)}</div>
              {last ? (
                <div className="text-[12.5px] text-slate-600">
                  Total rewards hike {signed(rise)} · <b className="text-[#15803D]">{last ? ((rise / last) * 100).toFixed(1) : "0.0"}%</b> over last year’s {inr(last)}
                </div>
              ) : null}
            </div>
            <label className="mt-3 block text-[13px] font-semibold text-[#102a43]">Justification <small className="font-semibold text-[#B42318]">required</small>
              <textarea value={justification} onChange={(e) => setJustification(e.target.value)} rows={4} className="mt-1 w-full rounded-lg border border-[#cfd8e3] p-2 text-[14px] font-normal" />
            </label>
            {error ? <p className="mt-2 text-[12.5px] font-semibold text-[#B42318]">{error}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={BTN} onClick={close}>Cancel</button>
              <button
                type="button"
                className={BTN_P}
                onClick={() => {
                  if (!reason) { setError("Pick a reason."); return; }
                  if (!justification.trim()) { setError("Add a justification."); return; }
                  setError("");
                  setStep("send");
                }}
              >Continue</button>
            </div>
          </div>
        </div>
      );
    } else {
      const used = Number(budget?.used) || 0;
      const allocated = Number(budget?.allocated) || 0;
      const delta = Number(target.delta) || 0;
      const after = used + delta;
      const over = allocated > 0 && after > allocated;
      const tile = "rounded-lg border border-[#e1e8f0] px-4 py-3";
      dialog = (
        <div className={OVERLAY} role="dialog" aria-modal="true" aria-label="Send for approval">
          <div className="w-full max-w-[1000px] rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-[17px] font-extrabold text-[#102a43]">Send for approval · {name}</h3>
            <p className="mt-1 text-[12.5px] text-slate-500">Set when each hike takes effect and check the route. Each approver is emailed when the request reaches them. The Delta is reserved from the Exceptional budget when you send, and released only if it is rejected or withdrawn.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
              <div className={tile}><div className="text-[11px] font-bold uppercase text-slate-500">Utilised before</div><div className="text-[20px] font-extrabold text-[#102a43]">{inr(used)}</div><div className="text-[11px] text-slate-500">{allocated ? ((used / allocated) * 100).toFixed(1) : "0.0"}%</div></div>
              <div className={tile}><div className="text-[11px] font-bold uppercase text-slate-500">This request</div><div className="text-[20px] font-extrabold text-[#102a43]">{signed(delta)}</div></div>
              <div className={tile + (over ? " border-[#B42318]" : "")}><div className="text-[11px] font-bold uppercase text-slate-500">Utilised after</div><div className="text-[20px] font-extrabold text-[#102a43]">{inr(after)}</div><div className="text-[11px] text-slate-500">{allocated ? ((after / allocated) * 100).toFixed(1) : "0.0"}% of {inr(allocated)}</div></div>
              <div className={tile}><div className="text-[11px] font-bold uppercase text-slate-500">Remaining after</div><div className={"text-[20px] font-extrabold " + (over ? "text-[#B42318]" : "text-[#102a43]")}>{allocated - after < 0 ? "-" : ""}{inr(Math.abs(allocated - after))}</div></div>
            </div>
            {over ? <p className="mt-2 text-[12.5px] font-bold text-[#B42318]">This goes over the Exceptional budget. Approvers will see it flagged.</p> : null}
            <div className="mt-3 overflow-x-auto rounded-lg border border-[#c9d8ec]">
              <table className="w-full min-w-[760px] border-collapse text-[13px]">
                <thead className="bg-[#DFE8F3] text-[#102a43]">
                  <tr>
                    <th className="px-3 py-2 text-left">Employee</th>
                    <th className="px-3 py-2 text-right">Hike Amount</th>
                    <th className="px-3 py-2 text-left">Effective date</th>
                    <th className="px-3 py-2 text-right">Delta</th>
                    <th className="px-3 py-2 text-left">Approval route</th>
                    <th className="px-3 py-2 text-left">Justification</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white">
                    <td className="px-3 py-2"><b>{empId} - {name}</b><div className="text-[11.5px] text-slate-500">{reason}</div></td>
                    <td className="px-3 py-2 text-right">{inr(target.hike)}</td>
                    <td className="px-3 py-2">
                      <select value={effective} onChange={(e) => setEffective(e.target.value)} className="h-9 w-[130px] rounded-md border border-[#cfd8e3] bg-white px-2">
                        <option value="">Select month</option>
                        {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2 text-right font-extrabold text-[#B54708]">{signed(delta)}</td>
                    <td className="px-3 py-2">
                      {routeFromMatrix(delta).length
                        ? routeFromMatrix(delta).map((step, index) => (
                            <div key={index} className="whitespace-nowrap">{step.label} · {step.name} <span className="text-[11.5px] text-slate-500">{step.email}</span></div>
                          ))
                        : target.route || "HR approver"}
                    </td>
                    <td className="px-3 py-2"><span className="rounded-full bg-[#DDF1E5] px-2 py-0.5 text-[11.5px] font-bold text-[#15803D]">Added</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
            {error ? <p className="mt-2 text-[12.5px] font-semibold text-[#B42318]">{error}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={BTN} onClick={() => setStep("details")} disabled={busy}>Back</button>
              <button type="button" className={BTN} onClick={close} disabled={busy}>Cancel</button>
              <button type="button" className={BTN_P} onClick={confirm} disabled={busy}>{busy ? "Sending…" : "Send for approval"}</button>
            </div>
          </div>
        </div>
      );
    }
  }
  return { open, dialog, busy };
}