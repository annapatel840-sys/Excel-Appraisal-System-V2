import { useEffect, useRef, useState } from "react";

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

// `amount` / `installment` (optional) come from the employee's last closed cycle
// in Payroll_Data (pb_to_be_paid / rb_to_be_paid, pb_installment). When they are
// not given, the original Exceptional-records numbers are shown as before.
// Pending = agreed - paid. `amount` is the last closed cycle's pb/rb_to_be_paid
// (Payroll_Data); without it the Exceptional-records numbers are used.
// The previous-cycle panel ("Pending") and the Proposed panel ("Unpaid") both use this.
// Single source of truth: Pending = committed amount - paid. `committed` already
// contains the annual amount, so annual is NOT added again.
const has = (v) => v !== null && v !== undefined;
export function agreedOf(summary, amount = null) {
  if (has(summary?.ledger?.committed)) return summary.ledger.committed;
  if (has(amount)) return Number(amount) || 0;
  return Number(summary?.committed) || 0;
}
export function paidOf(summary) {
  return has(summary?.ledger?.paid) ? summary.ledger.paid : Number(summary?.paid) || 0;
}
export function pendingOf(summary, amount = null) {
  return Math.max(0, agreedOf(summary, amount) - paidOf(summary));
}

export function ExceptionalBonusCurrent({ kind = "PB", summary, amount = null, installment = null }) {
  // Pending = amount - paid (same function the Proposed "Unpaid" box uses).
  const agreed = agreedOf(summary, amount);
  const paid = paidOf(summary);
  const pending = pendingOf(summary, amount);
  // Inst. = Payroll_Data.pb_installment of the previous cycle; Bonus_Details /
  // record count only when Payroll_Data has none.
  const L = summary?.ledger || {};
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
      ) : null}
    </div>
  );
}

const FY_ORDER = FY_MONTHS;
const monthName = (month) => month + "-" + (["Jan", "Feb", "Mar"].includes(month) ? "27" : "26");
const shortMonth = (value) => FY_ORDER.find((m) => m.toLowerCase() === String(value || "").slice(0, 3).toLowerCase()) || "";

