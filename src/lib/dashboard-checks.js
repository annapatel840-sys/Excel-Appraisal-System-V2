// Pure logic for the "Dashboard2" tab: six review checks (Hike, Total bonus,
// Performance bonus, Promotion, Next-year target PB, No reward) plus custom
// cards. Nothing here fetches: it works on the rows the Appraisal store already
// loaded, and on each person's own history once the page has read it.
import { calcHikePct, cycleKeyOf, isPromoted, num, pctOfBase, ratingOf, recordHikePct } from "@/lib/dashboard-overview";
import { toNum } from "@/lib/dashboard-analysis";
import { COLUMNS } from "@/lib/appraisal-data";
import { FLAG_FIELDS } from "@/lib/dashboard-flags";

export const MING = 5; // groups smaller than this are not compared

/* ---------------- fixed lists ---------------- */

// "Against" parameters offered on the charts and used to pick peers.
export const CKDIMS = [
  ["mr", "Manager Rating"],
  ["exp", "Overall experience"],
  ["desg", "Designation"],
  ["cm", "Comp Manager"],
  ["te", "Tech ED"],
  ["rr", "RR %"],
  ["gm", "Gross margin"],
  ["wex", "Wissen experience"],
  ["cr", "Client rating"],
];
export const CKNUM = { exp: (p) => p.tot, wex: (p) => p.wex, cr: (p) => p.cr, rr: (p) => p.rr, gm: (p) => p.gm };
export const CKRANGES = [["exp", "Overall experience"], ["wex", "Wissen experience"], ["cr", "Client rating"], ["rr", "RR %"], ["gm", "Gross margin"]];
// Where each built-in numeric parameter comes from on the Appraisal Sheet.
export const CKPSRC = { exp: "Total Experience as on 1st Jan", wex: "Wissen Experience as on 1st Jan", cr: "Client Rating", rr: "RR%", gm: "Gross Margin" };
export const UNITS = [["years", "years"], ["percentage", "%"], ["score", "score"], ["amount", "amount"], ["count", "count"]];

// Guidelines a hike can be checked against.
export const CKGN = [
  ["org", "Organisation guideline", "Organisation"],
  ["ted", "Tech ED guideline (given by HR)", "Tech ED"],
  ["cm", "Comp Manager guideline (given by Tech ED)", "Comp Manager"],
  ["fixed", "A fixed %", "Fixed"],
];
export const CKROLES = [["hr", "HR"], ["teched", "Tech ED"], ["compmanager", "Comp Manager"]];

// Fields a custom hike rule can look at.
export const CKRF = [
  ["mr", "Manager Rating"],
  ["tot", "Overall experience (yrs)"],
  ["wex", "Wissen experience (yrs)"],
  ["rr", "RR %"],
  ["gm", "Gross margin"],
  ["cr", "Client rating"],
];

// Fields a custom card can count on.
export const CKCF = [
  ["hk", "Hike %", (p) => p.hk],
  ["pb", "PB %", (p) => p.pb],
  ["rb", "RB %", (p) => p.rb],
  ["rw", "Total reward % (hike + PB + RB)", (p) => p.hk + p.pb + p.rb],
  ["mr", "Manager Rating", (p) => p.mr],
  ["tot", "Experience (yrs)", (p) => p.tot],
  ["rr", "RR %", (p) => p.rr],
  ["gm", "Gross margin %", (p) => p.gm],
  ["tp", "Target PB %", (p) => p.tp],
];
export const CKOP = [
  [">=", "is at least"],
  [">", "is more than"],
  ["<=", "is at most"],
  ["<", "is less than"],
  ["=", "equals"],
];

/* ---------------- parameters (the "Against" groups, ranges and rule fields) ---------------- */

// A parameter HR added from the Appraisal Sheet is { k, src (sheet field key), name, unit }.
const BUILTIN_SRC = new Set(["tot", "wex", "cr", "rr", "gm", "mr"]);
export const paramCands = (cfg) => {
  const used = new Set((cfg.pr || []).map((q) => q.src));
  return FLAG_FIELDS.filter((f) => f[3] === "n" && !BUILTIN_SRC.has(f[0]) && !used.has(f[0])).map((f) => ({ src: f[0], name: f[1] }));
};
export const paramGuess = (n) =>
  /%/.test(n) ? "percentage" : /experience/i.test(n) ? "years" : /rating/i.test(n) ? "score" : /pay|salary|ctc|amount|bonus|pb|rb|target|total/i.test(n) ? "amount" : "count";
