import { loadMatrix } from "@/components/employee-master/exceptionalConfigStore";
import { useCallback, useState } from "react";

import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { showNotice } from "@/lib/show-notice";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { afterExceptionalReview } from "@/lib/exceptional-letters";
import { APPROVAL_STAGE_LABEL, approvalOf, requestStatusOf } from "./exceptional-status";

const requestIdOf = (request) =>
  String(request?.ROWID || request?.rowid || request?.id || "").trim();

const ACTION_COPY = {
  approve: {
    title: "Approve Exceptional appraisal",
    button: "Approve",
    done: "Exceptional appraisal approved.",
    remarkLabel: "Remarks (optional)",
    required: false,
    tone: "#15803D",
  },
  send_back: {
    title: "Send back to Tech-ED",
    button: "Send back",
    done: "Sent back to the Tech-ED with your remarks.",
    remarkLabel: "Changes required *",
    required: true,
    tone: "#B54708",
  },
  reject: {
    title: "Reject Exceptional appraisal",
    button: "Reject",
    done: "Exceptional appraisal rejected.",
    remarkLabel: "Rejection reason *",
    required: true,
    tone: "#B42318",
  },
};

// Approve / Send back / Reject for an Exceptional appraisal that is "In
// approval". It uses the same backend actions as the Requests inbox
// (exceptional-requests: approve | send_back | reject), so the routing rules
// (Global HR vs the assigned Location HR) stay enforced on the server.
//
//   const { askReview, reviewDialog, reviewing } = useExceptionalReview({ cycleId, onDone });
//   askReview(employee, "approve")   // employee must carry requestRecord
// "Actions Allowed" of the Approval Matrix level that matches the request's current stage.
const STAGE_MATCH = { location_hr: /location\s*hr/i, finance: /finance/i, hr: /^hr( admin| partner)?$/i };
const ACT_KEY = { approve: "approve", reject: "reject", send_back: "back" };
function isAllowed(employee, action) {
  const approval = approvalOf(employee?.requestRecord);
  const stage = approval?.current;
  if (approval?.acts) return approval.acts[stage]?.[ACT_KEY[action]] !== false;
  const test = STAGE_MATCH[stage];
  if (!test) return true;
  const levels = loadMatrix().flows["Counter Offer"]?.levels || [];
  const level = levels.find((v) => v.who === "role" && test.test(v.role)) || levels.find((v) => test.test(v.label));
  return level ? !!level.acts?.[ACT_KEY[action]] : true;
}

