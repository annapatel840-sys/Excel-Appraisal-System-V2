// import { useMemo, useState } from "react";

// import { ExceptionalConsolidatedGrid } from "./ExceptionalConsolidatedGrid";
// import { ExceptionalScheduleGrid } from "./ExceptionalScheduleGrid";
// import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";

// const MONTHS = [
//   "Apr",
//   "May",
//   "Jun",
//   "Jul",
//   "Aug",
//   "Sep",
//   "Oct",
//   "Nov",
//   "Dec",
//   "Jan",
//   "Feb",
//   "Mar",
// ];
// const money = (value) =>
//   new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
//     Number(value) || 0,
//   );
// const numberValue = (value) =>
//   value === undefined || value === null || value === "" ? "" : String(value);
// const keyOf = (row) =>
//   String(row?.emp_id || row?.empId || "")
//     .trim()
//     .toLowerCase();
// const rowValue = (row, field) => {
//   const snake = field.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase());
//   const match = Object.entries(row || {}).find(
//     ([key]) => key.toLowerCase() === field.toLowerCase(),
//   );
//   return row?.[field] ?? row?.[snake] ?? match?.[1];
// };
// const isPaid = (row) =>
//   ["paid", "completed", "settled"].includes(
//     String(row?.payment_status || "")
//       .trim()
//       .toLowerCase(),
//   ) || Boolean(row?.paid_date);
// const isCancelled = (row) =>
//   ["cancelled", "canceled", "withdrawn"].includes(
//     String(row?.payment_status || "")
//       .trim()
//       .toLowerCase(),
//   );
// const sourceOf = (row) =>
//   String(row?.source || "")
//     .trim()
//     .toLowerCase();
// const isRequestRecord = (row) =>
//   /exceptional|request/.test(sourceOf(row)) ||
//   Number(row?.new_request_amount) > 0;
// const isCommittedRecord = (row) =>
//   /joiner|offer|committed/.test(sourceOf(row)) ||
//   Number(row?.committed_amount) > 0;
// const isAnnualRecord = (row) =>
//   /annual/.test(sourceOf(row)) ||
//   Number(row?.annual_amount) > 0 ||
//   Number(row?.due_amount) > 0;
// const paidAmountOf = (row) =>
//   Number(row?.paid_amount) ||
//   (isPaid(row) ? Number(row?.installment_amount) || 0 : 0);

// function sumDistinctSource(records, field, fallbackField) {
//   const bySource = new Map();
//   records.forEach((record) => {
//     const source = sourceOf(record) || "unspecified";
//     const value = Number(record?.[field] ?? record?.[fallbackField] ?? 0) || 0;
//     bySource.set(source, Math.max(bySource.get(source) || 0, value));
//   });
//   return [...bySource.values()].reduce((sum, value) => sum + value, 0);
// }

