import { cloneElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { SheetPage } from "@/routes/sheet";
import { NotesPopover } from "@/components/appraisal/AppraisalGrid";
import { cn } from "@/lib/utils";
import { useAccess } from "@/lib/access-store";
import { useAppraisal } from "@/lib/appraisal-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useViewAs } from "@/lib/view-as-store";
import { useCurrentCycleName } from "@/lib/current-cycle";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { loadExceptionalApprover } from "./exceptional-approver";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { fetchEmployeeHistory } from "@/lib/employee-history";
import { useExceptionalCycleId } from "./use-exceptional-cycle-id";
import { getPriorDetailHistory, prefetchDetailHistory } from "@/components/appraisal/DetailScreenPage";
import { ExceptionalTableTools } from "./ExceptionalTableTools";
import { openExceptionalDetail } from "./exceptional-routes";
import { showNotice } from "@/lib/show-notice";
import { setSelectedEmpId } from "@/lib/selected-employee";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  ExceptionalBonusView,
  buildExceptionalEmployees,
  getExceptionalBonusSummary,
} from "./ExceptionalBonusView";
import { techEdOwnerForLogin, useBudget } from "@/lib/budget-store";
import { ExceptionalBudgetBar } from "./ExceptionalBudgetBar";
import { ExceptionalSidePanel } from "./ExceptionalSidePanel";
import { ExceptionalApprovalPending } from "./ExceptionalApprovalPending";
import { ReviewButtons, useExceptionalReview } from "./ExceptionalReview";
import { approverRoleOf, canReview, computeExceptionalBudget, exceptionalDeltaOf } from "./exceptional-status";
import { submitExceptionalForApproval, useExceptionalSendFlow } from "./ExceptionalSendDialogs";
import { useExceptionalWithdraw } from "./ExceptionalWithdraw";

const BASE_TABS = ["Exceptional Report", "Consolidated", "PB", "RB"];
const money = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
    Number(value) || 0,
  );
const empKey = (row) =>
  String(row?.emp_id || row?.empId || "")
    .trim()
    .toLowerCase();

// Panel geometry shared by the docked sheet and the side panel (px).
const PANEL_RIGHT = 8;
const PANEL_BOTTOM = 12;
const PANEL_GAP = 6; // space left between the sheet card and the panel

// The sheet card always fills the viewport down to the bottom margin; while the employee panel is open it is stretched to exactly the panel's height
// (same top, same bottom) and its right edge stops PANEL_GAP px short of the panel. Both are measured
// from the sheet's real position, so they stay aligned whatever the header above it is doing.
function useDockedSheet(open) {
  const sheetRef = useRef(null);
  const [dock, setDock] = useState(null);

  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = sheetRef.current;
      const parent = el?.parentElement;
      if (!el || !parent) return;
      const viewW = document.documentElement.clientWidth;
      const viewH = window.innerHeight;
      const panelW = Math.min(viewW * 0.38, 320);
      const panelLeft = viewW - PANEL_RIGHT - panelW;
      const top = Math.max(8, Math.round(el.getBoundingClientRect().top));
      const height = Math.max(320, viewH - PANEL_BOTTOM - top);
      const pStyle = getComputedStyle(parent);
      const parentRight = parent.getBoundingClientRect().right - (parseFloat(pStyle.paddingRight) || 0) - (parseFloat(pStyle.borderRightWidth) || 0);
      const marginRight = open ? Math.max(0, Math.round(parentRight - (panelLeft - PANEL_GAP))) : 0;
      setDock((prev) => (prev && prev.top === top && prev.height === height && prev.marginRight === marginRight ? prev : { top, height, marginRight }));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    if (observer && sheetRef.current?.parentElement) observer.observe(sheetRef.current.parentElement);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      observer?.disconnect();
    };
  }, [open]);

  return { sheetRef, dock };
}

const DOCKED_SHEET_CSS = `
.exc-docked > .exc-docked-main { display: flex; flex-direction: column; flex: 1 1 auto; height: auto; min-height: 0; }
 .exc-docked-main > * { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
.exc-docked .exc-scroll { max-height: none !important; flex: 1 1 auto; min-height: 0; }
`;

