// Turns the real Appraisal Sheet rows into the "people" the Dashboard tab (Home mock) works with.
// Previous cycles come from each person's own history (the same read the Detailed Screen uses).
// A cycle with no history record for that person counts as 0 (hike, PB, RB, amounts), never blank.
import { COLUMNS, hikeAmount as calcHikeAmount, totalRewardsHikeAmount } from "@/lib/appraisal-data";
import { bareCycleName, calcHikePct, cycleKeyOf, hasAtRisk, isPromoted, num, pctOfBase, ratingOf, recordHikePct } from "@/lib/dashboard-overview";
import { toNum } from "@/lib/dashboard-analysis";

const text = (v) => String(v ?? "").trim();
const finite = (x) => x !== null && x !== undefined && Number.isFinite(x);
const MAX_PREV = 3;

/* Which kind of cycle a history record / cycle key is ("annual", "exceptional", "mid-year", "new joiner"). */
const typeOfText = (t) => {
  const s = String(t || "").toLowerCase();
  if (/exceptional/.test(s)) return "exceptional";
  if (/mid[\s-]?year/.test(s)) return "mid-year";
  if (/new\s*joiner/.test(s)) return "new joiner";
  return "annual";
};
// The years a history record belongs to: every 4-digit year in its cycle name / year column, and for a
// fiscal span such as "2024-25" its closing year (the same rule the Appraisal Sheet history uses).
const yearsOfRecord = (h) => {
  const out = new Set();
  const txt = `${h?.cycleName ?? ""} ${h?.year ?? ""}`;
  for (const m of txt.matchAll(/((?:19|20)\d{2})\s*[-/\u2013]\s*(\d{2,4})/g)) {
    out.add(m[2].length === 2 ? `${m[1].slice(0, 2)}${m[2]}` : m[2]);
  }
  for (const m of txt.matchAll(/(?:19|20)\d{2}/g)) out.add(m[0]);
  return out;
};
const yearOfKey = (key) => (String(key || "").match(/(?:19|20)\d{2}/) || [""])[0];

/* One history record per cycle, in the order of `cycles`. A record is first matched on the cycle name exactly
   (location prefix ignored). A record whose name does not read like any listed cycle (for example one saved
   only with its year, "FY 2024-25") is then matched on year + kind of cycle, so real history is not shown as 0.
   A record is used for one cycle only, and the cycle being appraised now is never used. */
function matchRecords(hist, cycles, currentKey) {
  const list = (hist || []).filter((h) => !currentKey || cycleKeyOf(h.cycleName) !== currentKey);
  const found = cycles.map(() => null);
  const used = new Set();
  cycles.forEach((c, i) => {
    const rec = list.find((h) => !used.has(h) && cycleKeyOf(h.cycleName) === c.key);
    if (rec) {
      found[i] = rec;
      used.add(rec);
    }
  });
  const keys = new Set(cycles.map((c) => c.key));
  cycles.forEach((c, i) => {
    if (found[i]) return;
    const yr = yearOfKey(c.key);
    if (!yr) return;
    const ty = typeOfText(c.key);
    const rec = list.find(
      (h) =>
        !used.has(h) &&
        !keys.has(cycleKeyOf(h.cycleName)) &&
        typeOfText(`${h.cycleName} ${h.cycleType}`) === ty &&
        yearsOfRecord(h).has(yr),
    );
    if (rec) {
      found[i] = rec;
      used.add(rec);
    }
  });
  return found;
}

/* Last promotion, read from the person's whole history (every earlier cycle, not only the last 3).
   Walk back from the newest cycle to the first one whose designation differs from the designation now;
   the cycle right after it is where the current designation began, and that cycle's effective date
   (Payroll Master / cycle master) is the "Last promoted" date. When the differing cycle is the newest one
   in the history, the next cycle is the one being appraised now.
   Returns null while the history is not read yet; { st: "never" } when the designation never changed
   (shown as "Not yet promoted", 0 years); otherwise { st: "ok", date, cyc, years }.
   ctx.allCycles   every finished cycle: { key, name, when (effective date) }
   ctx.currentCycle  { key, name, when, year } of the cycle being appraised now  */
const normDesg = (v) => text(v).toLowerCase().replace(/\s+/g, " ");
const yearOfDate = (d) => (String(d || "").match(/^(\d{4})/) || [])[1] || "";

function lastPromotion(r, hist, ctx) {
  if (!hist) return null;
  const now = normDesg(r.designation);
  const cycleOf = new Map((ctx.allCycles || []).map((c) => [c.key, c]));
  const recs = hist
    .filter((h) => !ctx.currentKey || cycleKeyOf(h.cycleName) !== ctx.currentKey)
    .map((h, i) => {
      const c = cycleOf.get(cycleKeyOf(h.cycleName));
      const when = text(c?.when).slice(0, 10);
      const yrs = [...yearsOfRecord(h)].map(Number).filter(Boolean);
      const t = when ? new Date(`${when}T00:00:00`).getTime() : yrs.length ? new Date(Math.max(...yrs), 0, 1).getTime() : 0;
      return { h, when, t, i, desg: normDesg(h.designation) };
    })
    .filter((x) => x.desg && x.desg !== "—" && x.desg !== "-")
    // oldest first; the history comes newest first, so equal dates keep the older record first
    .sort((a, b) => a.t - b.t || b.i - a.i);
  if (!now || !recs.length) return { st: "never" };
  let k = recs.length - 1;
  while (k >= 0 && recs[k].desg === now) k -= 1;
  if (k < 0) return { st: "never" }; // the designation was always the same
  const next = recs[k + 1];
  const cur = ctx.currentCycle || {};
  const date = next ? next.when : text(cur.when).slice(0, 10);
  const cyc = next ? bareCycleName(next.h.cycleName) : text(cur.name);
  const fromYear = Number(yearOfDate(date) || yearOfKey(cyc)) || 0;
  const toYear = Number(cur.year) || new Date().getFullYear();
  return { st: "ok", date, cyc, years: fromYear ? Math.max(0, toYear - fromYear) : 0 };
}