// export function getExceptionalBonusSummary(row, kind) {
//   const type = String(kind || "PB").toUpperCase();
//   const prefix = type.toLowerCase();
//   const aggregate =
//     (row?.bonusRecords || []).find(
//       (record) =>
//         String(record.record_type || "").toUpperCase() === "CONSOLIDATED",
//     ) || {};
//   const details = (row?.bonusRecords || []).filter(
//     (record) =>
//       String(record.record_type || "").toUpperCase() === type &&
//       String(record.bonus_type || type).toUpperCase() === type &&
//       !isCancelled(record),
//   );
//   const requestRecords = details
//     .filter(isRequestRecord)
//     .sort(
//       (a, b) => Number(a.installment_no || 0) - Number(b.installment_no || 0),
//     );
//   const storedCommittedRecords = details.filter(
//     (record) => !isRequestRecord(record) && isCommittedRecord(record),
//   );
//   const storedAnnualRecords = details.filter(
//     (record) =>
//       !isRequestRecord(record) &&
//       !isCommittedRecord(record) &&
//       isAnnualRecord(record),
//   );
//   const hasValue = (value) =>
//     value !== undefined && value !== null && value !== "";
//   const fallbackDue =
//     Number(row?.[prefix + "ToBePaid"] ?? row?.[prefix + "_to_be_paid"]) || 0;
//   const fallbackAnnual =
//     Number(
//       row?.[
//         type === "PB"
//           ? "previousYearPerformanceBonus"
//           : "previousYearRetentionBonus"
//       ] ??
//         row?.[
//           type === "PB"
//             ? "previous_year_performance_bonus"
//             : "previous_year_retention_bonus"
//         ] ??
//         0,
//     ) || fallbackDue;
//   const aggregateAnnual = hasValue(aggregate[prefix + "_annual_amount"])
//     ? Number(aggregate[prefix + "_annual_amount"]) || 0
//     : 0;
//   const aggregateDue = hasValue(aggregate[prefix + "_due_amount"])
//     ? Number(aggregate[prefix + "_due_amount"]) || 0
//     : 0;
//   const sourceCycleName = String(
//     row?.bonusSourceCycleName || row?.bonus_source_cycle_name || "",
//   );
//   const isNewJoinerSource = /new[ _-]?joiner/i.test(sourceCycleName);
//   const committedRecords = storedCommittedRecords.length
//     ? storedCommittedRecords
//     : isNewJoinerSource && (fallbackAnnual > 0 || fallbackDue > 0)
//       ? [
//           {
//             source: sourceCycleName || "New Joiner",
//             committed_amount: fallbackAnnual || fallbackDue,
//             eligible_amount: fallbackAnnual || fallbackDue,
//             due_amount: fallbackDue || fallbackAnnual,
//             installment_amount: fallbackDue || fallbackAnnual,
//             paid_amount: 0,
//             payment_month: row?.[type === "PB" ? "monthPB" : "monthRB"] || "",
//             payment_status: "Due",
//           },
//         ]
//       : [];
//   // When no detailed annual ledger exists yet, show the prior Payroll_Data
//   // due amount as a read-only source row. It is never treated as a new request.
//   const annualRecords = storedAnnualRecords.length
//     ? storedAnnualRecords
//     : !isNewJoinerSource && (aggregateDue > 0 || fallbackDue > 0)
//       ? [
//           {
//             source: "Prior payroll",
//             annual_amount: aggregateAnnual || fallbackAnnual,
//             due_amount: aggregateDue || fallbackDue,
//             installment_amount: aggregateDue || fallbackDue,
//             paid_amount: Math.max(
//               0,
//               (aggregateAnnual || fallbackAnnual) -
//                 (aggregateDue || fallbackDue),
//             ),
//             payment_month: row?.[type === "PB" ? "monthPB" : "monthRB"] || "",
//             payment_status: "Due",
//           },
//         ]
//       : [];
//   const annualPaid = annualRecords.reduce(
//     (sum, record) => sum + paidAmountOf(record),
//     0,
//   );
//   const committedPaid = committedRecords.reduce(
//     (sum, record) => sum + paidAmountOf(record),
//     0,
//   );
//   const paidFromDetails = annualPaid + committedPaid;
//   const annualFromDetails =
//     sumDistinctSource(annualRecords, "annual_amount", "due_amount") ||
//     annualRecords.reduce(
//       (sum, record) => sum + (Number(record.installment_amount) || 0),
//       0,
//     );
//   const committedFromDetails =
//     sumDistinctSource(
//       committedRecords,
//       "committed_amount",
//       "eligible_amount",
//     ) ||
//     committedRecords.reduce(
//       (sum, record) => sum + (Number(record.installment_amount) || 0),
//       0,
//     );
//   const newFromDetails = requestRecords.reduce(
//     (sum, record) =>
//       sum +
//       (Number(record.installment_amount) ||
//         Number(record.new_request_amount) ||
//         0),
//     0,
//   );
//   const committed = committedRecords.length
//     ? committedFromDetails
//     : hasValue(aggregate[prefix + "_committed_this_fy"])
//       ? Number(aggregate[prefix + "_committed_this_fy"]) || 0
//       : committedFromDetails;
//   const annual = storedAnnualRecords.length
//     ? annualFromDetails
//     : hasValue(aggregate[prefix + "_annual_amount"])
//       ? Number(aggregate[prefix + "_annual_amount"]) || 0
//       : isNewJoinerSource
//         ? 0
//         : fallbackAnnual;
//   const paid = hasValue(aggregate[prefix + "_paid_amount"])
//     ? Number(aggregate[prefix + "_paid_amount"]) || 0
//     : paidFromDetails;
//   const dueFromDetails = annualRecords.reduce((sum, record) => {
//     if (hasValue(record.due_amount))
//       return sum + Math.max(0, Number(record.due_amount) || 0);
//     const annualDueBase =
//       Number(record.annual_amount ?? record.installment_amount ?? 0) || 0;
//     const alreadyPaid = Number(record.paid_amount) || 0;
//     return sum + Math.max(0, annualDueBase - alreadyPaid);
//   }, 0);
//   const due = storedAnnualRecords.length
//     ? dueFromDetails
//     : hasValue(aggregate[prefix + "_due_amount"])
//       ? Number(aggregate[prefix + "_due_amount"]) || 0
//       : isNewJoinerSource
//         ? 0
//         : fallbackDue;
//   const annualPaidForThisYear = storedAnnualRecords.length
//     ? annualPaid
//     : Math.max(0, paid - committedPaid);
//   const newAmount =
//     newFromDetails > 0
//       ? newFromDetails
//       : hasValue(aggregate[prefix + "_new_amount"])
//         ? Number(aggregate[prefix + "_new_amount"]) || 0
//         : Math.max(0, annual - annualPaidForThisYear);
//   const delta = Math.max(0, paid + newAmount - (committed + annual));
//   const committedMonth =
//     committedRecords.find((record) => record.payment_month)?.payment_month ||
//     "";
//   const currentMonth = new Date().toLocaleString("en-US", { month: "short" });
//   const committedMonthIndex = MONTHS.indexOf(
//     String(committedMonth).slice(0, 3),
//   );
//   const currentMonthIndex = MONTHS.indexOf(currentMonth);
//   const committedStatus = committedRecords.some(
//     (record) => isPaid(record) || Number(record.paid_amount) > 0,
//   )
//     ? "Paid"
//     : committedRecords.some((record) => record.payment_status)
//       ? "Due"
//       : committedRecords.length
//         ? committedMonthIndex >= 0 &&
//           currentMonthIndex >= 0 &&
//           committedMonthIndex < currentMonthIndex
//           ? "Paid"
//           : "Due"
//         : "";
//   const installmentCount = requestRecords.length
//     ? Math.max(
//         ...requestRecords.map((record) => Number(record.installment_no) || 1),
//       )
//     : 1;
//   const retention =
//     requestRecords.find((record) => record.retention_period_months != null)
//       ?.retention_period_months ??
//     details.find((record) => record.retention_period_months != null)
//       ?.retention_period_months ??
//     0;
//   const repay =
//     requestRecords.some(
//       (record) =>
//         record.repay_if_leaves === true ||
//         String(record.repay_if_leaves).toLowerCase() === "true" ||
//         Number(record.retention_period_months) > 0,
//     ) ||
//     details.some(
//       (record) =>
//         record.repay_if_leaves === true ||
//         String(record.repay_if_leaves).toLowerCase() === "true" ||
//         Number(record.retention_period_months) > 0,
//     );
//   const hasCommittedSource =
//     committedRecords.length > 0 ||
//     hasValue(aggregate[prefix + "_committed_this_fy"]);
//   const hasAnnualSource =
//     annualRecords.length > 0 || hasValue(aggregate[prefix + "_annual_amount"]);
//   const hasPaidSource =
//     storedAnnualRecords.length > 0 ||
//     storedCommittedRecords.length > 0 ||
//     hasValue(aggregate[prefix + "_paid_amount"]) ||
//     (!isNewJoinerSource && fallbackDue > 0 && fallbackAnnual > 0);
//   const hasDueSource =
//     annualRecords.length > 0 || hasValue(aggregate[prefix + "_due_amount"]);
//   return {
//     committed,
//     committedMonth,
//     committedStatus,
//     annual,
//     paid,
//     annualPaid,
//     annualPaidForThisYear,
//     due,
//     newAmount,
//     delta,
//     thisYearRequest: annualPaidForThisYear + newAmount,
//     hasCommittedSource,
//     hasAnnualSource,
//     hasPaidSource,
//     hasDueSource,
//     annualRecords,
//     committedRecords,
//     requestRecords,
//     installmentCount,
//     retention: Number(retention) || 0,
//     repay,
//   };
// }
// function splitAmount(total, count) {
//   const safeCount = Math.max(1, Number(count) || 1);
//   const cents = Math.round((Number(total) || 0) * 100);
//   const base = Math.floor(cents / safeCount);
//   const remainder = cents - base * safeCount;
//   return Array.from(
//     { length: safeCount },
//     (_, index) => (base + (index === safeCount - 1 ? remainder : 0)) / 100,
//   );
// }

