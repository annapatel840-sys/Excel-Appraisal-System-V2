import { useMemo, useState } from "react";

import { ExceptionalConsolidatedGrid } from "./ExceptionalConsolidatedGrid";
import { ExceptionalScheduleGrid } from "./ExceptionalScheduleGrid";

const MONTHS = [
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
const money = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
    Number(value) || 0,
  );
const numberValue = (value) =>
  value === undefined || value === null || value === "" ? "" : String(value);
const keyOf = (row) =>
  String(row?.emp_id || row?.empId || "")
    .trim()
    .toLowerCase();
const rowValue = (row, field) => {
  const snake = field.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase());
  const match = Object.entries(row || {}).find(
    ([key]) => key.toLowerCase() === field.toLowerCase(),
  );
  return row?.[field] ?? row?.[snake] ?? match?.[1];
};
const isPaid = (row) =>
  ["paid", "completed", "settled"].includes(
    String(row?.payment_status || "")
      .trim()
      .toLowerCase(),
  ) || Boolean(row?.paid_date);
const isCancelled = (row) =>
  ["cancelled", "canceled", "withdrawn"].includes(
    String(row?.payment_status || "")
      .trim()
      .toLowerCase(),
  );
const sourceOf = (row) =>
  String(row?.source || "")
    .trim()
    .toLowerCase();
const isRequestRecord = (row) =>
  /exceptional|request/.test(sourceOf(row)) ||
  Number(row?.new_request_amount) > 0;
const isCommittedRecord = (row) =>
  /joiner|offer|committed/.test(sourceOf(row)) ||
  Number(row?.committed_amount) > 0;
const isAnnualRecord = (row) =>
  /annual/.test(sourceOf(row)) ||
  Number(row?.annual_amount) > 0 ||
  Number(row?.due_amount) > 0;
const paidAmountOf = (row) =>
  Number(row?.paid_amount) ||
  (isPaid(row) ? Number(row?.installment_amount) || 0 : 0);

function sumDistinctSource(records, field, fallbackField) {
  const bySource = new Map();
  records.forEach((record) => {
    const source = sourceOf(record) || "unspecified";
    const value = Number(record?.[field] ?? record?.[fallbackField] ?? 0) || 0;
    bySource.set(source, Math.max(bySource.get(source) || 0, value));
  });
  return [...bySource.values()].reduce((sum, value) => sum + value, 0);
}

