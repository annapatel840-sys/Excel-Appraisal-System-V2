// Pure data builders for the Exceptional Detailed Screen panel
// (ExceptionalSidePanel.jsx). Nothing here touches React, the network or
// storage: every function takes the figures the Detailed Screen already has
// (the open employee, PB / RB summaries from getExceptionalBonusSummary, the
// history records, the approval request) and returns plain objects.

import { isExceptionRecord } from "@/lib/history-exceptions";
import { cycleNameWithoutLocation } from "@/lib/cycle-name";

export const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

export const num = (v) => {
  const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const hasValue = (v) => v !== undefined && v !== null && v !== "";

/** Position of a month in the financial year (Apr = 0 ... Mar = 11); -1 when unknown. */
export const monthIdx = (value) => {
  const text = String(value ?? "").trim().slice(0, 3);
  if (!text) return -1;
  return FY_MONTHS.indexOf(text.charAt(0).toUpperCase() + text.slice(1).toLowerCase());
};
export const monthLabel = (value) => {
  const i = monthIdx(value);
  return i < 0 ? String(value || "").trim() : FY_MONTHS[i];
};
/** Financial-year position of today (Apr = 0). */
export const currentMonthIdx = (now = new Date()) => (now.getMonth() + 9) % 12;

export const splitEvenly = (total, count) => {
  const n = Math.max(1, Number(count) || 1);
  const cents = Math.round((Number(total) || 0) * 100);
  const base = Math.floor(cents / n);
  const rest = cents - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i === n - 1 ? rest : 0)) / 100);
};

const isPaidRecord = (r) =>
  ["paid", "completed", "settled"].includes(String(r?.payment_status || "").trim().toLowerCase()) || Boolean(r?.paid_date);
const paidOf = (r) => num(r?.paid_amount) || (isPaidRecord(r) ? num(r?.installment_amount) : 0);

/* ------------------------------------------------------------------
   This FY by month: PB or RB
   ------------------------------------------------------------------ */

/**
 * Rows of the "this FY by month" table for one bonus type.
 *   summary   getExceptionalBonusSummary(...) for PB or RB
 *   liveNew   the New PB / RB amount as typed on the screen
 *   fallbackMonth  month used when the new amount has no saved schedule yet
 */
export function buildFyRows(summary, { liveNew = 0, fallbackMonth = "", nowIdx = currentMonthIdx() } = {}) {
  const rows = [];
  const status = (amt, paid, month) => {
    if (amt > 0 && paid >= amt) return "paid";
    if (paid > 0) return "part";
    return monthIdx(month) > -1 && monthIdx(month) < nowIdx ? "over" : "due";
  };
  (summary?.annualRecords || []).forEach((r) => {
    // "Prior payroll" is a read-only stand-in made from the amount still due:
    // what was paid before is not part of this row.
    const fallback = /prior payroll/i.test(String(r.source || ""));
    const amt = fallback
      ? num(r.due_amount) || num(r.installment_amount)
      : num(r.installment_amount) || num(r.due_amount) || num(r.annual_amount);
    const paid = fallback ? 0 : paidOf(r);
    if (!amt && !paid) return;
    rows.push({ m: monthLabel(r.payment_month), src: "Annual", amt, paid, st: status(amt, paid, r.payment_month), n: "" });
  });
  (summary?.committedRecords || []).forEach((r) => {
    const amt = num(r.committed_amount) || num(r.installment_amount) || num(r.eligible_amount);
    const paid = paidOf(r);
    if (!amt) return;
    rows.push({ m: monthLabel(r.payment_month), src: "Committed", amt, paid, st: status(amt, paid, r.payment_month), n: "" });
  });
  const saved = summary?.requestRecords || [];
  const savedTotal = saved.reduce((s, r) => s + (num(r.installment_amount) || num(r.new_request_amount)), 0);
  const now = Math.round(num(liveNew) * 100) / 100;
  if (now > 0) {
    if (saved.length && Math.abs(savedTotal - now) < 0.5) {
      saved.forEach((r) =>
        rows.push({
          m: monthLabel(r.payment_month),
          src: "This request",
          amt: num(r.installment_amount) || num(r.new_request_amount),
          paid: 0,
          st: "new",
          n: "",
        }),
      );
    } else {
      // Typed but not saved yet, or the saved schedule is out of date:
      // spread it over the months already chosen, else the month shown in the grid.
      const months = saved.map((r) => monthLabel(r.payment_month)).filter(Boolean);
      const list = months.length ? months : [monthLabel(fallbackMonth)];
      splitEvenlyKeep(now, list.length).forEach((amt, i) =>
        rows.push({ m: list[i], src: "This request", amt, paid: 0, st: "new", n: "" }),
      );
    }
  }
  return rows.sort((a, b) => (monthIdx(a.m) < 0 ? 99 : monthIdx(a.m)) - (monthIdx(b.m) < 0 ? 99 : monthIdx(b.m)));
}
const splitEvenlyKeep = splitEvenly;

