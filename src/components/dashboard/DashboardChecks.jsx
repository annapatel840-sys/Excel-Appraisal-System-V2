import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useBudget } from "@/lib/budget-store";
import { useCurrentCycleInfo } from "@/lib/current-cycle";
import { useSelectedLocation } from "@/lib/location-store";
import { useCompareCycles, usePreviousCycleData } from "@/lib/overview-compare";
import { allocationFor, cycleKeyOf, fmtDate, num, storedPercentage } from "@/lib/dashboard-overview";
import { useViewAs } from "@/lib/view-as-store";
import { loadGuidance } from "@/lib/dashboard-analysis";
import {
  BONUS_FLAGS,
  CKMO,
  CKMS,
  MING,
  PREV_COLS,
  SHEET_COLS,
  buildPeople,
  ckAll,
  ckCfAct,
  ckCfOk,
  ckDv,
  ckOrder,
  ckRaw,
  ckTxt,
  dimsOf,
  flagName,
  hikeColumns,
  loadChecksConfig,
  mean,
  prevColValue,
  monthsBetween,
  saveChecksConfig,
  setIn,
} from "@/lib/dashboard-checks";
import { ChecksSettings, Sel } from "./ChecksSettings";
import { useScopedRows } from "./useScopedRows";

import "./overview.css";
import "./checks.css";

/* The "Dashboard2" tab: six review checks (Hike, Total bonus, Performance bonus,
   Promotion, Next-year target PB, No reward) plus any cards HR adds. Each card
   counts the people a check wants someone to look at; the chart splits them
   "against" a parameter and the table lists them. It reads the same people as
   the Overview and Dashboard tabs (location and "View as" already applied), the
   budget % from the Budget store, and each person's earlier cycles from their
   own history. Settings are kept per location in this browser. */

const NAVY = "#1D3B5E";
const roleIdOf = (effectiveId) => (effectiveId === "teched" ? "teched" : effectiveId === "compmanager" ? "compmanager" : "hr");

// The parameter a chart is split against (falls back when HR switched it off).
const againstOf = (cfg, card) => {
  const v = cfg.cv[card];
  const dims = dimsOf(cfg).filter((d) => cfg.ag[d[0]]);
  return cfg.ag[v.a] || !dims.length ? v.a : dims[0][0];
};
const Cap = ({ children, style }) => <span className="cap" style={style}>{children}</span>;

/* ---------------- bar charts ---------------- */

/* One accent colour per main card (by its position in Settings, so cards you add later get the next colour).
   Its sub-cards use the same colour. */
const CK_PALETTE = ["#2563EB", "#16A34A", "#9333EA", "#EA580C", "#DC2626", "#0891B2", "#CA8A04", "#DB2777", "#4F46E5", "#0D9488"];
const ckColor = (cfg, id) => {
  const i = (cfg.cards || []).findIndex((d) => d.id === id);
  return CK_PALETTE[(i < 0 ? 0 : i) % CK_PALETTE.length];
};

const Bar = ({ pct, color = NAVY }) => (
  <span className="ck-trk"><span style={{ width: `${pct}%`, background: color }} /></span>
);

function ClearChip({ flt, onClear }) {
  if (!flt) return null;
  return <button className="btn" type="button" onClick={onClear}>{String(flt).split(":").pop()} ✕ clear</button>;
}

// Averages of one measure, split against one parameter (Total bonus, PB, Promotion, Next-year, No reward).
function MeasureChart({ card, S, cfg, flt, setFlt, setCfg }) {
  const v = cfg.cv[card];
  const ms = CKMO[card];
  const dims = dimsOf(cfg).filter((d) => cfg.ag[d[0]]);
  const a = againstOf(cfg, card);
  const M = CKMS[v.m];
  const ag = dimsOf(cfg).find((d) => d[0] === a) || dimsOf(cfg)[0];
  const G = {};
  const order = ckOrder(cfg, a, S);
  S.forEach((p) => {
    const k = ckDv(cfg, p, a);
    (G[k] = G[k] || []).push(M[1](p));
  });
  const rows = order.filter((k) => G[k]).map((k) => {
    const xs = G[k].filter((x) => x !== null);
    // Under MING people -> "Under 5 people". Big enough group but nobody has a value
    // (e.g. no target set) -> say so. Otherwise average over the people who have a value.
    const few = G[k].length < MING;
    return { k, n: G[k].length, few, ok: !few && xs.length > 0, val: xs.length ? mean(xs) : null };
  });
  const noValueMsg = v.m === "nx" || v.m === "pbt" ? "No targets set" : "No data";
  const mx = Math.max(1, ...rows.map((r) => (r.ok ? r.val : 0)));
  return (
    <div className="tw ck-box">
      <div className="ck-bhead">
        <Cap>{M[0]} by {ag[1]} · average</Cap>
        <span className="ck-ctl">
          {ms.length > 1 ? <label>Show <Sel value={v.m} options={ms.map((k) => [k, CKMS[k][0]])} onChange={(x) => setCfg((c) => setIn(c, `cv.${card}.m`, x), true)} /></label> : null}
          <label>Against <Sel value={a} options={dims.map((d) => [d[0], d[1]])} onChange={(x) => setCfg((c) => setIn(c, `cv.${card}.a`, x), true)} /></label>
          <ClearChip flt={flt} onClear={() => setFlt(null)} />
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.k} className={`ck-bar${flt === r.k ? " on" : ""}`} onClick={() => setFlt(flt === r.k ? null : r.k)} style={{ gridTemplateColumns: "170px 1fr 70px" }}>
          <span className="ck-nm">{r.k} <span className="mut">{r.n}</span></span>
          {r.ok ? (<><Bar pct={Math.max(2, (r.val / mx) * 100)} /><b className="ck-val">{r.val.toFixed(1)}</b></>) : (<><span className="mut">{r.few ? `Under ${MING} people` : noValueMsg}</span><span /></>)}
        </div>
      ))}
      <div className="mut ck-foot">Click a bar to list only those people below. Groups under {MING} people are not shown.</div>
    </div>
  );
}