export const dimsOf = (cfg) => [...CKDIMS, ...(cfg.pr || []).map((q) => [q.k, q.name])];
export const rfOf = (cfg) => [...CKRF, ...(cfg.pr || []).map((q) => [q.k, `${q.name} (${cfg.pu[q.k] || q.unit})`])];
// The number a person has for a numeric parameter (built in or added), or null.
export const numGet = (cfg, k) => {
  if (CKNUM[k]) return CKNUM[k];
  const q = (cfg.pr || []).find((x) => x.k === k);
  const f = q && FLAG_FIELDS.find((x) => x[0] === q.src);
  return f ? (p) => { const v = f[2](p.row); return typeof v === "number" && Number.isFinite(v) ? v : 0; } : null;
};
// The value a rule's "When <field>" looks at.
export const fieldVal = (cfg, p, f) => {
  const g = numGet(cfg, f);
  return g ? g(p) : p[f];
};
// Joiners for extra conditions on a single-number rule. Read left to right, no precedence:
// ((A and B) or C) and not D.
export const CKJOIN = [["and", "AND"], ["or", "OR"], ["andnot", "AND NOT"], ["ornot", "OR NOT"]];
const ckCmp = (a, o, v) => (o === ">=" ? a >= v : o === ">" ? a > v : o === "<=" ? a <= v : o === "<" ? a < v : a === v);
// True when a person meets a rule's "When ..." part: the first condition, then each extra one (r.cj).
// A value that is missing counts as not met. With no extra conditions this is the old single check.
// A person with no rating has no value for Manager Rating, so they never meet a rating condition.
const ckVal = (cfg, p, f) => (f === "mr" && !p.mr ? undefined : fieldVal(cfg, p, f));
export const ckWhen = (cfg, p, r) => {
  const a = ckVal(cfg, p, r.f);
  let res = a !== undefined && a !== null && ckCmp(a, r.o, +r.v);
  (r.cj || []).forEach((q) => {
    const b = ckVal(cfg, p, q.f);
    const c = b !== undefined && b !== null && ckCmp(b, q.o, +q.v);
    res = q.j === "or" ? res || c : q.j === "andnot" ? res && !c : q.j === "ornot" ? res || !c : res && c;
  });
  return res;
};
export const ckPu = (cfg, k) => (cfg.pu && cfg.pu[k]) || (k === "exp" || k === "wex" ? "years" : k === "cr" ? "score" : k === "rr" || k === "gm" ? "percentage" : "count");
export const paramUsed = (cfg, k) => {
  let u = false;
  const chk = (r) => { if (r && (r.by === k || r.f === k || (r.cj || []).some((q) => q.f === k))) u = true; };
  cfg.hk.rules.forEach(chk);
  Object.keys(cfg.cr || {}).forEach((c) => cfg.cr[c].forEach(chk));
  chk(cfg.rw);
  Object.keys(cfg.xc || {}).forEach((c) => (cfg.xc[c] || []).forEach((x) => { if (x.a === k) u = true; }));
  Object.keys(cfg.cv || {}).forEach((c) => { if (cfg.cv[c] && cfg.cv[c].a === k) u = true; });
  return u;
};

// What each chart can show.
export const CKMS = {
  hk: ["Hike %", (p) => p.hk],
  pbrb: ["PB + RB % of base", (p) => p.pb + p.rb],
  pb: ["PB % of base", (p) => p.pb],
  rb: ["RB % of base", (p) => p.rb],
  pbt: ["PB as % of last year's target", (p) => (p.lastTp > 0 ? (p.pb / p.lastTp) * 100 : null)],
  pr: ["Promoted %", (p) => (p.promo ? 100 : 0)],
  nx: ["PB as % of next-year target", (p) => (p.tp > 0 ? (p.pb / p.tp) * 100 : null)],
  tr: ["Total reward % (hike + PB + RB)", (p) => p.hk + p.pb + p.rb],
};
export const CKMO = { hike: ["hk"], promo: ["pr"], next: ["nx"], none: ["tr"] };

// Metrics a custom rule on a card can look at, and which ones each card offers.
export const CKMSR = { hk: "Hike %", pb: "PB %", rb: "RB %", pbrb: "PB + RB %", rw: "Total reward %" };
export const CKMSA = { hike: ["hk"], bonus: ["pb", "rb", "pbrb"], promo: ["hk", "rw"], next: ["pb"], none: ["rw"] };
export const ckMv = (ms, p) => (ms === "rw" ? p.hk + p.pb + p.rb : ms === "pb" ? p.pb : ms === "rb" ? p.rb : ms === "pbrb" ? p.pb + p.rb : p.hk);

// The Bonus card's flags (token -> default name). HR can rename them in Settings.
export const BONUS_FLAGS = { mb: "Multiple bonuses", hi: "PB above target", lo: "PB below target" };
export const flagName = (cfg, card, id, dflt) => (cfg.fn && cfg.fn[`${card}:${id}`]) || dflt;

// Columns of the Appraisal Sheet that can be added to a list (the gear > Columns pop-up).
// [key, label, getter, kind]; kind "n" number, "t" text.
export const SHEET_COLS = FLAG_FIELDS.slice(0, COLUMNS.length).map(([k, l, f, t]) => ({ k: `x:${k}`, field: COLUMNS[FLAG_FIELDS.findIndex((x) => x[0] === k)]?.key, l, f, t }));
// Columns that have a value in an earlier cycle (read from the history), for "Compare with previous cycles".
export const PREV_COLS = { "Hike %": "hk", "PB for This Year": "pb", "RB for This Year": "rb", "Total Bonus PB and RB": "tb", "PB to be paid this FY": "pb", "RB to be paid this FY": "rb" };
export const prevColValue = (label, p, k) => {
  const t = PREV_COLS[label];
  if (!t) return null;
  if (t === "hk") { const q = p.prev && p.prev[k]; return q ? q.hk : undefined; }
  const a = p.prevAmt && p.prevAmt[k];
  if (!a) return undefined;
  return t === "pb" ? a.pb : t === "rb" ? a.rb : a.pb + a.rb;
};

