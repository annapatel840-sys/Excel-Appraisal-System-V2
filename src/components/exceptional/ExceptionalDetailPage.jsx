import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/appraisal/AppShell";
import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";
import { useAppraisal } from "@/lib/appraisal-store";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { showNotice } from "@/lib/show-notice";

// Exceptional keeps the existing Detailed Screen layout. Only its PB/RB values
// are sourced from Exceptional_Bonus_Details and saved to the Exceptional tables.
export function ExceptionalDetailPage() {
  const { cycleId, readOnlyCycle } = useAppraisal();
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
    await payrollCycleRequest("exceptional-data", {
      method: "POST",
      body: { cycleId, recordType, records: Array.isArray(record.records) ? record.records : [record] },
    });
    if (recordType === "APPRAISAL" && record.hike_amount !== undefined) {
      await payrollCycleRequest("exceptional-data", {
        method: "POST",
        body: { cycleId, recordType: "BONUS", records: [{
          emp_id: record.emp_id, record_type: "CONSOLIDATED", bonus_type: "PB/RB",
          source: "Exceptional request", hike_amount: Number(record.hike_amount) || 0,
        }] },
      });
    }
    await load();
    showNotice("Exceptional " + (recordType === "APPRAISAL" ? "appraisal" : "bonus") + " details saved.");
  }, [cycleId, readOnlyCycle, load]);

  return (
    <AppShell>
      <DetailScreenPage exceptionalMode exceptionalData={data} onExceptionalSave={save} />
    </AppShell>
  );
}
