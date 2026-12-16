// import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";
// const fmt = (value) =>
//   new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
// const HEAD = "border-b border-r border-[#cbd8e8] bg-[#dfe8f3] px-3 py-2 text-right align-middle text-xs font-bold text-[#12304F]";
// const CELL = "border-b border-r border-[#dce3ec] px-3 py-2 text-right text-xs tabular-nums";
// const GROUP = "border-b-2 bg-[#dfe8f3] px-3 py-2 text-left text-[11px] font-bold text-[#12304F]";
// const PB = [
//   ["Committed this FY", "Previous-cycle bonus + to be paid", "committed"],
//   ["For This Year", "Latest archived cycle", "annual"],
//   ["Paid", "actual", "paid"],
//   ["Due", "Annual, not paid", "due"],
//   ["New", "this request", "newAmount"],
//   ["Delta", "over budgeted", "delta"],
// ];
// const ALL = [
//   ["To be paid this FY", "", "committed"],
//   ["Paid", "actual", "paid"],
//   ["New", "this request", "newAmount"],
//   ["Bonus Delta", "", "delta"],
// ];
// const BUDGET = [
//   ["Hike Amount", "Exceptional", "hike"],
//   ["Delta", "from Exceptional budget", "budgetDelta"],
// ];

// export function ExceptionalConsolidatedGrid({ employees = [], cycleName, getSummary, onEmployeeInfo }) {
//   const filteredEmployees = useExceptionalTableFilters(employees, (employee, key) => {
//     const pb = getSummary(employee, "PB");
//     const rb = getSummary(employee, "RB");
//     const hike = Number(employee.appraisalRecord?.hike_amount) || 0;
//     const bonusDelta = pb.delta + rb.delta;
//     const allValues = [
//       pb.committed + rb.committed,
//       pb.paid + rb.paid,
//       pb.newAmount + rb.newAmount,
//       bonusDelta,
//     ];
//     const values = {
//       employee: [employee.empId, employee.name, employee.designation].join(" "),
//       employment: employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "",
//       requestStatus: employee.requestRecord?.request_status || "Not submitted",
//       ...Object.fromEntries(PB.map(([, , field], index) => [["pb" + index, pb[field]], ["rb" + index, rb[field]]]).flat()),
//       ...Object.fromEntries(ALL.map(([, , field], index) => [["all" + index, allValues[index]]]).flat()),
//       budget0: hike,
//       budget1: hike + bonusDelta,
//     };
//     return values[key];
//   });
//   const lines = filteredEmployees.map((employee) => {
//     const pb = getSummary(employee, "PB");
//     const rb = getSummary(employee, "RB");
//     const hike = Number(employee.appraisalRecord?.hike_amount) || 0;
//     const bonusDelta = pb.delta + rb.delta;
//     const values = [
//       employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—",
//       employee.requestRecord?.request_status || "Not submitted",
//       ...PB.map(([, , key]) => pb[key]),
//       ...PB.map(([, , key]) => rb[key]),
//       pb.committed + rb.committed,
//       pb.paid + rb.paid,
//       pb.newAmount + rb.newAmount,
//       bonusDelta,
//       hike,
//       hike + bonusDelta,
//     ];
//     return { employee, values };
//   });
//   const headings = [...PB, ...PB, ...ALL, ...BUDGET];
//   const totals = Array.from({ length: headings.length }, (_, index) =>
//     lines.reduce((sum, line) => sum + (Number(line.values[index + 2]) || 0), 0),
//   );

