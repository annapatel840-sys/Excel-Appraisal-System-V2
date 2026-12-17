import { useMemo } from "react";

import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { useTableFilters } from "@/components/employee-master/FilterableTable";
import { GridColumnFilter } from "./exceptionalGridUi";
import { employmentStatusOf, isInactiveEmployee } from "./exceptional-status";

// PB / RB tabs show the monthly scheduled amounts only. Paid and remaining
// balances are tracked in the separate Bonus Payout tab.
const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const fmt = (value) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const monthKey = (value) => {
  const text = String(value || "").trim().slice(0, 3).toLowerCase();
  return FY_MONTHS.find((month) => month.toLowerCase() === text) || "";
};

function fyLabels() {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const labels = {};
  FY_MONTHS.forEach((month, index) => {
    labels[month] = month + "-" + String((index < 9 ? start : start + 1) % 100).padStart(2, "0");
  });
  return labels;
}

function employmentStatusOf(employee) {
  return String(
    employee?.status ||
    employee?.employmentStatus ||
    employee?.employeeStatus ||
    employee?.employment_status ||
    employee?.employee_status ||
    "—"
  ).trim() || "—";
}

function isInactive(employee) {
  return isInactiveEmployee(employee);
}

function payoutRow(employee, kind, getSummary) {
  const summary = getSummary(employee, kind);
  const cells = {};
  const approved = String(employee?.appraisalRecord?.appraisal_status || "").trim().toLowerCase() === "approved";
  const previousRecords = (employee.previousBonusRecords || []).filter((record) =>
    String(record.record_type || "").trim().toUpperCase() === String(kind).toUpperCase() &&
    String(record.bonus_type || kind).trim().toUpperCase() === String(kind).toUpperCase() &&
    !["cancelled", "canceled", "withdrawn"].includes(String(record.payment_status || "").trim().toLowerCase()),
  );
  const previousScheduleRecords = previousRecords.filter((record) =>
    !/bonus payout upload/i.test(String(record.source || "")) &&
    Boolean(monthKey(record.payment_month)) &&
    Number(record.installment_amount || record.due_amount || record.annual_amount || record.new_request_amount || record.committed_amount || record.eligible_amount) > 0,
  );
  // Keep both sources: Annual installment months and any dated requests
  // from the immediately previous Exceptional cycle. Payout uploads remain
  // separate so they reduce only the matching month's scheduled balance.
  const schedules = [
    ...previousScheduleRecords,
    ...(summary.committedRecords || []).filter((record) => monthKey(record.payment_month)),
    ...(summary.annualRecords || []),
    ...(approved ? summary.requestRecords || [] : []),
  ];
  schedules.forEach((record) => {
    const month = monthKey(record.payment_month);
    const amount = Number(record.installment_amount) ||
      Number(record.due_amount) ||
      Number(record.annual_amount) ||
      Number(record.new_request_amount) ||
      Number(record.committed_amount) ||
      Number(record.eligible_amount) || 0;
    if (!month || amount <= 0) return;
    const cell = cells[month] || { scheduled: 0, paid: 0, due: 0 };
    cell.scheduled += amount;
    cells[month] = cell;
  });
  const previousPayoutRecords = previousRecords.filter((record) =>
    /bonus payout upload/i.test(String(record.source || "")),
  );
  const payoutRecords = previousPayoutRecords.length
    ? previousPayoutRecords
    : (summary.payoutRecords || []);
  payoutRecords.forEach((record) => {
    const month = monthKey(record.payment_month);
    const paid = Number(record.paid_amount) || 0;
    if (!month || paid <= 0) return;
    const cell = cells[month] || { scheduled: 0, paid: 0, due: 0 };
    cell.paid += paid;
    cells[month] = cell;
  });
  Object.values(cells).forEach((cell) => {
    cell.due = Math.max(0, cell.scheduled - cell.paid);
  });
  const paid = Object.values(cells).reduce((sum, cell) => sum + cell.paid, 0);
  const due = Object.values(cells).reduce((sum, cell) => sum + cell.due, 0);
  return { employee, status: employmentStatusLabel(employee), cells, paid, due };
}

const HEAD = "sticky top-0 z-[60] border-b border-r border-[#c9d8ec] bg-[#dfe8f3] px-2 py-2 text-left text-[12px] font-semibold text-[#102a43] whitespace-nowrap";
const TD = "border-b border-r border-[#dde3ec] bg-white px-2 py-2 align-middle text-[12.25px] whitespace-nowrap";
const FROZEN_SHADOW_L = "6px 0 8px -6px rgba(16,42,67,.25)";
const FROZEN_SHADOW_R = "-6px 0 8px -6px rgba(16,42,67,.25)";

