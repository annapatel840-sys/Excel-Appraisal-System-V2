// PB / RB row cells for the Exceptional Detailed Screen:
// Previous shows only the previous Payroll_Data Performance / Retention Bonus.
// Proposed contains the new PB/RB amount and its independently selected month.

const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

const MUTED = "#556880";
const LINE = "#cfd8e3";
const INK = "#0f1f33";

const inr = (value) => {
  const number = Math.round(Number(value) || 0);
  return (number < 0 ? "-" : "") + Math.abs(number).toLocaleString("en-IN");
};

const sub = { fontSize: 10.5, color: MUTED, lineHeight: 1.3, textAlign: "center", marginTop: 2 };
const box = {
  height: 30,
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  padding: "0 8px",
  borderRadius: 4,
  border: "1px solid " + LINE,
  background: "#E8EDF4",
  color: INK,
  fontSize: 12.5,
  fontVariantNumeric: "tabular-nums",
};

function Cell({ width, flex, children, note }) {
  return (
    <div style={{ width, flex, minWidth: 0 }}>
      {children}
      <div style={sub}>{note}</div>
    </div>
  );
}

function ReadBox({ children, center = false }) {
  return <div style={{ ...box, justifyContent: center ? "center" : "flex-end" }}>{children}</div>;
}

const countOf = (summary) =>
  (summary?.committedRecords?.length || 0) + (summary?.annualRecords?.length || 0);

// `amount` is only the last archived "to be paid" amount.
// The annual bonus remains separate, matching the Appraisal Sheet's two
// columns and the Detailed Screen's "Last archived" / "For this year" boxes.
export function payrollAmountOf(last, kind = "PB") {
  if (!last) return null;
  return kind === "RB"
    ? Number(last.rbToBePaid) || 0
    : Number(last.pbToBePaid) || 0;
}

// Pending = amount - paid. With a Payroll_Data `amount` that is the whole rule
// (paid = uploaded payouts); without one the older Bonus_Details logic is kept.
// The previous-cycle panel uses this pending calculation; proposed New PB/RB is independent.
export /* TEMPORARILY DISABLED: previous Bonus_Details pending calculation.
 * function pendingOf(summary, amount = null) {
 *   const L = summary?.ledger || {};
 *   const paid = L.paid !== null && L.paid !== undefined ? L.paid : Number(summary?.paid) || 0;
 *   if (amount !== null && amount !== undefined) return Math.max(0, (Number(amount) || 0) - paid);
 *   // Bonus_Details.{pb|rb}_due_amount wins when present.
 *   if (L.due !== null && L.due !== undefined) return L.due;
 *   const agreed =
 *     L.committed !== null && L.committed !== undefined
 *       ? L.committed // pb/rb_committed_this_fy
 *       : (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
 *   return Math.max(0, agreed - paid);
 * }
 * 
 * 
 */

export function ExceptionalBonusCurrent({ kind = "PB", summary, amount = null, annualAmount = undefined, installment = null }) {
  // When annualAmount is supplied, preserve the old split display. The
  // temporary Payroll_Data mapping passes only amount so the previous-cycle
  // Performance Bonus / Retention Bonus is shown on its own, never combined
  // with pb_to_be_paid / rb_to_be_paid.
  const L = summary?.ledger || {};
  const has = (v) => v !== null && v !== undefined;
  const fromPayroll = has(amount);
  const showAnnualSplit = fromPayroll && annualAmount !== undefined;
  const archived = fromPayroll ? Number(amount) || 0 : Number(summary?.committed) || 0;
  const forThisYear = showAnnualSplit
    ? Number(annualAmount) || 0
    : Number(summary?.annual) || 0;
  const agreed = showAnnualSplit ? archived + forThisYear : archived;
  const paid = showAnnualSplit
    ? (has(L.paid) ? L.paid : Number(summary?.paid) || 0)
    : 0;
  const pending = showAnnualSplit
    ? Math.max(0, agreed - paid)
    : 0;
  const count =
    installment !== null && installment !== undefined && installment !== ""
      ? installment
      : has(L.installmentNo)
        ? L.installmentNo
        : countOf(summary);
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <Cell flex="1 1 0" note={showAnnualSplit ? "Paid " + inr(paid) + " · Pending " + inr(pending) : "Previous-cycle Payroll_Data bonus"}>
        {showAnnualSplit ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            <div>
              <div style={{ ...sub, margin: "0 0 2px" }}>Last archived</div>
              <ReadBox>{inr(archived)}</ReadBox>
            </div>
            <div>
              <div style={{ ...sub, margin: "0 0 2px" }}>For this year</div>
              <ReadBox>{inr(forThisYear)}</ReadBox>
            </div>
          </div>
        ) : <ReadBox>{inr(archived)}</ReadBox>}
      </Cell>
      {kind === "PB" ? (
        <Cell width={56} note="Inst.">
          <ReadBox center>{count || "—"}</ReadBox>
        </Cell>
      ) : null}
    </div>
  );
}

const FY_ORDER = FY_MONTHS;
const monthName = (month) => month + "-" + (["Jan", "Feb", "Mar"].includes(month) ? "27" : "26");
const shortMonth = (value) => FY_ORDER.find((m) => m.toLowerCase() === String(value || "").slice(0, 3).toLowerCase()) || "";

export function ExceptionalBonusProposed({
  kind,
  newInput,
  month = "",
  canEdit = false,
  onMonth,
}) {
  const selectedMonth = shortMonth(month);
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
      <Cell flex="1 1 0" note={"New " + kind}>
        {newInput}
      </Cell>
      <Cell width={104} note={"Month (" + kind + ")"}>
        <select
          value={selectedMonth}
          disabled={!canEdit}
          onChange={(event) => onMonth?.(event.target.value)}
          style={{
            ...box,
            width: "100%",
            justifyContent: "center",
            padding: "0 5px",
            background: canEdit ? "#DCF1E3" : "#E8EDF4",
            cursor: canEdit ? "pointer" : "not-allowed",
          }}
        >
          <option value="">Select</option>
          {FY_MONTHS.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </Cell>
    </div>
  );
}

export function ExceptionalBonusDiff({ summary }) {
  const delta = Number(summary?.delta) || 0;
  // FY total starts from Bonus_Details {pb|rb}_committed_this_fy when stored.
  // (Original: committed + annual, which counted the annual amount twice.)
  const storedCommitted = summary?.ledger?.committed;
  const agreed = storedCommitted !== null && storedCommitted !== undefined
    ? Number(storedCommitted) || 0
    : (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  const total = agreed + delta;
  return (
    <div style={{ textAlign: "right", lineHeight: 1.3, display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%" }}>
      <div style={{ fontWeight: 800, color: delta > 0 ? "#15803D" : MUTED }}>{delta > 0 ? "+" + inr(delta) : "–"}</div>
      <div style={{ fontSize: 10.5, color: MUTED }}>
        <div>vs this FY</div>
        <div>FY total <b style={{ fontSize: 12.5, color: INK }}>{inr(total)}</b></div>
      </div>
    </div>
  );
}