export function getExceptionalBonusSummary(row, kind) {
  const type = String(kind || "PB").toUpperCase();
  const prefix = type.toLowerCase();
  const aggregate =
    (row?.bonusRecords || []).find(
      (record) =>
        String(record.record_type || "").toUpperCase() === "CONSOLIDATED",
    ) || {};
  const details = (row?.bonusRecords || []).filter(
    (record) =>
      String(record.record_type || "").toUpperCase() === type &&
      String(record.bonus_type || type).toUpperCase() === type &&
      !isCancelled(record),
  );
  const requestRecords = details
    .filter(isRequestRecord)
    .sort(
      (a, b) => Number(a.installment_no || 0) - Number(b.installment_no || 0),
    );
  const storedCommittedRecords = details.filter(
    (record) => !isRequestRecord(record) && isCommittedRecord(record),
  );
  const storedAnnualRecords = details.filter(
    (record) =>
      !isRequestRecord(record) &&
      !isCommittedRecord(record) &&
      isAnnualRecord(record),
  );
  const hasValue = (value) =>
    value !== undefined && value !== null && value !== "";
  const fallbackDue =
    Number(row?.[prefix + "ToBePaid"] ?? row?.[prefix + "_to_be_paid"]) || 0;
  const fallbackAnnual =
    Number(
      row?.[
        type === "PB"
          ? "previousYearPerformanceBonus"
          : "previousYearRetentionBonus"
      ] ??
        row?.[
          type === "PB"
            ? "previous_year_performance_bonus"
            : "previous_year_retention_bonus"
        ] ??
        0,
    ) || fallbackDue;
  const aggregateAnnual = hasValue(aggregate[prefix + "_annual_amount"])
    ? Number(aggregate[prefix + "_annual_amount"]) || 0
    : 0;
  const aggregateDue = hasValue(aggregate[prefix + "_due_amount"])
    ? Number(aggregate[prefix + "_due_amount"]) || 0
    : 0;
  const sourceCycleName = String(
    row?.bonusSourceCycleName || row?.bonus_source_cycle_name || "",
  );
  const isNewJoinerSource = /new[ _-]?joiner/i.test(sourceCycleName);
  const committedRecords = storedCommittedRecords.length
    ? storedCommittedRecords
    : isNewJoinerSource && (fallbackAnnual > 0 || fallbackDue > 0)
      ? [
          {
            source: sourceCycleName || "New Joiner",
            committed_amount: fallbackAnnual || fallbackDue,
            eligible_amount: fallbackAnnual || fallbackDue,
            due_amount: fallbackDue || fallbackAnnual,
            installment_amount: fallbackDue || fallbackAnnual,
            paid_amount: 0,
            payment_month: row?.[type === "PB" ? "monthPB" : "monthRB"] || "",
            payment_status: "Due",
          },
        ]
      : [];
  // When no detailed annual ledger exists yet, show the prior Payroll_Data
  // due amount as a read-only source row. It is never treated as a new request.
  const annualRecords = storedAnnualRecords.length
    ? storedAnnualRecords
    : !isNewJoinerSource && (aggregateDue > 0 || fallbackDue > 0)
      ? [
          {
            source: "Prior payroll",
            annual_amount: aggregateAnnual || fallbackAnnual,
            due_amount: aggregateDue || fallbackDue,
            installment_amount: aggregateDue || fallbackDue,
            paid_amount: Math.max(
              0,
              (aggregateAnnual || fallbackAnnual) -
                (aggregateDue || fallbackDue),
            ),
            payment_month: row?.[type === "PB" ? "monthPB" : "monthRB"] || "",
            payment_status: "Due",
          },
        ]
      : [];
  const annualPaid = annualRecords.reduce(
    (sum, record) => sum + paidAmountOf(record),
    0,
  );
  const committedPaid = committedRecords.reduce(
    (sum, record) => sum + paidAmountOf(record),
    0,
  );
  const paidFromDetails = annualPaid + committedPaid;
  const annualFromDetails =
    sumDistinctSource(annualRecords, "annual_amount", "due_amount") ||
    annualRecords.reduce(
      (sum, record) => sum + (Number(record.installment_amount) || 0),
      0,
    );
  const committedFromDetails =
    sumDistinctSource(
      committedRecords,
      "committed_amount",
      "eligible_amount",
    ) ||
    committedRecords.reduce(
      (sum, record) => sum + (Number(record.installment_amount) || 0),
      0,
    );
  const newFromDetails = requestRecords.reduce(
    (sum, record) =>
      sum +
      (Number(record.installment_amount) ||
        Number(record.new_request_amount) ||
        0),
    0,
  );
  const committed = committedRecords.length
    ? committedFromDetails
    : hasValue(aggregate[prefix + "_committed_this_fy"])
      ? Number(aggregate[prefix + "_committed_this_fy"]) || 0
      : committedFromDetails;
  const annual = storedAnnualRecords.length
    ? annualFromDetails
    : hasValue(aggregate[prefix + "_annual_amount"])
      ? Number(aggregate[prefix + "_annual_amount"]) || 0
      : isNewJoinerSource
        ? 0
        : fallbackAnnual;
  const paid = hasValue(aggregate[prefix + "_paid_amount"])
    ? Number(aggregate[prefix + "_paid_amount"]) || 0
    : paidFromDetails;
  const dueFromDetails = annualRecords.reduce((sum, record) => {
    if (hasValue(record.due_amount))
      return sum + Math.max(0, Number(record.due_amount) || 0);
    const annualDueBase =
      Number(record.annual_amount ?? record.installment_amount ?? 0) || 0;
    const alreadyPaid = Number(record.paid_amount) || 0;
    return sum + Math.max(0, annualDueBase - alreadyPaid);
  }, 0);
  const due = storedAnnualRecords.length
    ? dueFromDetails
    : hasValue(aggregate[prefix + "_due_amount"])
      ? Number(aggregate[prefix + "_due_amount"]) || 0
      : isNewJoinerSource
        ? 0
        : fallbackDue;
  const annualPaidForThisYear = storedAnnualRecords.length
    ? annualPaid
    : Math.max(0, paid - committedPaid);
  const newAmount =
    newFromDetails > 0
      ? newFromDetails
      : hasValue(aggregate[prefix + "_new_amount"])
        ? Number(aggregate[prefix + "_new_amount"]) || 0
        : Math.max(0, annual - annualPaidForThisYear);
  const delta = Math.max(0, paid + newAmount - (committed + annual));
  const committedMonth =
    committedRecords.find((record) => record.payment_month)?.payment_month ||
    "";
  const currentMonth = new Date().toLocaleString("en-US", { month: "short" });
  const committedMonthIndex = MONTHS.indexOf(
    String(committedMonth).slice(0, 3),
  );
  const currentMonthIndex = MONTHS.indexOf(currentMonth);
  const committedStatus = committedRecords.some(
    (record) => isPaid(record) || Number(record.paid_amount) > 0,
  )
    ? "Paid"
    : committedRecords.some((record) => record.payment_status)
      ? "Due"
      : committedRecords.length
        ? committedMonthIndex >= 0 &&
          currentMonthIndex >= 0 &&
          committedMonthIndex < currentMonthIndex
          ? "Paid"
          : "Due"
        : "";
  const installmentCount = requestRecords.length
    ? Math.max(
        ...requestRecords.map((record) => Number(record.installment_no) || 1),
      )
    : 1;
  const retention =
    requestRecords.find((record) => record.retention_period_months != null)
      ?.retention_period_months ??
    details.find((record) => record.retention_period_months != null)
      ?.retention_period_months ??
    0;
  const repay =
    requestRecords.some(
      (record) =>
        record.repay_if_leaves === true ||
        String(record.repay_if_leaves).toLowerCase() === "true" ||
        Number(record.retention_period_months) > 0,
    ) ||
    details.some(
      (record) =>
        record.repay_if_leaves === true ||
        String(record.repay_if_leaves).toLowerCase() === "true" ||
        Number(record.retention_period_months) > 0,
    );
  const hasCommittedSource =
    committedRecords.length > 0 ||
    hasValue(aggregate[prefix + "_committed_this_fy"]);
  const hasAnnualSource =
    annualRecords.length > 0 || hasValue(aggregate[prefix + "_annual_amount"]);
  const hasPaidSource =
    storedAnnualRecords.length > 0 ||
    storedCommittedRecords.length > 0 ||
    hasValue(aggregate[prefix + "_paid_amount"]) ||
    (!isNewJoinerSource && fallbackDue > 0 && fallbackAnnual > 0);
  const hasDueSource =
    annualRecords.length > 0 || hasValue(aggregate[prefix + "_due_amount"]);
  return {
    committed,
    committedMonth,
    committedStatus,
    annual,
    paid,
    annualPaid,
    annualPaidForThisYear,
    due,
    newAmount,
    delta,
    thisYearRequest: annualPaidForThisYear + newAmount,
    hasCommittedSource,
    hasAnnualSource,
    hasPaidSource,
    hasDueSource,
    annualRecords,
    committedRecords,
    requestRecords,
    installmentCount,
    retention: Number(retention) || 0,
    repay,
  };
}
function splitAmount(total, count) {
  const safeCount = Math.max(1, Number(count) || 1);
  const cents = Math.round((Number(total) || 0) * 100);
  const base = Math.floor(cents / safeCount);
  const remainder = cents - base * safeCount;
  return Array.from(
    { length: safeCount },
    (_, index) => (base + (index === safeCount - 1 ? remainder : 0)) / 100,
  );
}