export function ExceptionalMonthGrid({ employees = [], kind, cycleName, getSummary, onEmployeeInfo }) {
  const labels = useMemo(fyLabels, []);
  const allRows = useMemo(
    () => employees.map((employee) => payoutRow(employee, kind, getSummary)),
    [employees, kind, getSummary],
  );
  const filterColumns = [
    { key: "exc_pbrb_employee", label: "Employee", kind: "text", get: (entry) => entry.employee.empId + " - " + entry.employee.name },
    { key: "exc_pbrb_status", label: "Status", kind: "text", get: (entry) => entry.status },
    ...FY_MONTHS.map((month) => ({
      key: "exc_pbrb_m_" + month,
      label: labels[month],
      kind: "number",
      get: (entry) => entry.cells[month]?.scheduled || 0,
    })),
  ];
  const tf = useTableFilters(allRows, filterColumns);
  const filtered = tf.rows;
  const headFilter = (key) => <GridColumnFilter tf={tf} col={filterColumns.find((col) => col.key === "exc_pbrb_" + key)} />;
  const headCell = (label, key) => (
    <span className="flex w-full items-center gap-1">
      <span className="min-w-0 flex-1 whitespace-normal break-words leading-[14px]">{label}</span>
      {headFilter(key)}
    </span>
  );
  const pager = usePagination(filtered);
  const monthTotals = {};
  FY_MONTHS.forEach((month) => { monthTotals[month] = 0; });
  filtered.forEach((entry) => {
    FY_MONTHS.forEach((month) => {
      if (!isInactive(entry.employee)) monthTotals[month] += entry.cells[month]?.scheduled || 0;
    });
  });

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-[#e5e7eb] bg-white">
      <div className="border-b border-[#e3e8ef] px-3 py-2 text-[11.5px] text-[#6b7385]">
        Monthly scheduled amounts · {kind}
      </div>
      <div className="exc-scroll max-h-[calc(100dvh-300px)] min-h-[260px] overflow-auto">
        <table className="table-fixed border-separate border-spacing-0 text-xs" style={{ width: 270 + 105 + 12 * 100 }}>
          <colgroup>
            <col style={{ width: 270 }} />
            <col style={{ width: 105 }} />
            {FY_MONTHS.map((month) => <col key={month} style={{ width: 100 }} />)}
          </colgroup>
          <thead className="sticky top-0 z-[100]">
            <tr>
              <th className={HEAD + " left-0 z-[90]"} style={{ boxShadow: FROZEN_SHADOW_L }}>{headCell("Employee", "employee")}</th>
              <th className={HEAD + " z-[90]"} style={{ left: "270px", borderRight: "2px solid #b8c4d6", boxShadow: FROZEN_SHADOW_L }}>{headCell("Status", "status")}</th>
              {FY_MONTHS.map((month) => (
                <th key={month} className={HEAD + " text-center"}>{headCell(labels[month], "m_" + month)}</th>
              ))}

            </tr>
          </thead>
          <tbody>
            {!pager.total && (
              <tr><td colSpan={FY_MONTHS.length + 2} className={TD + " py-6 text-center text-slate-500"}>No employees match the current filters.</td></tr>
            )}
            {pager.pageRows.map((entry, index) => {
              const blocked = isInactive(entry.employee);
              const rowBackground = index % 2 ? "#f7f9fc" : "#fff";
              return (
              <tr key={entry.employee.empId} style={{ background: rowBackground, color: blocked ? "#B42318" : undefined }} title={blocked ? "Inactive in Employee Master — excluded from Exceptional budget usage until reactivated." : undefined}>
                <td className={TD + " whitespace-normal"} style={{ position: "sticky", left: 0, zIndex: 30, background: rowBackground, boxShadow: FROZEN_SHADOW_L }}>
                  <button type="button" onClick={() => onEmployeeInfo?.(entry.employee)} className="block text-left font-bold hover:underline" style={{ color: blocked ? "#B42318" : "#1d4ed8" }}>{entry.employee.empId} - {entry.employee.name}</button>
                  <small className="block text-[10.5px]" style={{ color: blocked ? "#B42318" : "#6b7385" }}>{entry.employee.designation || ""}</small>
                </td>
                <td className={TD + " text-[#374151]"} style={{ position: "sticky", left: "270px", zIndex: 30, background: rowBackground, borderRight: "2px solid #b8c4d6", fontWeight: blocked ? 700 : 400, color: blocked ? "#B42318" : "#374151" }}>{entry.status}</td>
                {FY_MONTHS.map((month) => {
                  const cell = entry.cells[month];
                  return (
                    <td key={month} className={TD + " text-right tabular-nums"} style={{ background: rowBackground, color: blocked ? "#B42318" : undefined }}>
                      {cell?.scheduled > 0 ? fmt(cell.scheduled) : "—"}
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2} className={HEAD + " sticky bottom-0 left-0 z-40"} style={{ boxShadow: FROZEN_SHADOW_L }}>Month total · {filtered.length} employees</td>
              {FY_MONTHS.map((month) => <td key={month} className={HEAD + " sticky bottom-0 text-right"}>
                {monthTotals[month] > 0 ? fmt(monthTotals[month]) : "—"}
              </td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      <ExceptionalPager pager={pager}>{cycleName} · PB/RB monthly schedule</ExceptionalPager>
    </div>
  );
}
