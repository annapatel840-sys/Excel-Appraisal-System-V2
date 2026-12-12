// "Approval Pending" toggle of the Exceptional Appraisal Sheet, shown just before "My Notes" to
// everyone who is part of the approval process (Approval Matrix levels, or the default approver roles).
//
// `count` is the number of employees whose request is waiting at THIS login's level right now (the
// server says so with `can_review`). Switching it on limits the sheet to those employees; once one is
// approved, sent back or rejected the sheet reloads and the count (and the list) drops by one.
export function ExceptionalApprovalPending({ count = 0, active = false, onToggle }) {
  return (
    <div className="relative mb-1">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        disabled={!active && count === 0}
        onClick={() => onToggle?.(!active)}
        title={count === 0 ? "No employees pending for approval with you." : active ? "Show all employees" : "Show only employees waiting for your approval"}
        className={
          "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60 " +
          (active ? "border-[#12304F] bg-[#12304F] text-white" : "border-[#d9dee7] bg-[#eef2f7] text-[#12304F] hover:bg-[#e3eaf3]")
        }
      >
        <span aria-hidden="true" className={"relative inline-block h-4 w-7 rounded-full transition-colors " + (active ? "bg-[#4ade80]" : "bg-[#b6c2d1]")}>
          <span className={"absolute top-0.5 size-3 rounded-full bg-white shadow transition-all " + (active ? "left-[14px]" : "left-0.5")} />
        </span>
        Approval Pending
        <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#B54708] px-1.5 text-[11px] font-bold leading-[20px] text-white" aria-label={count + " pending"}>
          {count}
        </span>
      </button>
    </div>
  );
}