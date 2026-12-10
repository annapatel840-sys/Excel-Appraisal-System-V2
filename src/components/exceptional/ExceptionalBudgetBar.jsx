import { BUCKET_LABEL } from "./exceptional-status";

const money = (value) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
    Math.round(Number(value) || 0),
  );

function Stat({ label, value, tone, title, first }) {
  return (
    <div
      title={title}
      className={"min-w-0 flex-1 px-2 text-center " + (first ? "" : "border-l border-[#e3e9ec]")}
    >
      <span className="block truncate text-[10px] leading-tight text-[#3e4c59]">{label}</span>
      <strong
        className="block whitespace-nowrap text-[14px] font-bold leading-tight tabular-nums"
        style={{ color: tone || "#102a43" }}
      >
        {value}
      </strong>
    </div>
  );
}

// Exceptional budget strip for the sheet toolbar (reference "budgetMs"):
// Exceptional budget · Approved · Reserved (sent) · Utilised % · Remaining ·
// Draft (not reserved). Draft is shown but not counted.
export function ExceptionalBudgetBar({ budget, loading = false }) {
  const over = budget.pct > 100;
  return (
    <div
      role="group"
      aria-label="Exceptional budget summary"
      className="mx-2 flex min-w-0 flex-1 items-center py-0"
    >
      <Stat first label="Exceptional budget" value={loading ? "…" : money(budget.allocated)} title="Amount allocated in Budget Master for this Exceptional cycle" />
      <Stat label={BUCKET_LABEL.approved} value={money(budget.approved)} />
      <Stat label={BUCKET_LABEL.reserved} value={money(budget.reserved)} title="Sent for approval or sent back — held against the budget" />
      <Stat label="Utilised" value={budget.pct.toFixed(1) + "%"} tone={over ? "#b54708" : undefined} />
      <Stat
        label="Remaining"
        value={(budget.left < 0 ? "−" : "") + money(Math.abs(budget.left))}
        tone={budget.left < 0 ? "#b54708" : undefined}
      />
      <Stat label={BUCKET_LABEL.pipeline} value={money(budget.pipeline)} tone="#556880" title="Not counted against the budget" />
    </div>
  );
}