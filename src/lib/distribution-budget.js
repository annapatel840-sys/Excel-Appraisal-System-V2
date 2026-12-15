import { useEffect, useMemo, useState } from "react";

import { useCatalystUser } from "@/lib/catalyst-auth";
import { useBudget } from "@/lib/budget-store";
import {
  useViewAs,
  useSelectedCompManager,
  managerIdentityMatches,
  currentUserMatchesManager,
} from "@/lib/view-as-store";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { splitStamp } from "@/lib/budget-audit-local";
import { useSelectedCycleType } from "@/lib/cycle-type-store";

/* ============================================================
   Single source of truth for the Budget Distribution screen's
   "Updated Budget" (Tech-Ed and Comp Manager views).

   This is the exact resolution the Budget Distribution screen used to
   run inline. It now lives here so that the Budget Distribution screen,
   the Appraisal Sheet Detailed Screen and Bulk Edit all read the SAME
   number: "Budget Allocated" on those screens is this hook's
   `updatedBudget`.
   ============================================================ */

const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined || v === "") return 0;
  const parsed = Number(
    String(v)
      .trim()
      .replace(/[₹,\s]/g, "")
      .replace(/^(?:INR|Rs\.?)/i, ""),
  );
  return Number.isFinite(parsed) ? parsed : 0;
};
const normalizeOwner = (value) => {
  if (value && typeof value === "object") {
    return normalizeOwner(
      value.ROWID ??
        value.rowid ??
        value.emp_id ??
        value.employee_id ??
        value.id ??
        value.value ??
        value.display_value ??
        value.name ??
        "",
    );
  }
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
};
const ownerReference = (value) => {
  if (!value || typeof value !== "object") return value;
  return (
    value.ROWID ??
    value.rowid ??
    value.emp_id ??
    value.employee_id ??
    value.id ??
    value.value ??
    value.display_value ??
    value.name ??
    value.assignment ??
    ""
  );
};
// Employee IDs can themselves contain hyphens (for example WIS-1234).
// The owner separator is the spaced delimiter " - ", not every hyphen.
const ownerParts = (value) => {
  const text = normalizeOwner(value);
  if (!text) return [];
  const separator = text.split(/\s+-\s+/);
  return separator.length > 1 ? [text, ...separator] : [text];
};
// The Appraisal Sheet's own Comp Manager (comp_manager / comp_manager_display)
// is what the sheet grid, its Comp. Manager filter and every other screen show.
// delegation_comp_manager is only the Delegation table's last saved value and
// can lag behind the sheet (grid edits, transfers, rows saved before the sheet
// existed). Preferring it collapsed the Comp Manager list to the managers still
// present in Delegation (3 of 5), so Tech-ED could not allot budget to the rest
// and those Comp Managers saw no budget/employees. Sheet value wins; the
// delegation value is only a fallback for rows with no sheet manager.
export const compManagerOfRow = (employee) => {
  if (!employee) return "";
  const sheetManager = [
    employee.comp_manager_display,
    employee.comp_manager,
    employee.comp_manager_id,
    employee.compManager,
    employee.comp_manager_name,
  ].find(
    (value) => value !== null && value !== undefined && String(value).trim(),
  );
  if (sheetManager) return sheetManager;
  return employee.delegation_comp_manager || "";
};

const ownerKey = (value) => ownerParts(value)[1] || ownerParts(value)[0] || "";
// identities: a list of normalized values, or one owner value such as
// "EMP0051 - Ashok Kumar" (compared by its parts, never as a substring).
const ownerMatches = (owner, identities) => {
  if (!Array.isArray(identities)) identities = ownerParts(identities);
  const parts = ownerParts(owner);
  const compactParts = parts.map((part) => part.replace(/[^a-z0-9]/g, ""));
  return (
    parts.some((part) => identities.includes(part)) ||
    compactParts.some((part) =>
      identities.some(
        (identity) => identity.replace(/[^a-z0-9]/g, "") === part,
      ),
    )
  );
};

// Find the Tech-ED directory entry for a stored owner value such as a ROWID,
// "EMP002" or "EMP002 - Ashok Kumar". Match the ID exactly first: location
// copies of one person (EMP002 and TST002) share a name, and the loose
// ownerMatches compares the name part too, so it can return the wrong copy.
const findTechEdOwner = (techEdOwners, raw, looseMatch) => {
  const owners = Array.isArray(techEdOwners) ? techEdOwners : [];
  const text = normalizeOwner(raw);
  if (!text) return null;
  const parts = ownerParts(text);
  const idPart = parts.length > 1 ? parts[1] : text;
  const exact = owners.find((owner) =>
    [owner?.employee_id, owner?.row_id, owner?.ROWID, owner?.assignment]
      .map(normalizeOwner)
      .some((alias) => alias && (alias === text || alias === idPart)),
  );
  if (exact) return exact;
  return looseMatch ? owners.find(looseMatch) || null : null;
};

const firstNonBlank = (object, keys) => {
  for (const key of keys) {
    const value = object?.[key];
    if (value !== null && value !== undefined && String(value).trim() !== "")
      return value;
  }
  return 0;
};
const isActiveAndEligible = (employee) => {
  // employeesapi has already joined Employee_Master and exposes the master
  // decision as status + eligible_status. Prefer those canonical fields over
  // stale/legacy aliases carried on an Appraisal_Sheet row.
  const status = String(
    firstNonBlank(employee, ["status", "emp_status", "employee_status"]) || "",
  )
    .trim()
    .toLowerCase();
  const eligibility = String(
    firstNonBlank(employee, [
      "eligible_status",
      "eligibility_status",
      "eligibility",
      "eligible",
    ]) || "",
  )
    .trim()
    .toLowerCase()
    .replace(/[ _-]+/g, "");
  return (
    status === "active" &&
    ["eligible", "yes", "true", "1"].includes(eligibility)
  );
};
const employeeUtilized = (employee) => {
  // budgetmasterapi returns the canonical per-employee utilisation calculated
  // from Appraisal_Sheet. Preserve zero as a valid value; do not recalculate it
  // differently in the Tech-ED/Comp Manager UI.
  const serverAmount = employee?.utilized_amount;
  if (
    serverAmount !== null &&
    serverAmount !== undefined &&
    String(serverAmount).trim() !== "" &&
    Number.isFinite(Number(serverAmount))
  ) {
    return Number(serverAmount);
  }
  return 0;
};
// Read the immutable Tech-Ed headcount snapshot written by HR Budget Master.
// Match the canonical employee ID/name aliases rather than assuming every page
// uses the same display form (ID, name, or "ID - Name").
const readTechEdOriginalCount = (cycleId, identities) => {
  if (typeof window === "undefined" || !cycleId) return null;
  try {
    const saved = JSON.parse(
      window.localStorage.getItem("excel-appraisal-budget-original-v1") || "{}",
    );
    const snapshot = saved?.[String(cycleId)]?.teCount;
    if (!snapshot || typeof snapshot !== "object") return null;
    const tokens = new Set();
    const add = (value) => {
      const parts = ownerParts(value);
      for (const part of parts) {
        const normalized = normalizeOwner(part);
        if (normalized) {
          tokens.add(normalized);
          tokens.add(normalized.replace(/[^a-z0-9]/g, ""));
        }
      }
    };
    (Array.isArray(identities) ? identities : [identities]).forEach(add);
    for (const [key, value] of Object.entries(snapshot)) {
      const keyTokens = new Set();
      for (const part of ownerParts(key)) {
        const normalized = normalizeOwner(part);
        if (normalized) {
          keyTokens.add(normalized);
          keyTokens.add(normalized.replace(/[^a-z0-9]/g, ""));
        }
      }
      if ([...keyTokens].some((token) => token && tokens.has(token))) {
        const count = Number(value);
        return Number.isFinite(count) && count >= 0 ? count : null;
      }
    }
  } catch (_) {}
  return null;
};

