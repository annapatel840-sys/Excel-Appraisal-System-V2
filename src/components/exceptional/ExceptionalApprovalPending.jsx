import { useEffect, useRef, useState } from "react";

import { ReviewButtons } from "./ExceptionalReview";
import { approvalOf } from "./exceptional-status";

// "Approval Pending" button of the Exceptional Appraisal Sheet, shown just before "My Notes" to everyone
// who is part of the approval process (Approval Matrix levels, or the default approver roles).
//
// `items` are the employees whose request is waiting at THIS login's level right now (the server says so
// with `can_review`). While the request sits with an earlier approver, later approvers get an empty list:
// no count on the button, and "No employees pending for approval with you." when it is opened.
// Once an employee is approved, sent back or rejected the sheet reloads and the count drops by one.
export function ExceptionalApprovalPending({ items = [], onReview, onOpenEmployee, busy = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const count = items.length;

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative mb-1">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#d9dee7] bg-[#eef2f7] px-4 text-xs font-semibold text-[#12304F] hover:bg-[#e3eaf3]"
      >
        Approval Pending
        {count > 0 && (
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#B54708] px-1.5 text-[11px] font-bold leading-[20px] text-white" aria-label={count + " pending"}>
            {count}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Approval pending" className="absolute right-0 top-full z-[200] mt-1 w-[420px] max-w-[92vw] overflow-hidden rounded-xl border border-[#d9dee7] bg-white shadow-2xl">
          <div className="border-b border-[#e5e7eb] bg-[#f6f8fb] px-3 py-2 text-xs font-bold text-[#12304F]">
            {count > 0 ? "Waiting for your approval · " + count : "Approval pending"}
          </div>
          {count === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#556880]">No employees pending for approval with you.</p>
          ) : (
            <ul className="max-h-[360px] divide-y divide-[#eef1f5] overflow-y-auto">
              {items.map((employee) => {
                const approval = approvalOf(employee.requestRecord);
                const stage = approval?.current;
                const stageLabel = approval?.labels?.[stage] || employee.requestRecord?.approval?.stage_labels?.[stage] || "";
                const submittedBy = employee.requestRecord?.submitted_by_name;
                return (
                  <li key={employee.empId} className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => { setOpen(false); onOpenEmployee?.(employee); }}
                      className="block max-w-full truncate text-left text-xs font-extrabold text-[#1559A6] hover:underline"
                      title="Open employee details"
                    >
                      {employee.empId} - {employee.name}
                    </button>
                    <div className="mt-px text-[10.5px] text-[#556880]">
                      {[employee.designation, stageLabel, submittedBy ? "sent by " + submittedBy : ""].filter(Boolean).join(" · ")}
                    </div>
                    <div className="mt-1.5">
                      <ReviewButtons
                        employee={employee}
                        disabled={busy}
                        onReview={(row, action) => { setOpen(false); onReview?.(row, action); }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}