// export function buildExceptionalAggregateRecord(row, kind, newAmount) {
//   const pb = getExceptionalBonusSummary(row, "PB");
//   const rb = getExceptionalBonusSummary(row, "RB");
//   const nextPB =
//     kind === "PB"
//       ? {
//           ...pb,
//           newAmount,
//           delta: Math.max(0, pb.paid + newAmount - (pb.committed + pb.annual)),
//         }
//       : pb;
//   const nextRB =
//     kind === "RB"
//       ? {
//           ...rb,
//           newAmount,
//           delta: Math.max(0, rb.paid + newAmount - (rb.committed + rb.annual)),
//         }
//       : rb;
//   const hike = Number(row.appraisalRecord?.hike_amount) || 0;
//   const record = {
//     emp_id: row.empId,
//     record_type: "CONSOLIDATED",
//     bonus_type: "PB/RB",
//     source: "Exceptional request",
//     pb_new_amount: nextPB.newAmount,
//     pb_delta: nextPB.delta,
//     rb_new_amount: nextRB.newAmount,
//     rb_delta: nextRB.delta,
//     total_to_be_paid_this_fy: nextPB.committed + nextRB.committed,
//     total_paid_amount: nextPB.paid + nextRB.paid,
//     total_new_bonus: nextPB.newAmount + nextRB.newAmount,
//     total_bonus_delta: nextPB.delta + nextRB.delta,
//     hike_amount: hike,
//     budget_delta: hike + nextPB.delta + nextRB.delta,
//   };
//   if (nextPB.hasCommittedSource) record.pb_committed_this_fy = nextPB.committed;
//   if (nextPB.hasAnnualSource) record.pb_annual_amount = nextPB.annual;
//   if (nextPB.hasPaidSource) record.pb_paid_amount = nextPB.paid;
//   if (nextPB.hasDueSource) record.pb_due_amount = nextPB.due;
//   if (nextRB.hasCommittedSource) record.rb_committed_this_fy = nextRB.committed;
//   if (nextRB.hasAnnualSource) record.rb_annual_amount = nextRB.annual;
//   if (nextRB.hasPaidSource) record.rb_paid_amount = nextRB.paid;
//   if (nextRB.hasDueSource) record.rb_due_amount = nextRB.due;
//   return record;
// }

// function EditableNumber({ value, readOnly, onSave, className = "h-8 w-28" }) {
//   return (
//     <input
//       key={numberValue(value)}
//       type="number"
//       min="0"
//       step="0.01"
//       disabled={readOnly}
//       defaultValue={numberValue(value)}
//       onBlur={(event) => {
//         if (event.target.value !== numberValue(value))
//           onSave?.(event.target.value);
//       }}
//       className={
//         className +
//         " rounded border border-slate-300 bg-white px-2 text-right text-xs tabular-nums disabled:bg-slate-50"
//       }
//     />
//   );
// }

// function EmployeeCell({ row, onEmployeeInfo }) {
//   return (
//     <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-left align-top">
//       <div className="flex items-center gap-2">
//         <button
//           type="button"
//           title="Open employee details"
//           aria-label={"Open details for " + (row.empId || row.emp_id)}
//           onClick={() => onEmployeeInfo?.(row)}
//           className="min-w-0 text-left text-xs font-semibold text-[#1559a6] hover:text-[#0f4380] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1559a6]"
//         >
//           {row.empId || row.emp_id} - {row.name || row.employee_name}
//         </button>
//       </div>
//       <div className="text-[10px] text-slate-500">{row.designation || "—"}</div>
//     </td>
//   );
// }

// export function ScheduleList({ records, empty = "No instalments" }) {
//   if (!records?.length)
//     return <span className="text-[11px] text-slate-400">{empty}</span>;
//   return (
//     <div className="min-w-36 space-y-1">
//       {records.map((record, index) => {
//         const paymentStatus = String(record.payment_status || "")
//           .trim()
//           .toLowerCase();
//         const status = isPaid(record)
//           ? "Paid"
//           : paymentStatus === "pending"
//             ? "Pending"
//             : paymentStatus === "cancelled"
//               ? "Cancelled"
//               : Number(record.paid_amount) > 0
//                 ? "Short"
//                 : "Due";
//         const amount =
//           Number(record.installment_amount) ||
//           Number(record.due_amount) ||
//           Number(record.annual_amount) ||
//           Number(record.paid_amount) ||
//           0;
//         return (
//           <div
//             key={
//               record.ROWID ||
//               record.rowid ||
//               [
//                 record.record_type,
//                 record.source,
//                 record.installment_no,
//                 record.payment_month,
//                 index,
//               ].join("-")
//             }
//             className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1 text-[10px]"
//           >
//             <span className="font-medium text-slate-600">
//               {record.payment_month || "Month not set"}
//             </span>
//             <span className="tabular-nums text-slate-700">{money(amount)}</span>
//             <span
//               className={
//                 status === "Paid"
//                   ? "font-semibold text-emerald-700"
//                   : status === "Short"
//                     ? "font-semibold text-amber-700"
//                     : "font-semibold text-slate-500"
//               }
//             >
//               {status}
//             </span>
//           </div>
//         );
//       })}
//     </div>
//   );
// }

// export function schedulePayload(row, kind, record, patch) {
//   return {
//     emp_id: row.empId,
//     record_type: kind,
//     bonus_type: kind,
//     source: record?.source || "Exceptional request",
//     installment_no: Number(record?.installment_no || 1),
//     payment_month: record?.payment_month || "",
//     installment_amount: Number(record?.installment_amount ?? 0) || 0,
//     new_request_amount:
//       Number(record?.new_request_amount ?? record?.installment_amount ?? 0) ||
//       0,
//     payment_status: record?.payment_status || "Pending",
//     retention_period_months: record?.retention_period_months ?? 0,
//     repay_if_leaves:
//       record?.repay_if_leaves === true ||
//       String(record?.repay_if_leaves).toLowerCase() === "true",
//     ...patch,
//   };
// }