function sheetValues(r) {
  const out = {};
  COLUMNS.forEach((c) => {
    try {
      out[c.label] = typeof c.fn === "function" ? c.fn(r) : r[c.key];
    } catch {
      out[c.label] = r[c.key];
    }
  });
  return out;
}

/* ctx.historyOf(empId) -> history records or null
   ctx.cycles           the last 3 finished cycles of any type, newest first: { key, name }
   ctx.excCycles        recent Exceptional cycles: { key }
   ctx.currentKey       key of the cycle being appraised now (its history record is never compared)  */
export function toPfPeople(rows, ctx = {}) {
  const regs = (ctx.cycles || []).slice(0, MAX_PREV);
  return (rows || []).map((r) => {
    const base = num(r.currentAnnualBasePay);
    const hist = ctx.historyOf ? ctx.historyOf(r.empId) : null;
    const hk = calcHikePct(r);
    const pb = pctOfBase(r.allocatedPBAmount, base);
    const rb = pctOfBase(r.newRB, base);
    const tot = toNum(r.totalExperience) ?? 0;

    const recs = matchRecords(hist, regs, ctx.currentKey);
    const prev = regs.map((c, k) => {
      const rec = recs[k];
      const older = recs[k + 1];
      const b = rec && num(rec.basePay) > 0 ? num(rec.basePay) : base; // base kept so ratios never divide by 0
      const h = rec ? recordHikePct(rec) : null;
      const ppb = rec && num(rec.basePay) > 0 ? (num(rec.performanceBonus) / num(rec.basePay)) * 100 : 0;
      const prb = rec && num(rec.basePay) > 0 ? (num(rec.retentionBonus) / num(rec.basePay)) * 100 : 0;
      const hh = finite(h) ? h : 0;
      return {
        // false when this person has no history record for that cycle: the screen shows a dash there
        // (the numbers below stay 0 so the flags that look at earlier cycles keep working).
        has: !!rec,
        base: b,
        hk: hh,
        ha: rec ? num(rec.hikeAmount) : 0,
        // The amounts exactly as the Appraisal Sheet's History panel holds them.
        pbA: rec ? num(rec.performanceBonus) : 0,
        rbA: rec ? num(rec.retentionBonus) : 0,
        jbA: rec ? num(rec.joiningBonus) : 0,
        ctc: rec && num(rec.newCTC) > 0 ? num(rec.newCTC) : null,
        nb: rec ? num(rec.newBasePay) || num(rec.basePay) + num(rec.hikeAmount) : null,
        pb: ppb,
        rb: prb,
        tp: rec && num(rec.basePay) > 0 ? (num(rec.targetPB) / num(rec.basePay)) * 100 : 0,
        trh: hh + ppb + prb,
        promo: !!(rec && older && text(rec.designation) && text(older.designation) && text(rec.designation).toLowerCase() !== text(older.designation).toLowerCase()),
        tot: Math.max(0, tot - (k + 1)),
      };
    });

    const excCycles = ctx.excCycles || [];
    const excRecs = hist ? matchRecords(hist, excCycles, ctx.currentKey) : [];
    const exc = excRecs.reduce((sum, rec) => {
      const v = rec ? recordHikePct(rec) : null;
      return sum + (finite(v) && v > 0 ? v : 0);
    }, 0);

    return {
      row: r,
      id: text(r.empId),
      name: text(r.name),
      desg: text(r.designation) || "Unassigned",
      cm: text(r.compManager) || "Unassigned",
      te: text(r.appraiserTechED) || "Unassigned",
      ap: text(r.appraiserTechED) || "Unassigned",
      base,
      mr: ratingOf(r),
      rr: toNum(r.rrPercent) ?? 0,
      gm: toNum(r.grossMargin) ?? 0,
      cr: toNum(r.clientRating) ?? 0,
      tot,
      yoe: tot,
      wex: toNum(r.wissenExperience) ?? 0,
      iv: toNum(r.interviewCount) ?? 0,
      hk,
      ha: calcHikeAmount(r),
      // "Total Rewards Hike Amount" exactly as the Appraisal Sheet column works it out.
      tra: totalRewardsHikeAmount(r),
      pb,
      rb,
      tp: pctOfBase(r.targetPBNextYear, base),
      // Target PB set last year (Appraisal Sheet column) and the PB allocated now, both as amounts.
      // Every Appraisal Sheet column by its label, worked out the way the sheet does it (the "Columns" menu reads these).
      x: sheetValues(r),
      tl: num(r.targetPBAllocatedForMay),
      pa: num(r.allocatedPBAmount),
      trh: hk + pb + rb,
      promo: isPromoted(r),
      risk: hasAtRisk(r),
      cc: text(r.costCenterClient),
      clm: text(r.clientManager),
      src: text(r.sourceOfHire),
      loc: text(r.location),
      cyc: 1 + recs.filter(Boolean).length,
      ex: { e26: exc, e25: 0 },
      prev,
      lp: lastPromotion(r, hist, ctx),
    };
  });
}