//   return (
//     <div className="rounded-lg border border-[#d9dee7] bg-white">
//       <div className="max-h-[calc(100dvh-202px)] min-h-[320px] overflow-auto">
//         <table className="w-full min-w-[2050px] border-separate border-spacing-0">
//           <thead className="sticky top-0 z-20">
//             <tr>
//               <th className={HEAD + " sticky top-0 left-0 z-50"} />
//               <th className={GROUP + " sticky top-0 z-40 text-center"} colSpan={2} />
//               <th className={GROUP + " sticky top-0 z-40 border-[#2f6fed]"} colSpan={6}>Performance Bonus (PB)</th>
//               <th className={GROUP + " sticky top-0 z-40 border-b-2 border-[#0f766e] bg-[#d9f0ec] text-[#115e59]"} colSpan={6}>Retention Bonus (RB)</th>
//               <th className={GROUP + " sticky top-0 z-40 border-[#64748b]"} colSpan={4}>All bonus types</th>
//               <th className={GROUP + " sticky top-0 z-40 border-[#d97706] bg-[#fdf0dc]"} colSpan={2}>Budget</th>
//             </tr>
//             <tr>
//               <th className={HEAD + " sticky top-[34px] left-0 z-50 w-[380px] min-w-[380px] max-w-[380px] text-left"}>
//                 Employee <ExceptionalFilterHeader filterKey="employee" label="Employee" /><div className="text-[10px] font-normal text-slate-500">Emp ID - Name · Designation</div>
//               </th>
//               <th className={HEAD + " sticky top-[34px] z-40"}>Status <ExceptionalFilterHeader filterKey="employment" label="Status" /><div className="text-[10px] font-normal text-slate-500">employment</div></th>
//               <th className={HEAD + " sticky top-[34px] z-40"}>Request status <ExceptionalFilterHeader filterKey="requestStatus" label="Request status" /></th>
//               {headings.map(([label, sub], index) => (
//                 <th key={index} className={HEAD + " sticky top-[34px] z-30 " + (index >= 6 && index < 12 ? "border-[#9bd5ca] bg-[#e8f6f3] text-[#115e59]" : "")}>
//                   {label} <ExceptionalFilterHeader filterKey={index < 6 ? "pb" + index : index < 12 ? "rb" + (index - 6) : index < 16 ? "all" + (index - 12) : "budget" + (index - 16)} label={label} /><div className="text-[10px] font-normal text-slate-500">{sub}</div>
//                 </th>
//               ))}
//             </tr>
//           </thead>
//           <tbody>
//             {lines.length === 0 && employees.length > 0 && <tr><td colSpan={21} className="px-4 py-8 text-center text-xs text-slate-500">No employees match the current filters.</td></tr>}
//             {lines.map(({ employee, values }, rowIndex) => (
//               <tr key={employee.empId} className={rowIndex % 2 ? "bg-[#e8edf4]" : "bg-white"}>
//                 <td className={CELL + " sticky left-0 z-10 w-[380px] min-w-[380px] max-w-[380px] text-left"} style={{ backgroundColor: rowIndex % 2 ? "#e8edf4" : "#ffffff" }}>
//                   <button type="button" onClick={() => onEmployeeInfo?.(employee)} className="text-left font-bold text-[#1559a6] hover:underline">
//                     {employee.empId} - {employee.name}
//                   </button>
//                   <div className="text-[10px] text-slate-500">{employee.designation || "—"}</div>
//                 </td>
//                 {values.map((value, index) => (
//                   <td key={index} className={CELL + (index < 2 ? " text-left" : "")}>
//                     {index >= 2 ? fmt(value) : value}
//                   </td>
//                 ))}
//               </tr>
//             ))}
//             <tr className="font-bold text-[#12304F]">
//               <td className={HEAD + " sticky left-0 z-10 text-left"}>Total · {lines.length}</td>
//               <td className={HEAD} />
//               <td className={HEAD} />
//               {totals.map((value, index) => <td key={index} className={HEAD}>{fmt(value)}</td>)}
//             </tr>
//           </tbody>
//         </table>
//       </div>
//       <p className="border-t border-[#e3e8ef] px-4 py-2 text-xs text-slate-600">
//         Showing {lines.length} of {employees.length} employees · {cycleName} · Delta = Paid + New − (Committed this FY + For This Year), only when above zero
//       </p>
//     </div>
//   );
// }

import { useTableFilters } from "@/components/employee-master/FilterableTable";
import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { ExceptionalStatusTag } from "./ExceptionalStatusTag";
import { CELL, EMP_COL_WIDTH, FOOT, FROZEN_SHADOW, GROUP, GROUP_ROW_HEIGHT, GridColumnFilter, GridColgroup, HEAD, HeadContent, NUM_COL_WIDTH, THEAD_CLASS, rowBg } from "./exceptionalGridUi";

const fmt = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const PB = [
  ["Committed this FY", "new joiners, from offer", "committed"],
  ["For This Year", "Annual", "annual"],
  ["Paid", "actual", "paid"],
  ["Due", "Annual, not paid", "due"],
  ["New", "this request", "newAmount"],
  ["Delta", "over budgeted", "delta"],
];
const ALL = [
  ["Committed this FY", "Previous-cycle bonus + to be paid", "committed"],
  ["For This Year", "Latest archived cycle", "annual"],
  ["Paid", "actual from Bonus Payout Upload", "paid"],
  ["Due", "Committed + For This Year - Paid", "due"],
];
const BUDGET = [
  ["Hike Amount", "Exceptional", "hike"],
  ["Delta", "from Exceptional budget", "budgetDelta"],
];
const STATUS_W = 112;
const REQUEST_W = 150;
const GROUP_COLORS = [
  { header: "#CFE2FF", even: "#EEF5FF", odd: "#DCEAFF", text: "#123E78" }, // Performance Bonus - blue
  { header: "#E7D9FA", even: "#F6F0FF", odd: "#EDE2FC", text: "#563080" }, // Retention Bonus - purple
  { header: "#E5EAF2", even: "#F4F6F9", odd: "#EAEFF5", text: "#334155" }, // All bonus types
  { header: "#FCE8C5", even: "#FFF8EC", odd: "#FDF0DC", text: "#854D0E" }, // Budget
];
const groupIndexForColumn = (index) => index < 6 ? 0 : index < 12 ? 1 : index < 16 ? 2 : 3;
const groupHeaderStyle = (index) => {
  const color = GROUP_COLORS[groupIndexForColumn(index)];
  return { backgroundColor: color.header, color: color.text };
};
const groupCellStyle = (index, rowIndex) => {
  const color = GROUP_COLORS[groupIndexForColumn(index)];
  return { backgroundColor: rowIndex % 2 ? color.odd : color.even };
};
const COLUMN_WIDTHS = [EMP_COL_WIDTH, STATUS_W, REQUEST_W, ...Array(18).fill(NUM_COL_WIDTH)];
const TABLE_WIDTH = COLUMN_WIDTHS.reduce((sum, width) => sum + width, 0);