export const DEFAULT_CARDS = [
  ["hike", "Hike"],
  ["bonus", "Bonus"],
  ["promo", "Promotion"],
  ["next", "Next-year target PB"],
  ["none", "No reward"],
];

// Names of the hike flags that a card can count.
export const HIKE_FLAGS = [
  ["above", "Above guideline"],
  ["below", "Below guideline"],
  ["promo", "Promoted, no hike"],
  ["past", "Hike above own past"],
  ["rule", "Custom rules"],
];
export const FLAG_NAME_FIELDS = [
  ["above", "When above the guideline"],
  ["below", "When below the guideline"],
  ["promo", "Promoted, no hike"],
  ["past", "Hike above own past"],
];

/* ---------------- settings ---------------- */

export const defaultConfig = () => ({
  hk: {
    gl: {
      hr: { org: 1, ted: 0, cm: 0, fixed: 0 },
      teched: { org: 0, ted: 1, cm: 1, fixed: 0 },
      compmanager: { org: 0, ted: 0, cm: 1, fixed: 0 },
    },
    org: "",
    ted: "",
    cm: "",
    tedO: {},
    cmO: {},
    fixed: 6,
    gdOn: 1,
    gdN: 3,
    rules: [],
    lbl: {
      above: "Above {g}",
      below: "Below {g}",
      promo: "Promoted, no hike",
      past: "Hike above own past",
    },
    pnOn: 1,
    paOn: 1,
    past: "", // key of the earlier cycle to compare with ("" = not checked)
    pastN: 8,
    pnN: 1,
  },
  cards: DEFAULT_CARDS.map(([id, title]) => ({ id, title })),
  hi: 120,
  lo: 80,
  hiRat: 4,
  loRat: 3,
  promoRat: 3,
  promoYrs: 1,
  entry: null, // null = designations starting with "Associate"; otherwise { designation: 1 }
  minGap: 12,
  promoAll: 1,
  noRew: 0.5,
  types: { pb: 1, rb: 1, ex: 0 },
  cr: {}, // custom rules per card: { card: [rule] }
  fn: {}, // flag names HR changed: { "card:flag": "name" }
  cmp: 0, // every list: compare with previous cycles
  cmpN: 1, // ...how many (1 to 3)
  xhide: {}, // base columns hidden per card: { card: [column keys] }
  xcol: {}, // extra Appraisal Sheet columns per card: { card: { "x:key": 1 } }
  red: 1,
  on: { hike: 1, bonus: 1, promo: 1, next: 1, none: 1 },
  cc: {
    hike: { m: "n", f: { above: 1, below: 1, rule: 1, promo: 1, past: 1 } },
    bonus: { m: "n", f: { mb: 1, hi: 1, lo: 1, rule: 1 } },
    promo: { m: "n" },
    next: { m: "n" },
    none: { m: "n" },
  },
  cv: {
    hike: { m: "hk", a: "exp" },
    bonus: { m: "pbrb", a: "mr" },
    promo: { m: "pr", a: "mr" },
    next: { m: "nx", a: "mr" },
    none: { m: "tr", a: "exp" },
  },
  cuts: { exp: [2, 5, 10], wex: [2, 5, 10], cr: [3, 4, 4.5], rr: [70, 85, 100], gm: [25, 35, 45] },
  ag: { mr: 1, exp: 1, desg: 1, cm: 1, te: 1, rr: 1, gm: 1, wex: 1, cr: 1 },
  pu: {}, // unit chosen for a parameter: { key: "years" | "percentage" | ... }
  pr: [], // parameters added from the Appraisal Sheet
  rwOn: 1, // "Total rewards hike outside range" flag on No reward
  rw: { t: "r", ms: "rw", by: "mr", m: "range", d: "both", tl: 0, rg: {} },
  custom: [],
  cn: 0,
  xc: {},
  hv: "bars",
});

const KEY = "comp_home_checks_v1";
const keyFor = (loc) => `${KEY}:${String(loc || "All").toLowerCase()}`;

const merge = (base, saved) => {
  if (Array.isArray(base)) return Array.isArray(saved) ? saved : base;
  if (base && typeof base === "object") {
    const out = { ...base };
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      Object.keys(saved).forEach((k) => {
        out[k] = k in base && base[k] && typeof base[k] === "object" && !Array.isArray(base[k]) ? merge(base[k], saved[k]) : saved[k];
      });
    }
    return out;
  }
  return saved === undefined ? base : saved;
};

// Saved settings, per location, in this browser (same as the other Dashboard setups).
export const loadChecksConfig = (loc) => {
  const base = defaultConfig();
  try {
    const j = JSON.parse(window.localStorage.getItem(keyFor(loc)) || "null");
    if (j && typeof j === "object") {
      const c = merge(base, j);
      // Earlier versions had a separate Performance bonus card: its flags now live on Bonus.
      c.cards = c.cards.filter((d) => d.id !== "pb").map((d) => (d.id === "bonus" && d.title === "Total bonus" ? { ...d, title: "Bonus" } : d));
      return c;
    }
  } catch {
    /* storage is optional */
  }
  return base;
};
export const saveChecksConfig = (loc, cfg) => {
  try {
    window.localStorage.setItem(keyFor(loc), JSON.stringify(cfg));
  } catch {
    /* storage is optional */
  }
};