export function buildExceptionalAggregateRecord(row, kind, newAmount) {
  const pb = getExceptionalBonusSummary(row, "PB");
  const rb = getExceptionalBonusSummary(row, "RB");
  const nextPB =
    kind === "PB"
      ? {
          ...pb,
          newAmount,
          delta: Math.max(0, pb.paid + newAmount - (pb.committed + pb.annual)),
        }
      : pb;
  const nextRB =
    kind === "RB"
      ? {
          ...rb,
          newAmount,
          delta: Math.max(0, rb.paid + newAmount - (rb.committed + rb.annual)),
        }
      : rb;
  const hike = Number(row.appraisalRecord?.hike_amount) || 0;
  const record = {
    emp_id: row.empId,
    record_type: "CONSOLIDATED",
    bonus_type: "PB/RB",
    source: "Exceptional request",
    pb_new_amount: nextPB.newAmount,
    pb_delta: nextPB.delta,
    rb_new_amount: nextRB.newAmount,
    rb_delta: nextRB.delta,
    total_to_be_paid_this_fy: nextPB.committed + nextRB.committed,
    total_paid_amount: nextPB.paid + nextRB.paid,
    total_new_bonus: nextPB.newAmount + nextRB.newAmount,
    total_bonus_delta: nextPB.delta + nextRB.delta,
    hike_amount: hike,
    budget_delta: hike + nextPB.delta + nextRB.delta,
  };
  if (nextPB.hasCommittedSource) record.pb_committed_this_fy = nextPB.committed;
  if (nextPB.hasAnnualSource) record.pb_annual_amount = nextPB.annual;
  if (nextPB.hasPaidSource) record.pb_paid_amount = nextPB.paid;
  if (nextPB.hasDueSource) record.pb_due_amount = nextPB.due;
  if (nextRB.hasCommittedSource) record.rb_committed_this_fy = nextRB.committed;
  if (nextRB.hasAnnualSource) record.rb_annual_amount = nextRB.annual;
  if (nextRB.hasPaidSource) record.rb_paid_amount = nextRB.paid;
  if (nextRB.hasDueSource) record.rb_due_amount = nextRB.due;
  return record;
}

function EditableNumber({ value, readOnly, onSave, className = "h-8 w-28" }) {
  return (
    <input
      key={numberValue(value)}
      type="number"
      min="0"
      step="0.01"
      disabled={readOnly}
      defaultValue={numberValue(value)}
      onBlur={(event) => {
        if (event.target.value !== numberValue(value))
          onSave?.(event.target.value);
      }}
      className={
        className +
        " rounded border border-slate-300 bg-white px-2 text-right text-xs tabular-nums disabled:bg-slate-50"
      }
    />
  );
}

