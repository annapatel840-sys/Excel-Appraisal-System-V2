import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { SheetPage } from "@/routes/sheet";
import { NotesPopover } from "@/components/appraisal/AppraisalGrid";
import { cn } from "@/lib/utils";
import { useAccess } from "@/lib/access-store";
import { useAppraisal } from "@/lib/appraisal-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useCurrentCycleName } from "@/lib/current-cycle";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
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
import { ExceptionalApprovalPending } from "./ExceptionalApprovalPending";
import { ReviewButtons, useExceptionalReview } from "./ExceptionalReview";
import { approverRoleOf, canReview, computeExceptionalBudget } from "./exceptional-status";

const BASE_TABS = ["Appraisal Sheet", "Consolidated", "PB", "RB"];
const PANEL_TABS = ["Info", "Insights", "Feedback", "Config"];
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
.exc-docked > * { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.exc-docked > * > * { flex: 1 1 auto; min-height: 0; }
.exc-docked .exc-scroll { max-height: none !important; flex: 1 1 auto; min-height: 0; }
`;

export function ExceptionalSheetPage() {
  const { readOnlyCycle, cycleId, rows = [] } = useAppraisal();
  const access = useAccess();
  const catalystUser = useCatalystUser();
  const currentCycleName = useCurrentCycleName();
  const role = String(access.role || catalystUser?.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  const isHr = role.includes("hr") && !isTechEd;
  const readOnly = readOnlyCycle || !access.canScreen("appraisalSheet", "edit");
  // HR sees a 5th tab with the payout calendar.
  const TABS = isHr ? [...BASE_TABS, "Bonus payout"] : BASE_TABS;
  const { budgetMasterRows = [], budgetDistributionRows = [], techEdOwners = [], activeBudgetCycleId = "", loading: budgetLoading } = useBudget();

  const [tab, setTab] = useState(TABS[0]);
  const [notesOpen, setNotesOpen] = useState(false);
  const notesRootRef = useRef(null);
  const [data, setData] = useState({ appraisal: [], bonuses: [] });
  const [requests, setRequests] = useState([]);
  const [isMatrixApprover, setIsMatrixApprover] = useState(false);
  const [matrixCanRemove, setMatrixCanRemove] = useState(false); // "Remove" ticked in the Approval Matrix
  const [dataError, setDataError] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const { sheetRef: dockedSheetRef, dock: sheetDock } = useDockedSheet(Boolean(selectedEmployee));
  // The highlighted row of the Appraisal Sheet: the employee opened on the Detailed Screen (or the
  // first one) until someone else is clicked. It is separate from the side panel above, which
  // only opens when a row is clicked.
  const [activeEmployee, setActiveEmployee] = useState(null);
  const [panelTab, setPanelTab] = useState("Info");
  const [showEmployeeHistory, setShowEmployeeHistory] = useState(false);
  const [employeeHistory, setEmployeeHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [sending, setSending] = useState(false);
  const [withdrawingEmployeeKey, setWithdrawingEmployeeKey] = useState("");
  const [approvalConfirmOpen, setApprovalConfirmOpen] = useState(false);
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
        query: { cycleId },
      });
      const list = Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : [];
      setAvailableEmployees(list);
    } catch (error) {
      showNotice(error?.message || "Unable to load active employees.");
      setAvailableEmployees([]);
    } finally {
      setLoadingEmployees(false);
    }
  }, [cycleId, canAddEmployees]);

  // Filters while typing: any part of the name or the ID matches.
  const visibleAddEmployees = useMemo(() => {
    const term = addSearch.trim().toLowerCase();
    if (!term) return availableEmployees;
    return availableEmployees.filter((employee) =>
      String(employee.name || "").toLowerCase().includes(term) || String(employee.empId || "").toLowerCase().includes(term));
  }, [availableEmployees, addSearch]);

  const loadExceptionalData = useCallback(async () => {
    if (!cycleId) {
      setData({ appraisal: [], bonuses: [] });
      setRequests([]);
      return;
    }
    setDataError("");
    try {
      const [result, requestRows] = await Promise.all([
        payrollCycleRequest("exceptional-data", {
          fresh: true,
          query: { cycleId },
        }),
        payrollCycleRequest("exceptional-requests", {
          fresh: true,
          query: { cycleId },
        }).catch(() => []),
      ]);
      setData({
        appraisal: Array.isArray(result?.appraisal) ? result.appraisal : [],
        bonuses: Array.isArray(result?.bonuses) ? result.bonuses : [],
        historyBonuses: Array.isArray(result?.historyBonuses) ? result.historyBonuses : [],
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

  const removeFromExceptional = useCallback(async () => {
    const target = removeTarget;
    if (!cycleId || !target || removing) return;
    setRemoving(true);
    try {
      await payrollCycleRequest("exceptional-employees", {
        method: "POST",
        body: { action: "remove", cycleId, empId: target.empId },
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
  }, [cycleId, removeTarget, removing, selectedEmployee, loadExceptionalData]);

  const addSelectedEmployees = useCallback(async () => {
    if (!cycleId || !selectedEmployeeIds.length || addingEmployees) return;
    setAddingEmployees(true);
    try {
      await payrollCycleRequest("exceptional-employees", {
        method: "POST",
        body: {
          cycleId,
          employeeIds: selectedEmployeeIds,
          // Only sent after the person answered Yes to "remove from the Annual cycle?" for each such employee.
          confirmAnnualRemoval: availableEmployees.some((employee) => employee.annualActive && selectedEmployeeIds.includes(employee.empId)),
        },
      });
      showNotice(selectedEmployeeIds.length + " employee(s) added to the Exceptional Appraisal Sheet.");
      setAddEmployeeOpen(false);
      setSelectedEmployeeIds([]);
      await loadExceptionalData();
    } catch (error) {
      showNotice(error?.message || "Unable to add employees to this Exceptional cycle.");
    } finally {
      setAddingEmployees(false);
    }
  }, [cycleId, selectedEmployeeIds, availableEmployees, addingEmployees, loadExceptionalData]);

  useEffect(() => {
    loadExceptionalData();
  }, [loadExceptionalData]);

  // Is this login on the approval process (Approval Matrix levels / default approver roles)?
  useEffect(() => {
    let live = true;
    payrollCycleRequest("exceptional-approver", { fresh: true })
      .then((result) => {
        if (!live) return;
        setIsMatrixApprover(Boolean(result?.approver));
        setMatrixCanRemove(Boolean(result?.canRemove));
      })
      .catch(() => {
        if (!live) return;
        setIsMatrixApprover(false);
        setMatrixCanRemove(false);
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

  useEffect(() => {
    const empId = selectedEmployee?.empId || selectedEmployee?.emp_id;
    if (!empId || !showEmployeeHistory) return undefined;
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError("");
    const params = new URLSearchParams({ emp_id: String(empId) });
    if (currentCycleName) params.set("cycle_name", currentCycleName);
    catalystFetch(catalystFunctionUrl("appraisalhistoryapi") + "?" + params.toString())
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load employee appraisal history (" + response.status + ").");
        const result = await response.json();
        if (!result?.success) throw new Error(result?.message || "Unable to load employee appraisal history.");
        if (!cancelled) setEmployeeHistory(Array.isArray(result.data) ? result.data : []);
      })
      .catch((error) => {
        if (!cancelled) {
          setEmployeeHistory([]);
          setHistoryError(error?.message || "Unable to load employee appraisal history.");
        }
      })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [selectedEmployee?.empId, selectedEmployee?.emp_id, showEmployeeHistory, currentCycleName]);

  const saveExceptionalRecord = useCallback(
    async (recordType, record) => {
      if (!cycleId) throw new Error("No active Exceptional cycle is selected.");
      if (readOnly) throw new Error("This appraisal cycle is read-only.");
      try {
        await payrollCycleRequest("exceptional-data", {
          method: "POST",
          body: {
            cycleId,
            recordType,
            records: Array.isArray(record.records) ? record.records : [record],
          },
        });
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
            bonusRecords: employeeBonuses,
          };
          const pb = getExceptionalBonusSummary(summaryRow, "PB");
          const rb = getExceptionalBonusSummary(summaryRow, "RB");
          const hike = Number(record.hike_amount) || 0;
          await payrollCycleRequest("exceptional-data", {
            method: "POST",
            body: {
              cycleId,
              recordType: "BONUS",
              records: [
                {
                  emp_id: record.emp_id,
                  record_type: "CONSOLIDATED",
                  bonus_type: "PB/RB",
                  source: "Exceptional request",
                  hike_amount: hike,
                  ...(pb.hasCommittedSource
                    ? { pb_committed_this_fy: pb.committed }
                    : {}),
                  ...(pb.hasAnnualSource
                    ? { pb_annual_amount: pb.annual }
                    : {}),
                  ...(pb.hasPaidSource ? { pb_paid_amount: pb.paid } : {}),
                  ...(pb.hasDueSource ? { pb_due_amount: pb.due } : {}),
                  pb_new_amount: pb.newAmount,
                  pb_delta: pb.delta,
                  ...(rb.hasCommittedSource
                    ? { rb_committed_this_fy: rb.committed }
                    : {}),
                  ...(rb.hasAnnualSource
                    ? { rb_annual_amount: rb.annual }
                    : {}),
                  ...(rb.hasPaidSource ? { rb_paid_amount: rb.paid } : {}),
                  ...(rb.hasDueSource ? { rb_due_amount: rb.due } : {}),
                  rb_new_amount: rb.newAmount,
                  rb_delta: rb.delta,
                  total_to_be_paid_this_fy: pb.committed + rb.committed,
                  total_paid_amount: pb.paid + rb.paid,
                  total_new_bonus: pb.newAmount + rb.newAmount,
                  total_bonus_delta: pb.delta + rb.delta,
                  budget_delta: hike + pb.delta + rb.delta,
                },
              ],
            },
          });
        }
        await loadExceptionalData();
        showNotice(
          "Exceptional " +
            (recordType === "APPRAISAL" ? "appraisal" : "bonus") +
            " details saved.",
        );
      } catch (error) {
        showNotice(error?.message || "Unable to save Exceptional data.");
      }
    },
    [cycleId, readOnly, loadExceptionalData, data, rows],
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

  const withdrawForEmployee = useCallback(
    async (row) => {
      if (!cycleId || readOnly) return;
      const key = empKey(row);
      const request = requestsByEmployee.get(key) || {};
      const status = String(request.request_status || "")
        .trim()
        .toLowerCase();
      if (!["in approval", "sent back"].includes(status)) {
        showNotice(
          "Only an Exceptional appraisal that is In approval or Sent back can be withdrawn.",
        );
        return;
      }
      const requestId = String(
        request.ROWID || request.rowid || request.id || "",
      ).trim();
      if (!requestId) {
        showNotice("The Exceptional approval request ID is missing.");
        return;
      }
      setWithdrawingEmployeeKey(key);
      try {
        await payrollCycleRequest("exceptional-requests", {
          method: "POST",
          body: { action: "withdraw", cycleId, requestId },
        });
        showNotice("Exceptional appraisal withdrawn.");
        await loadExceptionalData();
      } catch (error) {
        showNotice(
          error?.message || "Unable to withdraw this Exceptional appraisal.",
        );
      } finally {
        setWithdrawingEmployeeKey("");
      }
    },
    [cycleId, readOnly, requestsByEmployee, loadExceptionalData],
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
        appraisalRecord: selectedAppraisal,
        bonusRecords: selectedBonusRecords,
        requestRecord: selectedRequest,
      }
    : null;
  const selectedPB = getExceptionalBonusSummary(selectedEmployeeData, "PB");
  const selectedRB = getExceptionalBonusSummary(selectedEmployeeData, "RB");
  const totalNewBonus = selectedPB.newAmount + selectedRB.newAmount;
  const totalPaidBonus = selectedPB.paid + selectedRB.paid;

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
  const exceptionalBudget = useMemo(
    () => computeExceptionalBudget(allEmployees, getExceptionalBonusSummary, allocatedBudget),
    [allEmployees, allocatedBudget],
  );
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

  const openApprovalForEmployee = (row) => {
    setSelectedEmployee(row);
    setPanelTab("Info");
    setApprovalConfirmOpen(true);
  };

  const sendForApproval = async () => {
    if (!selectedEmployeeData || !cycleId) return;
    setSending(true);
    try {
      const empId = selectedEmployeeData.empId || selectedEmployeeData.emp_id;
      const pb = getExceptionalBonusSummary(selectedEmployeeData, "PB");
      const rb = getExceptionalBonusSummary(selectedEmployeeData, "RB");
      const scheduleRows = [];
      if (!pb.requestRecords.length && pb.newAmount > 0) {
        scheduleRows.push({
          emp_id: empId,
          record_type: "PB",
          bonus_type: "PB",
          source: "Exceptional request",
          installment_no: 1,
          payment_month:
            pb.annualRecords.find(
              (record) =>
                !["paid", "completed", "settled"].includes(
                  String(record.payment_status || "").toLowerCase(),
                ) && record.payment_month,
            )?.payment_month ||
            selectedEmployeeData.monthPB ||
            "",
          installment_amount: pb.newAmount,
          new_request_amount: pb.newAmount,
          payment_status: "Pending",
        });
      }
      if (!rb.requestRecords.length && rb.newAmount > 0) {
        scheduleRows.push({
          emp_id: empId,
          record_type: "RB",
          bonus_type: "RB",
          source: "Exceptional request",
          installment_no: 1,
          payment_month:
            rb.annualRecords.find(
              (record) =>
                !["paid", "completed", "settled"].includes(
                  String(record.payment_status || "").toLowerCase(),
                ) && record.payment_month,
            )?.payment_month ||
            selectedEmployeeData.monthRB ||
            "",
          installment_amount: rb.newAmount,
          new_request_amount: rb.newAmount,
          payment_status: "Pending",
          retention_period_months: rb.retention || 0,
          repay_if_leaves: rb.repay,
        });
      }
      const pbDelta = Math.max(
        0,
        pb.paid + pb.newAmount - (pb.committed + pb.annual),
      );
      const rbDelta = Math.max(
        0,
        rb.paid + rb.newAmount - (rb.committed + rb.annual),
      );
      const hike = Number(selectedAppraisal.hike_amount) || 0;
      await payrollCycleRequest("exceptional-data", {
        method: "POST",
        body: {
          cycleId,
          recordType: "BONUS",
          records: [
            ...scheduleRows,
            {
              emp_id: empId,
              record_type: "CONSOLIDATED",
              bonus_type: "PB/RB",
              source: "Exceptional request",
              ...(pb.hasCommittedSource
                ? { pb_committed_this_fy: pb.committed }
                : {}),
              ...(pb.hasAnnualSource ? { pb_annual_amount: pb.annual } : {}),
              ...(pb.hasPaidSource ? { pb_paid_amount: pb.paid } : {}),
              ...(pb.hasDueSource ? { pb_due_amount: pb.due } : {}),
              pb_new_amount: pb.newAmount,
              pb_delta: pbDelta,
              ...(rb.hasCommittedSource
                ? { rb_committed_this_fy: rb.committed }
                : {}),
              ...(rb.hasAnnualSource ? { rb_annual_amount: rb.annual } : {}),
              ...(rb.hasPaidSource ? { rb_paid_amount: rb.paid } : {}),
              ...(rb.hasDueSource ? { rb_due_amount: rb.due } : {}),
              rb_new_amount: rb.newAmount,
              rb_delta: rbDelta,
              total_to_be_paid_this_fy: pb.committed + rb.committed,
              total_paid_amount: pb.paid + rb.paid,
              total_new_bonus: pb.newAmount + rb.newAmount,
              total_bonus_delta: pbDelta + rbDelta,
              hike_amount: hike,
              budget_delta: hike + pbDelta + rbDelta,
            },
          ],
        },
      });
      await payrollCycleRequest("exceptional-requests", {
        method: "POST",
        body: { action: "submit_appraisal", cycleId, empId },
      });
      showNotice("Exceptional appraisal sent to the assigned HR approver.");
      await loadExceptionalData();
      setApprovalConfirmOpen(false);
      setSelectedEmployee(null);
    } catch (error) {
      showNotice(
        error?.message || "Unable to send this appraisal for approval.",
      );
    } finally {
      setSending(false);
    }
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
      historyToggleAction={() => {
        if (!selectedEmployee) {
          if (!activeEmployee) {
            showNotice("Select an employee to view their appraisal history.");
            return;
          }
          setSelectedEmployee(activeEmployee);
          setPanelTab("Info");
          setShowEmployeeHistory(true);
          return;
        }
        setShowEmployeeHistory((open) => !open);
      }}
      historyToggleActive={showEmployeeHistory}
      gridProps={{ exceptionalMode: true }}
      budgetBar={<ExceptionalBudgetBar budget={exceptionalBudget} loading={budgetLoading} />}
      renderBody={(grid, { rows }) => (
        <>
          {dataError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {dataError}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-1 border-b border-[#d9dee7]">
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
            className={sheetDock ? "exc-docked min-w-0" : "min-w-0"}
            style={sheetDock ? { height: sheetDock.height, marginRight: sheetDock.marginRight } : undefined}
          >
          <ExceptionalTableTools tableKey={`${tab}-${rows.length}-${(data.bonuses || []).length}`}>
          <ExceptionalBonusView
            rows={rows}
            tab={tab}
            data={{ ...data, requests }}
            cycleName={currentCycleName}
            onSave={saveExceptionalRecord}
            readOnly={true}
            onEmployeeOpen={openExceptionalDetail}
            onEmployeeInfo={(row) => {
              setSelectedEmployee(row);
              setPanelTab("Info");
              setShowEmployeeHistory(false);
            }}
            onSendForApproval={
              isTechEd && !readOnly ? openApprovalForEmployee : undefined
            }
            onWithdraw={isTechEd && !readOnly ? withdrawForEmployee : undefined}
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
        </>
      )}
      overlays={
        <>
          {reviewDialog}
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
                }) : <p className="p-6 text-center text-sm text-slate-500">{availableEmployees.length ? "No employee matches your search." : "No active employees available to add for this cycle."}</p>}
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
                setShowEmployeeHistory(false);
              }
            }}
          >
            <DialogContent hideOverlay onInteractOutside={(event) => { if (event.target?.closest?.("[data-history-toggle], table")) event.preventDefault(); }} style={sheetDock ? { top: sheetDock.top, height: sheetDock.height, maxHeight: sheetDock.height } : undefined} className="fixed right-2 top-[162px] left-auto flex h-[calc(100dvh-174px)] max-h-[calc(100dvh-174px)] w-[min(38vw,320px)] max-w-[320px] translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-xl border border-[#d9dee7] p-0 shadow-xl sm:rounded-xl">
              <DialogHeader className="shrink-0 border-b border-[#d9dee7] bg-white px-4 py-3 text-left">
                <DialogTitle className="text-base font-bold text-[#12304F]">
                  {selectedEmployee?.name ||
                    selectedEmployee?.employee_name ||
                    "Employee Information"}{" "}
                  <span className="text-sm text-[#14A37F]">
                    {selectedEmployee?.empId || selectedEmployee?.emp_id}
                  </span>
                </DialogTitle>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 truncate text-xs text-slate-500">
                    {selectedEmployee?.designation || "—"}
                  </p>

                </div>
              </DialogHeader>
              {!showEmployeeHistory && (
                <div className="flex shrink-0 gap-1 border-b border-[#d9dee7] bg-white px-2 py-2">
                  {PANEL_TABS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setPanelTab(name)}
                      className={cn(
                        "border-b-2 px-2.5 py-2 text-xs font-semibold",
                        panelTab === name ? "border-[#12304F] text-[#12304F]" : "border-transparent text-slate-500",
                      )}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
              {showEmployeeHistory ? (
                <div className="min-h-0 flex-1 overflow-y-auto bg-white p-3 text-xs">
                  <h3 className="mb-3 font-semibold text-[#12304F]">Appraisal history · {selectedEmployee?.empId || selectedEmployee?.emp_id}</h3>
                  {historyLoading ? <p className="py-6 text-center text-slate-500">Loading appraisal history…</p> :
                    historyError ? <p role="alert" className="rounded-md bg-rose-50 p-3 text-rose-700">{historyError}</p> :
                    employeeHistory.length ? (
                      <div className="space-y-2">
                        {employeeHistory.map((item, index) => (
                          <div key={item.ROWID || item.rowid || index} className="rounded-lg border border-[#e2e8f0] p-3">
                            <div className="flex items-start justify-between gap-2">
                              <b className="text-[#12304F]">{item.cycleName || item.cycle_name || item.appraisal_cycle || item.appraisal_year || "Previous appraisal"}</b>
                              <span className="text-[10px] text-slate-500">{item.year || item.appraisal_year || ""}</span>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <InfoRow label="Designation" value={item.designation || item.new_title} />
                              <InfoRow label="Base Pay" value={item.basePay || item.currentBasePay || item.base_pay || item.current_base_pay} />
                              <InfoRow label="New Base Pay" value={item.newBasePay || item.new_base_pay || item.new_ctc} />
                              <InfoRow label="Hike Amount" value={item.hikeAmount || item.hike_amount} />
                              <InfoRow label="Target PB" value={item.targetPB || item.target_pb} />
                              <InfoRow label="Status" value={item.status || item.appraisal_status} />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : <p className="py-6 text-center text-slate-500">No previous appraisal history is available for this employee.</p>}
                </div>
              ) : (
                <>
                  <div className="min-h-0 flex-1 grid grid-cols-2 content-start gap-2 overflow-y-auto bg-white p-3 text-sm [&>:not([data-card])]:col-span-2">
                {panelTab === "Info" && (
                  <>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Key facts
                    </p>
                    {(selectedPB.due > 0 || selectedRB.due > 0) && (
                      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        Outstanding annual bonus due: PB {money(selectedPB.due)}{" "}
                        · RB {money(selectedRB.due)}
                      </div>
                    )}
                    <InfoRow
                      label="Appraisal Status"
                      value={selectedAppraisal.appraisal_status || "Draft"}
                    />
                    <InfoRow
                      label="Request Status"
                      value={selectedRequest.request_status || "Not submitted"}
                    />
                    <InfoRow label="Reason" value={selectedAppraisal.reason} />
                    <InfoRow
                      label="Offer CTC"
                      value={selectedAppraisal.offer_ctc}
                    />
                    <p className="pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Employee details
                    </p>
                    <InfoRow
                      label="Designation"
                      value={
                        selectedEmployee?.designation ||
                        selectedAppraisal.designation
                      }
                    />
                    <InfoRow
                      label="Location"
                      value={
                        selectedEmployee?.location ||
                        selectedEmployee?.workLocation ||
                        selectedEmployee?.work_location
                      }
                    />
                    <InfoRow
                      label="Source of Hire"
                      value={
                        selectedEmployee?.sourceOfHire ||
                        selectedEmployee?.source_of_hire
                      }
                    />
                    <InfoRow
                      label="Date of Joining"
                      value={
                        selectedEmployee?.dateOfJoin ||
                        selectedEmployee?.date_of_join ||
                        selectedEmployee?.joiningDate ||
                        selectedEmployee?.joining_date
                      }
                    />
                    <InfoRow
                      label="Appraiser Tech-ED"
                      value={
                        selectedEmployee?.appraiserTechED ||
                        selectedEmployee?.appraiser_tech_ed
                      }
                    />
                    <InfoRow
                      label="Comp. Manager"
                      value={
                        selectedEmployee?.compManager ||
                        selectedEmployee?.comp_manager
                      }
                    />
                    <InfoRow
                      label="Wissen Experience"
                      value={
                        selectedEmployee?.wissenExperience ||
                        selectedEmployee?.wissen_experience
                      }
                    />
                    <InfoRow
                      label="Total Experience"
                      value={
                        selectedEmployee?.totalExperience ||
                        selectedEmployee?.total_experience
                      }
                    />
                    <InfoRow
                      label="Manager Rating"
                      value={
                        selectedEmployee?.managerRating ||
                        selectedEmployee?.manager_rating
                      }
                    />
                    <InfoRow
                      label="Client Rating"
                      value={
                        selectedEmployee?.clientRating ||
                        selectedEmployee?.client_rating
                      }
                    />
                    <InfoRow
                      label="RR%"
                      value={
                        selectedEmployee?.rrPercent ||
                        selectedEmployee?.rr_percent
                      }
                    />
                    <InfoRow
                      label="Gross Margin"
                      value={
                        selectedEmployee?.grossMargin ||
                        selectedEmployee?.gross_margin
                      }
                    />
                    <InfoRow
                      label="Current Annual Base Pay"
                      value={
                        selectedEmployee?.currentAnnualBasePay ||
                        selectedEmployee?.current_annual_base_pay
                      }
                    />
                    <InfoRow
                      label="Previous Total Rewards"
                      value={
                        selectedEmployee?.previousAppraisalTotalCtcWithRewards ||
                        selectedEmployee?.previous_appraisal_total_ctc_with_rewards
                      }
                    />
                    <p className="pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Exceptional appraisal
                    </p>
                    <InfoRow
                      label="Hike Amount"
                      value={selectedAppraisal.hike_amount}
                    />
                    <InfoRow
                      label="Hike Percentage"
                      value={selectedAppraisal.hike_percentage}
                    />
                    <InfoRow
                      label="Effective Date"
                      value={selectedAppraisal.effective_date}
                    />
                    <InfoRow
                      label="New Base Salary"
                      value={selectedAppraisal.new_base_salary}
                    />
                    <InfoRow
                      label="Target PB Next Year"
                      value={selectedAppraisal.target_pb_next_year}
                    />
                    <InfoRow
                      label="New Title"
                      value={selectedAppraisal.new_title}
                    />
                    <p className="pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Budget impact
                    </p>
                    <InfoRow label="PB Delta" value={money(selectedPB.delta)} />
                    <InfoRow label="RB Delta" value={money(selectedRB.delta)} />
                    <InfoRow
                      label="Total Exceptional Budget Delta"
                      value={money(
                        (Number(selectedAppraisal.hike_amount) || 0) +
                          selectedPB.delta +
                          selectedRB.delta,
                      )}
                    />
                  </>
                )}
                {panelTab === "Insights" && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <Metric
                        label="PB New"
                        value={money(selectedPB.newAmount)}
                      />
                      <Metric
                        label="RB New"
                        value={money(selectedRB.newAmount)}
                      />
                      <Metric
                        label="Total New Bonus"
                        value={money(totalNewBonus)}
                      />
                      <Metric
                        label="Total Paid Bonus"
                        value={money(totalPaidBonus)}
                      />
                      <Metric label="PB Due" value={money(selectedPB.due)} />
                      <Metric label="RB Due" value={money(selectedRB.due)} />
                      <Metric
                        label="PB Delta"
                        value={money(selectedPB.delta)}
                      />
                      <Metric
                        label="RB Delta"
                        value={money(selectedRB.delta)}
                      />
                      <Metric
                        label="Hike Amount"
                        value={money(selectedAppraisal.hike_amount)}
                      />
                      <Metric
                        label="Total Budget Delta"
                        value={money(
                          (Number(selectedAppraisal.hike_amount) || 0) +
                            selectedPB.delta +
                            selectedRB.delta,
                        )}
                      />
                    </div>
                    <div className="space-y-2 rounded-md border border-[#e2e8f0] bg-white p-3">
                      <p className="text-xs font-semibold text-[#12304F]">
                        PB · saved cycle figures
                      </p>
                      <InfoRow
                        label="Committed this FY"
                        value={money(selectedPB.committed)}
                      />
                      <InfoRow
                        label="Annual"
                        value={money(selectedPB.annual)}
                      />
                      <InfoRow
                        label="Paid actual"
                        value={money(selectedPB.paid)}
                      />
                      <InfoRow
                        label="New this request"
                        value={money(selectedPB.newAmount)}
                      />
                      <p className="pt-2 text-xs font-semibold text-[#12304F]">
                        RB · saved cycle figures
                      </p>
                      <InfoRow
                        label="Committed this FY"
                        value={money(selectedRB.committed)}
                      />
                      <InfoRow
                        label="Annual"
                        value={money(selectedRB.annual)}
                      />
                      <InfoRow
                        label="Paid actual"
                        value={money(selectedRB.paid)}
                      />
                      <InfoRow
                        label="New this request"
                        value={money(selectedRB.newAmount)}
                      />
                      <InfoRow
                        label="Retention period (months)"
                        value={selectedRB.retention}
                      />
                      <InfoRow
                        label="Repay if leaves"
                        value={selectedRB.repay ? "Yes" : "No"}
                      />
                    </div>
                    <p className="text-xs text-slate-500">
                      All insights are calculated from saved Exceptional
                      appraisal and bonus records for this employee and cycle.
                    </p>
                  </>
                )}
                {panelTab === "Feedback" && (
                  <>
                    <InfoRow
                      label="Manager Rating"
                      value={
                        selectedEmployee?.managerRating ||
                        selectedEmployee?.manager_rating
                      }
                    />
                    <InfoRow
                      label="Client Rating"
                      value={
                        selectedEmployee?.clientRating ||
                        selectedEmployee?.client_rating
                      }
                    />
                    <InfoRow
                      label="Manager Feedback"
                      value={
                        selectedEmployee?.managerFeedback ||
                        selectedEmployee?.manager_feedback
                      }
                    />
                    <InfoRow
                      label="Client Manager Feedback"
                      value={
                        selectedEmployee?.clientManagerFeedback ||
                        selectedEmployee?.client_manager_feedback
                      }
                    />
                    <InfoRow
                      label="Interview Count"
                      value={
                        selectedEmployee?.interviewCount ||
                        selectedEmployee?.interview_count
                      }
                    />
                    <p className="text-xs text-slate-500">
                      Exceptional cycles do not require an Annual Feedback
                      upload. This panel displays only feedback and ratings
                      already available in the employee data.
                    </p>
                  </>
                )}
                {panelTab === "Config" && (
                  <>
                    <InfoRow
                      label="Request Status"
                      value={
                        selectedRequest.request_status || "No request record"
                      }
                    />
                    <InfoRow
                      label="Approval Step"
                      value={selectedRequest.approval_step || "Not assigned"}
                    />
                    <InfoRow
                      label="Approval Assignee"
                      value={
                        selectedRequest.approval_assignee_name ||
                        (String(
                          selectedRequest.approval_chain || "",
                        ).toUpperCase() === "GLOBAL_HR"
                          ? "Global HR"
                          : selectedRequest.approval_chain
                            ? "Assigned Location HR"
                            : "Not configured")
                      }
                    />
                    <p className="text-xs text-slate-500">
                      The supplied Exceptional tables do not contain a
                      configurable approval-matrix schema. This panel displays
                      the live routing stored in Exceptional_Appraisal_Requests
                      and does not invent approver names or thresholds.
                    </p>
                  </>
                )}
                  </div>
                </>
              )}
              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#d9dee7] bg-white px-4 py-3">
                <span className="text-[11px] text-slate-500">
                  {selectedRequest.request_status || "Request not submitted"}
                </span>
                {canReviewHere && selectedEmployeeData && canReview({ requestRecord: selectedRequest }) && (
                  <ReviewButtons employee={selectedEmployeeData} onReview={reviewForRow} disabled={reviewing} />
                )}
                {isTechEd && !readOnly && (
                  <button
                    type="button"
                    disabled={
                      sending ||
                      !selectedAppraisal.emp_id ||
                      (String(selectedRequest.request_status || "").trim() !== "" &&
                        !["approved", "sent back"].includes(
                          String(selectedRequest.request_status || "")
                            .trim()
                            .toLowerCase(),
                        ))
                    }
                    onClick={() => setApprovalConfirmOpen(true)}
                    className="rounded-md bg-[#14A3A3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#108b8b] disabled:opacity-50"
                  >
                    {sending ? "Sending…" : "Send for Approval"}
                  </button>
                )}
              </div>
            </DialogContent>
          </Dialog>
          <Dialog
            open={approvalConfirmOpen}
            onOpenChange={setApprovalConfirmOpen}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-base font-semibold text-[#12304F]">
                  Send Exceptional Appraisal for Approval
                </DialogTitle>
              </DialogHeader>
              <p className="text-sm text-slate-600">
                Submit the saved appraisal and PB/RB bonus details for{" "}
                {selectedEmployee?.name ||
                  selectedEmployee?.employee_name ||
                  selectedEmployee?.empId ||
                  "this employee"}{" "}
                to the approval route already assigned to this Exceptional
                request?
              </p>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <p>
                  <strong>Appraisal status:</strong>{" "}
                  {selectedAppraisal.appraisal_status || "Draft"}
                </p>
                <p>
                  <strong>Hike amount:</strong>{" "}
                  {money(selectedAppraisal.hike_amount)}
                </p>
                <p>
                  <strong>PB new:</strong> {money(selectedPB.newAmount)}
                </p>
                <p>
                  <strong>RB new:</strong> {money(selectedRB.newAmount)}
                </p>
                <p>
                  <strong>Approver:</strong>{" "}
                  {selectedRequest.approval_assignee_name ||
                    (String(
                      selectedRequest.approval_chain || "",
                    ).toUpperCase() === "GLOBAL_HR"
                      ? "Global HR"
                      : "Assigned Location HR")}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setApprovalConfirmOpen(false)}
                  className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={sendForApproval}
                  className="rounded-md bg-[#14A3A3] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {sending ? "Sending…" : "Confirm & Send"}
                </button>
              </div>
            </DialogContent>
          </Dialog>
        </>
      }
    />
  );
}

function InfoRow({ label, value }) {
  const display =
    value === null || value === undefined || value === "" ? "—" : String(value);
  return (
    <div
      data-card
      className="min-w-0 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2"
    >
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="whitespace-pre-wrap break-words text-[13px] font-bold text-[#12304F]">
        {display}
      </div>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="rounded-md border border-[#e2e8f0] bg-white p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-[#12304F]">
        {value}
      </p>
    </div>
  );
}