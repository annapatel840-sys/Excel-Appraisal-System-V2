import { useEffect, useMemo, useRef, useState } from "react";

import { ExceptionalConsolidatedGrid } from "./ExceptionalConsolidatedGrid";
import { ExceptionalMonthGrid } from "./ExceptionalMonthGrid";
import { ColumnFilter } from "@/components/appraisal/ColumnFilter";
import { useTableFilters } from "@/components/employee-master/FilterableTable";
import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { getSelectedEmpId } from "@/lib/selected-employee";
import { ExceptionalPayoutGrid } from "./ExceptionalPayoutGrid";
import { ReviewButtons } from "./ExceptionalReview";
import { ExceptionalStatusTag } from "./ExceptionalStatusTag";
import {
  employmentStatusOf,
  appraisalStatusOf,
  canReview,
  canSendForApproval,
  canWithdraw,
  requestStatusOf,
} from "./exceptional-status";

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
const isPayoutUploadRecord = (row) =>
  /bonus payout upload/i.test(sourceOf(row));
const isRequestRecord = (row) =>
  !isPayoutUploadRecord(row) &&
  (/exceptional|request/.test(sourceOf(row)) ||
    Number(row?.new_request_amount) > 0);
const isCommittedRecord = (row) =>
  !isPayoutUploadRecord(row) &&
  (/joiner|offer|committed/.test(sourceOf(row)) ||
    Number(row?.committed_amount) > 0);
const isAnnualRecord = (row) =>
  !isPayoutUploadRecord(row) &&
  (/annual/.test(sourceOf(row)) ||
    Number(row?.annual_amount) > 0 ||
    Number(row?.due_amount) > 0);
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

// Draft rows typed on the Detailed Screen live in the browser until the request is sent
// for approval. This overlays them on the stored Bonus_Details rows (same row key the
// backend uses: summary row by type; others by type + bonus type + source + instalment no).
const bonusDraftKey = (record) => {
  const type = String(record?.record_type || "").trim().toUpperCase();
  if (type === "CONSOLIDATED") return "CONSOLIDATED";
  return [type, String(record?.bonus_type || type).trim().toUpperCase(), String(record?.source || "").trim().toLowerCase(), record?.installment_no ?? ""].join("|");
};
export function mergeBonusDraft(stored = [], draft = []) {
  if (!Array.isArray(draft) || !draft.length) return stored;
  const merged = new Map();
  (stored || []).forEach((record) => merged.set(bonusDraftKey(record), record));
  draft.forEach((record) => {
    const key = bonusDraftKey(record);
    merged.set(key, { ...(merged.get(key) || {}), ...record });
  });
  return [...merged.values()];
}

