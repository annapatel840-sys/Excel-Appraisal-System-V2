import { useCallback, useState } from "react";

import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { showNotice } from "@/lib/show-notice";

// Withdraw for the Exceptional appraisal (Appraisal Sheet and Detailed Screen share it).
//
//  * Only the Tech-ED can withdraw, while the cycle is open and the request is In approval or Sent back.
//  * A reason is required (the server checks it too) and goes into the request history.
//  * The status becomes Withdrawn and the reserved amount is released. Withdrawn is NOT final:
//    the fields stay editable and "Send for approval" is available again (approval restarts
//    from the first level).
//
//   const { askWithdraw, withdrawDialog, withdrawing, withdrawingKey } =
//     useExceptionalWithdraw({ cycleId, readOnly, onDone: load });
//   askWithdraw(employee, requestRow)

const employeeKeyOf = (value) =>
  String(value?.emp_id || value?.empId || value?.employee_master_id || "").trim().toLowerCase();
const requestIdOf = (request) =>
  String(request?.ROWID || request?.rowid || request?.id || "").trim();

const OVERLAY = "fixed inset-0 z-[80] flex items-center justify-center bg-[#0f1f33]/45 p-4";
const BTN = "h-9 rounded-md border border-[#17365d] bg-white px-4 text-[13px] font-bold text-[#17365d] hover:bg-[#eef4fb] disabled:opacity-50";
const BTN_DANGER = "h-9 rounded-md border border-[#B42318] bg-[#B42318] px-4 text-[13px] font-bold text-white hover:bg-[#912018] disabled:opacity-50";

export function useExceptionalWithdraw({ cycleId, readOnly = false, onDone }) {
  const [target, setTarget] = useState(null); // { employee, request }
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = useCallback(() => {
    setTarget(null);
    setReason("");
    setError("");
  }, []);

  const askWithdraw = useCallback(
    (employee, request) => {
      if (!employee || !cycleId) return;
      if (readOnly) {
        showNotice("This appraisal cycle is read-only.");
        return;
      }
      const status = String(request?.request_status || "").trim().toLowerCase();
      if (!["in approval", "sent back"].includes(status)) {
        showNotice("Only an Exceptional appraisal that is In approval or Sent back can be withdrawn.");
        return;
      }
      if (!requestIdOf(request)) {
        showNotice("The Exceptional approval request ID is missing.");
        return;
      }
      setReason("");
      setError("");
      setTarget({ employee, request });
    },
    [cycleId, readOnly],
  );

  const confirm = async () => {
    if (!target || busy) return;
    const text = reason.trim();
    if (!text) {
      setError("Enter a reason to withdraw this request.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await payrollCycleRequest("exceptional-requests", {
        method: "POST",
        body: { action: "withdraw", cycleId, requestId: requestIdOf(target.request), remarks: text },
      });
      showNotice("Withdrawn. The reserved amount is released. You can edit the request and send it again.");
      close();
      await onDone?.();
    } catch (err) {
      setError(err?.message || "Unable to withdraw this Exceptional appraisal.");
    } finally {
      setBusy(false);
    }
  };

  let withdrawDialog = null;
  if (target) {
    const employee = target.employee;
    const name = employee?.name || employee?.employee_name || employee?.empId || employee?.emp_id;
    const empId = employee?.empId || employee?.emp_id;
    withdrawDialog = (
      <div className={OVERLAY} role="dialog" aria-modal="true" aria-label="Withdraw" style={{ fontFamily: 'Inter, "Segoe UI", Arial, sans-serif' }}>
        <div className="w-full max-w-[520px] rounded-2xl bg-white p-6 shadow-2xl">
          <h3 className="text-[17px] font-extrabold text-[#102a43]">Withdraw · {empId ? empId + " - " : ""}{name}</h3>
          <p className="mt-1 text-[12.5px] text-slate-500">
            The request stops and its reserved amount is released back to the Exceptional budget. It stays editable:
            you can change it and send it for approval again, and approval will restart from the first level.
          </p>
          <label className="mt-3 block text-[13px] font-semibold text-[#102a43]">
            Reason <small className="font-semibold text-[#B42318]">Required</small>
            <textarea
              autoFocus
              rows={3}
              value={reason}
              onChange={(event) => { setReason(event.target.value); setError(""); }}
              className={"mt-1 w-full resize-none rounded-lg border p-2 text-[14px] font-normal " + (error ? "border-[#B42318]" : "border-[#cfd8e3]")}
            />
          </label>
          {error ? <p className="mt-2 text-[12.5px] font-semibold text-[#B42318]">{error}</p> : null}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={BTN} onClick={close} disabled={busy}>Cancel</button>
            <button type="button" className={BTN_DANGER} onClick={confirm} disabled={busy}>{busy ? "Withdrawing…" : "Withdraw"}</button>
          </div>
        </div>
      </div>
    );
  }

  return {
    askWithdraw,
    withdrawDialog,
    withdrawing: busy,
    withdrawingKey: busy && target ? employeeKeyOf(target.employee) : "",
  };
}
