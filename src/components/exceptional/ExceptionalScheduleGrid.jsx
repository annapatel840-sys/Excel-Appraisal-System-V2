import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";
function ScheduleList({ records = [] }) {
  if (!records.length) return <span className="text-[11px] text-slate-400">No instalments</span>;
  return (
    <div className="min-w-36 space-y-1">
      {records.map((record, index) => {
        const paid = ["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) || Boolean(record.paid_date);
        const amount = Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.paid_amount) || 0;
        return (
          <div key={record.ROWID || record.rowid || index} className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1 text-[10px]">
            <span className="font-medium text-slate-600">{record.payment_month || "Month not set"}</span>
            <span className="tabular-nums text-slate-700">{fmt(amount)}</span>
            <span className={paid ? "font-semibold text-emerald-700" : "font-semibold text-slate-500"}>{paid ? "Paid" : record.payment_status || "Due"}</span>
          </div>
        );
      })}
    </div>
  );
}

const fmt = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const HEAD = "border-b border-r border-[#cbd8e8] bg-[#dfe8f3] px-3 py-2 text-right align-middle text-xs font-bold text-[#12304F]";
const CELL = "border-b border-r border-[#dce3ec] px-3 py-2 text-right text-xs tabular-nums";

export function ExceptionalScheduleGrid({ employees = [], kind, cycleName, getSummary, onEmployeeInfo }) {
  const title = kind === "PB" ? "Performance Bonus (PB)" : "Retention Bonus (RB)";
  const rows = employees.map((employee) => {
    const summary = getSummary(employee, kind);
    const status = employee.requestRecord?.request_status || "Not submitted";
    const schedule = summary.requestRecords;
    return {
      employee,
      summary,
      status,
      schedule,
      committedMonth: summary.committedMonth || employee[kind === "PB" ? "monthPB" : "monthRB"] || employee[kind === "PB" ? "month_pb" : "month_rb"] || "—",
    };
  });
  const filteredRows = useExceptionalTableFilters(rows, (row, key) => ({
    employee: [row.employee.empId, row.employee.name, row.employee.designation].join(" "),
    employment: row.employee.status || row.employee.employmentStatus || row.employee.employeeStatus || row.employee.employment_status || row.employee.employee_status || "",
    requestStatus: row.status,
    committed: row.summary.committed,
    committedMonth: row.committedMonth,
    annual: row.summary.annual,
    paid: row.summary.paid,
    annualSchedule: row.summary.annualRecords.map((item) => [item.payment_month, item.installment_amount, item.payment_status].join(" ")).join(" "),
    newAmount: row.summary.newAmount,
    installmentCount: row.summary.installmentCount || 1,
    requestSchedule: row.schedule.map((item) => [item.payment_month, item.installment_amount, item.payment_status].join(" ")).join(" "),
    retention: row.summary.retention,
    repay: row.summary.repay ? "Within " + row.summary.retention + " months" : "No repayment",
    thisYearRequest: row.summary.thisYearRequest,
    delta: row.summary.delta,
  })[key]);
  const total = (key) => filteredRows.reduce((sum, row) => sum + (Number(row.summary[key]) || 0), 0);

  return (
    <div className="rounded-lg border border-[#d9dee7] bg-white">
      <div className="max-h-[calc(100dvh-160px)] min-h-[320px] overflow-auto">
        <table className="w-full min-w-[1600px] border-separate border-spacing-0">
          <thead className="sticky top-0 z-20">
            <tr>
              <th className={HEAD + " sticky top-0 left-0 z-40"} />
              <th className={HEAD + " sticky top-0 z-40"} colSpan={2} />
              <th className={HEAD + " sticky top-0 z-40 text-center"} colSpan={2}>Committed this FY</th>
              <th className={HEAD + " sticky top-0 z-40 text-center"} colSpan={3}>{title} · Annual</th>
              <th className={HEAD + " sticky top-0 z-40 text-center"} colSpan={kind === "RB" ? 5 : 4}>This request</th>
              <th className={HEAD + " sticky top-0 z-40 text-center"}>Budget</th>
            </tr>
            <tr>
              <th className={HEAD + " sticky top-[34px] left-0 z-50 min-w-[230px] text-left"}>
                Employee <ExceptionalFilterHeader filterKey="employee" label="Employee" /><div className="text-[10px] font-normal text-slate-500">Emp ID - Name · Designation</div>
              </th>
              <th className={HEAD + " sticky top-[34px] z-40"}>Status <ExceptionalFilterHeader filterKey="employment" label="Status" /><div className="text-[10px] font-normal text-slate-500">employment</div></th>
              <th className={HEAD + " sticky top-[34px] z-40"}>Request status <ExceptionalFilterHeader filterKey="requestStatus" label="Request status" /></th>
              <th className={HEAD}>To be paid this FY <ExceptionalFilterHeader filterKey="committed" label="To be paid this FY" /><div className="text-[10px] font-normal text-slate-500">new joiners, from offer</div></th>
              <th className={HEAD}>Month ({kind}) <ExceptionalFilterHeader filterKey="committedMonth" label="Month" /></th>
              <th className={HEAD}>For This Year <ExceptionalFilterHeader filterKey="annual" label="For This Year" /><div className="text-[10px] font-normal text-slate-500">Annual</div></th>
              <th className={HEAD}>Paid <ExceptionalFilterHeader filterKey="paid" label="Paid" /><div className="text-[10px] font-normal text-slate-500">actual</div></th>
              <th className={HEAD}>Instalments <ExceptionalFilterHeader filterKey="annualSchedule" label="Instalments" /><div className="text-[10px] font-normal text-slate-500">month · amount · status</div></th>
              <th className={HEAD}>New {kind} <ExceptionalFilterHeader filterKey="newAmount" label="New amount" /><div className="text-[10px] font-normal text-slate-500">this request</div></th>
              <th className={HEAD}>Instalment <ExceptionalFilterHeader filterKey="installmentCount" label="Instalment count" /><div className="text-[10px] font-normal text-slate-500">for New</div></th>
              <th className={HEAD}>Payment months <ExceptionalFilterHeader filterKey="requestSchedule" label="Payment months" /><div className="text-[10px] font-normal text-slate-500">month · amount</div></th>
              {kind === "RB" && <><th className={HEAD}>Retention period <ExceptionalFilterHeader filterKey="retention" label="Retention period" /><div className="text-[10px] font-normal text-slate-500">months</div></th><th className={HEAD}>Repay if leaves <ExceptionalFilterHeader filterKey="repay" label="Repay if leaves" /></th></>}
              <th className={HEAD}>{kind} for This Year <ExceptionalFilterHeader filterKey="thisYearRequest" label="This Year request" /><div className="text-[10px] font-normal text-slate-500">this request</div></th>
              {kind === "RB" && <th className={HEAD}>Repay if leaves <ExceptionalFilterHeader filterKey="repay" label="Repay if leaves" /><div className="text-[10px] font-normal text-slate-500">retention period</div></th>}\n              <th className={HEAD}>Delta <ExceptionalFilterHeader filterKey="delta" label="Delta" /><div className="text-[10px] font-normal text-slate-500">over what is budgeted</div></th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map(({ employee, summary, status, schedule, committedMonth }, rowIndex) => (
              <tr key={employee.empId} className={rowIndex % 2 ? "bg-[#e8edf4]" : "bg-white"}>
                <td className={CELL + " sticky left-0 z-10 min-w-[230px] text-left"} style={{ backgroundColor: rowIndex % 2 ? "#e8edf4" : "#ffffff" }}>
                  <button type="button" onClick={() => onEmployeeInfo?.(employee)} className="font-bold text-[#1559a6] hover:underline">
                    {employee.empId} - {employee.name}
                  </button>
                  <div className="text-[10px] text-slate-500">{employee.designation || "—"}</div>
                </td>
                <td className={CELL + " text-left"}>{employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—"}</td>
                <td className={CELL + " text-left"}>{status}</td>
                <td className={CELL}>{fmt(summary.committed)}</td>
                <td className={CELL}>{committedMonth}</td>
                <td className={CELL}>{fmt(summary.annual)}</td>
                <td className={CELL}>{fmt(summary.paid)}</td>
                <td className={CELL + " min-w-[220px] text-left"}><ScheduleList records={summary.annualRecords} /></td>
                <td className={CELL}>{fmt(summary.newAmount)}</td>
                <td className={CELL}>{summary.installmentCount || 1}</td>
                <td className={CELL + " min-w-[220px] text-left"}><ScheduleList records={schedule} /></td>
                {kind === "RB" && <><td className={CELL}>{summary.retention ? summary.retention + " months" : "—"}</td><td className={CELL}>{summary.repay ? "Yes" : "No"}</td></>}
                <td className={CELL}>{fmt(summary.thisYearRequest)}</td>
                <td className={CELL}>{fmt(summary.delta)}</td>
              </tr>
            ))}
            <tr className="font-bold text-[#12304F]">
              <td className={HEAD + " sticky left-0 z-10 text-left"}>Total · {filteredRows.length}</td>
              <td className={HEAD} />
              <td className={HEAD} />
              <td className={HEAD}>{fmt(total("committed"))}</td>
              <td className={HEAD} />
              <td className={HEAD}>{fmt(total("annual"))}</td>
              <td className={HEAD}>{fmt(total("paid"))}</td>
              <td className={HEAD} />
              <td className={HEAD}>{fmt(total("newAmount"))}</td>
              <td className={HEAD} />
              <td className={HEAD} />
              {kind === "RB" && <><td className={HEAD} /><td className={HEAD} /></>}
              <td className={HEAD}>{fmt(total("thisYearRequest"))}</td>
              <td className={HEAD}>{fmt(total("delta"))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="border-t border-[#e3e8ef] px-4 py-2 text-xs text-slate-600">
        Showing {filteredRows.length} of {rows.length} employees · {cycleName}
      </p>
    </div>
  );
}