// Counts of the people a custom card lists, split against one parameter.
function CountChart({ card, S, rows, cfg, flt, setFlt, setCfg }) {
  const dims = dimsOf(cfg).filter((d) => cfg.ag[d[0]]);
  const a = againstOf(cfg, card);
  const ag = dimsOf(cfg).find((d) => d[0] === a) || dimsOf(cfg)[0];
  const G = {};
  const ord = ckOrder(cfg, a, S);
  S.forEach((p) => { (G[ckDv(cfg, p, a)] = G[ckDv(cfg, p, a)] || { n: 0, c: 0 }).n += 1; });
  rows.forEach((x) => { const g = ckDv(cfg, x.p, a); if (G[g]) G[g].c += 1; });
  const list = ord.filter((g) => G[g]);
  const mx = Math.max(1, ...list.map((g) => G[g].c));
  return (
    <div className="tw ck-box">
      <div className="ck-bhead">
        <Cap>People to check by {ag[1]}</Cap>
        <span className="ck-ctl">
          <label>Against <Sel value={a} options={dims.map((d) => [d[0], d[1]])} onChange={(x) => setCfg((c) => setIn(c, `cv.${card}.a`, x), true)} /></label>
          <ClearChip flt={flt} onClear={() => setFlt(null)} />
        </span>
      </div>
      {list.map((g) => (
        <div key={g} className={`ck-bar${flt === g ? " on" : ""}`} onClick={() => setFlt(flt === g ? null : g)} style={{ gridTemplateColumns: "170px 1fr 90px" }}>
          <span className="ck-nm">{g} <span className="mut">{G[g].n}</span></span>
          <Bar pct={G[g].c ? Math.max(2, (G[g].c / mx) * 100) : 0} />
          <b className="ck-val">{G[g].c} <span className="mut">of {G[g].n}</span></b>
        </div>
      ))}
      <div className="mut ck-foot">Counts of people. Click a bar to list only those people below.</div>
    </div>
  );
}

// Extra charts HR added to a card (counts only, not clickable).
function ExtraCharts({ card, S, rows, cfg }) {
  return (cfg.xc[card] || []).map((x, i) => {
    const ag = dimsOf(cfg).find((d) => d[0] === x.a);
    if (!ag) return null;
    const G = {};
    const ord = ckOrder(cfg, x.a, S);
    S.forEach((p) => { (G[ckDv(cfg, p, x.a)] = G[ckDv(cfg, p, x.a)] || { n: 0, c: 0 }).n += 1; });
    rows.forEach((r) => { const g = ckDv(cfg, r.p, x.a); if (G[g]) G[g].c += 1; });
    const list = ord.filter((g) => G[g]);
    const mx = Math.max(1, ...list.map((g) => G[g].c));
    return (
      <div className="tw ck-box" key={`${x.a}-${i}`}>
        <Cap style={{ marginBottom: 6 }}>People to check by {ag[1]}</Cap>
        {list.map((g) => (
          <div className="ck-bar static" key={g} style={{ gridTemplateColumns: "170px 1fr 90px" }}>
            <span className="ck-nm">{g} <span className="mut">{G[g].n}</span></span>
            <Bar pct={G[g].c ? Math.max(2, (G[g].c / mx) * 100) : 0} color="#2F7D6B" />
            <b className="ck-val">{G[g].c} <span className="mut">of {G[g].n}</span></b>
          </div>
        ))}
      </div>
    );
  });
}

