import { useMemo, useState } from "react";

import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";
import { appraisalStatusOf } from "./exceptional-status";

const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const TYPES = [
  ["PB", "Performance Bonus (PB)"],
  ["RB", "Retention Bonus (RB)"],
];
const fmt = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const monthKey = (value) => {
  const text = String(value || "").trim().slice(0, 3);
  return FY_MONTHS.find((month) => month.toLowerCase() === text.toLowerCase()) || "";
};
const isPaidRecord = (record) =>
  ["paid", "completed", "settled"].includes(String(record?.payment_status || "").trim().toLowerCase()) ||
  Boolean(record?.paid_date);

// Colours from the reference: green paid, blue due, amber short, grey hold.
const CELL_BG = { Paid: "#EEF8F1", Due: "#FFF8EB", Short: "#FEF2F2", Hold: "#F6F7F9" };
const MARK = {
  Paid: { text: "✓ paid", color: "#15803D" },
  Short: { text: "short", color: "#B7791F" },
  Due: { text: "due", color: "#2f6fed" },
  Hold: { text: "hold", color: "#6B7280" },
};

const HEAD = "border-b border-r border-[#c9d8ec] bg-[#DFE8F3] px-3 py-2 align-middle text-xs font-bold text-[#102A43]";
const CELL = "border-b border-r border-[#dde3ec] px-3 py-2 align-top text-xs font-semibold tabular-nums text-[#111827]";

// One dated payment line: { type, month, amount, status, source }
function linesFor(employee, getSummary) {
  const appraisalApproved = appraisalStatusOf(employee) === "Approved";
  const out = [];
  TYPES.forEach(([type]) => {
    const summary = getSummary(employee, type);
    [...summary.committedRecords, ...summary.annualRecords].forEach((record) => {
      const month = monthKey(record.payment_month);
      if (!month) return;
      const amount =
        Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.paid_amount) || 0;
      if (!amount) return;
      const status = isPaidRecord(record) ? "Paid" : Number(record.paid_amount) > 0 ? "Short" : "Due";
      out.push({ type, month, amount, status, source: record.source || "Annual" });
    });
    // New amounts are on hold until the Exceptional appraisal is approved;
    // they are not part of the payable totals.
    summary.requestRecords.forEach((record) => {
      const month = monthKey(record.payment_month);
      if (!month) return;
      const amount = Number(record.installment_amount) || Number(record.new_request_amount) || 0;
      if (!amount) return;
      const status = !appraisalApproved ? "Hold" : isPaidRecord(record) ? "Paid" : "Due";
      out.push({ type, month, amount, status, source: "Exceptional request" });
    });
  });
  return out;
}

