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
/* TEMPORARILY DISABLED: previous Bonus_Details pending calculation.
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

// Payment months for a PB instalment count (Payroll_Data.pb_installment).
// Any other count has no fixed schedule, so it shows a dash.
const INSTALMENT_MONTHS = {
  1: "May",
  2: "May, Nov",
  4: "May, Aug, Nov & Feb",
};
const instalmentMonths = (installment) => INSTALMENT_MONTHS[Number(installment)] || "";

// Previous-cycle PB / RB cell of the Exceptional Detailed Screen.
//   left box  : "<PB|RB> To Be Paid"  = previous Payroll_Data pb/rb_to_be_paid
//               (not shown at all when the previous cycle has none)
//   right box : "<PB|RB> Paid This FY"
//   caption   : "Paid X · Pending Y" (same wording as the earlier split view)
//   PB only   : Month box (replaces "Inst."), sized to the number of months.
// Paid / Pending still use the earlier calculation; it will be redefined later.
export function ExceptionalBonusCurrent({ kind = "PB", summary, toBePaid = null, installment = null }) {
  const L = summary?.ledger || {};
  const has = (v) => v !== null && v !== undefined;
  const toBePaidAmount = has(toBePaid) ? Number(toBePaid) || 0 : 0;
  const showToBePaid = toBePaidAmount > 0;
  const paid = has(L.paid) ? L.paid : Number(summary?.paid) || 0;
  const pending = Math.max(0, toBePaidAmount - paid);
  const count =
    installment !== null && installment !== undefined && installment !== ""
      ? installment
      : has(L.installmentNo)
        ? L.installmentNo
        : countOf(summary);
  const months = instalmentMonths(count);
  const label = { ...sub, margin: "0 0 2px" };
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
      <Cell flex="1 1 0" note={"Paid " + inr(paid) + " · Pending " + inr(pending)}>
        <div style={{ display: "grid", gridTemplateColumns: showToBePaid ? "1fr 1fr" : "1fr", gap: 5 }}>
          {showToBePaid ? (
            <div>
              <div style={label}>{kind} To Be Paid</div>
              <ReadBox>{inr(toBePaidAmount)}</ReadBox>
            </div>
          ) : null}
          <div>
            <div style={label}>{kind} Paid This FY</div>
            <ReadBox>{inr(paid)}</ReadBox>
          </div>
        </div>
      </Cell>
      {kind === "PB" ? (
        // Width follows the text: "May" is narrow, "May, Aug, Nov & Feb" wide.
        <div style={{ flex: "0 0 auto", minWidth: 56 }}>
          <div style={label}>&nbsp;</div>
          <div style={{ ...box, justifyContent: "center", whiteSpace: "nowrap", width: "auto" }}>
            {months || "—"}
          </div>
          <div style={sub}>Month</div>
        </div>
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