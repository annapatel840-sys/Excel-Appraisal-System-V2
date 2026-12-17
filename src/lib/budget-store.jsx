import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useCatalystUser } from "@/lib/catalyst-auth";
import { useAccess } from "@/lib/access-store";
import { useAppraisal } from "@/lib/appraisal-store";
import {
  useViewAs,
  useSelectedCompManager,
  managerIdentityMatches,
  currentUserMatchesManager,
} from "@/lib/view-as-store";
import { catalystFetch, catalystFunctionUrl, onCatalystWrite } from "@/lib/catalyst-api";
import {
  appraisalRosterSettled,
  fetchAppraisalRoster,
} from "@/lib/employee-roster";
import {
  filterByLocation,
  isAllLocations,
  locationOfRow,
  useSelectedLocation,
} from "@/lib/location-store";
import { useSelectedCycleType } from "@/lib/cycle-type-store";
import {
  auditOwnerKey,
  auditUserKey,
  recordBudgetChange,
  syncBudgetSnapshots,
  useBudgetAuditLog,
} from "@/lib/budget-audit-local";

const BudgetContext = createContext(null);
// v2: drops browser copies saved before deleted Comp Managers were filtered out.
const BUDGET_CACHE_PREFIX = "appraisal.budget.snapshot.v2:";

function readBudgetSnapshot(scope) {
  try {
    if (typeof window === "undefined" || !scope) return null;
    const raw = window.localStorage.getItem(
      BUDGET_CACHE_PREFIX + encodeURIComponent(scope),
    );
    if (!raw) return null;
    const cached = JSON.parse(raw);
    return cached && cached.success ? cached : null;
  } catch (_) {
    return null;
  }
}

function saveBudgetSnapshot(scope, payload) {
  try {
    if (typeof window === "undefined" || !scope || !payload?.success) return;
    window.localStorage.setItem(
      BUDGET_CACHE_PREFIX + encodeURIComponent(scope),
      JSON.stringify(payload),
    );
  } catch (error) {
    console.warn("Could not cache Budget Master data:", error);
  }
}

// Budget utilisation, Org / Tech-ED budget base and Updated Budget are worked
// out by budgetmasterapi from the current Appraisal Sheet on every read. Any
// save (a Hike / PB / RB edit, an employee added to or made Eligible on the
// sheet, a generate ...) makes the loaded copy out of date. Budget screens
// read it again when they open on a different screen from the one where the
// save happened. A screen is the page plus its ?tab= (Eligibility List,
// Budget Master and Budget Distribution can all be tabs of /employee-master).
let budgetDataStale = false;
let budgetWriteScreen = "";
const currentScreen = () => {
  if (typeof window === "undefined") return "";
  const path = String(window.location?.pathname || "");
  const tab = new URLSearchParams(window.location?.search || "").get("tab") || "";
  return tab ? path + "?tab=" + tab : path;
};
if (typeof window !== "undefined") {
  onCatalystWrite(() => {
    budgetDataStale = true;
    budgetWriteScreen = currentScreen();
  });
}

function invalidateBudgetSnapshot(scope) {
  try {
    if (typeof window !== "undefined" && scope) {
      window.localStorage.removeItem(
        BUDGET_CACHE_PREFIX + encodeURIComponent(scope),
      );
    }
  } catch (_) {
    /* local cache is optional */
  }
}

function number(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined || value === "") return 0;
  const text = String(value)
    .trim()
    .replace(/[₹,\s]/g, "")
    .replace(/^(?:INR|Rs\.?)/i, "");
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}

function normalizeRow(row) {
  const calculated = number(row.calculated_budget);
  const applied = number(row.applied_budget);
  // A zero in one alias must not mask a populated utilization field.
  const utilized =
    number(row.budget_utilized) ||
    number(row.total_utilization) ||
    number(row.utilized_amount) ||
    number(row.utilized);
  return {
    ...row,
    id: String(row.id || ""),
    appraisal_cycle_id: String(row.appraisal_cycle_id || ""),
    tech_ed_id: String(row.tech_ed_id || row.appraiser_tech_ed_id || ""),
    budget_percentage: number(row.budget_percentage ?? row.percentage),
    budget_amount: calculated,
    additional_budget: 0,
    budget_utilized: utilized,
    budget_remaining: applied - utilized,
    status: "Active",
    updated_budget: applied,
    calculated_budget: calculated,
    applied_budget: applied,
    total_utilization:
      number(row.total_utilization) ||
      number(row.budget_utilized) ||
      number(row.utilized_amount) ||
      number(row.utilized),
    utilization_percentage: applied > 0 ? (utilized / applied) * 100 : 0,
  };
}