function EmployeeCell({ row, onEmployeeInfo }) {
  return (
    <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-left align-top">
      <div className="flex items-center gap-2">
        <span className="min-w-0 text-xs font-semibold text-[#12304F]">
          {row.empId || row.emp_id} - {row.name || row.employee_name}
        </span>
        <button
          type="button"
          title="Employee information"
          aria-label={"Employee information for " + (row.empId || row.emp_id)}
          onClick={() => onEmployeeInfo?.(row)}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-[#b8c6d8] text-[11px] font-bold text-[#1559a6] hover:bg-[#edf4fb]"
        >
          i
        </button>
      </div>
      <div className="text-[10px] text-slate-500">{row.designation || "—"}</div>
    </td>
  );
}

export function ScheduleList({ records, empty = "No instalments" }) {
  if (!records?.length)
    return <span className="text-[11px] text-slate-400">{empty}</span>;
  return (
    <div className="min-w-36 space-y-1">
      {records.map((record, index) => {
        const paymentStatus = String(record.payment_status || "")
          .trim()
          .toLowerCase();
        const status = isPaid(record)
          ? "Paid"
          : paymentStatus === "pending"
            ? "Pending"
            : paymentStatus === "cancelled"
              ? "Cancelled"
              : Number(record.paid_amount) > 0
                ? "Short"
                : "Due";
        const amount =
          Number(record.installment_amount) ||
          Number(record.due_amount) ||
          Number(record.annual_amount) ||
          Number(record.paid_amount) ||
          0;
        return (
          <div
            key={
              record.ROWID ||
              record.rowid ||
              [
                record.record_type,
                record.source,
                record.installment_no,
                record.payment_month,
                index,
              ].join("-")
            }
            className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1 text-[10px]"
          >
            <span className="font-medium text-slate-600">
              {record.payment_month || "Month not set"}
            </span>
            <span className="tabular-nums text-slate-700">{money(amount)}</span>
            <span
              className={
                status === "Paid"
                  ? "font-semibold text-emerald-700"
                  : status === "Short"
                    ? "font-semibold text-amber-700"
                    : "font-semibold text-slate-500"
              }
            >
              {status}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function schedulePayload(row, kind, record, patch) {
  return {
    emp_id: row.empId,
    record_type: kind,
    bonus_type: kind,
    source: record?.source || "Exceptional request",
    installment_no: Number(record?.installment_no || 1),
    payment_month: record?.payment_month || "",
    installment_amount: Number(record?.installment_amount ?? 0) || 0,
    new_request_amount:
      Number(record?.new_request_amount ?? record?.installment_amount ?? 0) ||
      0,
    payment_status: record?.payment_status || "Pending",
    retention_period_months: record?.retention_period_months ?? 0,
    repay_if_leaves:
      record?.repay_if_leaves === true ||
      String(record?.repay_if_leaves).toLowerCase() === "true",
    ...patch,
  };
}

function NewScheduleCell({ row, kind, summary, readOnly, onSave }) {
  const defaultMonth =
    summary.annualRecords.find(
      (record) => !isPaid(record) && record.payment_month,
    )?.payment_month ||
    row[kind === "PB" ? "monthPB" : "monthRB"] ||
    row[kind === "PB" ? "month_pb" : "month_rb"] ||
    "";
  const records = summary.requestRecords.length
    ? summary.requestRecords
    : [
        {
          source: "Exceptional request",
          installment_no: 1,
          payment_month: defaultMonth,
          installment_amount: summary.newAmount,
          new_request_amount: summary.newAmount,
          payment_status: "Pending",
        },
      ];
  const saveMonth = (record, month) => {
    const next = records.map((item) =>
      item.installment_no === record.installment_no
        ? { ...item, payment_month: month }
        : item,
    );
    const total = next.reduce(
      (sum, item) => sum + (Number(item.installment_amount) || 0),
      0,
    );
    onSave?.("BONUS", {
      records: [
        ...next.map((item) =>
          schedulePayload(row, kind, item, {
            payment_month: item.payment_month || "",
          }),
        ),
        buildExceptionalAggregateRecord(row, kind, total),
      ],
    });
  };
  const saveAmount = (record, value) => {
    const next = records.map((item) =>
      item.installment_no === record.installment_no
        ? {
            ...item,
            installment_amount: Number(value) || 0,
            new_request_amount: Number(value) || 0,
          }
        : item,
    );
    const total = next.reduce(
      (sum, item) => sum + (Number(item.installment_amount) || 0),
      0,
    );
    onSave?.("BONUS", {
      records: [
        ...next.map((item) =>
          schedulePayload(row, kind, item, {
            installment_amount: Number(item.installment_amount) || 0,
            new_request_amount: Number(item.installment_amount) || 0,
          }),
        ),
        buildExceptionalAggregateRecord(row, kind, total),
      ],
    });
  };
  return (
    <div className="min-w-44 space-y-1">
      {records.map((record, index) => (
        <div
          key={record.ROWID || record.installment_no || index}
          className="flex items-center gap-1"
        >
          <select
            disabled={readOnly}
            value={record.payment_month || ""}
            onChange={(event) => saveMonth(record, event.target.value)}
            className="h-7 w-[78px] rounded border border-slate-300 bg-white px-1 text-[10px] disabled:bg-slate-50"
          >
            <option value="">Month</option>
            {record.payment_month && !MONTHS.includes(record.payment_month) && (
              <option value={record.payment_month}>
                {record.payment_month}
              </option>
            )}
            {MONTHS.map((month) => (
              <option key={month} value={month}>
                {month}
              </option>
            ))}
          </select>
          <EditableNumber
            value={
              record.installment_amount === undefined ||
              record.installment_amount === null ||
              record.installment_amount === ""
                ? summary.newAmount / records.length
                : record.installment_amount
            }
            readOnly={readOnly}
            className="h-7 w-20"
            onSave={(value) => saveAmount(record, value)}
          />
        </div>
      ))}
    </div>
  );
}

export function ExceptionalBonusView({
  rows = [],
  tab,
  data = {},
  onSave,
  readOnly = false,
  onEmployeeInfo,
  onSendForApproval,
  onWithdraw,
  withdrawingKey = "",
  cycleName = "",
}) {
  const [showExtraColumns, setShowExtraColumns] = useState(false);
  const cycleYear =
    String(cycleName || "").match(/\b20\d{2}(?:[-/–]\d{2,4})?\b/)?.[0] || "";
  const annualLabel = cycleYear ? "Annual " + cycleYear : "Annual";
  const appraisal = Array.isArray(data.appraisal) ? data.appraisal : [];
  const bonuses = Array.isArray(data.bonuses) ? data.bonuses : [];
  const requests = Array.isArray(data.requests) ? data.requests : [];
  const requestByEmployee = useMemo(() => {
    const map = new Map();
    [...requests]
      .sort(
        (a, b) =>
          Date.parse(b.created_at || b.CREATEDTIME || 0) -
          Date.parse(a.created_at || a.CREATEDTIME || 0),
      )
      .forEach((request) => {
        const key = keyOf(request);
        if (key && !map.has(key)) map.set(key, request);
      });
    return map;
  }, [requests]);
  const appraisalByEmployee = useMemo(
    () => new Map(appraisal.map((record) => [keyOf(record), record])),
    [appraisal],
  );
  const bonusByEmployee = useMemo(() => {
    const grouped = new Map();
    bonuses.forEach((record) => {
      const key = keyOf(record);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(record);
    });
    return grouped;
  }, [bonuses]);
  const employees = useMemo(
    () =>
      rows.map((row) => {
        const key = keyOf(row);
        return {
          ...row,
          empId: row.empId || row.emp_id,
          name: row.name || row.employee_name,
          appraisalRecord: appraisalByEmployee.get(key) || {},
          bonusRecords: bonusByEmployee.get(key) || [],
          requestRecord: requestByEmployee.get(key) || {},
        };
      }),
    [rows, appraisalByEmployee, bonusByEmployee, requestByEmployee],
  );

  const saveAppraisal = (row, field, value) =>
    onSave?.("APPRAISAL", { emp_id: row.empId, [field]: value });
  const saveNewAmount = (row, kind, value) => {
    const summary = getExceptionalBonusSummary(row, kind);
    const amount = Number(value) || 0;
    const shares = splitAmount(
      amount,
      Math.max(1, summary.requestRecords.length),
    );
    const defaultMonth =
      summary.annualRecords.find(
        (record) => !isPaid(record) && record.payment_month,
      )?.payment_month ||
      row[kind === "PB" ? "monthPB" : "monthRB"] ||
      "";
    const records = summary.requestRecords.length
      ? summary.requestRecords.map((record, index) =>
          schedulePayload(row, kind, record, {
            installment_amount: shares[index],
            new_request_amount: shares[index],
          }),
        )
      : amount > 0
        ? [
            schedulePayload(row, kind, {
              source: "Exceptional request",
              installment_no: 1,
              payment_month: defaultMonth,
              installment_amount: amount,
              new_request_amount: amount,
              payment_status: "Pending",
              retention_period_months: kind === "RB" ? summary.retention : 0,
              repay_if_leaves: kind === "RB" ? summary.repay : false,
            }),
          ]
        : [];
    records.push(buildExceptionalAggregateRecord(row, kind, amount));
    onSave?.("BONUS", { records });
  };
  const saveInstallmentCount = (row, kind, count) => {
    const summary = getExceptionalBonusSummary(row, kind);
    const existing = summary.requestRecords;
    const amount = summary.newAmount;
    const shares = splitAmount(amount, count);
    const defaultMonths = summary.annualRecords
      .filter((record) => !isPaid(record) && record.payment_month)
      .map((record) => record.payment_month);
    if (
      !defaultMonths.length &&
      (row[kind === "PB" ? "monthPB" : "monthRB"] ||
        row[kind === "PB" ? "month_pb" : "month_rb"])
    ) {
      defaultMonths.push(
        row[kind === "PB" ? "monthPB" : "monthRB"] ||
          row[kind === "PB" ? "month_pb" : "month_rb"],
      );
    }
    const records = [];
    for (let index = 1; index <= count; index += 1) {
      const previous = existing.find(
        (record) => Number(record.installment_no || 1) === index,
      ) || {
        source: "Exceptional request",
        installment_no: index,
        payment_month: defaultMonths[index - 1] || "",
        payment_status: "Pending",
      };
      records.push(
        schedulePayload(row, kind, previous, {
          installment_no: index,
          installment_amount: shares[index - 1],
          new_request_amount: shares[index - 1],
          payment_status: previous.payment_status || "Pending",
        }),
      );
    }
    existing
      .filter((record) => Number(record.installment_no || 1) > count)
      .forEach((record) => {
        records.push(
          schedulePayload(row, kind, record, { payment_status: "Cancelled" }),
        );
      });
    records.push(buildExceptionalAggregateRecord(row, kind, amount));
    onSave?.("BONUS", { records });
  };
  const saveRepay = (row, value) => {
    const summary = getExceptionalBonusSummary(row, "RB");
    const defaultMonth =
      summary.annualRecords.find(
        (record) => !isPaid(record) && record.payment_month,
      )?.payment_month ||
      row.monthRB ||
      "";
    const records = summary.requestRecords.length
      ? summary.requestRecords.map((record) =>
          schedulePayload(row, "RB", record, {
            repay_if_leaves: value !== "No repayment",
            retention_period_months:
              value === "No repayment" ? 0 : Number(value),
          }),
        )
      : [
          schedulePayload(row, "RB", null, {
            emp_id: row.empId,
            installment_no: 1,
            payment_month: defaultMonth,
            installment_amount: summary.newAmount,
            new_request_amount: summary.newAmount,
            repay_if_leaves: value !== "No repayment",
            retention_period_months:
              value === "No repayment" ? 0 : Number(value),
          }),
        ];
    records.push(buildExceptionalAggregateRecord(row, "RB", summary.newAmount));
    onSave?.("BONUS", { records });
  };

  if (tab === "Appraisal Sheet") {
    const columns = [
      ["Reason", "reason", "text"],
      ["Offer CTC", "offer_ctc", "number"],
      ["Request Status", "request_status", "request"],
      ["Current Approver", "current_approver", "approver"],
      ["Hike Amount", "hike_amount", "number"],
      ["Hike %", "hike_percentage", "number"],
      ["Effective Date", "effective_date", "date"],
      ["New Base Salary", "new_base_salary", "number"],
      ["PB Paid So Far", "pb_paid", "summary"],
      ["PB Instalments", "pb_instalments", "annualSchedule"],
      ["New PB", "pb_new", "newBonus"],
      ["PB Instalment", "pb_count", "count"],
      ["Month (New PB)", "pb_months", "newSchedule"],
      ["PB for This Year", "pb_this_year", "summary"],
      ["RB Paid So Far", "rb_paid", "summary"],
      ["RB Instalments", "rb_instalments", "annualSchedule"],
      ["New RB", "rb_new", "newBonus"],
      ["RB Instalment", "rb_count", "count"],
      ["Month (New RB)", "rb_months", "newSchedule"],
      ["RB for This Year", "rb_this_year", "summary"],
      ["Repay if Leaves (RB)", "rb_repay", "repay"],
      ["Target PB Next Year", "target_pb_next_year", "number"],
      ["New Title", "new_title", "text"],
      ["Delta from Exceptional Budget", "budget_delta", "summary"],
      ["Justification", "justification", "justification"],
      ...(showExtraColumns
        ? [
            ["Appraiser Tech-ED", "appraiserTechED", "rowText"],
            ["Comp. Manager", "compManager", "rowText"],
            ["Wissen Experience", "wissenExperience", "rowText"],
            ["Total Experience", "totalExperience", "rowText"],
            ["Manager Rating", "managerRating", "rowText"],
            ["Client Rating", "clientRating", "rowText"],
            ["Interview Count", "interviewCount", "rowText"],
            ["RR%", "rrPercent", "rowText"],
            ["Gross Margin", "grossMargin", "rowText"],
            [
              "Previous Total Rewards",
              "previousAppraisalTotalCtcWithRewards",
              "rowMoney",
            ],
            ["Current Annual Base Pay", "currentAnnualBasePay", "rowMoney"],
            ["Annual Hike Amount", "annualHikeAmount", "rowMoney"],
            ["Annual Hike %", "annualHikePercentage", "rowText"],
            ["PB to be paid this FY", "pbToBePaid", "rowMoney"],
            ["Month (PB)", "monthPB", "rowText"],
            ["Target PB Set Last Year", "targetPBAllocatedForMay", "rowMoney"],
            ["Target Criteria Set", "targetPBCriteria", "rowText"],
            ["RB to be paid this FY", "rbToBePaid", "rowMoney"],
            ["Month (RB)", "monthRB", "rowText"],
            ["Joining Bonus", "joiningBonus", "rowMoney"],
            ["Total Bonus (This Year)", "total_bonus", "summary"],
            ["Flags", "flags", "rowText"],
            ["Employment Status", "status", "rowText"],
          ]
        : []),
    ];
    return (
      <div className="space-y-2">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowExtraColumns((value) => !value)}
            className="rounded-md border border-[#cbd5e1] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#12304F] hover:bg-[#f1f5f9]"
          >
            {showExtraColumns ? "Hide extra columns" : "More employee columns"}
          </button>
        </div>
        <div className="overflow-auto rounded-md border border-[#d9dee7] bg-white">
          <table className="min-w-[2550px] w-full border-collapse">
            <thead className="sticky top-0 z-20 bg-[#dfe8f3] text-[#12304F]">
              <tr>
                <th className="sticky left-0 z-10 bg-[#dfe8f3] px-3 py-3 text-left text-xs">
                  Employee
                </th>
                <th className="px-3 py-3 text-left text-xs">Action</th>
                {columns.map(([label]) => (
                  <th key={label} className="px-3 py-3 text-left text-xs">
                    {label}
                  </th>
                ))}
                <th className="sticky right-0 bg-[#dfe8f3] px-4 py-3 text-left text-xs">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {employees.map((row) => {
                const record = row.appraisalRecord;
                const pb = getExceptionalBonusSummary(row, "PB");
                const rb = getExceptionalBonusSummary(row, "RB");
                return (
                  <tr key={row.empId} className="hover:bg-[#f5f8fc]">
                    <EmployeeCell row={row} onEmployeeInfo={onEmployeeInfo} />
                    <td className="border-b border-r border-[#e1e7ef] px-2 py-2 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {onSendForApproval &&
                          ["approved", "sent back"].includes(
                            String(row.requestRecord?.request_status || "")
                              .trim()
                              .toLowerCase(),
                          ) && (
                            <button
                              type="button"
                              disabled={
                                readOnly ||
                                withdrawingKey === keyOf(row) ||
                                !row.appraisalRecord?.emp_id
                              }
                              title="Send the approved Exceptional request for appraisal approval"
                              onClick={() => onSendForApproval(row)}
                              className="rounded-md bg-[#14A3A3] px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-[#108b8b] disabled:cursor-not-allowed disabled:bg-slate-300"
                            >
                              {String(
                                row.requestRecord?.request_status || "",
                              ).toLowerCase() === "sent back"
                                ? "Resend"
                                : "Send for Approval"}
                            </button>
                          )}
                        {onWithdraw &&
                          ["in approval", "sent back"].includes(
                            String(row.requestRecord?.request_status || "")
                              .trim()
                              .toLowerCase(),
                          ) && (
                            <button
                              type="button"
                              disabled={
                                readOnly || withdrawingKey === keyOf(row)
                              }
                              title="Withdraw this Exceptional appraisal from approval"
                              onClick={() => onWithdraw(row)}
                              className="rounded-md border border-[#B42318] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#B42318] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {withdrawingKey === keyOf(row)
                                ? "Withdrawing…"
                                : "Withdraw"}
                            </button>
                          )}
                        {(!onSendForApproval ||
                          !["approved", "sent back"].includes(
                            String(row.requestRecord?.request_status || "")
                              .trim()
                              .toLowerCase(),
                          )) &&
                          (!onWithdraw ||
                            !["in approval", "sent back"].includes(
                              String(row.requestRecord?.request_status || "")
                                .trim()
                                .toLowerCase(),
                            )) && (
                            <span className="text-[11px] text-slate-400">
                              —
                            </span>
                          )}
                      </div>
                    </td>
                    {columns.map(([, field, type]) => {
                      if (type === "summary") {
                        const value =
                          field === "pb_paid"
                            ? pb.annualPaidForThisYear
                            : field === "rb_paid"
                              ? rb.annualPaidForThisYear
                              : field === "pb_this_year"
                                ? pb.thisYearRequest
                                : field === "rb_this_year"
                                  ? rb.thisYearRequest
                                  : field === "total_bonus"
                                    ? pb.thisYearRequest + rb.thisYearRequest
                                    : field === "budget_delta"
                                      ? (Number(record.hike_amount) || 0) +
                                        pb.delta +
                                        rb.delta
                                      : 0;
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2 text-right text-xs tabular-nums"
                          >
                            {money(value)}
                          </td>
                        );
                      }
                      if (type === "request")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2 text-xs"
                          >
                            {row.requestRecord.request_status ||
                              "Not submitted"}
                          </td>
                        );
                      if (type === "approver")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2 text-xs"
                          >
                            {row.requestRecord.approval_assignee_name ||
                              (String(
                                row.requestRecord.approval_chain || "",
                              ).toUpperCase() === "GLOBAL_HR"
                                ? "Global HR"
                                : row.requestRecord.approval_chain
                                  ? "Assigned Location HR"
                                  : "—")}
                          </td>
                        );
                      if (type === "justification")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2 text-xs"
                          >
                            {row.requestRecord.justification ||
                              record.reason ||
                              "—"}
                          </td>
                        );
                      if (type === "rowText")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2 text-xs"
                          >
                            {rowValue(row, field) ?? "—"}
                          </td>
                        );
                      if (type === "rowMoney") {
                        const raw = rowValue(row, field);
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2 text-right text-xs tabular-nums"
                          >
                            {raw === undefined || raw === null || raw === ""
                              ? "—"
                              : money(raw)}
                          </td>
                        );
                      }
                      if (type === "annualSchedule")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2"
                          >
                            <ScheduleList
                              records={
                                field === "pb_instalments"
                                  ? pb.annualRecords
                                  : rb.annualRecords
                              }
                            />
                          </td>
                        );
                      if (type === "newBonus")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2"
                          >
                            <EditableNumber
                              value={
                                field === "pb_new" ? pb.newAmount : rb.newAmount
                              }
                              readOnly={readOnly}
                              onSave={(value) =>
                                saveNewAmount(
                                  row,
                                  field === "pb_new" ? "PB" : "RB",
                                  value,
                                )
                              }
                            />
                          </td>
                        );
                      if (type === "count") {
                        const summary = field === "pb_count" ? pb : rb;
                        const kind = field === "pb_count" ? "PB" : "RB";
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2"
                          >
                            <select
                              disabled={readOnly}
                              value={String(summary.installmentCount)}
                              onChange={(event) =>
                                saveInstallmentCount(
                                  row,
                                  kind,
                                  Number(event.target.value),
                                )
                              }
                              className="h-8 w-16 rounded border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-50"
                            >
                              {[1, 2, 3, 4].map((count) => (
                                <option key={count} value={count}>
                                  {count}
                                </option>
                              ))}
                            </select>
                          </td>
                        );
                      }
                      if (type === "newSchedule")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2"
                          >
                            <NewScheduleCell
                              row={row}
                              kind={field === "pb_months" ? "PB" : "RB"}
                              summary={field === "pb_months" ? pb : rb}
                              readOnly={readOnly}
                              onSave={onSave}
                            />
                          </td>
                        );
                      if (type === "repay")
                        return (
                          <td
                            key={field}
                            className="border-b border-r border-[#e1e7ef] px-2 py-2"
                          >
                            <select
                              disabled={readOnly}
                              value={
                                rb.repay
                                  ? String(rb.retention || 12)
                                  : "No repayment"
                              }
                              onChange={(event) =>
                                saveRepay(row, event.target.value)
                              }
                              className="h-8 min-w-28 rounded border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-50"
                            >
                              <option value="No repayment">No repayment</option>
                              {[6, 12, 18, 24].map((months) => (
                                <option key={months} value={months}>
                                  Within {months} months
                                </option>
                              ))}
                            </select>
                          </td>
                        );
                      const value = record[field];
                      return (
                        <td
                          key={field}
                          className="border-b border-r border-[#e1e7ef] px-2 py-2 text-xs"
                        >
                          {type === "number" ? (
                            <EditableNumber
                              value={value}
                              readOnly={readOnly}
                              onSave={(next) => saveAppraisal(row, field, next)}
                            />
                          ) : (
                            <input
                              key={String(value ?? "")}
                              type={type === "date" ? "date" : "text"}
                              disabled={readOnly}
                              defaultValue={
                                type === "date" && value
                                  ? String(value).slice(0, 10)
                                  : value || ""
                              }
                              onBlur={(event) => {
                                const currentValue =
                                  type === "date" && value
                                    ? String(value).slice(0, 10)
                                    : value || "";
                                if (event.target.value !== currentValue)
                                  saveAppraisal(row, field, event.target.value);
                              }}
                              className="h-8 min-w-28 rounded border border-slate-300 bg-white px-2 text-xs disabled:bg-slate-50"
                            />
                          )}
                        </td>
                      );
                    })}
                    <td className="sticky right-0 whitespace-nowrap border-b border-l border-[#e1e7ef] bg-white px-3 py-2 text-xs shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.2)]">
                      <span
                        className={
                          "inline-flex rounded-full px-2 py-1 font-semibold " +
                          (record.appraisal_status === "Approved"
                            ? "bg-emerald-50 text-emerald-700"
                            : ["Pending Approval", "In approval"].includes(
                                  record.appraisal_status,
                                )
                              ? "bg-amber-50 text-amber-700"
                              : ["Rejected", "Withdrawn", "Cancelled"].includes(
                                    record.appraisal_status,
                                  )
                                ? "bg-rose-50 text-rose-700"
                                : record.appraisal_status === "Sent back"
                                  ? "bg-orange-50 text-orange-700"
                                  : "bg-slate-100 text-slate-700")
                        }
                      >
                        {record.appraisal_status || "Draft"}
                      </span>
                      <button
                        type="button"
                        aria-label={"Status details for " + row.empId}
                        onClick={() => onEmployeeInfo?.(row)}
                        className="ml-2 inline-flex size-7 items-center justify-center rounded-full border border-[#d9dee7] font-bold text-[#12304F]"
                      >
                        i
                      </button>
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-[#dfe8f3] text-xs font-bold text-[#12304F]">
                <td className="sticky left-0 bg-[#dfe8f3] px-3 py-2">
                  Total · {employees.length}
                </td>
                <td />
                {columns.map(([, field]) => {
                  const kind = field.startsWith("rb") ? "RB" : "PB";
                  const sum =
                    field === "hike_amount"
                      ? employees.reduce(
                          (n, e) =>
                            n + (Number(e.appraisalRecord.hike_amount) || 0),
                          0,
                        )
                      : field === "pb_new" || field === "rb_new"
                        ? employees.reduce(
                            (n, e) =>
                              n + getExceptionalBonusSummary(e, kind).newAmount,
                            0,
                          )
                        : null;
                  return (
                    <td
                      key={field}
                      className="px-3 py-2 text-right tabular-nums"
                    >
                      {sum === null ? "" : money(sum)}
                    </td>
                  );
                })}
                <td className="sticky right-0 bg-[#dfe8f3]" />
              </tr>
            </tbody>
          </table>
          {!employees.length && (
            <p className="p-8 text-center text-xs text-slate-500">
              No active eligible employees are available in this Exceptional
              cycle.
            </p>
          )}
        </div>
        <p className="px-2 text-xs text-slate-600">
          Showing {employees.length} employees · {cycleName}
        </p>
      </div>
    );
  }

  if (tab === "Consolidated") {
    return (
      <ExceptionalConsolidatedGrid
        employees={employees}
        cycleName={cycleName}
        getSummary={getExceptionalBonusSummary}
        onEmployeeInfo={onEmployeeInfo}
      />
    );
  }

  return (
    <ExceptionalScheduleGrid
      employees={employees}
      kind={tab === "PB" ? "PB" : "RB"}
      cycleName={cycleName}
      getSummary={getExceptionalBonusSummary}
    />
  );
}
