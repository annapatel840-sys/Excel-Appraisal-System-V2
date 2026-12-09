const fmt = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const HEAD = "border-b border-r border-[#cbd8e8] bg-[#dfe8f3] px-3 py-2 text-right align-middle text-xs font-bold text-[#12304F]";
const CELL = "border-b border-r border-[#dce3ec] px-3 py-2 text-right text-xs tabular-nums";
const GROUP = "border-b-2 bg-[#dfe8f3] px-3 py-2 text-left text-[11px] font-bold text-[#12304F]";
const PB = [
  ["Committed this FY", "new joiners, from offer", "committed"],
  ["For This Year", "Annual", "annual"],
  ["Paid", "actual", "paid"],
  ["Due", "Annual, not paid", "due"],
  ["New", "this request", "newAmount"],
  ["Delta", "over budgeted", "delta"],
];
const ALL = [
  ["To be paid this FY", "", "committed"],
  ["Paid", "actual", "paid"],
  ["New", "this request", "newAmount"],
  ["Bonus Delta", "", "delta"],
];
const BUDGET = [
  ["Hike Amount", "Exceptional", "hike"],
  ["Delta", "from Exceptional budget", "budgetDelta"],
];

export function ExceptionalConsolidatedGrid({ employees = [], cycleName, getSummary, onEmployeeInfo }) {
  const lines = employees.map((employee) => {
    const pb = getSummary(employee, "PB");
    const rb = getSummary(employee, "RB");
    const hike = Number(employee.appraisalRecord?.hike_amount) || 0;
    const bonusDelta = pb.delta + rb.delta;
    const values = [
      employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "—",
      employee.requestRecord?.request_status || "Not submitted",
      ...PB.map(([, , key]) => pb[key]),
      ...PB.map(([, , key]) => rb[key]),
      pb.committed + rb.committed,
      pb.paid + rb.paid,
      pb.newAmount + rb.newAmount,
      bonusDelta,
      hike,
      hike + bonusDelta,
    ];
    return { employee, values };
  });
  const headings = [...PB, ...PB, ...ALL, ...BUDGET];
  const totals = Array.from({ length: headings.length }, (_, index) =>
    lines.reduce((sum, line) => sum + (Number(line.values[index + 2]) || 0), 0),
  );

  return (
    <div className="rounded-lg border border-[#d9dee7] bg-white">
      <div className="max-h-[calc(100dvh-160px)] min-h-[320px] overflow-auto">
        <table className="w-full min-w-[2050px] border-separate border-spacing-0">
          <thead className="sticky top-0 z-20">
            <tr>
              <th className={HEAD + " sticky left-0 z-30"} />
              <th className={GROUP + " text-center"} colSpan={2} />
              <th className={GROUP + " border-[#2f6fed]"} colSpan={6}>Performance Bonus (PB)</th>
              <th className={GROUP + " border-[#2f6fed]"} colSpan={6}>Retention Bonus (RB)</th>
              <th className={GROUP + " border-[#64748b]"} colSpan={4}>All bonus types</th>
              <th className={GROUP + " border-[#d97706] bg-[#fdf0dc]"} colSpan={2}>Budget</th>
            </tr>
            <tr>
              <th className={HEAD + " sticky left-0 z-30 min-w-[240px] text-left"}>
                Employee<div className="text-[10px] font-normal text-slate-500">Emp ID - Name · Designation</div>
              </th>
              <th className={HEAD}>Status<div className="text-[10px] font-normal text-slate-500">employment</div></th>
              <th className={HEAD}>Request status</th>
              {headings.map(([label, sub], index) => (
                <th key={index} className={HEAD}>
                  {label}<div className="text-[10px] font-normal text-slate-500">{sub}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ employee, values }) => (
              <tr key={employee.empId}>
                <td className={CELL + " sticky left-0 z-10 min-w-[240px] text-left"}>
                  <button type="button" onClick={() => onEmployeeInfo?.(employee)} className="font-bold text-[#1559a6] hover:underline">
                    {employee.empId} - {employee.name}
                  </button>
                  <div className="text-[10px] text-slate-500">{employee.designation || "—"}</div>
                </td>
                {values.map((value, index) => (
                  <td key={index} className={CELL + (index < 2 ? " text-left" : "")}>
                    {index >= 2 ? fmt(value) : value}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="font-bold text-[#12304F]">
              <td className={HEAD + " sticky left-0 z-10 text-left"}>Total · {lines.length}</td>
              <td className={HEAD} />
              <td className={HEAD} />
              {totals.map((value, index) => <td key={index} className={HEAD}>{fmt(value)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="border-t border-[#e3e8ef] px-4 py-2 text-xs text-slate-600">
        Showing {lines.length} employees · {cycleName} · Delta = Paid + New − (Committed this FY + For This Year), only when above zero
      </p>
    </div>
  );
}