/** Totals shown above the table. Paid and pending come from the summary so that earlier payroll is counted. */
export function bonusTotals(summary, liveNew) {
  const committed = num(summary?.committed);
  const annual = num(summary?.annual);
  const ledger = summary?.ledger || {};
  const hasLedger = ledger.committed !== null && ledger.committed !== undefined;
  // Bonus_Details {pb|rb}_committed_this_fy / _paid_amount / _due_amount drive these totals.
  // (Original: pending = committed + annual - paid, which counted the annual amount twice.)
  const paid = hasLedger && ledger.paid !== null && ledger.paid !== undefined ? num(ledger.paid) : num(summary?.paid);
  const pending = hasLedger ? Math.max(0, num(summary?.due)) : Math.max(0, committed + annual - paid);
  const nw = Math.max(0, num(liveNew));
  return { paid, pending, nw, total: paid + pending + nw };
}

/* ------------------------------------------------------------------
   History helpers
   ------------------------------------------------------------------ */

/** "Annual 2025-26" -> "A25", "Exceptional 2026" -> "E26" (chart labels). */
export function cycleAbbr(record) {
  const name = cycleNameWithoutLocation(record?.cycleName) || String(record?.year || "");
  const kind = isExceptionRecord(record) ? "E" : /join/i.test(name) ? "J" : "A";
  const year = name.match(/(\d{4})(?:\s*[-/–]\s*\d{2,4})?/);
  if (year) return kind + year[1].slice(2);
  const short = name.match(/(\d{2})\s*$/);
  return short ? kind + short[1] : name.slice(0, 5);
}
export const cycleShort = (record) => cycleNameWithoutLocation(record?.cycleName) || String(record?.year || "—");

export const hikePctOfRecord = (r) => (num(r?.basePay) ? (num(r?.hikeAmount) / num(r?.basePay)) * 100 : 0);

export const isPromotionRecord = (r) => {
  const p = String(r?.promotion || "").trim();
  return Boolean(p) && p !== "—" && !/^(no|n|none|false)$/i.test(p);
};

/** The newest annual (non-exception) record and the exceptions that came after it. */
export function splitHistory(priorCycles) {
  const list = priorCycles || [];
  const lastAnnual = list.find((r) => !isExceptionRecord(r)) || null;
  const at = lastAnnual ? list.indexOf(lastAnnual) : list.length;
  const newerExceptions = list.slice(0, at).filter(isExceptionRecord);
  return { lastAnnual, newerExceptions };
}

/** Hike this year = last Annual hike + earlier Exceptional hikes + this request. */
export function buildHikeYear({ employee, priorCycles, hikeNow }) {
  const { lastAnnual, newerExceptions } = splitHistory(priorCycles);
  const annualHike = num(lastAnnual?.hikeAmount);
  const baseBeforeAnnual = num(lastAnnual?.basePay);
  const earlier = newerExceptions.reduce((s, r) => s + num(r.hikeAmount), 0);
  const currentBase =
    num(newerExceptions[0]?.newBasePay) || num(employee?.currentAnnualBasePay) || num(lastAnnual?.newBasePay);
  const now = num(hikeNow);
  const baseTwelveMonthsAgo = currentBase - earlier - annualHike;
  const total = annualHike + earlier + now;
  return {
    annualHike,
    annualPct: baseBeforeAnnual ? (annualHike / baseBeforeAnnual) * 100 : 0,
    earlier,
    now,
    nowPct: currentBase ? (now / currentBase) * 100 : 0,
    totalPct: baseTwelveMonthsAgo > 0 ? (total / baseTwelveMonthsAgo) * 100 : 0,
    currentBase,
    newBase: currentBase + now,
  };
}

/** Average hike % over the Annual cycles that gave a hike. */
export function averageAnnualHikePct(priorCycles) {
  const hiked = (priorCycles || []).filter((r) => !isExceptionRecord(r) && num(r.hikeAmount) > 0);
  return hiked.length ? hiked.reduce((s, r) => s + hikePctOfRecord(r), 0) / hiked.length : 0;
}

/** Bonus roll-up over the cycles shown. */
export function bonusHistorySummary(cycles) {
  const list = cycles || [];
  const pbGiven = list.filter((r) => num(r.performanceBonus) > 0).length;
  const rbTimes = list.filter((r) => num(r.retentionBonus) > 0).length;
  const total = list.reduce((s, r) => s + num(r.performanceBonus) + num(r.retentionBonus), 0);
  return { pbGiven, count: list.length, rbTimes, total };
}

/* ------------------------------------------------------------------
   Warnings and key facts
   ------------------------------------------------------------------ */