function MonthPicker({ selected, canEdit, mode, setMode, open, setOpen, onChange }) {
  const rootRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open, setOpen]);
  const nowIndex = FY_ORDER.indexOf(new Date().toLocaleString("en-US", { month: "short" }));
  const label = selected.length ? selected.map(monthName).join(", ") : "Pick months";
  const toggle = (month) => {
    const next = selected.includes(month) ? selected.filter((m) => m !== month) : [...selected, month];
    onChange(next.sort((a, b) => FY_ORDER.indexOf(a) - FY_ORDER.indexOf(b)));
  };
  // "Paid every 3 months from the month you pick, within this FY."
  const quarterFrom = (start) => {
    const out = [];
    for (let i = FY_ORDER.indexOf(start); i < FY_ORDER.length; i += 3) out.push(FY_ORDER[i]);
    return out;
  };
  const sameList = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title="Tick the months the new amount is paid in"
        style={{
          height: 30, width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 8px", borderRadius: 4, border: "1px solid " + LINE, background: canEdit ? "#DDF1E5" : "#E8EDF4",
          fontSize: 12.5, color: INK, textAlign: "left", cursor: canEdit ? "pointer" : "default",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        <span style={{ fontSize: 9 }}>▾</span>
      </button>
      {open ? (
        <div
          role="group"
          aria-label="Months for the new amount"
          style={{
            position: "absolute", zIndex: 50, top: 34, left: 0, width: 250, background: "#fff", border: "1px solid #dce3ec",
            borderRadius: 8, boxShadow: "0 12px 30px rgba(15,23,42,.2)", padding: 8,
          }}
        >
          <div style={{ display: "flex", border: "1px solid #102a43", borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
            {[["m", "Months"], ["q", "Quarterly"]].map(([key, text]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                style={{ flex: 1, height: 26, fontSize: 12, fontWeight: 700, background: mode === key ? "#102a43" : "#fff", color: mode === key ? "#fff" : "#102a43" }}
              >{text}</button>
            ))}
          </div>
          {mode === "m" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "4px 6px" }}>
              {FY_ORDER.map((month) => {
                const past = FY_ORDER.indexOf(month) < nowIndex;
                return (
                  <label key={month} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: past ? "#b4bcc8" : INK, cursor: past ? "not-allowed" : "pointer" }}>
                    <input type="checkbox" disabled={past} checked={selected.includes(month)} onChange={() => toggle(month)} />
                    {monthName(month)}
                  </label>
                );
              })}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {FY_ORDER.slice(Math.max(0, nowIndex)).map((month) => {
                const list = quarterFrom(month);
                const on = sameList(selected, list);
                return (
                  <button
                    key={month}
                    type="button"
                    onClick={() => onChange(list)}
                    style={{
                      textAlign: "left", padding: "4px 8px", borderRadius: 4, fontSize: 12, fontWeight: 700,
                      border: "1px solid " + (on ? "#102a43" : "#cfd8e3"), background: on ? "#102a43" : "#fff", color: on ? "#fff" : "#102a43",
                    }}
                  >
                    From {monthName(month)}
                    <small style={{ display: "block", fontSize: 10.5, fontWeight: 400, opacity: 0.85 }}>{list.map(monthName).join(" · ")}</small>
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ fontSize: 10.5, color: MUTED, marginTop: 6 }}>
            {mode === "m" ? "Tick any months. The amount is split equally." : "Paid every 3 months from the month you pick, within this FY."}
          </div>
          <button type="button" onClick={() => setOpen(false)} style={{ marginTop: 6, height: 24, width: "100%", border: "1px solid #102a43", borderRadius: 4, fontSize: 11.5, fontWeight: 700, color: "#102a43", background: "#fff" }}>Done</button>
        </div>
      ) : null}
    </div>
  );
}

export function ExceptionalBonusProposed({
  kind,
  summary,
  newInput,
  months = [],
  onMonths,
  repayMonths = 0,
  onRepay,
  canEdit = true,
  newAmount = 0,
  prevAmount = null,
  prevInstallment = null,
  prevSummary = null,
}) {
  const [mode, setMode] = useState("m");
  const [open, setOpen] = useState(false);
  const agreed = (Number(summary?.committed) || 0) + (Number(summary?.annual) || 0);
  // Original: const unpaid = Math.max(0, agreed - (Number(summary?.paid) || 0));
  // Now: same figure as the previous-cycle panel's "Pending".
  const unpaid = pendingOf(prevSummary || summary, prevAmount); // = Bonus_Details pb/rb_due_amount
  const unpaidMonth = firstUnpaidMonth(summary);
  const selected = months.map(shortMonth).filter(Boolean);
  // Original: const instalments = selected.length || (newAmount > 0 ? 1 : 0);
  // Now: PB Inst. comes from the previous cycle's Inst. (pb_installment) when available.
  // Same source as the previous-cycle panel: Payroll_Data.pb_installment first.
  const prevInst = Number(prevInstallment ?? (prevSummary || summary)?.ledger?.installmentNo) || 0;
  const instalments = prevInst || selected.length || (newAmount > 0 ? 1 : 0);
  const share = selected.length ? newAmount / selected.length : 0;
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
  const repaySelect = {
    height: 30, width: "100%", borderRadius: 4, border: "1px solid " + LINE,
    background: canEdit ? "#fff" : "#E8EDF4", padding: "0 6px", fontSize: 12.5, color: INK,
  };
  return (
    <div>
      <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
        <Cell width={82} note={"Unpaid" + (unpaidMonth ? " · " + unpaidMonth : "")}>
          <ReadBox>{inr(unpaid)}</ReadBox>
        </Cell>
        {kind === "PB" ? (
          <Cell width={50} note="Inst.">
            <ReadBox center>{instalments || "—"}</ReadBox>
          </Cell>
        ) : null}
        <Cell flex="1 1 0" note={"New " + kind}>
          {newInput}
        </Cell>
        <div style={{ flex: kind === "RB" ? "1.4 1 0" : "1.6 1 0", minWidth: 0 }}>
          {canEdit ? (
            <MonthPicker selected={selected} canEdit={canEdit} mode={mode} setMode={setMode} open={open} setOpen={setOpen} onChange={onMonths} />
          ) : (
            <ReadBox>{selected.length ? selected.map(monthName).join(", ") : "—"}</ReadBox>
          )}
          <div style={{ ...sub, display: "flex", justifyContent: "flex-start", alignItems: "center", gap: 4 }}>
            {canEdit ? (
              <>
                In
                <button type="button" style={pill(mode === "m")} onClick={() => { setMode("m"); setOpen(true); }}>Month</button>
                <button type="button" style={pill(mode === "q")} onClick={() => { setMode("q"); setOpen(true); }}>Qtr</button>
              </>
            ) : (
              "Paid in"
            )}
          </div>
        </div>
        {kind === "RB" ? (
          <div style={{ width: 74, minWidth: 0 }}>
            <select
              value={Number(repayMonths) || 0}
              disabled={!canEdit}
              onChange={(event) => onRepay(Number(event.target.value))}
              aria-label="RB repayment period"
              title="Repay if the employee leaves within"
              style={repaySelect}
            >
              {REPAY_OPTIONS.map((value) => (
                <option key={value} value={value}>{value ? value + " mo" : "None"}</option>
              ))}
            </select>
            <div style={sub}>Repay</div>
          </div>
        ) : null}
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
  const agreed = Number(summary?.committed) || 0; // already includes annual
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