export function getExceptionalBonusSummary(row, kind) {
  const type = String(kind || "PB").toUpperCase();
  const prefix = type.toLowerCase();
  const aggregate = row?.consolidatedBonus ||
    (row?.bonusRecords || []).find(
      (record) => String(record.record_type || "").toUpperCase() === "CONSOLIDATED",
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
  // For the temporary source test, the enriched Exceptional appraisal
  // row carries the previous Payroll_Data record. Prefer it over any stale
  // shared Employee/Annual row values.
  const fallbackDue = Number(
    row?.appraisalRecord?.[prefix + "_to_be_paid"] ??
      row?.appraisalRecord?.[prefix + "ToBePaid"] ??
      row?.[prefix + "_to_be_paid"] ??
      row?.[prefix + "ToBePaid"] ??
      0,
  ) || 0;
  const fallbackAnnual = Number(
    (type === "PB"
      ? row?.appraisalRecord?.previous_year_performance_bonus ?? row?.appraisalRecord?.previousYearPerformanceBonus
      : row?.appraisalRecord?.previous_year_retention_bonus ?? row?.appraisalRecord?.previousYearRetentionBonus) ??
      (type === "PB"
        ? row?.previous_year_performance_bonus ?? row?.previousYearPerformanceBonus
        : row?.previous_year_retention_bonus ?? row?.previousYearRetentionBonus) ??
      0,
  ) || 0;
  const aggregateAnnual = hasValue(aggregate[prefix + "_annual_amount"])
    ? Number(aggregate[prefix + "_annual_amount"]) || 0
    : 0;
  const aggregateDue = hasValue(aggregate[prefix + "_due_amount"])
    ? Number(aggregate[prefix + "_due_amount"]) || 0
    : 0;
  const sourceCycleName = String(
    row?.appraisalRecord?.bonus_source_cycle_name ||
      row?.appraisalRecord?.bonusSourceCycleName ||
      row?.bonusSourceCycleName ||
      row?.bonus_source_cycle_name ||
      "",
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
  const payoutRecords = details
    .filter(isPayoutUploadRecord)
    .sort((a, b) => String(a.payment_month || "").localeCompare(String(b.payment_month || "")));
  const uploadedPaid = payoutRecords.reduce(
    (sum, record) => sum + (Number(record.paid_amount) || 0),
    0,
  );
  // Current-cycle paid values come only from the explicit payout upload.
  const paidFromDetails = uploadedPaid;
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
  const appraisalNewValue = row?.appraisalRecord?.[type === "PB" ? "new_pb" : "new_rb"];
  const aggregateNewValue = hasValue(aggregate[prefix + "_new_amount"])
    ? Number(aggregate[prefix + "_new_amount"]) || 0
    : null;
  const newAmount =
    newFromDetails > 0
      ? newFromDetails
      : hasValue(appraisalNewValue)
        ? Number(appraisalNewValue) || 0
        : aggregateNewValue || 0;
  // Committed this FY = previous-cycle bonus + the previous-cycle amount still
  // to be paid. The latest Annual bonus remains a separate "For This Year" value.
  const priorExceptionalRecords = committedRecords.filter((record) =>
    /previous cycle committed/i.test(sourceOf(record)),
  );
  const priorExceptionalBase = sumDistinctSource(
    priorExceptionalRecords,
    "committed_amount",
    "eligible_amount",
  );
  // For the consolidated view, the archived Payroll_Data bonus columns are
  // the "For This Year" source. Keep the prior-cycle To Be Paid amount separate.
  const payrollAnnualValue =
    (type === "PB"
      ? row?.appraisalRecord?.previous_year_performance_bonus ?? row?.appraisalRecord?.previousYearPerformanceBonus
      : row?.appraisalRecord?.previous_year_retention_bonus ?? row?.appraisalRecord?.previousYearRetentionBonus) ??
    row?.[
      type === "PB" ? "previous_year_performance_bonus" : "previous_year_retention_bonus"
    ] ??
    row?.[
      type === "PB" ? "previousYearPerformanceBonus" : "previousYearRetentionBonus"
    ];
  const annual = hasValue(payrollAnnualValue)
    ? Number(payrollAnnualValue) || 0
    : storedAnnualRecords.length
      ? annualFromDetails
      : priorExceptionalRecords.length
        ? priorExceptionalBase
        : hasValue(aggregate[prefix + "_annual_amount"])
          ? Number(aggregate[prefix + "_annual_amount"]) || 0
          : isNewJoinerSource ? 0 : fallbackAnnual;
  const priorCycleToBePaid = annualRecords.length
    ? sumDistinctSource(annualRecords, "due_amount", "due_amount")
    : sumDistinctSource(priorExceptionalRecords, "due_amount", "due_amount");
  const previousCommitted = committedRecords.length
    ? committedFromDetails - (annualRecords.length ? 0 : priorExceptionalBase)
    : annualRecords.length || priorExceptionalRecords.length
      ? 0
      : Number(aggregate[prefix + "_committed_this_fy"]) || 0;
  // Committed this FY is only the prior archived Payroll_Data To Be Paid value.
  // It must not include the new-joiner offer or the For This Year bonus.
  const payrollToBePaid =
    row?.appraisalRecord?.[
      type === "PB" ? "pb_to_be_paid" : "rb_to_be_paid"
    ] ??
    row?.appraisalRecord?.[
      type === "PB" ? "pbToBePaid" : "rbToBePaid"
    ] ??
    row?.[
      type === "PB" ? "pb_to_be_paid" : "rb_to_be_paid"
    ] ??
    row?.[
      type === "PB" ? "pbToBePaid" : "rbToBePaid"
    ];
  const committed = hasValue(payrollToBePaid)
    ? Number(payrollToBePaid) || 0
    : priorCycleToBePaid;
  const paid = paidFromDetails;
  const due = Math.max(0, committed + annual - paid);
  const annualPaidForThisYear = 0;
  const thisYear = annual + priorCycleToBePaid;
  // Keep the agreed positive-only delta calculation.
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
    payoutRecords.length > 0 ||
    annualRecords.some((record) => hasValue(record.paid_amount) || isPaid(record)) ||
    committedRecords.some((record) => hasValue(record.paid_amount) || isPaid(record));
  const hasDueSource =
    annualRecords.length > 0 || hasValue(aggregate[prefix + "_due_amount"]);
  // Pending (due) = Bonus_Details {pb|rb}_due_amount when stored, otherwise
  // {pb|rb}_committed_this_fy - paid. (Original: due = committed + annual - paid,
  // which counted the annual amount twice.)
  const ledgerCommitted = hasValue(aggregate[prefix + "_committed_this_fy"]) ? Number(aggregate[prefix + "_committed_this_fy"]) || 0 : null;
  const ledgerDue = hasValue(aggregate[prefix + "_due_amount"]) ? Number(aggregate[prefix + "_due_amount"]) || 0 : null;
  const ledgerPaid = hasValue(aggregate[prefix + "_paid_amount"]) ? Number(aggregate[prefix + "_paid_amount"]) || 0 : null;
  const dueFromLedger = ledgerDue !== null
    ? ledgerDue
    : ledgerCommitted !== null
      ? Math.max(0, ledgerCommitted - (ledgerPaid !== null ? ledgerPaid : paid))
      : due;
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
    thisYear,
    hasCommittedSource,
    hasAnnualSource,
    hasPaidSource,
    hasDueSource,
    annualRecords,
    committedRecords,
    requestRecords,
    payoutRecords,
    installmentCount,
    // Straight from Bonus_Details (null when the column is empty):
    //   committed -> {pb|rb}_committed_this_fy, paid -> {pb|rb}_paid_amount,
    //   due -> {pb|rb}_due_amount, installmentNo -> installment_no (PB rows).
    ledger: {
      committed: hasValue(aggregate[prefix + "_committed_this_fy"]) ? Number(aggregate[prefix + "_committed_this_fy"]) || 0 : null,
      // Original: paid: hasPaidSource ? paid : null,
      paid: ledgerPaid !== null ? ledgerPaid : hasPaidSource ? paid : null,
      // Original: due: hasDueSource ? due : null,
      due: hasDueSource ? dueFromLedger : null,
      installmentNo: (() => {
        const numbers = details
          .filter((record) => !isRequestRecord(record))
          .map((record) => Number(record.installment_no))
          .filter((value) => Number.isFinite(value) && value > 0);
        return numbers.length ? Math.max(...numbers) : null;
      })(),
    },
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
  // Previous-position columns are written only when not stored yet (see DetailScreenPage).
  const storedAgg = row.consolidatedBonus ||
    (row.bonusRecords || []).find((r) => String(r.record_type || "").toUpperCase() === "CONSOLIDATED") || {};
  // committed / annual / paid / due are INPUTS kept in Bonus_Details: the screen never writes them.
    // (Original: written when the stored value was empty.)
    const storedEmpty = (field) => storedAgg[field] === undefined || storedAgg[field] === null || storedAgg[field] === "";
  const record = {
    emp_id: row.empId,
    record_type: "CONSOLIDATED",
    pb_new_amount: nextPB.newAmount,
    rb_new_amount: nextRB.newAmount,
    total_to_be_paid_this_fy: nextPB.committed + nextRB.committed,
    total_paid_amount: nextPB.paid + nextRB.paid,
    total_new_bonus: nextPB.newAmount + nextRB.newAmount,
    hike_amount: hike,
    budget_delta: hike + nextPB.delta + nextRB.delta,
  };
  if (nextPB.hasCommittedSource && storedEmpty("pb_committed_this_fy")) record.pb_committed_this_fy = nextPB.committed;
  if (nextPB.hasAnnualSource && storedEmpty("pb_annual_amount")) record.pb_annual_amount = nextPB.annual;
  if (nextPB.hasPaidSource && storedEmpty("pb_paid_amount")) record.pb_paid_amount = nextPB.paid;
  if (nextPB.hasDueSource && storedEmpty("pb_due_amount")) record.pb_due_amount = nextPB.due;
  if (nextRB.hasCommittedSource && storedEmpty("rb_committed_this_fy")) record.rb_committed_this_fy = nextRB.committed;
  if (nextRB.hasAnnualSource && storedEmpty("rb_annual_amount")) record.rb_annual_amount = nextRB.annual;
  if (nextRB.hasPaidSource && storedEmpty("rb_paid_amount")) record.rb_paid_amount = nextRB.paid;
  if (nextRB.hasDueSource && storedEmpty("rb_due_amount")) record.rb_due_amount = nextRB.due;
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
        <button
          type="button"
          title="Open employee details"
          aria-label={"Open details for " + (row.empId || row.emp_id)}
          onClick={() => onEmployeeInfo?.(row)}
          className="min-w-0 text-left text-xs font-semibold text-[#1559a6] hover:text-[#0f4380] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1559a6]"
        >
          {row.empId || row.emp_id} - {row.name || row.employee_name}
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

const parseHistory = (value) => {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value || "[]") : value;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const lastRemarkOf = (request) => {
  const entries = parseHistory(request?.history).filter((item) => item?.remarks);
  return entries.length ? String(entries[entries.length - 1].remarks) : "";
};
const approverOf = (employee) => {
  const request = employee.requestRecord || {};
  const requestStatus = requestStatusOf(employee);
  if (requestStatus !== "in approval") {
    const appraisalStatus = appraisalStatusOf(employee);
    if (requestStatus === "rejected" || appraisalStatus === "Rejected") return "Approval Rejected";
    if (requestStatus === "approved" || appraisalStatus === "Approved") return "Approval Completed";
    // Nothing sent yet (Draft), or the request was pulled back before any decision.
    if (!requestStatus || appraisalStatus === "Draft" || appraisalStatus === "Withdrawn") {
      return "Approval process yet to start";
    }
    return ""; // sent back / cancelled: unchanged
  }
  // The stage the request is waiting at right now, e.g. "Finance Controller · Rajesh S".
  if (request.current_approver) return request.current_approver;
  return (
    request.approval_assignee_name ||
    (String(request.approval_chain || "").toUpperCase() === "GLOBAL_HR"
      ? "Global HR"
      : request.approval_chain
        ? "Assigned Location HR"
        : "")
  );
};
const employmentOf = (employee) => {
  const status = employmentStatusOf(employee);
  if (status === "active") return "Active";
  if (status === "inactive") return "Inactive";
  return "";
};

// Reference pill button (".rl").
const PILL =
  "h-[22px] whitespace-nowrap rounded-[11px] border border-[#17365d] bg-white px-2.5 text-[10.5px] font-bold text-[#17365d] hover:bg-[#dcebff] disabled:cursor-not-allowed disabled:opacity-40";

function ExceptionalAppraisalGrid({
  employees,
  onEmployeeInfo,
  onEmployeeOpen,
  getSummary,
  cycleName,
  selectedEmpKey = "",
  onSelectDefault,
  onSendForApproval,
  onWithdraw,
  onRemove,
  onReview,
  withdrawingKey = "",
  busy = false,
}) {
  const columns = [
    ["employee", "Employee", "Emp ID - Name · Designation"],
    ["employment", "Status", "employment"],
    ["currentBase", "Current Annual Base Pay", ""],
    ["hike", "Hike Amount", "% · effective"],
    ["newPB", "New PB", "amount · month"],
    ["newRB", "New RB", "amount · month"],
    ["targetPB", "Target PB for Next Year", ""],
    ["targetCriteria", "Target PB Criteria", ""],
    ["newBase", "New Base Pay", ""],
    ["lastPB", "Last Archived PB to be Paid", ""],
    ["pbYear", "PB for This Year", ""],
    ["lastRB", "Last Archived RB to be Paid", ""],
    ["rbYear", "RB for This Year", ""],
    ["totalCTC", "Total CTC with Rewards", ""],
    ["newTitle", "New Title", ""],
    ["reason", "Reason", ""],
    ["approver", "Current Approver", ""],
    ["justification", "Justification", ""],
    ["lastRemark", "Comp. Manager Remark", ""],
  ];
  const positiveAmountOf = (...values) => {
    for (const value of values) {
      if (value === undefined || value === null || String(value).trim() === "") continue;
      const amount = Number(String(value).replace(/[₹,\\s]/g, ""));
      if (Number.isFinite(amount) && amount > 0) return amount;
    }
    return 0;
  };
  const currentBaseOf = (employee, record = employee.appraisalRecord || {}) =>
    positiveAmountOf(
      // The Exceptional API enriches appraisalRecord from the immediately
      // previous Payroll_Data row. It must win over the shared Annual roster.
      record.current_annual_base_pay,
      record.currentAnnualBasePay,
      employee.currentAnnualBasePay,
      employee.current_annual_base_pay,
      employee.current_base_pay,
      employee.base_pay,
      employee.rawEmployee?.current_annual_base_pay,
      employee.rawEmployee?.currentAnnualBasePay,
      employee.rawEmployee?.current_base_pay,
      employee.rawEmployee?.base_pay,
      record.current_base_pay,
      record.base_pay,
    );
  const newBaseOf = (employee, record = employee.appraisalRecord || {}) => {
    // Recalculate from the carried-forward current base + this cycle's hike.
    // This avoids retaining a previously saved New Base Pay that was derived
    // while Current Annual Base Pay was incorrectly zero.
    const calculated = currentBaseOf(employee, record) + (Number(record.hike_amount) || 0);
    return calculated > 0
      ? calculated
      : positiveAmountOf(record.new_base_salary, record.newBaseSalary);
  };
  const newBonusOf = (employee, kind, record = employee.appraisalRecord || {}) => {
    const stored = record[kind === "PB" ? "new_pb" : "new_rb"];
    return Number(stored !== undefined && stored !== null && stored !== ""
      ? stored
      : getSummary(employee, kind).newAmount) || 0;
  };
  const totalCTCOf = (employee, record = employee.appraisalRecord || {}) => {
    const calculated =
      newBaseOf(employee, record) +
      newBonusOf(employee, "PB", record) +
      newBonusOf(employee, "RB", record);
    return calculated > 0 ? calculated : Number(record.total_ctc_with_rewards) || 0;
  };
  const hikePercentOf = (employee, record) => {
    const basePay = currentBaseOf(employee, record);
    return record.hike_percentage ?? record.hike_percent ?? (basePay ? (((Number(record.hike_amount) || 0) / basePay) * 100).toFixed(2) : "");
  };
  // Header filters: the same boxed funnel + Excel-style menu as the annual Appraisal Sheet.
  // Keys are prefixed so they can never be mistaken for an annual-sheet column.
  const numberOrBlank = (value) => (value === undefined || value === null || value === "" ? "" : Number(value) || 0);
  const filterColumns = [
    { key: "exc_employee", label: "Employee", kind: "text", get: (employee) => employee.empId + " - " + employee.name },
    { key: "exc_employment", label: "Status", kind: "text", get: (employee) => employmentOf(employee) },
    { key: "exc_currentBase", label: "Current Annual Base Pay", kind: "number", get: (employee) => currentBaseOf(employee) },
    { key: "exc_hike", label: "Hike Amount", kind: "number", get: (employee) => Number(employee.appraisalRecord?.hike_amount) || 0 },
    { key: "exc_newPB", label: "New PB", kind: "number", get: (employee) => newBonusOf(employee, "PB") },
    { key: "exc_newRB", label: "New RB", kind: "number", get: (employee) => newBonusOf(employee, "RB") },
    { key: "exc_targetPB", label: "Target PB for Next Year", kind: "number", get: (employee) => numberOrBlank(employee.appraisalRecord?.target_pb_next_year) },
    { key: "exc_targetCriteria", label: "Target PB Criteria", kind: "text", get: (employee) => employee.appraisalRecord?.target_pb_criteria || "" },
    { key: "exc_newBase", label: "New Base Pay", kind: "number", get: (employee) => newBaseOf(employee) },
    { key: "exc_lastPB", label: "Last Archived PB to be Paid", kind: "number", get: (employee) => Number(getSummary(employee, "PB").committed) || 0 },
    { key: "exc_pbYear", label: "PB for This Year", kind: "number", get: (employee) => Number(getSummary(employee, "PB").annual) || 0 },
    { key: "exc_lastRB", label: "Last Archived RB to be Paid", kind: "number", get: (employee) => Number(getSummary(employee, "RB").committed) || 0 },
    { key: "exc_rbYear", label: "RB for This Year", kind: "number", get: (employee) => Number(getSummary(employee, "RB").annual) || 0 },
    { key: "exc_totalCTC", label: "Total CTC with Rewards", kind: "number", get: (employee) => totalCTCOf(employee) },
    { key: "exc_newTitle", label: "New Title", kind: "text", get: (employee) => employee.appraisalRecord?.new_title || "" },
    { key: "exc_reason", label: "Reason", kind: "text", get: (employee) => employee.appraisalRecord?.reason || "" },
    { key: "exc_approver", label: "Current Approver", kind: "text", get: (employee) => approverOf(employee) },
    { key: "exc_justification", label: "Justification", kind: "text", get: (employee) => employee.requestRecord?.justification || "" },
    { key: "exc_lastRemark", label: "Comp. Manager Remark", kind: "text", get: (employee) => lastRemarkOf(employee.requestRecord) || "" },
    { key: "exc_status", label: "Action", kind: "text", get: (employee) => appraisalStatusOf(employee) },
  ];
  const tf = useTableFilters(employees, filterColumns);
  const filteredEmployees = tf.rows;
  const renderFilter = (col) => {
    const sortIndex = tf.sorts.findIndex((item) => item.key === col.key);
    return (
      <div className="shrink-0">
        <ColumnFilter
          boxed
          alwaysBelow
          allowGroup={false}
          closeOnHorizontalScroll
          columnKey={col.key}
          label={col.label}
          kind={col.kind}
          filter={tf.filters[col.key]}
          options={tf.optionsFor(col)}
          allValues={col.kind === "number" ? tf.valuesFor(col) : []}
          onChange={(filter) => tf.setFilter(col.key, filter)}
          sortDirection={sortIndex >= 0 ? tf.sorts[sortIndex].dir : null}
          sortLevel={sortIndex + 1}
          onSortAsc={() => tf.addSort(col.key, "asc")}
          onSortDesc={() => tf.addSort(col.key, "desc")}
        />
      </div>
    );
  };
  // Open on the selected employee's page (e.g. coming back from the Detailed Screen after
  // "Save & Next" moved to someone on page 2).
  const anchorIndex = selectedEmpKey ? filteredEmployees.findIndex((employee) => keyOf(employee) === selectedEmpKey) : -1;
  const pager = usePagination(filteredEmployees, 20, { anchorIndex });

  // Nobody selected yet (or the selected person is not on this sheet): select the employee that
  // was open on the Detailed Screen, otherwise the first one.
  useEffect(() => {
    if (!employees.length || !onSelectDefault) return;
    if (selectedEmpKey && employees.some((employee) => keyOf(employee) === selectedEmpKey)) return;
    const shared = getSelectedEmpId().trim().toLowerCase();
    const match = shared ? employees.find((employee) => keyOf(employee) === shared) : null;
    onSelectDefault(match || filteredEmployees[0] || employees[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees, selectedEmpKey]);

  // Bring the selected row into view once, after the page it is on is showing.
  const scrollRef = useRef(null);
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (scrolledRef.current || !selectedEmpKey) return;
    const container = scrollRef.current;
    const row = container ? [...container.querySelectorAll("tr[data-emp-key]")].find((item) => item.dataset.empKey === selectedEmpKey) : null;
    if (!row) return;
    scrolledRef.current = true;
    container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientHeight / 2;
  }, [pager.page, selectedEmpKey, pager.total]);
  const total = (kind, key) => filteredEmployees.filter((employee) => employmentOf(employee) !== "Inactive").reduce((sum, employee) => {
    if (key === "newAmount") {
      return sum + newBonusOf(employee, kind);
    }
    return sum + (Number(getSummary(employee, kind)[key]) || 0);
  }, 0);
  const H = "border-b border-r border-[#c9d8ec] bg-[#dfe8f3] p-0 text-left align-middle text-[12px] font-semibold text-[#102a43]";
  const F = "border-r border-t border-[#c9d8ec] bg-[#dfe8f3] px-2 text-left align-middle text-[12.25px] font-extrabold tabular-nums text-[#102a43]";
  const C = "border-b border-r border-[#dde3ec] px-2 py-1.5 align-middle text-[12.25px] font-medium text-[#111827]";
  const FROZEN_SHADOW = "6px 0 8px -6px rgba(16,42,67,.25)";
  const FROZEN_SHADOW_RIGHT = "-6px 0 8px -6px rgba(16,42,67,.25)";
  const INTER = 'Inter, "Segoe UI", Arial, sans-serif';
  const SELECT_CSS = `
.exc-sel > td { box-shadow: inset 0 2px 0 #102a43, inset 0 -2px 0 #102a43 !important; }
.exc-sel > td:first-child { box-shadow: inset 5px 0 0 #102a43, inset 0 2px 0 #102a43, inset 0 -2px 0 #102a43 !important; }
.exc-sel > td:last-child { box-shadow: inset -2px 0 0 #102a43, inset 0 2px 0 #102a43, inset 0 -2px 0 #102a43 !important; }
.exc-inactive-row > td, .exc-inactive-row > td * { color: #B42318 !important; }`;
  const rowBg = (index) => (index % 2 ? "#E8EDF4" : "#ffffff");
  const appraisalColumnWidths = [
    280, 130, 175, 165, 160, 160, 180, 220, 165, 185,
    155, 185, 155, 190, 150, 210, 180, 260, 240,
  ];
  const actionColumnWidth = 150;
  const tableWidth = appraisalColumnWidths.reduce((sum, width) => sum + width, 0) + actionColumnWidth;

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-[12px] border border-[#e5e7eb] bg-white" style={{ fontFamily: INTER }}>
      <style>{SELECT_CSS}</style>
      <style>{".exc-inactive-row td, .exc-inactive-row td * { color: #B42318 !important; }"}</style>
      <div ref={scrollRef} className="exc-scroll max-h-[calc(100dvh-262px)] min-h-[320px] overflow-auto">
        <table className="table-fixed border-separate border-spacing-0" style={{ fontFamily: INTER, width: tableWidth, minWidth: tableWidth }}>
          <colgroup>
            {appraisalColumnWidths.map((width, index) => <col key={columns[index][0]} style={{ width }} />)}
            <col style={{ width: actionColumnWidth }} />
          </colgroup>
          <thead className="sticky top-0 z-[100]">
            <tr style={{ height: 46 }}>
              {columns.map(([key, label, sub], index) => (
                <th
                  key={key}
                  className={H + " sticky top-0 " + (index === 0 ? "left-0 z-[90] w-[280px] min-w-[280px] max-w-[280px]" : "z-[60]")}
                  style={{ boxSizing: "border-box", height: 46, width: appraisalColumnWidths[index], ...(index === 0 ? { boxShadow: FROZEN_SHADOW } : {}) }}
                >
                  <div className="flex min-h-[46px] w-full items-center gap-1 px-2">
                    <span className="min-w-0 flex-1 break-words text-left text-[12px] font-semibold leading-[14px] text-[#102a43]" title={label}>
                      {label}
                      {sub ? <span className="block text-[10px] font-normal leading-[12px] text-[#556880]">{sub}</span> : null}
                    </span>
                    {renderFilter(filterColumns[index])}
                  </div>
                </th>
              ))}
              <th className={H + " sticky top-0 right-0 z-[90] min-w-[150px] border-l border-l-[#c9d8ec]"} style={{ width: actionColumnWidth, boxShadow: FROZEN_SHADOW_RIGHT }}>
                <div className="flex min-h-[46px] w-full items-center gap-1 px-2">
                  <span className="min-w-0 flex-1 text-left text-[12px] font-semibold leading-[14px] text-[#102a43]">
                    Action
                    <span className="block text-[10px] font-normal leading-[12px] text-[#556880]">status · send · approve</span>
                  </span>
                  {renderFilter(filterColumns[filterColumns.length - 1])}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.length === 0 && employees.length > 0 && (
              <tr><td colSpan={columns.length + 1} className="px-4 py-8 text-center text-xs text-slate-500">No employees match the current filters.</td></tr>
            )}
            {pager.pageRows.map((employee, rowIndex) => {
              const record = employee.appraisalRecord || {};
              const request = employee.requestRecord || {};
              const pb = getSummary(employee, "PB");
              const rb = getSummary(employee, "RB");
              const status = appraisalStatusOf(employee);
              const hikePercent = hikePercentOf(employee, record);
              const effective = record.effective_date || record.effectiveDate || "";
              const remark = lastRemarkOf(request);
              const inactive = employmentOf(employee) === "Inactive";
              const bg = rowBg(rowIndex);
              const selected = selectedEmpKey && keyOf(employee) === selectedEmpKey;
              const rowKey = keyOf(employee);
              return (
                <tr
                  key={employee.empId}
                  data-emp-key={rowKey}
                  className={"cursor-pointer " + (inactive ? "exc-inactive-row " : "") + (selected ? "exc-sel" : "")}
                  style={{ background: bg }}
                  title={inactive ? "Inactive in Employee Master — processing is blocked until reactivated." : undefined}
                  onClick={(event) => {
                    if (event.target.closest("button, a, input, select, textarea")) return;
                    onEmployeeInfo?.(employee);
                  }}
                >
                  <td className={C + " sticky left-0 z-30 w-[280px] min-w-[280px] max-w-[280px] border-r-[#c9d8ec]"} style={{ backgroundColor: bg, boxShadow: FROZEN_SHADOW }}>
                    <button type="button" onClick={() => onEmployeeOpen?.(employee)} title="Open on the Detailed Screen" className="text-left font-extrabold text-[#1559A6] hover:underline">
                      {employee.empId} - {employee.name}
                    </button>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{employee.designation || "—"}</div>
                  </td>
                  <td className={C}>{employmentOf(employee) || "—"}</td>
                  <td className={C + " text-right tabular-nums"}>{currentBaseOf(employee, record) > 0 ? money(currentBaseOf(employee, record)) : "—"}</td>
                  <td className={C + " text-right tabular-nums"}>
                    <div>{money(record.hike_amount)}</div>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{hikePercent !== "" ? hikePercent + "%" : "—"} · {effective || "—"}</div>
                  </td>
                  <td className={C + " text-right tabular-nums"}><div>{money(newBonusOf(employee, "PB", record))}</div><div className="text-[10.5px] font-normal text-[#556880]">{record.pb_month || pb.requestRecords?.[0]?.payment_month || "—"}</div></td>
                  <td className={C + " text-right tabular-nums"}><div>{money(newBonusOf(employee, "RB", record))}</div><div className="text-[10.5px] font-normal text-[#556880]">{record.rb_month || rb.requestRecords?.[0]?.payment_month || "—"}</div></td>
                  <td className={C + " text-right tabular-nums"}>{record.target_pb_next_year == null || record.target_pb_next_year === "" ? "—" : money(record.target_pb_next_year)}</td>
                  <td className={C}>{record.target_pb_criteria || "—"}</td>
                  <td className={C + " text-right tabular-nums"}>{newBaseOf(employee, record) > 0 ? money(newBaseOf(employee, record)) : "—"}</td>
                  <td className={C + " text-right tabular-nums"}>{money(pb.committed)}</td>
                  <td className={C + " text-right tabular-nums"}>{money(pb.annual)}</td>
                  <td className={C + " text-right tabular-nums"}>{money(rb.committed)}</td>
                  <td className={C + " text-right tabular-nums"}>{money(rb.annual)}</td>
                  <td className={C + " text-right tabular-nums"}>{money(totalCTCOf(employee, record))}</td>
                  <td className={C}>{record.new_title || "—"}</td>
                  <td className={C}>{record.reason || "—"}</td>
                  <td className={C}>{approverOf(employee) || "—"}</td>
                  <td className={C}><span className="line-clamp-2" title={request.justification || ""}>{request.justification || "—"}</span></td>
                  <td className={C}><span className="line-clamp-2" title={remark}>{remark || "—"}</span></td>
                  <td className={C + " sticky right-0 z-30 min-w-[150px] whitespace-nowrap border-l border-l-[#c9d8ec]"} style={{ width: actionColumnWidth, backgroundColor: bg, boxShadow: FROZEN_SHADOW_RIGHT }}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ExceptionalStatusTag status={status} label={status === "Withdrawn" ? "Withdrawn – edit and send again" : undefined} />
                      {onSendForApproval && !inactive && canSendForApproval(employee) && (
                        <button type="button" disabled={busy} onClick={() => onSendForApproval(employee)} className={PILL}>
                          {requestStatusOf(employee) === "sent back" ? "Resend" : requestStatusOf(employee) === "withdrawn" ? "Send again for approval" : "Send for approval"}
                        </button>
                      )}
                      {onWithdraw && !inactive && canWithdraw(employee) && (
                        <button type="button" disabled={busy || withdrawingKey === rowKey} onClick={() => onWithdraw(employee)} className={PILL + " !border-[#B42318] !text-[#B42318] hover:!bg-[#FEF2F2]"}>
                          {withdrawingKey === rowKey ? "Withdrawing…" : "Withdraw"}
                        </button>
                      )}
                      {onReview && !inactive && canReview(employee) && <ReviewButtons employee={employee} onReview={onReview} disabled={busy} />}
                      {onRemove && !inactive && status !== "In approval" && status !== "Approved" && (
                        <button type="button" disabled={busy} onClick={() => onRemove(employee)} className={PILL + " !border-[#B42318] !text-[#B42318] hover:!bg-[#FEF2F2]"}>
                          Remove
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-extrabold text-[#102A43]">
              <td className={F + " sticky bottom-0 left-0 z-30"} style={{ boxShadow: FROZEN_SHADOW }}>Total · {filteredEmployees.length}</td>
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(filteredEmployees.filter((employee) => employmentOf(employee) !== "Inactive").reduce((sum, employee) => sum + (Number(employee.appraisalRecord?.hike_amount) || 0), 0))}</td>
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(total("PB", "newAmount"))}</td>
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(total("RB", "newAmount"))}</td>
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(total("PB", "committed"))}</td>
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(total("PB", "annual"))}</td>
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(total("RB", "committed"))}</td>
              <td className={F + " sticky bottom-0 z-20 text-right"}>{money(total("RB", "annual"))}</td>
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 z-20"} />
              <td className={F + " sticky bottom-0 right-0 z-30 border-l border-l-[#c9d8ec]"} />
            </tr>
          </tfoot>
        </table>
        {!employees.length && <p className="p-8 text-center text-xs text-slate-500">No employees have been added to this Exceptional cycle.</p>}
      </div>
      <ExceptionalPager pager={pager}>{cycleName}</ExceptionalPager>
    </div>
  );
}

// Build the Exceptional employee list from both the shared employee rows and
// the cycle's own Exceptional_Appraisal_Sheet records. Newly added Exceptional
// employees may not exist in the Annual Appraisal Sheet rows supplied by SheetPage.
export function buildExceptionalEmployees(rows = [], { appraisal = [], bonuses = [], historyBonuses = [], previousBonuses = [], previousCycle = null, requests = [] } = {}) {
  const requestByEmployee = new Map();
  [...requests]
    .sort((a, b) => Date.parse(b.created_at || b.CREATEDTIME || 0) - Date.parse(a.created_at || a.CREATEDTIME || 0))
    .forEach((request) => {
      const key = keyOf(request);
      if (key && !requestByEmployee.has(key)) requestByEmployee.set(key, request);
    });

  const appraisalByEmployee = new Map();
  appraisal.forEach((record) => {
    const key = keyOf(record);
    if (key) appraisalByEmployee.set(key, record);
  });

  const previousBonusByEmployee = new Map();
  previousBonuses.forEach((record) => {
    const key = keyOf(record);
    if (!key) return;
    if (!previousBonusByEmployee.has(key)) previousBonusByEmployee.set(key, []);
    previousBonusByEmployee.get(key).push(record);
  });

  const bonusByEmployee = new Map();
  [...historyBonuses, ...bonuses].forEach((record) => {
    const key = keyOf(record);
    if (!key) return;
    if (!bonusByEmployee.has(key)) bonusByEmployee.set(key, []);
    bonusByEmployee.get(key).push(record);
  });

  // Preserve the richer Employee Master/shared row when available, then add
  // employees represented only by this Exceptional cycle's appraisal rows.
  const employeesByKey = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    if (key && !employeesByKey.has(key)) employeesByKey.set(key, row);
  });
  appraisal.forEach((record) => {
    const key = keyOf(record);
    if (!key) return;
    const existing = employeesByKey.get(key) || {};
    employeesByKey.set(key, {
      ...record,
      ...existing,
      empId: existing.empId || existing.emp_id || record.empId || record.emp_id,
      emp_id: existing.emp_id || record.emp_id || record.empId,
      name: existing.name || existing.employee_name || record.name || record.employee_name,
      employee_name: existing.employee_name || existing.name || record.employee_name || record.name,
      designation: existing.designation || record.designation,
      // The Exceptional API enriches each appraisal row with the current
      // Employee_Master status. Prefer it over a stale shared/Annual row.
      status:
        record.status ||
        record.employmentStatus ||
        record.employeeStatus ||
        record.employment_status ||
        record.employee_status ||
        record.emp_status ||
        existing.status ||
        existing.employmentStatus ||
        existing.employeeStatus ||
        existing.employment_status ||
        existing.employee_status ||
        existing.emp_status ||
        "Active",
    });
  });

  return [...employeesByKey.entries()].map(([key, row]) => ({
    ...row,
    empId: row.empId || row.emp_id,
    name: row.name || row.employee_name,
    appraisalRecord: appraisalByEmployee.get(key) || {},
    bonusRecords: bonusByEmployee.get(key) || [],
    previousBonusRecords: previousBonusByEmployee.get(key) || [],
    requestRecord: requestByEmployee.get(key) || {},
    previousCycle,
  }));
}

export function ExceptionalBonusView({
  rows = [],
  tab,
  data = {},
  onSave,
  readOnly = false,
  onEmployeeInfo,
  onEmployeeOpen,
  onSendForApproval,
  onWithdraw,
  onRemove,
  onReview,
  withdrawingKey = "",
  selectedEmpKey = "",
  onSelectDefault,
  onlyEmpKeys = null,
  busy = false,
  canRecordPayment = false,
  cycleName = "",
}) {
  const appraisal = Array.isArray(data.appraisal) ? data.appraisal : [];
  const bonuses = Array.isArray(data.bonuses) ? data.bonuses : [];
  const historyBonuses = Array.isArray(data.historyBonuses) ? data.historyBonuses : [];
  const previousBonuses = Array.isArray(data.previousBonuses) ? data.previousBonuses : [];
  const requests = Array.isArray(data.requests) ? data.requests : [];
  const employees = useMemo(() => {
    const all = buildExceptionalEmployees(rows, { appraisal, bonuses, historyBonuses, previousBonuses, previousCycle: data.previousCycle || null, requests });
    return onlyEmpKeys ? all.filter((employee) => onlyEmpKeys.has(keyOf(employee))) : all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, data.appraisal, data.bonuses, data.historyBonuses, data.previousBonuses, data.requests, onlyEmpKeys]);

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

  if (tab === "Exceptional Report") {
    return (
      <ExceptionalAppraisalGrid
        employees={employees}
        onEmployeeInfo={onEmployeeInfo}
        onEmployeeOpen={onEmployeeOpen}
        getSummary={getExceptionalBonusSummary}
        cycleName={cycleName}
        selectedEmpKey={selectedEmpKey}
        onSelectDefault={onSelectDefault}
        onSendForApproval={onSendForApproval}
        onWithdraw={onWithdraw}
        onRemove={onRemove}
        onReview={onReview}
        withdrawingKey={withdrawingKey}
        busy={busy}
      />
    );
  }

  if (tab === "Bonus payout") {
    return (
      <ExceptionalPayoutGrid
        employees={employees}
        cycleName={cycleName}
        getSummary={getExceptionalBonusSummary}
        onEmployeeInfo={onEmployeeInfo}
        canRecordPayment={canRecordPayment}
        onSave={onSave}
      />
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
    <ExceptionalMonthGrid
      employees={employees}
      kind={tab === "PB" ? "PB" : "RB"}
      cycleName={cycleName}
      getSummary={getExceptionalBonusSummary}
      onEmployeeInfo={onEmployeeInfo}
      canRecordPayment={canRecordPayment}
      onSave={onSave}
    />
  );
}