// function NewScheduleCell({ row, kind, summary, readOnly, onSave }) {
//   const defaultMonth =
//     summary.annualRecords.find(
//       (record) => !isPaid(record) && record.payment_month,
//     )?.payment_month ||
//     row[kind === "PB" ? "monthPB" : "monthRB"] ||
//     row[kind === "PB" ? "month_pb" : "month_rb"] ||
//     "";
//   const records = summary.requestRecords.length
//     ? summary.requestRecords
//     : [
//         {
//           source: "Exceptional request",
//           installment_no: 1,
//           payment_month: defaultMonth,
//           installment_amount: summary.newAmount,
//           new_request_amount: summary.newAmount,
//           payment_status: "Pending",
//         },
//       ];
//   const saveMonth = (record, month) => {
//     const next = records.map((item) =>
//       item.installment_no === record.installment_no
//         ? { ...item, payment_month: month }
//         : item,
//     );
//     const total = next.reduce(
//       (sum, item) => sum + (Number(item.installment_amount) || 0),
//       0,
//     );
//     onSave?.("BONUS", {
//       records: [
//         ...next.map((item) =>
//           schedulePayload(row, kind, item, {
//             payment_month: item.payment_month || "",
//           }),
//         ),
//         buildExceptionalAggregateRecord(row, kind, total),
//       ],
//     });
//   };
//   const saveAmount = (record, value) => {
//     const next = records.map((item) =>
//       item.installment_no === record.installment_no
//         ? {
//             ...item,
//             installment_amount: Number(value) || 0,
//             new_request_amount: Number(value) || 0,
//           }
//         : item,
//     );
//     const total = next.reduce(
//       (sum, item) => sum + (Number(item.installment_amount) || 0),
//       0,
//     );
//     onSave?.("BONUS", {
//       records: [
//         ...next.map((item) =>
//           schedulePayload(row, kind, item, {
//             installment_amount: Number(item.installment_amount) || 0,
//             new_request_amount: Number(item.installment_amount) || 0,
//           }),
//         ),
//         buildExceptionalAggregateRecord(row, kind, total),
//       ],
//     });
//   };
//   return (
//     <div className="min-w-44 space-y-1">
//       {records.map((record, index) => (
//         <div
//           key={record.ROWID || record.installment_no || index}
//           className="flex items-center gap-1"
//         >
//           <select
//             disabled={readOnly}
//             value={record.payment_month || ""}
//             onChange={(event) => saveMonth(record, event.target.value)}
//             className="h-7 w-[78px] rounded border border-slate-300 bg-white px-1 text-[10px] disabled:bg-slate-50"
//           >
//             <option value="">Month</option>
//             {record.payment_month && !MONTHS.includes(record.payment_month) && (
//               <option value={record.payment_month}>
//                 {record.payment_month}
//               </option>
//             )}
//             {MONTHS.map((month) => (
//               <option key={month} value={month}>
//                 {month}
//               </option>
//             ))}
//           </select>
//           <EditableNumber
//             value={
//               record.installment_amount === undefined ||
//               record.installment_amount === null ||
//               record.installment_amount === ""
//                 ? summary.newAmount / records.length
//                 : record.installment_amount
//             }
//             readOnly={readOnly}
//             className="h-7 w-20"
//             onSave={(value) => saveAmount(record, value)}
//           />
//         </div>
//       ))}
//     </div>
//   );
// }

// function ExceptionalAppraisalGrid({ employees, onEmployeeInfo, onEmployeeOpen, getSummary, cycleName }) {
//   const columns = [
//     ["Reason", "offer CTC"],
//     ["Hike Amount", "% · effective"],
//     ["New PB", "months · paid · pending"],
//     ["New RB", "months · paid · pending"],
//     ["Target PB", "next year"],
//     ["New Title", ""],
//   ];
//   const statusClass = (status) => {
//     if (status === "Approved") return "bg-emerald-100 text-emerald-800";
//     if (["Pending Approval", "In approval"].includes(status)) return "bg-amber-100 text-amber-800";
//     if (status === "Sent back") return "bg-orange-100 text-orange-800";
//     if (["Rejected", "Withdrawn", "Cancelled"].includes(status)) return "bg-rose-100 text-rose-800";
//     return "bg-slate-100 text-slate-700";
//   };
//   const filteredEmployees = useExceptionalTableFilters(employees, (employee, key) => {
//     const record = employee.appraisalRecord || {};
//     const pb = getSummary(employee, "PB");
//     const rb = getSummary(employee, "RB");
//     const status = record.appraisal_status || "Draft";
//     const offer = record.offer_ctc ?? record.offerCTC ?? "";
//     const reason = record.reason || "";
//     const basePay = Number(employee.currentAnnualBasePay || employee.current_annual_base_pay || employee.current_base_pay) || 0;
//     const hikePercent = record.hike_percentage ?? record.hike_percent ?? (basePay ? ((Number(record.hike_amount) || 0) / basePay * 100).toFixed(2) : "");
//     const effective = record.effective_date || record.effectiveDate || "";
//     const requestPaid = (summary) => summary.requestRecords.reduce((sum, item) => sum + paidAmountOf(item), 0);
//     const requestPending = (summary) => {
//       const requested = summary.requestRecords.reduce((sum, item) => sum + (Number(item.installment_amount) || Number(item.new_request_amount) || 0), 0) || summary.newAmount;
//       return Math.max(0, requested - requestPaid(summary));
//     };
//     return ({
//       employee: [employee.empId, employee.name, employee.designation].join(" "),
//       reason: [reason, offer].join(" "),
//       hike: [record.hike_amount, hikePercent, effective].join(" "),
//       pb: [pb.newAmount, pb.installmentCount, requestPaid(pb), requestPending(pb)].join(" "),
//       rb: [rb.newAmount, rb.installmentCount, requestPaid(rb), requestPending(rb)].join(" "),
//       targetPB: record.target_pb_next_year,
//       newTitle: record.new_title,
//       status,
//     })[key];
//   });
//   const total = (kind, key) => filteredEmployees.reduce((sum, employee) => sum + (Number(getSummary(employee, kind)[key]) || 0), 0);
//   const H = "border-b border-r border-[#cbd8e8] bg-[#dfe8f3] px-3 py-2 text-left align-middle text-xs font-bold text-[#12304F]";
//   const C = "border-b border-r border-[#dce3ec] px-3 py-2 align-top text-xs";

