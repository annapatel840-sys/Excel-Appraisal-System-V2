import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useBudget } from "@/lib/budget-store";
import { useCurrentCycleInfo } from "@/lib/current-cycle";
import { useSelectedLocation } from "@/lib/location-store";
import { useCompareCycles, usePreviousCycleData } from "@/lib/overview-compare";
import { allocationFor, cycleKeyOf, fmtDate, num, storedPercentage } from "@/lib/dashboard-overview";
import { useViewAs } from "@/lib/view-as-store";
import {
  CKCF,
  CKDIMS,
  CKGN,
  CKMO,
  CKMS,
  CKOP,
  CKRANGES,
  CKRF,
  CKROLES,
  FLAG_NAME_FIELDS,
  HIKE_FLAGS,
  MING,
  buildPeople,
  ckAll,
  ckBands,
  ckCfAct,
  ckCfOk,
  ckDv,
  ckOrder,
  ckRaw,
  ckRuleDup,
  ckTxt,
  entryOn,
  getIn,
  hikeColumns,
  loadChecksConfig,
  mean,
  monthsBetween,
  saveChecksConfig,
  setIn,
} from "@/lib/dashboard-checks";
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

/* ---------------- small inputs ---------------- */

// A number that is saved when the field is left (or Enter is pressed).
function NumIn({ value, onCommit, w = 56, step = "any", placeholder }) {
  return (
    <input
      key={String(value)}
      type="number"
      step={step}
      defaultValue={value === undefined || value === null ? "" : value}
      placeholder={placeholder}
      style={{ width: w }}
      onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    />
  );
}
function TextIn({ value, onCommit, w, placeholder, bold, ...rest }) {
  return (
    <input
      key={String(value)}
      type="text"
      defaultValue={value ?? ""}
      placeholder={placeholder}
      style={{ width: w, fontWeight: bold ? 700 : undefined }}
      onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      {...rest}
    />
  );
}
function Sel({ value, options, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
// The parameter a chart is split against (falls back when HR switched it off).
const againstOf = (cfg, card) => {
  const v = cfg.cv[card];
  const dims = CKDIMS.filter((d) => cfg.ag[d[0]]);
  return cfg.ag[v.a] || !dims.length ? v.a : dims[0][0];
};
const Cap = ({ children, style }) => <span className="cap" style={style}>{children}</span>;

/* ---------------- bar charts ---------------- */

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
  const dims = CKDIMS.filter((d) => cfg.ag[d[0]]);
  const a = againstOf(cfg, card);
  const M = CKMS[v.m];
  const ag = CKDIMS.find((d) => d[0] === a) || CKDIMS[0];
  const G = {};
  const order = ckOrder(cfg, a, S);
  S.forEach((p) => {
    const k = ckDv(cfg, p, a);
    (G[k] = G[k] || []).push(M[1](p));
  });
  const rows = order.filter((k) => G[k]).map((k) => {
    const xs = G[k].filter((x) => x !== null);
    return { k, n: G[k].length, ok: xs.length >= MING, val: xs.length ? mean(xs) : null };
  });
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
          {r.ok ? (<><Bar pct={Math.max(2, (r.val / mx) * 100)} /><b className="ck-val">{r.val.toFixed(1)}</b></>) : (<><span className="mut">Under {MING} people</span><span /></>)}
        </div>
      ))}
      <div className="mut ck-foot">Click a bar to list only those people below. Groups under {MING} people are not shown.</div>
    </div>
  );
}

