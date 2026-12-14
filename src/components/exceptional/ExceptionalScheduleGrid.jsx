// import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";

// const fmt = (value) =>
//   new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
// const HEAD = "border-b border-r border-[#cbd8e8] bg-[#dfe8f3] px-3 py-2 text-right align-middle text-xs font-bold text-[#12304F]";
// const CELL = "border-b border-r border-[#dce3ec] px-3 py-2 text-right text-xs tabular-nums";

// function ScheduleList({ records = [] }) {
//   if (!records.length) return <span className="text-[11px] text-slate-400">No instalments</span>;
//   return (
//     <div className="min-w-36 space-y-1">
//       {records.map((record, index) => {
//         const paid = ["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) || Boolean(record.paid_date);
//         const amount = Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.paid_amount) || 0;
//         return (
//           <div key={record.ROWID || record.rowid || index} className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1 text-[10px]">
//             <span className="font-medium text-slate-600">{record.payment_month || "Month not set"}</span>
//             <span className="tabular-nums text-slate-700">{fmt(amount)}</span>
//             <span className={paid ? "font-semibold text-emerald-700" : "font-semibold text-slate-500"}>{paid ? "Paid" : record.payment_status || "Due"}</span>
//           </div>
//         );
//       })}
//     </div>
//   );
// }

// export function ExceptionalScheduleGrid({ employees = [], kind, cycleName, getSummary, onEmployeeInfo }) {
//   const isRB = kind === "RB";
//   const title = isRB ? "Retention Bonus (RB)" : "Performance Bonus (PB)";
//   const rows = employees.map((employee) => {
//     const summary = getSummary(employee, kind);
//     return {
//       employee,
//       summary,
//       status: employee.requestRecord?.request_status || "Not submitted",
//       schedule: summary.requestRecords,
//       committedMonth: summary.committedMonth || employee[isRB ? "monthRB" : "monthPB"] || employee[isRB ? "month_rb" : "month_pb"] || "—",
//       employment: employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—",
//       repayLabel: summary.repay ? "Within " + (summary.retention || 0) + " months" : "No repayment",
//     };
//   });

//   const filteredRows = useExceptionalTableFilters(rows, (row, key) => ({
//     employee: [row.employee.empId, row.employee.name, row.employee.designation].join(" "),
//     employment: row.employment,
//     requestStatus: row.status,
//     committed: row.summary.committed,
//     committedMonth: row.committedMonth,
//     annual: row.summary.annual,
//     paid: row.summary.paid,
//     annualSchedule: row.summary.annualRecords.map((item) => [item.payment_month, item.installment_amount, item.payment_status].join(" ")).join(" "),
//     newAmount: row.summary.newAmount,
//     installmentCount: row.summary.installmentCount || 1,
//     requestSchedule: row.schedule.map((item) => [item.payment_month, item.installment_amount, item.payment_status].join(" ")).join(" "),
//     thisYearRequest: row.summary.thisYearRequest,
//     repay: row.repayLabel,
//     delta: row.summary.delta,
//   })[key]);

//   const total = (key) => filteredRows.reduce((sum, row) => sum + (Number(row.summary[key]) || 0), 0);
//   const groupCell = HEAD + " sticky top-0 z-40 text-center";
//   const subCell = HEAD + " sticky top-[34px] z-30";