export function useExceptionalReview({ cycleId, onDone }) {
  const [target, setTarget] = useState(null); // { employee, action }
  const [remarks, setRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const catalystUser = useCatalystUser();
  const actorName = catalystUser?.name || "HR";

  const run = useCallback(
    async (employee, action, text) => {
      const request = employee?.requestRecord || {};
      const requestId = requestIdOf(request);
      if (!cycleId || !requestId) {
        showNotice("The Exceptional approval request ID is missing.");
        return;
      }
      if (requestStatusOf(employee) !== "in approval") {
        showNotice("Only a request that is In approval can be reviewed.");
        return;
      }
      setReviewing(true);
      try {
        const result = await payrollCycleRequest("exceptional-requests", {
          method: "POST",
          body: { action, cycleId, requestId, remarks: text || "" },
        });
        const approval = approvalOf(request);
        const stages = approval?.stages || [];
        const nextStage = action === "approve" ? stages[stages.indexOf(approval?.current) + 1] : "";
        showNotice(
          nextStage
            ? "Approved. Sent on to the " + ((approval?.labels || APPROVAL_STAGE_LABEL)[nextStage] || "next approver") + "."
            : ACTION_COPY[action].done,
        );
        setTarget(null);
        setRemarks("");
        await onDone?.();
        // Final approval of the appraisal: make that employee's letter now (Exceptional cycles
        // do not wait for the cycle to close). Errors are reported, never block the approval.
        if (action === "approve") await afterExceptionalReview(result, { cycleId, actor: actorName });
      } catch (error) {
        showNotice(error?.message || "Unable to update this Exceptional appraisal.");
      } finally {
        setReviewing(false);
      }
    },
    [cycleId, onDone, actorName],
  );

  const askReview = useCallback(
    (employee, action) => {
      if (!isAllowed(employee, action)) {
        window.alert("This action is not allowed at this approval level.");
        return;
      }
      if (action === "approve") {
        setRemarks("");
        setTarget({ employee, action });
        return;
      }
      setRemarks("");
      setTarget({ employee, action });
    },
    [],
  );

  const copy = target ? ACTION_COPY[target.action] : null;
  const employee = target?.employee;
  const reviewDialog = target ? (
    <div
      className="fixed inset-0 z-[9600] flex items-center justify-center bg-[rgba(16,42,67,0.35)] p-3"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="exceptional-review-title"
        className="w-full max-w-[380px] rounded-xl bg-white p-4 shadow-[0_10px_30px_rgba(16,42,67,0.3)]"
      >
        <h4 id="exceptional-review-title" className="m-0 text-[13px] font-bold text-[#102a43]">
          {copy.title}
        </h4>
        <p className="mt-1 text-xs text-[#556880]">
          {(employee?.empId || employee?.emp_id) + " - " + (employee?.name || employee?.employee_name || "")}
          {approvalOf(employee?.requestRecord)?.current
            ? " · " + ((approvalOf(employee.requestRecord).labels || APPROVAL_STAGE_LABEL)[approvalOf(employee.requestRecord).current] || "") + " stage"
            : ""}
        </p>
        <label className="mt-3 block text-xs font-semibold text-[#102a43]">
          {copy.remarkLabel}
          <textarea
            value={remarks}
            onChange={(event) => setRemarks(event.target.value)}
            maxLength={255}
            rows={3}
            autoFocus
            placeholder={target.action === "send_back" ? "Explain what the Tech-ED needs to correct…" : target.action === "reject" ? "Explain why this is being rejected…" : "Add a remark for the history (optional)"}
            className="mt-1 block w-full resize-y rounded-md border border-[#d1d5db] p-1.5 font-[inherit] text-xs font-normal"
          />
        </label>
        <p className="mt-1 text-[11px] text-[#556880]">The remark is saved in the request history and the audit trail.</p>
        <div className="mt-3 flex justify-end gap-1.5">
          <button
            type="button"
            disabled={reviewing}
            onClick={() => setTarget(null)}
            className="h-7 rounded-md border border-[#d1d5db] bg-white px-3 text-xs font-bold text-[#102a43] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={reviewing || (copy.required && !remarks.trim())}
            onClick={() => run(employee, target.action, remarks.trim())}
            className="h-7 rounded-md border px-3 text-xs font-bold text-white disabled:opacity-50"
            style={{ background: copy.tone, borderColor: copy.tone }}
          >
            {reviewing ? "Saving…" : copy.button}
          </button>
        </div>
      </section>
    </div>
  ) : null;

  return { askReview, reviewDialog, reviewing };
}

const REVIEW_BTN =
  "h-[22px] rounded-[11px] border px-2.5 text-[10.5px] font-bold disabled:cursor-not-allowed disabled:opacity-40";

// Compact buttons for a table row (reference ".rl" pills).
export function ReviewButtons({ employee, onReview, disabled }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {isAllowed(employee, "send_back") && (
      <button type="button" disabled={disabled} onClick={() => onReview(employee, "send_back")} className={REVIEW_BTN + " border-[#17365d] bg-white text-[#17365d] hover:bg-[#dcebff]"}>
        Send back
      </button>
      )}
      {isAllowed(employee, "reject") && (
      <button type="button" disabled={disabled} onClick={() => onReview(employee, "reject")} className={REVIEW_BTN + " border-[#B42318] bg-white text-[#B42318] hover:bg-[#FEF2F2]"}>
        Reject
      </button>
      )}
      {isAllowed(employee, "approve") && (
      <button type="button" disabled={disabled} onClick={() => onReview(employee, "approve")} className={REVIEW_BTN + " border-[#15803D] bg-[#15803D] text-white hover:brightness-95"}>
        Approve
      </button>
      )}
    </span>
  );
}