function exportDueCsv(rows, cycleName) {
  const lines = [["Emp ID", "Name", "Bonus type", "Payment month", "Amount due", "Source"]];
  rows.forEach(({ employee, lines: items }) => {
    items
      .filter((item) => item.status === "Due")
      .forEach((item) =>
        lines.push([employee.empId, employee.name, item.type, item.month, item.amount, item.source]),
      );
  });
  if (lines.length === 1) return false;
  const csv = lines
    .map((row) => row.map((cell) => '"' + String(cell ?? "").replace(/"/g, '""') + '"').join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "Payroll due - " + String(cycleName || "Exceptional").replace(/[^A-Za-z0-9 ._-]/g, "") + ".csv";
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

// 5th tab (HR): who is paid what, in which month. One row per employee, one
// column per bonus type and month. Read-only: amounts come from
// Exceptional_Bonus_Details.
export function ExceptionalPayoutGrid({ employees = [], cycleName, getSummary, onEmployeeInfo }) {
  const [monthFilter, setMonthFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [notice, setNotice] = useState("");

  const allRows = useMemo(
    () => employees.map((employee) => ({ employee, lines: linesFor(employee, getSummary) })).filter((row) => row.lines.length),
    [employees, getSummary],
  );
  // Columns depend on the data only, so they stay put while the filters change.
  const groups = useMemo(
    () =>
      TYPES.map(([type, name]) => ({
        type,
        name,
        months: FY_MONTHS.filter((month) => allRows.some((row) => row.lines.some((line) => line.type === type && line.month === month))),
      })).filter((group) => group.months.length),
    [allRows],
  );

  const matches = (line) =>
    (!monthFilter || line.month === monthFilter) && (!typeFilter || line.type === typeFilter) && (!statusFilter || line.status === statusFilter);
  const scopedRows = useMemo(
    () => allRows.map((row) => ({ ...row, lines: row.lines.filter(matches) })).filter((row) => row.lines.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allRows, monthFilter, typeFilter, statusFilter],
  );
  const filteredRows = useExceptionalTableFilters(
    scopedRows,
    (row, key) => (key === "employee" ? [row.employee.empId, row.employee.name, row.employee.designation].join(" ") : ""),
    (row, key) => (key === "employee" ? row.employee.empId + " - " + row.employee.name : undefined),
  );
  const pager = usePagination(filteredRows);

  const sumOf = (items, predicate = () => true) => items.filter(predicate).reduce((sum, line) => sum + line.amount, 0);
  const everyLine = filteredRows.flatMap((row) => row.lines);
  const totals = {
    paid: sumOf(everyLine, (l) => l.status === "Paid" || l.status === "Short"),
    due: sumOf(everyLine, (l) => l.status === "Due"),
    hold: sumOf(everyLine, (l) => l.status === "Hold"),
  };
  const statusOf = (items) => {
    const seen = new Set(items.map((item) => item.status));
    return seen.has("Short") ? "Short" : seen.has("Due") ? "Due" : seen.has("Paid") ? "Paid" : "Hold";
  };
  const cellLines = (row, type, month) => row.lines.filter((line) => line.type === type && line.month === month);
  const counted = (items) => items.filter((line) => line.status !== "Hold");
  const columnCount = 2 + groups.reduce((sum, group) => sum + group.months.length + 1, 0) + 1;

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-[#e5e7eb] bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#e5e7eb] px-3 py-2 text-xs text-[#4b5563]">
        <label className="flex items-center gap-1.5">
          Payout month
          <select value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="h-8 rounded-md border border-[#d1d5db] bg-white px-2">
            <option value="">All</option>
            {FY_MONTHS.map((month) => <option key={month} value={month}>{month}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Type
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="h-8 rounded-md border border-[#d1d5db] bg-white px-2">
            <option value="">All</option>
            {TYPES.map(([type]) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          Status
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded-md border border-[#d1d5db] bg-white px-2">
            <option value="">All</option>
            {["Due", "Paid", "Short", "Hold"].map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <div className="flex min-w-[300px] flex-1">
          {[["Paid", totals.paid, "#102a43"], ["Due", totals.due, "#102a43"], ["On hold (not approved)", totals.hold, "#b54708"]].map(([label, value, color], index) => (
            <div key={label} className={"flex-1 px-2 text-center " + (index ? "border-l border-[#e3e9ec]" : "")}>
              <span className="block text-[10px] text-[#3e4c59]">{label}</span>
              <strong className="block text-sm font-bold tabular-nums" style={{ color }}>{fmt(value)}</strong>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setNotice(exportDueCsv(filteredRows, cycleName) ? "" : "Nothing due for this selection.")}
          className="h-8 rounded-md border border-[#17365d] bg-[#17365d] px-3 text-xs font-semibold text-white hover:bg-[#123056]"
        >
          Export payroll file
        </button>
        {notice && <span role="status" className="text-[#b54708]">{notice}</span>}
      </div>
      <div className="max-h-[calc(100dvh-310px)] min-h-[320px] overflow-auto">
        <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: 380 + groups.reduce((sum, group) => sum + (group.months.length + 1) * 112, 0) + 112 }}>
          <thead className="sticky top-0 z-20">
            <tr>
              <th className={HEAD + " sticky top-0 left-0 z-50 border-b-[3px] border-b-[#CBD5E1]"} />
              <th className={HEAD + " sticky top-0 z-40 border-b-[3px] border-b-[#CBD5E1]"} />
              {groups.map((group, index) => (
                <th
                  key={group.type}
                  colSpan={group.months.length + 1}
                  className={HEAD + " sticky top-0 z-40 border-b-[3px] text-center text-[11px] font-extrabold uppercase tracking-[0.05em] " + (index ? "border-b-[#2F6FED]" : "border-b-[#173B63]")}
                >
                  {group.name}
                </th>
              ))}
              <th className={HEAD + " sticky top-0 z-40 border-b-[3px] border-b-[#CBD5E1]"} />
            </tr>
            <tr>
              <th className={HEAD + " sticky top-[34px] left-0 z-50 w-[300px] min-w-[300px] max-w-[300px] text-left"}>
                Employee <ExceptionalFilterHeader filterKey="employee" label="Employee" />
                <div className="text-[10px] font-normal text-[#556880]">Emp ID - Name · Designation</div>
              </th>
              <th className={HEAD + " sticky top-[34px] z-30 text-left"}>Covered by</th>
              {groups.map((group) => [
                ...group.months.map((month) => {
                  const monthTotal = sumOf(everyLine, (l) => l.type === group.type && l.month === month && l.status !== "Hold");
                  return (
                    <th key={group.type + month} className={HEAD + " sticky top-[34px] z-30 text-right"}>
                      {month}
                      <div className="text-[10.5px] font-semibold text-[#556880]">{fmt(monthTotal)}</div>
                    </th>
                  );
                }),
                <th key={group.type + "-total"} className={HEAD + " sticky top-[34px] z-30 bg-[#F3F6FA] text-right"}>{group.type} total</th>,
              ])}
              <th className={HEAD + " sticky top-[34px] z-30 bg-[#F3F6FA] text-right"}>Total</th>
            </tr>
          </thead>
          <tbody>
            {!pager.total && (
              <tr><td colSpan={columnCount} className="px-4 py-8 text-center text-xs text-slate-500">No payments for this selection.</td></tr>
            )}
            {pager.pageRows.map((row, rowIndex) => {
              const bg = rowIndex % 2 ? "#E8EDF4" : "#ffffff";
              const rowTotal = sumOf(counted(row.lines));
              const covered = row.lines.some((line) => line.source === "Exceptional request")
                ? "Annual + Exceptional"
                : row.lines.some((line) => /joiner|offer|committed/i.test(line.source))
                  ? "New joiner offer"
                  : "Annual";
              return (
                <tr key={row.employee.empId} style={{ background: bg }}>
                  <td className={CELL + " sticky left-0 z-10 w-[300px] min-w-[300px] max-w-[300px] text-left"} style={{ backgroundColor: bg }}>
                    <button type="button" onClick={() => onEmployeeInfo?.(row.employee)} className="text-left font-extrabold text-[#1559A6] hover:underline">
                      {row.employee.empId} - {row.employee.name}
                    </button>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{row.employee.designation || "—"}</div>
                  </td>
                  <td className={CELL + " text-left font-normal text-[#556880]"}>{covered}</td>
                  {groups.map((group) => {
                    const typeLines = row.lines.filter((line) => line.type === group.type);
                    return [
                      ...group.months.map((month) => {
                        const items = cellLines(row, group.type, month);
                        const live = counted(items);
                        const hold = items.filter((line) => line.status === "Hold");
                        const status = live.length ? statusOf(live) : hold.length ? "Hold" : "";
                        return (
                          <td
                            key={group.type + month}
                            className={CELL + " text-right"}
                            style={{ background: status ? CELL_BG[status] : undefined }}
                            title={items.map((line) => `${line.source}: ${fmt(line.amount)} (${line.status})`).join("\n")}
                          >
                            {live.length ? (
                              <>
                                {fmt(sumOf(live))}
                                <i className="block text-[10px] font-extrabold not-italic uppercase tracking-[0.03em]" style={{ color: MARK[status].color }}>{MARK[status].text}</i>
                              </>
                            ) : hold.length ? null : <span className="font-normal text-[#556880]">–</span>}
                            {hold.length > 0 && (
                              <>
                                <span className="block text-[10px] font-normal text-[#556880]">New {fmt(sumOf(hold))}</span>
                                <i className="block text-[10px] font-extrabold not-italic uppercase" style={{ color: MARK.Hold.color }}>{MARK.Hold.text}</i>
                              </>
                            )}
                          </td>
                        );
                      }),
                      <td key={group.type + "-total"} className={CELL + " bg-[#F3F6FA] text-right font-extrabold"}>
                        {sumOf(counted(typeLines)) ? fmt(sumOf(counted(typeLines))) : "–"}
                      </td>,
                    ];
                  })}
                  <td className={CELL + " bg-[#F3F6FA] text-right font-extrabold"}>{fmt(rowTotal)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-extrabold text-[#102A43]">
              <td className={HEAD + " sticky bottom-0 left-0 z-30 text-left"}>{filteredRows.length} employees</td>
              <td className={HEAD + " sticky bottom-0 z-20"} />
              {groups.map((group) => [
                ...group.months.map((month) => (
                  <td key={group.type + month} className={HEAD + " sticky bottom-0 z-20 text-right"}>{fmt(sumOf(everyLine, (l) => l.type === group.type && l.month === month && l.status !== "Hold"))}</td>
                )),
                <td key={group.type + "-total"} className={HEAD + " sticky bottom-0 z-20 text-right"}>{fmt(sumOf(everyLine, (l) => l.type === group.type && l.status !== "Hold"))}</td>,
              ])}
              <td className={HEAD + " sticky bottom-0 z-20 text-right"}>{fmt(sumOf(everyLine, (l) => l.status !== "Hold"))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <ExceptionalPager pager={pager}>
        <span className="mr-1 rounded bg-[#EEF1F5] px-1.5 py-px text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#556880]">Phase 2</span>
        {cycleName} · green paid, blue due, amber short, grey on hold · “New … hold” is the new amount in this request; it is not in the totals until approved
      </ExceptionalPager>
    </div>
  );
}