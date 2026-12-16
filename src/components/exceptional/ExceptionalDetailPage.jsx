// import { useCallback, useEffect, useRef, useState } from "react";
// import { AppShell } from "@/components/appraisal/AppShell";
// import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";
// import { useAppraisal } from "@/lib/appraisal-store";
// import { useAccess } from "@/lib/access-store";
// import { useCatalystUser } from "@/lib/catalyst-auth";
// import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
// import { showNotice } from "@/lib/show-notice";
// import {
//   buildExceptionalAggregateRecord,
//   getExceptionalBonusSummary,
//   schedulePayload,
// } from "@/components/exceptional/ExceptionalBonusView";

// const employeeKey = (value) =>
//   String(value?.emp_id || value?.empId || value?.employee_master_id || "").trim().toLowerCase();

// // Exceptional keeps the existing Detailed Screen layout. PB/RB values are
// // sourced from Bonus_Details / prior payroll and saved to the
// // Exceptional tables. Approval reuses Exceptional_Appraisal_Requests.
// export function ExceptionalDetailPage() {
//   const { cycleId, readOnlyCycle } = useAppraisal();
//   const access = useAccess();
//   const catalystUser = useCatalystUser();
//   const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//   const isTechEd = role.includes("teched");

//   const [data, setData] = useState({ appraisal: [], bonuses: [], consolidatedBonus: [] });
//   const [requests, setRequests] = useState([]);
//   const [sending, setSending] = useState(false);
//   const [withdrawing, setWithdrawing] = useState(false);
//   const [saving, setSaving] = useState(false);
//   const pendingSavesRef = useRef(0);

//   const load = useCallback(async () => {
//     if (!cycleId) {
//       setData({ appraisal: [], bonuses: [], consolidatedBonus: [] });
//       setRequests([]);
//       return;
//     }
//     const [result, requestRows] = await Promise.all([
//       payrollCycleRequest("exceptional-data", { fresh: true, query: { cycleId } }),
//       payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId } }).catch(() => []),
//     ]);
//     setData({
//       appraisal: Array.isArray(result?.appraisal) ? result.appraisal : [],
//       bonuses: Array.isArray(result?.bonuses) ? result.bonuses : [],
//     });
//     setRequests(
//       (Array.isArray(requestRows) ? requestRows : []).sort(
//         (a, b) => Date.parse(b.created_at || b.CREATEDTIME || 0) - Date.parse(a.created_at || a.CREATEDTIME || 0),
//       ),
//     );
//   }, [cycleId]);

//   useEffect(() => {
//     load().catch((error) => showNotice(error?.message || "Unable to load Exceptional employee details."));
//   }, [load]);

//   const save = useCallback(async (recordType, record) => {
//     if (readOnlyCycle) throw new Error("This appraisal cycle is read-only.");
//     if (!cycleId) throw new Error("No Exceptional appraisal cycle is selected.");
//     pendingSavesRef.current += 1;
//     setSaving(true);
//     try {
//       await payrollCycleRequest("exceptional-data", {
//         method: "POST",
//         body: { cycleId, recordType, records: Array.isArray(record.records) ? record.records : [record] },
//       });
//       await load();
//       showNotice("Exceptional " + (recordType === "APPRAISAL" ? "appraisal" : "bonus") + " details saved.");
//     } catch (error) {
//       showNotice(error?.message || "Unable to save Exceptional details.");
//       throw error;
//     } finally {
//       pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
//       setSaving(pendingSavesRef.current > 0);
//     }
//   }, [cycleId, readOnlyCycle, load]);

//   const sendForApproval = useCallback(async (activeEmployee) => {
//     if (!activeEmployee || !cycleId) return;
//     if (readOnlyCycle) {
//       showNotice("This appraisal cycle is read-only.");
//       return;
//     }
//     const empId = activeEmployee.empId || activeEmployee.emp_id;
//     const key = employeeKey(activeEmployee);
//     const request = requests.find((item) => employeeKey(item) === key) || {};
//     const requestStatus = String(request.request_status || "").toLowerCase();
//     if (!["approved", "sent back"].includes(requestStatus)) {
//       showNotice("The Exceptional request must be approved or sent back before submitting the appraisal.");
//       return;
//     }

