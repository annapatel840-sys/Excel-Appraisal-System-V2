const M = [
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
  "Jan",
  "Feb",
  "Mar",
];
const fmt = (v) =>
  v
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(v)
    : "";
const num = (v) => Number(v) || 0;
const paidState = (r) =>
  ["paid", "completed", "settled"].includes(
    String(r.payment_status || "").toLowerCase(),
  ) || Boolean(r.paid_date);
const paidOf = (r) =>
  num(r.paid_amount) || (paidState(r) ? num(r.installment_amount) : 0);
const amountOf = (r) =>
  num(r.installment_amount) || num(r.due_amount) || paidOf(r);

// Position (0 = April) in the fiscal year; -1 if unreadable or another year.
function monthIndex(value, fy) {
  const text = String(value || "").trim();
  const iso = text.match(/^(\d{4})-(\d{2})/);
  const name = iso ? "" : text.slice(0, 3).toLowerCase();
  const cal = iso
    ? Number(iso[2]) - 1
    : "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(name) / 3;
  if (!text || !Number.isInteger(cal) || cal < 0 || cal > 11) return -1;
  const index = (cal + 9) % 12;
  const yearText = iso ? iso[1] : text.match(/(\d{4}|\d{2})$/)?.[1];
  if (yearText && num(yearText) % 100 !== (fy + (index > 8 ? 1 : 0)) % 100)
    return -1;
  return index;
}

const TONE = {
  paid: "bg-[#dff3e4] text-[#14532d]",
  due: "outline outline-2 -outline-offset-2 outline-[#12304F]",
  overdue: "bg-[#fbe4e8]",
  approval: "bg-[#e0e9f8]",
  draft: "bg-[#eef0f3]",
};
const LEGEND = [
  ["due", "Due"],
  ["overdue", "Overdue"],
  ["approval", "In approval"],
  ["draft", "Draft (not sent)"],
];
const TD =
  "border-b border-r border-[#e3e8ef] px-3 py-2 text-right text-xs tabular-nums";

