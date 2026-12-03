// Turns the real Appraisal Sheet rows into the "people" the Dashboard tab (Home mock) works with.
// Previous cycles come from each person's own history (the same read the Detailed Screen uses).
// A cycle with no history record for that person counts as 0 (hike, PB, RB, amounts), never blank.
import { COLUMNS, hikeAmount as calcHikeAmount } from "@/lib/appraisal-data";
import { calcHikePct, cycleKeyOf, hasAtRisk, isPromoted, num, pctOfBase, ratingOf, recordHikePct } from "@/lib/dashboard-overview";
import { toNum } from "@/lib/dashboard-analysis";

const text = (v) => String(v ?? "").trim();
const finite = (x) => x !== null && x !== undefined && Number.isFinite(x);
const findRecord = (hist, key) => (hist || []).find((h) => cycleKeyOf(h.cycleName) === key) || null;
const MAX_PREV = 3;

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
   ctx.excCycles        recent Exceptional cycles: { key }                                   */
export function toPfPeople(rows, ctx = {}) {
  const regs = (ctx.cycles || []).slice(0, MAX_PREV);
  return (rows || []).map((r) => {
    const base = num(r.currentAnnualBasePay);
    const hist = ctx.historyOf ? ctx.historyOf(r.empId) : null;
    const hk = calcHikePct(r);
    const pb = pctOfBase(r.allocatedPBAmount, base);
    const rb = pctOfBase(r.newRB, base);
    const tot = toNum(r.totalExperience) ?? 0;

    const recs = regs.map((c) => findRecord(hist, c.key));
    const prev = regs.map((c, k) => {
      const rec = recs[k];
      const older = recs[k + 1];
      const b = rec && num(rec.basePay) > 0 ? num(rec.basePay) : base; // base kept so ratios never divide by 0
      const h = rec ? recordHikePct(rec) : null;
      const ppb = rec && num(rec.basePay) > 0 ? (num(rec.performanceBonus) / num(rec.basePay)) * 100 : 0;
      const prb = rec && num(rec.basePay) > 0 ? (num(rec.retentionBonus) / num(rec.basePay)) * 100 : 0;
      const hh = finite(h) ? h : 0;
      return {
        base: b,
        hk: hh,
        ha: rec ? num(rec.hikeAmount) : 0,
        pb: ppb,
        rb: prb,
        tp: rec && num(rec.basePay) > 0 ? (num(rec.targetPB) / num(rec.basePay)) * 100 : 0,
        trh: hh + ppb + prb,
        promo: !!(rec && older && text(rec.designation) && text(older.designation) && text(rec.designation).toLowerCase() !== text(older.designation).toLowerCase()),
        tot: Math.max(0, tot - (k + 1)),
      };
    });

    const exc = hist
      ? (ctx.excCycles || []).reduce((s, c) => {
          const rec = findRecord(hist, c.key);
          const v = rec ? recordHikePct(rec) : null;
          return s + (finite(v) && v > 0 ? v : 0);
        }, 0)
      : 0;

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
    };
  });
}