// Hike outliers by Tech ED and Comp Manager, with tick boxes to leave a name out.
function HikeChart({ S, hikes, cfg, flt, setFlt, hx, setHx, setCfg, title = "Hike outliers" }) {
  const group = (key, pre, title) => {
    const o = {};
    const ord = [];
    S.forEach((p) => {
      const k = p[key];
      if (!(k in o)) { o[k] = { n: 0, c: 0 }; ord.push(k); }
      o[k].n += 1;
    });
    hikes.forEach((x) => { o[x.p[key]].c += 1; });
    ord.sort();
    const mx = Math.max(1, ...ord.map((k) => o[k].c));
    const tick = (k, off) => (
      <input
        type="checkbox"
        checked={!off}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setHx((h) => ({ ...h, [pre]: { ...h[pre], [k]: e.target.checked ? undefined : 1 } }))}
      />
    );
    return (
      <Fragment key={pre}>
        <div className="cap" style={{ margin: "10px 0 4px" }}>{title}</div>
        {cfg.hv === "table" ? (
          <table className="ck-mini">
            <thead><tr><th>Name</th><th className="n">People in scope</th><th className="n">Outliers</th><th className="n">% of people</th></tr></thead>
            <tbody>
              {ord.map((k) => {
                const off = hx[pre][k];
                return (
                  <tr key={k} onClick={() => setFlt(flt === `${pre}:${k}` ? null : `${pre}:${k}`)} className={flt === `${pre}:${k}` ? "on" : ""} style={{ opacity: off ? 0.45 : 1 }}>
                    <td><label className="ck-nm" onClick={(e) => e.stopPropagation()}>{tick(k, off)}{k}</label></td>
                    <td className="n">{o[k].n}</td>
                    <td className="n"><b>{o[k].c}</b></td>
                    <td className="n">{o[k].n ? ((o[k].c / o[k].n) * 100).toFixed(0) : 0}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          ord.map((k) => {
            const off = hx[pre][k];
            return (
              <div key={k} className={`ck-bar${flt === `${pre}:${k}` ? " on" : ""}`} style={{ gridTemplateColumns: "190px 1fr 90px", opacity: off ? 0.45 : 1 }} onClick={() => setFlt(flt === `${pre}:${k}` ? null : `${pre}:${k}`)}>
                <label className="ck-nm" onClick={(e) => e.stopPropagation()}>{tick(k, off)}{k} <span className="mut">{o[k].n}</span></label>
                <Bar pct={o[k].c ? Math.max(2, (o[k].c / mx) * 100) : 0} />
                <b className="ck-val">{o[k].c}</b>
              </div>
            );
          })
        )}
      </Fragment>
    );
  };
  return (
    <div className="tw ck-box">
      <div className="ck-bhead">
        <Cap>{title} · count of people · tick the names to include</Cap>
        <span className="ck-ctl">
          <button className={`btn${cfg.hv === "bars" ? " ck-on" : ""}`} type="button" onClick={() => setCfg((c) => setIn(c, "hv", "bars"))}>Bars</button>
          <button className={`btn${cfg.hv === "table" ? " ck-on" : ""}`} type="button" onClick={() => setCfg((c) => setIn(c, "hv", "table"))}>Table</button>
          <ClearChip flt={flt} onClear={() => setFlt(null)} />
        </span>
      </div>
      {group("te", "te", "By Tech ED")}
      {group("cm", "cm", "By Comp Manager")}
      <div className="mut ck-foot">The number beside each name is the people in scope. Click a bar to list only those people below.</div>
    </div>
  );
}

// Does a listed person carry this flag tile? "rule:<name>" is one custom rule.
const hasHikeFlag = (x, fc) =>
  fc.startsWith("rule:") ? x.tk.some((k, i) => k === "rule" && x.tags[i] === fc.slice(5)) : x.tk.indexOf(fc) >= 0;

// One tile per flag that is switched on, built from the same list as the card total, so every
// person counted in the total sits under at least one tile.
function FlagCards({ hikes, n, cfg, fc, setFc, color }) {
  const H = cfg.hk;
  const on_ = (k) => (cfg.cc.hike.f || {})[k] !== 0;
  const tiles = [];
  if (H.gdOn) ["above", "below"].forEach((k) => on_(k) && tiles.push([k, (H.lbl[k] || k).replace("{g}", "guideline").trim()]));
  if (H.pnOn && on_("promo")) tiles.push(["promo", H.lbl.promo]);
  if (H.paOn && on_("past")) tiles.push(["past", H.lbl.past]);
  if (on_("rule")) {
    const seen = new Set();
    hikes.forEach((x) => x.tk.forEach((k, i) => { if (k === "rule" && !seen.has(x.tags[i])) { seen.add(x.tags[i]); tiles.push([`rule:${x.tags[i]}`, x.tags[i]]); } }));
  }
  return (
    <>
      <div className="ck-fcards" style={{ "--ck-c": color }}>
        {tiles.map(([k, label]) => {
          const c = hikes.filter((x) => hasHikeFlag(x, k)).length;
          const on = fc === k;
          return (
            <div style={{ cursor: "pointer" }} key={k} className={`tile click${on ? " hl sel" : ""}`} onClick={() => setFc(on ? "" : k)}>
              <small>{label}</small>
              <b>{c}</b>
              <div className="mut ck-sub">{n ? ((c / n) * 100).toFixed(1) : 0}% of {n}</div>
            </div>
          );
        })}
      </div>
      <div className="mut ck-foot">Click a card to list only its people.</div>
    </>
  );
}

// Bonus flags: one tile per flag that is switched on; click to list only those people.
function BonusFlags({ items, n, cfg, fc, setFc, color }) {
  const ks = [...Object.keys(BONUS_FLAGS), "rule"].filter((k) => cfg.cc.bonus.f[k] !== 0 && (k !== "rule" || items.some((x) => x.tk.indexOf("rule") >= 0)));
  if (!ks.length) return null;
  return (
    <>
      <div className="ck-fcards" style={{ "--ck-c": color }}>
        {ks.map((k) => {
          const c = items.filter((x) => x.tk.indexOf(k) >= 0).length;
          const on = fc === k;
          return (
            <div style={{ cursor: "pointer" }} key={k} className={`tile click${on ? " hl sel" : ""}`} onClick={() => setFc(on ? "" : k)}>
              <small>{flagName(cfg, "bonus", k, BONUS_FLAGS[k] || "Custom rules")}</small>
              <b>{c}</b>
              <div className="mut ck-sub">{n ? ((c / n) * 100).toFixed(1) : 0}% of {n}</div>
            </div>
          );
        })}
      </div>
      <div className="mut ck-foot">Click a card to list only its people.</div>
    </>
  );
}

/* ---------------- column filter pop-up (hike list) ---------------- */

function ColMenu({ col, rect, all, cf, onClose, onApply, onSort, onClear }) {
  const f = cf[col.k] || {};
  const num_ = col.t === "n";
  const vals = useMemo(() => {
    const m = {};
    all.forEach((x) => ckTxt(x, col.k).forEach((s) => { m[s] = ckRaw(x, col.k); }));
    return Object.keys(m).sort((a, b) => (num_ ? parseFloat(a) - parseFloat(b) : a < b ? -1 : 1)).slice(0, 300);
  }, [all, col.k, num_]);
  const ops = num_
    ? [["=", "Equals"], ["!=", "Does not equal"], [">", "Greater than"], [">=", "Greater or equal"], ["<", "Less than"], ["<=", "Less or equal"]]
    : [["contains", "Contains"], ["notcontains", "Does not contain"], ["equals", "Equals"], ["starts", "Begins with"]];
  const [op, setOp] = useState(f.op || ops[0][0]);
  const [val, setVal] = useState(f.val ?? "");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(() => new Set(f.sel || vals));
  const ref = useRef(null);
  useEffect(() => {
    const away = (e) => { if (ref.current && !ref.current.contains(e.target) && !(e.target.closest && e.target.closest("[data-ckfn]"))) onClose(); };
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [onClose]);
  const shown = vals.filter((s) => s.toLowerCase().includes(q.toLowerCase()));
  const allOn = vals.every((s) => sel.has(s));
  const style = {
    left: Math.max(8, Math.min(window.innerWidth - 262, rect.right - 250)),
    top: rect.bottom + 4,
    maxHeight: window.innerHeight - rect.bottom - 16,
  };
  return createPortal(
    <div className="ckmenu" ref={ref} style={style}>
      <div className="ckm-r"><button type="button" onClick={() => onSort(1)}>Sort ↑</button><button type="button" onClick={() => onSort(-1)}>Sort ↓</button></div>
      <div className="ckm-t">Filter by condition</div>
      <div className="ckm-r">
        <select value={op} onChange={(e) => setOp(e.target.value)}>{ops.map((o) => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select>
        <input value={val} placeholder="Value" onChange={(e) => setVal(e.target.value)} style={{ width: 80 }} />
      </div>
      <input className="ckm-s" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="ckm-l">
        <label className="b"><input type="checkbox" checked={allOn} onChange={(e) => setSel(e.target.checked ? new Set(vals) : new Set())} /> Select all</label>
        {shown.map((s) => (
          <label key={s}>
            <input type="checkbox" checked={sel.has(s)} onChange={(e) => setSel((o) => { const n = new Set(o); if (e.target.checked) n.add(s); else n.delete(s); return n; })} /> {s}
          </label>
        ))}
      </div>
      <div className="ckm-r" style={{ justifyContent: "space-between", marginTop: 10 }}>
        <button type="button" onClick={onClear}>Clear</button>
        <button type="button" className="pri" onClick={() => onApply({ op: val !== "" ? op : "", val, sel: allOn ? null : Array.from(sel) })}>Apply filter</button>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- the screen ---------------- */

const FILTER_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="#102A43"><path d="M3 4h18l-7 9v6l-4 2v-8z" /></svg>
);

export function DashboardChecks({ exportRef }) {
  const { rows } = useScopedRows();
  const { effectiveId } = useViewAs();
  const roleId = roleIdOf(effectiveId);
  const [location] = useSelectedLocation();
  const budgetCtx = useBudget();
  const { name: cycleName, info: cycleInfo } = useCurrentCycleInfo();
  const compareCycles = useCompareCycles();

  /* settings (kept per location) */
  const [cfg, setCfgState] = useState(() => loadChecksConfig(location));
  const loadedFor = useRef(location);
  useEffect(() => {
    if (loadedFor.current !== location) {
      loadedFor.current = location;
      setCfgState(loadChecksConfig(location));
    }
  }, [location]);

  /* what is on screen */
  const [sel, setSel] = useState("hike");
  const [show, setShow] = useState(25);
  const [flt, setFltState] = useState(null);
  const [fc, setFcState] = useState("");
  const [cf, setCf] = useState({});
  const [sort, setSort] = useState({ k: "", d: 1 });
  const [hx, setHx] = useState({ te: {}, cm: {} });
  const [page, setPage] = useState("");
  const [menu, setMenu] = useState(null); // { col, rect }

  const setFlt = useCallback((v) => { setFltState(v); setShow(25); }, []);
  const setFc = useCallback((v) => { setFcState(v); setShow(25); }, []);

  // setCfg(fn, resetFilter): save, and drop a chart filter whose groups just changed.
  const setCfg = useCallback((fn, resetFlt) => {
    setCfgState((c) => {
      const n = fn(c);
      saveChecksConfig(loadedFor.current, n);
      return n;
    });
    if (resetFlt) setFltState(null);
  }, []);
  const set = useCallback((path, v) => setCfg((c) => setIn(c, path, v), path.startsWith("cv.")), [setCfg]);

  /* cycles, history and budget */
  const currentKey = cycleKeyOf(cycleName);
  const regCycles = useMemo(() => compareCycles.filter((c) => !c.exceptional && c.key !== currentKey), [compareCycles, currentKey]);
  const excCycles = useMemo(() => {
    const exc = compareCycles.filter((c) => c.exceptional && c.key !== currentKey);
    const recent = exc.filter((c) => c.when && (monthsBetween(c.when) ?? 999) <= 24);
    return recent.length ? recent : exc.filter((c) => !c.when).slice(0, 2);
  }, [compareCycles, currentKey]);

  const needHist = !!(cfg.on.promo || (cfg.on.none && cfg.red) || cfg.on.hike || (cfg.on.bonus && cfg.types.ex) || cfg.cmp);
  const prev = usePreviousCycleData(rows, needHist);

  const cmPct = useMemo(() => {
    const groups = new Map();
    rows.forEach((r) => {
      const k = String(r.compManager ?? "").trim() || "Unassigned";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    const m = new Map();
    groups.forEach((list, k) => {
      if (k === "Unassigned") return;
      const al = allocationFor("cm", k, budgetCtx);
      const bs = list.reduce((s, r) => s + num(r.currentAnnualBasePay), 0);
      // The % set in Budget Master / Distribution first; else the allocation as a % of base pay.
      m.set(k, storedPercentage("cm", k, budgetCtx) ?? (al > 0 && bs > 0 ? (al / bs) * 100 : null));
    });
    return m;
  }, [rows, budgetCtx]);

  const people = useMemo(
    () => buildPeople(rows, { historyOf: prev.historyOf, regCycles, excCycles, cmPct, currentKey }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, regCycles, excCycles, cmPct, currentKey, prev.progress.done, needHist],
  );
  // Org and Tech-ED guideline %: the % set in Budget Master / Budget Distribution, else the
  // allocation as a % of the base pay of the people it covers.
  const defaults = useMemo(() => {
    const te = {};
    const by = new Map();
    rows.forEach((r) => {
      const k = String(r.appraiserTechED ?? "").trim() || "Unassigned";
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(r);
    });
    by.forEach((list, k) => {
      if (k === "Unassigned") return;
      const al = allocationFor("te", k, budgetCtx);
      const bs = list.reduce((s, r) => s + num(r.currentAnnualBasePay), 0);
      const v = storedPercentage("te", k, budgetCtx) ?? (al > 0 && bs > 0 ? (al / bs) * 100 : null);
      if (v !== null) te[k] = v;
    });
    return { org: storedPercentage("org", "", budgetCtx), te };
  }, [rows, budgetCtx]);

  const refDate = useMemo(() => {
    const d = new Date(`${String(cycleInfo?.effective || cycleInfo?.start || "").slice(0, 10)}T00:00:00`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [cycleInfo]);
  const lastPromo = useCallback((p) => {
    for (let k = 0; k < p.prev.length; k += 1) {
      if (p.prev[k] && p.prev[k].promo) {
        const c = regCycles[k];
        const mo = c.when ? monthsBetween(c.when, refDate) : null;
        return { date: c.when ? fmtDate(c.when) : "", cyc: c.name, mo: mo === null ? 12 * (k + 1) : mo };
      }
    }
    return null;
  }, [regCycles, refDate]);

  // Dashboard hike guidance per rating for this role (a rating left blank in a range rule uses it).
  const guide = useMemo(() => {
    try { return loadGuidance(location).DG[{ teched: "ted", compmanager: "cm" }[roleId] || "hr"] || {}; } catch { return {}; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, roleId, page]);

  const C = useMemo(
    () => ckAll(cfg, people, { roleId, defaults, lastPromo, guide }),
    [cfg, people, roleId, defaults, lastPromo, guide],
  );

  const designations = useMemo(() => Array.from(new Set(people.map((p) => p.desg).filter((d) => d && d !== "Unassigned"))).sort(), [people]);

  /* cards, current card, list */
  const vis = cfg.cards.filter((d) => cfg.on[d.id]);
  const curId = cfg.on[sel] ? sel : vis[0]?.id;
  const cur = cfg.cards.find((d) => d.id === curId);
  const HK = curId === "hike";
  const BN = curId === "bonus";
  const OUT = HK || BN; // lists drawn with the outlier chart (flag tiles + name ticks)
  const cols = useMemo(() => (HK ? hikeColumns(cfg, roleId) : []), [HK, cfg, roleId]);

  const listAll = C[curId] || [];
  const list = useMemo(() => {
    let L = listAll.filter((x) => {
      if (OUT && fc && !(HK ? hasHikeFlag(x, fc) : x.tk.indexOf(fc) >= 0)) return false;
      if (OUT && (hx.te[x.p.te] || hx.cm[x.p.cm])) return false;
      if (!flt) return true;
      if (OUT) { const f = flt.split(":"); return x.p[f[0]] === f.slice(1).join(":"); }
      return ckDv(cfg, x.p, againstOf(cfg, curId)) === flt;
    });
    if (HK) {
      L = L.filter((x) => cols.every((c) => ckCfOk(cf, x, c.k)));
      if (sort.k) {
        const sk = sort.k;
        L = L.slice().sort((a, b) => {
          let u = ckRaw(a, sk); let v = ckRaw(b, sk);
          if (u === null) u = -1e9;
          if (v === null) v = -1e9;
          return (u < v ? -1 : u > v ? 1 : 0) * sort.d;
        });
      }
    }
    return L;
  }, [listAll, HK, OUT, fc, hx, flt, cfg, curId, cols, cf, sort]);

  // Extra columns from the Appraisal Sheet (gear > Columns), plus earlier-cycle copies when comparing.
  const [gear, setGear] = useState(false);
  const twRef = useRef(null);
  useEffect(() => {
    // Keep the table's own scrollbars inside the visible screen: its height ends at the bottom of the window.
    let raf = 0;
    const fit = () => {
      raf = 0;
      const el = twRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const h = Math.max(260, Math.floor(window.innerHeight - top - 14));
      const cur_ = parseInt(el.style.maxHeight, 10) || 0;
      if (Math.abs(cur_ - h) > 1) el.style.maxHeight = `${h}px`;
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(fit); };
    fit();
    window.addEventListener("scroll", queue, true);
    window.addEventListener("resize", queue);
    return () => { window.removeEventListener("scroll", queue, true); window.removeEventListener("resize", queue); if (raf) cancelAnimationFrame(raf); };
  });

  const xsel = (cfg.xcol && cfg.xcol[curId]) || [];
  const nCmp = cfg.cmp ? Math.min(cfg.cmpN || 1, regCycles.length) : 0;
  const xcols = useMemo(() => {
    const out = [];
    if (HK && nCmp) for (let i = 0; i < nCmp; i += 1) out.push({ key: `hk@${i}`, head: `Hike % · ${regCycles[i].name}`, t: "n", cmp: true, val: (p) => prevColValue("Hike %", p, i) });
    xsel.forEach((k) => {
      const c = SHEET_COLS.find((q) => q.k === k);
      if (!c) return;
      out.push({ key: k, head: c.l, t: c.t, cmp: false, val: (p) => c.f(p.row) });
      if (nCmp && PREV_COLS[c.l]) {
        for (let i = 0; i < nCmp; i += 1) out.push({ key: `${k}@${i}`, head: `${c.l} · ${regCycles[i].name}`, t: "n", cmp: true, val: (p) => prevColValue(c.l, p, i) });
      }
    });
    return out;
  }, [xsel, nCmp, regCycles, HK]);
  const xfmt = (v, t) => (v === null || v === undefined || v === "" ? "–" : typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toFixed(2)) : t === "n" ? String(v) : v);
  const tickCol = (k, on) => setCfg((c) => {
    const cur_ = (c.xcol && c.xcol[curId]) || [];
    return { ...c, xcol: { ...(c.xcol || {}), [curId]: on ? [...cur_.filter((x) => x !== k), k] : cur_.filter((x) => x !== k) } };
  });
  const setCompare = (on) => setCfg((c) => {
    const need = SHEET_COLS.filter((q) => PREV_COLS[q.l]).map((q) => q.k);
    const cur_ = (c.xcol && c.xcol[curId]) || [];
    const has = need.some((k) => cur_.includes(k));
    return { ...c, cmp: on ? 1 : 0, xcol: { ...(c.xcol || {}), [curId]: on && !has ? [...cur_, ...need.filter((k) => /Hike %|Total Bonus/.test(SHEET_COLS.find((q) => q.k === k).l))] : cur_ } };
  });
  const showRT = !BN || list.some((x) => x.bad !== null && x.bad !== undefined);
  // Base columns of the table (ticked when shown); the first one (employee) always stays.
  const baseCols = HK
    ? cols.filter((c) => c.k !== "name").map((c) => ({ k: c.k, l: c.l }))
    : [{ k: "cm", l: "Comp Manager" }, { k: "mr", l: "Manager Rating" }, { k: "yoe", l: "Experience (yrs)" }, { k: "fl", l: BN ? "Flags" : "What to check" }, ...(!BN || showRT ? [{ k: "rt", l: "Rating and tenure" }] : [])];
  const dupRe = /employee|emp\s*id|^id$|designation|^name$|comp(ensation)?\s*manager|manager rating|^rating|experience|^flags?$|what to check|rating and tenure/i;
  const baseNames = baseCols.map((c) => c.l.toLowerCase());
  const moreCols = SHEET_COLS.filter((c) => !dupRe.test(c.l) && !baseNames.includes(c.l.toLowerCase()) && !(HK && /^hike/i.test(c.l) && c.l !== "Hike %")).filter((c) => !(HK && c.l.toLowerCase() === "hike %"));
  const hid = (cfg.xhide && cfg.xhide[curId]) || [];
  const shown = (k) => !hid.includes(k);
  const tickBase = (k, on) => setCfg((c) => {
    const h = (c.xhide && c.xhide[curId]) || [];
    return { ...c, xhide: { ...(c.xhide || {}), [curId]: on ? h.filter((x) => x !== k) : [...h.filter((x) => x !== k), k] } };
  });
  const xHead = (c) => <th key={c.key} className={c.t === "n" ? "n" : ""} style={c.cmp ? { background: "#fff6df" } : undefined}>{c.head}</th>;
  const xCell = (c, p) => {
    const v = c.val(p);
    return <td key={c.key} className={c.t === "n" ? "n" : ""} style={c.cmp ? { background: "#fffbf0" } : undefined}>{c.cmp && v === undefined ? <span className="mut">n/a</span> : xfmt(v, c.t)}</td>;
  };

  // Export (Menu ▸ Export to Excel) lists what is on screen.
  useEffect(() => {
    if (!exportRef) return undefined;
    exportRef.current = () => {
      const common = (x) => x.p;
      const columns = HK
        ? cols.map((c) => ({
            header: c.l,
            value: (x) => {
              if (c.k === "name") return `${x.p.name} (${x.p.id})`;
              if (c.k === "fl") return x.tags.join(", ");
              const r = ckRaw(x, c.k);
              return r === null || r === undefined ? "" : typeof r === "number" && c.k !== "mr" ? Number(r.toFixed(2)) : r;
            },
          }))
        : [
            { header: "Employee ID", value: (x) => common(x).id },
            { header: "Name", value: (x) => common(x).name },
            { header: "Designation", value: (x) => common(x).desg },
            { header: "Comp Manager", value: (x) => common(x).cm },
            { header: "Manager Rating", value: (x) => common(x).mr || "" },
            { header: "Experience (yrs)", value: (x) => Number(common(x).tot.toFixed(1)), numFmt: "0.0" },
            { header: BN ? "Flags" : "What to check", value: (x) => (BN ? (x.tk || []).map((k) => flagName(cfg, "bonus", k, BONUS_FLAGS[k] || "Custom rules")).join(", ") : x.why) },
            ...(BN ? [{ header: "Why", value: (x) => x.why }] : []),
            { header: "Rating and tenure", value: (x) => (x.bad === true ? "Check: does not justify" : x.bad === false ? "Looks justified" : x.note || "") },
          ];
      xcols.forEach((c) => columns.push({ header: c.head, value: (x) => { const v = c.val(x.p); return v === null || v === undefined ? "" : v; } }));
      return { filename: `Review_checks_${(cur?.title || "").replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}`, sheetName: cur?.title || "Review checks", columns, rows: list };
    };
    return () => { exportRef.current = null; };
  }, [exportRef, HK, BN, cfg, cols, list, cur, xcols]);

  const applyCf = (k, v) => {
    setCf((o) => { const n = { ...o }; if (ckCfAct(v)) n[k] = v; else delete n[k]; return n; });
    setShow(25);
    setMenu(null);
  };

  /* ---- settings page ---- */
  if (page === "set") {
    return (
      <div className="ovw ckx">
        <ChecksSettings
          cfg={cfg} set={set} setCfg={setCfg} people={people} defaults={defaults} designations={designations}
          regCycles={regCycles} guide={guide} onBack={() => setPage("")}
        />
      </div>
    );
  }

  const S = people;
  const nScope = S.length;
  const count = (id) =>
    id === "promo" ? C.promo.filter((x) => x.bad).length
      : id === "hike" ? C.hike.length
        : (C[id] || []).filter((x) => { const f = (cfg.cc[id] || {}).f; return !x.tk || !f || x.tk.some((t) => f[t] !== 0); }).length;
  const hasFilters = HK && (Object.keys(cf).some((k) => ckCfAct(cf[k])) || sort.k || fc);

  // counts of each flag on the listed people
  const flagCount = {};
  if (HK) {
    list.forEach((x) => x.tags.forEach((g, i) => {
      const kk = x.tk[i];
      const k = kk === "rule" ? g : (cfg.hk.lbl[kk] || kk).replace("{g}", "guideline").trim();
      flagCount[k] = (flagCount[k] || 0) + 1;
    }));
  }
  const sg = (v, u) => (v === null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}${u}`);

  return (
    <div className="ovw ckx">
      <div className="ck-head">
        <span className="ck-title">Review checks</span>
        <span className="mut" style={{ fontSize: 12 }}>
          {cycleName || "Current cycle"} · {nScope.toLocaleString("en-IN")} people in scope
          {needHist && prev.loading ? ` · reading earlier cycles ${prev.progress.done.toLocaleString("en-IN")} of ${prev.progress.total.toLocaleString("en-IN")}` : ""}
        </span>
        <button className="btn" type="button" style={{ marginLeft: "auto" }} onClick={() => setPage("set")}>Settings</button>
      </div>

      {!vis.length ? <div className="mut">All checks are switched off.</div> : (
        <>
          <div className="ckg" style={{ "--n": vis.length }}>
            {vis.map((d) => {
              const n = count(d.id);
              const on = curId === d.id;
              const pm = cfg.cc[d.id]?.m === "p";
              // Hike flags that look at earlier cycles change as each person's history is read, so
              // the number is only shown once that is done (it used to climb, e.g. 44 to 70).
              const wait = d.id === "hike" && needHist && prev.loading;
              return (
                <div style={{ cursor: "pointer", "--ck-c": ckColor(cfg, d.id) }} key={d.id} className={`tile click${on ? " hl sel" : ""}`} onClick={() => { setSel(d.id); setShow(25); setFltState(null); setFcState(""); }}>
                  <small>{d.title}</small>
                  <b>{wait ? "…" : pm ? `${nScope ? ((n / nScope) * 100).toFixed(1) : 0}%` : n}</b>
                  <div className="mut ck-sub">{wait ? `counting · earlier cycles ${prev.progress.done} of ${prev.progress.total}` : pm ? `${n} of ${nScope} people` : d.id === "promo" ? `${C.promoted} promoted · ${n} fail` : "people to check"}</div>
                </div>
              );
            })}
          </div>

          {OUT ? <HikeChart S={S} hikes={HK ? C.hike : C.bonus} title={HK ? "Hike outliers" : "Bonus outliers"} cfg={cfg} flt={flt} setFlt={setFlt} hx={hx} setHx={(f) => { setHx(f); setShow(25); }} setCfg={setCfg} /> : CKMO[curId] ? <MeasureChart card={curId} S={S} cfg={cfg} flt={flt} setFlt={setFlt} setCfg={setCfg} /> : <CountChart card={curId} S={S} rows={C[curId] || []} cfg={cfg} flt={flt} setFlt={setFlt} setCfg={setCfg} />}
          {HK ? <FlagCards hikes={C.hike} n={nScope} cfg={cfg} fc={fc} setFc={setFc} color={ckColor(cfg, curId)} /> : null}
          {BN ? <BonusFlags items={C.bonus} n={nScope} cfg={cfg} fc={fc} setFc={setFc} color={ckColor(cfg, curId)} /> : null}
          <ExtraCharts card={curId} S={S} rows={C[curId] || []} cfg={cfg} />

          <div className="ck-sec">
            <span className="cap">{cur.title} · {list.length} people</span><span className="ck-line" />
          </div>
          <div className="ck-tool">
            <span className="ck-toolL">
            <label className="ck-cmp"><input type="checkbox" checked={!!cfg.cmp} onChange={(e) => setCompare(e.target.checked)} /> Compare with previous cycles</label>
            {cfg.cmp ? (
              <span className="ck-cmpn">Cycles back <select value={Math.min(cfg.cmpN || 1, 3)} onChange={(e) => set("cmpN", +e.target.value)}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                <span className="mut" style={{ fontSize: 11, marginLeft: 6 }}>{regCycles.length ? `beside Hike %, PB, RB and Total bonus columns (tick them in Columns)` : "No earlier cycles found."}</span></span>
            ) : null}
            </span>
            <span className="ck-gearw">
              <button className="btn" type="button" title="Columns" onClick={() => setGear((g) => !g)}>⚙ Columns</button>
              {gear ? (
                <div className="ck-gear">
                  <div className="mut" style={{ margin: "6px 0 2px" }}>Columns in this table</div>
                  <div className="ck-gear-list" style={{ maxHeight: 150 }}>
                    <label className="ck-chk"><input type="checkbox" checked disabled /> Employee (ID, designation, name)</label>
                    {baseCols.map((c) => (
                      <label className="ck-chk" key={c.k}><input type="checkbox" checked={shown(c.k)} onChange={(e) => tickBase(c.k, e.target.checked)} /> {c.l}</label>
                    ))}
                  </div>
                  <div className="mut" style={{ margin: "4px 0" }}>More columns from the Appraisal Sheet</div>
                  <div className="ck-gear-list">
                    {moreCols.map((c) => (
                      <label className="ck-chk" key={c.k}><input type="checkbox" checked={xsel.includes(c.k)} onChange={(e) => tickCol(c.k, e.target.checked)} /> {c.l}</label>
                    ))}
                  </div>
                  <div style={{ textAlign: "right", marginTop: 6 }}><button className="btn" type="button" onClick={() => setGear(false)}>Done</button></div>
                </div>
              ) : null}
            </span>
          </div>
          {BN ? <div className="ck-counts"><b>{list.length} outliers</b></div> : null}
          {HK ? (
            <div className="ck-counts"><b>{list.length} outliers</b>{Object.keys(flagCount).map((k) => <span className="mut" key={k}>{k}: <b>{flagCount[k]}</b></span>)}</div>
          ) : null}
          {hasFilters ? <div style={{ margin: "0 0 6px" }}><button className="btn" type="button" onClick={() => { setCf({}); setFcState(""); setSort({ k: "", d: 1 }); setShow(25); }}>Clear filters</button></div> : null}

          <div className="tw ck-scroll" ref={twRef} style={{ marginTop: 0 }}>
            <table>
              <thead>
                <tr>
                  {HK ? cols.filter((c) => c.k === "name" || shown(c.k)).map((c) => {
                    const act = ckCfAct(cf[c.k]) || sort.k === c.k;
                    return (
                      <th key={c.k} className={(c.t === "n" ? "n " : "") + (c.k === "name" ? "ck-st" : "")}>
                        <span className="ck-th" style={{ justifyContent: c.t === "n" ? "flex-end" : "space-between" }}>
                          {c.l}
                          <button type="button" data-ckfn={c.k} title="Sort and filter" onClick={(e) => { e.stopPropagation(); setMenu(menu && menu.col.k === c.k ? null : { col: c, rect: e.currentTarget.getBoundingClientRect() }); }}>
                            {FILTER_ICON}{act ? <i /> : null}
                          </button>
                        </span>
                      </th>
                    );
                  }) : (
                    <>
                      <th className="ck-st">Employee</th>{shown("cm") ? <th>Comp Manager</th> : null}{shown("mr") ? <th className="n">Manager Rating</th> : null}{shown("yoe") ? <th className="n">Experience (yrs)</th> : null}{shown("fl") ? <th>{BN ? "Flags" : "What to check"}</th> : null}{(!BN || showRT) && shown("rt") ? <th>Rating and tenure</th> : null}
                    </>
                  )}
                  {xcols.map(xHead)}
                </tr>
              </thead>
              <tbody>
                {!list.length ? <tr><td colSpan={11} className="mut" style={{ padding: 14 }}>No one to check.</td></tr> : null}
                {list.slice(0, show).map((x) => {
                  const p = x.p;
                  const who = (
                    <td className="rl ck-st"><b>{p.id}</b> · {p.desg}<div>{p.name}</div></td>
                  );
                  if (x.hike) {
                    return (
                      <tr className="data" key={p.id || p.name}>
                        {cols.filter((c) => c.k === "name" || shown(c.k)).map((c) => {
                          const r = ckRaw(x, c.k);
                          if (c.k === "name") return <Fragment key={c.k}>{who}</Fragment>;
                          if (c.k === "cm" || c.k === "promo") return <td key={c.k}>{r}</td>;
                          if (c.k === "fl") return <td key={c.k}>{x.tags.map((g, i) => <span className="src o" style={{ marginRight: 4 }} key={i}>{g}</span>)}</td>;
                          if (c.k.charAt(0) === "g" && c.k !== "gm") {
                            const g = x.gs[+c.k.slice(1)];
                            return <td className="n" key={c.k}>{g.v === null ? "–" : <>{g.v.toFixed(1)} <span className="mut">({sg(g.gap, " pts")})</span></>}</td>;
                          }
                          return <td className="n" key={c.k}>{r === null ? "–" : c.k === "mr" ? (r || "–") : r.toFixed(1)}</td>;
                        })}
                        {xcols.map((c) => xCell(c, p))}
                      </tr>
                    );
                  }
                  const tag = x.bad === true ? <span className="src v">Check: does not justify</span> : x.bad === false ? <span className="src o">Looks justified</span> : <span className="mut">{x.note || "–"}</span>;
                  return (
                    <tr className="data" key={p.id || p.name}>
                      {who}{shown("cm") ? <td>{p.cm}</td> : null}{shown("mr") ? <td className="n">{p.mr || "–"}</td> : null}{shown("yoe") ? <td className="n">{p.yoe.toFixed(1)}</td> : null}
                      {shown("fl") ? (
                        <td>
                          {BN ? (
                            <>
                              {(x.tk || []).map((k) => <span className="src o" style={{ marginRight: 4 }} key={k}>{flagName(cfg, "bonus", k, BONUS_FLAGS[k] || "Custom rules")}</span>)}
                              <div className="mut ck-id">{x.why}</div>
                            </>
                          ) : x.why}
                        </td>
                      ) : null}
                      {(!BN || showRT) && shown("rt") ? <td>{tag}</td> : null}
                      {xcols.map((c) => xCell(c, p))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {list.length > show ? <div style={{ marginTop: 8 }}><button className="btn" type="button" onClick={() => setShow((n) => n + 25)}>Show more ({list.length - show} left)</button></div> : null}
          {curId === "promo" ? <div className="mut ck-foot" style={{ marginTop: 8 }}>The check that the new designation fits the grid needs the Designation Master next designation; it is not read here yet.</div> : null}
        </>
      )}

      {menu ? (
        <ColMenu
          col={menu.col}
          rect={menu.rect}
          all={C.hike}
          cf={cf}
          onClose={() => setMenu(null)}
          onApply={(v) => applyCf(menu.col.k, v)}
          onSort={(d) => { setSort({ k: menu.col.k, d }); setMenu(null); setShow(25); }}
          onClear={() => { setCf((o) => { const n = { ...o }; delete n[menu.col.k]; return n; }); setSort((s) => (s.k === menu.col.k ? { k: "", d: 1 } : s)); setMenu(null); setShow(25); }}
        />
      ) : null}
    </div>
  );
}