export function ExceptionalScheduleGrid({
  employees,
  kind,
  cycleName,
  getSummary,
}) {
  const today = new Date();
  const currentFy = today.getFullYear() - (today.getMonth() < 3 ? 1 : 0);
  const fy = num(String(cycleName).match(/20\d{2}/)?.[0]) || currentFy;
  const now = ((today.getMonth() + 9) % 12) + (currentFy - fy) * 12;
  const yy = (i) => String((fy + (i > 8 ? 1 : 0)) % 100).padStart(2, "0");

  const stateOf = (record, isRequest, status, index) => {
    if (paidState(record)) return "paid";
    if (isRequest && status !== "approved")
      return status === "in approval" ? "approval" : "draft";
    return index < now ? "overdue" : "due";
  };

  const buildRow = (label, records, isRequest, status) => {
    const cells = M.map(() => ({ amount: 0, state: "", notes: [] }));
    const unplaced = [];
    records.forEach((r) => {
      const i = monthIndex(r.payment_month, fy);
      if (i < 0) {
        unplaced.push(`${r.payment_month || "No month"}: ${fmt(amountOf(r))}`);
        return;
      }
      const state = stateOf(r, isRequest, status, i);
      cells[i].amount += amountOf(r);
      if (!cells[i].state || cells[i].state === "paid") cells[i].state = state;
      cells[i].notes.push(
        `${label} · ${fmt(amountOf(r))} · ${r.payment_status || "No status saved"}`,
      );
    });
    const stated = Math.max(
      0,
      ...records.map((r) => num(r.annual_amount) || num(r.committed_amount)),
    );
    const eligible = stated || records.reduce((s, r) => s + amountOf(r), 0);
    const paid = records.reduce((s, r) => s + paidOf(r), 0);
    return {
      label,
      cells,
      unplaced,
      eligible,
      paid,
      pending: Math.max(0, eligible - paid),
    };
  };

  const total = (rows) => ({
    cells: M.map((_, i) => ({
      amount: rows.reduce((s, r) => s + r.cells[i].amount, 0),
    })),
    eligible: rows.reduce((s, r) => s + r.eligible, 0),
    paid: rows.reduce((s, r) => s + r.paid, 0),
    pending: rows.reduce((s, r) => s + r.pending, 0),
  });

  const groups = employees.map((employee) => {
    const s = getSummary(employee, kind);
    const status = String(
      employee.requestRecord?.request_status || "",
    ).toLowerCase();
    const rows = [
      s.committedRecords.length &&
        buildRow(
          s.committedRecords[0].source || "Committed",
          s.committedRecords,
          false,
          status,
        ),
      s.annualRecords.length &&
        buildRow(
          s.annualRecords[0].source || "Annual",
          s.annualRecords,
          false,
          status,
        ),
      s.requestRecords.length &&
        buildRow("This request", s.requestRecords, true, status),
    ].filter(Boolean);
    return { employee, rows, sum: total(rows) };
  });
  const grand = total(groups.flatMap((g) => g.rows));

  const sumCells = (sum) => (
    <>
      {sum.cells.map((c, i) => (
        <td key={i} className={TD}>
          {fmt(c.amount)}
        </td>
      ))}
      <td className={TD}>{fmt(sum.paid)}</td>
      <td className={TD}>{fmt(sum.pending)}</td>
    </>
  );

  return (
    <div className="overflow-auto rounded-lg border border-[#d9dee7] bg-white">
      <div className="flex flex-wrap items-center gap-4 px-4 py-2 text-xs text-slate-600">
        {LEGEND.map(([key, label]) => (
          <span key={key} className="flex items-center gap-2">
            <i className={"size-3 " + TONE[key]} />
            {label}
          </span>
        ))}
        <span className="ml-auto">
          FY {fy}-{String((fy + 1) % 100).padStart(2, "0")} · hover a cell for
          details
        </span>
      </div>
      <table className="w-full min-w-[1500px] border-collapse">
        <thead className="bg-[#f4f6f9] text-slate-700">
          <tr>
            <th className={TD + " text-left"}>Employee</th>
            <th className={TD + " text-left"}>Source</th>
            <th className={TD}>Eligible</th>
            {M.map((m, i) => (
              <th key={m} className={TD + (i === now ? " bg-[#e0e9f8]" : "")}>
                {m}-{yy(i)}
              </th>
            ))}
            <th className={TD}>Paid</th>
            <th className={TD}>Yet to be paid</th>
          </tr>
        </thead>
        {groups.map(({ employee, rows, sum }) => (
          <tbody key={employee.empId}>
            {rows.map((row, r) => (
              <tr key={row.label}>
                {r === 0 && (
                  <td
                    rowSpan={rows.length + 1}
                    className={
                      TD + " text-left align-top font-semibold text-[#1559a6]"
                    }
                  >
                    {employee.empId} - {employee.name}
                  </td>
                )}
                <td className={TD + " text-left"}>
                  {row.label}
                  {row.unplaced.length > 0 && (
                    <div className="text-[10px] text-amber-700">
                      Outside grid: {row.unplaced.join(", ")}
                    </div>
                  )}
                </td>
                <td className={TD}>{fmt(row.eligible)}</td>
                {row.cells.map((c, i) => (
                  <td
                    key={i}
                    title={c.notes.join("\n")}
                    className={`${TD} ${TONE[c.state] || ""}`}
                  >
                    {fmt(c.amount)}
                  </td>
                ))}
                <td className={TD}>{fmt(row.paid)}</td>
                <td className={TD}>{fmt(row.pending)}</td>
              </tr>
            ))}
            <tr className="bg-[#f8fafc] font-semibold">
              {rows.length === 0 && (
                <td className={TD + " text-left"}>
                  {employee.empId} - {employee.name}
                </td>
              )}
              <td className={TD + " text-left"}>Employee total</td>
              <td className={TD}>{fmt(sum.eligible)}</td>
              {sumCells(sum)}
            </tr>
          </tbody>
        ))}
        <tfoot className="bg-[#f1f5f9] font-bold text-[#12304F]">
          <tr>
            <td className={TD} />
            <td className={TD} />
            <td className={TD}>{fmt(grand.eligible)}</td>
            {sumCells(grand)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