export function ExceptionalSheetPage() {
  const { readOnlyCycle, cycleId: storeCycleId, cycleType: storeCycleType, rows = [] } = useAppraisal();
  // Right after switching from Annual the store still holds the Annual cycle;
  // exceptional-data rejects that id with 409, so wait for the Exceptional one.
  // The header's Exceptional cycle is used until the store has loaded it.
  const cycleId = useExceptionalCycleId(storeCycleId, storeCycleType);
  const access = useAccess();
  const catalystUser = useCatalystUser();
  const currentCycleName = useCurrentCycleName();
  const role = String(access.role || catalystUser?.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  // "View as Tech-ED" is only a screen preview; Add / Remove employee tell the backend to answer as the Tech-ED.
  const { effectiveId: viewAsId } = useViewAs();
  const actingAsTechEd = isTechEd || viewAsId === "teched";
  const viewAsParam = actingAsTechEd ? "teched" : "";
  const isHr = role.includes("hr") && !isTechEd;
  const readOnly = readOnlyCycle || !access.canScreen("appraisalSheet", "edit");
  // HR sees a 5th tab with the payout calendar.
  const TABS = isHr ? [...BASE_TABS, "Bonus payout"] : BASE_TABS;
  const { budgetMasterRows = [], budgetDistributionRows = [], techEdOwners = [], activeBudgetCycleId = "", loading: budgetLoading } = useBudget();

  const [tab, setTab] = useState(TABS[0]);
  const [notesOpen, setNotesOpen] = useState(false);
  const notesRootRef = useRef(null);
  const [data, setData] = useState({ appraisal: [], bonuses: [] });
  const [historyBaseByEmployee, setHistoryBaseByEmployee] = useState({});
  const [historyBaseLoading, setHistoryBaseLoading] = useState(true);
  const syncedBasePayRef = useRef(new Set());
  const [requests, setRequests] = useState([]);
  const [isMatrixApprover, setIsMatrixApprover] = useState(false);
  const [matrixTrigger, setMatrixTrigger] = useState(""); // Approval Matrix trigger this login starts requests for (besides Tech-ED)
  const [matrixCanRemove, setMatrixCanRemove] = useState(false); // "Remove" ticked in the Approval Matrix
  const canTrigger = isTechEd || Boolean(matrixTrigger);
  const [dataError, setDataError] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const { sheetRef: dockedSheetRef, dock: sheetDock } = useDockedSheet(Boolean(selectedEmployee));
  // The highlighted row of the Appraisal Sheet: the employee opened on the Detailed Screen (or the
  // first one) until someone else is clicked. It is separate from the side panel above, which
  // only opens when a row is clicked.
  const [activeEmployee, setActiveEmployee] = useState(null);
  const [employeeHistory, setEmployeeHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyReload, setHistoryReload] = useState(0);
  const [exceptionalPanelWidth, setExceptionalPanelWidth] = useState(320);
  const [sending, setSending] = useState(false);
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);
  const [availableEmployees, setAvailableEmployees] = useState([]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [addingEmployees, setAddingEmployees] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [annualConfirm, setAnnualConfirm] = useState(null); // employee waiting for "remove from Annual cycle?" answer
  const canAddEmployees = !role.includes("compmanager") && (role.includes("hr") || isTechEd);

  const openAddEmployee = useCallback(async () => {
    if (!cycleId || !canAddEmployees) return;
    setAddEmployeeOpen(true);
    setLoadingEmployees(true);
    setSelectedEmployeeIds([]);
    setAddSearch("");
    setAnnualConfirm(null);
    try {
      const result = await payrollCycleRequest("exceptional-employees", {
        fresh: true,
        query: { cycleId, viewAs: viewAsParam },
      });
      const list = Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : [];
      setAvailableEmployees(list);
    } catch (error) {
      showNotice(error?.message || "Unable to load active employees.");
      setAvailableEmployees([]);
    } finally {
      setLoadingEmployees(false);
    }
  }, [cycleId, canAddEmployees, viewAsParam]);

  // Filters while typing: any part of the name or the ID matches.
  const visibleAddEmployees = useMemo(() => {
    const term = addSearch.trim().toLowerCase();
    if (!term) return availableEmployees;
    return availableEmployees.filter((employee) =>
      String(employee.name || "").toLowerCase().includes(term) || String(employee.empId || "").toLowerCase().includes(term));
  }, [availableEmployees, addSearch]);

  const loadExceptionalData = useCallback(async () => {
    if (!cycleId) {
      setHistoryBaseLoading(false);
      setData({ appraisal: [], bonuses: [] });
      setRequests([]);
      return;
    }
    setDataError("");
    setHistoryBaseLoading(true);
    try {
      const [result, requestRows] = await Promise.all([
        // The sheet's own data: do not wait behind the shared roster /
        // budget / audit reads in the request queue.
        payrollCycleRequest("exceptional-data", {
          fresh: true,
          query: { cycleId },
          priority: "high",
        }),
        payrollCycleRequest("exceptional-requests", {
          fresh: true,
          query: { cycleId },
          priority: "high",
        }).catch(() => []),
      ]);
      setData({
        appraisal: Array.isArray(result?.appraisal) ? result.appraisal : [],
        bonuses: Array.isArray(result?.bonuses) ? result.bonuses : [],
        historyBonuses: Array.isArray(result?.historyBonuses) ? result.historyBonuses : [],
        previousBonuses: Array.isArray(result?.previousBonuses) ? result.previousBonuses : [],
        consolidatedBonus: Array.isArray(result?.consolidatedBonus) ? result.consolidatedBonus : [],
        previousCycle: result?.previousCycle || null,
      });
      setRequests(Array.isArray(requestRows) ? requestRows : []);
    } catch (error) {
      setDataError(
        error?.message ||
          "Unable to load Exceptional appraisal and bonus data.",
      );
    } finally {
    }
  }, [cycleId]);

  // Match the Detailed Screen's exact Current Annual Base Pay source:
  // appraisalhistoryapi -> immediately previous cycle -> Payroll_Data new_base_pay,
  // falling back to the previous row's calculated New Base Pay.
  useEffect(() => {
    const employeeIds = [...new Map((data.appraisal || [])
      .map((record) => [
        empKey(record),
        String(record.emp_id || record.empId || "").trim(),
      ])
      .filter(([key, id]) => key && id)).entries()];
    if (!employeeIds.length) {
      setHistoryBaseByEmployee({});
      setHistoryBaseLoading(false);
      return undefined;
    }
    let cancelled = false;
    setHistoryBaseLoading(true);
    Promise.all(employeeIds.map(async ([employeeKey, employeeId]) => {
      try {
        // Keep the original Employee ID casing used by the Detailed Screen API.
        const history = await prefetchDetailHistory(employeeId);
        // Match Detailed Screen exactly: exclude the live Exceptional row and
        // use the immediately preceding Annual or Exceptional cycle.
        const previous = getPriorDetailHistory(history, currentCycleName)[0] || null;
        const basePay = Number(previous?.payrollNewBasePay) || Number(previous?.newBasePay) || 0;
        return [employeeKey, basePay];
      } catch {
        return [employeeKey, 0];
      }
    })).then((entries) => {
      if (!cancelled) {
        setHistoryBaseByEmployee(Object.fromEntries(entries.filter(([, value]) => value > 0)));
        setHistoryBaseLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [cycleId, currentCycleName, data.appraisal]);

  const reportData = useMemo(() => ({
    ...data,
    appraisal: (data.appraisal || []).map((record) => {
      const historyBase = Number(historyBaseByEmployee[empKey(record)]) || 0;
      return historyBase > 0
        ? { ...record, current_annual_base_pay: historyBase, currentAnnualBasePay: historyBase }
        : record;
    }),
  }), [data, historyBaseByEmployee]);

  // Persist the Detailed Screen's authoritative prior-cycle base pay on the
  // Exceptional_Appraisal_Sheet row. The in-memory overlay above keeps the
  // grid correct immediately; this write makes the value survive refreshes.
  useEffect(() => {
    if (!cycleId || !data.appraisal?.length) return;
    const pending = [];
    for (const record of data.appraisal) {
      const employeeKey = empKey(record);
      const employeeId = String(record.emp_id || record.empId || "").trim();
      const basePay = Number(historyBaseByEmployee[employeeKey]) || 0;
      if (!employeeKey || !employeeId || basePay <= 0) continue;
      const storedBase = Number(record.current_annual_base_pay ?? record.currentAnnualBasePay) || 0;
      if (Math.abs(storedBase - basePay) < 0.01) continue;
      const syncKey = `${cycleId}|${employeeKey}|${basePay}`;
      if (syncedBasePayRef.current.has(syncKey)) continue;
      syncedBasePayRef.current.add(syncKey);
      pending.push({ employeeKey, employeeId, basePay, syncKey });
    }
    if (!pending.length) return;
    let cancelled = false;
    (async () => {
      try {
        for (let index = 0; index < pending.length; index += 200) {
          const batch = pending.slice(index, index + 200);
          await payrollCycleRequest("exceptional-data", {
            method: "POST",
            body: {
              cycleId,
              recordType: "APPRAISAL",
              records: batch.map(({ employeeId, basePay }) => ({
                emp_id: employeeId,
                current_annual_base_pay: basePay,
              })),
            },
          });
          if (!cancelled) {
            const savedByEmployee = new Map(batch.map(({ employeeKey, basePay }) => [employeeKey, basePay]));
            setData((current) => ({
              ...current,
              appraisal: (current.appraisal || []).map((record) => {
                const savedBase = savedByEmployee.get(empKey(record));
                return savedBase > 0
                  ? { ...record, current_annual_base_pay: savedBase, currentAnnualBasePay: savedBase }
                  : record;
              }),
            }));
          }
        }
      } catch (error) {
        console.error("[Exceptional Report] Unable to persist prior-cycle Current Annual Base Pay:", error);
      }
    })();
    return () => { cancelled = true; };
  }, [cycleId, data.appraisal, historyBaseByEmployee]);

  const removeFromExceptional = useCallback(async () => {
    const target = removeTarget;
    if (!cycleId || !target || removing) return;
    setRemoving(true);
    try {
      await payrollCycleRequest("exceptional-employees", {
        method: "POST",
        body: { action: "remove", cycleId, empId: target.empId, viewAs: viewAsParam },
      });
      showNotice(target.empId + " was removed from the Exceptional cycle.");
      setRemoveTarget(null);
      if (selectedEmployee && String(selectedEmployee.empId || selectedEmployee.emp_id) === String(target.empId)) setSelectedEmployee(null);
      await loadExceptionalData();
    } catch (error) {
      showNotice(error?.message || "Unable to remove this employee from the Exceptional cycle.");
    } finally {
      setRemoving(false);
    }
  }, [cycleId, removeTarget, removing, selectedEmployee, loadExceptionalData, viewAsParam]);

  const addSelectedEmployees = useCallback(async () => {
    if (!cycleId || !selectedEmployeeIds.length || addingEmployees) return;
    setAddingEmployees(true);
    try {
      await payrollCycleRequest("exceptional-employees", {
        method: "POST",
        body: {
          cycleId,
          viewAs: viewAsParam,
          employeeIds: selectedEmployeeIds,
          // Only sent after the person answered Yes to "remove from the Annual cycle?" for each such employee.
          confirmAnnualRemoval: availableEmployees.some((employee) => employee.annualActive && selectedEmployeeIds.includes(employee.empId)),
        },
      });
      showNotice(selectedEmployeeIds.length + " employee(s) added to the Exceptional Report.");
      setAddEmployeeOpen(false);
      setSelectedEmployeeIds([]);
      await loadExceptionalData();
    } catch (error) {
      showNotice(error?.message || "Unable to add employees to this Exceptional cycle.");
    } finally {
      setAddingEmployees(false);
    }
  }, [cycleId, selectedEmployeeIds, availableEmployees, addingEmployees, loadExceptionalData, viewAsParam]);

  useEffect(() => {
    loadExceptionalData();
  }, [loadExceptionalData]);

  // Is this login on the approval process (Approval Matrix levels / default approver roles)?
  useEffect(() => {
    let live = true;
    loadExceptionalApprover()
      .then((result) => {
        if (!live) return;
        setIsMatrixApprover(Boolean(result?.approver));
        setMatrixCanRemove(Boolean(result?.canRemove));
        setMatrixTrigger(result?.trigger && !isTechEd ? String(result.trigger) : "");
      })
      .catch(() => {
        if (!live) return;
        setIsMatrixApprover(false);
        setMatrixCanRemove(false);
        setMatrixTrigger("");
      });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!notesOpen) return undefined;
    const closeOutside = (event) => {
      if (!notesRootRef.current?.contains(event.target)) setNotesOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [notesOpen]);

  // Clicking a row selects it.
  useEffect(() => {
    if (selectedEmployee) setActiveEmployee(selectedEmployee);
  }, [selectedEmployee]);

  // Remember the selected employee for the Detailed Screen (same as the annual Appraisal Sheet).
  const activeEmpId = activeEmployee?.empId || activeEmployee?.emp_id || "";
  useEffect(() => {
    if (activeEmpId) setSelectedEmpId(activeEmpId);
  }, [activeEmpId]);

  const historyReloadSeenRef = useRef(historyReload);
  useEffect(() => {
    const empId = activeEmployee?.empId || activeEmployee?.emp_id;
    if (!empId) return undefined;
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError("");
    // Shared with the Detailed Screen; the Reload button (historyReload) reads it again.
    const fresh = historyReloadSeenRef.current !== historyReload;
    historyReloadSeenRef.current = historyReload;
    fetchEmployeeHistory(empId, { cycleName: currentCycleName, fresh })
      .then((records) => {
        if (!cancelled) setEmployeeHistory(records);
      })
      .catch((error) => {
        if (!cancelled) {
          setEmployeeHistory([]);
          setHistoryError(error?.message || "Unable to load employee appraisal history.");
        }
      })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [activeEmployee?.empId, activeEmployee?.emp_id, currentCycleName, historyReload]);

  const saveExceptionalRecord = useCallback(
    async (recordType, record) => {
      if (!cycleId) throw new Error("No active Exceptional cycle is selected.");
      if (readOnly) throw new Error("This appraisal cycle is read-only.");
      try {
        const result = await payrollCycleRequest("exceptional-data", {
          method: "POST",
          body: {
            cycleId,
            recordType,
            records: Array.isArray(record.records) ? record.records : [record],
          },
        });
        if (result?.success === false) {
          throw new Error(result?.message || "Exceptional data was not saved.");
        }
        // New PB / New RB are saved as Bonus_Details records. Recalculate the
        // Exceptional_Appraisal_Sheet totals after those writes as well as after
        // an appraisal-field edit, so the report always reflects the latest detail entry.
        if (recordType === "BONUS") {
          const incomingRecords = Array.isArray(record.records) ? record.records : [record];
          const sourceRecord = incomingRecords.find((item) => item?.emp_id || item?.empId) || {};
          const employeeKey = String(sourceRecord.emp_id || sourceRecord.empId || "").trim().toLowerCase();
          if (employeeKey) {
            const employeeBonuses = data.bonuses.filter((item) => empKey(item) === employeeKey);
            const employeeAppraisal = reportData.appraisal.find((item) => empKey(item) === employeeKey) || {};
            const baseEmployee = rows.find((item) => empKey(item) === employeeKey) || {};
            const summaryRow = {
              ...baseEmployee,
              empId: sourceRecord.emp_id || sourceRecord.empId,
              appraisalRecord: employeeAppraisal,
              bonusRecords: [
                ...(data.historyBonuses || []).filter((item) => empKey(item) === employeeKey),
                ...employeeBonuses,
                ...incomingRecords.filter((item) => empKey(item) === employeeKey),
              ],
              consolidatedBonus: (data.consolidatedBonus || []).find((item) =>
                empKey(item) === employeeKey &&
                String(item.appraisal_cycle_id?.ROWID || item.appraisal_cycle_id?.rowid || item.appraisal_cycle_id?.id || item.appraisal_cycle_id || "") === String(cycleId)),
              previousCycle: data.previousCycle || null,
            };
            const pb = getExceptionalBonusSummary(summaryRow, "PB");
            const rb = getExceptionalBonusSummary(summaryRow, "RB");
            const currentAnnualBasePay = Number(historyBaseByEmployee[employeeKey] ?? employeeAppraisal.current_annual_base_pay ?? employeeAppraisal.currentAnnualBasePay ?? baseEmployee.currentAnnualBasePay ?? baseEmployee.current_annual_base_pay ?? 0) || 0;
            const hike = Number(employeeAppraisal.hike_amount) || 0;
            const newBasePay = currentAnnualBasePay + hike;
            const totalCTCWithRewards =
              newBasePay + (Number(pb.newAmount) || 0) + (Number(rb.newAmount) || 0);
            await payrollCycleRequest("exceptional-data", {
              method: "POST",
              body: {
                cycleId,
                recordType: "APPRAISAL",
                records: [{
                  emp_id: sourceRecord.emp_id || sourceRecord.empId,
                  current_annual_base_pay: currentAnnualBasePay,
                  new_base_salary: newBasePay,
                  last_archived_pb_to_be_paid: Number(pb.committed) || 0,
                  last_archived_rb_to_be_paid: Number(rb.committed) || 0,
                  pb_for_this_year: Number(pb.annual) || 0,
                  rb_for_this_year: Number(rb.annual) || 0,
                  new_pb: Number(pb.newAmount) || 0,
                  new_rb: Number(rb.newAmount) || 0,
                  total_ctc_with_rewards: totalCTCWithRewards,
                }],
              },
            });
          }
        }
        if (recordType === "APPRAISAL" && record.hike_amount !== undefined) {
          const employeeKey = String(record.emp_id || "")
            .trim()
            .toLowerCase();
          const employeeBonuses = data.bonuses.filter(
            (item) => empKey(item) === employeeKey,
          );
          const employeeAppraisal =
            data.appraisal.find((item) => empKey(item) === employeeKey) || {};
          const baseEmployee =
            rows.find((item) => empKey(item) === employeeKey) || {};
          const summaryRow = {
            ...baseEmployee,
            empId: record.emp_id,
            appraisalRecord: { ...employeeAppraisal, ...record },
            bonusRecords: [
              ...(data.historyBonuses || []).filter((item) => empKey(item) === employeeKey),
              ...employeeBonuses,
            ],
            consolidatedBonus: (data.consolidatedBonus || []).find((item) =>
              empKey(item) === employeeKey &&
              String(item.appraisal_cycle_id?.ROWID || item.appraisal_cycle_id?.rowid || item.appraisal_cycle_id?.id || item.appraisal_cycle_id || "") === String(cycleId)),
            previousCycle: data.previousCycle || null,
          };
          const pb = getExceptionalBonusSummary(summaryRow, "PB");
          const rb = getExceptionalBonusSummary(summaryRow, "RB");
          const hike = Number(record.hike_amount) || 0;
          const currentAnnualBasePay = Number(
            historyBaseByEmployee[employeeKey] ??
            summaryRow.appraisalRecord?.current_annual_base_pay ??
            summaryRow.appraisalRecord?.currentAnnualBasePay ??
            summaryRow.currentAnnualBasePay ??
            summaryRow.current_annual_base_pay ?? 0
          ) || 0;
          const newBasePay = currentAnnualBasePay + hike;
          const newPB = Number(record.new_pb ?? pb.newAmount) || 0;
          const newRB = Number(record.new_rb ?? rb.newAmount) || 0;
          const totalCTCWithRewards = newBasePay + newPB + newRB;
          await payrollCycleRequest("exceptional-data", {
            method: "POST",
            body: {
              cycleId,
              recordType: "APPRAISAL",
              records: [{
                emp_id: record.emp_id,
                current_annual_base_pay: currentAnnualBasePay,
                new_base_salary: newBasePay,
                last_archived_pb_to_be_paid: Number(pb.committed) || 0,
                last_archived_rb_to_be_paid: Number(rb.committed) || 0,
                pb_for_this_year: Number(pb.annual) || 0,
                rb_for_this_year: Number(rb.annual) || 0,
                new_pb: newPB,
                new_rb: newRB,
                total_ctc_with_rewards: totalCTCWithRewards,
              }],
            },
          });
          // Previous-position columns are written only when not stored yet.
          const storedAgg = (data.consolidatedBonus || []).find((item) =>
            empKey(item) === employeeKey &&
            String(item.appraisal_cycle_id?.ROWID || item.appraisal_cycle_id?.rowid || item.appraisal_cycle_id?.id || item.appraisal_cycle_id || "") === String(cycleId)) || {};
          const storedEmpty = (field) => storedAgg[field] === undefined || storedAgg[field] === null || storedAgg[field] === "";
          await payrollCycleRequest("exceptional-data", {
            method: "POST",
            body: {
              cycleId,
              recordType: "BONUS",
              records: [
                {
                  emp_id: record.emp_id,
                  record_type: "CONSOLIDATED",
                  hike_amount: hike,
                  ...(pb.hasCommittedSource && storedEmpty("pb_committed_this_fy")
                    ? { pb_committed_this_fy: pb.committed }
                    : {}),
                  ...(pb.hasAnnualSource && storedEmpty("pb_annual_amount")
                    ? { pb_annual_amount: pb.annual }
                    : {}),
                  ...(pb.hasPaidSource && storedEmpty("pb_paid_amount") ? { pb_paid_amount: pb.paid } : {}),
                  ...(pb.hasDueSource && storedEmpty("pb_due_amount") ? { pb_due_amount: pb.due } : {}),
                  pb_new_amount: pb.newAmount,
                  ...(rb.hasCommittedSource && storedEmpty("rb_committed_this_fy")
                    ? { rb_committed_this_fy: rb.committed }
                    : {}),
                  ...(rb.hasAnnualSource && storedEmpty("rb_annual_amount")
                    ? { rb_annual_amount: rb.annual }
                    : {}),
                  ...(rb.hasPaidSource && storedEmpty("rb_paid_amount") ? { rb_paid_amount: rb.paid } : {}),
                  ...(rb.hasDueSource && storedEmpty("rb_due_amount") ? { rb_due_amount: rb.due } : {}),
                  rb_new_amount: rb.newAmount,
                  total_to_be_paid_this_fy: pb.committed + rb.committed,
                  total_paid_amount: pb.paid + rb.paid,
                  total_new_bonus: pb.newAmount + rb.newAmount,
                  budget_delta: hike + pb.delta + rb.delta,
                },
              ],
            },
          });
        }
        await loadExceptionalData();
        return true;
      } catch (error) {
        showNotice(error?.message || "Unable to save Exceptional data.");
        throw error;
      }
    },
    [cycleId, readOnly, loadExceptionalData, data, reportData, historyBaseByEmployee, rows],
  );

  const requestsByEmployee = useMemo(() => {
    const map = new Map();
    [...requests]
      .sort(
        (a, b) =>
          Date.parse(b.created_at || b.CREATEDTIME || 0) -
          Date.parse(a.created_at || a.CREATEDTIME || 0),
      )
      .forEach((request) => {
        const key = empKey(request);
        if (key && !map.has(key)) map.set(key, request);
      });
    return map;
  }, [requests]);

  // Withdraw asks for a reason first (required). Withdrawn is not final: the row stays editable
  // and "Send again for approval" appears.
  const { askWithdraw, withdrawDialog, withdrawingKey: withdrawingEmployeeKey } = useExceptionalWithdraw({
    cycleId,
    readOnly,
    onDone: loadExceptionalData,
  });
  const withdrawForEmployee = useCallback(
    (row) => askWithdraw(row, requestsByEmployee.get(empKey(row)) || {}),
    [askWithdraw, requestsByEmployee],
  );
  const selectedKey = empKey(selectedEmployee);
  const selectedAppraisal =
    data.appraisal.find((row) => empKey(row) === selectedKey) || {};
  const selectedRequest = requestsByEmployee.get(selectedKey) || {};
  const selectedBonusRecords = data.bonuses.filter(
    (row) => empKey(row) === selectedKey,
  );
  const selectedBaseEmployee =
    rows.find((row) => empKey(row) === selectedKey) || {};
  const selectedEmployeeData = selectedEmployee
    ? {
        ...selectedBaseEmployee,
        ...selectedEmployee,
        empId: selectedEmployee.empId || selectedEmployee.emp_id,
        name: selectedEmployee.name || selectedEmployee.employee_name,
        appraiserTechED: selectedEmployee.appraiserTechED || selectedEmployee.appraiser_tech_ed || selectedBaseEmployee.appraiserTechED || selectedBaseEmployee.appraiser_tech_ed || "",
        compManager: selectedEmployee.appraiserTechED || selectedEmployee.appraiser_tech_ed || selectedBaseEmployee.appraiserTechED || selectedBaseEmployee.appraiser_tech_ed || selectedEmployee.compManager || selectedEmployee.comp_manager || "",
        appraisalRecord: selectedAppraisal,
        bonusRecords: selectedBonusRecords,
        requestRecord: selectedRequest,
      }
    : null;
  const selectedPB = getExceptionalBonusSummary(selectedEmployeeData, "PB");
  const selectedRB = getExceptionalBonusSummary(selectedEmployeeData, "RB");
  const totalNewBonus = selectedPB.newAmount + selectedRB.newAmount;
  const totalPaidBonus = selectedPB.paid + selectedRB.paid;
  const selectedHistory = useMemo(
    () => employeeHistory.map((item) => ({
      ...item,
      cycleName: item.cycleName || item.cycle_name || item.appraisal_cycle_name || item.appraisal_cycle || item.appraisal_year || "",
      cycleType: item.cycleType || item.cycle_type || item.appraisal_cycle_type || "",
      year: item.year || item.appraisal_year || item.fy_year || "",
      // New Base Pay falls back to Base Pay + Hike when the payroll row has no new_base_pay, the
      // same rule as the history table, so the side panel and the history never disagree.
      newBasePay: Number(item.newBasePay ?? item.new_base_pay ?? 0) ||
        (Number(item.basePay ?? item.base_pay ?? item.current_base_pay ?? 0) || 0) + (Number(item.hikeAmount ?? item.hike_amount ?? 0) || 0),
      basePay: Number(item.basePay ?? item.base_pay ?? item.current_base_pay ?? 0) || 0,
      hikeAmount: Number(item.hikeAmount ?? item.hike_amount ?? 0) || 0,
      performanceBonus: Number(item.performanceBonus ?? item.performance_bonus ?? 0) || 0,
      retentionBonus: Number(item.retentionBonus ?? item.retention_bonus ?? 0) || 0,
      targetPB: Number(item.targetPB ?? item.target_pb ?? item.target_performance_bonus ?? 0) || 0,
      newCTC: Number(item.newCTC ?? item.new_ctc ?? item.total_CTC_with_rewards ?? 0) || 0,
    })),
    [employeeHistory],
  );

  const allEmployees = useMemo(
    () => buildExceptionalEmployees(rows, { appraisal: data.appraisal, bonuses: data.bonuses, historyBonuses: data.historyBonuses, previousCycle: data.previousCycle, requests }),
    [rows, data, requests],
  );
  // Budget Master amount: the Org amount for HR, the own Tech-ED allocation
  // for a Tech-ED login.
  const allocatedBudget = useMemo(() => {
    const cycleKey = String(activeBudgetCycleId || "");
    const num = (v) => Number(String(v ?? "").replace(/[₹,\s]/g, "")) || 0;
    if (isTechEd) {
      // Same identity matching as "My Exceptional Budget" in Budget Master.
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
  const orgBudgetForPanel = useMemo(() => {
    const cycleKey = String(activeBudgetCycleId || "");
    const master = budgetMasterRows.find(
      (item) => String(item.appraisal_cycle_id || "") === cycleKey,
    );
    const num = (value) => Number(String(value ?? "").replace(/[₹,\s]/g, "")) || 0;
    return {
      allocated: num(master?.org_budget_base) || num(master?.applied_budget),
      used: num(master?.budget_utilized ?? master?.total_utilization),
    };
  }, [activeBudgetCycleId, budgetMasterRows]);
  const exceptionalBudget = useMemo(
    () => computeExceptionalBudget(allEmployees, getExceptionalBonusSummary, allocatedBudget),
    [allEmployees, allocatedBudget],
  );
  const handleViewBudget = useCallback(() => {
    window.history.pushState({}, "", "/budget-distribution");
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, []);
  const { askReview, reviewDialog, reviewing } = useExceptionalReview({ cycleId, onDone: loadExceptionalData });
  const reviewForRow = (row, action) =>
    askReview(
      { ...row, requestRecord: requestsByEmployee.get(empKey(row)) || row.requestRecord || {} },
      action,
    );
  // Employees waiting at THIS login's approval level right now (server: can_review on the request).
  const pendingForMe = useMemo(
    () =>
      [...requestsByEmployee.values()]
        .filter((request) => String(request.request_status || "").trim().toLowerCase() === "in approval" && request.can_review === true)
        .map((request) => {
          const key = empKey(request);
          const employee = allEmployees.find((item) => empKey(item) === key);
          return {
            ...(employee || { empId: request.emp_id, name: request.employee_name || request.emp_id }),
            requestRecord: request,
          };
        }),
    [requestsByEmployee, allEmployees],
  );
  // Toggle beside My Notes: only the employees waiting for this login's approval.
  const [pendingOnly, setPendingOnly] = useState(false);
  const pendingKeys = useMemo(() => new Set(pendingForMe.map((employee) => empKey(employee))), [pendingForMe]);
  useEffect(() => {
    if (pendingOnly && pendingForMe.length === 0) setPendingOnly(false);
  }, [pendingOnly, pendingForMe.length]);
  const canReviewHere = (isHr || Boolean(approverRoleOf(access.role, access.roleLabel, catalystUser?.role))) && !isTechEd && !readOnlyCycle;

  // Same single-step "Send for approval" pop-up as the Detailed Screen.
  const sendFlow = useExceptionalSendFlow({
    budget: exceptionalBudget,
    trigger: matrixTrigger || "Tech-ED",
    onSend: async (info, details) => {
      if (!cycleId) return;
      const key = empKey(info.employee);
      setSending(true);
      try {
        await submitExceptionalForApproval({
          cycleId,
          employee: info.employee,
          data,
          request: requestsByEmployee.get(key) || {},
          details: { ...details, offer: info.offer },
        });
        showNotice("Exceptional appraisal sent to the assigned HR approver.");
        await loadExceptionalData();
        setSelectedEmployee(null);
      } catch (error) {
        showNotice(error?.message || "Unable to send this appraisal for approval.");
        throw error;
      } finally {
        setSending(false);
      }
    },
  });
  const openApprovalForEmployee = (row) => {
    if (!row) return;
    const key = empKey(row);
    const request = requestsByEmployee.get(key) || {};
    const appraisalRecord = data.appraisal.find((item) => empKey(item) === key) || {};
    const bonusRecords = data.bonuses.filter((item) => empKey(item) === key);
    const full = {
      ...(rows.find((item) => empKey(item) === key) || {}),
      ...row,
      empId: row.empId || row.emp_id,
      name: row.name || row.employee_name,
      appraisalRecord,
      bonusRecords,
      requestRecord: request,
    };
    sendFlow.open({
      employee: full,
      delta: exceptionalDeltaOf(full, getExceptionalBonusSummary),
      hike: Number(appraisalRecord.hike_amount) || 0,
      offer: Number(appraisalRecord.offer_ctc) || 0,
      lastYearCtc: 0,
      route: request.approval_assignee_name
        ? "HR · " + request.approval_assignee_name
        : String(request.approval_chain || "").toUpperCase() === "GLOBAL_HR" ? "Global HR" : "Assigned Location HR",
    });
  };

  return (
    <SheetPage
      disableImport
      hideLastEditedToggle
      toolbarActions={canAddEmployees ? (
        <button type="button" onClick={openAddEmployee} className="flex h-9 w-[112px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#12304F] px-3 text-[11px] font-semibold text-white hover:bg-[#1b466e]">
          + Add employee
        </button>
      ) : null}
      gridProps={{ exceptionalMode: true }}
      budgetBar={<ExceptionalBudgetBar budget={exceptionalBudget} loading={budgetLoading} />}
      renderBody={(grid, { rows, showHistory, setShowHistory, historyGrid }) => {
        const historyEmp = activeEmployee
          ? (() => {
              const employeeId = String(activeEmployee.empId || activeEmployee.emp_id || "");
              const employeeKey = empKey(activeEmployee);
              const appraisalRecord = reportData.appraisal.find((item) => empKey(item) === employeeKey) || {};
              const bonusRecords = (data.bonuses || []).filter((item) => empKey(item) === employeeKey);
              const summaryRow = {
                ...activeEmployee,
                empId: employeeId,
                appraisalRecord,
                bonusRecords: [
                  ...(data.historyBonuses || []).filter((item) => empKey(item) === employeeKey),
                  ...bonusRecords,
                ],
                consolidatedBonus: (data.consolidatedBonus || []).find((item) =>
                  empKey(item) === employeeKey &&
                  String(item.appraisal_cycle_id?.ROWID || item.appraisal_cycle_id?.rowid || item.appraisal_cycle_id?.id || item.appraisal_cycle_id || "") === String(cycleId)),
                previousCycle: data.previousCycle || null,
              };
              const pb = getExceptionalBonusSummary(summaryRow, "PB");
              const rb = getExceptionalBonusSummary(summaryRow, "RB");
              const currentAnnualBasePay =
                Number(historyBaseByEmployee[employeeKey]) ||
                Number(appraisalRecord.current_annual_base_pay ?? appraisalRecord.currentAnnualBasePay ??
                  activeEmployee.currentAnnualBasePay ?? activeEmployee.current_annual_base_pay ?? activeEmployee.current_base_pay) || 0;
              const hikeAmount = Number(appraisalRecord.hike_amount ?? activeEmployee.hikeAmount) || 0;
              const newPB = Number(appraisalRecord.new_pb ?? pb.newAmount) || 0;
              const newRB = Number(appraisalRecord.new_rb ?? rb.newAmount) || 0;
              const targetPB = Number(
                appraisalRecord.target_pb_next_year ?? appraisalRecord.targetPBNextYear ??
                appraisalRecord.target_pb ?? activeEmployee.targetPBNextYear ?? 0
              ) || 0;
              return {
                ...activeEmployee,
                id: "exceptional-history-" + employeeId,
                empId: employeeId,
                name: activeEmployee.name || activeEmployee.employee_name || "",
                // Feed the same live fields used by Annual's history panel.
                // The Exceptional Detailed Screen remains the source of truth.
                currentAnnualBasePay,
                hikeAmount,
                hikePct: currentAnnualBasePay ? (hikeAmount / currentAnnualBasePay) * 100 : 0,
                newBaseSalary: currentAnnualBasePay + hikeAmount,
                allocatedPBAmount: 0,
                newPBToBeOffered: newPB,
                newRB,
                targetPBNextYear: targetPB,
              };
            })()
          : null;
        const exceptionalHistoryGrid = historyGrid
          ? cloneElement(historyGrid, {
              rows: historyEmp ? [historyEmp] : [],
              historyEmployee: historyEmp,
              showHistory: true,
              setShowHistory,
            })
          : null;
        return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {dataError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {dataError}
            </div>
          )}
          <div className="flex shrink-0 flex-wrap items-end gap-1 border-b border-[#d9dee7]">
            {TABS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setTab(name)}
                aria-pressed={tab === name}
                className={cn(
                  "rounded-t-lg border border-b-0 px-4 py-2 text-xs font-semibold",
                  tab === name
                    ? "border-t-2 border-[#d9dee7] border-t-[#12304F] bg-white text-[#12304F]"
                    : "border-[#d9dee7] bg-[#eef2f7] text-[#43536b]",
                )}
              >
                {name}
              </button>
            ))}
            {!isTechEd && !readOnlyCycle && (isMatrixApprover || pendingForMe.length > 0) && (
              <div className="ml-auto">
                <ExceptionalApprovalPending
                  count={pendingForMe.length}
                  active={pendingOnly}
                  onToggle={setPendingOnly}
                />
              </div>
            )}
            <div ref={notesRootRef} className={cn("relative mb-1", isTechEd || readOnlyCycle || !(isMatrixApprover || pendingForMe.length > 0) ? "ml-auto" : "ml-2")}>
              <button
                type="button"
                aria-expanded={notesOpen}
                onClick={() => setNotesOpen((open) => !open)}
                className="h-9 rounded-lg border border-[#d9dee7] bg-[#eef2f7] px-4 text-xs font-semibold text-[#12304F]"
              >
                My Notes
              </button>
              {notesOpen && <NotesPopover contextLabel={currentCycleName} />}
            </div>
          </div>
          {sheetDock && <style>{DOCKED_SHEET_CSS}</style>}
          <div
            ref={dockedSheetRef}
            className={cn("flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden", sheetDock && "exc-docked")}
            style={sheetDock ? { height: sheetDock.height, marginRight: sheetDock.marginRight, flex: "0 0 auto" } : undefined}
          >
          <div className="exc-docked-main min-h-0 min-w-0 flex-1 overflow-auto">
          <ExceptionalTableTools tableKey={`${tab}-${rows.length}-${(data.bonuses || []).length}`}>
          <ExceptionalBonusView
            rows={rows}
            tab={tab}
            data={{ ...reportData, requests }}
            cycleName={currentCycleName}
            basePayLoading={historyBaseLoading}
            onSave={saveExceptionalRecord}
            readOnly={true}
            onEmployeeOpen={openExceptionalDetail}
            onEmployeeInfo={(row) => {
              setActiveEmployee(row);
              setSelectedEmployee(row);
            }}
            onSendForApproval={
              canTrigger && !readOnly ? openApprovalForEmployee : undefined
            }
            onWithdraw={canTrigger && !readOnly ? withdrawForEmployee : undefined}
            // Tech-ED removes by default; everyone else only with "Remove" from the Approval Matrix.
            onRemove={(isTechEd ? !readOnly : matrixCanRemove && !readOnlyCycle) ? setRemoveTarget : undefined}
            withdrawingKey={withdrawingEmployeeKey}
            onReview={canReviewHere ? reviewForRow : undefined}
            selectedEmpKey={activeEmployee ? empKey(activeEmployee) : ""}
            onSelectDefault={setActiveEmployee}
            onlyEmpKeys={pendingOnly ? pendingKeys : null}
            busy={sending || reviewing}
            canRecordPayment={canReviewHere}
          />
          </ExceptionalTableTools>
          </div>
          {showHistory && (
            <div
              className="h-[190px] min-h-[190px] shrink-0 overflow-hidden border-t border-[#173b63] bg-white"
              style={{
                width: selectedEmployee ? `calc(100% - ${exceptionalPanelWidth + 16}px)` : "100%",
                transition: "width 180ms ease",
              }}
            >
              {exceptionalHistoryGrid}
            </div>
          )}
          </div>
        </div>
        );
      }}
      overlays={
        <>
          {reviewDialog}
          {withdrawDialog}
          <Dialog open={addEmployeeOpen} onOpenChange={setAddEmployeeOpen}>
            <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-[620px]">
              <DialogHeader>
                <DialogTitle className="text-[#12304F]">Add Employees to Exceptional Cycle</DialogTitle>
              </DialogHeader>
              <input
                type="search"
                value={addSearch}
                onChange={(event) => setAddSearch(event.target.value)}
                placeholder="Search employee by name or ID"
                aria-label="Search employee by name or ID"
                className="h-9 w-full rounded-md border border-[#d9dee7] bg-white px-3 text-sm outline-none focus:border-[#12304F]"
              />
              <div className="max-h-[50vh] space-y-2 overflow-y-auto rounded-md border border-[#d9dee7] p-2">
                {loadingEmployees ? (
                  <p className="p-6 text-center text-sm text-slate-500">Loading active employees…</p>
                ) : visibleAddEmployees.length ? visibleAddEmployees.map((employee) => {
                  const exists = Boolean(employee.inExceptionalCycle);
                  const checked = selectedEmployeeIds.includes(employee.empId);
                  return (
                    <label key={employee.empId} className={cn("flex items-center gap-3 rounded-md border border-slate-100 px-3 py-2", exists ? "cursor-not-allowed bg-slate-50 opacity-70" : "cursor-pointer hover:bg-slate-50")}>
                      <input
                        type="checkbox"
                        disabled={exists}
                        checked={checked}
                        onChange={(event) => {
                          if (!event.target.checked) {
                            setSelectedEmployeeIds((current) => current.filter((id) => id !== employee.empId));
                          } else if (employee.annualActive) {
                            setAnnualConfirm(employee);
                          } else {
                            setSelectedEmployeeIds((current) => [...current, employee.empId]);
                          }
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-[#12304F]">{employee.empId} - {employee.name}</span>
                        <span className="block text-xs text-slate-500">{employee.designation} · {employee.location}</span>
                      </span>
                      {exists ? (
                        <span className="text-[11px] font-semibold text-slate-500">Exist in the Exceptional Cycle</span>
                      ) : employee.annualActive ? (
                        <span className="text-[11px] font-semibold text-amber-700">Annual Active</span>
                      ) : (
                        <span className="text-[11px] text-emerald-700">{employee.status}</span>
                      )}
                    </label>
                  );
                }) : <p className="p-6 text-center text-sm text-slate-500">{availableEmployees.length ? "No employee matches your search." : (actingAsTechEd ? "No employees in Employee Master have you as their Tech-ED for this cycle's location." : "No active employees available to add for this cycle.")}</p>}
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">{selectedEmployeeIds.length} selected</span>
                <button type="button" disabled={!selectedEmployeeIds.length || addingEmployees || loadingEmployees} onClick={addSelectedEmployees} className="h-9 rounded-md bg-[#12304F] px-4 text-xs font-semibold text-white disabled:opacity-50">{addingEmployees ? "Adding…" : "Add Selected Employees"}</button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={Boolean(removeTarget)} onOpenChange={(open) => { if (!open && !removing) setRemoveTarget(null); }}>
            <DialogContent className="sm:max-w-[460px]">
              <DialogHeader>
                <DialogTitle className="text-[#12304F]">Remove from Exceptional cycle?</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-slate-600">
                {removeTarget ? removeTarget.empId + " - " + removeTarget.name : "This employee"} is active only in the Exceptional cycle. Do you want to remove them from the Exceptional cycle?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={removing} onClick={() => setRemoveTarget(null)} className="h-9 rounded-md border border-[#d9dee7] bg-white px-4 text-xs font-semibold text-[#12304F] hover:bg-slate-50 disabled:opacity-50">No</button>
                <button type="button" disabled={removing} onClick={removeFromExceptional} className="h-9 rounded-md bg-[#B42318] px-4 text-xs font-semibold text-white hover:bg-[#912018] disabled:opacity-50">{removing ? "Removing…" : "Yes"}</button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={Boolean(annualConfirm)} onOpenChange={(open) => { if (!open) setAnnualConfirm(null); }}>
            <DialogContent className="sm:max-w-[440px]">
              <DialogHeader>
                <DialogTitle className="text-[#12304F]">Move to Exceptional cycle?</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-slate-600">
                Are you sure you want to remove {annualConfirm ? annualConfirm.empId + " - " + annualConfirm.name : "this employee"} from the active Annual cycle and put them in the Exceptional cycle?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAnnualConfirm(null)} className="h-9 rounded-md border border-[#d9dee7] bg-white px-4 text-xs font-semibold text-[#12304F] hover:bg-slate-50">No</button>
                <button
                  type="button"
                  onClick={() => {
                    const id = annualConfirm?.empId;
                    if (id) setSelectedEmployeeIds((current) => (current.includes(id) ? current : [...current, id]));
                    setAnnualConfirm(null);
                  }}
                  className="h-9 rounded-md bg-[#12304F] px-4 text-xs font-semibold text-white hover:bg-[#1b466e]"
                >Yes</button>
              </div>
            </DialogContent>
          </Dialog>
          <Dialog
            modal={false}
            open={Boolean(selectedEmployee)}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedEmployee(null);
              }
            }}
          >
            <DialogContent
              hideOverlay
              onInteractOutside={(event) => {
                if (event.target?.closest?.("[data-history-toggle], table")) event.preventDefault();
              }}
              style={{ ...(sheetDock ? { top: sheetDock.top, height: sheetDock.height, maxHeight: sheetDock.height } : {}), width: exceptionalPanelWidth, maxWidth: exceptionalPanelWidth }}
              className="fixed right-2 top-[162px] left-auto flex h-[calc(100dvh-174px)] max-h-[calc(100dvh-174px)] translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-xl border border-[#d9dee7] p-0 shadow-xl sm:rounded-xl"
            >
              {historyLoading ? (
                <div className="shrink-0 border-b border-[#d9dee7] bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Loading employee history…
                </div>
              ) : historyError ? (
                <div role="alert" className="shrink-0 border-b border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                  {historyError}
                </div>
              ) : null}
              <ExceptionalSidePanel
                employee={selectedEmployeeData}
                rows={allEmployees}
                priorCycles={selectedHistory}
                feedbackItems={[]}
                currentCycleName={currentCycleName}
                live={{ pb: selectedPB.newAmount, rb: selectedRB.newAmount }}
                liveHike={Number(selectedAppraisal.hike_amount) || 0}
                liveTpn={Number(selectedAppraisal.target_pb_next_year) || 0}
                ctc={{
                  last: Number(employeeHistory[0]?.newCTC || employeeHistory[0]?.new_ctc) || 0,
                  now: Number(selectedEmployeeData?.currentAnnualBasePay) || 0,
                }}
                budget={orgBudgetForPanel}
                audit={[]}
                budgetCtx={{}}
                onViewBudget={handleViewBudget}
                pbSummary={selectedPB}
                rbSummary={selectedRB}
                approvalEmployee={{
                  appraisalRecord: selectedAppraisal,
                  requestRecord: selectedRequest,
                }}
                stageText={selectedAppraisal.appraisal_status || selectedRequest.request_status || "Draft · not sent"}
                focusKind="none"
                width={exceptionalPanelWidth}
                maxWidth={320}
                onWidthChange={setExceptionalPanelWidth}
                onClose={() => setSelectedEmployee(null)}
              />
            </DialogContent>
          </Dialog>
          {sendFlow.dialog}
        </>
      }
    />
  );
}