//   return (
//     <div className="rounded-lg border border-[#d9dee7] bg-white">
//       <div className="max-h-[calc(100dvh-202px)] min-h-[320px] overflow-auto">
//         <table className="w-full min-w-[1450px] table-fixed border-separate border-spacing-0">
//           <thead className="sticky top-0 z-20">
//             <tr>
//               <th className={H + " sticky top-0 left-0 z-40 w-[300px] min-w-[300px] max-w-[300px]"}>
//                 Employee <ExceptionalFilterHeader filterKey="employee" label="Employee" /><div className="text-[10px] font-normal text-slate-500">Emp ID - Name · Designation</div>
//               </th>
//               {columns.map(([label, sub]) => (
//                 <th key={label} className={H + " sticky top-0 z-30"}>
//                   {label} <ExceptionalFilterHeader filterKey={["reason","hike","pb","rb","targetPB","newTitle"][columns.findIndex((column) => column[0] === label)]} label={label} />{sub && <div className="text-[10px] font-normal text-slate-500">{sub}</div>}
//                 </th>
//               ))}
//               <th className={H + " sticky top-0 right-0 z-40 min-w-[150px]"}>Status <ExceptionalFilterHeader filterKey="status" label="Status" /></th>
//             </tr>
//           </thead>
//           <tbody>
//             {filteredEmployees.length === 0 && employees.length > 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">No employees match the current filters.</td></tr>}
//             {filteredEmployees.map((employee, rowIndex) => {
//               const record = employee.appraisalRecord || {};
//               const pb = getSummary(employee, "PB");
//               const rb = getSummary(employee, "RB");
//               const requestPaid = (summary) => summary.requestRecords.reduce((sum, item) => sum + paidAmountOf(item), 0);
//               const requestPending = (summary) => {
//                 const requested = summary.requestRecords.reduce((sum, item) => sum + (Number(item.installment_amount) || Number(item.new_request_amount) || 0), 0) || summary.newAmount;
//                 return Math.max(0, requested - requestPaid(summary));
//               };
//               const status = record.appraisal_status || "Draft";
//               const offer = record.offer_ctc ?? record.offerCTC ?? "";
//               const reason = record.reason || "";
//               const basePay = Number(employee.currentAnnualBasePay || employee.current_annual_base_pay || employee.current_base_pay) || 0;
//               const hikePercent = record.hike_percentage ?? record.hike_percent ?? (basePay ? ((Number(record.hike_amount) || 0) / basePay * 100).toFixed(2) : "");
//               const effective = record.effective_date || record.effectiveDate || "";
//               return (
//                 <tr key={employee.empId} className={rowIndex % 2 ? "bg-[#e8edf4]" : "bg-white"}>
//                   <td className={C + " sticky left-0 z-10 w-[300px] min-w-[300px] max-w-[300px]"} style={{ backgroundColor: rowIndex % 2 ? "#e8edf4" : "#ffffff" }}>
//                     <button type="button" onClick={() => onEmployeeOpen?.(employee)} className="text-left font-bold text-[#1559a6] hover:underline">
//                       {employee.empId} - {employee.name}
//                     </button>
//                     <div className="text-[10px] text-slate-500">{employee.designation || "—"}</div>
//                   </td>
//                   <td className={C}>
//                     <div className="font-semibold text-slate-800">{reason || "—"}</div>
//                     <div className="mt-1 text-[10px] text-slate-500">{offer ? "Offer CTC · " + money(offer) : "Offer CTC · —"}</div>
//                   </td>
//                   <td className={C + " text-right tabular-nums"}>
//                     <div className="font-semibold">{money(record.hike_amount)}</div>
//                     <div className="mt-1 text-[10px] text-slate-500">{hikePercent !== "" ? hikePercent + "%" : "—"} · {effective || "—"}</div>
//                   </td>
//                   <td className={C + " text-right tabular-nums"}>
//                     <div className="font-semibold">{money(pb.newAmount)}</div>
//                     <div className="mt-1 text-[10px] text-slate-500">{pb.installmentCount || 1} months · Paid {money(requestPaid(pb))} · Pending {money(requestPending(pb))}</div>
//                   </td>
//                   <td className={C + " text-right tabular-nums"}>
//                     <div className="font-semibold">{money(rb.newAmount)}</div>
//                     <div className="mt-1 text-[10px] text-slate-500">{rb.installmentCount || 1} months · Paid {money(requestPaid(rb))} · Pending {money(requestPending(rb))}</div>
//                   </td>
//                   <td className={C + " text-right tabular-nums"}>{record.target_pb_next_year == null || record.target_pb_next_year === "" ? "—" : money(record.target_pb_next_year)}</td>
//                   <td className={C}>{record.new_title || "—"}</td>
//                   <td className={C + " sticky right-0 z-10 whitespace-nowrap"} style={{ backgroundColor: rowIndex % 2 ? "#e8edf4" : "#ffffff" }}>
//                     <span className={"inline-flex rounded-full px-2 py-1 font-semibold " + statusClass(status)}>{status}</span>
//                     <button type="button" aria-label={"Status details for " + employee.empId} title="Open employee details" onClick={() => onEmployeeInfo?.(employee)} className="ml-2 inline-flex size-7 items-center justify-center rounded-full border border-[#cbd5e1] bg-white font-bold text-[#12304F] hover:bg-[#eef4fb]">i</button>
//                   </td>
//                 </tr>
//               );
//             })}
//             <tr className="font-bold text-[#12304F]">
//               <td className={H + " sticky left-0 z-10"}>Total · {filteredEmployees.length}</td>
//               <td className={H} />
//               <td className={H + " text-right"}>{money(filteredEmployees.reduce((sum, employee) => sum + (Number(employee.appraisalRecord?.hike_amount) || 0), 0))}</td>
//               <td className={H + " text-right"}>{money(total("PB", "newAmount"))}</td>
//               <td className={H + " text-right"}>{money(total("RB", "newAmount"))}</td>
//               <td className={H} /><td className={H} /><td className={H + " sticky right-0 z-10 bg-[#dfe8f3]"} />
//             </tr>
//           </tbody>
//         </table>
//         {!employees.length && <p className="p-8 text-center text-xs text-slate-500">No active eligible employees are available in this Exceptional cycle.</p>}
//       </div>
//       <p className="border-t border-[#e3e8ef] px-4 py-2 text-xs text-slate-600">Showing {filteredEmployees.length} of {employees.length} employees · {cycleName}</p>
//     </div>
//   );
// }

// export function ExceptionalBonusView({
//   rows = [],
//   tab,
//   data = {},
//   onSave,
//   readOnly = false,
//   onEmployeeInfo,
//   onEmployeeOpen,
//   onSendForApproval,
//   onWithdraw,
//   withdrawingKey = "",
//   cycleName = "",
// }) {
//   const cycleYear =
//     String(cycleName || "").match(/\b20\d{2}(?:[-/–]\d{2,4})?\b/)?.[0] || "";
//   const annualLabel = cycleYear ? "Annual " + cycleYear : "Annual";
//   const appraisal = Array.isArray(data.appraisal) ? data.appraisal : [];
//   const bonuses = Array.isArray(data.bonuses) ? data.bonuses : [];
//   const requests = Array.isArray(data.requests) ? data.requests : [];
//   const requestByEmployee = useMemo(() => {
//     const map = new Map();
//     [...requests]
//       .sort(
//         (a, b) =>
//           Date.parse(b.created_at || b.CREATEDTIME || 0) -
//           Date.parse(a.created_at || a.CREATEDTIME || 0),
//       )
//       .forEach((request) => {
//         const key = keyOf(request);
//         if (key && !map.has(key)) map.set(key, request);
//       });
//     return map;
//   }, [requests]);
//   const appraisalByEmployee = useMemo(
//     () => new Map(appraisal.map((record) => [keyOf(record), record])),
//     [appraisal],
//   );
//   const bonusByEmployee = useMemo(() => {
//     const grouped = new Map();
//     bonuses.forEach((record) => {
//       const key = keyOf(record);
//       if (!grouped.has(key)) grouped.set(key, []);
//       grouped.get(key).push(record);
//     });
//     return grouped;
//   }, [bonuses]);
//   const employees = useMemo(
//     () =>
//       rows.map((row) => {
//         const key = keyOf(row);
//         return {
//           ...row,
//           empId: row.empId || row.emp_id,
//           name: row.name || row.employee_name,
//           appraisalRecord: appraisalByEmployee.get(key) || {},
//           bonusRecords: bonusByEmployee.get(key) || [],
//           requestRecord: requestByEmployee.get(key) || {},
//         };
//       }),
//     [rows, appraisalByEmployee, bonusByEmployee, requestByEmployee],
//   );

