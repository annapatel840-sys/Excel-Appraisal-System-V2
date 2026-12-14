import { useMemo, useState } from "react";

import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { useTableFilters } from "@/components/employee-master/FilterableTable";
import { GridColumnFilter } from "./exceptionalGridUi";
import { appraisalStatusOf } from "./exceptional-status";

// PB / RB tabs as an Excel-style month grid (reference "bgrid51"): one row per
// source, Apr...Mar columns, coloured cells, "Employee total" under each
// employee and "Month total (payroll)" in the footer. HR can click a cell to
// record what payroll actually paid.
const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const fmt = (value) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);

const STATE = {
  paid: { label: "Paid", bg: "#dff3e6", color: "#14532d" },
  part: { label: "Partly paid", bg: "#fff1d6", color: "#7a4a00" },
  due: { label: "Due", bg: "#ffffff", color: "#1d3b5c", ring: true, bold: true },
  over: { label: "Overdue", bg: "#fde4e1", color: "#9b1c1c", bold: true },
  inappr: { label: "In approval", bg: "#e3ecfa", color: "#1d3b5c" },
  draft: { label: "Draft (not sent)", bg: "#eef1f5", color: "#6b7385", italic: true },
};
const LEGEND = ["paid", "part", "due", "over", "inappr", "draft"];

const monthKey = (value) => {
  const text = String(value || "").trim().slice(0, 3).toLowerCase();
  return FY_MONTHS.find((month) => month.toLowerCase() === text) || "";
};
const isPaidRecord = (record) =>
  ["paid", "completed", "settled"].includes(String(record?.payment_status || "").trim().toLowerCase()) || Boolean(record?.paid_date);
const amountOf = (record) =>
  Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.committed_amount) || Number(record.paid_amount) || 0;

function fyLabels() {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const labels = {};
  FY_MONTHS.forEach((month, index) => {
    labels[month] = month + "-" + String((index < 9 ? start : start + 1) % 100).padStart(2, "0");
  });
  const currentIndex = FY_MONTHS.indexOf(now.toLocaleString("en-US", { month: "short" }));
  return { labels, currentIndex };
}

function sourceRows(employee, kind, getSummary, currentIndex) {
  const summary = getSummary(employee, kind);
  const rows = [];
  const fromRecords = (records, src) => {
    const cells = {};
    const eligibleBySource = new Map();
    records.forEach((record) => {
      const source = String(record.source || src);
      const eligibleValue = [
        record.committed_amount,
        record.eligible_amount,
        record.annual_amount,
        record.due_amount,
        record.installment_amount,
      ].map(Number).find((value) => Number.isFinite(value) && value > 0) || 0;
      eligibleBySource.set(source, Math.max(eligibleBySource.get(source) || 0, eligibleValue));
      const month = monthKey(record.payment_month);
      if (!month) return;
      const amount = amountOf(record);
      if (!amount) return;
      const paid = isPaidRecord(record) ? amount : Math.min(amount, Number(record.paid_amount) || 0);
      const index = FY_MONTHS.indexOf(month);
      const state = paid >= amount ? "paid" : paid > 0 ? "part" : index < currentIndex ? "over" : "due";
      const cell = cells[month] || { amount: 0, paid: 0, state, record };
      cell.amount += amount;
      cell.paid += paid;
      cell.state = cell.paid >= cell.amount ? "paid" : cell.paid > 0 ? "part" : state;
      cells[month] = cell;
    });
    const eligible = [...eligibleBySource.values()].reduce((sum, value) => sum + value, 0);
    if (Object.keys(cells).length || eligible > 0) rows.push({ src, cells, eligible });
  };
  fromRecords(summary.annualRecords, "For this year");
  fromRecords(summary.committedRecords, "Committed this FY");
  const appraisal = appraisalStatusOf(employee);
  const requestState = appraisal === "Approved" ? "due" : appraisal === "In approval" ? "inappr" : appraisal === "Draft" || appraisal === "Sent back" ? "draft" : "";
  if (requestState) {
    const cells = {};
    summary.requestRecords.forEach((record) => {
      const month = monthKey(record.payment_month);
      const amount = Number(record.installment_amount) || Number(record.new_request_amount) || 0;
      if (!month || !amount) return;
      cells[month] = { amount: (cells[month]?.amount || 0) + amount, paid: 0, state: requestState };
    });
    if (Object.keys(cells).length) {
      rows.push({ src: "Exceptional · " + (employee.requestRecord?.request_reason || employee.appraisalRecord?.reason || "this request"), cells, eligible: 0, request: true });
    }
  }
  return rows;
}