//     const appraisalRecord = data.appraisal.find((item) => employeeKey(item) === key) || {};
//     const bonusRecords = data.bonuses.filter((item) => employeeKey(item) === key);
//     const summaryRow = { ...activeEmployee, empId, appraisalRecord, bonusRecords };
//     const pb = getExceptionalBonusSummary(summaryRow, "PB");
//     const rb = getExceptionalBonusSummary(summaryRow, "RB");
//     const nextUnpaidMonth = (summary, fallback) =>
//       summary.annualRecords.find((record) =>
//         !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) && record.payment_month,
//       )?.payment_month || fallback || "";

//     const scheduleRows = [];
//     if (!pb.requestRecords.length && pb.newAmount > 0) {
//       scheduleRows.push(schedulePayload(summaryRow, "PB", null, {
//         source: "Exceptional request",
//         installment_no: 1,
//         payment_month: nextUnpaidMonth(pb, activeEmployee.monthPB),
//         installment_amount: pb.newAmount,
//         new_request_amount: pb.newAmount,
//         payment_status: "Pending",
//       }));
//     }
//     if (!rb.requestRecords.length && rb.newAmount > 0) {
//       scheduleRows.push(schedulePayload(summaryRow, "RB", null, {
//         source: "Exceptional request",
//         installment_no: 1,
//         payment_month: nextUnpaidMonth(rb, activeEmployee.monthRB),
//         installment_amount: rb.newAmount,
//         new_request_amount: rb.newAmount,
//         payment_status: "Pending",
//         retention_period_months: rb.retention || activeEmployee.retentionPeriodMonths || 0,
//         repay_if_leaves: Boolean(rb.repay || activeEmployee.repayIfLeaves),
//       }));
//     }

//     setSending(true);
//     try {
//       const aggregate = buildExceptionalAggregateRecord(summaryRow, "PB", pb.newAmount);
//       await payrollCycleRequest("exceptional-data", {
//         method: "POST",
//         body: { cycleId, recordType: "BONUS", records: [...scheduleRows, aggregate] },
//       });
//       await payrollCycleRequest("exceptional-requests", {
//         method: "POST",
//         body: { action: "submit_appraisal", cycleId, empId },
//       });
//       showNotice("Exceptional appraisal sent to the assigned HR approver.");
//       await load();
//     } catch (error) {
//       showNotice(error?.message || "Unable to send this appraisal for approval.");
//     } finally {
//       setSending(false);
//     }
//   }, [cycleId, readOnlyCycle, requests, data, load]);

//   const withdraw = useCallback(async (activeEmployee) => {
//     if (!activeEmployee || !cycleId) return;
//     if (readOnlyCycle) {
//       showNotice("This appraisal cycle is read-only.");
//       return;
//     }
//     const key = employeeKey(activeEmployee);
//     const request = requests.find((item) => employeeKey(item) === key) || {};
//     const status = String(request.request_status || "").toLowerCase();
//     if (!["in approval", "sent back"].includes(status)) {
//       showNotice("Only an Exceptional appraisal that is In approval or Sent back can be withdrawn.");
//       return;
//     }
//     const requestId = String(request.ROWID || request.rowid || request.id || "").trim();
//     if (!requestId) {
//       showNotice("The Exceptional approval request ID is missing.");
//       return;
//     }
//     setWithdrawing(true);
//     try {
//       await payrollCycleRequest("exceptional-requests", {
//         method: "POST",
//         body: { action: "withdraw", cycleId, requestId },
//       });
//       showNotice("Exceptional appraisal withdrawn.");
//       await load();
//     } catch (error) {
//       showNotice(error?.message || "Unable to withdraw this Exceptional appraisal.");
//     } finally {
//       setWithdrawing(false);
//     }
//   }, [cycleId, readOnlyCycle, requests, load]);

