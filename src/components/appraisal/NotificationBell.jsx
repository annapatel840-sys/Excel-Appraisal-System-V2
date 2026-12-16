import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { useNotices, withPreviewBudgetNotice } from "@/lib/notices";
import { useDistributionBudget } from "@/lib/distribution-budget";
import { openExceptionalDetail } from "@/components/exceptional/exceptional-routes";

/* Shared by every screen: notices -> bell items (budget, bulk edit, upload,
   status change). The Appraisal Sheet adds its own "Edited" item on top. */
// Exceptional appraisals waiting for this user's approval; checked every minute.
// Every screen mounts its own bell, so the check is shared: changing screens
// reuses the last answer if it is under a minute old instead of asking again.
const APPROVALS_EVERY_MS = 60000;
const approvals = { rows: [], at: 0, inflight: null, timer: null, stopped: false, subscribers: new Set() };

function checkApprovals(force) {
  if (approvals.stopped) return;
  if (approvals.inflight) return;
  if (!force && Date.now() - approvals.at < APPROVALS_EVERY_MS) return;
  approvals.inflight = payrollCycleRequest("exceptional-requests", { fresh: true })
    .then((result) => {
      const list = Array.isArray(result) ? result : result?.data || [];
      approvals.rows = list.filter((row) => row.can_review);
      approvals.at = Date.now();
      approvals.subscribers.forEach((notify) => notify(approvals.rows));
    })
    .catch(() => {
      // stop asking once it fails
      approvals.stopped = true;
      clearInterval(approvals.timer);
      approvals.timer = null;
    })
    .finally(() => {
      approvals.inflight = null;
    });
}

function useApprovalItems() {
  const [rows, setRows] = useState(approvals.rows);
  useEffect(() => {
    approvals.subscribers.add(setRows);
    setRows(approvals.rows);
    checkApprovals(false);
    if (!approvals.timer && !approvals.stopped) {
      approvals.timer = setInterval(() => checkApprovals(true), APPROVALS_EVERY_MS);
    }
    return () => {
      approvals.subscribers.delete(setRows);
      if (!approvals.subscribers.size) {
        clearInterval(approvals.timer);
        approvals.timer = null;
      }
    };
  }, []);
  return rows.map((row) => ({
    key: "approval-" + row.ROWID + "-" + (row.approval?.current || ""),
    tag: "Approval",
    text: (row.employee_name || row.emp_id) + " is waiting for your approval",
    sub: row.approval?.stage_labels?.[row.approval.current],
    actions: [{ label: "Open", primary: true, onClick: () => openExceptionalDetail({ empId: row.emp_id }) }],
  }));
}

export function useNoticeItems() {
  const { notices } = useNotices();
  const distributionBudget = useDistributionBudget();
  const approvals = useApprovalItems();
  return approvals.concat(withPreviewBudgetNotice(notices, distributionBudget).map((notice) => ({
    key: notice.key,
    tag: notice.tag,
    text: notice.text,
    sub: notice.sub,
    actions:
      notice.kind === "budget"
        ? [
            {
              label: "View budget",
              onClick: () => {
                window.history.pushState({}, "", "/budget-distribution");
                window.dispatchEvent(new PopStateEvent("popstate"));
              },
            },
          ]
        : [],
  })));
}

/* Bell for every screen except the Appraisal Sheet (no edited count). */
export function GlobalNotificationBell() {
  return <NotificationBell items={useNoticeItems()} />;
}

/*
 * Notification bell for the top blue bar (between "View as" and the profile
 * icon). Its panel holds the budget-changed message (with "Got it") and the
 * edited-employees count (with a shortcut to the "edited only" filter).
 *
 * `items` = [{ key, tag, text, sub, actions: [{ label, primary, onClick }] }]
 */
export function NotificationBell({ items = [] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Notifications"
        title="Notifications"
        className={cn(
          "relative flex size-8 items-center justify-center rounded-full border border-white/55 text-white transition-colors hover:bg-white/15",
          open && "bg-white/15",
        )}
      >
        <Bell className="size-4" />
        {items.length > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2f6fed] px-1 text-[10px] font-extrabold leading-none text-white">
            {items.length}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-[200] mt-2 w-[350px] max-w-[92vw] rounded-xl border border-[#e5e7eb] bg-white text-[#111827] shadow-[0_10px_28px_rgba(16,42,67,.22)]"
        >
          <div className="flex items-center justify-between border-b border-[#e5e7eb] px-3 py-2.5">
            <span className="text-[14px] font-extrabold text-[#102a43]">
              Notifications
            </span>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-[#6b7280] hover:text-[#102a43]"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="flex max-h-[60vh] flex-col gap-2 overflow-auto p-2.5">
            {items.length === 0 && (
              <p className="px-0.5 py-1.5 text-[12.5px] font-bold text-[#15803d]">
                ✓ No notifications
              </p>
            )}
            {items.map((item) => (
              <div
                key={item.key}
                className="flex flex-col gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-2"
              >
                <span className="text-[10px] font-extrabold capitalize tracking-[.06em] text-[#6b7280]">
                  {item.tag}
                </span>
                <div className="text-[12.5px] font-bold leading-snug text-[#111827]">
                  {item.text}
                </div>
                {item.sub && (
                  <div className="text-[11.5px] text-[#6b7280]">{item.sub}</div>
                )}
                {item.actions?.length > 0 && (
                  <div className="flex justify-end gap-1.5">
                    {item.actions.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        onClick={() => {
                          action.onClick();
                          if (action.closes !== false) setOpen(false);
                        }}
                        className={cn(
                          "inline-flex h-[26px] items-center whitespace-nowrap rounded-md border px-2.5 text-[11.5px] font-bold",
                          action.primary
                            ? "border-[#102a43] bg-[#102a43] text-white"
                            : "border-[#d1d5db] bg-white text-[#102a43] hover:bg-[#f1f5f9]",
                        )}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}