// Counts of the people a custom card lists, split against one parameter.
function CountChart({ card, S, rows, cfg, flt, setFlt, setCfg }) {
  const dims = CKDIMS.filter((d) => cfg.ag[d[0]]);
  const a = againstOf(cfg, card);
  const ag = CKDIMS.find((d) => d[0] === a) || CKDIMS[0];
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
    const ag = CKDIMS.find((d) => d[0] === x.a);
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
function HikeChart({ S, hikes, cfg, flt, setFlt, hx, setHx, setCfg }) {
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
        <Cap>Hike outliers · count of people · tick the names to include</Cap>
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

function FlagCards({ hikes, n, cfg, fc, setFc }) {
  return (
    <>
      <div className="ck-fcards">
        {["promo", "past", "peers"].map((k) => {
          const c = hikes.filter((x) => x.tk.indexOf(k) >= 0).length;
          const on = fc === k;
          return (
            <div key={k} className={`tile click${on ? " hl sel" : ""}`} onClick={() => setFc(on ? "" : k)}>
              <small>{cfg.hk.lbl[k]}</small>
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

/* ---------------- settings ---------------- */

const Chk = ({ path, label, cfg, set }) => (
  <label className="ck-chk">
    <input type="checkbox" checked={!!getIn(cfg, path)} onChange={(e) => set(path, e.target.checked ? 1 : 0)} /> {label}
  </label>
);
const Row = ({ children }) => <div className="ck-row">{children}</div>;
const Card = ({ title, tint, children }) => (
  <div className="ckc"><div className="ckh" style={{ background: tint }}>{title}</div><div className="ckb">{children}</div></div>
);
const numOf = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };

function CondEditor({ c, setCfg }) {
  const edit = (fn) => setCfg((cfg) => ({ ...cfg, custom: cfg.custom.map((x) => (x.id === c.id ? fn({ ...x, conds: x.conds.map((q) => ({ ...q })) }) : x)) }));
  return (
    <>
      <div className="mut" style={{ marginBottom: 4 }}>Count a person when all of these are true</div>
      {c.conds.map((q, i) => (
        <div className="ck-cond" key={i}>
          <Sel value={q.f} options={CKCF.map((x) => [x[0], x[1]])} onChange={(v) => edit((x) => { x.conds[i].f = v; return x; })} />
          <Sel value={q.o} options={CKOP} onChange={(v) => edit((x) => { x.conds[i].o = v; return x; })} />
          <NumIn value={q.v} w={90} onCommit={(v) => { const n = numOf(v); if (n !== null) edit((x) => { x.conds[i].v = n; return x; }); }} />
          {c.conds.length > 1 ? <button className="btn" type="button" onClick={() => edit((x) => { x.conds.splice(i, 1); return x; })}>Remove</button> : null}
        </div>
      ))}
      <button className="btn" type="button" onClick={() => edit((x) => { x.conds.push({ f: "mr", o: ">=", v: 3 }); return x; })}>+ Add condition</button>
    </>
  );
}

function RangeEditor({ k, label, cfg, setCfg }) {
  const c = cfg.cuts[k];
  const [nv, setNv] = useState("");
  const put = (arr) => setCfg((x) => setIn(x, `cuts.${k}`, arr), true);
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>{label}</div>
      <div className="mut" style={{ marginBottom: 6 }}>{ckBands(cfg, k).join(" · ")}</div>
      <div className="ck-row" style={{ gap: 8 }}>
        {c.map((v, i) => (
          <span className="ck-cut" key={`${v}-${i}`}>
            {v}
            {c.length > 1 ? <button type="button" onClick={() => put(c.filter((_, j) => j !== i))}>✕</button> : null}
          </span>
        ))}
        <input type="number" step="any" value={nv} placeholder="new" onChange={(e) => setNv(e.target.value)} style={{ width: 90 }} />
        <button className="btn" type="button" onClick={() => { const v = parseFloat(nv); if (Number.isFinite(v) && !c.includes(v)) put([...c, v].sort((a, b) => a - b)); setNv(""); }}>+ Add</button>
      </div>
    </div>
  );
}

function CardsSettings({ cfg, set, setCfg, ui, role }) {
  const addCard = () =>
    setCfg((c) => {
      const n = c.cn + 1;
      const id = `c${n}`;
      return {
        ...c,
        cn: n,
        custom: [...c.custom, { id, conds: [{ f: "hk", o: "<=", v: 2 }] }],
        cards: [...c.cards, { id, title: `New card ${n}` }],
        on: { ...c.on, [id]: 1 },
        cc: { ...c.cc, [id]: { m: "n" } },
        cv: { ...c.cv, [id]: { m: "", a: "mr" } },
      };
    });
  const delCard = (id) => {
    setCfg((c) => {
      const drop = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== id));
      return { ...c, custom: c.custom.filter((q) => q.id !== id), cards: c.cards.filter((q) => q.id !== id), on: drop(c.on), cc: drop(c.cc), cv: drop(c.cv), xc: drop(c.xc) };
    });
    if (ui.sel === id) ui.setSel("hike");
  };
  return (
    <>
      <Card title="Cards to show" tint="#e0e7ff">
        <div className="mut" style={{ marginBottom: 6 }}>Tick to show, edit the name, choose the metric</div>
        {cfg.cards.map((d) => {
          const k = d.id;
          const c = cfg.cc[k];
          const cust = cfg.custom.find((q) => q.id === k);
          return (
            <div className="ck-sub-card" key={k}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="checkbox" checked={!!cfg.on[k]} onChange={(e) => set(`on.${k}`, e.target.checked ? 1 : 0)} />
                <TextIn value={d.title} onCommit={(v) => { const t = v.trim(); if (t) setCfg((x) => ({ ...x, cards: x.cards.map((q) => (q.id === k ? { ...q, title: t } : q)) })); }} bold w="100%" />
              </div>
              <div style={{ marginTop: 6 }}>
                <label>Metric <Sel value={c.m} options={[["n", "Count of people"], ["p", "% of people in scope"]]} onChange={(v) => set(`cc.${k}.m`, v)} /></label>
              </div>
              {k === "hike" ? (
                <>
                  <div className="mut" style={{ margin: "6px 0 2px" }}>Counts a person who has any of</div>
                  {HIKE_FLAGS.map((f) => <Chk key={f[0]} path={`cc.hike.f.${f[0]}`} label={f[1]} cfg={cfg} set={set} />)}
                </>
              ) : null}
              {cust ? <div style={{ marginTop: 12 }}><CondEditor c={cust} setCfg={setCfg} /></div> : null}
              <div style={{ marginTop: 12 }}>
                <div className="mut">Extra charts (counts of people to check)</div>
                {(cfg.xc[k] || []).map((x, i) => (
                  <div className="ck-cond" key={i}>
                    <Sel value={x.a} options={CKDIMS.map((q) => [q[0], `By ${q[1]}`])} onChange={(v) => setCfg((o) => setIn(o, `xc.${k}.${i}.a`, v))} />
                    <button className="btn" type="button" onClick={() => setCfg((o) => setIn(o, `xc.${k}`, (o.xc[k] || []).filter((_, j) => j !== i)))}>Remove</button>
                  </div>
                ))}
                <button className="btn" type="button" onClick={() => setCfg((o) => setIn(o, `xc.${k}`, [...(o.xc[k] || []), { a: "mr" }]))}>+ Add chart</button>
              </div>
              {cust ? <div style={{ marginTop: 12 }}><button className="btn" type="button" onClick={() => delCard(k)}>Remove this card</button></div> : null}
            </div>
          );
        })}
        <button className="btn" type="button" onClick={addCard} style={{ marginTop: 4 }}>+ Add card</button>
      </Card>
      <Card title="Chart options" tint="#d9f5e8">
        <div className="mut" style={{ marginBottom: 4 }}>Parameters offered in Against</div>
        {CKDIMS.map((d) => <Chk key={d[0]} path={`ag.${d[0]}`} label={d[1]} cfg={cfg} set={set} />)}
        {CKRANGES.map((d) => <RangeEditor key={d[0]} k={d[0]} label={d[1]} cfg={cfg} setCfg={setCfg} />)}
      </Card>
    </>
  );
}

function GuideSettings({ cfg, set, people, defaults }) {
  const H = cfg.hk;
  const tes = Array.from(new Set(people.map((p) => p.te))).sort();
  const cms = Array.from(new Set(people.map((p) => p.cm))).sort();
  const fmt = (v) => (v === null || v === undefined || !Number.isFinite(v) ? "" : v.toFixed(1));
  const cmDef = (cm) => { const p = people.find((x) => x.cm === cm); return p ? fmt(p.bp) : ""; };
  // Read-only: the value is the budget % worked out from the Budget Master, not typed in.
  const ro = (v) => <input type="text" readOnly tabIndex={-1} className="ck-ro" value={v} placeholder="–" aria-readonly="true" />;
  return (
    <>
      <Card title="Guideline each role checks against" tint="#dbeafe">
        {CKROLES.map(([rid, rl]) => (
          <div key={rid} style={{ marginBottom: 8 }}>
            <b>{rl}</b>
            {CKGN.map((g) => <Chk key={g[0]} path={`hk.gl.${rid}.${g[0]}`} label={g[1]} cfg={cfg} set={set} />)}
          </div>
        ))}
        {CKROLES.some(([rid]) => H.gl[rid].fixed) ? <label>Fixed % <NumIn value={H.fixed} onCommit={(v) => { const n = numOf(v); if (n !== null) set("hk.fixed", n); }} /></label> : null}
      </Card>
      <Card title="Guideline % (set by HR)" tint="#dbeafe">
        <div className="mut" style={{ marginBottom: 8 }}>Each guideline is the budget % applied, filled in automatically. These values are read only.</div>
        <div style={{ marginBottom: 8 }}><label><b>Organisation guideline</b> {ro(fmt(defaults.org))} %</label></div>
        <div style={{ marginBottom: 8 }}>
          <b>Tech ED guideline</b> (given by HR)
          {tes.map((n) => <div key={n} style={{ margin: "3px 0" }}><label>{n} {ro(fmt(defaults.te[n]))} %</label></div>)}
        </div>
        <div>
          <b>Comp Manager guideline</b> (given by Tech ED)
          {cms.map((n) => <div key={n} style={{ margin: "3px 0" }}><label>{n} {ro(cmDef(n))} %</label></div>)}
        </div>
      </Card>
    </>
  );
}

// The flag set-up, one accordion per card.
function FlagsSettings({ cfg, set, setCfg, ui, designations }) {
  const H = cfg.hk;
  const cycles = ui.regCycles;
  const nm = (k, l) => (
    <div style={{ marginTop: 8 }}><label>{l} <TextIn value={H.lbl[k]} w={190} onCommit={(v) => set(`hk.lbl.${k}`, v)} /></label></div>
  );
  const num_ = (path, v, w) => <NumIn value={v} w={w} onCommit={(x) => { const n = numOf(x); if (n !== null) set(path, n); }} />;
  const peN = CKDIMS.filter((d) => H.pe.d[d[0]]).map((d) => d[1]).join(", ") || "none";
  const cuts = (
    <div style={{ marginTop: 6 }}>
      <label>Experience bands (cut points) <TextIn value={cfg.cuts.exp.join(", ")} w={90} onCommit={(v) => {
        const a = v.split(",").map((x) => parseFloat(x)).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
        if (a.length) setCfg((c) => setIn(c, "cuts.exp", a), true);
      }} /></label>
    </div>
  );
  const pastName = cycles.find((c) => c.key === H.past)?.name;
  const pastSel = (
    <div>
      <select value={H.past} onChange={(e) => set("hk.past", e.target.value)}>
        <option value="">Pick appraisal cycle</option>
        {cycles.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
      </select>
    </div>
  );

  const rulesBody = (
    <>
      {ui.rmsg ? <div className="ck-err">{ui.rmsg}</div> : null}
      {H.rules.length ? H.rules.map((r, i) => {
        const change = (k, v) => {
          const c = { n: r.n, f: r.f, o: r.o, v: r.v, h: r.h, hv: r.hv };
          c[k] = k === "n" ? v : k === "v" || k === "hv" ? (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0) : v;
          const er = ckRuleDup(H.rules, c, i);
          if (er) { ui.setRmsg(er); return; }
          ui.setRmsg("");
          setCfg((x) => setIn(x, `hk.rules.${i}`, c));
        };
        return (
          <div className="ck-rule" key={i}>
            <div style={{ marginBottom: 6 }}><TextIn value={r.n || ""} placeholder="Rule name (e.g. Top rating, low hike)" w="100%" bold onCommit={(v) => change("n", v)} /></div>
            <div>When <Sel value={r.f} options={CKRF} onChange={(v) => change("f", v)} /> <Sel value={r.o} options={[[">=", "is at least"], ["<=", "is at most"]]} onChange={(v) => change("o", v)} /> <NumIn value={r.v} w={56} onCommit={(v) => change("v", v)} /></div>
            <div style={{ marginTop: 4 }}>flag hike <Sel value={r.h} options={[["<", "below"], [">", "above"]]} onChange={(v) => change("h", v)} /> <NumIn value={r.hv} w={56} onCommit={(v) => change("hv", v)} /> %
              <button className="btn" type="button" style={{ float: "right", padding: "2px 8px" }} onClick={() => setCfg((x) => setIn(x, "hk.rules", x.hk.rules.filter((_, j) => j !== i)))}>Remove</button></div>
          </div>
        );
      }) : <div className="mut" style={{ marginBottom: 6 }}>No extra rules.</div>}
      <button className="btn" type="button" onClick={() => {
        let made = null;
        const vs = [4, 3, 5, 2, 1, 6, 7, 8, 9, 10];
        for (let fi = 0; fi < CKRF.length && !made; fi += 1) for (let vi = 0; vi < vs.length && !made; vi += 1) {
          const c = { n: "", f: CKRF[fi][0], o: ">=", v: vs[vi], h: "<", hv: 5 };
          if (!ckRuleDup(H.rules, c, -1)) made = c;
        }
        if (made) setCfg((x) => setIn(x, "hk.rules", [...x.hk.rules, made]));
        ui.setRmsg("");
      }}>+ Add rule</button>
    </>
  );

  const desgs = designations;
  const F = (id, name, sum, on, body) => ({ id, name, sum, on, body });
  const LIB = {
    hike: [
      F("gd", "Above or below guideline", `more than ${H.gdN} pts off the guideline`, "hk.gdOn", <><label>Flag when hike differs from a guideline by more than {num_("hk.gdN", H.gdN, 56)} pts</label>{nm("above", "Name when above")}{nm("below", "Name when below")}</>),
      F("pn", "Promoted, no hike", `hike at or below ${H.pnN}%`, "hk.pnOn", <><label>Hike % at or below {num_("hk.pnN", H.pnN, 56)}</label>{nm("promo", "Name")}</>),
      F("pa", "Hike above own past", H.past === "" ? "no cycle picked" : `vs ${pastName || H.past}, more than ${H.pastN} pts`, "hk.paOn", (
        <>
          {pastSel}
          <div className="mut" style={{ margin: "4px 0" }}>Nothing picked, so this flag is not checked.</div>
          <label>Hike above own past by more than {num_("hk.pastN", H.pastN, 56)} pts</label>
          {nm("past", "Name")}
        </>
      )),
      F("pe", "Hike far from peers", `peers: same ${peN}; ${H.pe.sd} SD`, "hk.peOn", (
        <>
          <div className="cap" style={{ marginBottom: 4 }}>Peers are people with the same</div>
          {CKDIMS.map((d) => <Chk key={d[0]} path={`hk.pe.d.${d[0]}`} label={d[1]} cfg={cfg} set={set} />)}
          <div style={{ marginTop: 8 }}><label>Smallest peer group {num_("hk.pe.min", H.pe.min, 56)} people</label></div>
          {cuts}
          <div style={{ marginTop: 6 }}><label>Standard deviations from peers {num_("hk.pe.sd", H.pe.sd, 56)}</label></div>
          {nm("peers", "Name")}
        </>
      )),
      F("ru", "Custom rules", `${H.rules.length} rule${H.rules.length === 1 ? "" : "s"}`, null, rulesBody),
    ],
    bonus: [
      F("mb", "Multiple bonuses given", `at least ${cfg.minTypes} types`, null, (
        <>
          <div><Chk path="types.pb" label="PB" cfg={cfg} set={set} /><Chk path="types.rb" label="RB" cfg={cfg} set={set} /><Chk path="types.ex" label="Exceptional" cfg={cfg} set={set} /></div>
          <div style={{ marginTop: 6 }}><label>Flag when at least {num_("minTypes", cfg.minTypes, 44)} are given</label></div>
        </>
      )),
      F("rr", "Rationale required", "note when none is captured", "needRat", <div className="mut">Adds a "rationale required" note on every listed person.</div>),
    ],
    pb: [
      F("hi", "PB above last year's target", `over ${cfg.hi}%`, null, <label>PB over {num_("hi", cfg.hi, 60)}% of last year's target</label>),
      F("lo", "PB below last year's target", `under ${cfg.lo}%`, null, <label>PB under {num_("lo", cfg.lo, 60)}% of last year's target</label>),
      F("rt", "PB does not fit the rating", `high PB at rating ${cfg.loRat} or lower`, null, (
        <>
          <div><label>High PB does not fit a rating of {num_("loRat", cfg.loRat, 44)} or lower</label></div>
          <div style={{ marginTop: 6 }}><label>Low PB does not fit {num_("hiRat", cfg.hiRat, 44)} or higher</label></div>
        </>
      )),
    ],
    promo: [
      F("pr", "Rating below minimum", `below ${cfg.promoRat}`, null, <label>Minimum rating {num_("promoRat", cfg.promoRat, 44)}</label>),
      F("yy", "Under minimum years in role", `min ${cfg.promoYrs} yr`, null, (
        <>
          <div className="mut" style={{ marginBottom: 4 }}>Designations that need minimum years in the role</div>
          {desgs.map((d) => (
            <label className="ck-chk" key={d}>
              <input type="checkbox" checked={entryOn(cfg, d)} onChange={(e) => setCfg((c) => ({ ...c, entry: { ...Object.fromEntries(desgs.map((x) => [x, entryOn(c, x) ? 1 : 0])), [d]: e.target.checked ? 1 : 0 } }))} /> {d}
            </label>
          ))}
          <div style={{ marginTop: 6 }}><label>Minimum years {num_("promoYrs", cfg.promoYrs, 44)}</label></div>
        </>
      )),
      F("gp", "Too soon since last promotion", cfg.minGap > 0 ? `under ${cfg.minGap} months` : "off", null, (
        <>
          <label>Minimum months since last promotion {num_("minGap", cfg.minGap, 52)} <span className="mut">(0 = off)</span></label>
          <div className="mut" style={{ marginTop: 4 }}>Last promotion = the latest earlier cycle in which the designation changed.</div>
        </>
      )),
      F("al", "List all promoted people", "not only those failing", "promoAll", <div className="mut">When on, everyone promoted is listed, with failing ones marked.</div>),
    ],
    next: [
      F("nr", "Allocated PB outside the range", `over ${cfg.hi}% or under ${cfg.lo}%`, null, (
        <>
          <div><label>Allocated PB over {num_("hi", cfg.hi, 60)}% of next-year target</label></div>
          <div style={{ marginTop: 6 }}><label>under {num_("lo", cfg.lo, 60)}%</label></div>
          <div className="mut" style={{ marginTop: 4 }}>New targets are always listed.</div>
        </>
      )),
    ],
    none: [
      F("nh", "No hike and no PB", `both under ${cfg.noRew}%`, null, (
        <>
          <label>No reward when hike and PB are both under {num_("noRew", cfg.noRew, 52)}%</label>
          <div style={{ marginTop: 6 }}><label>Rating that does not justify: {num_("hiRat", cfg.hiRat, 44)} or higher</label></div>
        </>
      )),
      F("rl", "Reward lower than last cycle", "total reward below last cycle", "red", <div className="mut">Flags anyone whose total reward is below last cycle.</div>),
    ],
  };
  cfg.custom.forEach((c) => {
    LIB[c.id] = [F("cd", "Condition", `${c.conds.length} condition${c.conds.length > 1 ? "s" : ""}`, null, <CondEditor c={c} setCfg={setCfg} />)];
  });
  return cfg.cards.map((d) => (
    <details key={d.id} open={!!ui.fo[d.id]} onToggle={(e) => { const o = e.currentTarget.open; if (!!ui.fo[d.id] !== o) ui.setFo((f) => ({ ...f, [d.id]: o ? 1 : 0 })); }} style={{ marginBottom: 12 }}>
      <summary>{d.title}</summary>
      {(LIB[d.id] || []).map((fl) => {
        const key = `${d.id}:${fl.id}`;
        const open = ui.fx === key;
        return (
          <div className="ck-flag" key={key}>
            <div className="ck-fh" style={{ background: open ? "#E6EEF8" : "#fff" }} onClick={() => ui.setFx(open ? "" : key)}>
              {fl.on ? <input type="checkbox" checked={!!getIn(cfg, fl.on)} onClick={(e) => e.stopPropagation()} onChange={(e) => set(fl.on, e.target.checked ? 1 : 0)} /> : <span style={{ width: 13 }} />}
              <b>{fl.name}</b>
              <span className="mut" style={{ fontSize: 12 }}>{fl.sum}</span>
              <span style={{ marginLeft: "auto", color: "#6b7280" }}>{open ? "▾" : "▸"}</span>
            </div>
            {open ? <div className="ck-fb">{fl.body}</div> : null}
          </div>
        );
      })}
    </details>
  ));
}

const PAGE_TABS = [["cards", "What to show"], ["guide", "Guidelines"], ["flags", "Flag set up"]];

function SettingsPage(props) {
  const { ui, onBack } = props;
  const pt = ui.ptab;
  return (
    <>
      <div className="ck-sethead">
        <button className="btn" type="button" onClick={onBack}>← Back to Review checks</button>
        <span className="ck-settitle">Dashboard settings</span>
      </div>
      <div className="ck-ptabs">
        {PAGE_TABS.map(([k, l]) => (
          <button key={k} type="button" className={pt === k ? "on" : ""} onClick={() => ui.setPtab(k)}>{l}</button>
        ))}
      </div>
      <div className={`cks${pt === "flags" ? "" : " ck-two"}`}>
        {pt === "flags" ? <FlagsSettings {...props} /> : null}
        {pt === "cards" ? <CardsSettings {...props} /> : null}
        {pt === "guide" ? <GuideSettings {...props} /> : null}
      </div>
    </>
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
  const [ptab, setPtab] = useState("cards");
  const [fx, setFx] = useState("");
  const [fo, setFo] = useState({ hike: 1 });
  const [rmsg, setRmsg] = useState("");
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

  const needHist = !!(cfg.on.promo || (cfg.on.none && cfg.red) || (cfg.on.hike && cfg.hk.paOn && cfg.hk.past !== "") || (cfg.on.bonus && cfg.types.ex));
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
    () => buildPeople(rows, { historyOf: prev.historyOf, regCycles, excCycles, cmPct }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, regCycles, excCycles, cmPct, prev.progress.done, needHist],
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

  const C = useMemo(
    () => ckAll(cfg, people, { roleId, defaults, lastPromo }),
    [cfg, people, roleId, defaults, lastPromo],
  );

  const designations = useMemo(() => Array.from(new Set(people.map((p) => p.desg).filter((d) => d && d !== "Unassigned"))).sort(), [people]);

  /* cards, current card, list */
  const vis = cfg.cards.filter((d) => cfg.on[d.id]);
  const curId = cfg.on[sel] ? sel : vis[0]?.id;
  const cur = cfg.cards.find((d) => d.id === curId);
  const HK = curId === "hike";
  const cols = useMemo(() => (HK ? hikeColumns(cfg, roleId) : []), [HK, cfg, roleId]);

  const listAll = C[curId] || [];
  const list = useMemo(() => {
    let L = listAll.filter((x) => {
      if (HK && fc && x.tk.indexOf(fc) < 0) return false;
      if (HK && (hx.te[x.p.te] || hx.cm[x.p.cm])) return false;
      if (!flt) return true;
      if (HK) { const f = flt.split(":"); return x.p[f[0]] === f.slice(1).join(":"); }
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
  }, [listAll, HK, fc, hx, flt, cfg, curId, cols, cf, sort]);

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
            { header: "Rating", value: (x) => common(x).mr || "" },
            { header: "Experience (yrs)", value: (x) => Number(common(x).tot.toFixed(1)), numFmt: "0.0" },
            { header: "What to check", value: (x) => x.why },
            { header: "Rating and tenure", value: (x) => (x.bad === true ? "Check: does not justify" : x.bad === false ? "Looks justified" : x.note || "") },
          ];
      return { filename: `Review_checks_${(cur?.title || "").replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}`, sheetName: cur?.title || "Review checks", columns, rows: list };
    };
    return () => { exportRef.current = null; };
  }, [exportRef, HK, cols, list, cur]);

  const applyCf = (k, v) => {
    setCf((o) => { const n = { ...o }; if (ckCfAct(v)) n[k] = v; else delete n[k]; return n; });
    setShow(25);
    setMenu(null);
  };

  /* ---- settings page ---- */
  if (page === "set") {
    return (
      <div className="ovw ckx">
        <SettingsPage
          cfg={cfg} set={set} setCfg={setCfg} people={people} defaults={defaults} designations={designations} role={roleId}
          ui={{ ptab, setPtab, fx, setFx, fo, setFo, rmsg, setRmsg, sel, setSel, regCycles }}
          onBack={() => setPage("")}
        />
      </div>
    );
  }

  const S = people;
  const nScope = S.length;
  const count = (id) =>
    id === "promo" ? C.promo.filter((x) => x.bad).length
      : id === "hike" ? C.hike.filter((x) => x.tk.some((k) => cfg.cc.hike.f[k])).length
        : (C[id] || []).length;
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
              return (
                <div key={d.id} className={`tile click${on ? " hl sel" : ""}`} onClick={() => { setSel(d.id); setShow(25); setFltState(null); setFcState(""); }}>
                  <small>{d.title}</small>
                  <b>{pm ? `${nScope ? ((n / nScope) * 100).toFixed(1) : 0}%` : n}</b>
                  <div className="mut ck-sub">{pm ? `${n} of ${nScope} people` : d.id === "promo" ? `${C.promoted} promoted · ${n} fail` : "people to check"}</div>
                </div>
              );
            })}
          </div>

          {HK ? <HikeChart S={S} hikes={C.hike} cfg={cfg} flt={flt} setFlt={setFlt} hx={hx} setHx={(f) => { setHx(f); setShow(25); }} setCfg={setCfg} /> : CKMO[curId] ? <MeasureChart card={curId} S={S} cfg={cfg} flt={flt} setFlt={setFlt} setCfg={setCfg} /> : <CountChart card={curId} S={S} rows={C[curId] || []} cfg={cfg} flt={flt} setFlt={setFlt} setCfg={setCfg} />}
          {HK ? <FlagCards hikes={C.hike} n={nScope} cfg={cfg} fc={fc} setFc={setFc} /> : null}
          <ExtraCharts card={curId} S={S} rows={C[curId] || []} cfg={cfg} />

          <div className="ck-sec"><span className="cap">{cur.title} · {list.length} people</span><span className="ck-line" /></div>
          {HK ? (
            <div className="ck-counts"><b>{list.length} outliers</b>{Object.keys(flagCount).map((k) => <span className="mut" key={k}>{k}: <b>{flagCount[k]}</b></span>)}</div>
          ) : null}
          {hasFilters ? <div style={{ margin: "0 0 6px" }}><button className="btn" type="button" onClick={() => { setCf({}); setFcState(""); setSort({ k: "", d: 1 }); setShow(25); }}>Clear filters</button></div> : null}

          <div className="tw" style={{ marginTop: 0 }}>
            <table>
              <thead>
                <tr>
                  {HK ? cols.map((c) => {
                    const act = ckCfAct(cf[c.k]) || sort.k === c.k;
                    return (
                      <th key={c.k} className={c.t === "n" ? "n" : ""}>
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
                      <th>Employee</th><th>Comp Manager</th><th className="n">Rating</th><th className="n">Experience (yrs)</th><th>What to check</th><th>Rating and tenure</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {!list.length ? <tr><td colSpan={11} className="mut" style={{ padding: 14 }}>No one to check.</td></tr> : null}
                {list.slice(0, show).map((x) => {
                  const p = x.p;
                  const who = (
                    <td className="rl">{p.name}<div className="mut ck-id">{p.id} · {p.desg}</div></td>
                  );
                  if (x.hike) {
                    return (
                      <tr className="data" key={p.id || p.name}>
                        {cols.map((c) => {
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
                      </tr>
                    );
                  }
                  const tag = x.bad === true ? <span className="src v">Check: does not justify</span> : x.bad === false ? <span className="src o">Looks justified</span> : <span className="mut">{x.note || "–"}</span>;
                  return (
                    <tr className="data" key={p.id || p.name}>
                      {who}<td>{p.cm}</td><td className="n">{p.mr || "–"}</td><td className="n">{p.yoe.toFixed(1)}</td><td>{x.why}</td><td>{tag}</td>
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