// Freeze the Tech-Ed Original Count ONCE (same storage key/shape as Budget
// Master). Never overwrites a positive value, so later delegation/eligibility
// changes only move Current Count.
const writeTechEdOriginalCount = (cycleId, ownerKeyValue, count) => {
  if (typeof window === "undefined" || !cycleId || !ownerKeyValue) return;
  const value = Number(count);
  if (!Number.isFinite(value) || value <= 0) return;
  try {
    const storageKey = "excel-appraisal-budget-original-v1";
    const saved =
      JSON.parse(window.localStorage.getItem(storageKey) || "{}") || {};
    const cycle = saved[String(cycleId)] || {};
    const teCount = { ...(cycle.teCount || {}) };
    const key = normalizeOwner(ownerKeyValue);
    if (Number(teCount[key]) > 0) return;
    teCount[key] = value;
    saved[String(cycleId)] = { ...cycle, teCount };
    window.localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch (_) {}
};

// Write-once Original Count snapshot for Comp Manager rows (same storage key as
// Budget Master). Returns the frozen value: the saved one if present, else the
// given seed (which is stored the first time and never changed afterwards).
const freezeCompOriginalCount = (cycleId, rowId, seed) => {
  const seedValue = Number(seed);
  if (typeof window === "undefined" || !cycleId || !rowId) {
    return Number.isFinite(seedValue) ? seedValue : 0;
  }
  try {
    const storageKey = "excel-appraisal-budget-original-v1";
    const saved =
      JSON.parse(window.localStorage.getItem(storageKey) || "{}") || {};
    const cycle = saved[String(cycleId)] || {};
    const cmCount = { ...(cycle.cmCount || {}) };
    const key = String(rowId);
    if (Number(cmCount[key]) > 0) return Number(cmCount[key]);
    if (!(seedValue > 0)) return 0;
    cmCount[key] = seedValue;
    saved[String(cycleId)] = { ...cycle, cmCount };
    window.localStorage.setItem(storageKey, JSON.stringify(saved));
    return seedValue;
  } catch (_) {
    return Number.isFinite(seedValue) ? seedValue : 0;
  }
};

const byDate = (a, b) =>
  String((a.date || "") + (a.time || "")).localeCompare(
    String((b.date || "") + (b.time || "")),
  );

export {
  num,
  normalizeOwner,
  ownerParts,
  ownerKey,
  ownerMatches,
  isActiveAndEligible,
  employeeUtilized,
  byDate,
  readTechEdOriginalCount,
  writeTechEdOriginalCount,
  freezeCompOriginalCount,
};

export function useDistributionBudget() {
  const user = useCatalystUser();
  const { effectiveId, actualId } = useViewAs();
  const isCompManagerPreview =
    effectiveId === "compmanager" && actualId === "teched";
  const roleText = String(user?.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const isCompManagerLogin =
    actualId === "compmanager" ||
    roleText === "compmgr" ||
    roleText === "compmanager";
  const isCompManagerView = isCompManagerPreview || isCompManagerLogin;
  const [selectedCycleType] = useSelectedCycleType();
  const isExceptionalBudgetCycle =
    String(selectedCycleType || "").trim().toLowerCase() === "exceptional";
  const { selectedCompManager, setSelectedCompManager } =
    useSelectedCompManager();
  const {
    isHR,
    budgetDistributionRows,
    budgetCompManagerRows,
    budgetMasterRows,
    employeeRows = [],
    techEdOwners = [],
    activeBudgetCycleId = "",
    totals: sharedBudgetTotals,
    budgetAuditLog = [],
    loading: budgetLoading,
    error: budgetError,
  } = useBudget();
  const myName = user?.name || "Unknown user";
  // Same audience as the Budget Distribution screen: Tech-Ed and Comp
  // Manager logins. HR keeps the organisation-wide Budget Master figure.
  const applies = !isHR && (roleText === "teched" || isCompManagerView);

  const [cycleRows, setCycleRows] = useState([]);
  const [cycleLoading, setCycleLoading] = useState(true);
  const activeCycleId = String(activeBudgetCycleId || "").trim();

  useEffect(() => {
    if (!applies) {
      setCycleRows([]);
      setCycleLoading(false);
      return undefined;
    }
    let mounted = true;
    const loadCycles = () => {
      setCycleRows([]);
      setCycleLoading(true);
      payrollCycleRequest("cycles")
        .then((cycles) => {
          if (!mounted) return;
          setCycleRows(Array.isArray(cycles) ? cycles : []);
        })
        .catch((cycleError) => {
          console.error(
            "Failed to load appraisal cycles for Budget Distribution:",
            cycleError,
          );
          if (mounted) {
            setCycleRows([]);
          }
        })
        .finally(() => {
          if (mounted) setCycleLoading(false);
        });
    };
    loadCycles();
    if (typeof window !== "undefined") {
      window.addEventListener("appraisal:cycle-updated", loadCycles);
    }
    return () => {
      mounted = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("appraisal:cycle-updated", loadCycles);
      }
    };
  }, [applies]);

  const liveTech = useMemo(() => {
    if (!applies) return null;
    const identities = new Set(
      [
        myName,
        user?.name,
        user?.display_name,
        user?.first_name,
        user?.last_name,
        [user?.first_name, user?.last_name].filter(Boolean).join(" "),
        user?.email,
        user?.email_id,
        user?.user_id,
        user?.id,
        user?.row_id,
        user?.ROWID,
        user?.empId,
        user?.emp_id,
        user?.employeeId,
        user?.employee_id,
      ]
        .map(normalizeOwner)
        .filter(Boolean),
    );

    // A Comp Manager is a child of a Tech-Ed, not a Tech-Ed owner.
    // budgetmasterapi has already authenticated this login and returned only
    // its Budget_Distribution_Comp child row(s). Follow the stored parent FK
    // directly to the active-cycle Budget_Distribution row; never try to infer
    // this login's parent by matching the manager as a Tech-Ed employee.
    // A Comp Manager can have teams under more than one Tech-Ed. Never fail
    // to resolve in that case: use the parent carrying the largest saved
    // allocation for this manager as the primary parent.
    const primaryParent = (parents) => {
      const appliedUnder = (parent) =>
        budgetCompManagerRows
          .filter(
            (child) =>
              String(child.budget_distribution_id || "").trim() ===
              String(parent.id || "").trim(),
          )
          .reduce((sum, child) => sum + num(child.applied_budget), 0);
      return [...parents].sort((a, b) => appliedUnder(b) - appliedUnder(a))[0];
    };
    if (isCompManagerLogin) {
      const childRows = budgetCompManagerRows.filter(
        (child) =>
          (!activeCycleId ||
            String(child.appraisal_cycle_id || "") === String(activeCycleId)) &&
          String(child.budget_distribution_id || "").trim(),
      );
      const parentIds = new Set(
        childRows.map((child) => String(child.budget_distribution_id).trim()),
      );
      const linkedParents = budgetDistributionRows.filter(
        (parent) =>
          parentIds.has(String(parent.id || "").trim()) &&
          (!activeCycleId ||
            String(parent.appraisal_cycle_id || "") === String(activeCycleId)),
      );
      const uniqueParents = Array.from(
        new Map(
          linkedParents.map((parent) => [String(parent.id), parent]),
        ).values(),
      );
      if (uniqueParents.length === 1) return uniqueParents[0];
      if (uniqueParents.length > 1) return primaryParent(uniqueParents);
    }

    // Resolve a Tech-Ed login against the complete Tech-Ed directory first.
    // Do not depend on employeeRows containing the Tech-Ed's own employee row:
    // Tech-Ed-scoped employee APIs may return only their reports.
    // Resolve the authenticated employee by stable account/employee IDs
    // before email. Multiple location records may legitimately share a name
    // or historical email; email must never override an exact TST/EMP ID.
    const loginIdAliases = [
      user?.empId,
      user?.emp_id,
      user?.employeeId,
      user?.employee_id,
      user?.row_id,
      user?.ROWID,
      user?.id,
      user?.user_id,
    ]
      .map(normalizeOwner)
      .filter(Boolean);
    const directoryOwnerById = techEdOwners.find((item) =>
      [
        item?.employee_id,
        item?.row_id,
        item?.ROWID,
        item?.assignment,
      ]
        .map(normalizeOwner)
        .filter(Boolean)
        .some((alias) => loginIdAliases.includes(alias)),
    );
    const loginEmail = normalizeOwner(user?.email || user?.email_id);
    const emailMatches = loginEmail
      ? techEdOwners.filter(
          (item) =>
            normalizeOwner(item?.email || item?.email_id) === loginEmail,
        )
      : [];
    const directoryOwner =
      directoryOwnerById ||
      (emailMatches.length === 1 ? emailMatches[0] : null) ||
      techEdOwners.find((item) =>
        [
          item?.employee_id,
          item?.row_id,
          item?.ROWID,
          item?.assignment,
          item?.name,
        ]
          .filter(Boolean)
          .some((alias) => ownerMatches(alias, Array.from(identities))),
      );
    if (directoryOwner) {
      [
        directoryOwner.employee_id,
        directoryOwner.row_id,
        directoryOwner.ROWID,
        directoryOwner.assignment,
        directoryOwner.name,
      ]
        .filter(Boolean)
        .forEach((value) => {
          identities.add(normalizeOwner(value));
          ownerParts(value).forEach((part) =>
            identities.add(normalizeOwner(part)),
          );
        });
    }

    const employeeIdentityValues = (employee) =>
      [
        employee.row_id,
        employee.ROWID,
        employee.ROW_ID,
        employee.id,
        employee.emp_id,
        employee.employee_id,
        employee.employeeId,
        employee.emp_name,
        employee.employee_name,
        employee.name,
        employee.email,
        employee.email_id,
        employee.emailId,
      ]
        .map(normalizeOwner)
        .filter(Boolean);

    // Resolve the logged-in account to an actual employee row where possible.
    const loginEmployee = employeeRows.find((employee) =>
      employeeIdentityValues(employee).some((value) => identities.has(value)),
    );
    if (loginEmployee)
      employeeIdentityValues(loginEmployee).forEach((value) =>
        identities.add(value),
      );

    // Some session accounts are not employees. In that case, use the Appraisal
    // Sheet assignment whose Tech-Ed owner contains the logged-in identity.
    const ownerByForeignKey = new Map();
    techEdOwners.forEach((item) => {
      const assignment = String(item?.assignment || "").trim();
      if (!assignment) return;
      [
        item?.employee_id,
        item?.row_id,
        item?.ROWID,
        item?.name,
        item?.email,
        item?.email_id,
      ]
        .map(normalizeOwner)
        .filter(Boolean)
        .forEach((alias) => ownerByForeignKey.set(alias, assignment));
    });
    const assignedOwners = Array.from(
      new Set(
        employeeRows
          .map((employee) => {
            const raw = ownerReference(
              employee.appraiser_tech_ed_row_id ||
                employee.appraiser_tech_ed_appraisal_sheet ||
                employee.appraiser_tech_ed ||
                employee.appraiser_tech_ed_id ||
                employee.appraiser_tech_ed ||
                employee.appraiser_teched ||
                employee.appraiserTechED ||
                employee.tech_ed ||
                employee.tech_ed_id ||
                "",
            );
            const rawText = String(raw || "").trim();
            return ownerByForeignKey.get(normalizeOwner(rawText)) || rawText;
          })
          .filter(
            (owner) => owner && ownerMatches(owner, Array.from(identities)),
          ),
      ),
    );

    // Use the actual appraiser_tech_ed lookup first, then compatibility aliases.
    const allRows = budgetDistributionRows.filter((row) =>
      [
        row.appraiser_tech_ed,
        row.appraiser_tech_ed_id,
        row.tech_ed_id,
        row.tech_ed,
        row.appraiser_tech_ed_row_id,
        row.appraiser_tech_ed_appraisal_sheet,
        row.appraiser_tech_ed_name,
        row.appraiser_tech_ed_display,
      ].some((value) => {
        const resolved = ownerReference(value);
        return (
          resolved !== null &&
          resolved !== undefined &&
          String(resolved).trim() !== ""
        );
      }),
    );
    const techOwnerFields = [
      "appraiser_tech_ed",
      "appraiser_tech_ed_id",
      "tech_ed_id",
      "tech_ed",
      "appraiser_tech_ed_row_id",
      "appraiser_tech_ed_appraisal_sheet",
      "appraiser_tech_ed_name",
      "appraiser_tech_ed_display",
    ];
    const rowTechOwnerValues = (row) =>
      techOwnerFields
        .map((field) => ownerReference(row?.[field]))
        .map((value) => String(value || "").trim())
        .filter(Boolean);
    const ownerForBudgetRow = (row) => {
      // Keep the legacy singular helper for downstream display/debugging, but
      // resolve all owner columns for matching because old rows may contain a
      // blank or stale appraiser_tech_ed_id beside the current assignment.
      const raw = rowTechOwnerValues(row)[0] || "";
      return ownerByForeignKey.get(normalizeOwner(raw)) || raw;
    };
    const ownerMatchesLogin = (row) => {
      const rawOwners = rowTechOwnerValues(row);
      return rawOwners.some((raw) => {
        const resolved = ownerByForeignKey.get(normalizeOwner(raw)) || raw;
        return (
          ownerMatches(resolved, Array.from(identities)) ||
          Boolean(
            loginEmployee &&
            normalizeOwner(raw) ===
              normalizeOwner(loginEmployee.row_id || loginEmployee.ROWID),
          )
        );
      });
    };
    const directMatches = allRows.filter(ownerMatchesLogin);
    const assignmentMatches = allRows.filter((row) =>
      rowTechOwnerValues(row).some((raw) =>
        assignedOwners.some((owner) => {
          const resolved = ownerByForeignKey.get(normalizeOwner(raw)) || raw;
          return (
            ownerKey(owner) === ownerKey(resolved) ||
            ownerMatches(owner, [normalizeOwner(resolved)])
          );
        }),
      ),
    );
    // Merge both valid resolution paths. A populated legacy field must not
    // suppress a matching current Appraisal Sheet assignment in another field.
    let candidates = Array.from(
      new Map(
        [...directMatches, ...assignmentMatches].map((row) => [
          String(row.id || row.ROWID || JSON.stringify(row)),
          row,
        ]),
      ).values(),
    );

    // For a real Comp Manager login, ALWAYS resolve the parent Tech-Ed from
    // the manager's CURRENT Appraisal Sheet assignments. Do not retain a
    // coincidental direct match from the manager's own identity; that can
    // select the wrong Tech-Ed and then fail the active-cycle lookup.
    if (isCompManagerLogin) {
      const matchesCurrentManager = (raw) => {
        if (currentUserMatchesManager(raw, user, employeeRows)) return true;
        // Some Catalyst sessions expose the Employee_Master ROWID as id/row_id
        // rather than empId. Include those direct session identifiers so a
        // saved Comp Manager allocation can still resolve when the manager's
        // own employee row is absent from the restricted report roster.
        const sessionManagerAliases = [
          user?.id,
          user?.row_id,
          user?.ROWID,
          user?.user_id,
          user?.userId,
          user?.empId,
          user?.emp_id,
          user?.employeeId,
          user?.employee_id,
          user?.name,
          user?.display_name,
          user?.email,
          user?.email_id,
        ]
          .filter(Boolean)
          .flatMap((value) => ownerParts(value));
        if (ownerMatches(raw, sessionManagerAliases)) return true;
        const rawKey = normalizeOwner(
          raw && typeof raw === "object"
            ? raw.ROWID || raw.rowid || raw.id || raw.value || ""
            : raw,
        );
        if (!rawKey) return false;
        const linkedManager = employeeRows.find((employee) =>
          [
            employee.row_id,
            employee.ROWID,
            employee.ROW_ID,
            employee.id,
            employee.emp_id,
            employee.employee_id,
            employee.employeeId,
          ].some((alias) => normalizeOwner(alias) === rawKey),
        );
        if (!linkedManager) return false;
        const display = [
          linkedManager.emp_id ||
            linkedManager.employee_id ||
            linkedManager.employeeId,
          linkedManager.emp_name ||
            linkedManager.employee_name ||
            linkedManager.name,
        ]
          .filter(Boolean)
          .join(" - ");
        return currentUserMatchesManager(display, user, employeeRows);
      };
      const managerEmployees = employeeRows.filter((employee) => {
        const managerValues = [
          employee.comp_manager,
          employee.comp_manager_id,
          employee.compManager,
          employee.comp_manager_display,
          employee.comp_manager_name,
        ].filter(
          (value) =>
            value !== null &&
            value !== undefined &&
            String(value).trim() !== "",
        );
        return (
          employee.in_appraisal_sheet !== false &&
          managerValues.some(matchesCurrentManager)
        );
      });
      const techOwnerValues = (employee) =>
        [
          employee.appraiser_tech_ed_appraisal_sheet,
          employee.appraiser_tech_ed,
          employee.appraiser_tech_ed_id,
          employee.appraiser_tech_ed_row_id,
          employee.appraiser_tech_ed,
          employee.appraiser_teched,
          employee.appraiserTechED,
          employee.tech_ed,
          employee.tech_ed_id,
        ].filter(
          (value) =>
            value !== null &&
            value !== undefined &&
            String(value).trim() !== "",
        );
      const resolveTechOwner = (value) => {
        const raw = normalizeOwner(
          value && typeof value === "object"
            ? value.ROWID ||
                value.rowid ||
                value.id ||
                value.value ||
                value.display_value ||
                value.name ||
                ""
            : value,
        );
        if (!raw) return "";
        const linked = findTechEdOwner(techEdOwners, raw, (owner) =>
          [
            owner?.row_id,
            owner?.ROWID,
            owner?.employee_id,
            owner?.assignment,
            owner?.name,
            owner?.email,
            owner?.email_id,
          ]
            .filter(Boolean)
            .some((alias) => ownerMatches(alias, [raw])),
        );
        return normalizeOwner(linked?.assignment || value);
      };
      const managerTechOwners = Array.from(
        new Set(
          managerEmployees
            .flatMap((employee) =>
              techOwnerValues(employee).map(resolveTechOwner),
            )
            .filter(Boolean),
        ),
      );

      // Strong fallback for restricted Comp Manager rosters: the signed-in
      // manager may not appear in employeeRows (which can contain only their
      // reports). Budget_Distribution_Comp already stores the manager identity
      // and its parent Tech-Ed allocation ID, so resolve the parent directly.
      // For a real Comp Manager login, budgetmasterapi has already
      // authorized and filtered Budget_Distribution_Comp to this employee.
      // The browser session intentionally contains Catalyst user ID/name/email,
      // not Employee_Master.emp_id, and the manager is not in their own reports
      // roster. Re-matching the authorized rows here drops the correct row.
      const managerAllocationRows = isCompManagerLogin
        ? budgetCompManagerRows
        : budgetCompManagerRows.filter((row) =>
            [
              row.comp_manager,
              row.comp_manager_id,
              row.comp_manager_display,
              row.comp_manager_name,
              row.manager_id,
            ]
              .filter(
                (value) =>
                  value !== null &&
                  value !== undefined &&
                  String(value).trim() !== "",
              )
              .some(matchesCurrentManager),
          );
      const managerAllocationParentIds = new Set(
        managerAllocationRows
          .map((row) => String(row.budget_distribution_id || "").trim())
          .filter(Boolean),
      );
      const compManagerParentMatches = budgetDistributionRows.filter((row) =>
        managerAllocationParentIds.has(
          String(row.id || row.ROWID || "").trim(),
        ),
      );

      const employeeAssignmentMatches = allRows.filter((row) => {
        const rowOwners = techOwnerValues(row)
          .map(resolveTechOwner)
          .filter(Boolean);
        return rowOwners.some((rowOwner) =>
          managerTechOwners.some(
            (managerOwner) =>
              ownerMatches(rowOwner, [managerOwner]) ||
              ownerMatches(managerOwner, [rowOwner]),
          ),
        );
      });
      candidates = compManagerParentMatches.length
        ? compManagerParentMatches
        : employeeAssignmentMatches;
    }

    // Cycle API and budget tables can refer to the same cycle through different
    // ID aliases. Resolve the active cycle through Budget_Master's cycle name
    // before concluding that the Tech-Ed has no matching allocation.
    const activeCycle = cycleRows.find(
      (cycle) =>
        String(
          cycle.id ?? cycle.appraisal_cycle_id ?? cycle.cycle_id ?? cycle.ROWID,
        ) === String(activeCycleId),
    );
    const activeCycleName = normalizeOwner(
      activeCycle?.name ||
        activeCycle?.cycle_name ||
        activeCycle?.appraisal_year ||
        "",
    );
    const cycleIdOf = (row) =>
      String(
        ownerReference(
          row?.appraisal_cycle_id ??
            row?.cycle_id ??
            row?.appraisal_cycle ??
            row?.cycle ??
            "",
        ) || "",
      ).trim();
    const cycleNameOf = (row) =>
      normalizeOwner(
        row?.appraisal_cycle_name ||
          row?.cycle_name ||
          row?.cycleName ||
          row?.appraisal_year ||
          row?.appraisal_cycle?.name ||
          row?.appraisal_cycle?.cycle_name ||
          row?.cycle?.name ||
          row?.cycle?.cycle_name ||
          "",
      );
    const activeMasterCycleIds = new Set(
      budgetMasterRows
        .filter((master) => {
          const masterCycleId = cycleIdOf(master);
          const masterCycleName = cycleNameOf(master);
          return (
            (activeCycleId && masterCycleId === String(activeCycleId)) ||
            (activeCycleName && masterCycleName === activeCycleName)
          );
        })
        .map(cycleIdOf)
        .filter(Boolean),
    );
    const cycleMatches = candidates.filter((row) => {
      const rowCycleId = cycleIdOf(row);
      const rowCycleName = cycleNameOf(row);
      return (
        (activeCycleId && rowCycleId === String(activeCycleId)) ||
        (rowCycleId && activeMasterCycleIds.has(rowCycleId)) ||
        (activeCycleName && rowCycleName === activeCycleName)
      );
    });
    if (cycleMatches.length === 1) return cycleMatches[0];
    if (cycleMatches.length > 1) {
      if (isCompManagerLogin) return primaryParent(cycleMatches);
      // Two employees can share a name (e.g. EMP002 and TST002 "Ashok Kumar"),
      // so name matching can find more than one row. Keep the row owned by the
      // login's own employee ID instead of showing "HR has not allocated".
      const loginIds = new Set(
        [
          ...loginIdAliases,
          directoryOwnerById?.employee_id,
          loginEmployee?.emp_id,
          loginEmployee?.employee_id,
        ]
          .map(normalizeOwner)
          .filter(Boolean),
      );
      const exactMatches = cycleMatches.filter((row) =>
        rowTechOwnerValues(row).some((raw) =>
          loginIds.has(normalizeOwner(raw)),
        ),
      );
      return exactMatches.length === 1 ? exactMatches[0] : null;
    }

    // A Tech-ED login is already scoped server-side: budgetmasterapi returns
    // only this login's Budget_Distribution row(s). When the owner-alias
    // matching above misses (the session name/ID spelling differs from the
    // stored owner value) the single active-cycle row it sent IS this
    // Tech-ED's allocation. budget-store.jsx applies the same rule for the
    // shared totals; without it this screen showed "HR has not allocated your
    // budget" and hid the Tech-ED's own row although Budget Master had it.
    if (!isCompManagerLogin && roleText === "teched") {
      const inActiveCycle = budgetDistributionRows.filter(
        (row) =>
          !activeCycleId ||
          cycleIdOf(row) === String(activeCycleId) ||
          (cycleIdOf(row) && activeMasterCycleIds.has(cycleIdOf(row))) ||
          (activeCycleName && cycleNameOf(row) === activeCycleName),
      );
      if (inActiveCycle.length === 1) return inActiveCycle[0];
    }

    // Never fall back to an unscoped or archived-cycle allocation.
    return null;
  }, [
    budgetDistributionRows,
    budgetCompManagerRows,
    budgetMasterRows,
    cycleRows,
    employeeRows,
    techEdOwners,
    myName,
    user?.name,
    user?.display_name,
    user?.first_name,
    user?.last_name,
    user?.email,
    user?.email_id,
    user?.user_id,
    user?.empId,
    user?.employeeId,
    user?.employee_id,
    activeCycleId,
    isCompManagerLogin,
    user?.role,
    applies,
  ]);

  // The Tech-ED's Appraisal Sheet assignment (e.g. "EMP0051 - Ashok Kumar"),
  // found from the login even when HR has not allocated a budget row yet, so
  // the team and its Comp Managers can still be listed.
  const loginTechOwner = useMemo(() => {
    if (!applies) return "";
    const identities = [
      myName,
      user?.name,
      user?.display_name,
      [user?.first_name, user?.last_name].filter(Boolean).join(" "),
      user?.email,
      user?.email_id,
      user?.empId,
      user?.employeeId,
      user?.employee_id,
    ]
      .map(normalizeOwner)
      .filter(Boolean);

    // Prefer the authoritative Appraisal Sheet Tech-Ed directory. This works
    // even if the employee endpoint only returns the Tech-Ed's reports.
    // Match the login's employee ID first. Location copies of one person
    // (EMP002 and TST002) share an email, so email is used only when it
    // points to exactly one Tech-ED.
    const loginIds = [user?.empId, user?.emp_id, user?.employeeId, user?.employee_id]
      .map(normalizeOwner)
      .filter(Boolean);
    const ownerById = loginIds.length
      ? techEdOwners.find((item) =>
          [item?.employee_id, item?.row_id, item?.ROWID]
            .map(normalizeOwner)
            .some((alias) => alias && loginIds.includes(alias)),
        )
      : null;
    const loginEmail = normalizeOwner(user?.email || user?.email_id);
    const emailOwners = loginEmail
      ? techEdOwners.filter(
          (item) =>
            normalizeOwner(item?.email || item?.email_id) === loginEmail,
        )
      : [];
    const directoryOwner =
      ownerById ||
      (emailOwners.length === 1 ? emailOwners[0] : null) ||
      techEdOwners.find((item) =>
        [
          item?.employee_id,
          item?.row_id,
          item?.ROWID,
          item?.assignment,
          item?.name,
          item?.email,
          item?.email_id,
        ]
          .filter(Boolean)
          .some((alias) => ownerMatches(alias, identities)),
      );
    if (directoryOwner?.assignment)
      return String(directoryOwner.assignment).trim();

    const personValues = (e) =>
      [
        e.row_id,
        e.ROWID,
        e.ROW_ID,
        e.id,
        e.emp_id,
        e.employee_id,
        e.employeeId,
        e.emp_name,
        e.employee_name,
        e.name,
        e.email,
        e.email_id,
        e.emailId,
      ]
        .map(normalizeOwner)
        .filter(Boolean);
    const me = employeeRows.find((e) =>
      personValues(e).some((v) => identities.includes(v)),
    );
    if (me) identities.push(...personValues(me));
    for (const employee of employeeRows) {
      const raw = String(
        employee.appraiser_tech_ed_row_id ||
          employee.appraiser_tech_ed_appraisal_sheet ||
          employee.appraiser_tech_ed ||
          employee.appraiser_tech_ed_id ||
          employee.appraiser_tech_ed ||
          employee.appraiser_teched ||
          employee.appraiserTechED ||
          employee.tech_ed ||
          employee.tech_ed_id ||
          "",
      ).trim();
      if (!raw) continue;
      const linked = findTechEdOwner(techEdOwners, raw, (item) =>
        [
          item?.employee_id,
          item?.row_id,
          item?.ROWID,
          item?.assignment,
          item?.name,
          item?.email,
          item?.email_id,
        ]
          .filter(Boolean)
          .some((alias) => ownerMatches(alias, raw)),
      );
      const assignment = String(linked?.assignment || raw).trim();
      if (ownerMatches(assignment, identities)) return assignment;
    }
    return "";
  }, [
    employeeRows,
    techEdOwners,
    myName,
    user?.name,
    user?.display_name,
    user?.first_name,
    user?.last_name,
    user?.email,
    user?.email_id,
    user?.empId,
    user?.employeeId,
    user?.employee_id,
    applies,
  ]);
  const techOwnerKey = useMemo(() => {
    const raw = String(
      liveTech?.appraiser_tech_ed_id || loginTechOwner || "",
    ).trim();

    const linkedOwner = findTechEdOwner(techEdOwners, raw, (item) =>
      [
        item?.employee_id,
        item?.row_id,
        item?.ROWID,
        item?.assignment,
        item?.name,
        item?.email,
        item?.email_id,
      ]
        .filter(Boolean)
        .some((alias) => ownerMatches(alias, raw)),
    );

    return ownerKey(linkedOwner?.assignment || loginTechOwner || raw);
  }, [liveTech?.appraiser_tech_ed_id, loginTechOwner, techEdOwners]);
  const activeCycle = useMemo(
    () =>
      cycleRows.find(
        (cycle) =>
          String(
            cycle.id ??
              cycle.appraisal_cycle_id ??
              cycle.cycle_id ??
              cycle.ROWID,
          ) === String(liveTech?.appraisal_cycle_id || activeCycleId),
      ) || null,
    [cycleRows, liveTech?.appraisal_cycle_id, activeCycleId],
  );
  const liveComps = useMemo(() => {
    // For a Comp Manager, budgetmasterapi has already authenticated and scoped
    // these child rows to the signed-in manager. Resolve the cycle from the
    // child row first, then its parent Tech-Ed allocation. Older child rows may
    // not have appraisal_cycle_id populated; do not discard those valid rows
    // solely because that optional child field is blank.
    if (isCompManagerLogin) {
      return budgetCompManagerRows.filter((row) => {
        const parent = budgetDistributionRows.find(
          (item) => String(item.id) === String(row.budget_distribution_id),
        );
        // The parent Tech-Ed allocation is the authoritative cycle link.
        // Legacy Comp Manager rows may still carry a cycle name or an older
        // cycle reference; that must not hide a child linked to the active
        // parent allocation.
        const parentCycle = String(parent?.appraisal_cycle_id || "").trim();
        const childCycle = String(row.appraisal_cycle_id || "").trim();
        const effectiveCycle = parentCycle || childCycle;
        return (
          !activeCycleId ||
          !effectiveCycle ||
          effectiveCycle === String(activeCycleId)
        );
      });
    }

    if (!liveTech) return [];
    return budgetCompManagerRows.filter(
      (row) => String(row.budget_distribution_id) === String(liveTech.id),
    );
  }, [
    budgetCompManagerRows,
    budgetDistributionRows,
    liveTech,
    isCompManagerLogin,
    activeCycleId,
  ]);
  const liveMaster = useMemo(
    () =>
      liveTech
        ? budgetMasterRows.find((row) => {
            const rowCycleId = String(
              ownerReference(
                row?.appraisal_cycle_id ??
                  row?.cycle_id ??
                  row?.appraisal_cycle ??
                  row?.cycle ??
                  "",
              ) || "",
            ).trim();
            const techCycleId = String(
              ownerReference(
                liveTech?.appraisal_cycle_id ??
                  liveTech?.cycle_id ??
                  liveTech?.appraisal_cycle ??
                  liveTech?.cycle ??
                  "",
              ) || "",
            ).trim();
            return rowCycleId && techCycleId && rowCycleId === techCycleId;
          }) || null
        : null,
    [budgetMasterRows, liveTech],
  );

  // Audit trail comes from the browser-side budget audit (budget-store.jsx),
  // limited to this Tech-ED's own row and the Comp Manager rows under it.
  const log = useMemo(() => {
    if (!liveTech) return [];
    const techId = String(liveTech.id);
    return budgetAuditLog.filter(
      (entry) =>
        (entry.level === "techEd" && String(entry.rowId) === techId) ||
        (entry.level === "comp" && String(entry.parentId) === techId),
    );
  }, [budgetAuditLog, liveTech]);

  const cmNodes = useMemo(() => {
    if (!applies || !activeCycleId || (!techOwnerKey && !isCompManagerLogin))
      return [];
    const managerStats = new Map();
    const currentTechOwner = techOwnerKey;
    const signedInManagerAliases = [
      user?.id,
      user?.row_id,
      user?.ROWID,
      user?.user_id,
      user?.userId,
      user?.empId,
      user?.emp_id,
      user?.employeeId,
      user?.employee_id,
      user?.name,
      user?.display_name,
      user?.email,
      user?.email_id,
    ]
      .filter(Boolean)
      .flatMap((value) => ownerParts(value));
    const isSignedInManager = (value) =>
      currentUserMatchesManager(value, user, employeeRows) ||
      ownerMatches(value, signedInManagerAliases);
    const resolveTechAssignment = (raw) => {
      const text = String(ownerReference(raw) || "").trim();
      const linked = findTechEdOwner(techEdOwners, text, (item) =>
        [
          item?.employee_id,
          item?.row_id,
          item?.ROWID,
          item?.assignment,
          item?.name,
        ]
          .filter(Boolean)
          .some((alias) => ownerMatches(alias, text)),
      );
      return String(linked?.assignment || text).trim();
    };
    const resolveManager = (raw) => {
      const text = String(raw || "").trim();
      if (!text) return "";
      const parts = ownerParts(text);

      // Resolve a saved manager ID through current Appraisal Sheet rows and
      // use the canonical "employee ID - name" display label when available.
      const linkedManager = employeeRows.find(
        (employee) =>
          employee.comp_manager_display &&
          [
            employee.comp_manager,
            employee.comp_manager_id,
            employee.compManager,
            employee.comp_manager_display,
            employee.comp_manager_name,
          ]
            .filter(Boolean)
            .some((alias) => ownerMatches(alias, parts)),
      );
      if (linkedManager?.comp_manager_display) {
        const display = String(linkedManager.comp_manager_display).trim();
        if (display.includes(" - ")) return display;
      }

      const manager = employeeRows.find((employee) => {
        const aliases = [
          employee.empId,
          employee.emp_id,
          employee.employee_id,
          employee.employeeId,
          employee.id,
          employee.ROWID,
          employee.row_id,
          employee.name,
          employee.employee_name,
        ].filter(Boolean);
        return aliases.some((alias) => ownerMatches(alias, parts));
      });
      if (!manager) return text;
      const id = String(
        manager.empId ||
          manager.emp_id ||
          manager.employee_id ||
          manager.employeeId ||
          "",
      ).trim();
      const name = String(
        manager.name || manager.employee_name || manager.emp_name || "",
      ).trim();
      return id && name ? id + " - " + name : name || text;
    };
    employeeRows.forEach((employee) => {
      // This page's team and Comp Manager list must be driven only by current
      // Appraisal_Sheet rows, not Employee_Master-only employees.
      if (employee.in_appraisal_sheet !== true) return;
      // Use the current, formatted Appraisal Sheet assignment first.
      // The *_row_id compatibility field can be a stale/legacy value (and
      // older API responses stringified lookup objects as "[object Object]").
      const rawTechAssignment = ownerReference(
        employee.appraiser_tech_ed ||
          employee.appraiser_tech_ed_appraisal_sheet ||
          employee.appraiser_tech_ed_row_id ||
          employee.appraiser_tech_ed_id ||
          employee.appraiser_tech_ed ||
          employee.tech_ed ||
          employee.tech_ed_id ||
          "",
      );
      const techAssignment = resolveTechAssignment(rawTechAssignment);
      // A Comp Manager login is already scoped server-side to its own team,
      // which may span several Tech-Eds, so do not filter by one Tech-Ed.
      if (
        !isCompManagerLogin &&
        (!currentTechOwner || ownerKey(techAssignment) !== currentTechOwner)
      )
        return;
      const rawManager = compManagerOfRow(employee);
      const manager = resolveManager(rawManager);
      if (!manager) return;
      // A real Comp Manager login receives only its own employees from
      // budgetmasterapi. Trust that server-side scope instead of requiring a
      // second browser identity match against a roster that omits the manager.
      // A Tech-ED preview must build the full Comp Manager list under
      // the signed-in Tech-ED. The selected manager is applied when choosing
      // the summary node and filtering the employee-facing screens, not while
      // building cmNodes; otherwise every other manager disappears and the
      // preview cannot switch between them.
      if (
        !isCompManagerLogin &&
        isCompManagerView &&
        !isCompManagerPreview &&
        !isSignedInManager(rawManager) &&
        !isSignedInManager(manager)
      )
        return;
      const key = ownerKey(manager);
      const stats = managerStats.get(key) || {
        count: 0,
        base: 0,
        utilized: 0,
        name: manager,
      };
      // Current Count follows the operational Appraisal Sheet roster:
      // active + eligible employees only. This keeps the count identical to
      // the employees visible in the current-cycle sheet.
      if (!isActiveAndEligible(employee)) {
        managerStats.set(key, stats);
        return;
      }
      stats.count += 1;
      const previousCtcValue =
        employee.previous_appraisal_total_ctc_with_rewards ??
        employee.Previous_Appraisal_total_CTC_with_rewards ??
        employee.budget_base;
      const hasPreviousCtc =
        previousCtcValue !== null &&
        previousCtcValue !== undefined &&
        String(previousCtcValue).trim() !== "";
      stats.base += hasPreviousCtc
        ? num(previousCtcValue)
        : num(
            employee.current_annual_base_pay ??
              employee.currentAnnualBasePay ??
              employee.current_base_pay ??
              employee.base_pay ??
              employee.basePay,
          ) +
          num(
            employee.hike_amount ??
              employee.hikeAmount ??
              employee.current_hike_amount,
          ) +
          num(
            employee.allocated_pb_amount ??
              employee.allocatedPBAmount ??
              employee.allocated_pb ??
              0,
          ) +
          num(
            employee.new_pb_to_be_offered ??
              employee.newPBToBeOffered ??
              employee.current_performance_bonus ??
              0,
          ) +
          num(
            employee.new_rb ??
              employee.newRB ??
              employee.current_retention_bonus ??
              0,
          );
      stats.utilized += employeeUtilized(employee);
      managerStats.set(key, stats);
    });
    // The parent Tech-Ed's budget base is the pool to distribute across
    // Comp Managers. Use the persisted base; for older rows derive it from the
    // original allocation and percentage when that is the only available value.
    const parentPct = num(liveTech?.percentage);
    const parentBudgetBase =
      num(liveTech?.budget_base) ||
      (parentPct > 0
        ? (num(liveTech?.calculated_budget) * 100) / parentPct
        : 0);
    const totalCurrentTeamCount = Array.from(managerStats.values()).reduce(
      (sum, stats) => sum + stats.count,
      0,
    );

    // Saved allocation rows are not the roster. Show saved managers only if
    // they still exist in the current eligible Appraisal Sheet; add current
    // managers that have not yet received an allocation as dynamic rows.
    // For a real Comp Manager login, liveComps is already scoped twice:
    // budgetmasterapi authorizes the manager's saved child rows, and liveComps
    // restricts them to the active parent Tech-Ed allocation. Do not re-check
    // the manager identity against the reduced employee roster.
    const matchingLiveComps = isCompManagerLogin
      ? liveComps
      : liveComps.filter((live) => {
          const resolved = resolveManager(
            live.comp_manager_display || live.comp_manager,
          );
          // A Comp Manager's own saved allocation must remain visible even when
          // the restricted Appraisal Sheet roster omits their employee row or
          // their team temporarily has no Active + Eligible employees. Requiring
          // managerStats here made cmNodes empty and hid all saved budget values.
          if (isCompManagerPreview) {
            // "View as Comp Manager" for a Tech-ED means viewing that same
            // signed-in person in their Comp Manager capacity, not browsing
            // other managers assigned beneath the Tech-ED.
            return (
              currentUserMatchesManager(
                live.comp_manager_display || live.comp_manager,
                user,
                employeeRows,
              ) ||
              ownerMatches(
                live.comp_manager_display || live.comp_manager,
                signedInManagerAliases,
              ) ||
              ownerMatches(resolved, signedInManagerAliases)
            );
          }
          if (isCompManagerView) {
            const aliases = [
              user?.id,
              user?.row_id,
              user?.ROWID,
              user?.user_id,
              user?.userId,
              user?.empId,
              user?.emp_id,
              user?.employeeId,
              user?.employee_id,
              user?.name,
              user?.display_name,
              user?.email,
              user?.email_id,
            ]
              .filter(Boolean)
              .flatMap((value) => ownerParts(value));
            return (
              currentUserMatchesManager(
                live.comp_manager_display || live.comp_manager,
                user,
                employeeRows,
              ) ||
              ownerMatches(
                live.comp_manager_display || live.comp_manager,
                aliases,
              ) ||
              ownerMatches(resolved, aliases)
            );
          }
          return managerStats.has(ownerKey(resolved));
        });

    // A Comp Manager must have only one allocation row per Tech-Ed + cycle.
    // Legacy duplicate rows can exist when the same manager was saved once by
    // ROWID and once by employee ID. Collapse them for this allocation view,
    // preferring the row with a real original-headcount snapshot, then latest
    // persisted update. Keep the chosen liveId so edits update that same row.
    const compByManager = new Map();
    matchingLiveComps.forEach((live) => {
      const key = ownerKey(
        resolveManager(live.comp_manager_display || live.comp_manager),
      );
      const existing = compByManager.get(key);
      const hasSnapshot = (row) =>
        row.original_headcount !== null &&
        row.original_headcount !== undefined &&
        String(row.original_headcount).trim() !== "";
      const snapshotRank = (row) => (hasSnapshot(row) ? 1 : 0);
      const timeRank = (row) => {
        const time = Date.parse(row.updated_at || row.created_at || "");
        return Number.isFinite(time) ? time : 0;
      };
      if (
        !existing ||
        snapshotRank(live) > snapshotRank(existing) ||
        (snapshotRank(live) === snapshotRank(existing) &&
          timeRank(live) > timeRank(existing))
      ) {
        compByManager.set(key, live);
      }
    });
    let currentLiveComps = Array.from(compByManager.values());
    if (isCompManagerLogin && matchingLiveComps.length > 1) {
      const sum = (field) =>
        matchingLiveComps.reduce((total, row) => total + num(row[field]), 0);
      currentLiveComps = currentLiveComps.map((row) => ({
        ...row,
        calculated_budget: sum("calculated_budget"),
        applied_budget: sum("applied_budget"),
        budget_base: sum("budget_base"),
        original_headcount: sum("original_headcount"),
      }));
    }
    const savedKeys = new Set(
      currentLiveComps.map((live) =>
        ownerKey(
          resolveManager(live.comp_manager_display || live.comp_manager),
        ),
      ),
    );
    const unsaved = Array.from(managerStats.entries())
      .filter(([key]) => key && !savedKeys.has(key))
      .map(([, stats]) => ({
        id: "",
        comp_manager: stats.name,
        percentage: 0,
        budget_base: 0,
        calculated_budget: 0,
        applied_budget: 0,
        total_utilization: stats.utilized,
      }));
    return currentLiveComps.concat(unsaved).map((live) => {
      const pct = num(live.percentage);
      const resolvedName = resolveManager(
        live.comp_manager_display || live.comp_manager,
      );
      const stats = managerStats.get(ownerKey(resolvedName)) || {
        count: 0,
        base: 0,
        utilized: 0,
        name: resolvedName || live.comp_manager,
      };
      // Comp Manager Budget Base is the sum of Previous_Appraisal_total_CTC_with_rewards
      // for that manager's current eligible Appraisal Sheet employees, matching
      // the Budget Master base calculation. Do not split the Tech-Ed pool by headcount.
      const hasCurrentRoster = managerStats.has(ownerKey(resolvedName));
      const base = hasCurrentRoster
        ? stats.base
        : num(live.budget_base) ||
          (pct ? (num(live.calculated_budget) * 100) / pct : 0);
      const original = num(live.calculated_budget);
      const updated = num(live.applied_budget);
      const managerName = String(
        stats.name || resolvedName || "Unassigned Comp Manager",
      ).trim();
      const managerLog = live.id
        ? log
            .filter(
              (entry) =>
                entry.level === "comp" &&
                String(entry.rowId) === String(live.id),
            )
            .sort(byDate)
        : [];
      const savedAt = live.updated_at || live.created_at || "";
      const baseStamp = splitStamp(live.created_at || live.updated_at || "");
      const history = [
        {
          date: baseStamp.date,
          time: baseStamp.time,
          amount: original,
          team: stats.count,
          pct:
            managerLog.length && managerLog[0].from != null
              ? num(managerLog[0].from)
              : pct,
        },
        ...managerLog.map((entry) => ({
          date: entry.date,
          time: entry.time,
          amount: num(entry.after),
          team: stats.count,
          pct: num(entry.to),
        })),
      ];
      const lastEntry = managerLog.length
        ? managerLog[managerLog.length - 1]
        : null;
      const lastStamp = lastEntry
        ? { date: lastEntry.date, time: lastEntry.time }
        : splitStamp(savedAt);
      return {
        name: managerName,
        pct,
        pct0: pct,
        base,
        // Keep the baseline count fixed only as historical reference; the current
        // count always reflects the current eligible Appraisal Sheet roster.
        // Original Count is the saved baseline only; never fill a missing
        // value from today's team size, which changes with eligibility/delegation.
        // The API handles legacy schemas. Never substitute a live/current count.
        // Stored baseline wins; if the database has none, freeze today's team
        // once in this browser (never changes afterwards).
        team0:
          live.original_headcount !== null &&
          live.original_headcount !== undefined &&
          String(live.original_headcount).trim() !== "" &&
          num(live.original_headcount) > 0
            ? num(live.original_headcount)
            : live.id
              ? freezeCompOriginalCount(activeCycleId, live.id, stats.count)
              : 0,
        // Current count follows the live eligible Appraisal Sheet roster;
        // persisted current_headcount can be stale after a delegation change.
        team: stats.count,
        original,
        updated,
        liveId: live.id,
        liveCalculated: original,
        liveApplied: updated,
        liveUtilized: stats.utilized,
        lastChanged: lastStamp.date,
        lastChangedTime: lastStamp.time,
        logCount: managerLog.length,
        savedAt,
        history,
      };
    });
  }, [
    liveComps,
    employeeRows,
    techOwnerKey,
    log,
    techEdOwners,
    activeCycleId,
    isCompManagerView,
    isCompManagerLogin,
    user,
    liveTech,
    applies,
  ]);

  useEffect(() => {
    if (!applies || !isCompManagerLogin || cycleLoading || budgetLoading)
      return;
    if (cmNodes.length) return;
    console.warn("[Comp Manager budget] no allocation resolved", {
      activeCycleId,
      techOwnerKey,
      hasLiveTech: Boolean(liveTech),
      compRows: budgetCompManagerRows.length,
      parentRows: budgetDistributionRows.length,
      rosterRows: employeeRows.length,
    });
  }, [
    applies,
    isCompManagerLogin,
    cycleLoading,
    budgetLoading,
    cmNodes.length,
    activeCycleId,
    techOwnerKey,
    liveTech,
    budgetCompManagerRows.length,
    budgetDistributionRows.length,
    employeeRows.length,
  ]);

  // In a Tech-ED Comp Manager preview, show the explicitly selected manager.
  // Default to the first available manager until the user makes a selection.
  // A real Comp Manager login remains restricted to its server-authorized row.
  useEffect(() => {
    if (!isCompManagerPreview || !cmNodes.length) return;
    const selectionExists = cmNodes.some((node) =>
      managerIdentityMatches(node.name, selectedCompManager),
    );
    if (!selectionExists) setSelectedCompManager(cmNodes[0].name);
  }, [
    isCompManagerPreview,
    cmNodes,
    selectedCompManager,
    setSelectedCompManager,
  ]);

  const selectedManagerNode = isCompManagerView
    ? isCompManagerPreview
      ? cmNodes.find((node) =>
          managerIdentityMatches(node.name, selectedCompManager),
        ) ||
        cmNodes[0] ||
        null
      : cmNodes[0] || null
    : null;
  // Use the same selected allocation row/value as Dashboard, Appraisal Sheet,
  // and Detail Screen so the Tech-Ed allocation cannot drift across screens.
  // A budget row can exist before HR applies a percentage. Do not present
  // that placeholder as an allocated/original budget until it has a real amount.
  const hasLiveAllocation = isCompManagerView
    ? Boolean(activeCycleId && selectedManagerNode?.liveId)
    : Boolean(
        activeCycleId &&
        liveTech &&
        (isExceptionalBudgetCycle ||
          liveTech.percentage_is_set === true ||
          (liveTech.percentage !== null &&
            liveTech.percentage !== undefined &&
            String(liveTech.percentage).trim() !== "")),
      );
  // The resolved Budget_Distribution row is the authoritative Tech-Ed
  // allocation. Read its normalized amounts directly instead of the
  // role-derived aggregate, which can be scoped differently for Exceptional
  // fixed-amount cycles and duplicate employee identities.
  const myOriginal = hasLiveAllocation
    ? isCompManagerView
      ? num(selectedManagerNode?.original)
      : num(liveTech.calculated_budget ?? liveTech.budget_amount)
    : null;
  const myUpdated = hasLiveAllocation
    ? isCompManagerView
      ? num(selectedManagerNode?.updated)
      : num(liveTech.applied_budget ?? liveTech.updated_budget)
    : null;

  return {
    applies,
    // What the Budget Distribution screen shows as "Updated Budget".
    // 0 when this login has no saved allocation for the active cycle.
    updatedBudget: applies && hasLiveAllocation ? myUpdated : 0,
    // True until the cycle and budget data needed to resolve it have loaded.
    pending: applies && (cycleLoading || Boolean(budgetLoading)),
    error: budgetError,
    user,
    myName,
    isCompManagerView,
    isCompManagerPreview,
    isCompManagerLogin,
    selectedCompManager,
    setSelectedCompManager,
    cycleRows,
    activeCycleId,
    cycleLoading,
    liveTech,
    loginTechOwner,
    techOwnerKey,
    activeCycle,
    liveComps,
    liveMaster,
    log,
    cmNodes,
    selectedManagerNode,
    hasLiveAllocation,
    myOriginal,
    myUpdated,
  };
}
