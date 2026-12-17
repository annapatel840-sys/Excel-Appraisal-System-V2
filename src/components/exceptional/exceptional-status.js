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
  Withdrawn: { bg: "#9CA3AF", fg: "#102A43", bucket: "released", help: "Withdrawn – edit and send again" },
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
// A Withdrawn request is not final: it can be edited and sent again (approval restarts from the
// first level). The one exception is a request the System withdrew when the Annual cycle started.
export function isSystemWithdrawn(request) {
  if (!request) return false;
  if (norm(request.request_status) !== "withdrawn") return false;
  try {
    const data = typeof request.request_data === "string" ? JSON.parse(request.request_data || "{}") : request.request_data;
    return Boolean(data?.withdrawnBySystem);
  } catch {
    return false;
  }
}

export function canSendForApproval(employee) {
  const request = requestStatusOf(employee);
  const appraisal = appraisalStatusOf(employee);
  return (
    (!request || ["approved", "sent back", "withdrawn"].includes(request)) &&
    !isSystemWithdrawn(employee?.requestRecord) &&
    !["Approved", "In approval"].includes(appraisal)
  );
}

export const canWithdraw = (employee) =>
  ["in approval", "sent back"].includes(requestStatusOf(employee));

// The Exceptional appraisal approval chain, in order: Location HR -> Finance
// Controller -> HR. The server keeps the state in request_data.approval and
// returns it as request.approval, with `can_review` = "this login may act now".
export const APPROVAL_STAGE_LABEL = {
  location_hr: "Location HR",
  finance: "Finance Controller",
  hr: "HR",
};

// Approver role key of a login (from its role key / label), "" for any other role.
export function approverRoleOf(...roleTexts) {
  const keys = roleTexts.map((text) => norm(text).replace(/[^a-z0-9]/g, "")).filter(Boolean);
  if (keys.some((key) => key.includes("teched"))) return "";
  if (keys.some((key) => key.includes("financecontroller") || key === "finance")) return "finance";
  if (keys.some((key) => key.includes("locationhr"))) return "location_hr";
  if (keys.some((key) => key.includes("hr"))) return "hr";
  return "";
}

// Approval state of an employee's request (null for a plain Exceptional request).
export function approvalOf(request) {
  if (request?.approval && Array.isArray(request.approval.stages)) return request.approval;
  try {
    const data = typeof request?.request_data === "string" ? JSON.parse(request.request_data || "{}") : request?.request_data;
    return data?.approval && Array.isArray(data.approval.stages) ? data.approval : null;
  } catch {
    return null;
  }
}

// Stage the appraisal is waiting at ("" when it is not waiting for anyone).
export function currentStageOf(employee) {
  if (requestStatusOf(employee) !== "in approval") return "";
  return approvalOf(employee?.requestRecord)?.current || "";
}

// Stage-by-stage approval trail for the Detailed Screen, e.g.
//   Approved by Location HR / Rejected by Finance Controller / Sent back by HR.
// Returns null when the appraisal has not been sent for approval yet.
export function approvalTrailOf(employee) {
  const appraisal = appraisalStatusOf(employee);
  const request = employee?.requestRecord || {};
  const approval = approvalOf(request);
  if (!approval || appraisal === "Draft" || appraisal === "Withdrawn") return null;
  const waiting = requestStatusOf(employee) === "in approval";
  const steps = [];
  approval.stages.forEach((stage) => {
    const decision = [...(approval.decisions || [])].reverse().find((item) => item.stage === stage);
    // Approval Matrix levels (stages m1, m2 ...) carry the label HR defined on the Approval
    // Matrix screen; the fixed names are only for the default Location HR -> Finance -> HR chain.
    const label = approval.labels?.[stage] || approval.stage_labels?.[stage] || decision?.label || APPROVAL_STAGE_LABEL[stage] || stage;
    if (decision) {
      steps.push({ stage, label, state: decision.decision, by: decision.by, at: decision.at, remarks: decision.remarks });
    } else if (waiting && stage === approval.current) {
      steps.push({ stage, label, state: "pending" });
    }
  });
  const last = steps[steps.length - 1];
  let headline = "In approval";
  if (appraisal === "Approved") headline = "Approved";
  else if (last?.state === "rejected") headline = "Rejected";
  else if (last?.state === "sent_back") headline = "Sent back";
  return { headline, steps, current: waiting ? approval.current : "" };
}

// "Review" (approve / send back / reject) is open only to the approver the
// request is waiting for; the server tells each login with `can_review`.
export const canReview = (employee) =>
  requestStatusOf(employee) === "in approval" && employee?.requestRecord?.can_review !== false;

// Exceptional budget impact: approved hike + new PB + new RB.
export function employmentStatusOf(employee) {
  const values = [
    employee?.status,
    employee?.employmentStatus,
    employee?.employeeStatus,
    employee?.employment_status,
    employee?.employee_status,
    employee?.emp_status,
    employee?.rawEmployee?.status,
    employee?.rawEmployee?.employmentStatus,
    employee?.rawEmployee?.employeeStatus,
    employee?.rawEmployee?.employment_status,
    employee?.rawEmployee?.employee_status,
    employee?.rawEmployee?.emp_status,
  ];
  return String(values.find((value) => value !== undefined && value !== null && String(value).trim() !== "") || "")
    .trim()
    .toLowerCase();
}

export const isInactiveEmployee = (employee) => employmentStatusOf(employee) === "inactive";

export function exceptionalDeltaOf(employee, getSummary) {
  const employmentStatus = employmentStatusOf(employee);
  // Keep inactive employees visible in the report, but release their entire
  // Exceptional budget impact until Employee_Master marks them Active again.
  if (employmentStatus === "inactive") return 0;

  const hike = Number(employee?.appraisalRecord?.hike_amount) || 0;
  const newPB = Number(getSummary(employee, "PB").newAmount) || 0;
  const newRB = Number(getSummary(employee, "RB").newAmount) || 0;
  return hike + newPB + newRB;
}

// Splits the sheet's delta into Approved / Reserved / Draft buckets.
// Reserved and Draft remain visible as pipeline information, but neither is
// actual utilisation. Only fully Approved employee appraisals consume budget.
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
  const total = Number(allocated) || 0;
  // Utilisation is approved-only. Reserved requests and unsent drafts must
  // not inflate utilised amount or reduce the available budget.
  const used = approved;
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