const fmt = (v) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
    Number(v) || 0,
  );
const BONUS = [
  ["For This Year", "Annual", "annual"],
  ["Paid", "actual", "paid"],
  ["Due", "Annual, not paid", "due"],
  ["New", "this request", "newAmount"],
  ["Delta", "over budgeted", "delta"],
];
const COLS = [["Committed", "this FY", "committed"], ...BONUS];
const ALL = [
  ["To be paid this FY", ""],
  ["Paid", "actual"],
  ["New", "this request"],
  ["Bonus Delta", ""],
];
const BUDGET = [
  ["Hike Amount", "Exceptional"],
  ["Delta", "from Exceptional budget"],
];
const TH =
  "border-b border-r border-[#d5deea] bg-[#dfe8f3] px-3 py-2 text-right align-middle text-xs font-bold text-[#12304F]";
const TD =
  "border-b border-r border-[#e3e8ef] px-3 py-2 text-right text-[13px] tabular-nums";
const GROUP =
  "px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-[#12304F] border-b-2 ";

export function ExceptionalConsolidatedGrid({
  employees,
  cycleName,
  getSummary,
  onEmployeeInfo,
}) {
  const lines = employees.map((employee) => {
    const pb = getSummary(employee, "PB");
    const rb = getSummary(employee, "RB");
    const hike = Number(employee.appraisalRecord.hike_amount) || 0;
    const delta = pb.delta + rb.delta;
    const values = [
      ...COLS.map(([, , f]) => pb[f]),
      ...COLS.map(([, , f]) => rb[f]),
      pb.committed + rb.committed,
      pb.paid + rb.paid,
      pb.newAmount + rb.newAmount,
      delta,
      hike,
      hike + delta,
    ];
    return { employee, values };
  });
  const width = COLS.length * 2 + ALL.length + BUDGET.length;
  const totals = Array.from({ length: width }, (_, i) =>
    lines.reduce((s, l) => s + (Number(l.values[i]) || 0), 0),
  );
  const heads = [...COLS, ...COLS, ...ALL, ...BUDGET];

  return (
    <div className="rounded-xl border border-[#d9dee7] bg-white">
      <div className="min-h-[320px] overflow-auto">
        <table className="w-full min-w-[2100px] border-separate border-spacing-0">
          <thead>
            <tr>
              <th className={TH + " sticky left-0 z-10"} />
              <th
                colSpan={6}
                className={GROUP + "border-[#2f6fed] bg-[#dfe8f3]"}
              >
                Performance Bonus (PB)
              </th>
              <th
                colSpan={6}
                className={GROUP + "border-[#2f6fed] bg-[#dfe8f3]"}
              >
                Retention Bonus (RB)
              </th>
              <th
                colSpan={4}
                className={GROUP + "border-[#475569] bg-[#dfe8f3]"}
              >
                All bonus types
              </th>
              <th
                colSpan={2}
                className={GROUP + "border-[#d97706] bg-[#fdf0dc]"}
              >
                Budget
              </th>
            </tr>
            <tr>
              <th
                className={TH + " sticky left-0 z-10 min-w-[250px] !text-left"}
              >
                Employee
                <div className="text-[11px] font-normal text-slate-500">
                  Emp ID - Name · Designation
                </div>
              </th>
              {heads.map(([label, sub], i) => (
                <th key={i} className={TH}>
                  {label}
                  <div className="text-[11px] font-normal text-slate-500">
                    {sub}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ employee, values }) => (
              <tr key={employee.empId} className="hover:bg-[#f5f8fc]">
                <td className={TD + " sticky left-0 bg-white !text-left"}>
                  <button
                    type="button"
                    onClick={() => onEmployeeInfo?.(employee)}
                    className="font-bold text-[#1559a6]"
                  >
                    {employee.empId} - {employee.name}
                  </button>
                  <div className="text-[11px] text-slate-500">
                    {employee.designation}
                  </div>
                </td>
                {values.map((v, i) => (
                  <td
                    key={i}
                    className={
                      TD +
                      (!v && (i === 5 || i === 11 || i === 15)
                        ? " text-slate-400"
                        : "")
                    }
                  >
                    {fmt(v)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="font-bold text-[#12304F]">
              <td className={TD + " sticky left-0 bg-[#dfe8f3] !text-left"}>
                Total · {lines.length}
              </td>
              {totals.map((v, i) => (
                <td key={i} className={TD + " bg-[#dfe8f3]"}>
                  {fmt(v)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="border-t border-[#e3e8ef] px-4 py-2 text-xs text-slate-600">
        Showing {lines.length} employees · {cycleName} · Delta = Paid + New −
        (to be paid this FY + for This Year), only when above zero
      </p>
    </div>
  );
}