// Set cfg.a.b.c = v without touching the old object.
export const setIn = (obj, path, v) => {
  const a = String(path).split(".");
  const walk = (o, i) => {
    const copy = Array.isArray(o) ? o.slice() : { ...(o || {}) };
    copy[a[i]] = i === a.length - 1 ? v : walk(copy[a[i]], i + 1);
    return copy;
  };
  return walk(obj, 0);
};
export const getIn = (obj, path) => String(path).split(".").reduce((o, k) => (o == null ? o : o[k]), obj);

export const entryOn = (cfg, desg) => (cfg.entry ? !!cfg.entry[desg] : /^associate\b/i.test(String(desg || "")));

/* ---------------- small maths ---------------- */

export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const finite = (x) => x !== null && x !== undefined && Number.isFinite(x);

export const monthsBetween = (iso, ref) => {
  const d = new Date(`${String(iso || "").slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const r = ref instanceof Date ? ref : new Date();
  return Math.max(0, (r.getFullYear() - d.getFullYear()) * 12 + (r.getMonth() - d.getMonth()));
};

/* ---------------- one person ---------------- */

const text = (v) => String(v ?? "").trim();
const base = (r) => num(r.currentAnnualBasePay);

const findRecord = (hist, key) => (hist || []).find((h) => cycleKeyOf(h.cycleName) === key) || null;
const sameDesg = (a, b) => text(a).toLowerCase() === text(b).toLowerCase();
const okDesg = (d) => text(d) !== "" && text(d) !== "—";

/* Turn the sheet rows into the people the checks look at.
   ctx.historyOf(empId) -> history records (or null while not read yet)
   ctx.regCycles        earlier regular cycles, newest first: { key, name, when }
   ctx.excCycles        recent Exceptional cycles: { key }
   ctx.cmPct            Map(comp manager -> budget % of base pay)
   ctx.currentKey       key of the current appraisal cycle (cycleKeyOf)                    */
export const buildPeople = (rows, ctx) =>
  rows.map((r) => {
    const b = base(r);
    const hist = ctx.historyOf ? ctx.historyOf(r.empId) : null;
    const p = {
      row: r,
      id: text(r.empId),
      name: text(r.name),
      desg: text(r.designation) || "Unassigned",
      cm: text(r.compManager) || "Unassigned",
      te: text(r.appraiserTechED) || "Unassigned",
      mr: ratingOf(r),
      tot: toNum(r.totalExperience) ?? 0,
      rr: toNum(r.rrPercent) ?? 0,
      gm: toNum(r.grossMargin) ?? 0,
      cr: toNum(r.clientRating) ?? 0,
      wex: toNum(r.wissenExperience) ?? 0,
      promo: isPromoted(r),
      hk: calcHikePct(r),
      pb: pctOfBase(r.allocatedPBAmount, b),
      rb: pctOfBase(r.newRB, b),
      tp: pctOfBase(r.targetPBNextYear, b), // target PB agreed now, for next year
      lastTp: pctOfBase(r.targetPBAllocatedForMay, b), // target PB agreed last year
      histOk: !!hist,
      prev: [],
      prevAmt: [],
      prevMap: {},
      ex: 0,
    };
    p.yoe = p.tot;
    p.bp = ctx.cmPct ? ctx.cmPct.get(p.cm) ?? null : null;
    // Past hike %: the hike in the person's OWN last appraisal cycle (the Appraisal Sheet's
    // "Prev. Appraisal Cycle"). Same as the current cycle = a new joiner, so 0. null = not known.
    p.lastHk = null;
    const prevKey = cycleKeyOf(text(r.prevAppraisalCycle));
    if (prevKey) {
      if (ctx.currentKey && prevKey === ctx.currentKey) p.lastHk = 0;
      else if (hist) {
        const rec = findRecord(hist, prevKey);
        const v = rec ? recordHikePct(rec) : null;
        if (rec) p.lastHk = finite(v) ? v : 0;
      }
    }
    if (hist) {
      // The person's regular cycles, newest first, to read designation changes.
      const recs = (ctx.regCycles || []).map((c) => findRecord(hist, c.key));
      p.prev = recs.map((rec, k) => {
        if (!rec) return null;
        const older = recs[k + 1];
        const pb = rec.basePay > 0 ? (rec.performanceBonus / rec.basePay) * 100 : 0;
        const rb = rec.basePay > 0 ? (rec.retentionBonus / rec.basePay) * 100 : 0;
        const hk = recordHikePct(rec);
        return {
          hk: hk ?? 0,
          pb,
          rb,
          tp: rec.basePay > 0 ? (rec.targetPB / rec.basePay) * 100 : 0,
          promo: !!(older && okDesg(rec.designation) && okDesg(older.designation) && !sameDesg(rec.designation, older.designation)),
        };
      });
      p.prevAmt = recs.map((rec) => (rec ? { pb: num(rec.performanceBonus), rb: num(rec.retentionBonus) } : null));
      (ctx.regCycles || []).forEach((c, k) => {
        if (p.prev[k]) p.prevMap[c.key] = p.prev[k];
      });
      p.ex = (ctx.excCycles || []).reduce((s, c) => {
        const rec = findRecord(hist, c.key);
        const v = rec ? recordHikePct(rec) : null;
        return s + (finite(v) && v > 0 ? v : 0);
      }, 0);
    }
    return p;
  });

/* ---------------- groups ("Against") ---------------- */

export const ckBands = (cfg, k) => {
  const c = cfg.cuts[k];
  const un = ckPu(cfg, k);
  const yr = un === "years";
  const pc = un === "percentage";
  const u = yr ? " yrs" : pc ? "%" : "";
  const o = [`Under ${c[0]}${u}`];
  for (let i = 0; i < c.length - 1; i += 1) o.push(`${c[i]} to ${c[i + 1]}${u}`);
  o.push(`${c[c.length - 1]}${yr ? "+ yrs" : pc ? "% and more" : " and above"}`);
  return o;
};

export const ckDv = (cfg, p, k) => {
  if (k === "all") return "Everyone";
  const g = numGet(cfg, k);
  if (g && cfg.cuts[k]) {
    const v = g(p);
    const c = cfg.cuts[k];
    let i = 0;
    while (i < c.length && v >= c[i]) i += 1;
    return ckBands(cfg, k)[i];
  }
  return k === "mr" ? (p.mr ? `Rating ${p.mr}` : "Not rated") : k === "desg" ? p.desg : k === "cm" ? p.cm : p.te;
};

export const ckOrder = (cfg, k, S) => {
  if (k === "all") return ["Everyone"];
  if (numGet(cfg, k) && cfg.cuts[k]) return ckBands(cfg, k);
  const s = new Set();
  S.forEach((p) => s.add(ckDv(cfg, p, k)));
  return Array.from(s).sort((a, b) => (a === "Not rated") - (b === "Not rated") || a.localeCompare(b, undefined, { numeric: true }));
};

/* ---------------- ranges ("a range for each group") ----------------
   A range rule is { t: "r", by, ms, d, tl, rg: { "<group label>": [min, max] }, n }.
   by = the parameter the ranges are set for ("all" = one range for everyone), ms = the metric
   that must stay inside its range, d = which side is flagged, tl = points allowed outside.
   A rating left blank falls back to the Dashboard guidance range for the role. */

const okRange = (a) => Array.isArray(a) && finite(a[0]) && finite(a[1]) && a[0] <= a[1];
export const ckRsFmt = (r) => (r[0] === r[1] ? `${r[0]}%` : `${r[0]}–${r[1]}%`);
export const ckRsOf = (cfg, st, p, guide) => {
  const lab = ckDv(cfg, p, st.by);
  const a = st.rg && st.rg[lab];
  if (okRange(a)) return { lab, r: a };
  if (st.by === "mr" && (!st.ms || st.ms === "hk") && guide) {
    const g = guide[p.mr];
    if (okRange(g)) return { lab, r: g };
  }
  return { lab, r: null };
};
export const ckMvOf = (st, p) => ckMv(st.ms || "hk", p);
// "lo" / "hi" when the person's value is outside the range of their group, else null.
export const ckRsOut = (cfg, st, p, guide) => {
  const o = ckRsOf(cfg, st, p, guide);
  if (!o.r) return null;
  const tl = +st.tl || 0;
  const mv = ckMvOf(st, p);
  if (st.d !== "hi" && mv < o.r[0] - tl) return "lo";
  if (st.d !== "lo" && mv > o.r[1] + tl) return "hi";
  return null;
};
export const ckGap = (st, p, o, q) => (o === "lo" ? q.r[0] - ckMvOf(st, p) : ckMvOf(st, p) - q.r[1]);
// Set one cell of a range table: j 0 = min, 1 = max, 2 = a single number.
export const ckRgPut = (rg, lab, j, raw) => {
  const v = parseFloat(raw);
  const cur = (rg && rg[lab]) || [null, null];
  let n;
  if (j === 2) n = Number.isFinite(v) ? [v, v] : [null, null];
  else { n = cur.slice(); n[j] = Number.isFinite(v) ? v : null; }
  const out = { ...(rg || {}) };
  if (!Number.isFinite(n[0]) && !Number.isFinite(n[1])) delete out[lab];
  else out[lab] = n;
  return out;
};

/* ---------------- Hike check ---------------- */

export const guideLabel = (cfg, key, name) => (cfg.hk.lbl[key] || key).replace("{g}", name);

// Default guideline = the budget % applied (per Comp Manager); HR can type a value over it.
export const budgetDefaults = (people) => {
  const org = mean(people.map((p) => p.bp).filter(finite));
  const te = {};
  const by = {};
  people.forEach((p) => {
    if (finite(p.bp)) (by[p.te] = by[p.te] || []).push(p.bp);
  });
  Object.keys(by).forEach((k) => {
    te[k] = mean(by[k]);
  });
  return { org: Object.keys(by).length ? org : null, te };
};

// The earlier cycles picked for "Hike above own past" (up to 3), as keys.
export const pastKeys = (H) => String(H.past || "").split(",").filter(Boolean);

export const ckHike = (cfg, S, roleId, defaults, guide) => {
  const H = cfg.hk;
  const sel = CKGN.filter((g) => (H.gl[roleId] || {})[g[0]]);
  const ov = (x, b) => (x !== undefined && x !== "" && x !== null ? +x : b);
  const out = [];
  S.forEach((p) => {
    const gs = sel.map((g) => {
      const v =
        g[0] === "org"
          ? ov(H.org, defaults.org)
          : g[0] === "ted"
            ? ov(H.tedO[p.te], ov(H.ted, defaults.te[p.te] ?? null))
            : g[0] === "cm"
              ? ov(H.cmO[p.cm], ov(H.cm, p.bp))
              : H.fixed;
      return { k: g[0], n: g[2], v: finite(v) ? v : null, gap: finite(v) ? p.hk - v : null };
    });
    const tg = [];
    const tk = [];
    let key = 0;
    gs.forEach((g) => {
      if (g.gap === null) return;
      const kk = g.gap > 0 ? "above" : "below";
      // Every flag below is only added when its Settings switch is on, so this one list
      // is what the card total, the small flag cards and the table all read.
      if (H.gdOn && flagOn(cfg, "hike", kk) && Math.abs(g.gap) > H.gdN) {
        tg.push(guideLabel(cfg, kk, g.n));
        tk.push(kk);
      }
      key = Math.max(key, Math.abs(g.gap));
    });
    if (H.pnOn && flagOn(cfg, "hike", "promo") && H.pnN !== "" && p.promo && p.hk <= +H.pnN) {
      tg.push(guideLabel(cfg, "promo", ""));
      tk.push("promo");
    }
    // Own past: the hike of the cycle(s) picked (the average when more than one).
    const pvs = pastKeys(H).map((k) => p.prevMap[k]).filter((v) => v && v.hk !== undefined);
    const pv = pvs.length ? { hk: mean(pvs.map((v) => v.hk)) } : null;
    if (H.paOn && flagOn(cfg, "hike", "past") && pv && p.hk - pv.hk > +H.pastN) {
      tg.push(guideLabel(cfg, "past", ""));
      tk.push("past");
      key = Math.max(key, p.hk - pv.hk);
    }
    (flagOn(cfg, "hike", "rule") ? H.rules : []).forEach((r, i) => {
      const nm = r.n && r.n.trim() ? r.n.trim() : `Rule ${i + 1}`;
      if (r.t === "r") {
        const o2 = ckRsOut(cfg, r, p, guide);
        if (o2) {
          tg.push(nm);
          tk.push("rule");
          key = Math.max(key, ckGap(r, p, o2, ckRsOf(cfg, r, p, guide)));
        }
        return;
      }
      const c = ckWhen(cfg, p, r);
      const d = r.hk === "guide" ? gs.some((g) => g.gap !== null && (r.h === "<" ? g.gap < 0 : g.gap > 0)) : r.h === "<" ? p.hk < r.hv : p.hk > r.hv;
      if (c && d) {
        tg.push(nm);
        tk.push("rule");
      }
    });
    if (!tg.length) return;
    out.push({
      p,
      hike: true,
      gs,
      tags: tg,
      tk,
      bad: null,
      key,
      past: p.lastHk,
    });
  });
  return out.sort((a, b) => b.key - a.key);
};

/* ---------------- custom cards ---------------- */

const ckCf1 = (k) => CKCF.find((x) => x[0] === k) || CKCF[0];
export const ckCMatch = (c, p) =>
  c.conds.every((q) => {
    const v = ckCf1(q.f)[2](p);
    const n = +q.v;
    return q.o === ">=" ? v >= n : q.o === ">" ? v > n : q.o === "<=" ? v <= n : q.o === "<" ? v < n : Math.abs(v - n) < 1e-9;
  });
const ckCWhy = (c, p) =>
  c.conds
    .map((q) => {
      const f = ckCf1(q.f);
      const v = f[2](p);
      return `${f[1].split(" (")[0]} ${q.f === "mr" ? v : v.toFixed(1)}`;
    })
    .join(" · ");

/* ---------------- all checks ---------------- */

const f1 = (v) => v.toFixed(1);

// ctx: { roleId, defaults, guide (Dashboard hike guidance per rating), lastPromo(p) -> {date, cyc, mo} | null }
const flagOn = (cfg, card, id) => ((cfg.cc[card] || {}).f || {})[id] !== 0;
const sideWord = (o) => (o === "lo" ? "below" : "above");
const onePerPerson = (list) => {
  const o = [];
  const ix = new Map();
  list.forEach((x) => {
    const y = ix.get(x.p);
    if (!y) { const n = { ...x, tk: (x.tk || []).slice() }; ix.set(x.p, n); o.push(n); return; }
    (x.tk || []).forEach((t) => { if (y.tk.indexOf(t) < 0) y.tk.push(t); });
    y.why += ` · ${x.why}`;
    if (x.bad === true) y.bad = true;
    else if (x.bad === false && y.bad !== true) y.bad = false;
  });
  return o;
};

export const ckAll = (cfg, S, ctx) => {
  const C = { hike: [], bonus: [], promo: [], next: [], none: [], promoted: 0 };
  const guide = ctx.guide || null;
  S.forEach((p) => {
    const pv = p.prev[0];
    const loBad = p.mr >= cfg.hiRat;
    // Bonus: every bonus HR ticked was given to this person (needs two or more ticked) ...
    const ty = [];
    if (cfg.types.pb && p.pb > 0) ty.push(`PB ${f1(p.pb)}%`);
    if (cfg.types.rb && p.rb > 0) ty.push(`RB ${f1(p.rb)}%`);
    if (cfg.types.ex && p.ex > 0) ty.push(`Exceptional ${f1(p.ex)}%`);
    const need = (cfg.types.pb ? 1 : 0) + (cfg.types.rb ? 1 : 0) + (cfg.types.ex ? 1 : 0);
    if (flagOn(cfg, "bonus", "mb") && need >= 2 && ty.length === need) C.bonus.push({ p, tk: ["mb"], why: `Multiple bonuses: ${ty.join(" + ")}`, bad: null, note: "–" });
    // ... and PB against the target agreed last year.
    if (p.lastTp > 0) {
      const r = (p.pb / p.lastTp) * 100;
      const w1 = `PB ${f1(p.pb)}% is ${Math.round(r)}% of last year's target ${f1(p.lastTp)}%`;
      if (flagOn(cfg, "bonus", "hi") && r > cfg.hi) C.bonus.push({ p, tk: ["hi"], why: `${w1} · above ${cfg.hi}%`, bad: null, note: "–" });
      else if (flagOn(cfg, "bonus", "lo") && r < cfg.lo) C.bonus.push({ p, tk: ["lo"], why: `${w1} · below ${cfg.lo}%`, bad: null, note: "–" });
    }
    // Promotion
    if (p.promo) {
      C.promoted += 1;
      const w = [];
      const wk = [];
      const lp = ctx.lastPromo(p);
      const info = lp ? `Last promoted ${lp.date ? `${lp.date} ` : ""}(${lp.cyc})` : p.histOk ? "No earlier promotion on record" : "Earlier promotions not read yet";
      if (flagOn(cfg, "promo", "pr") && p.mr < cfg.promoRat) { w.push(`Rating below ${cfg.promoRat}`); wk.push("pr"); }
      if (flagOn(cfg, "promo", "yy") && entryOn(cfg, p.desg) && p.yoe < cfg.promoYrs) { w.push(`Under ${cfg.promoYrs} yr as ${p.desg}`); wk.push("yy"); }
      if (flagOn(cfg, "promo", "gp") && cfg.minGap > 0 && lp && lp.mo !== null && lp.mo < cfg.minGap) { w.push(`Only ${lp.mo} months since last promotion`); wk.push("gp"); }
      if (w.length || cfg.promoAll) C.promo.push({ p, tk: wk, why: (w.length ? `${w.join(" · ")} · ` : "") + info, bad: w.length > 0 });
    }
    // Allocated PB against the target for next year
    if (p.tp > 0) {
      if (!(p.lastTp > 0) && flagOn(cfg, "next", "nw")) C.next.push({ p, tk: ["nw"], why: `New target PB ${f1(p.tp)}% (none last year)`, bad: null });
      // Allocated PB against next year's target, worked out from the Appraisal Sheet values whether or not a target was set last year.
      const r2 = (p.pb / p.tp) * 100;
      if (flagOn(cfg, "next", "out") && (r2 < cfg.lo || r2 > cfg.hi)) C.next.push({ p, tk: ["out"], why: `PB ${f1(p.pb)}% is ${Math.round(r2)}% of next-year target ${f1(p.tp)}%`, bad: null });
    }
    // No reward
    const tot = p.hk + p.pb + p.rb;
    if (cfg.rwOn && flagOn(cfg, "none", "tw")) {
      const ow = ckRsOut(cfg, cfg.rw, p, guide);
      if (ow) {
        const qw = ckRsOf(cfg, cfg.rw, p, guide);
        C.none.push({ p, tk: ["tw"], why: `Total rewards hike ${f1(tot)}% is ${sideWord(ow)} the range ${ckRsFmt(qw.r)} (${qw.lab})`, bad: null });
      }
    }
    if (p.hk < cfg.noRew && p.pb < cfg.noRew && p.rb < 0.05) { if (flagOn(cfg, "none", "nh")) C.none.push({ p, tk: ["nh"], why: "No hike, PB or RB", bad: loBad }); }
    else if (cfg.red && flagOn(cfg, "none", "rl") && pv && tot < pv.hk + pv.pb + pv.rb) C.none.push({ p, tk: ["rl"], why: `Total reward ${f1(tot)}% is below last cycle ${f1(pv.hk + pv.pb + pv.rb)}%`, bad: loBad });
  });
  // One line per person, with every flag they hit.
  C.bonus = onePerPerson(C.bonus);
  C.next = onePerPerson(C.next);
  C.none = onePerPerson(C.none);
  // Cards HR added: the old "when all of these are true" conditions, then the rules below.
  cfg.custom.forEach((c) => {
    C[c.id] = c.conds && c.conds.length ? S.filter((p) => ckCMatch(c, p)).map((p) => ({ p, tk: ["cd"], why: ckCWhy(c, p), bad: null })) : [];
  });
  // Rules set on a card (Hike has its own, above): a single-number rule "when <field> ..., flag <metric>
  // below/above <n>%", or a range rule "metric outside the range set for each group".
  cfg.cards.forEach((d) => {
    const card = d.id;
    if (card === "hike") return;
    if (!flagOn(cfg, card, "rule")) return;
    const ma = CKMSA[card] || Object.keys(CKMSR);
    C[card] = C[card] || [];
    ((cfg.cr || {})[card] || []).forEach((r, ri) => {
      const nm = r.n && r.n.trim() ? r.n.trim() : `Rule ${ri + 1}`;
      const ms = r.ms || ma[0];
      S.forEach((p) => {
        let why = "";
        if (r.t === "r") {
          const o = ckRsOut(cfg, { ...r, ms }, p, guide);
          if (o) {
            const q = ckRsOf(cfg, { ...r, ms }, p, guide);
            why = `${nm}: ${CKMSR[ms]} ${f1(ckMv(ms, p))}% is ${sideWord(o)} the range ${ckRsFmt(q.r)} (${q.lab})`;
          }
        } else {
          if (ckWhen(cfg, p, r)) {
            const mv = ckMv(ms, p);
            if (r.h === "<" ? mv < r.hv : mv > r.hv) why = `${nm}: ${CKMSR[ms]} ${f1(mv)}% is ${r.h === "<" ? "below" : "above"} ${r.hv}%`;
          }
        }
        if (!why) return;
        const ex = C[card].find((x) => x.p === p);
        if (ex) {
          ex.tk = ex.tk || [];
          if (ex.tk.indexOf("rule") < 0) ex.tk.push("rule");
          ex.why = `${ex.why ? `${ex.why} · ` : ""}${why}`;
        } else C[card].push({ p, tk: ["rule"], why, bad: null, note: "–" });
      });
    });
  });
  C.hike = ckHike(cfg, S, ctx.roleId, ctx.defaults, guide);
  return C;
};

