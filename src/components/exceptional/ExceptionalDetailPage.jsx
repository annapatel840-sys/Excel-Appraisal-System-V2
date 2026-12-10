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
// // sourced from Exceptional_Bonus_Details / prior payroll and saved to the
// // Exceptional tables. Approval reuses Exceptional_Appraisal_Requests.
// export function ExceptionalDetailPage() {
//   const { cycleId, readOnlyCycle } = useAppraisal();
//   const access = useAccess();
//   const catalystUser = useCatalystUser();
//   const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//   const isTechEd = role.includes("teched");

//   const [data, setData] = useState({ appraisal: [], bonuses: [] });
//   const [requests, setRequests] = useState([]);
//   const [sending, setSending] = useState(false);
//   const [withdrawing, setWithdrawing] = useState(false);
//   const [saving, setSaving] = useState(false);
//   const pendingSavesRef = useRef(0);

//   const load = useCallback(async () => {
//     if (!cycleId) {
//       setData({ appraisal: [], bonuses: [] });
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

import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/appraisal/AppShell";
import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";
import { useAppraisal } from "@/lib/appraisal-store";
import { useAccess } from "@/lib/access-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { showNotice } from "@/lib/show-notice";
import { useExceptionalReview } from "@/components/exceptional/ExceptionalReview";
import {
  buildExceptionalAggregateRecord,
  getExceptionalBonusSummary,
  schedulePayload,
} from "@/components/exceptional/ExceptionalBonusView";

const employeeKey = (value) =>
  String(value?.emp_id || value?.empId || value?.employee_master_id || "").trim().toLowerCase();

// Exceptional keeps the existing Detailed Screen layout. PB/RB values are
// sourced from Exceptional_Bonus_Details / prior payroll and saved to the
// Exceptional tables. Approval reuses Exceptional_Appraisal_Requests.
export function ExceptionalDetailPage() {
  const { cycleId, readOnlyCycle } = useAppraisal();
  const access = useAccess();
  const catalystUser = useCatalystUser();
  const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  const isHr = role.includes("hr") && !isTechEd;

  const [data, setData] = useState({ appraisal: [], bonuses: [] });
  const [requests, setRequests] = useState([]);
  const [sending, setSending] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [saving, setSaving] = useState(false);
  const pendingSavesRef = useRef(0);

  const load = useCallback(async () => {
    if (!cycleId) {
      setData({ appraisal: [], bonuses: [] });
      setRequests([]);
      return;
    }
    const [result, requestRows] = await Promise.all([
      payrollCycleRequest("exceptional-data", { fresh: true, query: { cycleId } }),
      payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId } }).catch(() => []),
    ]);
    setData({
      appraisal: Array.isArray(result?.appraisal) ? result.appraisal : [],
      bonuses: Array.isArray(result?.bonuses) ? result.bonuses : [],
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
      await payrollCycleRequest("exceptional-data", {
        method: "POST",
        body: { cycleId, recordType, records: Array.isArray(record.records) ? record.records : [record] },
      });
      await load();
      showNotice("Exceptional " + (recordType === "APPRAISAL" ? "appraisal" : "bonus") + " details saved.");
    } catch (error) {
      showNotice(error?.message || "Unable to save Exceptional details.");
      throw error;
    } finally {
      pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
      setSaving(pendingSavesRef.current > 0);
    }
  }, [cycleId, readOnlyCycle, load]);

  const sendForApproval = useCallback(async (activeEmployee) => {
    if (!activeEmployee || !cycleId) return;
    if (readOnlyCycle) {
      showNotice("This appraisal cycle is read-only.");
      return;
    }
    const empId = activeEmployee.empId || activeEmployee.emp_id;
    const key = employeeKey(activeEmployee);
    const request = requests.find((item) => employeeKey(item) === key) || {};
    const requestStatus = String(request.request_status || "").toLowerCase();
    if (!["approved", "sent back"].includes(requestStatus)) {
      showNotice("The Exceptional request must be approved or sent back before submitting the appraisal.");
      return;
    }

    const appraisalRecord = data.appraisal.find((item) => employeeKey(item) === key) || {};
    const bonusRecords = data.bonuses.filter((item) => employeeKey(item) === key);
    const summaryRow = { ...activeEmployee, empId, appraisalRecord, bonusRecords };
    const pb = getExceptionalBonusSummary(summaryRow, "PB");
    const rb = getExceptionalBonusSummary(summaryRow, "RB");
    const nextUnpaidMonth = (summary, fallback) =>
      summary.annualRecords.find((record) =>
        !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) && record.payment_month,
      )?.payment_month || fallback || "";

    const scheduleRows = [];
    if (!pb.requestRecords.length && pb.newAmount > 0) {
      scheduleRows.push(schedulePayload(summaryRow, "PB", null, {
        source: "Exceptional request",
        installment_no: 1,
        payment_month: nextUnpaidMonth(pb, activeEmployee.monthPB),
        installment_amount: pb.newAmount,
        new_request_amount: pb.newAmount,
        payment_status: "Pending",
      }));
    }
    if (!rb.requestRecords.length && rb.newAmount > 0) {
      scheduleRows.push(schedulePayload(summaryRow, "RB", null, {
        source: "Exceptional request",
        installment_no: 1,
        payment_month: nextUnpaidMonth(rb, activeEmployee.monthRB),
        installment_amount: rb.newAmount,
        new_request_amount: rb.newAmount,
        payment_status: "Pending",
        retention_period_months: rb.retention || activeEmployee.retentionPeriodMonths || 0,
        repay_if_leaves: Boolean(rb.repay || activeEmployee.repayIfLeaves),
      }));
    }

    setSending(true);
    try {
      const aggregate = buildExceptionalAggregateRecord(summaryRow, "PB", pb.newAmount);
      await payrollCycleRequest("exceptional-data", {
        method: "POST",
        body: { cycleId, recordType: "BONUS", records: [...scheduleRows, aggregate] },
      });
      await payrollCycleRequest("exceptional-requests", {
        method: "POST",
        body: { action: "submit_appraisal", cycleId, empId },
      });
      showNotice("Exceptional appraisal sent to the assigned HR approver.");
      await load();
    } catch (error) {
      showNotice(error?.message || "Unable to send this appraisal for approval.");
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
      <DetailScreenPage
        exceptionalMode
        exceptionalData={data}
        onExceptionalSave={save}
        onExceptionalSendForApproval={isTechEd && !readOnlyCycle ? sendForApproval : undefined}
        onExceptionalWithdraw={isTechEd && !readOnlyCycle ? withdraw : undefined}
        onExceptionalReview={isHr && !readOnlyCycle ? review : undefined}
        exceptionalReviewing={reviewing}
        exceptionalRequests={requests}
        exceptionalSaving={saving}
        exceptionalSending={sending}
        exceptionalWithdrawing={withdrawing}
      />
    </AppShell>
  );
}