//   return (
//     <div className="rounded-lg border border-[#d9dee7] bg-white">
//       <div className="max-h-[calc(100dvh-202px)] min-h-[320px] overflow-auto">
//         <table className={"w-full border-separate border-spacing-0 " + (isRB ? "min-w-[1740px]" : "min-w-[1600px]")}>
//           <thead>
//             <tr>
//               <th className={HEAD + " sticky top-0 left-0 z-50"} />
//               <th className={groupCell} colSpan={2} />
//               <th className={groupCell} colSpan={2}>Committed this FY</th>
//               <th className={groupCell} colSpan={3}>{title} · Annual</th>
//               <th className={groupCell} colSpan={isRB ? 5 : 4}>This request</th>
//               <th className={groupCell}>Budget</th>
//             </tr>
//             <tr>
//               <th className={HEAD + " sticky top-[34px] left-0 z-50 w-[360px] min-w-[360px] max-w-[360px] text-left"}>
//                 Employee <ExceptionalFilterHeader filterKey="employee" label="Employee" />
//                 <div className="text-[10px] font-normal text-slate-500">Emp ID - Name · Designation</div>
//               </th>
//               <th className={subCell + " text-left"}>Status <ExceptionalFilterHeader filterKey="employment" label="Status" /><div className="text-[10px] font-normal text-slate-500">employment</div></th>
//               <th className={subCell + " text-left"}>Request status <ExceptionalFilterHeader filterKey="requestStatus" label="Request status" /></th>
//               <th className={subCell}>To be paid this FY <ExceptionalFilterHeader filterKey="committed" label="To be paid this FY" /><div className="text-[10px] font-normal text-slate-500">new joiners, from offer</div></th>
//               <th className={subCell}>Month ({kind}) <ExceptionalFilterHeader filterKey="committedMonth" label="Month" /></th>
//               <th className={subCell}>{kind} for This Year <ExceptionalFilterHeader filterKey="annual" label="For This Year" /><div className="text-[10px] font-normal text-slate-500">Annual</div></th>
//               <th className={subCell}>Paid <ExceptionalFilterHeader filterKey="paid" label="Paid" /><div className="text-[10px] font-normal text-slate-500">actual</div></th>
//               <th className={subCell + " w-[280px] min-w-[280px] max-w-[280px] text-left"}>Instalments <ExceptionalFilterHeader filterKey="annualSchedule" label="Instalments" /><div className="text-[10px] font-normal text-slate-500">month · amount · status</div></th>
//               <th className={subCell}>New {kind} <ExceptionalFilterHeader filterKey="newAmount" label="New amount" /><div className="text-[10px] font-normal text-slate-500">this request</div></th>
//               <th className={subCell}>Instalment <ExceptionalFilterHeader filterKey="installmentCount" label="Instalment" /><div className="text-[10px] font-normal text-slate-500">for New</div></th>
//               <th className={subCell + " w-[280px] min-w-[280px] max-w-[280px] text-left"}>Payment months <ExceptionalFilterHeader filterKey="requestSchedule" label="Payment months" /><div className="text-[10px] font-normal text-slate-500">month · amount</div></th>
//               <th className={subCell}>{kind} for This Year <ExceptionalFilterHeader filterKey="thisYearRequest" label="This Year request" /><div className="text-[10px] font-normal text-slate-500">this request</div></th>
//               {isRB && <th className={subCell}>Repay if leaves <ExceptionalFilterHeader filterKey="repay" label="Repay if leaves" /><div className="text-[10px] font-normal text-slate-500">retention period</div></th>}
//               <th className={subCell}>Delta <ExceptionalFilterHeader filterKey="delta" label="Delta" /><div className="text-[10px] font-normal text-slate-500">over what is budgeted</div></th>
//             </tr>
//           </thead>
//           <tbody>
//             {filteredRows.length === 0 && employees.length > 0 && <tr><td colSpan={isRB ? 14 : 13} className="px-4 py-8 text-center text-xs text-slate-500">No employees match the current filters.</td></tr>}
//             {filteredRows.map((row, rowIndex) => (
//               <tr key={row.employee.empId} className={rowIndex % 2 ? "bg-[#e8edf4]" : "bg-white"}>
//                 <td className={CELL + " sticky left-0 z-10 w-[360px] min-w-[360px] max-w-[360px] text-left"} style={{ backgroundColor: rowIndex % 2 ? "#e8edf4" : "#ffffff" }}>
//                   <button type="button" onClick={() => onEmployeeInfo?.(row.employee)} className="text-left font-bold text-[#1559a6] hover:underline">
//                     {row.employee.empId} - {row.employee.name}
//                   </button>
//                   <div className="text-[10px] text-slate-500">{row.employee.designation || "—"}</div>
//                 </td>
//                 <td className={CELL + " text-left"}>{row.employment}</td>
//                 <td className={CELL + " text-left"}>{row.status}</td>
//                 <td className={CELL}>{fmt(row.summary.committed)}</td>
//                 <td className={CELL}>{row.committedMonth}</td>
//                 <td className={CELL}>{fmt(row.summary.annual)}</td>
//                 <td className={CELL}>{fmt(row.summary.paid)}</td>
//                 <td className={CELL + " w-[280px] min-w-[280px] max-w-[280px] text-left"}><ScheduleList records={row.summary.annualRecords} /></td>
//                 <td className={CELL}>{fmt(row.summary.newAmount)}</td>
//                 <td className={CELL}>{row.summary.installmentCount || 1}</td>
//                 <td className={CELL + " w-[280px] min-w-[280px] max-w-[280px] text-left"}><ScheduleList records={row.schedule} /></td>
//                 <td className={CELL}>{fmt(row.summary.thisYearRequest)}</td>
//                 {isRB && <td className={CELL}>{row.repayLabel}</td>}
//                 <td className={CELL}>{fmt(row.summary.delta)}</td>
//               </tr>
//             ))}
//             <tr className="font-bold text-[#12304F]">
//               <td className={HEAD + " sticky left-0 z-10 text-left"}>Total · {filteredRows.length}</td>
//               <td className={HEAD} /><td className={HEAD} />
//               <td className={HEAD}>{fmt(total("committed"))}</td>
//               <td className={HEAD} />
//               <td className={HEAD}>{fmt(total("annual"))}</td>
//               <td className={HEAD}>{fmt(total("paid"))}</td>
//               <td className={HEAD} />
//               <td className={HEAD}>{fmt(total("newAmount"))}</td>
//               <td className={HEAD} /><td className={HEAD} />
//               <td className={HEAD}>{fmt(total("thisYearRequest"))}</td>
//               {isRB && <td className={HEAD} />}
//               <td className={HEAD}>{fmt(total("delta"))}</td>
//             </tr>
//           </tbody>
//         </table>
//       </div>
//       <p className="border-t border-[#e3e8ef] px-4 py-2 text-xs text-slate-600">
//         Showing {filteredRows.length} of {rows.length} employees · {cycleName}
//       </p>
//     </div>
//   );
// }