//   const saveAppraisal = (row, field, value) =>
//     onSave?.("APPRAISAL", { emp_id: row.empId, [field]: value });
//   const saveNewAmount = (row, kind, value) => {
//     const summary = getExceptionalBonusSummary(row, kind);
//     const amount = Number(value) || 0;
//     const shares = splitAmount(
//       amount,
//       Math.max(1, summary.requestRecords.length),
//     );
//     const defaultMonth =
//       summary.annualRecords.find(
//         (record) => !isPaid(record) && record.payment_month,
//       )?.payment_month ||
//       row[kind === "PB" ? "monthPB" : "monthRB"] ||
//       "";
//     const records = summary.requestRecords.length
//       ? summary.requestRecords.map((record, index) =>
//           schedulePayload(row, kind, record, {
//             installment_amount: shares[index],
//             new_request_amount: shares[index],
//           }),
//         )
//       : amount > 0
//         ? [
//             schedulePayload(row, kind, {
//               source: "Exceptional request",
//               installment_no: 1,
//               payment_month: defaultMonth,
//               installment_amount: amount,
//               new_request_amount: amount,
//               payment_status: "Pending",
//               retention_period_months: kind === "RB" ? summary.retention : 0,
//               repay_if_leaves: kind === "RB" ? summary.repay : false,
//             }),
//           ]
//         : [];
//     records.push(buildExceptionalAggregateRecord(row, kind, amount));
//     onSave?.("BONUS", { records });
//   };
//   const saveInstallmentCount = (row, kind, count) => {
//     const summary = getExceptionalBonusSummary(row, kind);
//     const existing = summary.requestRecords;
//     const amount = summary.newAmount;
//     const shares = splitAmount(amount, count);
//     const defaultMonths = summary.annualRecords
//       .filter((record) => !isPaid(record) && record.payment_month)
//       .map((record) => record.payment_month);
//     if (
//       !defaultMonths.length &&
//       (row[kind === "PB" ? "monthPB" : "monthRB"] ||
//         row[kind === "PB" ? "month_pb" : "month_rb"])
//     ) {
//       defaultMonths.push(
//         row[kind === "PB" ? "monthPB" : "monthRB"] ||
//           row[kind === "PB" ? "month_pb" : "month_rb"],
//       );
//     }
//     const records = [];
//     for (let index = 1; index <= count; index += 1) {
//       const previous = existing.find(
//         (record) => Number(record.installment_no || 1) === index,
//       ) || {
//         source: "Exceptional request",
//         installment_no: index,
//         payment_month: defaultMonths[index - 1] || "",
//         payment_status: "Pending",
//       };
//       records.push(
//         schedulePayload(row, kind, previous, {
//           installment_no: index,
//           installment_amount: shares[index - 1],
//           new_request_amount: shares[index - 1],
//           payment_status: previous.payment_status || "Pending",
//         }),
//       );
//     }
//     existing
//       .filter((record) => Number(record.installment_no || 1) > count)
//       .forEach((record) => {
//         records.push(
//           schedulePayload(row, kind, record, { payment_status: "Cancelled" }),
//         );
//       });
//     records.push(buildExceptionalAggregateRecord(row, kind, amount));
//     onSave?.("BONUS", { records });
//   };
//   const saveRepay = (row, value) => {
//     const summary = getExceptionalBonusSummary(row, "RB");
//     const defaultMonth =
//       summary.annualRecords.find(
//         (record) => !isPaid(record) && record.payment_month,
//       )?.payment_month ||
//       row.monthRB ||
//       "";
//     const records = summary.requestRecords.length
//       ? summary.requestRecords.map((record) =>
//           schedulePayload(row, "RB", record, {
//             repay_if_leaves: value !== "No repayment",
//             retention_period_months:
//               value === "No repayment" ? 0 : Number(value),
//           }),
//         )
//       : [
//           schedulePayload(row, "RB", null, {
//             emp_id: row.empId,
//             installment_no: 1,
//             payment_month: defaultMonth,
//             installment_amount: summary.newAmount,
//             new_request_amount: summary.newAmount,
//             repay_if_leaves: value !== "No repayment",
//             retention_period_months:
//               value === "No repayment" ? 0 : Number(value),
//           }),
//         ];
//     records.push(buildExceptionalAggregateRecord(row, "RB", summary.newAmount));
//     onSave?.("BONUS", { records });
//   };

//   if (tab === "Appraisal Sheet") {
//     return (
//       <ExceptionalAppraisalGrid
//         employees={employees}
//         onEmployeeInfo={onEmployeeInfo}
//         onEmployeeOpen={onEmployeeOpen}
//         getSummary={getExceptionalBonusSummary}
//         cycleName={cycleName}
//       />
//     );
//   }

//   if (tab === "Consolidated") {
//     return (
//       <ExceptionalConsolidatedGrid
//         employees={employees}
//         cycleName={cycleName}
//         getSummary={getExceptionalBonusSummary}
//         onEmployeeInfo={onEmployeeInfo}
//       />
//     );
//   }

//   return (
//     <ExceptionalScheduleGrid
//       employees={employees}
//       kind={tab === "PB" ? "PB" : "RB"}
//       cycleName={cycleName}
//       getSummary={getExceptionalBonusSummary}
//       onEmployeeInfo={onEmployeeInfo}
//     />
//   );
// }

import { useMemo, useState } from "react";