const HEAD = "sticky top-0 z-[60] border-b border-r border-[#c9d8ec] bg-[#dfe8f3] px-2 py-2 text-left text-[12px] font-semibold text-[#102a43] whitespace-nowrap";
// Sticky offsets follow the live column widths (the resize helper updates these CSS variables),
// so the Paid / Yet to be paid columns can never slide over Employee / Source.
const SRC_LEFT = "var(--col-left-1, 230px)";
const PAID_RIGHT = "var(--col-right-15, 124px)";
// Frozen body cells (z-30) stay below the header (<thead> is z-[100]) so they never climb over the labels.
const STK = (extra) => ({ position: "sticky", zIndex: 30, ...extra });
const FROZEN_SHADOW_L = "6px 0 8px -6px rgba(16,42,67,.25)";
const FROZEN_SHADOW_R = "-6px 0 8px -6px rgba(16,42,67,.25)";
const TD = "border-b border-r border-[#dde3ec] bg-white px-2 py-1.5 align-middle text-[12.25px] whitespace-nowrap";

function RecordPopover({ target, onCancel, onSave }) {
  const [mode, setMode] = useState("full");
  const [amount, setAmount] = useState("");
  const [remark, setRemark] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    let paid = target.amount;
    if (mode === "part") {
      paid = Number(String(amount).replace(/[^0-9.]/g, ""));
      if (!paid || paid >= target.amount) return setError("Enter the amount paid (less than " + fmt(target.amount) + ")");
      if (!remark.trim()) return setError("Add a remark for a partly paid month");
    }
    if (mode === "none") paid = 0;
    onSave({ mode, paid, remark: remark.trim() });
  };
  return (
    <div
      role="dialog"
      aria-label="Record payment"
      className="fixed z-[90] flex w-[270px] flex-col gap-1.5 rounded-[10px] border border-[#dce3ec] bg-white p-3 text-[12.5px] shadow-[0_12px_30px_rgba(15,23,42,.2)]"
      style={{ left: target.left, top: target.top }}
    >
      <b className="text-[#102a43]">{target.name} · {target.kind} · {target.monthLabel}</b>
      <div className="mb-0.5 text-[11.5px] text-[#6b7385]">Due {fmt(target.amount)}{target.paid ? " · recorded " + fmt(target.paid) : ""}</div>
      {[["full", "Paid in full"], ["part", "Partly paid"], ["none", "Not paid"]].map(([value, label]) => (
        <label key={value} className="flex cursor-pointer items-center gap-2">
          <input type="radio" name="record-payment" checked={mode === value} onChange={() => { setMode(value); setError(""); }} /> {label}
        </label>
      ))}
      <input className="h-[30px] rounded-[5px] border border-[#cfd6e0] px-2 text-right text-[12.5px] disabled:opacity-50" placeholder="Amount paid" inputMode="numeric" disabled={mode !== "part"} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <input className="h-[30px] rounded-[5px] border border-[#cfd6e0] px-2 text-right text-[12.5px]" placeholder="Remark (required for partly paid)" value={remark} onChange={(e) => setRemark(e.target.value)} />
      {error ? <p className="text-[11.5px] font-semibold text-[#B42318]">{error}</p> : null}
      <div className="mt-1 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-8 rounded-md border border-[#17365d] bg-white px-3 text-xs font-bold text-[#17365d]">Cancel</button>
        <button type="button" onClick={submit} className="h-8 rounded-md border border-[#17365d] bg-[#17365d] px-3 text-xs font-bold text-white">Save</button>
      </div>
    </div>
  );
}