import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";
import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { ExceptionalStatusTag } from "./ExceptionalStatusTag";

const fmt = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const HEAD = "border-b border-r border-[#c9d8ec] bg-[#DFE8F3] px-3 py-2 text-right align-middle text-xs font-bold text-[#102A43]";
const CELL = "border-b border-r border-[#dde3ec] px-3 py-2 text-right text-xs font-semibold tabular-nums text-[#111827]";

function ScheduleList({ records = [] }) {
  if (!records.length) return <span className="text-[11px] text-slate-400">No instalments</span>;
  return (
    <div className="min-w-36 space-y-1">
      {records.map((record, index) => {
        const paid = ["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) || Boolean(record.paid_date);
        const short = !paid && Number(record.paid_amount) > 0;
        const amount = Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.paid_amount) || 0;
        return (
          <div key={record.ROWID || record.rowid || index} className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1 text-[10px]">
            <span className="font-medium text-slate-600">{record.payment_month || "Month not set"}</span>
            <span className="tabular-nums text-slate-700">{fmt(amount)}</span>
            <span className={"text-[10px] font-extrabold uppercase tracking-[0.03em] " + (paid ? "text-[#15803D]" : short ? "text-[#B7791F]" : "text-[#2f6fed]")}>{paid ? "✓ paid" : short ? "short" : String(record.payment_status || "Due").toLowerCase()}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ExceptionalScheduleGrid({ employees = [], kind, cycleName, getSummary, onEmployeeInfo }) {
  const isRB = kind === "RB";
  const title = isRB ? "Retention Bonus (RB)" : "Performance Bonus (PB)";
  const rows = employees.map((employee) => {
    const summary = getSummary(employee, kind);
    return {
      employee,
      summary,
      status: employee.requestRecord?.request_status || "Not submitted",
      schedule: summary.requestRecords,
      committedMonth: summary.committedMonth || employee[isRB ? "monthRB" : "monthPB"] || employee[isRB ? "month_rb" : "month_pb"] || "—",
      employment: employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—",
      repayLabel: summary.repay ? "Within " + (summary.retention || 0) + " months" : "No repayment",
    };
  });

  const filteredRows = useExceptionalTableFilters(rows, (row, key) => ({
    employee: [row.employee.empId, row.employee.name, row.employee.designation].join(" "),
    employment: row.employment,
    requestStatus: row.status,
    committed: row.summary.committed,
    committedMonth: row.committedMonth,
    annual: row.summary.annual,
    paid: row.summary.paid,
    annualSchedule: row.summary.annualRecords.map((item) => [item.payment_month, item.installment_amount, item.payment_status].join(" ")).join(" "),
    newAmount: row.summary.newAmount,
    installmentCount: row.summary.installmentCount || 1,
    requestSchedule: row.schedule.map((item) => [item.payment_month, item.installment_amount, item.payment_status].join(" ")).join(" "),
    thisYearRequest: row.summary.thisYearRequest,
    repay: row.repayLabel,
    delta: row.summary.delta,
  })[key], (row, key) => (key === "employee" ? row.employee.empId + " - " + row.employee.name : undefined));
  const pager = usePagination(filteredRows);

  const total = (key) => filteredRows.reduce((sum, row) => sum + (Number(row.summary[key]) || 0), 0);
  const groupCell = HEAD + " sticky top-0 z-40 border-b-[3px] text-center text-[11px] font-extrabold uppercase tracking-[0.05em]";
  const subCell = HEAD + " sticky top-[34px] z-30";

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-[#e5e7eb] bg-white">
      <div className="exc-scroll max-h-[calc(100dvh-262px)] min-h-[320px] overflow-auto">
        <table className={"w-full border-separate border-spacing-0 " + (isRB ? "min-w-[1740px]" : "min-w-[1600px]")}>
          <thead>
            <tr>
              <th className={HEAD + " sticky top-0 left-0 z-50"} />
              <th className={groupCell + " border-b-[#CBD5E1]"} colSpan={2} />
              <th className={groupCell + " border-b-[#94A3B8] bg-[#EEF1F5]"} colSpan={2}>Committed this FY · new joiners</th>
              <th className={groupCell + " border-b-[#173B63]"} colSpan={3}>{title} · Annual</th>
              <th className={groupCell + " border-b-[#15803D] bg-[#DDF1E5]"} colSpan={isRB ? 5 : 4}>This request</th>
              <th className={groupCell + " border-b-[#D97706] bg-[#FDF1DE]"}>Budget</th>
            </tr>
            <tr>
              <th className={HEAD + " sticky top-[34px] left-0 z-50 w-[360px] min-w-[360px] max-w-[360px] text-left"}>
                Employee <ExceptionalFilterHeader filterKey="employee" label="Employee" />
                <div className="text-[10px] font-normal text-slate-500">Emp ID - Name · Designation</div>
              </th>
              <th className={subCell + " text-left"}>Status <ExceptionalFilterHeader filterKey="employment" label="Status" /><div className="text-[10px] font-normal text-slate-500">employment</div></th>
              <th className={subCell + " text-left"}>Request status <ExceptionalFilterHeader filterKey="requestStatus" label="Request status" /></th>
              <th className={subCell}>To be paid this FY <ExceptionalFilterHeader filterKey="committed" label="To be paid this FY" /><div className="text-[10px] font-normal text-slate-500">new joiners, from offer</div></th>
              <th className={subCell}>Month ({kind}) <ExceptionalFilterHeader filterKey="committedMonth" label="Month" /></th>
              <th className={subCell}>{kind} for This Year <ExceptionalFilterHeader filterKey="annual" label="For This Year" /><div className="text-[10px] font-normal text-slate-500">Annual</div></th>
              <th className={subCell}>Paid <ExceptionalFilterHeader filterKey="paid" label="Paid" /><div className="text-[10px] font-normal text-slate-500">actual</div></th>
              <th className={subCell + " w-[280px] min-w-[280px] max-w-[280px] text-left"}>Instalments <ExceptionalFilterHeader filterKey="annualSchedule" label="Instalments" /><div className="text-[10px] font-normal text-slate-500">month · amount · status</div></th>
              <th className={subCell}>New {kind} <ExceptionalFilterHeader filterKey="newAmount" label="New amount" /><div className="text-[10px] font-normal text-slate-500">this request</div></th>
              <th className={subCell}>Instalment <ExceptionalFilterHeader filterKey="installmentCount" label="Instalment" /><div className="text-[10px] font-normal text-slate-500">for New</div></th>
              <th className={subCell + " w-[280px] min-w-[280px] max-w-[280px] text-left"}>Payment months <ExceptionalFilterHeader filterKey="requestSchedule" label="Payment months" /><div className="text-[10px] font-normal text-slate-500">month · amount</div></th>
              <th className={subCell}>{kind} for This Year <ExceptionalFilterHeader filterKey="thisYearRequest" label="This Year request" /><div className="text-[10px] font-normal text-slate-500">this request</div></th>
              {isRB && <th className={subCell}>Repay if leaves <ExceptionalFilterHeader filterKey="repay" label="Repay if leaves" /><div className="text-[10px] font-normal text-slate-500">retention period</div></th>}
              <th className={subCell}>Delta <ExceptionalFilterHeader filterKey="delta" label="Delta" /><div className="text-[10px] font-normal text-slate-500">over what is budgeted</div></th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 && employees.length > 0 && <tr><td colSpan={isRB ? 14 : 13} className="px-4 py-8 text-center text-xs text-slate-500">No employees match the current filters.</td></tr>}
            {pager.pageRows.map((row, rowIndex) => (
              <tr key={row.employee.empId} className={rowIndex % 2 ? "bg-[#e8edf4]" : "bg-white"}>
                <td className={CELL + " sticky left-0 z-10 w-[360px] min-w-[360px] max-w-[360px] text-left"} style={{ backgroundColor: rowIndex % 2 ? "#e8edf4" : "#ffffff" }}>
                  <button type="button" onClick={() => onEmployeeInfo?.(row.employee)} className="text-left font-bold text-[#1559a6] hover:underline">
                    {row.employee.empId} - {row.employee.name}
                  </button>
                  <div className="text-[10px] text-slate-500">{row.employee.designation || "—"}</div>
                </td>
                <td className={CELL + " text-left"}>{row.employment}</td>
                <td className={CELL + " text-left"}><ExceptionalStatusTag status={row.status} label={row.status} /></td>
                <td className={CELL}>{fmt(row.summary.committed)}</td>
                <td className={CELL}>{row.committedMonth}</td>
                <td className={CELL}>{fmt(row.summary.annual)}</td>
                <td className={CELL}>{fmt(row.summary.paid)}</td>
                <td className={CELL + " w-[280px] min-w-[280px] max-w-[280px] text-left"}><ScheduleList records={row.summary.annualRecords} /></td>
                <td className={CELL}>{fmt(row.summary.newAmount)}</td>
                <td className={CELL}>{row.summary.installmentCount || 1}</td>
                <td className={CELL + " w-[280px] min-w-[280px] max-w-[280px] text-left"}><ScheduleList records={row.schedule} /></td>
                <td className={CELL}>{fmt(row.summary.thisYearRequest)}</td>
                {isRB && <td className={CELL}>{row.repayLabel}</td>}
                <td className={CELL + (row.summary.delta > 0 ? " text-[#B54708]" : "")}>{row.summary.delta > 0 ? "+" : ""}{fmt(row.summary.delta)}</td>
              </tr>
            ))}
            <tr className="font-bold text-[#12304F]">
              <td className={HEAD + " sticky left-0 z-10 text-left"}>Total · {filteredRows.length}</td>
              <td className={HEAD} /><td className={HEAD} />
              <td className={HEAD}>{fmt(total("committed"))}</td>
              <td className={HEAD} />
              <td className={HEAD}>{fmt(total("annual"))}</td>
              <td className={HEAD}>{fmt(total("paid"))}</td>
              <td className={HEAD} />
              <td className={HEAD}>{fmt(total("newAmount"))}</td>
              <td className={HEAD} /><td className={HEAD} />
              <td className={HEAD}>{fmt(total("thisYearRequest"))}</td>
              {isRB && <td className={HEAD} />}
              <td className={HEAD}>{fmt(total("delta"))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <ExceptionalPager pager={pager}>
        {cycleName} · Delta = Paid + New − (to be paid this FY + for This Year), only when above zero
      </ExceptionalPager>
    </div>
  );
}