//   return (
//     <AppShell>
//       <DetailScreenPage
//         exceptionalMode
//         exceptionalData={data}
//         onExceptionalSave={save}
//         onExceptionalSendForApproval={isTechEd && !readOnlyCycle ? sendForApproval : undefined}
//         onExceptionalWithdraw={isTechEd && !readOnlyCycle ? withdraw : undefined}
//         exceptionalRequests={requests}
//         exceptionalSaving={saving}
//         exceptionalSending={sending}
//         exceptionalWithdrawing={withdrawing}
//       />
//     </AppShell>
//   );
// }
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/appraisal/AppShell";
import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";
import { useAppraisal } from "@/lib/appraisal-store";
import { useAccess } from "@/lib/access-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { loadExceptionalApprover } from "./exceptional-approver";
import { showNotice } from "@/lib/show-notice";
import { useExceptionalReview } from "@/components/exceptional/ExceptionalReview";
import { submitExceptionalForApproval, useExceptionalSendFlow } from "@/components/exceptional/ExceptionalSendDialogs";
import { approvalOf, approverRoleOf, computeExceptionalBudget, exceptionalDeltaOf } from "@/components/exceptional/exceptional-status";
import { techEdOwnerForLogin, useBudget } from "@/lib/budget-store";
import {
  buildExceptionalAggregateRecord,
  buildExceptionalEmployees,
  getExceptionalBonusSummary,
  mergeBonusDraft,
  schedulePayload,
} from "@/components/exceptional/ExceptionalBonusView";

const employeeKey = (value) =>
  String(value?.emp_id || value?.empId || value?.employee_master_id || "").trim().toLowerCase();

