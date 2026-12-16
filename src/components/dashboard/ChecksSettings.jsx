import { Fragment, useMemo, useState } from "react";

import {
  CKCF,
  CKGN,
  CKJOIN,
  CKMSA,
  CKMSR,
  CKOP,
  CKRANGES,
  CKPSRC,
  CKROLES,
  UNITS,
  ckBands,
  ckDv,
  ckOrder,
  ckPu,
  ckRgPut,
  ckRsOut,
  ckRuleDup,
  dimsOf,
  entryOn,
  flagName,
  getIn,
  numGet,
  paramCands,
  paramGuess,
  paramUsed,
  pastKeys,
  rfOf,
  setIn,
} from "@/lib/dashboard-checks";

/* The Dashboard2 settings page. Cards and flags: one tab per card, its flags on the left,
   the one picked (a flag, or the card itself) on the right. Charts, Parameters and
   Guidelines are further tabs. Everything is saved per location by the screen. */

/* ---------------- small inputs ---------------- */

// A number that is saved when the field is left (or Enter is pressed).
export function NumIn({ value, onCommit, w = 56, step = "any", placeholder }) {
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
export function TextIn({ value, onCommit, w, placeholder, bold, ...rest }) {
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
export function Sel({ value, options, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
const numOf = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
const Chk = ({ path, label, cfg, set }) => (
  <label className="ck-chk">
    <input type="checkbox" checked={!!getIn(cfg, path)} onChange={(e) => set(path, e.target.checked ? 1 : 0)} /> {label}
  </label>
);
const Card = ({ title, tint, children }) => (
  <div className="ckc"><div className="ckh" style={{ background: tint }}>{title}</div><div className="ckb">{children}</div></div>
);

/* ---------------- legacy "when all of these are true" cards ---------------- */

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

/* ---------------- range table: a min and max (or one number) for each group ---------------- */

function RangeTable({ st, S, cfg, guide, onPut }) {
  const nu = (st.m || "range") === "num";
  const dn = st.by === "all" ? "Everyone" : (dimsOf(cfg).find((d) => d[0] === st.by) || [0, st.by])[1];
  const cols = nu ? "minmax(170px,1.2fr) 80px 140px minmax(220px,1.6fr)" : "minmax(170px,1.2fr) 80px 110px 110px minmax(220px,1.6fr)";
  const labels = ckOrder(cfg, st.by, S);
  const cell = (lab, j, ph) => {
    const v = (st.rg || {})[lab] || [];
    const shown = j === 1 ? v[1] : v[0];
    return (
      <input
        key={`${lab}|${j}|${v[0]}|${v[1]}`}
        type="number"
        step="any"
        placeholder={ph}
        defaultValue={Number.isFinite(shown) && (j === 2 || Number.isFinite(v[j])) ? shown : ""}
        onBlur={(e) => onPut(lab, j, e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      />
    );
  };
  return (
    <div className="ck-rgt">
      <div className="ck-rgr hd" style={{ gridTemplateColumns: cols }}>
        <span>{dn}</span><span className="n">People</span>
        {nu ? <span className="n">Number %</span> : <><span className="n">Min %</span><span className="n">Max %</span></>}
        <span>Outside · count and %</span>
      </div>
      {labels.map((lab, k) => {
        const rows = S.filter((p) => ckDv(cfg, p, st.by) === lab);
        let lo = 0;
        let hi = 0;
        let has = false;
        rows.forEach((p) => {
          if (((st.rg || {})[lab] && Number.isFinite(st.rg[lab][0]) && Number.isFinite(st.rg[lab][1])) || (st.by === "mr" && guide && guide[p.mr])) has = true;
          const t = ckRsOut(cfg, st, p, guide);
          if (t === "lo") lo += 1; else if (t === "hi") hi += 1;
        });
        const o = lo + hi;
        const n = rows.length;
        return (
          <div className={`ck-rgr${k % 2 ? " alt" : ""}`} style={{ gridTemplateColumns: cols }} key={lab}>
            <b className="rl">{lab}</b>
            <span className="n">{n.toLocaleString("en-IN")}</span>
            {nu ? <span className="in">{cell(lab, 2, "e.g. 6")}</span> : <><span className="in">{cell(lab, 0, "min %")}</span><span className="in">{cell(lab, 1, "max %")}</span></>}
            <span>
              {has ? <><b>{o.toLocaleString("en-IN")}</b> of {n.toLocaleString("en-IN")} · <b>{n ? ((o / n) * 100).toFixed(2) : "0.00"}%</b> <span className="mut">({lo} below · {hi} above)</span></> : <span className="mut">Not set</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- the settings page ---------------- */

const FLAG_TOKEN = { nr: "out", ru: "rule", cr: "rule" };

export function ChecksSettings({ cfg, set, setCfg, people, defaults, designations, regCycles, guide, onBack }) {
  const [ptab, setPtab] = useState("flags");
  const [fx, setFx] = useState("card:hike");
  const [rmsg, setRmsg] = useState("");
  const [pmsg, setPmsg] = useState("");
  const H = cfg.hk;
  const dims = useMemo(() => dimsOf(cfg), [cfg]);
  const num_ = (path, v, w) => <NumIn value={v} w={w} onCommit={(x) => { const n = numOf(x); if (n !== null) set(path, n); }} />;
  const dname = (k) => (k === "all" ? "Everyone" : (dims.find((d) => d[0] === k) || [0, k])[1]);
  const byOptions = [["all", "Everyone"], ...dims.map((d) => [d[0], d[1]])];

  /* ---- rules (Hike keeps its own list, every other card has one in cfg.cr) ---- */
  const getList = (card) => (card === "hike" ? H.rules : (cfg.cr || {})[card] || []);
  const putList = (card, next) => setCfg((x) => (card === "hike" ? setIn(x, "hk.rules", next) : setIn(x, "cr", { ...(x.cr || {}), [card]: next })));
  const msList = (card) => CKMSA[card] || Object.keys(CKMSR);

  const msOfRule = (card, r) => r.ms || msList(card)[0];
  const changeRule = (card, i, k, v) => {
    const list = getList(card);
    const r = list[i];
    const c = { ...r, ms: msOfRule(card, r) };
    c[k] = k === "n" || k === "ms" || k === "f" || k === "o" || k === "h" || k === "hk" || k === "d" || k === "by" || k === "m" || k === "cj" ? v : Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0;
    if (k === "by") c.rg = {};
    const er = ckRuleDup(list, c, i);
    if (er) { setRmsg(er); return; }
    setRmsg("");
    putList(card, list.map((q, j) => (j === i ? c : q)));
  };
  // A fresh rule of one kind. Every custom rule is a sub card of its own and holds this one rule only.
  const makeRule = (card, kind, name, keep) => {
    const list = getList(card);
    const ms = (keep && keep.ms) || msList(card)[0];
    const base = keep && keep.off ? { off: keep.off } : {};
    if (kind === "r") return { ...base, n: name, t: "r", by: "mr", m: "range", d: "both", tl: 0, rg: {}, ms };
    const rf = rfOf(cfg);
    const vs = [4, 3, 5, 2, 1, 6, 7, 8, 9, 10];
    for (let fi = 0; fi < rf.length; fi += 1) for (let vi = 0; vi < vs.length; vi += 1) {
      const c = { ...base, n: name, f: rf[fi][0], o: ">=", v: vs[vi], h: "<", hv: 5, ms, ...(card === "hike" ? { hk: "num" } : {}) };
      if (!ckRuleDup(list.filter((q) => q !== keep), c, -1)) return c;
    }
    return null;
  };
  const nextRuleName = (card) => {
    const used = new Set(getList(card).map((r) => (r.n || "").trim().toLowerCase()));
    let k = getList(card).length + 1;
    while (used.has(`custom rule ${k}`)) k += 1;
    return `Custom rule ${k}`;
  };
  const addRule = (card) => {
    const made = makeRule(card, "s", nextRuleName(card));
    if (!made) return;
    setRmsg("");
    const at = getList(card).length;
    putList(card, [...getList(card), made]);
    setFx(`${card}:ru${at}`);
  };
  const isRuleFl = (fl) => /^ru\d+$/.test(fl.id);
  const ruleIx = (fl) => parseInt(fl.id.slice(2), 10);

  const ruleBody = (card, i) => {
    const r = getList(card)[i];
    const ma = msList(card);
    const msOf = (x) => msOfRule(card, x);
    const change = (idx, k, v) => changeRule(card, idx, k, v);
    const metric = (x, idx) => (ma.length > 1 ? <Sel value={msOf(x)} options={ma.map((k) => [k, CKMSR[k]])} onChange={(v) => change(idx, "ms", v)} /> : card === "hike" ? "hike" : CKMSR[ma[0]]);
    const kind = r.t === "r" ? "r" : "s";
    const remove = () => { setRmsg(""); putList(card, getList(card).filter((_, j) => j !== i)); setFx(`card:${card}`); };
    return (
      <>
        <div className="ckseg">
          {[["s", "Single number rule"], ["r", "Range rule"]].map(([k, l]) => (
            <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => {
              if (kind === k) return;
              const made = makeRule(card, k, r.n || "", r);
              if (made) { setRmsg(""); putList(card, getList(card).map((q, j) => (j === i ? made : q))); }
            }}>{l}</button>
          ))}
        </div>
        {rmsg ? <div className="ck-err">{rmsg}</div> : null}
        {r.t === "r" ? (
          <div className="ck-rule">
            <div className="ck-line2">
              When <Sel value={r.by} options={byOptions} onChange={(v) => change(i, "by", v)} /> is in a range, flag {metric(r, i)}
              <Sel value={r.d || "both"} options={[["both", "outside"], ["lo", "below"], ["hi", "above"]]} onChange={(v) => change(i, "d", v)} /> the range, allow
              <NumIn value={+r.tl || 0} w={56} onCommit={(v) => change(i, "tl", v)} /> pts either way
              <button className="btn" type="button" style={{ marginLeft: "auto", padding: "2px 8px" }} onClick={remove}>Remove</button>
            </div>
            {numGet(cfg, r.by) && cfg.cuts[r.by] ? (
              <div style={{ margin: "8px 0" }}>
                <label>{dname(r.by)} ranges (cut points) <TextIn value={cfg.cuts[r.by].join(", ")} w={120} onCommit={(v) => {
                  const a = v.split(",").map((x) => parseFloat(x)).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
                  if (a.length) setCfg((x) => setIn(x, `cuts.${r.by}`, a), true);
                }} /></label>
              </div>
            ) : null}
            <RangeTable st={{ ...r, ms: msOf(r) }} S={people} cfg={cfg} guide={guide} onPut={(lab, j, v) => putList(card, getList(card).map((q, q2) => (q2 === i ? { ...q, rg: ckRgPut(q.rg, lab, j, v) } : q)))} />
            {r.by === "mr" && msOf(r) === "hk" ? <div className="mut" style={{ marginTop: 4 }}>A rating left blank uses the Dashboard guidance range for your role, if one is set.</div> : <div className="mut" style={{ marginTop: 4 }}>A group left blank is not checked.</div>}
          </div>
        ) : (
          <div className="ck-rule">
            <div className="ck-line2">
              When <Sel value={r.f} options={rfOf(cfg)} onChange={(v) => change(i, "f", v)} />
              <Sel value={r.o} options={CKOP} onChange={(v) => change(i, "o", v)} />
              <NumIn value={r.v} w={56} onCommit={(v) => change(i, "v", v)} />
            </div>
            {(r.cj || []).map((q, qi) => {
              const ed = (k, v) => change(i, "cj", (r.cj || []).map((x, xi) => (xi === qi ? { ...x, [k]: k === "v" ? (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0) : v } : x)));
              return (
                <div className="ck-line2 ck-extra" style={{ marginTop: 6 }} key={qi}>
                  <Sel value={q.j || "and"} options={CKJOIN} onChange={(v) => ed("j", v)} />
                  <Sel value={q.f} options={rfOf(cfg)} onChange={(v) => ed("f", v)} />
                  <Sel value={q.o} options={CKOP} onChange={(v) => ed("o", v)} />
                  <NumIn value={q.v} w={56} onCommit={(v) => ed("v", v)} />
                  <button className="btn" type="button" style={{ padding: "2px 8px" }} onClick={() => change(i, "cj", (r.cj || []).filter((_, xi) => xi !== qi))}>✕</button>
                </div>
              );
            })}
            <div style={{ marginTop: 6 }}>
              <button className="btn" type="button" style={{ padding: "2px 10px" }} onClick={() => change(i, "cj", [...(r.cj || []), { j: "and", f: "mr", o: ">=", v: 3 }])}>+ Add condition</button>
              {(r.cj || []).length ? <span className="mut" style={{ marginLeft: 8 }}>Read left to right: ((first AND/OR next) AND/OR next) …</span> : null}
            </div>
            <div className="ck-line2" style={{ marginTop: 6 }}>
              flag {metric(r, i)} <Sel value={r.h} options={[["<", "below"], [">", "above"]]} onChange={(v) => change(i, "h", v)} />
              {card === "hike" ? <Sel value={r.hk || "num"} options={[["num", "a number"], ["guide", "the guideline (budget %)"]]} onChange={(v) => change(i, "hk", v)} /> : null}
              {card === "hike" && r.hk === "guide" ? null : <><NumIn value={r.hv} w={56} onCommit={(v) => change(i, "hv", v)} /> %</>}
              <button className="btn" type="button" style={{ marginLeft: "auto", padding: "2px 8px" }} onClick={remove}>Remove</button>
            </div>
          </div>
        )}
      </>
    );
  };

  /* ---- Total rewards range (No reward card) ---- */
  const W = cfg.rw;
  const rwBody = (
    <>
      <div className="cap" style={{ marginBottom: 6 }}>Total rewards hike (hike + PB + RB) is set for each</div>
      <div className="ck-line2" style={{ marginBottom: 8 }}>
        <Sel value={W.by} options={byOptions} onChange={(v) => setCfg((x) => ({ ...x, rw: { ...x.rw, by: v, rg: {} } }))} />
        flag a hike <Sel value={W.d || "both"} options={[["both", "outside"], ["lo", "below"], ["hi", "above"]]} onChange={(v) => set("rw.d", v)} />
        <Sel value={W.m || "range"} options={[["range", "a range"], ["num", "a single number"]]} onChange={(v) => set("rw.m", v)} />, allow
        <NumIn value={+W.tl || 0} w={56} onCommit={(v) => set("rw.tl", numOf(v) ?? 0)} /> pts either way
      </div>
      {numGet(cfg, W.by) && cfg.cuts[W.by] ? (
        <div style={{ margin: "8px 0" }}>
          <label>{dname(W.by)} ranges (cut points) <TextIn value={cfg.cuts[W.by].join(", ")} w={120} onCommit={(v) => {
            const a = v.split(",").map((x) => parseFloat(x)).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
            if (a.length) setCfg((x) => setIn(x, `cuts.${W.by}`, a), true);
          }} /></label>
        </div>
      ) : null}
      <RangeTable st={W} S={people} cfg={cfg} guide={guide} onPut={(lab, j, v) => setCfg((x) => ({ ...x, rw: { ...x.rw, rg: ckRgPut(x.rw.rg, lab, j, v) } }))} />
      <div className="mut" style={{ marginTop: 4 }}>A group left blank is not checked.</div>
    </>
  );

  /* ---- flag library ---- */
  const desgs = designations;
  const nm = (k, l) => (
    <div className="ckfld"><div className="cklb">{l}</div><div className="ckhint">How this flag appears on Review checks</div><TextIn value={H.lbl[k]} w="100%" onCommit={(v) => set(`hk.lbl.${k}`, v)} /></div>
  );
  const pastPick = (
    <>
      <div className="ck-line2" style={{ marginBottom: 12 }}>
        Flag when hike exceeds the average of
        <span className="ckchips">
          {regCycles.map((c) => {
            const on = pastKeys(H).indexOf(c.key) >= 0;
            return (
              <button key={c.key} type="button" className={on ? "on" : ""} onClick={() => {
                const ids = pastKeys(H);
                const at = ids.indexOf(c.key);
                if (at >= 0) ids.splice(at, 1); else if (ids.length < 3) ids.push(c.key);
                set("hk.past", regCycles.filter((q) => ids.indexOf(q.key) >= 0).map((q) => q.key).join(","));
              }}>{on ? "✓ " : ""}{c.name}</button>
            );
          })}
        </span>
      </div>
      <label className="ckrow">by more than {num_("hk.pastN", H.pastN, 56)} pts</label>
      <div className="mut">{H.past === "" ? "Nothing picked, so this flag is not checked." : "Pick up to 3 cycles. The hike is compared with the average of the cycles picked."}</div>
    </>
  );
  const pastNames = pastKeys(H).map((k) => regCycles.find((c) => c.key === k)?.name || k);
  const ruleSum = (r) => {
    if (r.t === "r") return "range rule";
    const lab = (rfOf(cfg).find((x) => x[0] === r.f) || [0, r.f])[1];
    return `${lab} ${r.o} ${r.v}${(r.cj || []).length ? ` +${r.cj.length}` : ""}, flag ${r.h === "<" ? "below" : "above"} ${r.hk === "guide" ? "guideline" : `${r.hv}%`}`;
  };
  const F = (id, name, sum, on, body, names) => ({ id, name, sum, on, body, names });
  const LIB = {
    hike: [
      F("gd", "Above or below guideline", H.gdN === "" ? "limit not set" : `more than ${H.gdN} pts off the guideline`, "hk.gdOn", <label>Flag when hike differs from a guideline by more than {num_("hk.gdN", H.gdN, 56)} pts</label>, <>{nm("above", "Name when above")}{nm("below", "Name when below")}</>),
      F("pn", "Promoted, no hike", H.pnN === "" ? "limit not set" : `hike at or below ${H.pnN}%`, "hk.pnOn", <label>Hike % at or below {num_("hk.pnN", H.pnN, 56)}</label>, nm("promo", "Name")),
      F("pa", "Hike above own past", H.past === "" ? "cycle not picked" : `vs ${pastNames.join(" + ")} avg, more than ${H.pastN} pts`, "hk.paOn", pastPick, nm("past", "Name")),
    ],
    bonus: [
      F("mb", "Multiple bonuses", "every ticked bonus given", null, (
        <>
          <div className="mut" style={{ marginBottom: 4 }}>Flag a person who was given all of the ticked bonuses (tick at least two)</div>
          <div><Chk path="types.pb" label="PB" cfg={cfg} set={set} /><Chk path="types.rb" label="RB" cfg={cfg} set={set} /><Chk path="types.ex" label="Exceptional" cfg={cfg} set={set} /></div>
        </>
      )),
      F("hi", "PB above target", `over ${cfg.hi}% of last year's target`, null, <label>PB over {num_("hi", cfg.hi, 60)}% of last year's target</label>),
      F("lo", "PB below target", `under ${cfg.lo}% of last year's target`, null, <label>PB under {num_("lo", cfg.lo, 60)}% of last year's target</label>),
    ],
    promo: [
      F("pr", "Rating below minimum", cfg.promoRat === "" ? "minimum not set" : `below ${cfg.promoRat}`, null, <label>Minimum rating {num_("promoRat", cfg.promoRat, 44)}</label>),
      F("yy", "Under minimum years in role", cfg.promoYrs === "" ? "minimum not set" : `min ${cfg.promoYrs} yr`, null, (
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
      F("nw", "New target (none last year)", "always listed", null, <div className="mut">Lists a person who has a target PB for next year but had none last year.</div>),
      F("nr", "Allocated PB outside range", `over ${cfg.hi}% or under ${cfg.lo}%`, null, (
        <>
          <div><label>Allocated PB over {num_("hi", cfg.hi, 60)}% of next-year target</label></div>
          <div style={{ marginTop: 6 }}><label>under {num_("lo", cfg.lo, 60)}%</label></div>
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
      F("tw", "Total rewards hike outside range", "hike + PB + RB outside the range set", "rwOn", rwBody),
      F("rl", "Reward lower than last cycle", "total reward below last cycle", "red", <div className="mut">Flags anyone whose total reward is below last cycle.</div>),
    ],
  };
  cfg.custom.forEach((c) => {
    LIB[c.id] = [];
    if (c.conds && c.conds.length) LIB[c.id].push(F("cd", "Condition", `${c.conds.length} condition${c.conds.length > 1 ? "s" : ""}`, null, <CondEditor c={c} setCfg={setCfg} />));
  });

  // Every custom rule is a sub card of its own (one rule each).
  Object.keys(LIB).forEach((card) => {
    getList(card).forEach((r, i) => {
      const nm0 = r.n && r.n.trim() ? r.n.trim() : `Custom rule ${i + 1}`;
      LIB[card].push(F(`ru${i}`, nm0, ruleSum(r), null, ruleBody(card, i), (
        <div className="ckfld">
          <div className="cklb">Rule name</div><div className="ckhint">How this flag appears on Review checks</div>
          <TextIn value={r.n || ""} placeholder={nm0} w="100%" onCommit={(v) => changeRule(card, i, "n", v)} />
        </div>
      )));
    });
  });

  const flagsOf = (card) => LIB[card] || [];
  const pathOf = (card, fl) => fl.on || `cc.${card}.f.${FLAG_TOKEN[fl.id] || fl.id}`;
  const isOn = (path) => (path.startsWith("cc.") ? getIn(cfg, path) !== 0 : !!getIn(cfg, path));
  // A custom rule is on when the card's rule switch is on and the rule itself is not switched off.
  const flOn = (card, fl) => (isRuleFl(fl) ? getIn(cfg, `cc.${card}.f.rule`) !== 0 && !(getList(card)[ruleIx(fl)] || {}).off : isOn(pathOf(card, fl)));
  const flSet = (card, fl, v) => {
    if (!isRuleFl(fl)) { set(pathOf(card, fl), v ? 1 : 0); return; }
    const ix = ruleIx(fl);
    setCfg((x) => {
      const lst = card === "hike" ? x.hk.rules : (x.cr || {})[card] || [];
      const wasOff = getIn(x, `cc.${card}.f.rule`) === 0;
      const next = lst.map((q, j) => (j === ix ? { ...q, off: v ? 0 : 1 } : wasOff && v ? { ...q, off: 1 } : q));
      let y = card === "hike" ? setIn(x, "hk.rules", next) : setIn(x, "cr", { ...(x.cr || {}), [card]: next });
      if (wasOff && v) y = setIn(y, `cc.${card}.f.rule`, 1);
      return y;
    });
  };
  // The name HR gave a flag (or its default).
  const fname = (card, fl) => flagName(cfg, card, fl.id, fl.name);
  const cards = cfg.cards;

  /* ---- cards ---- */
  const addCard = () => {
    const n = cfg.cn + 1;
    const id = `c${n}`;
    setCfg((c) => ({
      ...c,
      cn: n,
      custom: [...c.custom, { id, conds: [] }],
      cards: [...c.cards, { id, title: `New card ${n}` }],
      on: { ...c.on, [id]: 1 },
      cc: { ...c.cc, [id]: { m: "n", f: {} } },
      cv: { ...c.cv, [id]: { m: "", a: "mr" } },
      cr: { ...(c.cr || {}), [id]: [{ n: "", f: "mr", o: ">=", v: 4, h: "<", hv: 5, ms: "hk" }] },
    }));
    setFx(`card:${id}`);
  };
  const delCard = (id) => {
    setCfg((c) => {
      const drop = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k !== id));
      return { ...c, custom: c.custom.filter((q) => q.id !== id), cards: c.cards.filter((q) => q.id !== id), on: drop(c.on), cc: drop(c.cc), cv: drop(c.cv), xc: drop(c.xc), cr: drop(c.cr) };
    });
    setFx("card:hike");
  };

  const cardOf = (key) => (key.startsWith("card:") ? cards.find((d) => d.id === key.slice(5)) : null);
  const flagKeys = {};
  cards.forEach((d) => flagsOf(d.id).forEach((fl) => { flagKeys[`${d.id}:${fl.id}`] = { d, fl }; }));
  const cur = fx === "rngs" || fx === "charts" || cardOf(fx) || flagKeys[fx] ? fx : `card:${cards[0]?.id || "hike"}`;
  const tab = cur === "charts" || cur === "rngs" ? cur : cur.startsWith("card:") ? cur.slice(5) : cur.split(":")[0];

  const strip = (
    <div className="cktabs">
      {cards.map((d) => {
        const n = flagsOf(d.id).filter((fl) => flOn(d.id, fl)).length;
        return (
          <button type="button" key={d.id} className={`${tab === d.id ? "on " : ""}${cfg.on[d.id] ? "" : "off"}`} onClick={() => setFx(`card:${d.id}`)}>
            {d.title}<span className="ckn">{n}</span>
          </button>
        );
      })}
      <button type="button" className="ckadd" onClick={addCard}>+ Add card</button>
      <span className="cksp" />
      <button type="button" className={tab === "charts" ? "on" : ""} onClick={() => setFx("charts")}>Charts</button>
      <button type="button" className={tab === "rngs" ? "on" : ""} onClick={() => setFx("rngs")}>Parameters</button>
    </div>
  );

  /* ---- left list of the picked card ---- */
  const nav = cards.filter((d) => d.id === tab).map((d) => {
    const ck = `card:${d.id}`;
    const fls = flagsOf(d.id);
    return (
      <Fragment key={d.id}>
        <div style={{ cursor: "pointer" }} className={`ck-navcard${cur === ck ? " sel" : ""}`} onClick={() => setFx(ck)}>
          <input type="checkbox" checked={!!cfg.on[d.id]} onClick={(e) => e.stopPropagation()} onChange={(e) => set(`on.${d.id}`, e.target.checked ? 1 : 0)} />
          <b>{d.title}</b>
          <span className="ckn">{fls.filter((fl) => flOn(d.id, fl)).length} on</span>
        </div>
        {fls.map((fl) => {
          const key = `${d.id}:${fl.id}`;
          return (
            <div style={{ cursor: "pointer" }} key={key} className={`ck-navflag${cur === key ? " sel" : ""}`} onClick={() => setFx(key)}>
              <input type="checkbox" checked={flOn(d.id, fl)} onClick={(e) => e.stopPropagation()} onChange={(e) => flSet(d.id, fl, e.target.checked)} />
              <span><b>{fname(d.id, fl)}</b><br /><span className="mut">{fl.sum}</span></span>
            </div>
          );
        })}
        <button type="button" className="btn" style={{ margin: "10px 0 0 4px" }} onClick={() => addRule(d.id)}>+ Add custom rule</button>
      </Fragment>
    );
  });

  /* ---- right pane ---- */
  const pane = (() => {
    if (cur === "rngs") return paramsPane();
    if (cur === "charts") return chartsPane();
    const dc = cardOf(cur);
    if (dc) {
      const c = cfg.cc[dc.id] || { m: "n" };
      const cust = cfg.custom.some((q) => q.id === dc.id);
      return (
        <div className="ck-pane-box">
          <div className="ck-pane-hd"><div className="cap">Card</div><b>{dc.title}</b></div>
          <div className="ck-pane-bd">
            <div style={{ marginBottom: 12 }}><label className="ck-chk"><input type="checkbox" checked={!!cfg.on[dc.id]} onChange={(e) => set(`on.${dc.id}`, e.target.checked ? 1 : 0)} /> Show this card on Review checks</label></div>
            <div style={{ marginBottom: 12 }}><label>Card name <TextIn value={dc.title} w={260} onCommit={(v) => { const t = v.trim(); if (t) setCfg((x) => ({ ...x, cards: x.cards.map((q) => (q.id === dc.id ? { ...q, title: t } : q)) })); }} /></label></div>
            <div style={{ marginBottom: 12 }}><label>Show as <Sel value={c.m} options={[["n", "Count"], ["p", "% of people"]]} onChange={(v) => set(`cc.${dc.id}.m`, v)} /></label></div>
            <div className="mut">The card counts a person who has any ticked flag listed under it on the left.</div>
            {cust ? <div style={{ marginTop: 14 }}><button className="btn" type="button" onClick={() => delCard(dc.id)}>Remove this card</button></div> : null}
          </div>
        </div>
      );
    }
    const { d, fl } = flagKeys[cur];
    const on = flOn(d.id, fl);
    const noCyc = d.id === "hike" && fl.id === "pa" && H.past === "";
    const wide = isRuleFl(fl) || fl.id === "tw";
    return (
      <div className="ck-pane-box">
        <div className="ck-pane-hd flex">
          <div style={{ flex: 1, minWidth: 0 }}><div className="cap">{d.title}</div><b>{fname(d.id, fl)}</b></div>
          <span className={`ckpl ${on && !noCyc ? "ckpl-on" : "ckpl-off"}`}>{!on ? "Inactive" : noCyc ? "Paused · cycle not selected" : "Active"}</span>
        </div>
        <div className="ck-pane-bd">
          <div className="ckg2top">
            <div>
              {fl.names || (
                <div className="ckfld">
                  <div className="cklb">Flag name</div><div className="ckhint">How this flag appears on Review checks</div>
                  <TextIn value={fname(d.id, fl)} w="100%" onCommit={(v) => set(`fn.${d.id}:${fl.id}`, v.trim() === fl.name ? "" : v.trim())} />
                </div>
              )}
            </div>
            <div>
              <div className="ckfld">
                <div className="cklb">Status</div><div className="ckhint">Tick to include this flag in the card</div>
                <label className="ckswl"><input type="checkbox" className="cksw" checked={on} onChange={(e) => flSet(d.id, fl, e.target.checked)} /><span className="ckswt" /><b>{on ? (noCyc ? "On, paused until a cycle is picked" : "Active") : "Inactive"}</b></label>
              </div>
            </div>
          </div>
          <div className={`ckrule${wide ? " wide" : ""}`}>
            <div className="ckrt">Rule condition</div>
            {fl.body}
            {noCyc ? <div className="ckwarn">This flag is paused until an appraisal cycle is selected.</div> : null}
          </div>
        </div>
      </div>
    );
  })();

  /* ---- Charts tab ---- */
  function chartsPane() {
    return (
      <div className="ck-pane-box">
        <div className="ck-pane-hd"><div className="cap">Charts</div><b>Extra charts and the parameters offered in Against</b></div>
        <div className="ck-pane-bd">
          <div className="mut" style={{ marginBottom: 6 }}>Each card has its main chart. Add more here: pick the card and what to count people by.</div>
          {cards.map((d) => (
            <div key={d.id} style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700 }}>{d.title}</div>
              {(cfg.xc[d.id] || []).map((x, i) => (
                <div className="ck-cond" key={i}>
                  <Sel value={x.a} options={dims.map((q) => [q[0], `By ${q[1]}`])} onChange={(v) => setCfg((o) => setIn(o, `xc.${d.id}.${i}.a`, v))} />
                  <button className="btn" type="button" onClick={() => setCfg((o) => setIn(o, `xc.${d.id}`, (o.xc[d.id] || []).filter((_, j) => j !== i)))}>Remove</button>
                </div>
              ))}
              <button className="btn" type="button" onClick={() => setCfg((o) => setIn(o, `xc.${d.id}`, [...(o.xc[d.id] || []), { a: "mr" }]))}>+ Add chart</button>
            </div>
          ))}
          <div style={{ fontWeight: 700, margin: "18px 0 6px" }}>Parameters offered in Against</div>
          {dims.map((d) => <Chk key={d[0]} path={`ag.${d[0]}`} label={d[1]} cfg={cfg} set={set} />)}
        </div>
      </div>
    );
  }

  /* ---- Parameters tab ---- */
  function paramsPane() {
    const L = [...CKRANGES.map((d) => ({ k: d[0], name: d[1], src: CKPSRC[d[0]], added: false })), ...cfg.pr.map((q) => ({ k: q.k, name: q.name, src: q.name, added: true }))];
    const cands = paramCands(cfg);
    const cuts = (k, next) => setCfg((x) => setIn(x, `cuts.${k}`, next), true);
    return <ParamTable L={L} cands={cands} cfg={cfg} set={set} setCfg={setCfg} cuts={cuts} pmsg={pmsg} setPmsg={setPmsg} />;
  }

  /* ---- Guidelines tab ---- */
  const tes = Array.from(new Set(people.map((p) => p.te))).sort();
  const cms = Array.from(new Set(people.map((p) => p.cm))).sort();
  const fmt = (v) => (v === null || v === undefined || !Number.isFinite(v) ? "" : v.toFixed(1));
  const cmDef = (cm) => { const p = people.find((x) => x.cm === cm); return p ? fmt(p.bp) : ""; };
  const ro = (v) => <input type="text" readOnly tabIndex={-1} className="ck-ro" value={v} placeholder="–" aria-readonly="true" />;
  const guideTab = (
    <div className="cks ck-two">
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
    </div>
  );

  return (
    <>
      <div className="ck-sethead">
        <button className="btn" type="button" onClick={onBack}>← Back to Review checks</button>
        <span className="ck-settitle">Dashboard settings</span>
      </div>
      <div className="ck-ptabs">
        {[["flags", "Cards and flags"], ["guide", "Guidelines"]].map(([k, l]) => (
          <button key={k} type="button" className={ptab === k ? "on" : ""} onClick={() => setPtab(k)}>{l}</button>
        ))}
      </div>
      {ptab === "guide" ? guideTab : (
        <div className="cks ck-wide">
          {strip}
          {tab === "rngs" || tab === "charts" ? <div className="ckpane nos">{pane}</div> : (
            <div className="ck-split">
              <div className="cknav">{nav}</div>
              <div className="ckpane">{pane}</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* ---------------- Parameters table ---------------- */

function ParamTable({ L, cands, cfg, set, setCfg, cuts, pmsg, setPmsg }) {
  const [src, setSrc] = useState("");
  const [unit, setUnit] = useState("");
  const [fs, setFs] = useState("");
  const pick = cands.find((c) => c.src === src) || cands[0];
  const addParam = () => {
    const v = parseFloat(fs);
    if (!pick) return;
    if (!Number.isFinite(v)) { setPmsg("Enter the value where the second range starts."); return; }
    const k = `p_${pick.src}`;
    const u = unit || paramGuess(pick.name);
    setPmsg("");
    setCfg((x) => ({
      ...x,
      pr: [...x.pr, { k, src: pick.src, name: pick.name, unit: u }],
      pu: { ...x.pu, [k]: u },
      cuts: { ...x.cuts, [k]: [v] },
      ag: { ...x.ag, [k]: 1 },
    }), true);
    setFs("");
    setSrc("");
    setUnit("");
  };
  const removeParam = (k) => {
    if (paramUsed(cfg, k)) { setPmsg("This parameter is used in a rule, range or chart. Remove that first."); return; }
    setPmsg("");
    setCfg((x) => {
      const drop = (o) => Object.fromEntries(Object.entries(o || {}).filter(([q]) => q !== k));
      return { ...x, pr: x.pr.filter((q) => q.k !== k), pu: drop(x.pu), cuts: drop(x.cuts), ag: drop(x.ag) };
    }, true);
  };
  return (
    <div className="ck-prm">
      <div className="ck-prm-hd"><b>Parameters</b><div className="mut">Metrics taken from the Appraisal Sheet, with their unit and ranges. Used by the Against charts and by range flags and rules. Rating, Designation, Comp Manager and Tech ED use each value as its own range.</div></div>
      <div className="ck-prm-row hd"><span>Parameter</span><span>Unit</span><span>Ranges</span><span /></div>
      {L.map((d, i) => {
        const c = cfg.cuts[d.k] || [];
        const bk = ckBands(cfg, d.k);
        return (
          <div className={`ck-prm-row${i % 2 ? " alt" : ""}`} key={d.k}>
            <div className="nm"><b>{d.name}</b><span className="mut">Appraisal Sheet · {d.src}</span></div>
            <div><Sel value={ckPu(cfg, d.k)} options={UNITS} onChange={(v) => set(`pu.${d.k}`, v)} /></div>
            <div className="bands">
              {bk.map((t, j) => {
                const n = c.length;
                return (
                  <span className="ckbx" key={`${t}-${j}`}>
                    <span className="ckfl">From</span>
                    {j > 0 ? <NumIn value={c[j - 1]} w={64} onCommit={(v) => { const x = numOf(v); if (x !== null && !c.includes(x)) { const a = c.slice(); a[j - 1] = x; cuts(d.k, a.sort((p, q) => p - q)); } }} /> : <input type="text" disabled placeholder="min" />}
                    <span className="ckfl">To</span>
                    {j < n ? <NumIn value={c[j]} w={64} onCommit={(v) => { const x = numOf(v); if (x !== null && !c.includes(x)) { const a = c.slice(); a[j] = x; cuts(d.k, a.sort((p, q) => p - q)); } }} /> : <input type="text" disabled placeholder="max" />}
                    {n > 1 ? <button type="button" title="Remove this range" onClick={() => cuts(d.k, c.filter((_, q) => q !== (j < n ? j : n - 1)))}>✕</button> : null}
                  </span>
                );
              })}
              <button className="ckplus" type="button" title="Add a range" onClick={() => { const v = c[c.length - 1] + (c.length > 1 ? c[c.length - 1] - c[c.length - 2] : 1); if (Number.isFinite(v) && !c.includes(v)) cuts(d.k, [...c, v].sort((p, q) => p - q)); }}>+</button>
            </div>
            <div className="r">{d.added ? <button className="btn" type="button" onClick={() => removeParam(d.k)}>Remove</button> : null}</div>
          </div>
        );
      })}
      <div className="ck-prm-add">
        <div style={{ fontWeight: 800, color: "#102A43", marginBottom: 8 }}>Add a parameter from the Appraisal Sheet</div>
        {cands.length ? (
          <>
            <div className="ck-line2">
              <select value={pick ? pick.src : ""} style={{ minWidth: 240 }} onChange={(e) => { setSrc(e.target.value); setUnit(""); }}>
                {cands.map((c) => <option key={c.src} value={c.src}>{c.name}</option>)}
              </select>
              <Sel value={unit || (pick ? paramGuess(pick.name) : "count")} options={UNITS} onChange={setUnit} />
              <input type="number" step="any" value={fs} placeholder="range starts at" title="Value where the second range starts" style={{ width: 190 }} onChange={(e) => setFs(e.target.value)} />
              <button className="btn" type="button" onClick={addParam}>+ Add parameter</button>
            </div>
            <div className="mut" style={{ marginTop: 6 }}>Only numeric columns of the Appraisal Sheet are listed. Once added, the parameter can be used in ranges, rules and the Against charts.</div>
          </>
        ) : <div className="mut">Every numeric Appraisal Sheet column is already added.</div>}
        {pmsg ? <div className="ck-err" style={{ marginTop: 8 }}>{pmsg}</div> : null}
      </div>
    </div>
  );
}