export function ExceptionalMonthGrid({ employees = [], kind, cycleName, getSummary, onEmployeeInfo, canRecordPayment = false, onSave }) {
  const { labels, currentIndex } = useMemo(fyLabels, []);
  const [popover, setPopover] = useState(null);

  const allRows = useMemo(
    () => employees.map((employee) => {
      const rows = sourceRows(employee, kind, getSummary, currentIndex);
      // The Eligible column is sourced from the prior-cycle / committed bonus
      // ledger, not from the uploaded payout file. It remains visible even if
      // no payment month has been scheduled for that employee yet.
      if (!rows.length) {
        const summary = getSummary(employee, kind);
        rows.push({
          src: "No " + kind + " records yet",
          cells: {},
          eligible: (Number(summary.committed) || 0) + (Number(summary.annual) || 0),
          empty: true,
        });
      }
      return { employee, rows };
    }),
    [employees, kind, getSummary, currentIndex],
  );
  // Same header filter as the Appraisal Sheet tab (funnel + Excel-style menu, text / number filters, sort).
  const totalsOf = (entry) => {
    let eligible = 0;
    let paid = 0;
    entry.rows.forEach((row) => {
      eligible += Number(row.eligible) || 0;
      FY_MONTHS.forEach((month) => {
        if (row.cells[month]) paid += row.cells[month].paid;
      });
    });
    return { eligible, paid, due: eligible - paid };
  };
  const filterColumns = [
    { key: "exc_pbrb_employee", label: "Employee", kind: "text", get: (entry) => entry.employee.empId + " - " + entry.employee.name },
    { key: "exc_pbrb_source", label: "Source", kind: "text", get: (entry) => entry.rows.map((row) => row.src).join(" + ") },
    { key: "exc_pbrb_eligible", label: "Eligible", kind: "number", get: (entry) => totalsOf(entry).eligible },
    { key: "exc_pbrb_paid", label: "Paid", kind: "number", get: (entry) => totalsOf(entry).paid },
    { key: "exc_pbrb_due", label: "Yet to be paid", kind: "number", get: (entry) => totalsOf(entry).due },
    ...FY_MONTHS.map((month) => ({
      key: "exc_pbrb_m_" + month,
      label: labels[month],
      kind: "number",
      get: (entry) => {
        const cells = entry.rows.map((row) => row.cells[month]).filter(Boolean);
        return cells.length ? cells.reduce((sum, cell) => sum + cell.amount, 0) : null;
      },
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
  let totalEligible = 0;
  let totalPaid = 0;
  filtered.forEach((entry) => entry.rows.forEach((row) => {
    totalEligible += Number(row.eligible) || 0;
    FY_MONTHS.forEach((month) => { if (row.cells[month]) { monthTotals[month] += row.cells[month].amount; totalPaid += row.cells[month].paid; } });
  }));

  const openRecord = (event, entry, row, month) => {
    if (!canRecordPayment || row.request) return;
    const cell = row.cells[month];
    const rect = event.currentTarget.getBoundingClientRect();
    const left = Math.min(window.innerWidth - 290, Math.max(8, rect.left));
    let top = rect.bottom + 6;
    if (top + 240 > window.innerHeight) top = Math.max(8, rect.top - 246);
    setPopover({ entry, row, month, cell, left, top, name: entry.employee.name, kind, monthLabel: labels[month], amount: cell.amount, paid: cell.paid });
  };
  const saveRecord = ({ mode, paid, remark }) => {
    const { entry, cell, month } = popover;
    const record = cell.record || {};
    const today = new Date().toISOString().slice(0, 10);
    onSave?.("BONUS", {
      records: [{
        emp_id: entry.employee.empId,
        record_type: kind,
        bonus_type: kind,
        source: record.source || "Annual",
        ...(record.installment_no ? { installment_no: Number(record.installment_no) } : {}),
        payment_month: month,
        installment_amount: cell.amount,
        paid_amount: paid,
        payment_status: mode === "full" ? "Paid" : mode === "part" ? "Partial" : "Due",
        paid_date: mode === "full" ? today : "",
        ...(remark ? { remarks: remark } : {}),
      }],
    });
    setPopover(null);
  };

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-[#e5e7eb] bg-white">
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-b border-[#e3e8ef] px-3 py-2 text-[11.5px] text-[#374151]">
        {LEGEND.map((key) => (
          <span key={key} className="flex items-center">
            <i className="mr-1.5 inline-block h-3 w-3.5 rounded-sm border border-[#cfd6e0]" style={{ background: STATE[key].bg, boxShadow: STATE[key].ring ? "inset 0 0 0 2px #1d3b5c" : undefined }} />
            {STATE[key].label}
          </span>
        ))}
        <span className="ml-auto text-[#6b7385]">FY · hover a cell for details{canRecordPayment ? " · click a cell to record payment" : ""}</span>
      </div>
      <div className="exc-scroll max-h-[calc(100dvh-300px)] min-h-[260px] overflow-auto">
        <table className="table-fixed border-separate border-spacing-0 text-xs" style={{ width: 230 + 196 + 112 + 12 * 76 + 112 + 124 }}>
          <colgroup>
            <col style={{ width: 230 }} /><col style={{ width: 196 }} /><col style={{ width: 112 }} />
            {FY_MONTHS.map((month) => <col key={month} style={{ width: 76 }} />)}
            <col style={{ width: 112 }} /><col style={{ width: 124 }} />
          </colgroup>
          <thead className="sticky top-0 z-[100]">
            <tr>
              <th className={HEAD + " left-0 z-[90]"}>{headCell("Employee", "employee")}</th>
              <th className={HEAD + " z-[90]"} style={{ left: SRC_LEFT, borderRight: "2px solid #b8c4d6", boxShadow: FROZEN_SHADOW_L }}>{headCell("Source", "source")}</th>
              <th className={HEAD}>{headCell("Eligible", "eligible")}</th>
              {FY_MONTHS.map((month, index) => (
                <th key={month} className={HEAD + " text-center"} style={index === currentIndex ? { background: "#e3ecfa", color: "#1d3b5c" } : undefined}>{headCell(labels[month], "m_" + month)}</th>
              ))}
              <th className={HEAD + " z-[90] text-right"} style={{ right: PAID_RIGHT, borderLeft: "2px solid #b8c4d6" }}>{headCell("Paid", "paid")}</th>
              <th className={HEAD + " z-[90] text-right"} style={{ right: 0, boxShadow: FROZEN_SHADOW_R }}>{headCell("Yet to be paid", "due")}</th>
            </tr>
          </thead>
          <tbody>
            {!pager.total && (
              <tr>
                <td colSpan={FY_MONTHS.length + 5} className={TD + " py-6 text-slate-500"}>
                  {/* Sticky, so the message stays in view while the month columns are scrolled sideways. */}
                  <div style={{ position: "sticky", left: 0, width: 420, maxWidth: "100%", paddingLeft: 12 }}>
                    {allRows.length ? "No employees match the current filters." : "No " + kind + " on the sheet yet."}
                  </div>
                </td>
              </tr>
            )}
            {pager.pageRows.map((entry) => {
              let employeeEligible = 0;
              let employeePaid = 0;
              return [
                ...entry.rows.map((row, rowIndex) => {
                  let eligible = 0;
                  let paid = 0;
                  eligible = Number(row.eligible) || 0;
                  FY_MONTHS.forEach((month) => { if (row.cells[month]) paid += row.cells[month].paid; });
                  employeeEligible += eligible;
                  employeePaid += paid;
                  const top = rowIndex === 0 ? { borderTop: "2px solid #b8c4d6" } : undefined;
                  return (
                    <tr key={entry.employee.empId + row.src}>
                      <td className={TD + " whitespace-normal"} style={STK({ left: 0, ...top })}>
                        {rowIndex === 0 ? (
                          <>
                            <button type="button" onClick={() => onEmployeeInfo?.(entry.employee)} className="block text-left font-bold text-[#1d4ed8] hover:underline">{entry.employee.empId} - {entry.employee.name}</button>
                            <small className="block text-[10.5px] text-[#6b7385]">{entry.employee.designation || ""}</small>
                          </>
                        ) : null}
                      </td>
                      <td className={TD + " whitespace-normal text-[#374151]"} style={STK({ left: SRC_LEFT, borderRight: "2px solid #b8c4d6", boxShadow: FROZEN_SHADOW_L, ...top })}>{row.src}</td>
                      <td className={TD + " text-right"} style={top}>{fmt(eligible)}</td>
                      {FY_MONTHS.map((month) => {
                        const cell = row.cells[month];
                        if (!cell) return <td key={month} className={TD + " text-right"} style={top} />;
                        const style = STATE[cell.state];
                        const clickable = canRecordPayment && !row.request;
                        const title = style.label + " · " + fmt(cell.amount) + (cell.paid && cell.paid < cell.amount ? " · paid " + fmt(cell.paid) : "") + (clickable ? " · click to record payment" : "");
                        return (
                          <td
                            key={month}
                            title={title}
                            tabIndex={clickable ? 0 : undefined}
                            onClick={clickable ? (event) => openRecord(event, entry, row, month) : undefined}
                            onKeyDown={clickable ? (event) => { if (event.key === "Enter") openRecord(event, entry, row, month); } : undefined}
                            className={TD + " text-right " + (clickable ? "cursor-pointer hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-[#2f6fdf]" : "")}
                            style={{ ...top, background: style.bg, color: style.color, fontWeight: style.bold ? 600 : undefined, fontStyle: style.italic ? "italic" : undefined, boxShadow: style.ring ? "inset 0 0 0 2px #1d3b5c" : undefined }}
                          >
                            {cell.state === "part" ? <>{fmt(cell.paid)}<small className="block text-[10.5px] opacity-80">of {fmt(cell.amount)}</small></> : fmt(cell.amount)}
                          </td>
                        );
                      })}
                      <td className={TD + " text-right"} style={STK({ right: PAID_RIGHT, borderLeft: "2px solid #b8c4d6", ...top })}>{fmt(paid)}</td>
                      <td className={TD + " text-right"} style={STK({ right: 0, boxShadow: FROZEN_SHADOW_R, ...top })}>{fmt(eligible - paid)}</td>
                    </tr>
                  );
                }),
                <tr key={entry.employee.empId + "-total"} className="bg-[#f7f9fc]">
                  <td className={TD + " bg-[#f7f9fc]"} style={STK({ left: 0 })} />
                  <td className={TD + " bg-[#f7f9fc] text-[11.5px] text-[#374151]"} style={STK({ left: SRC_LEFT, borderRight: "2px solid #b8c4d6", boxShadow: FROZEN_SHADOW_L })}>Employee total</td>
                  <td className={TD + " bg-[#f7f9fc] text-right font-bold"}>{fmt(employeeEligible)}</td>
                  {FY_MONTHS.map((month) => <td key={month} className={TD + " bg-[#f7f9fc]"} />)}
                  <td className={TD + " bg-[#f7f9fc] text-right font-bold"} style={STK({ right: PAID_RIGHT, borderLeft: "2px solid #b8c4d6" })}>{fmt(employeePaid)}</td>
                  <td className={TD + " bg-[#f7f9fc] text-right font-bold"} style={STK({ right: 0, boxShadow: FROZEN_SHADOW_R })}>{fmt(employeeEligible - employeePaid)}</td>
                </tr>,
              ];
            })}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={2} className={TD + " bg-[#f3f6fa] font-bold"} style={STK({ left: 0, borderTop: "2px solid #b8c4d6" })}>Month total (payroll)</td>
                <td className={TD + " bg-[#f3f6fa] text-right font-bold"} style={{ borderTop: "2px solid #b8c4d6" }}>{fmt(totalEligible)}</td>
                {FY_MONTHS.map((month) => <td key={month} className={TD + " bg-[#f3f6fa] text-right font-bold"} style={{ borderTop: "2px solid #b8c4d6" }}>{monthTotals[month] ? fmt(monthTotals[month]) : ""}</td>)}
                <td className={TD + " bg-[#f3f6fa] text-right font-bold"} style={STK({ right: PAID_RIGHT, borderLeft: "2px solid #b8c4d6", borderTop: "2px solid #b8c4d6" })}>{fmt(totalPaid)}</td>
                <td className={TD + " bg-[#f3f6fa] text-right font-bold"} style={STK({ right: 0, borderTop: "2px solid #b8c4d6" })}>{fmt(totalEligible - totalPaid)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <ExceptionalPager pager={pager}>{cycleName}</ExceptionalPager>
      {popover ? <RecordPopover target={popover} onCancel={() => setPopover(null)} onSave={saveRecord} /> : null}
    </div>
  );
}