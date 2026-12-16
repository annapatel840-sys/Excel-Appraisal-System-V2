import { useEffect, useMemo, useRef, useState } from "react";

import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { useTableFilters } from "@/components/employee-master/FilterableTable";
import { EMP_COL_WIDTH, FROZEN_SHADOW, GROUP_ROW_HEIGHT, GridColgroup, GridColumnFilter, HeadContent, THEAD_CLASS } from "./exceptionalGridUi";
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

// Green = paid, blue = due, amber = short, red = overpaid/review, grey = hold.
const CELL_BG = { Paid: "#EEF8F1", Due: "#FFF8EB", Short: "#FEF2F2", Review: "#FCE7E7", Hold: "#F6F7F9" };
const MARK = {
  Paid: { text: "✓ paid", color: "#15803D" },
  Short: { text: "short", color: "#B7791F" },
  Due: { text: "due", color: "#2f6fed" },
  Review: { text: "review overpaid", color: "#B91C1C" },
  Hold: { text: "hold", color: "#6B7280" },
};

const HEAD = "border-b border-r border-[#c9d8ec] bg-[#dfe8f3] px-2 py-2 align-middle text-[12px] font-bold text-[#102a43]";
const HEAD_CELL = "border-b border-r border-[#c9d8ec] bg-[#dfe8f3] p-0 align-middle text-[12px] font-semibold text-[#102a43]";
const COVERED_W = 150;
const MONTH_W = 112;
const CELL = "border-b border-r border-[#dde3ec] px-3 py-2 align-top text-xs font-semibold tabular-nums text-[#111827]";

// One dated payment line: { type, month, amount, status, source }
function linesFor(employee, getSummary) {
  const appraisalApproved = appraisalStatusOf(employee) === "Approved";
  const out = [];
  TYPES.forEach(([type]) => {
    const summary = getSummary(employee, type);
    // Payout uploads are recorded against the previous (payroll) cycle. Compare
    // them with that same cycle's schedule, not the current Exceptional request.
    const previousRecords = Array.isArray(employee.previousBonusRecords)
      ? employee.previousBonusRecords.filter((record) =>
          String(record.record_type || "").trim().toUpperCase() === type &&
          String(record.bonus_type || type).trim().toUpperCase() === type &&
          !["cancelled", "canceled", "withdrawn"].includes(String(record.payment_status || "").trim().toLowerCase()))
      : [];
    const usePreviousCycleLedger = previousRecords.length > 0;
    const previousPayoutRecords = previousRecords.filter((record) =>
      /bonus payout upload/i.test(String(record.source || "")),
    );
    const payoutRecords = previousPayoutRecords.length
      ? previousPayoutRecords
      : (summary.payoutRecords || []);
    const previousScheduleRecords = previousRecords.filter((record) =>
      !/bonus payout upload/i.test(String(record.source || "")) &&
      String(record.record_type || "").trim().toUpperCase() === type &&
      Number(record.installment_amount || record.due_amount || record.annual_amount || record.new_request_amount || record.committed_amount || record.eligible_amount) > 0,
    );
    // Older Annual cycles may have only a consolidated Bonus_Details row.
    // In that case use the installment schedule built from archived Payroll_Data.
    const scheduleRecords = previousScheduleRecords.length
      ? previousScheduleRecords
      : [...summary.committedRecords, ...summary.annualRecords, ...summary.requestRecords];
    const payoutsByMonth = new Map();
    payoutRecords.forEach((record) => {
      const month = monthKey(record.payment_month);
      if (!month) return;
      const previous = payoutsByMonth.get(month) || 0;
      payoutsByMonth.set(month, previous + (Number(record.paid_amount) || 0));
    });
    const scheduleByMonth = new Map();
    scheduleRecords.forEach((record) => {
      const month = monthKey(record.payment_month);
      if (!month) return;
      const scheduled = Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.new_request_amount) || Number(record.committed_amount) || Number(record.eligible_amount) || 0;
      if (!scheduled) return;
      const previous = scheduleByMonth.get(month) || { scheduled: 0, request: false, paidInSource: false, source: record.source || "Annual" };
      previous.scheduled += scheduled;
      previous.request = previous.request || /exceptional|request/i.test(String(record.source || ""));
      previous.paidInSource = previous.paidInSource || isPaidRecord(record);
      if (previous.source === "Annual" && record.source) previous.source = record.source;
      scheduleByMonth.set(month, previous);
    });
    const allMonths = new Set([...scheduleByMonth.keys(), ...payoutsByMonth.keys()]);
    allMonths.forEach((month) => {
      const schedule = scheduleByMonth.get(month);
      const scheduled = schedule?.scheduled || 0;
      const paid = payoutsByMonth.get(month) || 0;
      // The carried-forward monthly schedule is always due in this cycle.
      // Only payments uploaded for this cycle reduce that balance.
      const outstanding = Math.max(0, scheduled - paid);
      const status = schedule?.request && !appraisalApproved && paid <= 0
        ? "Hold"
        : paid > scheduled || (paid > 0 && scheduled <= 0)
          ? "Review"
          : paid >= scheduled && scheduled > 0
            ? "Paid"
            : paid > 0
              ? "Short"
              : "Due";
      const amount = paid > 0 ? paid : scheduled;
      if (!amount) return;
      out.push({
        type, month, amount, status,
        source: schedule?.source || "Annual",
        scheduled, paid, outstanding,
      });
    });
  });
  return out;
}