import { ExceptionalConsolidatedGrid } from "./ExceptionalConsolidatedGrid";
import { ExceptionalScheduleGrid } from "./ExceptionalScheduleGrid";
import { ExceptionalFilterHeader, useExceptionalTableFilters } from "./ExceptionalTableTools";
import { ExceptionalPager, usePagination } from "./ExceptionalPagination";
import { ExceptionalPayoutGrid } from "./ExceptionalPayoutGrid";
import { ReviewButtons } from "./ExceptionalReview";
import { ExceptionalStatusTag } from "./ExceptionalStatusTag";
import {
  appraisalStatusOf,
  canReview,
  canSendForApproval,
  canWithdraw,
  exceptionalDeltaOf,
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
  if (requestStatusOf(employee) !== "in approval") return "";
  return (
    request.approval_assignee_name ||
    (String(request.approval_chain || "").toUpperCase() === "GLOBAL_HR"
      ? "Global HR"
      : request.approval_chain
        ? "Assigned Location HR"
        : "")
  );
};
const employmentOf = (employee) =>
  employee.status || employee.employmentStatus || employee.employeeStatus || employee.employment_status || employee.employee_status || "";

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
  onSendForApproval,
  onWithdraw,
  onReview,
  withdrawingKey = "",
  busy = false,
}) {
  const columns = [
    ["employee", "Employee", "Emp ID - Name · Designation"],
    ["employment", "Status", "employment"],
    ["reason", "Reason", "offer CTC"],
    ["approver", "Current Approver", ""],
    ["hike", "Hike Amount", "% · effective"],
    ["pb", "PB for This Year", "new PB · months · paid · pending"],
    ["rb", "RB for This Year", "new RB · months · paid · pending"],
    ["targetPB", "Target PB for Next Year", ""],
    ["newTitle", "New Title", ""],
    ["delta", "Delta", "from Exceptional budget"],
    ["justification", "Justification", ""],
    ["lastRemark", "Last Remark", ""],
  ];
  const requestPaid = (summary) => summary.requestRecords.reduce((sum, item) => sum + paidAmountOf(item), 0);
  const requestPending = (summary) => {
    const requested =
      summary.requestRecords.reduce((sum, item) => sum + (Number(item.installment_amount) || Number(item.new_request_amount) || 0), 0) ||
      summary.newAmount;
    return Math.max(0, requested - requestPaid(summary));
  };
  const hikePercentOf = (employee, record) => {
    const basePay = Number(employee.currentAnnualBasePay || employee.current_annual_base_pay || employee.current_base_pay) || 0;
    return record.hike_percentage ?? record.hike_percent ?? (basePay ? (((Number(record.hike_amount) || 0) / basePay) * 100).toFixed(2) : "");
  };
  const valueOf = (employee, key) => {
    const record = employee.appraisalRecord || {};
    const pb = getSummary(employee, "PB");
    const rb = getSummary(employee, "RB");
    const offer = record.offer_ctc ?? record.offerCTC ?? "";
    switch (key) {
      case "employee": return [employee.empId, employee.name, employee.designation].join(" ");
      case "employment": return employmentOf(employee);
      case "reason": return [record.reason || "", offer].join(" ");
      case "approver": return approverOf(employee);
      case "hike": return [record.hike_amount, hikePercentOf(employee, record), record.effective_date || record.effectiveDate || ""].join(" ");
      case "pb": return [pb.newAmount, pb.installmentCount, requestPaid(pb), requestPending(pb)].join(" ");
      case "rb": return [rb.newAmount, rb.installmentCount, requestPaid(rb), requestPending(rb)].join(" ");
      case "targetPB": return record.target_pb_next_year;
      case "newTitle": return record.new_title;
      case "delta": return exceptionalDeltaOf(employee, getSummary);
      case "justification": return employee.requestRecord?.justification || "";
      case "lastRemark": return lastRemarkOf(employee.requestRecord);
      case "status": return appraisalStatusOf(employee);
      default: return "";
    }
  };
  const displayOf = (employee, key) => {
    const record = employee.appraisalRecord || {};
    if (key === "employee") return employee.empId + " - " + employee.name;
    if (key === "reason") return record.reason || "";
    if (key === "hike") return money(record.hike_amount);
    if (key === "pb") return money(getSummary(employee, "PB").newAmount);
    if (key === "rb") return money(getSummary(employee, "RB").newAmount);
    if (key === "delta") return money(exceptionalDeltaOf(employee, getSummary));
    return undefined;
  };
  const filteredEmployees = useExceptionalTableFilters(employees, valueOf, displayOf);
  const pager = usePagination(filteredEmployees);
  const total = (kind, key) => filteredEmployees.reduce((sum, employee) => sum + (Number(getSummary(employee, kind)[key]) || 0), 0);
  const H = "border-b border-r border-[#c9d8ec] bg-[#DFE8F3] px-3 py-2 text-left align-middle text-xs font-bold text-[#102A43]";
  const C = "border-b border-r border-[#dde3ec] px-3 py-2 align-top text-xs font-semibold text-[#111827]";
  const rowBg = (index) => (index % 2 ? "#E8EDF4" : "#ffffff");
  const totalDelta = filteredEmployees.reduce((sum, employee) => sum + exceptionalDeltaOf(employee, getSummary), 0);

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-[#e5e7eb] bg-white">
      <div className="max-h-[calc(100dvh-262px)] min-h-[320px] overflow-auto">
        <table className="w-full min-w-[2000px] table-fixed border-separate border-spacing-0">
          <thead className="sticky top-0 z-20">
            <tr>
              {columns.map(([key, label, sub], index) => (
                <th
                  key={key}
                  className={
                    H +
                    " sticky top-0 " +
                    (index === 0 ? "left-0 z-40 w-[300px] min-w-[300px] max-w-[300px] border-r-2" : "z-30") +
                    (["hike", "pb", "rb", "targetPB", "delta"].includes(key) ? " text-right" : "")
                  }
                >
                  {label} <ExceptionalFilterHeader filterKey={key} label={label} />
                  {sub && <div className="text-[10px] font-normal text-[#556880]">{sub}</div>}
                </th>
              ))}
              <th className={H + " sticky top-0 right-0 z-40 min-w-[250px]"}>
                Action <ExceptionalFilterHeader filterKey="status" label="Status" />
                <div className="text-[10px] font-normal text-[#556880]">status · send · approve</div>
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
              const offer = record.offer_ctc ?? record.offerCTC ?? "";
              const hikePercent = hikePercentOf(employee, record);
              const effective = record.effective_date || record.effectiveDate || "";
              const delta = exceptionalDeltaOf(employee, getSummary);
              const remark = lastRemarkOf(request);
              const bg = rowBg(rowIndex);
              const selected = selectedEmpKey && keyOf(employee) === selectedEmpKey;
              const rowKey = keyOf(employee);
              const ring = selected ? { boxShadow: "inset 0 2px 0 #102A43, inset 0 -2px 0 #102A43" } : undefined;
              return (
                <tr key={employee.empId} style={{ background: bg }}>
                  <td className={C + " sticky left-0 z-10 w-[300px] min-w-[300px] max-w-[300px] border-r-2"} style={{ backgroundColor: bg, ...ring }}>
                    <button type="button" onClick={() => onEmployeeOpen?.(employee)} title="Open on the Detailed Screen" className="text-left font-extrabold text-[#1559A6] hover:underline">
                      {employee.empId} - {employee.name}
                    </button>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{employee.designation || "—"}</div>
                  </td>
                  <td className={C} style={ring}>{employmentOf(employee) || "—"}</td>
                  <td className={C} style={ring}>
                    <div>{record.reason || "—"}</div>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{offer ? "Offer CTC · " + money(offer) : "Offer CTC · —"}</div>
                  </td>
                  <td className={C} style={ring}>{approverOf(employee) || "—"}</td>
                  <td className={C + " text-right tabular-nums"} style={ring}>
                    <div>{money(record.hike_amount)}</div>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{hikePercent !== "" ? hikePercent + "%" : "—"} · {effective || "—"}</div>
                  </td>
                  <td className={C + " text-right tabular-nums"} style={ring}>
                    <div>{money(pb.newAmount)}</div>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{pb.installmentCount || 1} month(s) · Paid {money(requestPaid(pb))} · Pending {money(requestPending(pb))}</div>
                  </td>
                  <td className={C + " text-right tabular-nums"} style={ring}>
                    <div>{money(rb.newAmount)}</div>
                    <div className="mt-px text-[10.5px] font-normal text-[#556880]">{rb.installmentCount || 1} month(s) · Paid {money(requestPaid(rb))} · Pending {money(requestPending(rb))}</div>
                  </td>
                  <td className={C + " text-right tabular-nums"} style={ring}>{record.target_pb_next_year == null || record.target_pb_next_year === "" ? "—" : money(record.target_pb_next_year)}</td>
                  <td className={C} style={ring}>{record.new_title || "—"}</td>
                  <td className={C + " text-right tabular-nums " + (delta > 0 ? "text-[#B54708]" : delta < 0 ? "text-[#15803D]" : "")} style={ring}>
                    {delta > 0 ? "+" : delta < 0 ? "−" : ""}{money(Math.abs(delta))}
                  </td>
                  <td className={C} style={ring}><span className="line-clamp-2" title={request.justification || ""}>{request.justification || "—"}</span></td>
                  <td className={C} style={ring}><span className="line-clamp-2" title={remark}>{remark || "—"}</span></td>
                  <td className={C + " sticky right-0 z-10 min-w-[250px] whitespace-nowrap"} style={{ backgroundColor: bg, ...ring }}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ExceptionalStatusTag status={status} />
                      {onSendForApproval && canSendForApproval(employee) && (
                        <button type="button" disabled={busy} onClick={() => onSendForApproval(employee)} className={PILL}>
                          {requestStatusOf(employee) === "sent back" ? "Resend" : "Send for approval"}
                        </button>
                      )}
                      {onWithdraw && canWithdraw(employee) && (
                        <button type="button" disabled={busy || withdrawingKey === rowKey} onClick={() => onWithdraw(employee)} className={PILL + " !border-[#B42318] !text-[#B42318] hover:!bg-[#FEF2F2]"}>
                          {withdrawingKey === rowKey ? "Withdrawing…" : "Withdraw"}
                        </button>
                      )}
                      {onReview && canReview(employee) && <ReviewButtons employee={employee} onReview={onReview} disabled={busy} />}
                      <button type="button" aria-label={"Details for " + employee.empId} title="Open employee panel" onClick={() => onEmployeeInfo?.(employee)} className="inline-flex size-6 items-center justify-center rounded-full border border-[#cbd5e1] bg-white text-[11px] font-bold text-[#102A43] hover:bg-[#eef4fb]">i</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-extrabold text-[#102A43]">
              <td className={H + " sticky bottom-0 left-0 z-30 border-t border-t-[#c9d8ec]"}>Total · {filteredEmployees.length}</td>
              <td className={H + " sticky bottom-0 z-20"} /><td className={H + " sticky bottom-0 z-20"} /><td className={H + " sticky bottom-0 z-20"} />
              <td className={H + " sticky bottom-0 z-20 text-right"}>{money(filteredEmployees.reduce((sum, employee) => sum + (Number(employee.appraisalRecord?.hike_amount) || 0), 0))}</td>
              <td className={H + " sticky bottom-0 z-20 text-right"}>{money(total("PB", "newAmount"))}</td>
              <td className={H + " sticky bottom-0 z-20 text-right"}>{money(total("RB", "newAmount"))}</td>
              <td className={H + " sticky bottom-0 z-20"} /><td className={H + " sticky bottom-0 z-20"} />
              <td className={H + " sticky bottom-0 z-20 text-right"}>{totalDelta > 0 ? "+" : totalDelta < 0 ? "−" : ""}{money(Math.abs(totalDelta))}</td>
              <td className={H + " sticky bottom-0 z-20"} /><td className={H + " sticky bottom-0 z-20"} />
              <td className={H + " sticky bottom-0 right-0 z-30"} />
            </tr>
          </tfoot>
        </table>
        {!employees.length && <p className="p-8 text-center text-xs text-slate-500">No active eligible employees are available in this Exceptional cycle.</p>}
      </div>
      <ExceptionalPager pager={pager}>{cycleName}</ExceptionalPager>
    </div>
  );
}

// Joins sheet rows with their Exceptional appraisal, bonus and request records.
export function buildExceptionalEmployees(rows = [], { appraisal = [], bonuses = [], requests = [] } = {}) {
  const requestByEmployee = new Map();
  [...requests]
    .sort((a, b) => Date.parse(b.created_at || b.CREATEDTIME || 0) - Date.parse(a.created_at || a.CREATEDTIME || 0))
    .forEach((request) => {
      const key = keyOf(request);
      if (key && !requestByEmployee.has(key)) requestByEmployee.set(key, request);
    });
  const appraisalByEmployee = new Map(appraisal.map((record) => [keyOf(record), record]));
  const bonusByEmployee = new Map();
  bonuses.forEach((record) => {
    const key = keyOf(record);
    if (!bonusByEmployee.has(key)) bonusByEmployee.set(key, []);
    bonusByEmployee.get(key).push(record);
  });
  return rows.map((row) => {
    const key = keyOf(row);
    return {
      ...row,
      empId: row.empId || row.emp_id,
      name: row.name || row.employee_name,
      appraisalRecord: appraisalByEmployee.get(key) || {},
      bonusRecords: bonusByEmployee.get(key) || [],
      requestRecord: requestByEmployee.get(key) || {},
    };
  });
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
  onReview,
  withdrawingKey = "",
  selectedEmpKey = "",
  busy = false,
  cycleName = "",
}) {
  const appraisal = Array.isArray(data.appraisal) ? data.appraisal : [];
  const bonuses = Array.isArray(data.bonuses) ? data.bonuses : [];
  const requests = Array.isArray(data.requests) ? data.requests : [];
  const employees = useMemo(
    () => buildExceptionalEmployees(rows, { appraisal, bonuses, requests }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, data.appraisal, data.bonuses, data.requests],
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
    return (
      <ExceptionalAppraisalGrid
        employees={employees}
        onEmployeeInfo={onEmployeeInfo}
        onEmployeeOpen={onEmployeeOpen}
        getSummary={getExceptionalBonusSummary}
        cycleName={cycleName}
        selectedEmpKey={selectedEmpKey}
        onSendForApproval={onSendForApproval}
        onWithdraw={onWithdraw}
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
    <ExceptionalScheduleGrid
      employees={employees}
      kind={tab === "PB" ? "PB" : "RB"}
      cycleName={cycleName}
      getSummary={getExceptionalBonusSummary}
      onEmployeeInfo={onEmployeeInfo}
    />
  );
}