import { useState } from "react";

// PB / RB row cells for the Exceptional Detailed Screen, laid out like the
// reference prototype: Current = committed amount + instalment count with
// "Paid · Pending"; Proposed = Unpaid | Inst. | New PB | month (In Month / Qtr)
// [| Repay for RB]; Difference = "vs this FY" and the FY total.

const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const QUARTER_END = ["Jun", "Sep", "Dec", "Mar"];
const REPAY_OPTIONS = [0, 6, 12, 18, 24];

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

export function ExceptionalBonusCurrent({ summary }) {
  const agreed = (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  const paid = Number(summary?.paid) || 0;
  const pending = Math.max(0, agreed - paid);
  const count = countOf(summary);
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <Cell flex="1 1 0" note={"Paid " + inr(paid) + " · Pending " + inr(pending)}>
        <ReadBox>{inr(agreed)}</ReadBox>
      </Cell>
      <Cell width={56} note="Inst.">
        <ReadBox center>{count || "—"}</ReadBox>
      </Cell>
    </div>
  );
}

export function ExceptionalBonusProposed({
  kind,
  summary,
  newInput,
  month,
  onMonth,
  repayMonths = 0,
  onRepay,
  canEdit = true,
  newAmount = 0,
}) {
  const [mode, setMode] = useState("m");
  const agreed = (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  const unpaid = Math.max(0, agreed - (Number(summary?.paid) || 0));
  const unpaidMonth = firstUnpaidMonth(summary);
  const months = mode === "q" ? QUARTER_END : FY_MONTHS;
  const choices = month && !months.includes(month) ? [month, ...months] : months;
  const select = {
    height: 30,
    width: "100%",
    borderRadius: 4,
    border: "1px solid " + LINE,
    background: canEdit ? "#fff" : "#E8EDF4",
    padding: "0 6px",
    fontSize: 12,
    color: INK,
  };
  const pill = (active) => ({
    border: "1px solid " + (active ? "#102a43" : "#aab6c5"),
    background: active ? "#102a43" : "#fff",
    color: active ? "#fff" : "#102a43",
    borderRadius: 999,
    padding: "0 8px",
    height: 17,
    fontSize: 10.5,
    fontWeight: 700,
    lineHeight: "15px",
    cursor: canEdit ? "pointer" : "default",
  });
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "flex-start" }}>
        <Cell width={100} note={"Unpaid" + (unpaidMonth ? " · " + unpaidMonth : "")}>
          <ReadBox>{inr(unpaid)}</ReadBox>
        </Cell>
        <Cell width={56} note="Inst.">
          <ReadBox center>{newAmount > 0 ? 1 : "—"}</ReadBox>
        </Cell>
        <Cell flex="1 1 96px" note={"New " + kind}>
          {newInput}
        </Cell>
        <div style={{ width: 118, minWidth: 0 }}>
          <select
            value={month || ""}
            disabled={!canEdit}
            onChange={(event) => onMonth(event.target.value)}
            aria-label={kind + " payment month"}
            style={select}
          >
            <option value="">Month</option>
            {choices.map((item) => (
              <option key={item} value={item}>{item}-{["Jan", "Feb", "Mar"].includes(item) ? "27" : "26"}</option>
            ))}
          </select>
          <div style={{ ...sub, display: "flex", justifyContent: "center", alignItems: "center", gap: 4 }}>
            {canEdit ? (
              <>
                In
                <button type="button" style={pill(mode === "m")} onClick={() => setMode("m")}>Month</button>
                <button type="button" style={pill(mode === "q")} onClick={() => setMode("q")}>Qtr</button>
              </>
            ) : (
              "Paid in"
            )}
          </div>
        </div>
        {kind === "RB" ? (
          <div style={{ width: 84, minWidth: 0 }}>
            <select
              value={Number(repayMonths) || 0}
              disabled={!canEdit}
              onChange={(event) => onRepay(Number(event.target.value))}
              aria-label="RB repayment period"
              title="Repay if the employee leaves within"
              style={select}
            >
              {REPAY_OPTIONS.map((value) => (
                <option key={value} value={value}>{value ? value + " mo" : "None"}</option>
              ))}
            </select>
            <div style={sub}>Repay</div>
          </div>
        ) : null}
      </div>
      {newAmount > 0 && month ? (
        <div style={{ ...sub, textAlign: "left", marginTop: 4 }}>
          New {kind} paid {month}-{["Jan", "Feb", "Mar"].includes(month) ? "27" : "26"} {inr(newAmount)}
        </div>
      ) : null}
    </div>
  );
}

export function ExceptionalBonusDiff({ summary }) {
  const delta = Number(summary?.delta) || 0;
  const agreed = (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  const total = agreed + delta;
  return (
    <div style={{ textAlign: "right", lineHeight: 1.25 }}>
      <div style={{ fontWeight: 800, color: delta > 0 ? "#15803D" : MUTED }}>
        {delta > 0 ? "+" + inr(delta) : "–"}
      </div>
      <div style={{ fontSize: 10.5, color: MUTED }}>vs this FY</div>
      <div style={{ fontSize: 10.5, color: MUTED }}>FY total</div>
      <div style={{ fontWeight: 800, color: INK }}>{inr(total)}</div>
    </div>
  );
}