/* ---------------- the hike list: columns, values, filters ---------------- */

export const hikeColumns = (cfg, roleId) => {
  const gcols = CKGN.filter((g) => (cfg.hk.gl[roleId] || {})[g[0]]);
  const names = {
    name: "Employee",
    cm: "Comp Manager",
    mr: "Manager Rating",
    tot: "Experience (yrs)",
    promo: "Promoted",
    hk: "Hike %",
    past: "Past Hike %",
    rr: "RR %",
    gm: "Gross Margin",
    fl: "Flags",
  };
  const keys = ["name", "cm", "mr", "tot", "promo", "hk", "rr", "gm", ...gcols.map((_, i) => `g${i}`), "fl"];
  return keys.map((k) => ({
    k,
    l: names[k] || `${gcols[+k.slice(1)][2]} guideline`,
    t: k === "name" || k === "cm" || k === "fl" || k === "promo" ? "t" : "n",
  }));
};

export const ckRaw = (x, k) => {
  const p = x.p;
  return k === "name"
    ? p.name
    : k === "cm"
      ? p.cm
      : k === "mr"
        ? p.mr
        : k === "tot"
          ? p.tot
          : k === "promo"
            ? p.promo
              ? "Yes"
              : "No"
            : k === "hk"
              ? p.hk
              : k === "past"
                ? x.past
                : k === "rr"
                  ? p.rr
                  : k === "gm"
                    ? p.gm
                    : k === "fl"
                      ? x.tags.join(", ")
                      : x.gs[+k.slice(1)].v;
};

