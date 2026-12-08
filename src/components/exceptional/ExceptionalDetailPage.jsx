import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/appraisal/AppShell";
import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";
import { getExceptionalBonusSummary } from "./ExceptionalBonusView";
import { useAppraisal } from "@/lib/appraisal-store";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { showNotice } from "@/lib/show-notice";

// Exceptional keeps the existing Detailed Screen layout. Only its PB/RB values
// are sourced from Exceptional_Bonus_Details and saved to the Exceptional tables.
export function ExceptionalDetailPage() {
  const { cycleId, readOnlyCycle, rows = [] } = useAppraisal();
  const [data, setData] = useState({ appraisal: [], bonuses: [] });

  const load = useCallback(async () => {
    if (!cycleId) {
      setData({ appraisal: [], bonuses: [] });
      return;
    }
    const result = await payrollCycleRequest("exceptional-data", { fresh: true, query: { cycleId } });
    setData({
      appraisal: Array.isArray(result?.appraisal) ? result.appraisal : [],
      bonuses: Array.isArray(result?.bonuses) ? result.bonuses : [],
    });
  }, [cycleId]);

  useEffect(() => {
    load().catch((error) => showNotice(error?.message || "Unable to load Exceptional employee details."));
  }, [load]);

  const save = useCallback(async (recordType, record) => {
    if (readOnlyCycle) throw new Error("This appraisal cycle is read-only.");
    try {
      await payrollCycleRequest("exceptional-data", {
      method: "POST",
      body: { cycleId, recordType, records: Array.isArray(record.records) ? record.records : [record] },
    });
    if (recordType === "APPRAISAL" && record.hike_amount !== undefined) {
      const employeeKey = String(record.emp_id || "").trim().toLowerCase();
      const employeeBonuses = data.bonuses.filter((item) => String(item.emp_id || "").trim().toLowerCase() === employeeKey);
      const employeeAppraisal = data.appraisal.find((item) => String(item.emp_id || "").trim().toLowerCase() === employeeKey) || {};
      const baseEmployee = rows.find((item) => String(item.emp_id || item.empId || "").trim().toLowerCase() === employeeKey) || {};
      const summaryRow = { ...baseEmployee, empId: record.emp_id, appraisalRecord: { ...employeeAppraisal, ...record }, bonusRecords: employeeBonuses };
      const pb = getExceptionalBonusSummary(summaryRow, "PB");
      const rb = getExceptionalBonusSummary(summaryRow, "RB");
      const hike = Number(record.hike_amount) || 0;
      await payrollCycleRequest("exceptional-data", {
        method: "POST",
        body: { cycleId, recordType: "BONUS", records: [{
          emp_id: record.emp_id, record_type: "CONSOLIDATED", bonus_type: "PB/RB",
          source: "Exceptional request", hike_amount: hike,
          ...(pb.hasCommittedSource ? { pb_committed_this_fy: pb.committed } : {}),
          ...(pb.hasAnnualSource ? { pb_annual_amount: pb.annual } : {}),
          ...(pb.hasPaidSource ? { pb_paid_amount: pb.paid } : {}),
          ...(pb.hasDueSource ? { pb_due_amount: pb.due } : {}),
          pb_new_amount: pb.newAmount, pb_delta: pb.delta,
          ...(rb.hasCommittedSource ? { rb_committed_this_fy: rb.committed } : {}),
          ...(rb.hasAnnualSource ? { rb_annual_amount: rb.annual } : {}),
          ...(rb.hasPaidSource ? { rb_paid_amount: rb.paid } : {}),
          ...(rb.hasDueSource ? { rb_due_amount: rb.due } : {}),
          rb_new_amount: rb.newAmount, rb_delta: rb.delta,
          total_to_be_paid_this_fy: pb.committed + rb.committed,
          total_paid_amount: pb.paid + rb.paid,
          total_new_bonus: pb.newAmount + rb.newAmount,
          total_bonus_delta: pb.delta + rb.delta,
          budget_delta: hike + pb.delta + rb.delta,
        }] },
      });
    }
      await load();
      showNotice("Exceptional " + (recordType === "APPRAISAL" ? "appraisal" : "bonus") + " details saved.");
    } catch (error) {
      showNotice(error?.message || "Unable to save Exceptional details.");
      throw error;
    }
  }, [cycleId, readOnlyCycle, load, data, rows]);

  return (
    <AppShell>
      <DetailScreenPage exceptionalMode exceptionalData={data} onExceptionalSave={save} />
    </AppShell>
  );
}
