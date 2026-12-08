import { useMemo } from "react";

const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const money = (value) => value === undefined || value === null || value === "" ? "—" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const numberValue = (value) => value === undefined || value === null || value === "" ? "" : String(value);
const keyOf = (row) => String(row?.emp_id || row?.empId || "").trim().toLowerCase();
const paidRecord = (row) => ["paid", "completed", "settled"].includes(String(row?.payment_status || "").trim().toLowerCase()) || Boolean(row?.paid_date);
const amountOf = (row) => Number(row?.installment_amount ?? row?.new_request_amount ?? row?.annual_amount ?? row?.eligible_amount ?? 0) || 0;

function EditableNumber({ value, readOnly, onSave, className = "h-8 w-28" }) {
  return <input type="number" min="0" step="0.01" disabled={readOnly} defaultValue={numberValue(value)}
    onBlur={(event) => { if (event.target.value !== numberValue(value)) onSave(event.target.value); }}
    className={className + " rounded border border-slate-300 bg-white px-2 text-right text-xs tabular-nums disabled:bg-slate-50"} />;
}

function EmployeeCell({ row, onEmployeeInfo }) {
  return <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-left">
    <div className="flex items-center gap-2">
      <span className="min-w-0 text-xs font-semibold text-[#12304F]">{row.empId || row.emp_id} - {row.name || row.employee_name}</span>
      <button type="button" title="Employee information" aria-label={"Employee information for " + (row.empId || row.emp_id)}
        onClick={() => onEmployeeInfo?.(row)} className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[#b8c6d8] text-[11px] font-bold text-[#1559a6] hover:bg-[#edf4fb]">i</button>
    </div>
    <div className="text-[10px] text-slate-500">{row.designation || "—"}</div>
  </td>;
}

export function ExceptionalBonusView({ rows = [], tab, data = {}, onSave, readOnly = false, onEmployeeInfo }) {
  const appraisal = Array.isArray(data.appraisal) ? data.appraisal : [];
  const bonuses = Array.isArray(data.bonuses) ? data.bonuses : [];
  const appraisalByEmployee = useMemo(() => new Map(appraisal.map((record) => [keyOf(record), record])), [appraisal]);
  const bonusByEmployee = useMemo(() => {
    const grouped = new Map();
    bonuses.forEach((record) => {
      const key = keyOf(record);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(record);
    });
    return grouped;
  }, [bonuses]);
  const employees = useMemo(() => rows.map((row) => {
    const key = keyOf(row);
    return {
      ...row,
      empId: row.empId || row.emp_id,
      name: row.name || row.employee_name,
      appraisalRecord: appraisalByEmployee.get(key) || {},
      bonusRecords: bonusByEmployee.get(key) || [],
    };
  }), [rows, appraisalByEmployee, bonusByEmployee]);

  const saveAppraisal = (row, field, value) => onSave?.("APPRAISAL", { emp_id: row.empId, [field]: value });
  const consolidated = (row) => row.bonusRecords.find((record) => String(record.record_type || "").toUpperCase() === "CONSOLIDATED") || {};
  const saveConsolidated = (row, field, value) => {
    const current = consolidated(row);
    const pbAnnual = field === "pb_annual_amount" ? Number(value) || 0 : Number(current.pb_annual_amount) || 0;
    const pbPaid = field === "pb_paid_amount" ? Number(value) || 0 : Number(current.pb_paid_amount) || 0;
    const rbAnnual = field === "rb_annual_amount" ? Number(value) || 0 : Number(current.rb_annual_amount) || 0;
    const rbPaid = field === "rb_paid_amount" ? Number(value) || 0 : Number(current.rb_paid_amount) || 0;
    const pbDue = Math.max(0, pbAnnual - pbPaid);
    const rbDue = Math.max(0, rbAnnual - rbPaid);
    const pbNew = field === "pb_new_amount" ? Number(value) || 0 : Number(current.pb_new_amount) || 0;
    const rbNew = field === "rb_new_amount" ? Number(value) || 0 : Number(current.rb_new_amount) || 0;
    const pbDelta = pbNew - pbDue;
    const rbDelta = rbNew - rbDue;
    return onSave?.("BONUS", {
      emp_id: row.empId, record_type: "CONSOLIDATED", bonus_type: "PB/RB", source: "Exceptional request",
      [field]: value,
      pb_due_amount: pbDue,
      rb_due_amount: rbDue,
      pb_delta: pbDelta,
      rb_delta: rbDelta,
      total_to_be_paid_this_fy: pbDue + rbDue,
      total_paid_amount: pbPaid + rbPaid,
      total_new_bonus: pbNew + rbNew,
      total_bonus_delta: pbDelta + rbDelta,
    });
  };

  if (tab === "Appraisal Sheet") {
    const columns = [
      ["Reason", "reason", "text"], ["Offer CTC", "offer_ctc", "number"],
      ["Hike Amount", "hike_amount", "number"], ["Hike %", "hike_percentage", "number"],
      ["Effective Date", "effective_date", "date"], ["New Base Salary", "new_base_salary", "number"],
      ["New PB", "pb_new_amount", "bonus"], ["New RB", "rb_new_amount", "bonus"],
      ["Target PB Next Year", "target_pb_next_year", "number"], ["New Title", "new_title", "text"],
    ];
    return <div className="overflow-auto rounded-md border border-[#d9dee7] bg-white">
      <table className="min-w-[1700px] w-full border-collapse">
        <thead className="sticky top-0 bg-[#12304F] text-white"><tr>
          <th className="sticky left-0 z-10 bg-[#12304F] px-3 py-3 text-left text-xs">Employee</th>
          {columns.map(([label]) => <th key={label} className="px-3 py-3 text-left text-xs">{label}</th>)}
          <th className="px-3 py-3 text-left text-xs">Status</th>
        </tr></thead>
        <tbody>{employees.map((row) => {
          const record = row.appraisalRecord;
          const bonus = consolidated(row);
          return <tr key={row.empId} className="hover:bg-[#f5f8fc]">
            <EmployeeCell row={row} onEmployeeInfo={onEmployeeInfo} />
            {columns.map(([label, field, type]) => {
              const value = type === "bonus" ? bonus[field] : record[field];
              return <td key={field} className="border-b border-r border-[#e1e7ef] px-2 py-2 text-xs">
                {type === "number" || type === "bonus" ? <EditableNumber value={value} readOnly={readOnly}
                  onSave={(next) => type === "bonus" ? saveConsolidated(row, field, next) : saveAppraisal(row, field, next)} /> :
                  <input type={type === "date" ? "date" : "text"} disabled={readOnly} defaultValue={value || ""}
                    onBlur={(event) => { if (event.target.value !== (value || "")) saveAppraisal(row, field, event.target.value); }}
                    className="h-8 min-w-28 rounded border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-50" />}
              </td>;
            })}
            <td className="border-b border-r border-[#e1e7ef] px-2 py-2">
              <select disabled={readOnly} value={record.appraisal_status || "Draft"}
                onChange={(event) => saveAppraisal(row, "appraisal_status", event.target.value)}
                className="h-8 rounded border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-50">
                {["Draft", "Pending Approval", "In approval", "Approved", "Sent back", "Rejected", "Withdrawn"].map((status) => <option key={status}>{status}</option>)}
              </select>
            </td>
          </tr>;
        })}</tbody>
      </table>
      {!employees.length && <p className="p-8 text-center text-xs text-slate-500">No active eligible employees are available in this Exceptional cycle.</p>}
    </div>;
  }

  if (tab === "Consolidated") {
    const fields = [
      ["PB Committed this FY", "pb_committed_this_fy"], ["PB Annual", "pb_annual_amount"],
      ["PB Paid", "pb_paid_amount"], ["PB Due", "pb_due_amount"], ["PB New", "pb_new_amount"], ["PB Delta", "pb_delta"],
      ["RB Committed this FY", "rb_committed_this_fy"], ["RB Annual", "rb_annual_amount"],
      ["RB Paid", "rb_paid_amount"], ["RB Due", "rb_due_amount"], ["RB New", "rb_new_amount"], ["RB Delta", "rb_delta"],
      ["To be Paid this FY", "total_to_be_paid_this_fy"], ["Total Paid", "total_paid_amount"],
      ["Total New Bonus", "total_new_bonus"], ["Total Bonus Delta", "total_bonus_delta"],
      ["Hike Amount", "hike_amount"], ["Budget Delta", "budget_delta"],
    ];
    return <div className="overflow-auto rounded-md border border-[#d9dee7] bg-white">
      <table className="min-w-[1900px] w-full border-collapse">
        <thead className="sticky top-0 bg-[#12304F] text-white"><tr>
          <th className="px-3 py-3 text-left text-xs">Employee</th>
          {fields.map(([label]) => <th key={label} className="px-3 py-3 text-right text-xs">{label}</th>)}
        </tr></thead>
        <tbody>{employees.map((row) => {
          const record = consolidated(row);
          return <tr key={row.empId} className="hover:bg-[#f5f8fc]">
            <EmployeeCell row={row} onEmployeeInfo={onEmployeeInfo} />
            {fields.map(([label, field]) => {
              const pbDue = record.pb_due_amount === undefined || record.pb_due_amount === null || record.pb_due_amount === ""
                ? Math.max(0, (Number(record.pb_annual_amount) || 0) - (Number(record.pb_paid_amount) || 0))
                : Number(record.pb_due_amount) || 0;
              const rbDue = record.rb_due_amount === undefined || record.rb_due_amount === null || record.rb_due_amount === ""
                ? Math.max(0, (Number(record.rb_annual_amount) || 0) - (Number(record.rb_paid_amount) || 0))
                : Number(record.rb_due_amount) || 0;
              const pbDelta = (Number(record.pb_new_amount) || 0) - pbDue;
              const rbDelta = (Number(record.rb_new_amount) || 0) - rbDue;
              const derived = {
                pb_due_amount: pbDue,
                rb_due_amount: rbDue,
                pb_delta: pbDelta,
                rb_delta: rbDelta,
                total_to_be_paid_this_fy: pbDue + rbDue,
                total_paid_amount: (Number(record.pb_paid_amount) || 0) + (Number(record.rb_paid_amount) || 0),
                total_new_bonus: (Number(record.pb_new_amount) || 0) + (Number(record.rb_new_amount) || 0),
                total_bonus_delta: pbDelta + rbDelta,
              };
              const value = record[field] === undefined || record[field] === null || record[field] === "" ? (field === "hike_amount" ? row.appraisalRecord.hike_amount ?? "" : derived[field] ?? "") : record[field];
              const calculated = ["pb_due_amount", "rb_due_amount", "pb_delta", "rb_delta", "total_to_be_paid_this_fy", "total_paid_amount", "total_new_bonus", "total_bonus_delta", "hike_amount"].includes(field);
              return <td key={field} className="border-b border-r border-[#e1e7ef] px-2 py-2 text-right text-xs">
                <EditableNumber value={value} readOnly={readOnly || calculated} onSave={(next) => saveConsolidated(row, field, next)} />
              </td>;
            })}
          </tr>;
        })}</tbody>
      </table>
      {!employees.length && <p className="p-8 text-center text-xs text-slate-500">No employees are available for this cycle.</p>}
    </div>;
  }

  const kind = tab === "PB" ? "PB" : "RB";
  const monthGroups = employees.flatMap((row) => {
    const records = row.bonusRecords.filter((record) =>
      String(record.record_type || "").toUpperCase() === kind &&
      String(record.bonus_type || kind).toUpperCase() === kind
    );
    const grouped = new Map();
    records.forEach((record) => {
      const source = String(record.source || "Unspecified").trim() || "Unspecified";
      if (!grouped.has(source)) grouped.set(source, []);
      grouped.get(source).push(record);
    });
    if (!grouped.size) grouped.set("Exceptional request", []);
    return [...grouped.entries()].map(([source, sourceRecords]) => ({ row, source, records: sourceRecords }));
  });
  return <div className="overflow-auto rounded-md border border-[#d9dee7] bg-white">
    <table className="min-w-[1650px] w-full border-collapse">
      <thead className="sticky top-0 bg-[#12304F] text-white"><tr>
        <th className="sticky left-0 z-10 bg-[#12304F] px-3 py-3 text-left text-xs">Employee</th>
        <th className="px-3 py-3 text-left text-xs">Source</th>
        {MONTHS.map((month) => <th key={month} className="px-3 py-3 text-right text-xs">{month}</th>)}
        <th className="px-3 py-3 text-right text-xs">Paid</th><th className="px-3 py-3 text-right text-xs">Yet to be Paid</th>
      </tr></thead>
      <tbody>{monthGroups.map(({ row, source, records }, index) => {
        const monthRecords = (month) => records.filter((record) => String(record.payment_month || "").slice(0, 3).toLowerCase() === month.toLowerCase());
        const monthTotal = (month) => monthRecords(month).reduce((sum, record) => sum + amountOf(record), 0);
        const paid = records.filter(paidRecord).reduce((sum, record) => sum + amountOf(record), 0);
        const pending = records.filter((record) => !paidRecord(record)).reduce((sum, record) => sum + amountOf(record), 0);
        return <tr key={row.empId + "|" + source + "|" + index} className="hover:bg-[#f5f8fc]">
          <EmployeeCell row={row} onEmployeeInfo={onEmployeeInfo} />
          <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-xs">{source}</td>
          {MONTHS.map((month) => {
            const matching = monthRecords(month);
            const monthRecord = matching.find((record) => Number(record.installment_no || 1) === 1) || matching[0];
            const amount = monthTotal(month);
            const saveMonth = (patch) => onSave?.("BONUS", {
              emp_id: row.empId, record_type: kind, bonus_type: kind, source,
              payment_month: month, installment_no: Number(monthRecord?.installment_no || 1),
              installment_amount: amount, new_request_amount: amount,
              payment_status: monthRecord?.payment_status || "Pending", ...patch,
            });
            return <td key={month} className="border-b border-r border-[#e1e7ef] px-1 py-2 text-right">
              <EditableNumber value={amount || ""} readOnly={readOnly} className="h-8 w-24"
                onSave={(value) => saveMonth({ installment_amount: Number(value) || 0, new_request_amount: Number(value) || 0 })} />
              <select disabled={readOnly} value={monthRecord?.payment_status || "Pending"}
                onChange={(event) => saveMonth({ payment_status: event.target.value })}
                className="mt-1 h-6 w-24 rounded border border-slate-200 bg-white px-1 text-[10px] disabled:bg-slate-50">
                {["Pending", "Paid", "Partially Paid", "Cancelled"].map((status) => <option key={status}>{status}</option>)}
              </select>
            </td>;
          })}
          <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-right text-xs tabular-nums">{money(paid)}</td>
          <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-right text-xs tabular-nums">{money(pending)}</td>
        </tr>;
      })}</tbody>
    </table>
    <p className="border-t border-[#e1e7ef] px-3 py-2 text-[11px] text-slate-500">PB/RB amounts are grouped by saved source and month. Paid and pending totals use saved payment status or paid date; blank payment data is not assumed to be paid.</p>
    {!employees.length && <p className="p-8 text-center text-xs text-slate-500">No employees are available for this cycle.</p>}
  </div>;
}
