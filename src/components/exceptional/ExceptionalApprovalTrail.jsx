import { approvalTrailOf } from "./exceptional-status";

// Look of each stage line: tick / cross / return arrow / clock.
const STEP_LOOK = {
  approved: { icon: "✓", color: "#15803D", text: (label) => "Approved by " + label },
  rejected: { icon: "✕", color: "#B42318", text: (label) => "Rejected by " + label },
  sent_back: { icon: "↩", color: "#B54708", text: (label) => "Sent back by " + label },
  pending: { icon: "●", color: "#1D4ED8", text: (label) => "With " + label },
};

const HEADLINE_LOOK = {
  Approved: { bg: "#15803D", fg: "#FFFFFF" },
  Rejected: { bg: "#B42318", fg: "#FFFFFF" },
  "Sent back": { bg: "#F0B37E", fg: "#102A43" },
  "In approval": { bg: "#7DA0CC", fg: "#102A43" },
};

// Stage-wise approval status of one Exceptional appraisal, drawn in the first (Employee) column
// of the Appraisal Sheet, under the designation. `compact` keeps it to one wrapping line:
//   [Approved] ✓ Location HR  ✓ Finance Controller  ✓ HR
// Full form:
//   [Approved]  ✓ Approved by Location HR  ✓ Approved by Finance Controller  ✓ Approved by HR
//   [Rejected]  ✓ Approved by Location HR  ✕ Rejected by Finance Controller  "reason"
//   [Sent back] ↩ Sent back by HR  "reason"
// Renders nothing until the appraisal has been sent for approval.
export function ExceptionalApprovalTrail({ employee, compact = false, stacked = false }) {
  const trail = approvalTrailOf(employee);
  if (!trail) return null;
  const look = HEADLINE_LOOK[trail.headline] || HEADLINE_LOOK["In approval"];
  const reasoned = [...trail.steps].reverse().find((step) => step.remarks && step.state !== "approved");
  if (stacked) {
    // One stage under the other, top to bottom, joined by a down arrow:
    //   [In approval]
    //   ✓ Location HR
    //        ↓
    //   ● Finance Controller
    // Width never grows, so the Employee column keeps its fixed width.
    return (
      <span
        className="mt-1 flex max-w-full flex-col items-start gap-0 text-left"
        aria-label={"Approval status: " + trail.headline}
        data-testid="exceptional-approval-trail"
      >
        <span
          className="mb-0.5 inline-block whitespace-nowrap rounded-[8px] px-[7px] py-[1px] text-[9.5px] font-bold leading-tight"
          style={{ background: look.bg, color: look.fg }}
        >
          {trail.headline}
        </span>
        {trail.steps.map((step, index) => {
          const style = STEP_LOOK[step.state] || STEP_LOOK.pending;
          const tip = [style.text(step.label), step.by && "By " + step.by, step.at, step.remarks && "“" + step.remarks + "”"].filter(Boolean).join(" · ");
          return (
            <span key={step.stage} className="flex max-w-full flex-col items-start">
              {index > 0 ? (
                <span aria-hidden="true" className="pl-[3px] text-[10px] font-bold leading-[11px] text-[#7b8ca3]">↓</span>
              ) : null}
              <span title={tip} className="max-w-full break-words text-[10px] font-semibold leading-tight" style={{ color: style.color }}>
                <span aria-hidden="true">{style.icon} </span>
                {step.label}
              </span>
            </span>
          );
        })}
      </span>
    );
  }
  if (compact) {
    return (
      <span
        className="mt-[2px] flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-[1px] text-left"
        aria-label={"Approval status: " + trail.headline}
        data-testid="exceptional-approval-trail"
      >
        <span
          className="inline-block whitespace-nowrap rounded-[8px] px-[7px] py-[1px] text-[9.5px] font-bold leading-tight"
          style={{ background: look.bg, color: look.fg }}
        >
          {trail.headline}
        </span>
        {trail.steps.map((step) => {
          const style = STEP_LOOK[step.state] || STEP_LOOK.pending;
          const tip = [style.text(step.label), step.by && "By " + step.by, step.at, step.remarks && "“" + step.remarks + "”"].filter(Boolean).join(" · ");
          return (
            <span key={step.stage} title={tip} className="whitespace-nowrap text-[9.5px] font-semibold leading-tight" style={{ color: style.color }}>
              <span aria-hidden="true">{style.icon} </span>
              {step.label}
            </span>
          );
        })}
      </span>
    );
  }
  return (
    <div
      className="flex w-full flex-col items-end gap-[3px] text-right"
      aria-label={"Approval status: " + trail.headline}
      data-testid="exceptional-approval-trail"
    >
      <span
        className="inline-block whitespace-nowrap rounded-[10px] px-[9px] py-[2px] text-[11px] font-bold"
        style={{ background: look.bg, color: look.fg }}
      >
        {trail.headline}
      </span>
      {trail.steps.map((step) => {
        const style = STEP_LOOK[step.state] || STEP_LOOK.pending;
        const tip = [step.by && "By " + step.by, step.at, step.remarks && "“" + step.remarks + "”"].filter(Boolean).join(" · ");
        return (
          <span
            key={step.stage}
            title={tip || undefined}
            className="text-[10.5px] font-semibold leading-tight"
            style={{ color: style.color }}
          >
            <span aria-hidden="true">{style.icon} </span>
            {style.text(step.label)}
          </span>
        );
      })}
      {reasoned ? (
        <span
          className="max-w-full break-words text-[10.5px] font-normal italic leading-tight text-[#556880]"
          title={reasoned.remarks}
        >
          “{reasoned.remarks}”
        </span>
      ) : null}
    </div>
  );
}