// Exceptional keeps the existing Detailed Screen layout. PB/RB values are
// sourced from Bonus_Details / prior payroll and saved to the
// Exceptional tables. Approval reuses Exceptional_Appraisal_Requests.
export function ExceptionalDetailPage() {
  const { cycleId: storeCycleId, cycleType: storeCycleType, readOnlyCycle } = useAppraisal();
  // Right after switching from Annual the store still holds the Annual cycle;
  // exceptional-data rejects that id with 409, so wait for the Exceptional one.
  const cycleId = String(storeCycleType || "").trim().toLowerCase() === "exceptional" ? storeCycleId : "";
  const access = useAccess();
  const catalystUser = useCatalystUser();
  const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  // Reviewers: Location HR, Finance Controller and HR each act on their own stage of
  // the approval chain (the server decides which one is live for an employee).
  const approverRole = approverRoleOf(access.role, access.roleLabel, catalystUser?.role);
  const isHr = Boolean(approverRole) && !isTechEd;

  // A role added as a trigger on HR Operations > Approval Matrix (e.g. Location HR) starts requests like the
  // Tech-ED does: Send for approval / Resend / Withdraw. The server says which trigger this login is.
  const [matrixTrigger, setMatrixTrigger] = useState("");
  useEffect(() => {
    let live = true;
    loadExceptionalApprover()
      .then((result) => { if (live) setMatrixTrigger(String(result?.trigger || "")); })
      .catch(() => { if (live) setMatrixTrigger(""); });
    return () => { live = false; };
  }, []);
  const canTrigger = isTechEd || Boolean(matrixTrigger);

  const [data, setData] = useState({ appraisal: [], bonuses: [] });
  const [requests, setRequests] = useState([]);
  const [sending, setSending] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [saving, setSaving] = useState(false);
  const pendingSavesRef = useRef(0);

  const load = useCallback(async () => {
    if (!cycleId) {
      setData({ appraisal: [], bonuses: [], consolidatedBonus: [] });
      setRequests([]);
      return;
    }
    const [result, requestRows] = await Promise.all([
      payrollCycleRequest("exceptional-data", { fresh: true, query: { cycleId } }),
      payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId } }).catch((error) => {
        // Without the request list "Send for approval" stays disabled, so say why.
        showNotice(error?.message || "Unable to load the Exceptional approval requests.");
        return [];
      }),
    ]);
    setData({
      appraisal: Array.isArray(result?.appraisal) ? result.appraisal : [],
      bonuses: Array.isArray(result?.bonuses) ? result.bonuses : [],
      consolidatedBonus: Array.isArray(result?.consolidatedBonus) ? result.consolidatedBonus : [],
    });
    setRequests(
      (Array.isArray(requestRows) ? requestRows : []).sort(
        (a, b) => Date.parse(b.created_at || b.CREATEDTIME || 0) - Date.parse(a.created_at || a.CREATEDTIME || 0),
      ),
    );
  }, [cycleId]);

  useEffect(() => {
    load().catch((error) => showNotice(error?.message || "Unable to load Exceptional employee details."));
  }, [load]);

  const save = useCallback(async (recordType, record) => {
    if (readOnlyCycle) throw new Error("This appraisal cycle is read-only.");
    if (!cycleId) throw new Error("No Exceptional appraisal cycle is selected.");
    pendingSavesRef.current += 1;
    setSaving(true);
    try {
      const records = Array.isArray(record.records) ? record.records : [record];
      await payrollCycleRequest("exceptional-data", {
        method: "POST",
        body: { cycleId, recordType, records },
      });
      // Keep the edited value visible immediately; avoid a full detail reload
      // and success toast for every field change (e.g. New Title).
      if (recordType === "APPRAISAL") {
        setData((current) => ({
          ...current,
          appraisal: current.appraisal.map((row) =>
            employeeKey(row) === employeeKey(records[0])
              ? { ...row, ...records[0] }
              : row,
          ),
        }));
      } else if (recordType === "BONUS" && records.some((row) => String(row.record_type || "").toUpperCase() === "CONSOLIDATED")) {
        // Aggregate rows are stored in Consolidated_Bonus, not Bonus_Details.
        await load();
      } else if (recordType === "BONUS") {
        setData((current) => ({
          ...current,
          bonuses: [
            ...current.bonuses.filter((row) =>
              !records.some((saved) =>
                employeeKey(saved) === employeeKey(row) &&
                String(saved.bonus_type || saved.type || "").toUpperCase() === String(row.bonus_type || row.type || "").toUpperCase() &&
                String(saved.payment_month || "") === String(row.payment_month || ""),
              ),
            ),
            ...records,
          ],
        }));
      }
    } catch (error) {
      showNotice(error?.message || "Unable to save Exceptional details.");
      throw error;
    } finally {
      pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
      setSaving(pendingSavesRef.current > 0);
    }
  }, [cycleId, readOnlyCycle, load]);

  const sendForApproval = useCallback(async (activeEmployee, details = {}) => {
    if (!activeEmployee || !cycleId) return;
    if (readOnlyCycle) {
      showNotice("This appraisal cycle is read-only.");
      return;
    }
    const key = employeeKey(activeEmployee);
    const request = requests.find((item) => employeeKey(item) === key) || {};
    const requestStatus = String(request.request_status || "").toLowerCase();
    // No request yet (employee added straight onto the sheet): sending the appraisal raises it.
    if (requestStatus && !["approved", "sent back"].includes(requestStatus)) {
      showNotice("The Exceptional request must be approved or sent back before submitting the appraisal.");
      return;
    }

    setSending(true);
    try {
      await submitExceptionalForApproval({ cycleId, employee: activeEmployee, data, request, details });
      if (typeof details.onSent === "function") details.onSent(); // the screen's bonus draft has been saved
      showNotice("Exceptional appraisal sent to the assigned HR approver.");
      await load();
    } catch (error) {
      showNotice(error?.message || "Unable to send this appraisal for approval.");
      throw error;
    } finally {
      setSending(false);
    }
  }, [cycleId, readOnlyCycle, requests, data, load]);

  const withdraw = useCallback(async (activeEmployee) => {
    if (!activeEmployee || !cycleId) return;
    if (readOnlyCycle) {
      showNotice("This appraisal cycle is read-only.");
      return;
    }
    const key = employeeKey(activeEmployee);
    const request = requests.find((item) => employeeKey(item) === key) || {};
    const status = String(request.request_status || "").toLowerCase();
    if (!["in approval", "sent back"].includes(status)) {
      showNotice("Only an Exceptional appraisal that is In approval or Sent back can be withdrawn.");
      return;
    }
    const requestId = String(request.ROWID || request.rowid || request.id || "").trim();
    if (!requestId) {
      showNotice("The Exceptional approval request ID is missing.");
      return;
    }
    setWithdrawing(true);
    try {
      await payrollCycleRequest("exceptional-requests", {
        method: "POST",
        body: { action: "withdraw", cycleId, requestId },
      });
      showNotice("Exceptional appraisal withdrawn.");
      await load();
    } catch (error) {
      showNotice(error?.message || "Unable to withdraw this Exceptional appraisal.");
    } finally {
      setWithdrawing(false);
    }
  }, [cycleId, readOnlyCycle, requests, load]);

  // Budget figures for the "Send for approval" pop-up.
  const { budgetMasterRows = [], budgetDistributionRows = [], techEdOwners = [], activeBudgetCycleId = "" } = useBudget();
  const allocatedBudget = useMemo(() => {
    const cycleKey = String(activeBudgetCycleId || "");
    const num = (v) => Number(String(v ?? "").replace(/[₹,\s]/g, "")) || 0;
    if (isTechEd) {
      const owner = techEdOwnerForLogin(techEdOwners, catalystUser, (item) =>
        [item?.employee_id, item?.row_id, item?.ROWID, item?.assignment, item?.name, item?.email, item?.email_id]
          .filter(Boolean)
          .some((value) => String(value).trim().toLowerCase() === String(catalystUser?.empId || catalystUser?.emp_id || catalystUser?.email || catalystUser?.name || "").trim().toLowerCase()),
      );
      const ids = [
        catalystUser?.empId, catalystUser?.emp_id, catalystUser?.employee_id, catalystUser?.employeeId,
        owner?.employee_id, owner?.row_id, owner?.ROWID, owner?.assignment, owner?.name,
      ].map((v) => String(v || "").trim().toLowerCase()).filter(Boolean);
      const mine = budgetDistributionRows.find((item) => {
        if (String(item.appraisal_cycle_id || "") !== cycleKey) return false;
        const raw = String(item.appraiser_tech_ed_id || item.tech_ed_id || "").trim().toLowerCase();
        return ids.some((id) => raw === id || raw.split(/\s+-\s+/).includes(id));
      });
      return num(mine?.applied_budget ?? mine?.calculated_budget);
    }
    const master = budgetMasterRows.find((item) => String(item.appraisal_cycle_id || "") === cycleKey);
    return num(master?.org_budget_base ?? master?.applied_budget);
  }, [activeBudgetCycleId, budgetDistributionRows, budgetMasterRows, catalystUser, isTechEd, techEdOwners]);
  const budgetEmployees = useMemo(() => {
    const ids = new Set();
    [...data.appraisal, ...data.bonuses, ...requests].forEach((item) => {
      const key = employeeKey(item);
      if (key) ids.add(key);
    });
    const rows = [...ids].map((key) => ({ emp_id: key, empId: key }));
    return buildExceptionalEmployees(rows, { appraisal: data.appraisal, bonuses: data.bonuses, requests });
  }, [data, requests]);
  const budgetFigures = useMemo(
    () => computeExceptionalBudget(budgetEmployees, getExceptionalBonusSummary, allocatedBudget),
    [budgetEmployees, allocatedBudget],
  );

  const sendFlow = useExceptionalSendFlow({
    budget: budgetFigures,
    trigger: matrixTrigger || "Tech-ED",
    onSend: (info, details) => sendForApproval(info.employee, { ...details, offer: info.offer, bonusDraft: info.bonusDraft, onSent: info.onSent }),
  });
  const requestSend = useCallback((activeEmployee, extra = {}) => {
    if (!activeEmployee) return;
    const key = employeeKey(activeEmployee);
    const request = requests.find((item) => employeeKey(item) === key) || {};
    const requestState = String(request.request_status || "").toLowerCase();
    if (requestState && !["approved", "sent back"].includes(requestState)) {
      showNotice("The Exceptional request must be approved or sent back before submitting the appraisal.");
      return;
    }
    const appraisalRecord = data.appraisal.find((item) => employeeKey(item) === key) || {};
    // The Detailed Screen's draft (not saved yet) is included so the pop-up shows the real figures.
    const bonusRecords = mergeBonusDraft(data.bonuses.filter((item) => employeeKey(item) === key), extra.bonusDraft);
    const row = { ...activeEmployee, appraisalRecord, bonusRecords, requestRecord: request };
    sendFlow.open({
      employee: row,
      bonusDraft: extra.bonusDraft || [],
      onSent: extra.onBonusDraftSent,
      delta: exceptionalDeltaOf(row, getExceptionalBonusSummary),
      hike: Number(appraisalRecord.hike_amount) || 0,
      offer: Number(extra.offer) || Number(appraisalRecord.offer_ctc) || 0,
      lastYearCtc: Number(extra.lastYearCtc) || 0,
      route: request.approval_assignee_name
        ? "HR · " + request.approval_assignee_name
        : String(request.approval_chain || "").toUpperCase() === "GLOBAL_HR" ? "Global HR" : "Assigned Location HR",
    });
  }, [requests, data, sendFlow]);

  // The Tech-ED is told in the Notices bar when an approver sends an appraisal back (or rejects it).
  const returnedNotices = useMemo(() => {
    if (!canTrigger) return [];
    return requests.flatMap((request) => {
      const status = String(request.request_status || "").trim().toLowerCase();
      if (!["sent back", "rejected"].includes(status)) return [];
      const last = [...(approvalOf(request)?.decisions || [])].reverse()[0];
      if (!last || !["sent_back", "rejected"].includes(last.decision)) return [];
      const sentBack = last.decision === "sent_back";
      const who = [request.emp_id, request.employee_name].filter(Boolean).join(" · ");
      return [{
        key: "exceptional-" + (request.ROWID || request.emp_id) + "-" + (last.at || status),
        kind: "exceptional",
        tag: sentBack ? "Sent back" : "Rejected",
        text: who + " was " + (sentBack ? "sent back" : "rejected") + " by " + last.label,
        sub: last.remarks || undefined,
        at: last.at,
      }];
    });
  }, [canTrigger, requests]);

  const { askReview, reviewDialog, reviewing } = useExceptionalReview({ cycleId, onDone: load });
  const review = useCallback(
    (activeEmployee, action) => {
      const key = employeeKey(activeEmployee);
      askReview(
        { ...activeEmployee, requestRecord: requests.find((item) => employeeKey(item) === key) || {} },
        action,
      );
    },
    [askReview, requests],
  );

  return (
    <AppShell>
      {reviewDialog}
      {sendFlow.dialog}
      <DetailScreenPage
        exceptionalMode
        exceptionalData={data}
        onExceptionalSave={save}
        onExceptionalSendForApproval={canTrigger && !readOnlyCycle ? requestSend : undefined}
        onExceptionalWithdraw={canTrigger && !readOnlyCycle ? withdraw : undefined}
        // A trigger login (e.g. Location HR) sees the review buttons only while something is waiting for it.
        onExceptionalReview={((isHr && !matrixTrigger) || requests.some((item) => item.can_review)) && !readOnlyCycle ? review : undefined}
        exceptionalReviewing={reviewing}
        exceptionalNotices={returnedNotices}
        exceptionalRequests={requests}
        exceptionalSaving={saving}
        exceptionalSending={sending}
        exceptionalWithdrawing={withdrawing}
      />
    </AppShell>
  );
}