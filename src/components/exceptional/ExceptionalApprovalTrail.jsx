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

// Stage-wise approval status of one Exceptional appraisal, drawn in the DIFF
// cell of the Base Pay row on the Detailed Screen:
//   [Approved]  ✓ Approved by Location HR  ✓ Approved by Finance Controller  ✓ Approved by HR
//   [Rejected]  ✓ Approved by Location HR  ✕ Rejected by Finance Controller  "reason"
//   [Sent back] ↩ Sent back by HR  "reason"
// Renders nothing until the appraisal has been sent for approval.
export function ExceptionalApprovalTrail({ employee }) {
  const trail = approvalTrailOf(employee);
  if (!trail) return null;
  const look = HEADLINE_LOOK[trail.headline] || HEADLINE_LOOK["In approval"];
  const reasoned = [...trail.steps].reverse().find((step) => step.remarks && step.state !== "approved");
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