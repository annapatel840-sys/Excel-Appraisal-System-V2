// Status colours and budget buckets for the Exceptional screens.
// Mirrors the reference prototype (STS / BKT): a Draft is only a pipeline
// figure, a request that has been sent (In approval / Sent back) is
// "Reserved", an Approved one is "Approved", and Rejected / Withdrawn /
// Cancelled money is released.

const norm = (value) => String(value ?? "").trim().toLowerCase();

export const STATUS_META = {
  Draft: { bg: "#CBD2DC", fg: "#102A43", bucket: "pipeline", help: "Saved, not sent" },
  "In approval": { bg: "#7DA0CC", fg: "#102A43", bucket: "reserved", help: "Waiting with the approver" },
  "Sent back": { bg: "#F0B37E", fg: "#102A43", bucket: "reserved", help: "Returned to the Tech-ED" },
  Approved: { bg: "#102A43", fg: "#FFFFFF", bucket: "approved", help: "Approved" },
  Rejected: { bg: "#B42318", fg: "#FFFFFF", bucket: "released", help: "Stopped by an approver" },
  Withdrawn: { bg: "#9CA3AF", fg: "#102A43", bucket: "released", help: "Pulled back by the Tech-ED" },
  Cancelled: { bg: "#6B7280", fg: "#FFFFFF", bucket: "released", help: "Cancelled" },
};

export const BUCKET_LABEL = {
  approved: "Approved",
  reserved: "Reserved (sent)",
  pipeline: "Draft (not reserved)",
};

// Maps any status text stored by the backend (appraisal_status or
// request_status) to one of the keys of STATUS_META.
export function canonicalStatus(raw) {
  const value = norm(raw);
  if (!value || value === "draft" || value === "not submitted") return "Draft";
  if (value === "approved") return "Approved";
  if (["in approval", "pending approval", "pending appraisal approval", "pending"].includes(value)) return "In approval";
  if (value === "sent back" || value === "tech-ed action required") return "Sent back";
  if (value === "rejected") return "Rejected";
  if (value === "withdrawn") return "Withdrawn";
  if (value === "cancelled" || value === "canceled") return "Cancelled";
  return "Draft";
}

// Status of the appraisal itself (Exceptional_Appraisal_Sheet).
export const appraisalStatusOf = (employee) =>
  canonicalStatus(employee?.appraisalRecord?.appraisal_status);

// Raw request status (Exceptional_Appraisal_Requests), lower-cased.
export const requestStatusOf = (employee) =>
  norm(employee?.requestRecord?.request_status);

// The Tech-ED may (re)send once the request is approved or sent back, unless
// the appraisal itself is already approved or waiting with an approver.
export function canSendForApproval(employee) {
  const request = requestStatusOf(employee);
  const appraisal = appraisalStatusOf(employee);
  return (
    ["approved", "sent back"].includes(request) &&
    !["Approved", "In approval"].includes(appraisal)
  );
}

export const canWithdraw = (employee) =>
  ["in approval", "sent back"].includes(requestStatusOf(employee));

export const canReview = (employee) => requestStatusOf(employee) === "in approval";

// Exceptional budget impact of one employee: hike + PB delta + RB delta.
export function exceptionalDeltaOf(employee, getSummary) {
  const hike = Number(employee?.appraisalRecord?.hike_amount) || 0;
  return hike + getSummary(employee, "PB").delta + getSummary(employee, "RB").delta;
}

// Splits the sheet's delta into Approved / Reserved / Draft buckets.
// Draft is shown but never counted against the budget.
export function computeExceptionalBudget(employees, getSummary, allocated) {
  let approved = 0;
  let reserved = 0;
  let pipeline = 0;
  (employees || []).forEach((employee) => {
    const value = exceptionalDeltaOf(employee, getSummary);
    const bucket = STATUS_META[appraisalStatusOf(employee)]?.bucket;
    if (bucket === "approved") approved += value;
    else if (bucket === "reserved") reserved += value;
    else if (bucket === "pipeline") pipeline += value;
  });
  const used = approved + reserved;
  const total = Number(allocated) || 0;
  return {
    allocated: total,
    approved,
    reserved,
    pipeline,
    used,
    left: total - used,
    pct: total ? (used / total) * 100 : 0,
  };
}