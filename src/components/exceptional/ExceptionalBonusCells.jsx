// PB / RB row cells for the Exceptional Detailed Screen, laid out like the
// reference prototype: Current = committed amount + instalment count with
// "Paid · Pending"; Proposed = Unpaid | Inst. | New PB | month (In Month / Qtr)
// [| Repay for RB]; Difference = "vs this FY" and the FY total.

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

const firstUnpaidMonth = (summary) =>
  [...(summary?.committedRecords || []), ...(summary?.annualRecords || [])].find(
    (record) =>
      !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) &&
      record.payment_month,
  )?.payment_month || "";

// `amount` / `installment` (optional) come from the employee's last closed cycle
// in Payroll_Data (pb_to_be_paid / rb_to_be_paid, pb_installment). When they are
// not given, the original Exceptional-records numbers are shown as before.
// Pending = agreed - paid. `amount` is the last closed cycle's pb/rb_to_be_paid
// (Payroll_Data); without it the Exceptional-records numbers are used.
// The previous-cycle panel ("Pending") and the Proposed panel ("Unpaid") both use this.
// Previous-cycle amount from Payroll_Data:
//   PB = pb_to_be_paid + performance_bonus, RB = rb_to_be_paid + retention_bonus.
// `last` is the employee's last closed cycle row (null when there is none).
export function payrollAmountOf(last, kind = "PB") {
  if (!last) return null;
  return kind === "RB"
    ? (Number(last.rbToBePaid) || 0) + (Number(last.retentionBonus) || 0)
    : (Number(last.pbToBePaid) || 0) + (Number(last.performanceBonus) || 0);
}

// Pending = amount - paid. With a Payroll_Data `amount` that is the whole rule
// (paid = uploaded payouts); without one the older Bonus_Details logic is kept.
// The previous-cycle panel ("Pending") and the Proposed panel ("Unpaid") both use this.
export function pendingOf(summary, amount = null) {
  const L = summary?.ledger || {};
  const paid = L.paid !== null && L.paid !== undefined ? L.paid : Number(summary?.paid) || 0;
  if (amount !== null && amount !== undefined) return Math.max(0, (Number(amount) || 0) - paid);
  // Bonus_Details.{pb|rb}_due_amount wins when present.
  if (L.due !== null && L.due !== undefined) return L.due;
  const agreed =
    L.committed !== null && L.committed !== undefined
      ? L.committed // pb/rb_committed_this_fy
      : (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  return Math.max(0, agreed - paid);
}

export function ExceptionalBonusCurrent({ kind = "PB", summary, amount = null, installment = null }) {
  // With a Payroll_Data amount: agreed = that amount, Pending = agreed - paid.
  // Inst. = Payroll_Data.pb_installment. Otherwise the Bonus_Details fallback.
  const L = summary?.ledger || {};
  const has = (v) => v !== null && v !== undefined;
  const fromPayroll = has(amount);
  const agreed = fromPayroll
    ? Number(amount) || 0
    : has(L.committed)
      ? L.committed
      : (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  const paid = has(L.paid) ? L.paid : Number(summary?.paid) || 0;
  const pending = pendingOf(summary, amount);
  const count =
    installment !== null && installment !== undefined && installment !== ""
      ? installment
      : has(L.installmentNo)
        ? L.installmentNo
        : countOf(summary);
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <Cell flex="1 1 0" note={"Paid " + inr(paid) + " · Pending " + inr(pending)}>
        <ReadBox>{inr(agreed)}</ReadBox>
      </Cell>
      {kind === "PB" ? (
        <Cell width={56} note="Inst.">
          <ReadBox center>{count || "—"}</ReadBox>
        </Cell>
      ) : (
        <Cell width={84} note="Month">
          <ReadBox center>{firstUnpaidMonth(summary) || "—"}</ReadBox>
        </Cell>
      )}
    </div>
  );
}

const FY_ORDER = FY_MONTHS;
const monthName = (month) => month + "-" + (["Jan", "Feb", "Mar"].includes(month) ? "27" : "26");
const shortMonth = (value) => FY_ORDER.find((m) => m.toLowerCase() === String(value || "").slice(0, 3).toLowerCase()) || "";

export function ExceptionalBonusProposed({
  kind,
  summary,
  newInput,
  months = [],
  newAmount = 0,
  prevAmount = null,
  prevSummary = null,
}) {
  // Same figure as the previous-cycle panel's "Pending" (Bonus_Details pb/rb_due_amount).
  const unpaid = pendingOf(prevSummary || summary, prevAmount);
  const unpaidMonth = firstUnpaidMonth(summary);
  const selected = months.map(shortMonth).filter(Boolean);
  const share = selected.length ? newAmount / selected.length : 0;
  // Month is shown, not edited: the months already set for this request, else the first unpaid month.
  const monthText = selected.length ? selected.map(monthName).join(", ") : unpaidMonth || "—";
  const monthCell = (
    <Cell width={84} note="Month">
      <ReadBox center>{monthText}</ReadBox>
    </Cell>
  );
  return (
    <div>
      <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
        {kind === "PB" ? (
          <>
            <Cell width={82} note="Unpaid">
              <ReadBox>{inr(unpaid)}</ReadBox>
            </Cell>
            {monthCell}
            <Cell flex="1 1 0" note={"New " + kind}>
              {newInput}
            </Cell>
          </>
        ) : (
          <Cell flex="1 1 0" note={"New " + kind}>
            {newInput}
          </Cell>
        )}
      </div>
      {selected.length && newAmount > 0 ? (
        <div style={{ ...sub, textAlign: "left", marginTop: 4 }}>
          New {kind} paid {selected.map((month) => monthName(month) + " " + inr(share)).join(" · ")}
        </div>
      ) : null}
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