export const isNewJoiner = ({ summaryPB, summaryRB, employee, priorCycles }) => {
  const source = String(employee?.bonusSourceCycleName || employee?.bonus_source_cycle_name || "");
  if (/new[ _-]?joiner/i.test(source)) return true;
  const committed = num(summaryPB?.committed) + num(summaryRB?.committed);
  return committed > 0 && !(priorCycles || []).some((r) => !isExceptionRecord(r));
};

/**
 * Rule-based warnings (no judgement). `kinds` limits them to PB / RB.
 *   bonus: { PB: {summary, rows, totals}, RB: {...} }
 */
export function buildWarnings({ bonus, newJoiner, targetSet, tpnNow, pbPaid, money }) {
  const out = [];
  ["PB", "RB"].forEach((code) => {
    const b = bonus?.[code];
    if (!b) return;
    const { rows, totals, summary } = b;
    if (totals.pending > 0 && totals.nw > 0) {
      out.push({ c: code, t: `${code}: ${money(totals.pending)} still pending this FY · total after this request ${money(totals.total)}` });
    }
    const pendingMonths = new Set(rows.filter((r) => r.st !== "new" && r.amt - r.paid > 0).map((r) => r.m));
    rows
      .filter((r) => r.st === "new" && pendingMonths.has(r.m))
      .forEach((r) => {
        if (pendingMonths.delete(r.m)) out.push({ c: code, t: `${code} pending and new ${code} both in ${r.m}` });
      });
    if (newJoiner && num(summary?.committed) > 0 && totals.nw > 0) {
      out.push({
        c: code,
        t: `New joiner: ${code} ${money(summary.committed)} already promised in offer${summary.committedMonth ? `, due ${monthLabel(summary.committedMonth)}` : ""}`,
      });
    }
  });
  if (targetSet > 0 && num(tpnNow) > targetSet && num(pbPaid) < targetSet) {
    out.push({
      c: "tpn",
      t: `Target PB raised to ${money(tpnNow)} while this year’s target ${money(targetSet)} is not met (paid ${money(pbPaid)})`,
    });
  }
  return out;
}

/** Key facts: [tone, label, text]. tone: a = alert, b = committed, n = note. */
export function buildFacts({ bonus, newJoiner, joinedOn, targetSet, pbPaid, criteria, money }) {
  const out = [];
  if (newJoiner) out.push(["a", "New joiner", `Joined ${joinedOn || "–"}`]);
  ["PB", "RB"].forEach((code) => {
    const b = bonus?.[code];
    if (!b) return;
    const committed = num(b.summary?.committed);
    if (newJoiner && committed > 0) {
      const state = b.summary.committedStatus === "Paid" ? "paid" : "not paid";
      out.push(["b", `Committed ${code}`, `${money(committed)} promised in offer${b.summary.committedMonth ? ` · due ${monthLabel(b.summary.committedMonth)}` : ""} · ${state}`]);
    }
    if (b.totals.pending > 0) {
      const months = [...new Set(b.rows.filter((r) => r.st !== "new" && r.amt - r.paid > 0).map((r) => r.m).filter(Boolean))];
      out.push(["n", `${code} pending this FY`, `${money(b.totals.pending)}${months.length ? ` · ${months.join(", ")}` : ""}`]);
    }
  });
  if (targetSet > 0) {
    out.push(["n", "Target PB set", `${money(targetSet)} · paid ${money(pbPaid)} so far (${Math.round((num(pbPaid) / targetSet) * 100)}%)`]);
  }
  if (criteria) out.push(["n", "Target PB criteria", String(criteria)]);
  return out;
}

/* ------------------------------------------------------------------
   Focus kind: which field the user is on
   ------------------------------------------------------------------ */

// Label of a Detailed Screen row -> the kind the Insights tab follows.
export function kindOfRowLabel(label) {
  const t = String(label || "").toLowerCase();
  if (!t) return "none";
  if (t.startsWith("performance bonus")) return "now:PB";
  if (t.startsWith("retention bonus")) return "now:RB";
  if (t.startsWith("target pb for next year")) return "tpn";
  if (t.startsWith("designation")) return "ttl";
  if (t.startsWith("total ctc")) return "ctc";
  if (t.startsWith("base pay") || t.includes("hike")) return "hk";
  return "none";
}

// Order of the Insights sections for each kind (the section you are on first).
export const SECTION_ORDER = {
  none: ["bonus", "hike", "rewards", "yby"],
  hk: ["hike", "rewards", "bonus", "yby"],
  ctc: ["rewards", "hike", "bonus", "yby"],
  "now:PB": ["bonus", "hike", "rewards", "yby"],
  "now:RB": ["bonus", "hike", "rewards", "yby"],
  tpn: ["bonus", "hike", "rewards", "yby"],
  ttl: ["yby", "hike", "rewards", "bonus"],
};