export const ckTxt = (x, k) => {
  const p = x.p;
  if (k === "fl") return x.tags.slice();
  if (k === "name") return [`${p.name} (${p.id})`];
  const r = ckRaw(x, k);
  return [r === null ? "–" : typeof r === "number" ? (k === "mr" ? String(r) : r.toFixed(1)) : String(r)];
};

export const ckCfAct = (f) => !!f && ((f.op && f.val !== "" && f.val !== undefined) || (f.sel && f.sel.length));

export const ckCfOk = (cf, x, k) => {
  const f = cf[k];
  if (!ckCfAct(f)) return true;
  const tx = ckTxt(x, k);
  if (f.sel && f.sel.length && !tx.some((s) => f.sel.indexOf(s) >= 0)) return false;
  if (f.op && f.val !== "" && f.val !== undefined) {
    const r = ckRaw(x, k);
    const v = f.val;
    if (r === null) return false;
    if (typeof r === "number") {
      const n = parseFloat(v);
      if (!Number.isFinite(n)) return true;
      return f.op === "=" ? Math.abs(r - n) < 0.05 : f.op === "!=" ? Math.abs(r - n) >= 0.05 : f.op === ">" ? r > n : f.op === ">=" ? r >= n : f.op === "<" ? r < n : r <= n;
    }
    const s = String(r).toLowerCase();
    const q = String(v).toLowerCase();
    return f.op === "contains" ? s.includes(q) : f.op === "notcontains" ? !s.includes(q) : f.op === "equals" ? s === q : s.startsWith(q);
  }
  return true;
};

// Two rules cannot be the same, share a name, or look at the same metric.
export const ckRuleDup = (rules, c, ix) => {
  const nm = (c.n || "").trim().toLowerCase();
  for (let j = 0; j < rules.length; j += 1) {
    if (j === ix) continue;
    const o = rules[j];
    if (c.t !== "r" && o.t !== "r" && o.f === c.f && o.o === c.o && +o.v === +c.v && o.h === c.h && +o.hv === +c.hv && (o.hk || "num") === (c.hk || "num") && JSON.stringify(o.cj || []) === JSON.stringify(c.cj || [])) {
      return `This rule already exists (rule ${j + 1}). The same combination cannot be set again.`;
    }
    if (c.ms && o.ms === c.ms) return `A metric can have only one rule (${CKMSR[c.ms] || c.ms} already has rule ${j + 1}).`;
    if (nm && (o.n || "").trim().toLowerCase() === nm) return `Another rule already has the name "${c.n.trim()}".`;
  }
  return "";
};