export function ExceptionalConsolidatedGrid({ employees = [], cycleName, getSummary, onEmployeeInfo }) {
  // Same header filter as the Appraisal Sheet tab (funnel + Excel-style menu, text / number filters, sort).
  const statusOf = (employee) =>
    employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—";
  const num = (getter) => (employee) => Number(getter(employee)) || 0;
  const hikeOf = (employee) => Number(employee.appraisalRecord?.hike_amount) || 0;
  const bonusDeltaOf = (employee) => getSummary(employee, "PB").delta + getSummary(employee, "RB").delta;
  const allGetters = [
    (employee) => getSummary(employee, "PB").committed + getSummary(employee, "RB").committed,
    (employee) => getSummary(employee, "PB").annual + getSummary(employee, "RB").annual,
    (employee) => getSummary(employee, "PB").paid + getSummary(employee, "RB").paid,
    (employee) => getSummary(employee, "PB").due + getSummary(employee, "RB").due,
  ];
  const filterColumns = [
    { key: "exc_con_employee", label: "Employee", kind: "text", get: (employee) => employee.empId + " - " + employee.name },
    { key: "exc_con_employment", label: "Status", kind: "text", get: statusOf },
    { key: "exc_con_requestStatus", label: "Request status", kind: "text", get: (employee) => employee.requestRecord?.request_status || "Not submitted" },
    ...PB.map(([label, , field], index) => ({ key: "exc_con_pb" + index, label: "PB · " + label, kind: "number", get: num((employee) => getSummary(employee, "PB")[field]) })),
    ...PB.map(([label, , field], index) => ({ key: "exc_con_rb" + index, label: "RB · " + label, kind: "number", get: num((employee) => getSummary(employee, "RB")[field]) })),
    ...ALL.map(([label], index) => ({ key: "exc_con_all" + index, label, kind: "number", get: num(allGetters[index]) })),
    { key: "exc_con_budget0", label: "Hike Amount", kind: "number", get: num(hikeOf) },
    { key: "exc_con_budget1", label: "Budget · Delta", kind: "number", get: num((employee) => hikeOf(employee) + bonusDeltaOf(employee)) },
  ];
  const tf = useTableFilters(employees, filterColumns);
  const filteredEmployees = tf.rows;
  const filterFor = (key) => <GridColumnFilter tf={tf} col={filterColumns.find((col) => col.key === "exc_con_" + key.replace(/^exc_con_/, ""))} />;
  const lines = filteredEmployees.map((employee) => {
    const pb = getSummary(employee, "PB");
    const rb = getSummary(employee, "RB");
    const hike = Number(employee.appraisalRecord?.hike_amount) || 0;
    const bonusDelta = pb.delta + rb.delta;
    const values = [
      employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—",
      employee.requestRecord?.request_status || "Not submitted",
      ...PB.map(([, , key]) => pb[key]),
      ...PB.map(([, , key]) => rb[key]),
      ...allGetters.map((get) => get(employee)),
      hike,
      hike + bonusDelta,
    ];
    return { employee, values };
  });
  const pager = usePagination(lines);
  const pageLines = lines.slice((pager.page - 1) * pager.pageSize, pager.page * pager.pageSize);
  const headings = [...PB, ...PB, ...ALL, ...BUDGET];
  const totals = Array.from({ length: headings.length }, (_, index) =>
    lines.reduce((sum, line) => sum + (Number(line.values[index + 2]) || 0), 0),
  );

  const filterKeyOf = (index) => (index < 6 ? "pb" + index : index < 12 ? "rb" + (index - 6) : index < 16 ? "all" + (index - 12) : "budget" + (index - 16));

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-[12px] border border-[#e5e7eb] bg-white">
      <div className="exc-scroll max-h-[calc(100dvh-262px)] min-h-[320px] overflow-auto">
        <table className="table-fixed border-separate border-spacing-0" style={{ width: TABLE_WIDTH, minWidth: TABLE_WIDTH }}>
          <GridColgroup widths={COLUMN_WIDTHS} />
          <thead className={THEAD_CLASS}>
            <tr style={{ height: GROUP_ROW_HEIGHT }}>
              <th className={GROUP + " sticky top-0 left-0 z-[90] border-b-[#CBD5E1]"} style={{ height: GROUP_ROW_HEIGHT, boxShadow: FROZEN_SHADOW }} />
              <th className={GROUP + " sticky top-0 z-[60] border-b-[#CBD5E1]"} style={{ height: GROUP_ROW_HEIGHT }} colSpan={2} />
              <th className={GROUP + " sticky top-0 z-[60] border-b-[#173B63]"} style={{ height: GROUP_ROW_HEIGHT, ...groupHeaderStyle(0) }} colSpan={6}>Performance Bonus (PB)</th>
              <th className={GROUP + " sticky top-0 z-[60] border-b-[#563080]"} style={{ height: GROUP_ROW_HEIGHT, ...groupHeaderStyle(6) }} colSpan={6}>Retention Bonus (RB)</th>
              <th className={GROUP + " sticky top-0 z-[60] border-b-[#475569]"} style={{ height: GROUP_ROW_HEIGHT, ...groupHeaderStyle(12) }} colSpan={4}>All bonus types</th>
              <th className={GROUP + " sticky top-0 z-[60] border-b-[#D97706]"} style={{ height: GROUP_ROW_HEIGHT, ...groupHeaderStyle(16) }} colSpan={2}>Budget</th>
            </tr>
            <tr>
              <th className={HEAD + " sticky left-0 z-[90]"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 62, boxShadow: FROZEN_SHADOW }}>
                <HeadContent label="Employee" sub="Emp ID - Name · Designation" filter={filterFor("exc_con_employee")} minHeight={62} />
              </th>
              <th className={HEAD + " sticky z-[60]"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 62 }}>
                <HeadContent label="Status" sub="employment" filter={filterFor("exc_con_employment")} minHeight={62} />
              </th>
              <th className={HEAD + " sticky z-[60]"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 62 }}>
                <HeadContent label="Request status" filter={filterFor("exc_con_requestStatus")} minHeight={62} />
              </th>
              {headings.map(([label, sub], index) => (
                <th key={index} className={HEAD + " sticky z-[60]"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 62, ...groupHeaderStyle(index) }}>
                  <HeadContent label={label} sub={sub} filter={filterFor(filterKeyOf(index))} minHeight={62} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && employees.length > 0 && <tr><td colSpan={21} className="px-4 py-8 text-center text-xs text-slate-500">No employees match the current filters.</td></tr>}
            {pageLines.map(({ employee, values }, rowIndex) => {
              const bg = rowBg(rowIndex);
              return (
                <tr key={employee.empId} style={{ background: bg }}>
                  <td className={CELL + " sticky left-0 z-30 text-left"} style={{ backgroundColor: bg, boxShadow: FROZEN_SHADOW }}>
                    <button type="button" onClick={() => onEmployeeInfo?.(employee)} className="block max-w-full truncate text-left font-extrabold text-[#1559A6] hover:underline" title={employee.empId + " - " + employee.name}>
                      {employee.empId} - {employee.name}
                    </button>
                    <div className="mt-px truncate text-[10.5px] font-normal text-[#556880]">{employee.designation || "—"}</div>
                  </td>
                  {values.map((value, index) => (
                    <td key={index} className={CELL + (index < 2 ? " text-left" : " text-right")} style={index >= 2 ? groupCellStyle(index - 2, rowIndex) : undefined}>
                      {index === 1 ? <ExceptionalStatusTag status={value} label={value} /> : index >= 2 ? fmt(value) : value}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <td className={FOOT + " sticky bottom-0 left-0 z-40 text-left"} style={{ boxShadow: FROZEN_SHADOW }}>Total · {lines.length}</td>
              <td className={FOOT + " sticky bottom-0 z-[35]"} />
              <td className={FOOT + " sticky bottom-0 z-[35]"} />
              {totals.map((value, index) => <td key={index} className={FOOT + " sticky bottom-0 z-[35] text-right"} style={groupHeaderStyle(index)}>{fmt(value)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <ExceptionalPager pager={pager}>
        {cycleName} · Delta = Paid + New − (To be paid this FY + For This Year), only when above zero
      </ExceptionalPager>
    </div>
  );
}