function exportDueCsv(rows, cycleName) {
  const lines = [["Emp ID", "Name", "Bonus type", "Payment month", "Amount due", "Source"]];
  rows.forEach(({ employee, lines: items }) => {
    items
      .filter((item) => item.status === "Due" || item.status === "Short")
      .forEach((item) =>
        lines.push([employee.empId, employee.name, item.type, item.month, item.outstanding, item.source]),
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
// Bonus_Details.
export function ExceptionalPayoutGrid({ employees = [], cycleName, getSummary, onEmployeeInfo, canRecordPayment = false, onSave }) {
  const [monthFilter, setMonthFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const fileRef = useRef(null);

  // CSV columns: Emp ID, Type, Month, Amount Paid, Note.
  // Each employee/type/month is stored as its own Bonus_Details payout row.
  const importPaidFile = async (text) => {
    const records = [];
    const skipped = [];
    const today = new Date().toISOString().slice(0, 10);
    const parseCsvLine = (line) => {
      const cells = [];
      let value = "";
      let quoted = false;
      for (let index = 0; index < line.length; index += 1) {
        const char = line[index];
        if (char === '"' && quoted && line[index + 1] === '"') { value += '"'; index += 1; }
        else if (char === '"') quoted = !quoted;
        else if (char === "," && !quoted) { cells.push(value.trim()); value = ""; }
        else value += char;
      }
      cells.push(value.trim());
      return cells;
    };
    const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2) { setNotice("The CSV has no payment rows."); return; }
    const headers = parseCsvLine(lines[0]).map((value) => value.toLowerCase().replace(/[^a-z0-9]/g, ""));
    const column = (...names) => names.map((name) => headers.indexOf(name)).find((index) => index >= 0);
    const empIndex = column("empid", "employeeid", "employee");
    const typeIndex = column("type", "bonustype");
    const monthIndex = column("month", "paymentmonth");
    const amountIndex = column("amountpaid", "paidamount", "amount");
    const noteIndex = column("note", "remarks", "remark");
    if ([empIndex, typeIndex, monthIndex, amountIndex].some((index) => index === undefined)) {
      setNotice("Required CSV headers: Emp ID, Type, Month, Amount Paid. Note is optional.");
      return;
    }
    const payoutRows = new Map();
    lines.slice(1).forEach((line, index) => {
      const cells = parseCsvLine(line);
      const empId = String(cells[empIndex] || "").trim();
      const employee = employees.find((item) => String(item.empId).trim().toLowerCase() === empId.toLowerCase());
      const type = String(cells[typeIndex] || "").trim().toUpperCase();
      const month = monthKey(cells[monthIndex]);
      const amount = Number(String(cells[amountIndex] || "").replace(/[^0-9.-]/g, ""));
      if (!employee || !["PB", "RB"].includes(type) || !month || !Number.isFinite(amount) || amount <= 0) {
        skipped.push(index + 2);
        return;
      }
      const key = employee.empId + "|" + type + "|" + month;
      const previous = payoutRows.get(key);
      payoutRows.set(key, {
        employee, type, month,
        amount: (previous?.amount || 0) + amount,
        note: [previous?.note, cells[noteIndex] || ""].filter(Boolean).join("; "),
      });
    });
    const monthNumber = (month) => FY_MONTHS.indexOf(month) + 1;
    payoutRows.forEach(({ employee, type, month, amount, note }) => {
      const summary = getSummary(employee, type);
      const targets = [...summary.committedRecords, ...summary.annualRecords, ...summary.requestRecords]
        .filter((record) => monthKey(record.payment_month) === month);
      const scheduled = targets.reduce((sum, record) =>
        sum + (Number(record.installment_amount) || Number(record.due_amount) || Number(record.annual_amount) || Number(record.new_request_amount) || 0), 0);
      if (scheduled <= 0) {
        skipped.push("No schedule for " + employee.empId + " " + type + " " + month);
        return;
      }
      records.push({
        emp_id: employee.empId,
        record_type: type,
        bonus_type: type,
        source: "Bonus Payout Upload",
        installment_no: monthNumber(month),
        payment_month: month,
        installment_amount: scheduled,
        paid_amount: amount,
        payment_status: scheduled > 0 && amount >= scheduled ? "Paid" : "Partial",
        paid_date: today,
        ...(note ? { remarks: note } : {}),
      });
    });
    if (!records.length) {
      setNotice("No valid payment rows found." + (skipped.length ? " Rows skipped: " + skipped.join(", ") : ""));
      return;
    }
    let saved;
    try {
      saved = await onSave?.("BONUS", { records });
    } catch (error) {
      setNotice(error?.message || "Upload failed. No success message was shown.");
      return;
    }
    if (saved !== true) {
      setNotice("Upload was not confirmed as saved. Please review the error message and try again.");
      return;
    }
    setUploadOpen(false);
    setNotice(records.length + " employee/type/month payout record(s) saved" + (skipped.length ? " · rows skipped: " + skipped.join(", ") : ""));
  };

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
    () => allRows
      .filter((row) => !search.trim() || (row.employee.name + " " + row.employee.empId).toLowerCase().includes(search.trim().toLowerCase()))
      .map((row) => ({ ...row, lines: row.lines.filter(matches) }))
      .filter((row) => row.lines.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allRows, monthFilter, typeFilter, statusFilter, search],
  );
  // Same header filter as the PB / RB and Appraisal Sheet tabs (funnel + Excel-style menu, text / number filters, sort).
  const coveredOf = (row) =>
    row.lines.some((line) => line.source === "Exceptional request")
      ? "Annual + Exceptional"
      : row.lines.some((line) => /joiner|offer|committed/i.test(line.source))
        ? "New joiner offer"
        : "Annual";
  const liveSum = (row, predicate = () => true) =>
    row.lines.filter((line) => line.status !== "Hold" && predicate(line)).reduce((sum, line) => sum + line.amount, 0);
  const filterColumns = [
    { key: "exc_pay_employee", label: "Employee", kind: "text", get: (row) => row.employee.empId + " - " + row.employee.name },
    { key: "exc_pay_covered", label: "Covered by", kind: "text", get: coveredOf },
    ...groups.flatMap((group) => [
      ...group.months.map((month) => ({
        key: "exc_pay_" + group.type + "_" + month,
        label: group.type + " " + month,
        kind: "number",
        get: (row) => {
          const items = row.lines.filter((line) => line.type === group.type && line.month === month && line.status !== "Hold");
          return items.length ? items.reduce((sum, line) => sum + line.amount, 0) : null;
        },
      })),
      { key: "exc_pay_" + group.type + "_total", label: group.type + " total", kind: "number", get: (row) => liveSum(row, (line) => line.type === group.type) },
    ]),
    { key: "exc_pay_total", label: "Total", kind: "number", get: (row) => liveSum(row) },
  ];
  const tf = useTableFilters(scopedRows, filterColumns);
  const filteredRows = tf.rows;
  const headFilter = (key) => <GridColumnFilter tf={tf} col={filterColumns.find((col) => col.key === "exc_pay_" + key)} />;
  const pager = usePagination(filteredRows);

  const sumOf = (items, predicate = () => true) => items.filter(predicate).reduce((sum, line) => sum + line.amount, 0);
  const everyLine = filteredRows.flatMap((row) => row.lines);
  const totals = {
    // Paid card is actual cash uploaded, including partial payments.
    paid: everyLine.reduce((sum, line) => sum + (line.status === "Hold" ? 0 : line.paid), 0),
    // Due card is the remaining scheduled balance, including Short rows.
    due: everyLine.reduce((sum, line) => sum + (line.status === "Hold" ? 0 : line.outstanding), 0),
    hold: sumOf(everyLine, (line) => line.status === "Hold"),
  };
  const statusOf = (items) => {
    const seen = new Set(items.map((item) => item.status));
    return seen.has("Review") ? "Review" : seen.has("Short") ? "Short" : seen.has("Due") ? "Due" : seen.has("Paid") ? "Paid" : "Hold";
  };
  const cellLines = (row, type, month) => row.lines.filter((line) => line.type === type && line.month === month);
  const counted = (items) => items.filter((line) => line.status !== "Hold");
  const baseWidths = [EMP_COL_WIDTH, COVERED_W, ...groups.flatMap((group) => Array(group.months.length + 1).fill(MONTH_W)), MONTH_W];
  const baseWidth = baseWidths.reduce((sum, width) => sum + width, 0);
  // The Employee column keeps its width; the other columns share whatever room is left on the screen.
  const [viewWidth, setViewWidth] = useState(0);
  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const measure = () => setViewWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const extra = Math.max(0, viewWidth - baseWidth);
  const share = baseWidths.length > 1 ? extra / (baseWidths.length - 1) : 0;
  const columnWidths = baseWidths.map((width, index) => (index === 0 ? width : width + share));
  const tableWidth = Math.max(baseWidth, viewWidth);
  const columnCount = 2 + groups.reduce((sum, group) => sum + group.months.length + 1, 0) + 1;

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-[#e5e7eb] bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#e5e7eb] px-3 py-2 text-xs text-[#4b5563]">
        {/* Search removed here: the Appraisal Sheet's search above already filters this tab.
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employee (name / ID)"
          className="h-8 w-[200px] rounded-md border border-[#d1d5db] bg-white px-2 text-xs"
        />
        */}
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
            {["Due", "Paid", "Short", "Review", "Hold"].map((status) => <option key={status}>{status}</option>)}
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
        {canRecordPayment ? (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="h-8 rounded-md border border-[#17365d] bg-white px-3 text-xs font-semibold text-[#17365d] hover:bg-[#eef4fb]"
          >
            Upload paid file
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setNotice(exportDueCsv(filteredRows, cycleName) ? "" : "Nothing due for this selection.")}
          className="h-8 rounded-md border border-[#17365d] bg-[#17365d] px-3 text-xs font-semibold text-white hover:bg-[#123056]"
        >
          Export payroll file
        </button>
        {notice && !uploadOpen && <span role="status" className="text-[#b54708]">{notice}</span>}
      </div>
      <div ref={scrollRef} className="exc-scroll max-h-[calc(100dvh-310px)] min-h-[320px] overflow-auto">
        <table className="table-fixed border-separate border-spacing-0" style={{ width: tableWidth, minWidth: tableWidth }}>
          <GridColgroup widths={columnWidths} />
          <thead className={THEAD_CLASS}>
            <tr style={{ height: GROUP_ROW_HEIGHT }}>
              <th className={HEAD + " sticky top-0 left-0 z-[90] border-b-[3px] border-b-[#CBD5E1]"} style={{ height: GROUP_ROW_HEIGHT, boxShadow: FROZEN_SHADOW }} />
              <th className={HEAD + " sticky top-0 z-[60] border-b-[3px] border-b-[#CBD5E1]"} style={{ height: GROUP_ROW_HEIGHT }} />
              {groups.map((group, index) => (
                <th
                  key={group.type}
                  colSpan={group.months.length + 1}
                  className={HEAD + " sticky top-0 z-[60] border-b-[3px] text-center text-[11px] font-extrabold uppercase tracking-[0.05em] " + (index ? "border-b-[#2F6FED]" : "border-b-[#173B63]")}
                  style={{ height: GROUP_ROW_HEIGHT }}
                >
                  {group.name}
                </th>
              ))}
              <th className={HEAD + " sticky top-0 z-[60] border-b-[3px] border-b-[#CBD5E1]"} style={{ height: GROUP_ROW_HEIGHT }} />
            </tr>
            <tr>
              <th className={HEAD_CELL + " sticky left-0 z-[90]"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 56, boxShadow: FROZEN_SHADOW }}>
                <HeadContent label="Employee" sub="Emp ID - Name · Designation" filter={headFilter("employee")} minHeight={56} />
              </th>
              <th className={HEAD_CELL + " sticky z-[60]"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 56 }}>
                <HeadContent label="Covered by" filter={headFilter("covered")} minHeight={56} />
              </th>
              {groups.map((group) => [
                ...group.months.map((month) => {
                  const monthTotal = sumOf(everyLine, (l) => l.type === group.type && l.month === month && l.status !== "Hold");
                  return (
                    <th key={group.type + month} className={HEAD_CELL + " sticky z-[60] text-right"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 56 }}>
                      <HeadContent label={month} sub={fmt(monthTotal)} align="right" filter={headFilter(group.type + "_" + month)} minHeight={56} />
                    </th>
                  );
                }),
                <th key={group.type + "-total"} className={HEAD_CELL + " sticky z-[60] bg-[#F3F6FA] text-right"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 56 }}>
                  <HeadContent label={group.type + " total"} align="right" filter={headFilter(group.type + "_total")} minHeight={56} />
                </th>,
              ])}
              <th className={HEAD_CELL + " sticky z-[60] bg-[#F3F6FA] text-right"} style={{ top: GROUP_ROW_HEIGHT, boxSizing: "border-box", height: 56 }}>
                <HeadContent label="Total" align="right" filter={headFilter("total")} minHeight={56} />
              </th>
            </tr>
          </thead>
          <tbody>
            {!pager.total && (
              <tr><td colSpan={columnCount} className="px-4 py-8 text-center text-xs text-slate-500">No payments for this selection.</td></tr>
            )}
            {pager.pageRows.map((row, rowIndex) => {
              const bg = rowIndex % 2 ? "#E8EDF4" : "#ffffff";
              const rowTotal = sumOf(counted(row.lines));
              const covered = coveredOf(row);
              return (
                <tr key={row.employee.empId} style={{ background: bg }}>
                  <td className={CELL + " sticky left-0 z-30 text-left"} style={{ backgroundColor: bg, boxShadow: FROZEN_SHADOW }}>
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
                            style={status === "Due"
                              ? { background: "transparent", boxShadow: "inset 0 0 0 1px #2F6FED", color: "#2F6FED" }
                              : { background: status ? CELL_BG[status] : undefined }}
                            title={items.map((line) => `${line.source}: scheduled ${fmt(line.scheduled)}, paid ${fmt(line.paid)}, due ${fmt(line.outstanding)} (${line.status})`).join("\n")}
                          >
                            {live.length ? (
                              <>
                                {sumOf(live, (line) => line.paid) > 0 && (
                                  <span className="block rounded-sm bg-[#DFF3E6] px-1 py-0.5 text-[#14532D]">
                                    {fmt(sumOf(live, (line) => line.paid))}
                                    <small className="ml-1 text-[9px] font-extrabold uppercase">Paid</small>
                                  </span>
                                )}
                                {sumOf(live, (line) => line.outstanding) > 0 && (
                                  <span className="mt-1 block rounded-sm border border-[#2F6FED] px-1 py-0.5 text-[#2F6FED]">
                                    {fmt(sumOf(live, (line) => line.outstanding))}
                                    <small className="ml-1 text-[9px] font-extrabold uppercase">Due</small>
                                  </span>
                                )}
                                <i className="mt-0.5 block text-[10px] font-extrabold not-italic uppercase tracking-[0.03em]" style={{ color: MARK[status].color }}>{MARK[status].text}</i>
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
              <td className={HEAD + " sticky bottom-0 left-0 z-40 text-left"} style={{ boxShadow: FROZEN_SHADOW }}>{filteredRows.length} employees</td>
              <td className={HEAD + " sticky bottom-0 z-[35]"} />
              {groups.map((group) => [
                ...group.months.map((month) => (
                  <td key={group.type + month} className={HEAD + " sticky bottom-0 z-[35] text-right"}>{fmt(sumOf(everyLine, (l) => l.type === group.type && l.month === month && l.status !== "Hold"))}</td>
                )),
                <td key={group.type + "-total"} className={HEAD + " sticky bottom-0 z-[35] text-right"}>{fmt(sumOf(everyLine, (l) => l.type === group.type && l.status !== "Hold"))}</td>,
              ])}
              <td className={HEAD + " sticky bottom-0 z-[35] text-right"}>{fmt(sumOf(everyLine, (l) => l.status !== "Hold"))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <ExceptionalPager pager={pager}>
        <span className="mr-1 rounded bg-[#EEF1F5] px-1.5 py-px text-[10px] font-extrabold uppercase tracking-[0.04em] text-[#556880]">Phase 2</span>
        {cycleName} · green paid, blue due, amber short, grey on hold · “New … hold” is the new amount in this request; it is not in the totals until approved
      </ExceptionalPager>
      {uploadOpen ? (
        /* Original: z-[80] sat BELOW the sticky table headers (z-[90]), so the headers and filter buttons showed through/over the dialog.
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0f1f33]/45 p-4" role="dialog" aria-modal="true" aria-label="Upload paid file"> */
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#0f1f33]/45 p-4" role="dialog" aria-modal="true" aria-label="Upload paid file">
          <div className="w-full max-w-[520px] rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-[17px] font-extrabold text-[#102a43]">Upload paid file</h3>
            <p className="mt-2 text-[13px] text-slate-600">
              CSV with a header row and these columns, one row per payment:<br />
              <b>Emp ID, Type, Month, Amount Paid, Note</b><br />
              e.g. EMP002, PB, Feb, 75000, Paid with payroll
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="mt-4 block w-full rounded-md border border-dashed border-[#9fb3c8] bg-[#f7f9fc] p-2 text-[13px] text-slate-600 file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-[#17365d] file:bg-white file:px-3 file:py-1.5 file:text-[13px] file:font-semibold file:text-[#17365d] hover:file:bg-[#eef4fb]"
            />
            {notice ? <p role="status" className="mt-2 text-[12px] text-[#b54708]">{notice}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => { setUploadOpen(false); setNotice(""); }} className="h-9 rounded-md border border-[#17365d] bg-white px-4 text-[13px] font-bold text-[#17365d]">Cancel</button>
              <button
                type="button"
                className="h-9 rounded-md border border-[#17365d] bg-[#17365d] px-4 text-[13px] font-bold text-white"
                onClick={() => {
                  const file = fileRef.current?.files?.[0];
                  if (!file) { setNotice("Choose a CSV file first."); return; }
                  const reader = new FileReader();
                  reader.onload = () => importPaidFile(String(reader.result || ""));
                  reader.readAsText(file);
                }}
              >Upload</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}