// Lowercase and collapse whitespace so "EMP001 -  Jane  Doe" == "emp001 - jane doe".
function normalizeOwner(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// The login's own Tech-ED directory entry. Location copies of one person
// (EMP002 and TST002 "Ashok Kumar") share a name and email, so match the
// employee ID first, then a unique email, and only then the old loose match.
export function techEdOwnerForLogin(techEdOwners, user, looseMatch) {
  const owners = Array.isArray(techEdOwners) ? techEdOwners : [];
  const ids = [user?.empId, user?.emp_id, user?.employeeId, user?.employee_id]
    .map(normalizeOwner)
    .filter(Boolean);
  if (ids.length) {
    const byId = owners.find((item) =>
      [item?.employee_id, item?.row_id, item?.ROWID]
        .map(normalizeOwner)
        .some((alias) => alias && ids.includes(alias)),
    );
    if (byId) return byId;
  }
  const email = normalizeOwner(user?.email || user?.email_id);
  if (email) {
    const byEmail = owners.filter(
      (item) => normalizeOwner(item?.email || item?.email_id) === email,
    );
    if (byEmail.length === 1) return byEmail[0];
  }
  return looseMatch ? owners.find(looseMatch) || null : null;
}

// Exact ownership match on the Tech-ED value, which is either a plain id/name/email
// or "EMPxxxx - Name". Empty owners or identities never match.
function ownerMatches(owner, identities) {
  const normalized = normalizeOwner(owner);
  if (!normalized) return false;
  const parts = normalized.match(/^(\S+)\s*-\s*(.+)$/);
  const candidates = parts ? [normalized, parts[1], parts[2]] : [normalized];
  return identities.some(
    (identity) => identity && candidates.includes(identity),
  );
}

// Budget Distribution is also used by Tech-Ed accounts, which are not
// authorized for the Employee Master screen, so the roster is the Appraisal
// view (the signed-in user's normal appraisal scope). The request is shared
// with the Appraisal Sheet store when both load at the same time.
async function fetchAllEligibleEmployees(cacheScope, location, cycleType) {
  const roster = await fetchAppraisalRoster({ cacheScope, location, cycleType });
  return roster.employees;
}

export function BudgetProvider({ children }) {
  const authenticatedUser = useCatalystUser();
  const access = useAccess();
  const { effectiveId, actualId } = useViewAs();
  const isCompManagerPreview =
    effectiveId === "compmanager" && actualId === "teched";
  const { selectedCompManager } = useSelectedCompManager();
  const currentUser = useMemo(
    () => ({
      name:
        (authenticatedUser && authenticatedUser.name) ||
        (authenticatedUser && authenticatedUser.email) ||
        "Unknown user",
      email: (authenticatedUser && authenticatedUser.email) || "",
      role: (authenticatedUser && authenticatedUser.role) || "",
      // Employee ID tells apart location copies that share a name and email.
      empId:
        (authenticatedUser &&
          (authenticatedUser.empId ||
            authenticatedUser.emp_id ||
            authenticatedUser.employee_id)) ||
        "",
    }),
    [authenticatedUser],
  );

  // Do not read or write a shared "anonymous" budget snapshot while Catalyst
  // authentication is still resolving. Each signed-in account gets its own cache.
  const budgetCacheScope = String(
    authenticatedUser?.email ||
      authenticatedUser?.id ||
      authenticatedUser?.user_id ||
      "",
  )
    .trim()
    .toLowerCase();
  const [selectedLocation] = useSelectedLocation();
  const [selectedCycleType] = useSelectedCycleType();
  // Location HR always loads the assigned location, even if the shared header
  // still displays All Locations. Global HR continues using the header choice.
  const isLocationHr =
    access.role === "locationHr" ||
    String(authenticatedUser?.role || authenticatedUser?.role_details?.role_name || "")
      .trim().toLowerCase().replace(/[^a-z0-9]/g, "") === "locationhr";
  const effectiveBudgetLocation =
    isLocationHr
      ? String(access.scope?.location || access.assignedLocation || "Location HR")
      : String(selectedLocation || "All");
  const budgetSnapshotScope =
    budgetCacheScope +
    "::" +
    effectiveBudgetLocation.trim().toLowerCase() +
    "::" +
    selectedCycleType.toLowerCase();
  const initialBudget = useMemo(
    () => (budgetCacheScope ? readBudgetSnapshot(budgetSnapshotScope) : null),
    [budgetSnapshotScope],
  );
  const initialCycleId = String(
    initialBudget?.display_appraisal_cycle_id ||
      initialBudget?.active_appraisal_cycle_id ||
      "",
  ).trim();
  const initialTechEd = (
    Array.isArray(initialBudget?.techEd)
      ? initialBudget.techEd
      : Array.isArray(initialBudget?.data)
        ? initialBudget.data
        : []
  )
    .map(normalizeRow)
    .filter(
      (row) =>
        initialCycleId &&
        String(row.appraisal_cycle_id || "").trim() === initialCycleId,
    );
  const initialMaster = (
    Array.isArray(initialBudget?.master) ? initialBudget.master : []
  )
    .map(normalizeRow)
    .filter(
      (row) =>
        initialCycleId &&
        String(row.appraisal_cycle_id || "").trim() === initialCycleId,
    );
  const initialComp = (
    Array.isArray(initialBudget?.compManager) ? initialBudget.compManager : []
  )
    .map((row) => ({
      ...row,
      id: String(row.id || ""),
      appraisal_cycle_id: String(row.appraisal_cycle_id || ""),
      budget_distribution_id: String(row.budget_distribution_id || ""),
      comp_manager: String(row.comp_manager || ""),
      percentage: number(row.percentage),
      calculated_budget: number(row.calculated_budget),
      total_utilization: number(row.total_utilization),
      applied_budget: number(row.applied_budget),
      utilization_percentage:
        number(row.applied_budget) > 0
          ? (number(row.total_utilization) / number(row.applied_budget)) * 100
          : 0,
    }))
    .filter((row) => {
      if (!initialCycleId) return false;
      const childCycle = String(row.appraisal_cycle_id || "").trim();
      const parent = initialTechEd.find(
        (item) =>
          String(item.id || "") === String(row.budget_distribution_id || ""),
      );
      // The parent Tech-Ed allocation is the authoritative cycle relationship.
      // Legacy child rows can store the cycle name (or an older cycle reference)
      // while their budget_distribution_id correctly links to this active parent.
      return (
        childCycle === initialCycleId ||
        String(parent?.appraisal_cycle_id || "").trim() === initialCycleId
      );
    });

  const roleText = String(access.role || currentUser.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  // Location HR receives the Global HR budget view over its assigned-location
  // dataset; budgetmasterapi remains responsible for enforcing that scope.
  const isHR =
    roleText === "hr" ||
    roleText === "globalhr" ||
    roleText === "locationhr" ||
    roleText === "humanresources" ||
    roleText === "hroperation";
  const isCompManagerLogin =
    actualId === "compmanager" ||
    roleText === "compmgr" ||
    roleText === "compmanager";
  const [budgetRows, setBudgetRows] = useState(initialTechEd);
  const [budgetMasterRows, setBudgetMasterRows] = useState(initialMaster);
  const [activeBudgetCycleId, setActiveBudgetCycleId] =
    useState(initialCycleId);
  const [budgetDistributionRows, setBudgetDistributionRows] =
    useState(initialTechEd);
  const [budgetCompManagerRows, setBudgetCompManagerRows] =
    useState(initialComp);
  const [
    budgetCompManagerTransferOptions,
    setBudgetCompManagerTransferOptions,
  ] = useState(
    Array.isArray(initialBudget?.compManagerTransferOptions)
      ? initialBudget.compManagerTransferOptions
      : [],
  );
  const [employeeRows, setEmployeeRows] = useState(
    Array.isArray(initialBudget?.employeeRoster)
      ? initialBudget.employeeRoster
      : [],
  );
  const [techEdOwners, setTechEdOwners] = useState(
    Array.isArray(initialBudget?.techEdOwners)
      ? initialBudget.techEdOwners
      : [],
  );
  // Why the budget base may be 0 (from budgetmasterapi), shown to HR.
  const [budgetWarning, setBudgetWarning] = useState("");
  // Reuse the last successful budget response immediately while refreshing it in the background.
  const [loading, setLoading] = useState(() => !initialBudget);
  const [error, setError] = useState("");
  const loadGenerationRef = useRef(0);
  const previousBudgetScopeRef = useRef(budgetSnapshotScope);

  // Hydrate only the selected account/location. Clearing a missing snapshot
  // also prevents the previous location's rows flashing or surviving a switch.
  useLayoutEffect(() => {
    if (previousBudgetScopeRef.current !== budgetSnapshotScope) {
      loadGenerationRef.current += 1;
      previousBudgetScopeRef.current = budgetSnapshotScope;
    }
    if (!budgetCacheScope || !initialBudget) {
      setActiveBudgetCycleId("");
      setBudgetRows([]);
      setBudgetMasterRows([]);
      setBudgetDistributionRows([]);
      setBudgetCompManagerRows([]);
      setBudgetCompManagerTransferOptions([]);
      setEmployeeRows([]);
      setTechEdOwners([]);
      setBudgetWarning("");
      setError("");
      setLoading(true);
      return;
    }
    const cycleId = String(
      initialBudget.display_appraisal_cycle_id ||
        initialBudget.active_appraisal_cycle_id ||
        "",
    ).trim();
    const techEd = (
      Array.isArray(initialBudget.techEd)
        ? initialBudget.techEd
        : Array.isArray(initialBudget.data)
          ? initialBudget.data
          : []
    )
      .map(normalizeRow)
      .filter(
        (row) =>
          cycleId && String(row.appraisal_cycle_id || "").trim() === cycleId,
      );
    const master = (
      Array.isArray(initialBudget.master) ? initialBudget.master : []
    )
      .map(normalizeRow)
      .filter(
        (row) =>
          cycleId && String(row.appraisal_cycle_id || "").trim() === cycleId,
      );
    const comp = (
      Array.isArray(initialBudget.compManager) ? initialBudget.compManager : []
    )
      .map((row) => ({
        ...row,
        id: String(row.id || ""),
        appraisal_cycle_id: String(row.appraisal_cycle_id || ""),
        budget_distribution_id: String(row.budget_distribution_id || ""),
        comp_manager: String(row.comp_manager || ""),
        percentage: number(row.percentage),
        calculated_budget: number(row.calculated_budget),
        total_utilization: number(row.total_utilization),
        applied_budget: number(row.applied_budget),
        utilization_percentage:
          number(row.applied_budget) > 0
            ? (number(row.total_utilization) / number(row.applied_budget)) * 100
            : 0,
      }))
      .filter((row) => {
        if (!cycleId) return false;
        const childCycle = String(row.appraisal_cycle_id || "").trim();
        const parent = techEd.find(
          (item) =>
            String(item.id || "") === String(row.budget_distribution_id || ""),
        );
        // Resolve legacy child-cycle values through the linked Tech-Ed parent.
        return (
          childCycle === cycleId ||
          String(parent?.appraisal_cycle_id || "").trim() === cycleId
        );
      });
    setActiveBudgetCycleId(cycleId);
    setBudgetRows(techEd);
    setBudgetMasterRows(master);
    setBudgetDistributionRows(techEd);
    setBudgetCompManagerRows(comp);
    setBudgetCompManagerTransferOptions(
      (Array.isArray(initialBudget.compManagerTransferOptions)
        ? initialBudget.compManagerTransferOptions
        : []
      )
        .map((row) => ({
          ...row,
          id: String(row.id || ""),
          appraisal_cycle_id: String(row.appraisal_cycle_id || ""),
          budget_distribution_id: String(row.budget_distribution_id || ""),
          comp_manager: String(row.comp_manager || ""),
          percentage: number(row.percentage),
          calculated_budget: number(row.calculated_budget),
          total_utilization: number(row.total_utilization),
          applied_budget: number(row.applied_budget),
        }))
        .filter(
          (row) =>
            !cycleId ||
            !row.appraisal_cycle_id ||
            row.appraisal_cycle_id === cycleId ||
            techEd.some(
              (parent) =>
                String(parent.id) === String(row.budget_distribution_id),
            ),
        ),
    );
    setEmployeeRows(
      Array.isArray(initialBudget.employeeRoster)
        ? initialBudget.employeeRoster
        : [],
    );
    setTechEdOwners(
      Array.isArray(initialBudget.techEdOwners)
        ? initialBudget.techEdOwners
        : [],
    );
    setLoading(false);
  }, [budgetCacheScope, budgetSnapshotScope, initialBudget]);

  const runLoad = useCallback(
    async (generation) => {
      // Saves made after this point mark the data stale again.
      budgetDataStale = false;
      const isCurrentLoad = () => loadGenerationRef.current === generation;
      if (isCurrentLoad()) {
        setLoading(!initialBudget);
        setError("");
      }
      try {
        // Do not gate budget refresh on the appraisal roster. The Appraisal
        // provider loads/caches the roster independently; waiting here delays
        // first paint on both Sheet and Detailed Screen and couples two requests.
        const requestLocation = effectiveBudgetLocation;
        const budgetUrl = new URL(catalystFunctionUrl("budgetmasterapi"));
        budgetUrl.searchParams.set("_ts", String(Date.now()));
        budgetUrl.searchParams.set("location", requestLocation);
        // Budget of the cycle of this type (Annual, Exceptional ...) in that location.
        budgetUrl.searchParams.set("cycleType", selectedCycleType);
        // Ask budgetmasterapi to gzip the ~2.6 MB response (employee roster).
        budgetUrl.searchParams.set("gz", "1");
        // Start both independent requests immediately, but do not make the
        // Budget cards wait for the employee roster request to finish.
        const requestUser = String(
          authenticatedUser?.email ||
            authenticatedUser?.id ||
            authenticatedUser?.user_id ||
            "anonymous",
        )
          .trim()
          .toLowerCase();
        const employeeResultPromise = fetchAllEligibleEmployees(
          requestUser,
          requestLocation,
          selectedCycleType,
        ).then(
          (employees) => ({ employees }),
          (employeeError) => ({ employees: [], employeeError }),
        );
        const budgetResponse = await catalystFetch(budgetUrl.toString(), {
          cache: "no-store",
          headers: {
            Accept: "application/json",
            "Cache-Control": "no-cache",
            Pragma: "no-cache",
          },
        });

        let budgetJson = {};
        try {
          budgetJson = await budgetResponse.json();
        } catch (_) {
          budgetJson = {};
        }
        if (!budgetResponse.ok) {
          const statusText =
            budgetResponse.status === 404
              ? "Budget Master API is not deployed in the current Catalyst environment."
              : (budgetJson && budgetJson.message) ||
                `Failed to load Budget Master (${budgetResponse.status}).`;
          throw new Error(statusText);
        }

        saveBudgetSnapshot(budgetSnapshotScope, budgetJson);
        if (!isCurrentLoad()) return;
        const techEdRows = Array.isArray(budgetJson && budgetJson.techEd)
          ? budgetJson.techEd
          : Array.isArray(budgetJson && budgetJson.data)
            ? budgetJson.data
            : [];
        const apiTechEdOwners = Array.isArray(
          budgetJson && budgetJson.techEdOwners,
        )
          ? budgetJson.techEdOwners
          : [];
        const masterRows = Array.isArray(budgetJson && budgetJson.master)
          ? budgetJson.master
          : [];
        const compRows = Array.isArray(budgetJson && budgetJson.compManager)
          ? budgetJson.compManager
          : [];
        const activeCycleId = String(
          budgetJson?.display_appraisal_cycle_id ||
            budgetJson?.active_appraisal_cycle_id ||
            "",
        ).trim();
        setActiveBudgetCycleId(activeCycleId);
        const normalizedTechEd = techEdRows
          .map(normalizeRow)
          .filter(
            (row) =>
              Boolean(activeCycleId) &&
              String(row.appraisal_cycle_id || "").trim() === activeCycleId,
          );
        const normalizedMaster = masterRows
          .map(normalizeRow)
          .filter(
            (row) =>
              Boolean(activeCycleId) &&
              String(row.appraisal_cycle_id || "").trim() === activeCycleId,
          );
        const normalizedComp = compRows
          .map((row) => ({
            ...row,
            id: String(row.id || ""),
            appraisal_cycle_id: String(row.appraisal_cycle_id || ""),
            budget_distribution_id: String(row.budget_distribution_id || ""),
            comp_manager: String(row.comp_manager || ""),
            percentage: number(row.percentage),
            calculated_budget: number(row.calculated_budget),
            total_utilization: number(row.total_utilization),
            applied_budget: number(row.applied_budget),
            utilization_percentage:
              number(row.applied_budget) > 0
                ? (number(row.total_utilization) / number(row.applied_budget)) *
                  100
                : 0,
          }))
          .filter((row) => {
            if (!activeCycleId) return false;
            const childCycle = String(row.appraisal_cycle_id || "").trim();
            const parent = normalizedTechEd.find(
              (item) =>
                String(item.id || "") ===
                String(row.budget_distribution_id || ""),
            );
            // Keep a child when its parent belongs to this active cycle, even if
            // the legacy child cycle value is a name or stale reference.
            return (
              childCycle === activeCycleId ||
              String(parent?.appraisal_cycle_id || "").trim() === activeCycleId
            );
          });
        // Keep the existing budgetRows API shape for current screens, while
        // exposing the three relational levels to every budget consumer.
        setBudgetRows(normalizedTechEd);
        setBudgetMasterRows(normalizedMaster);
        setBudgetDistributionRows(normalizedTechEd);
        setBudgetCompManagerRows(normalizedComp);
        setBudgetCompManagerTransferOptions(
          (Array.isArray(budgetJson && budgetJson.compManagerTransferOptions)
            ? budgetJson.compManagerTransferOptions
            : []
          )
            .map((row) => ({
              ...row,
              id: String(row.id || ""),
              appraisal_cycle_id: String(row.appraisal_cycle_id || ""),
              budget_distribution_id: String(row.budget_distribution_id || ""),
              comp_manager: String(row.comp_manager || ""),
              percentage: number(row.percentage),
              calculated_budget: number(row.calculated_budget),
              total_utilization: number(row.total_utilization),
              applied_budget: number(row.applied_budget),
            }))
            .filter(
              (row) =>
                !activeCycleId ||
                !row.appraisal_cycle_id ||
                row.appraisal_cycle_id === activeCycleId ||
                normalizedTechEd.some(
                  (parent) =>
                    String(parent.id) === String(row.budget_distribution_id),
                ),
            ),
        );

        // The budget response is complete. Release the Budget loading state now;
        // employee enrichment below must not hold up Budget Allocated.
        setLoading(false);

        const rosterEmployees =
          activeCycleId &&
          Array.isArray(budgetJson && budgetJson.employeeRoster)
            ? budgetJson.employeeRoster
            : [];

        // Budget Master already returns its authoritative cycle-scoped roster.
        // Publish it now so role matching and Budget Allocated do not wait for
        // the slower supplementary employeesapi request.
        setEmployeeRows(rosterEmployees);
        setTechEdOwners(apiTechEdOwners);

        // The full employeesapi roster is supplementary. It was started above
        // in parallel, and is awaited only after the budget data is available.
        const employeeResult = await employeeResultPromise;
        if (!isCurrentLoad()) return;
        const apiEmployees =
          activeCycleId && Array.isArray(employeeResult.employees)
            ? employeeResult.employees
            : [];
        // Merge rather than choose one source: employeesapi supplies the full
        // employee detail where permitted, while Budget Master API guarantees
        // the appraisal/master Tech-ED assignment is present.
        const employeeById = new Map();
        apiEmployees.forEach((employee) => {
          const id = String(employee.emp_id || employee.employee_id || "")
            .trim()
            .toLowerCase();
          if (id) employeeById.set(id, employee);
        });
        rosterEmployees.forEach((employee) => {
          const id = String(employee.emp_id || employee.employee_id || "")
            .trim()
            .toLowerCase();
          if (!id) return;
          const previous = employeeById.get(id) || {};
          employeeById.set(id, {
            ...previous,
            ...employee,
            in_appraisal_sheet: true,
            // Preserve the resolved Appraisal Sheet assignment separately;
            // the raw lookup FK may be a numeric Employee_Master ROWID.
            appraiser_tech_ed_row_id: String(
              employee.appraiser_tech_ed_row_id ||
                previous.appraiser_tech_ed_row_id ||
                "",
            ),
            appraiser_tech_ed_appraisal_sheet: String(
              employee.appraiser_tech_ed_appraisal_sheet ||
                previous.appraiser_tech_ed_appraisal_sheet ||
                "",
            ),
            appraiser_tech_ed: String(
              employee.appraiser_tech_ed_appraisal_sheet ||
                employee.appraiser_tech_ed ||
                previous.appraiser_tech_ed_appraisal_sheet ||
                previous.appraiser_tech_ed ||
                previous.appraiser_tech_ed_id ||
                "",
            ),
          });
        });
        const mergedEmployees = Array.from(employeeById.values());
        setEmployeeRows(mergedEmployees);

        // Tech-ED owners: the API list first, then any extra assignment found in
        // the merged employees, so no Tech-ED from the Appraisal Sheet is missed.
        const ownerByKey = new Map();
        apiTechEdOwners.forEach((item) => {
          const assignment = String((item && item.assignment) || "").trim();
          if (assignment) {
            ownerByKey.set(normalizeOwner(assignment), {
              ...item,
              assignment,
              row_id: String(item.row_id || item.ROWID || ""),
              employee_id: String(item.employee_id || item.emp_id || ""),
              name: String(item.name || ""),
            });
          }
        });
        mergedEmployees.forEach((employee) => {
          const assignment = String(
            employee.appraiser_tech_ed ||
              employee.appraiser_tech_ed_id ||
              employee.tech_ed ||
              employee.tech_ed_id ||
              "",
          ).trim();
          const key = normalizeOwner(assignment);
          if (key && !ownerByKey.has(key)) ownerByKey.set(key, { assignment });
        });
        setTechEdOwners(Array.from(ownerByKey.values()));
        setBudgetWarning(
          String(
            (budgetJson &&
              budgetJson.diagnostics &&
              budgetJson.diagnostics.warning) ||
              "",
          ),
        );

        // Show the first problem found so a failed roster read is visible on the page.
        if (budgetJson && budgetJson.rosterError) {
          console.error("Budget Master roster error:", budgetJson.rosterError);
          setError(
            "Appraisal Sheet roster could not be read: " +
              budgetJson.rosterError,
          );
        } else if (employeeResult.employeeError) {
          // Budget Master API already returns its cycle-scoped employeeRoster.
          // employeesapi is an auxiliary detail source; its failure must not mark
          // an otherwise authoritative budget total as failed or trigger a demo value.
          console.warn(
            "Supplementary employee details could not be loaded; using Budget Master roster:",
            employeeResult.employeeError,
          );
        }
      } catch (e) {
        if (!isCurrentLoad()) return;
        console.error("Failed to load Budget Master:", e);
        // Keep a previously cached, usable snapshot on screen if refresh fails.
        if (!initialBudget) {
          setBudgetRows([]);
          setBudgetMasterRows([]);
          setActiveBudgetCycleId("");
          setBudgetDistributionRows([]);
          setBudgetCompManagerRows([]);
          setEmployeeRows([]);
          setTechEdOwners([]);
        }
        setError((e && e.message) || "Failed to load Budget Master.");
      } finally {
        if (isCurrentLoad()) setLoading(false);
      }
    },
    [
      authenticatedUser?.email,
      authenticatedUser?.id,
      authenticatedUser?.user_id,
      budgetCacheScope,
      budgetSnapshotScope,
      initialBudget,
      effectiveBudgetLocation,
      selectedCycleType,
    ],
  );

  // Deduplicate only within the same account/location. A location change
  // starts a fresh request, and the generation guard prevents an older result
  // from overwriting the newly selected location.
  const loadRef = useRef({ scope: "", promise: null });
  const load = useCallback(() => {
    if (
      loadRef.current?.scope === budgetSnapshotScope &&
      loadRef.current.generation === loadGenerationRef.current &&
      loadRef.current.promise
    ) {
      return loadRef.current.promise;
    }

    const generation = ++loadGenerationRef.current;
    const promise = runLoad(generation).finally(() => {
      if (loadRef.current?.promise === promise) {
        loadRef.current = { scope: "", promise: null };
      }
    });
    loadRef.current = { scope: budgetSnapshotScope, generation, promise };
    return promise;
  }, [budgetSnapshotScope, runLoad]);

  // All callers use the same in-flight load. A new load starts only after
  // the current one has finished (or when a later refresh is requested).
  const reloadShared = useCallback(() => load(), [load]);

  // Called when a budget screen opens: read again if something was saved since
  // the last load on another screen (an eligibility change, Generate Appraisal
  // Sheet, a sheet edit ...). Panels opening on the screen where the save was
  // made do not re-read the budget after each edit.
  const refreshIfStale = useCallback(() => {
    if (!dataWantedRef.current || !budgetDataStale) return;
    if (currentScreen() === budgetWriteScreen) return;
    invalidateBudgetSnapshot(budgetSnapshotScope);
    load();
  }, [budgetSnapshotScope, load]);

  // The provider wraps every screen, but only screens that use budget data
  // (useBudget) need it. Nothing loads until the first such screen mounts.
  const [dataWanted, setDataWanted] = useState(false);
  const dataWantedRef = useRef(false);
  const requestData = useCallback(() => {
    if (dataWantedRef.current) return;
    dataWantedRef.current = true;
    setDataWanted(true);
  }, []);

  useEffect(() => {
    // Budget screens also request a refresh when they mount. Route the
    // provider's first-use load through the same in-flight deduper so the
    // screen effect and provider effect cannot launch two full budget +
    // employee-roster requests at the same time.
    if (dataWanted) reloadShared();
  }, [reloadShared, dataWanted]);

  useEffect(() => {
    // Before any screen has asked for budget data there is nothing to
    // refresh; the first load reads current data anyway.
    const refreshBudget = () => {
      invalidateBudgetSnapshot(budgetSnapshotScope);
      if (dataWantedRef.current) load();
    };
    const refreshForCycleChange = () => {
      if (!dataWantedRef.current) return;
      // Clear the previous cycle synchronously so stale amounts cannot remain
      // visible while the new active-cycle response is loading.
      setActiveBudgetCycleId("");
      setBudgetRows([]);
      setBudgetMasterRows([]);
      setBudgetDistributionRows([]);
      setBudgetCompManagerRows([]);
      setEmployeeRows([]);
      setTechEdOwners([]);
      setBudgetWarning("");
      refreshBudget();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("appraisal:payroll-data-updated", refreshBudget);
      window.addEventListener("appraisal:budget-data-updated", refreshBudget);
      window.addEventListener(
        "appraisal:employee-master-updated",
        refreshBudget,
      );
      window.addEventListener("appraisal:eligibility-reset", refreshBudget);
      window.addEventListener("appraisal:cycle-updated", refreshForCycleChange);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener(
          "appraisal:payroll-data-updated",
          refreshBudget,
        );
        window.removeEventListener(
          "appraisal:budget-data-updated",
          refreshBudget,
        );
        window.removeEventListener(
          "appraisal:employee-master-updated",
          refreshBudget,
        );
        window.removeEventListener(
          "appraisal:eligibility-reset",
          refreshBudget,
        );
        window.removeEventListener(
          "appraisal:cycle-updated",
          refreshForCycleChange,
        );
      }
    };
  }, [budgetSnapshotScope, load]);

  // employeeRows stays complete (it identifies the signed-in Tech-ED / Comp
  // Manager and their hierarchy). locationEmployeeRows is the same roster
  // narrowed to the selected location, for team counts and team lists.

  // budgetmasterapi rows (fresh or from the per-location browser snapshot)
  // carry no location field, but they are already scoped to the selected
  // location's cycle. Keep them; filter only rows that name a location.
  // The Appraisal Sheet the login is looking at is the source of truth for "who is on
  // the team". The budget roster can miss a person the sheet shows (different id or
  // Tech-ED spelling), which made Team Size 16 where the sheet has 18. Add any such
  // person here, in the roster's own field names, so every count agrees with the sheet.
  let sheetRowsForTeam = [];
  try {
    sheetRowsForTeam = useAppraisal().rows || [];
  } catch (x) {
    sheetRowsForTeam = [];
  }
  // The Appraisal Sheet is the source of truth for who is on a team. The budget roster can
  // (a) miss a person the sheet shows, or (b) list them under another Tech-ED / Comp Manager
  // spelling, so they fall out of the team after the full roster finishes loading (Team Size
  // 18 for a few seconds, then 16). Fix both: sheet values win for every person on the sheet,
  // and anyone missing from the roster is added, using the roster's own field names.
  const sheetById = useMemo(() => {
    const m = new Map();
    sheetRowsForTeam.forEach((r) => {
      const id = String(r.empId || "")
        .trim()
        .toLowerCase();
      if (id) m.set(id, r);
    });
    return m;
  }, [sheetRowsForTeam]);
  const withSheetValues = (e) => {
    const r = sheetById.get(
      String(e.emp_id || e.employee_id || e.empId || "")
        .trim()
        .toLowerCase(),
    );
    if (!r) return e;
    const out = { ...e, in_appraisal_sheet: true };
    if (r.appraiserTechED) {
      out.appraiser_tech_ed = r.appraiserTechED;
      out.appraiser_tech_ed_appraisal_sheet = r.appraiserTechED;
      out.appraiser_tech_ed_row_id = "";
    }
    const cm = r.compManagerDisplay || r.compManager;
    if (cm) {
      out.comp_manager = cm;
      out.comp_manager_display = cm;
      out.delegation_comp_manager = "";
    }
    return out;
  };
  const sheetOnlyRows = useMemo(() => {
    if (!sheetById.size) return [];
    const have = new Set(
      employeeRows
        .map((e) =>
          String(e.emp_id || e.employee_id || e.empId || "")
            .trim()
            .toLowerCase(),
        )
        .filter(Boolean),
    );
    const extra = [];
    sheetById.forEach((r, key) => {
      if (have.has(key)) return;
      const id = String(r.empId || "").trim();
      extra.push({
        emp_id: id,
        employee_id: id,
        empId: id,
        emp_name: r.name,
        name: r.name,
        appraiser_tech_ed: r.appraiserTechED,
        appraiser_tech_ed_appraisal_sheet: r.appraiserTechED,
        comp_manager: r.compManager,
        comp_manager_display: r.compManagerDisplay || r.compManager,
        status: r.status,
        eligible_status: r.eligibility,
        hike_amount: r.hikeAmount,
        allocated_pb_amount: r.allocatedPBAmount,
        new_rb: r.newRB,
        in_appraisal_sheet: true,
      });
    });
    return extra;
  }, [employeeRows, sheetById]);
  const employeeRowsWithSheet = useMemo(
    () =>
      sheetById.size
        ? [...employeeRows.map(withSheetValues), ...sheetOnlyRows]
        : employeeRows,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employeeRows, sheetOnlyRows, sheetById],
  );
  const locationEmployeeRows = useMemo(() => {
    if (isAllLocations(effectiveBudgetLocation)) return employeeRowsWithSheet;
    const withLocation = employeeRows.filter((row) => locationOfRow(row));
    const matched = new Set(filterByLocation(withLocation, effectiveBudgetLocation));
    const base = employeeRows
      .filter((row) => !locationOfRow(row) || matched.has(row))
      .map(withSheetValues);
    return sheetOnlyRows.length ? [...base, ...sheetOnlyRows] : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    employeeRows,
    employeeRowsWithSheet,
    sheetOnlyRows,
    sheetById,
    effectiveBudgetLocation,
  ]);

  const rows = useMemo(
    () =>
      budgetRows.filter(
        (row) => !row.status || row.status.toLowerCase() === "active",
      ),
    [budgetRows],
  );

  const employeeCounts = useMemo(() => {
    const getOwner = (employee) =>
      normalizeOwner(
        employee.appraiser_tech_ed ||
          employee.tech_ed_id ||
          employee.tech_ed ||
          employee.appraiserTechEd ||
          employee.appraiser ||
          "",
      );

    return rows.reduce((map, row) => {
      const owner = normalizeOwner(row.tech_ed_id);
      const matched = owner
        ? locationEmployeeRows.filter(
            (employee) => getOwner(employee) === owner,
          )
        : [];
      map[row.tech_ed_id] = matched.length;
      return map;
    }, {});
  }, [rows, locationEmployeeRows]);

  const totals = useMemo(() => {
    const detectedIdentities = [currentUser.name, currentUser.email]
      .map(normalizeOwner)
      .filter(Boolean);
    const detectedDirectoryOwner = techEdOwnerForLogin(techEdOwners, currentUser, (item) =>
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
        .some((alias) => ownerMatches(alias, detectedIdentities)),
    );
    const detectedLoginEmployee = employeeRows.find((employee) =>
      [
        employee?.row_id,
        employee?.ROWID,
        employee?.ROW_ID,
        employee?.id,
        employee?.emp_id,
        employee?.employee_id,
        employee?.employeeId,
        employee?.emp_name,
        employee?.employee_name,
        employee?.name,
        employee?.email,
        employee?.email_id,
        employee?.emailId,
      ]
        .filter(Boolean)
        .some((alias) => detectedIdentities.includes(normalizeOwner(alias))),
    );
    const detectedOwnerAliases = [
      ...detectedIdentities,
      detectedDirectoryOwner?.employee_id,
      detectedDirectoryOwner?.row_id,
      detectedDirectoryOwner?.ROWID,
      detectedDirectoryOwner?.assignment,
      detectedDirectoryOwner?.name,
      detectedDirectoryOwner?.email,
      detectedLoginEmployee?.row_id,
      detectedLoginEmployee?.ROWID,
      detectedLoginEmployee?.emp_id,
      detectedLoginEmployee?.employee_id,
      detectedLoginEmployee?.employeeId,
      detectedLoginEmployee?.name,
      detectedLoginEmployee?.emp_name,
      detectedLoginEmployee?.employee_name,
    ]
      .map(normalizeOwner)
      .filter(Boolean);
    const hasTechEdAllocationForLogin = budgetDistributionRows.some((row) => {
      const raw =
        row.appraiser_tech_ed_id ||
        row.tech_ed_id ||
        row.tech_ed ||
        row.appraiser_tech_ed ||
        row.appraiser_tech_ed ||
        "";
      return (
        ownerMatches(raw, detectedOwnerAliases) ||
        detectedOwnerAliases.includes(normalizeOwner(raw))
      );
    });
    const isTechEdBudgetView =
      roleText.includes("teched") || (!isHR && hasTechEdAllocationForLogin);

    if (isCompManagerPreview || isCompManagerLogin) {
      const matchesCurrentManager = (raw) => {
        if (
          isCompManagerPreview &&
          selectedCompManager &&
          managerIdentityMatches(raw, selectedCompManager)
        )
          return true;
        if (isCompManagerPreview) return false;
        if (currentUserMatchesManager(raw, authenticatedUser, employeeRows))
          return true;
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
        return currentUserMatchesManager(
          display,
          authenticatedUser,
          employeeRows,
        );
      };
      // Resolve the Comp Manager's parent Tech-Ed from the CURRENT Appraisal
      // Sheet roster. The logged-in manager identity is not the Tech-Ed owner.
      // A manager may have many employees; all must resolve to one parent row
      // for the active cycle before their own allocation can be displayed.
      const managerTeam = employeeRows.filter(
        (employee) =>
          employee.in_appraisal_sheet === true &&
          matchesCurrentManager(
            employee.comp_manager ||
              employee.comp_manager_id ||
              employee.compManager ||
              employee.comp_manager_display ||
              employee.comp_manager_name ||
              "",
          ),
      );
      const techOwnerForEmployee = (employee) => {
        const raw =
          employee.appraiser_tech_ed_appraisal_sheet ||
          employee.appraiser_tech_ed ||
          employee.appraiser_tech_ed_id ||
          employee.appraiser_tech_ed_row_id ||
          employee.appraiser_tech_ed ||
          employee.tech_ed ||
          employee.tech_ed_id ||
          "";
        const fk = normalizeOwner(raw);
        const linked = techEdOwners.find(
          (owner) =>
            normalizeOwner(owner.row_id || owner.ROWID || "") === fk ||
            ownerMatches(owner.assignment || "", [fk]),
        );
        return normalizeOwner(linked?.assignment || raw);
      };
      const assignedTechOwners = Array.from(
        new Set(managerTeam.map(techOwnerForEmployee).filter(Boolean)),
      );
      const parentCandidates = budgetDistributionRows.filter((row) => {
        const raw =
          row.appraiser_tech_ed_id ||
          row.tech_ed_id ||
          row.tech_ed ||
          row.appraiser_tech_ed ||
          row.appraiser_tech_ed ||
          "";
        const rowOwner = normalizeOwner(raw);
        const linked = techEdOwners.find(
          (owner) =>
            normalizeOwner(owner.row_id || owner.ROWID || "") === rowOwner,
        );
        const canonicalOwner = normalizeOwner(linked?.assignment || raw);
        return (
          assignedTechOwners.includes(canonicalOwner) &&
          (!activeBudgetCycleId ||
            String(row.appraisal_cycle_id || "") === activeBudgetCycleId)
        );
      });
      const ownParent =
        parentCandidates.length === 1 ? parentCandidates[0] : null;
      const managerCandidates = budgetCompManagerRows.filter((row) => {
        if (
          !ownParent ||
          String(row.appraisal_cycle_id || "") !== activeBudgetCycleId ||
          String(row.budget_distribution_id || "") !==
            String(ownParent.id || "")
        )
          return false;
        return matchesCurrentManager(row.comp_manager);
      });
      // Prefer the fully resolved parent+manager match above. If the roster
      // assignment fields are incomplete, the saved Comp Manager child row is
      // still authoritative when its manager identity and active-cycle parent
      // both match uniquely. This keeps the same allocation visible across
      // Budget Distribution, Appraisal Sheet, Bulk Edit and Detailed Screen.
      // budgetmasterapi has already authenticated this Comp Manager and
      // filtered Budget_Distribution_Comp to their own child rows. The browser
      // Catalyst profile does not carry Employee_Master.emp_id/ROWID, so a
      // second manager-name check here incorrectly drops the authorized row.
      // Resolve the exact parent through the saved child FK instead.
      const directManagerRows = budgetCompManagerRows.filter((row) => {
        if (String(row.appraisal_cycle_id || "") !== activeBudgetCycleId)
          return false;
        if (isCompManagerPreview) {
          if (
            !selectedCompManager ||
            !managerIdentityMatches(row.comp_manager, selectedCompManager)
          )
            return false;
        } else if (
          !isCompManagerLogin &&
          !matchesCurrentManager(row.comp_manager)
        ) {
          return false;
        }
        return budgetDistributionRows.some(
          (parent) =>
            String(parent.id || "") ===
              String(row.budget_distribution_id || "") &&
            String(parent.appraisal_cycle_id || "") === activeBudgetCycleId,
        );
      });
      const manager =
        managerCandidates.length === 1
          ? managerCandidates[0]
          : directManagerRows.length === 1
            ? directManagerRows[0]
            : null;
      if (manager) {
        const original = number(manager.calculated_budget);
        const updated = number(manager.applied_budget);
        const utilized = number(
          manager.total_utilization ?? manager.budget_utilized,
        );
        return {
          base: original,
          additional: 0,
          updated,
          utilized,
          remaining: updated - utilized,
          hasBudgetMaster: false,
          hasAuthoritativeBudget: true,
          budgetScope: "compmanager",
        };
      }
      return {
        base: 0,
        additional: 0,
        updated: 0,
        utilized: 0,
        remaining: 0,
        hasBudgetMaster: false,
        hasAuthoritativeBudget: true,
        budgetScope: "compmanager",
      };
    }

    // A Tech-Ed login must see their own Budget_Distribution allocation,
    // not the organisation-wide Budget_Master total. Dashboard, Appraisal Sheet,
    // and Detail Screen all consume this shared role-aware total.
    if (isTechEdBudgetView) {
      const identities = [currentUser.name, currentUser.email]
        .map(normalizeOwner)
        .filter(Boolean);
      const directoryOwner = techEdOwnerForLogin(techEdOwners, currentUser, (item) =>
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
      const ownerAliases = [
        ...detectedOwnerAliases,
        ...identities,
        directoryOwner?.employee_id,
        directoryOwner?.row_id,
        directoryOwner?.ROWID,
        directoryOwner?.assignment,
        directoryOwner?.name,
        directoryOwner?.email,
      ]
        .map(normalizeOwner)
        .filter(Boolean);
      const ownsRow = (row) => {
        const raw =
          row.appraiser_tech_ed_id ||
          row.tech_ed_id ||
          row.tech_ed ||
          row.appraiser_tech_ed ||
          row.appraiser_tech_ed ||
          "";
        return (
          ownerMatches(raw, ownerAliases) ||
          ownerAliases.includes(normalizeOwner(raw))
        );
      };
      const ownedRows = budgetDistributionRows.filter(ownsRow);
      const cycleRows = activeBudgetCycleId
        ? ownedRows.filter(
            (row) =>
              String(row.appraisal_cycle_id || "") === activeBudgetCycleId,
          )
        : ownedRows;
      const activeCycleRows = activeBudgetCycleId
        ? budgetDistributionRows.filter(
            (row) =>
              String(row.appraisal_cycle_id || "") === activeBudgetCycleId,
          )
        : budgetDistributionRows;
      // The API filters Budget_Distribution to this Tech-Ed for scoped logins.
      // If legacy owner aliases still fail to match, a single row for the active
      // cycle is the allocation the distribution screen is showing.
      // Two employees can share a name (e.g. EMP002 and TST002 "Ashok Kumar").
      // When name matching finds several rows, keep the login's own employee ID.
      const loginIds = [
        currentUser.empId,
        currentUser.emp_id,
        currentUser.employeeId,
        currentUser.employee_id,
      ]
        .map(normalizeOwner)
        .filter(Boolean);
      const exactCycleRows =
        cycleRows.length > 1 && loginIds.length
          ? cycleRows.filter((row) =>
              loginIds.includes(
                normalizeOwner(row.appraiser_tech_ed_id || row.tech_ed_id),
              ),
            )
          : [];
      const candidates = exactCycleRows.length === 1
        ? exactCycleRows
        : cycleRows.length
        ? cycleRows
        : activeCycleRows.length === 1
          ? activeCycleRows
          : ownedRows.length === 1
            ? ownedRows
            : !activeBudgetCycleId && budgetDistributionRows.length === 1
              ? budgetDistributionRows
              : [];
      const own = candidates.length === 1 ? candidates[0] : null;
      if (own) {
        const updated = number(own.applied_budget ?? own.updated_budget);
        const original = number(own.calculated_budget ?? own.budget_amount);
        const utilized = number(own.total_utilization ?? own.budget_utilized);
        return {
          base: original,
          additional: 0,
          updated,
          utilized,
          remaining: updated - utilized,
          hasBudgetMaster: false,
          hasAuthoritativeBudget: true,
          budgetScope: "teched",
        };
      }
      // A Tech-Ed with no unique allocation has no safely attributable budget.
      // Return zero rather than displaying another role's/org-wide budget.
      return {
        base: 0,
        additional: 0,
        updated: 0,
        utilized: 0,
        remaining: 0,
        hasBudgetMaster: false,
        hasAuthoritativeBudget: true,
        budgetScope: "teched",
      };
    }

    // HR and other organisation-wide views use the active cycle's Budget_Master.
    const master =
      budgetMasterRows.find(
        (row) =>
          activeBudgetCycleId &&
          String(row.appraisal_cycle_id || "") === activeBudgetCycleId,
      ) ||
      (!activeBudgetCycleId && budgetMasterRows.length === 1
        ? budgetMasterRows[0]
        : null);
    if (master) {
      const original = number(master.calculated_budget);
      const updated = number(master.applied_budget);
      const utilized = number(
        master.budget_utilized ?? master.total_utilization,
      );
      return {
        base: original,
        additional: 0,
        updated,
        utilized,
        remaining: updated - utilized,
        hasBudgetMaster: true,
        hasAuthoritativeBudget: true,
        budgetScope: "org",
      };
    }
    // Backwards-compatible fallback only when there is no authoritative row.
    return rows.reduce(
      (sum, row) => ({
        base: sum.base + row.budget_amount,
        additional: sum.additional + row.additional_budget,
        updated: sum.updated + row.updated_budget,
        utilized: sum.utilized + row.budget_utilized,
        remaining: sum.remaining + row.budget_remaining,
      }),
      {
        base: 0,
        additional: 0,
        updated: 0,
        utilized: 0,
        remaining: 0,
        hasBudgetMaster: false,
        hasAuthoritativeBudget: false,
      },
    );
  }, [
    rows,
    budgetMasterRows,
    budgetDistributionRows,
    budgetCompManagerRows,
    employeeRows,
    techEdOwners,
    currentUser,
    roleText,
    activeBudgetCycleId,
    isCompManagerPreview,
    isCompManagerLogin,
    selectedCompManager,
    authenticatedUser,
  ]);

  const hierarchy = useMemo(() => {
    const next = {};
    rows.forEach((row) => {
      const owner = String(row.tech_ed_id || "").trim();
      if (owner) next[owner] = { level: 1, parent: null };
    });
    return next;
  }, [rows]);

  const allocationSnapshot = useMemo(() => ({ date: "", teams: {} }), []);
  const eligibilityEvents = useMemo(() => [], []);
  const gridSupervisorChanges = useMemo(() => [], []);

  // ---- Budget audit trail (browser localStorage, active cycle only) ----
  const auditUser = auditUserKey(currentUser);
  const budgetAuditLog = useBudgetAuditLog(auditUser, activeBudgetCycleId);
  const auditRowsRef = useRef({
    master: [],
    techEd: [],
    comp: [],
    cycleId: "",
    user: "",
    actor: "",
  });
  auditRowsRef.current = {
    master: budgetMasterRows,
    techEd: budgetDistributionRows,
    comp: budgetCompManagerRows,
    cycleId: activeBudgetCycleId,
    user: auditUser,
    actor: currentUser.name,
  };

  // Snapshot every saved row each time budget data loads. A row whose saved %
  // or amount differs from the previous snapshot is logged with its old values.
  useEffect(() => {
    if (loading || !activeBudgetCycleId || !auditUser) return;
    const pctOf = (row, field) =>
      row[field] === null || row[field] === undefined || row[field] === ""
        ? null
        : number(row[field]);
    const items = [];
    if (isHR) {
      budgetMasterRows.forEach((row) =>
        items.push({
          level: "org",
          rowId: row.id,
          parentId: "",
          ownerKey: "org",
          name: "Org",
          pct:
            row.budget_percentage_is_set === false
              ? null
              : pctOf(row, "budget_percentage"),
          applied: row.applied_budget,
          stamp: row.updated_at,
        }),
      );
    }
    budgetDistributionRows.forEach((row) =>
      items.push({
        level: "techEd",
        rowId: row.id,
        parentId: "",
        ownerKey: auditOwnerKey(row.appraiser_tech_ed_id),
        name: String(row.appraiser_tech_ed_id || ""),
        pct: row.percentage_is_set === false ? null : pctOf(row, "percentage"),
        applied: row.applied_budget,
        stamp: row.updated_at,
      }),
    );
    budgetCompManagerRows.forEach((row) =>
      items.push({
        level: "comp",
        rowId: row.id,
        parentId: row.budget_distribution_id,
        ownerKey: auditOwnerKey(row.comp_manager),
        name: String(row.comp_manager || ""),
        pct: row.percentage_is_set === false ? null : pctOf(row, "percentage"),
        applied: row.applied_budget,
        stamp: row.updated_at,
      }),
    );
    syncBudgetSnapshots(auditUser, activeBudgetCycleId, items);
  }, [
    loading,
    activeBudgetCycleId,
    auditUser,
    isHR,
    budgetMasterRows,
    budgetDistributionRows,
    budgetCompManagerRows,
  ]);

  const updateBudget = useCallback(
    async (id, changes, resource = "master", refresh = true) => {
      // audit_reason is for the local audit trail only; it is not sent to the API.
      const { audit_reason: auditReason, ...payload } = changes || {};
      const response = await catalystFetch(
        catalystFunctionUrl("budgetmasterapi"),
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            resource,
            appraisal_cycle_id: activeBudgetCycleId,
            ...payload,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error((result && result.message) || "Budget update failed.");
      try {
        const ctx = auditRowsRef.current;
        const saved = result && result.data;
        if (saved && ctx.user && ctx.cycleId && resource !== "budgetconfig") {
          const level =
            resource === "master"
              ? "org"
              : resource === "distribution"
                ? "techEd"
                : "comp";
          const list =
            level === "org"
              ? ctx.master
              : level === "techEd"
                ? ctx.techEd
                : ctx.comp;
          const old = list.find(
            (row) => String(row.id) === String(saved.id || id),
          );
          const pctField = level === "org" ? "budget_percentage" : "percentage";
          const isSet = (row) =>
            row &&
            row[
              level === "org" ? "budget_percentage_is_set" : "percentage_is_set"
            ] !== false &&
            row[pctField] !== null &&
            row[pctField] !== undefined &&
            row[pctField] !== "";
          recordBudgetChange(ctx.user, ctx.cycleId, {
            level,
            rowId: saved.id || id,
            parentId:
              level === "comp"
                ? saved.budget_distribution_id ||
                  (old && old.budget_distribution_id)
                : "",
            ownerKey:
              level === "org"
                ? "org"
                : auditOwnerKey(
                    level === "techEd"
                      ? saved.appraiser_tech_ed_id
                      : saved.comp_manager,
                  ),
            name:
              level === "org"
                ? "Org"
                : String(
                    level === "techEd"
                      ? saved.appraiser_tech_ed_id
                      : saved.comp_manager || "",
                  ),
            from: isSet(old) ? number(old[pctField]) : null,
            to:
              saved[pctField] === null || saved[pctField] === undefined
                ? null
                : number(saved[pctField]),
            before: old ? number(old.applied_budget) : null,
            after: number(saved.applied_budget),
            by: ctx.actor,
            reason: String(auditReason || "").trim(),
          });
        }
      } catch (auditError) {
        console.error("Budget audit trail was not recorded:", auditError);
      }
      if (refresh) {
        // A GET started before this PUT may still be in flight. Do not reuse
        // that pre-save response: let it finish, discard its cached snapshot,
        // then start a new GET that reads the just-saved allocation.
        if (loadRef.current?.promise) {
          try {
            await loadRef.current.promise;
          } catch (_) {
            // The fresh request below is still required after a failed old GET.
          }
        }
        invalidateBudgetSnapshot(budgetSnapshotScope);
        await load();
      }
      return result;
    },
    [load, budgetCacheScope, budgetSnapshotScope],
  );

  return (
    <BudgetContext.Provider
      value={{
        currentUser,
        isHR,
        budgetRows: rows,
        budgetMasterRows,
        activeBudgetCycleId,
        budgetDistributionRows,
        budgetCompManagerRows,
        budgetCompManagerTransferOptions,
        employeeRows: employeeRowsWithSheet,
        locationEmployeeRows,
        selectedLocation: effectiveBudgetLocation,
        techEdOwners,
        budgetWarning,
        employeeCounts,
        totals,
        loading,
        error,
        reload: reloadShared,
        requestData,
        refreshIfStale,
        updateBudget,
        budgetAuditLog,
        hierarchy,
        eligibilityEvents,
        gridSupervisorChanges,
        allocationSnapshot,
      }}
    >
      {children}
    </BudgetContext.Provider>
  );
}

// Using budget data starts the provider's load (once).
export function useBudget({ requestOnMount = true } = {}) {
  const ctx = useContext(BudgetContext);
  const requestData = ctx?.requestData;
  const refreshIfStale = ctx?.refreshIfStale;
  useEffect(() => {
    if (!requestOnMount) return;
    if (requestData) requestData();
    if (refreshIfStale) refreshIfStale();
    // Only on mount: a screen opening is when stale budget data is re-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestData, requestOnMount]);
  if (!ctx) throw new Error("useBudget must be used within BudgetProvider");
  return ctx;
}
