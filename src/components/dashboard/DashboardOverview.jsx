import { money as formatMoney } from "@/lib/currency-format";
import { useEffect, useMemo, useRef, useState } from "react";

import { useBudget } from "@/lib/budget-store";
import { useScopedRows } from "./useScopedRows";
import { ColumnFilter } from "@/components/appraisal/ColumnFilter";
import {
  FilterStatus,
  ResizableCols,
  filterTableCss,
  resizableTableStyle,
  useColumnResize,
  useTableFilters,
} from "@/components/employee-master/FilterableTable";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useCurrentCycleInfo } from "@/lib/current-cycle";
import { HR_TAB_SCREENS, useAccess } from "@/lib/access-store";
import { resolveBudgetAllocated } from "@/components/appraisal/BudgetStatsBar";
import { useDistributionBudget } from "@/lib/distribution-budget";
import {
  MANAGER_RATING_LABELS,
  hikeAmount,
  totalRewardsHikeAmount,
  totalRewardsHikePct,
} from "@/lib/appraisal-data";
import { useCompareCycles, usePreviousCycleData } from "@/lib/overview-compare";
import {
  MIN_GROUP,
  allocationFor,
  avgBy,
  avgHikePct,
  balanceRows,
  barNum,
  calcHikePct,
  compManagersUnder,
  cycleKeyOf,
  fmAmt,
  fmMoney,
  groupRows,
  inr,
  isPromoted,
  manualEditedRowIds,
  money,
  num,
  partsOf,
  pctOfBase,
  ratingOf,
  recordHikePct,
  sameOwnerAs,
  screenOfSource,
  targetPair,
} from "@/lib/dashboard-overview";

import { savePeopleFilter } from "@/lib/sheet-people-filter";

import "./overview.css";

/* The Overview shows the rows the Appraisal store already narrowed to the
   selected location and the signed-in (or "View as") login; the budget comes
   from the Budget store for the same login and location. Nothing here widens
   that scope. */

const C = {
  hike: "#1D3B5E",
  pb: "#4F7FB8",
  rb: "#A9C4E4",
  left: "#DCE1E7",
  warn: "#C98A1B",
  track: "#EEF1F4",
  target: "#B8C0CC",
};
const RATING_COLORS = ["#D1D5DB", "#FCD27D", "#93C5FD", "#41A3C6", "#4F4DCC"];
const LIGHT = new Set(["#FCD27D", "#93C5FD", "#D1D5DB", "#DCE1E7", "#A9C4E4", "#EEF1F4", "#B8C0CC"]);
const MAX_PEOPLE_SHOWN = 500;

export const go = (to) => {
  window.history.pushState({}, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
};

const tipMoney = (v) => formatMoney(Math.round(num(v)));

/* ---------------- small building blocks ---------------- */

export function Toggle({ value, options, onChange }) {
  return (
    <div className="ctog">
      {options.map(([k, label]) => (
        <button
          key={k}
          type="button"
          className={value === k ? "on" : ""}
          onClick={() => onChange(k)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// parts: [{ label, value, color, tip?, pText?, nText?, blank? }]
function Seg({ parts, total, unit }) {
  const t = total || parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div className="seg">
      {parts.map((p, i) => {
        const w = Math.max(0, (p.value / t) * 100);
        if (w <= 0) return null;
        if (p.blank)
          return <i key={i} style={{ width: `${w}%`, background: p.color }} />;
        const lab =
          unit === "p"
            ? (p.pText ?? `${w.toFixed(0)}%`)
            : (p.nText ?? barNum(p.value));
        return (
          <i
            key={i}
            className={LIGHT.has(p.color) ? "ovw-lt" : undefined}
            data-tip={
              p.tip ||
              `${p.label.split(" · ")[0]}: ${tipMoney(p.value)} (${w.toFixed(1)}%)`
            }
            style={{ width: `${w}%`, background: p.color }}
          >
            {w >= Math.max(9, String(lab).length * 1.5 + 3) ? lab : ""}
          </i>
        );
      })}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="sleg">
      {items.map(([label, color]) => (
        <span key={label}>
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

// A raised, segmented ring for the ratings: slice sizes follow the counts, the
// largest slice is lifted, and each slice carries its rating number.
function Donut3D({ parts, total }) {
  const [cx, cy, rx, hx, tilt, depth, lift] = [160, 112, 140, 66, 0.6, 30, 14];
  const PI = Math.PI;
  const at = (r, a, y) =>
    `${(cx + r * Math.cos(a)).toFixed(2)},${(y + r * tilt * Math.sin(a)).toFixed(2)}`;
  const arc = (r, a0, a1, y) => {
    const steps = Math.max(2, Math.ceil((a1 - a0) / 0.05));
    return Array.from({ length: steps + 1 }, (_, i) => at(r, a0 + ((a1 - a0) * i) / steps, y));
  };
  const shade = (hex, f) =>
    `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f)).join(",")})`;
  const poly = (points, fill, key) => (
    <path key={key} d={`M${points.join("L")}Z`} fill={fill} />
  );

  let start = -PI / 2;
  const slices = parts
    .map((p, i) => {
      const a0 = start;
      start += (p.value / (total || 1)) * 2 * PI;
      return { ...p, a0, a1: start, no: i + 1, share: p.value / (total || 1) };
    })
    .filter((q) => q.value > 0);
  const top = Math.max(...slices.map((q) => q.value), 0);
  const raised = slices.find((q) => q.value === top);

  // The curved sides of a slice that face the viewer: inner wall at the back, outer at the front.
  const walls = (q, y, h) =>
    [
      [hx, -PI / 2, 0, 0.6],
      [hx, PI, 1.5 * PI, 0.6],
      [rx, 0, PI, 0.78],
    ].map(([r, from, to, f], i) => {
      const a0 = Math.max(q.a0, from);
      const a1 = Math.min(q.a1, to);
      return a1 > a0
        ? poly(
            [...arc(r, a0, a1, y), ...arc(r, a0, a1, y + h).reverse()],
            shade(q.color, f),
            `w${q.no}-${i}`,
          )
        : null;
    });
  const face = (q, a, y, key) =>
    poly([at(hx, a, y), at(rx, a, y), at(rx, a, y + lift), at(hx, a, y + lift)], shade(q.color, 0.68), key);
  const tip = (q) =>
    `${q.label.split(" · ").slice(0, 2).join(" · ")}: ${q.value} (${(q.share * 100).toFixed(1)}%)`;
  const cap = (q, y) => {
    const mid = (q.a0 + q.a1) / 2;
    const [lx, ly] = at((rx + hx) / 2, mid, y).split(",").map(Number);
    const ink = LIGHT.has(q.color) ? "#1D3B5E" : "#fff";
    return (
      <g key={`t${q.no}`} data-tip={tip(q)}>
        {poly([...arc(rx, q.a0, q.a1, y), ...arc(hx, q.a0, q.a1, y).reverse()], q.color)}
        {q.share >= 0.04 ? (
          <>
            <circle cx={lx} cy={ly} r="13" fill="none" stroke={ink} strokeWidth="1.2" />
            <text
              x={lx}
              y={ly + 4}
              textAnchor="middle"
              style={{ font: "700 11px Inter, Segoe UI, Arial, sans-serif", fill: ink }}
            >
              {String(q.no).padStart(2, "0")}
            </text>
          </>
        ) : null}
      </g>
    );
  };

  return (
    <div className="donut-wrap">
      <svg width="320" height="240" viewBox="0 0 320 240" style={{ maxWidth: "100%" }}>
        {slices.map((q) => walls(q, cy, depth))}
        {slices.map((q) => cap(q, cy))}
        {raised ? (
          <g>
            {Math.cos(raised.a0) < 0 ? face(raised, raised.a0, cy - lift, "f0") : null}
            {Math.cos(raised.a1) > 0 ? face(raised, raised.a1, cy - lift, "f1") : null}
            {walls(raised, cy - lift, lift)}
            {cap(raised, cy - lift)}
          </g>
        ) : null}
        <text
          x={cx}
          y={cy + 18}
          textAnchor="middle"
          style={{ font: "700 18px Inter, Segoe UI, Arial, sans-serif", fill: "#1D3B5E" }}
        >
          {total}
        </text>
      </svg>
      <div className="sleg" style={{ flexDirection: "column", margin: 0 }}>
        {parts.map((p) => (
          <span key={p.label}>
            <i style={{ background: p.color }} />
            {p.label.split(" · ").slice(0, 2).join(" · ")} (
            {((p.value / (total || 1)) * 100).toFixed(1)}%)
          </span>
        ))}
      </div>
    </div>
  );
}

export function Arrow({ d, txt, good = true }) {
  if (Math.abs(d) < 0.0005) return <span>no change</span>;
  const up = d > 0;
  return (
    <span className={up === good ? "up" : "dn"}>
      {up ? "▲ " : "▼ "}
      {txt}
    </span>
  );
}

/* ---------------- "Compare with" years ---------------- */

export function YearMenu({ cycles, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const chosen = cycles.filter((c) => selected.includes(c.key));
  const label = chosen.length
    ? `${chosen.length === 1 ? "1 Cycle" : `${chosen.length} Cycles`} · ${chosen.map((c) => c.name).join(", ")}`
    : "Pick Appraisal Cycle";
  const toggle = (k) =>
    onChange(
      selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k],
    );
  return (
    <div className="ymenu" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)}>
        {label} ▾
      </button>
      {open ? (
        <div className="ypop">
          {cycles.length === 0 ? (
            <div className="mut" style={{ padding: "4px 0" }}>
              No closed appraisal cycles yet
            </div>
          ) : null}
          {cycles.map((c) => (
            <label key={c.key}>
              <input
                type="checkbox"
                checked={selected.includes(c.key)}
                onChange={() => toggle(c.key)}
              />
              {c.name}
            </label>
          ))}
          <div className="yb">
            <button
              type="button"
              className="btn"
              onClick={() => onChange(cycles.map((c) => c.key))}
            >
              All Cycles
            </button>
            <button type="button" className="btn" onClick={() => onChange([])}>
              Clear
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- people list (sort + filter per column) ---------------- */

export const PEOPLE_COLS = [
  {
    k: "name",
    l: "Employee",
    t: "t",
    g: (r) => `${r.name || ""} ${r.empId || ""}`,
    cell: (r) => (
      <td className="rl">
        {r.name}
        <div className="mut" style={{ fontWeight: 600, fontSize: 11 }}>
          {r.empId} · {r.designation}
        </div>
      </td>
    ),
  },
  {
    k: "cm",
    l: "Comp Manager",
    t: "t",
    cl: true,
    g: (r) => r.compManager || "",
    cell: (r) => <td>{r.compManager}</td>,
  },
  {
    k: "mr",
    l: "Rating",
    t: "n",
    cl: true,
    g: (r) => ratingOf(r),
    cell: (r) => <td className="n">{ratingOf(r) || "–"}</td>,
  },
  {
    k: "hk",
    l: "Hike %",
    t: "n",
    g: (r) => calcHikePct(r),
    cell: (r) => <td className="n">{calcHikePct(r).toFixed(2)}</td>,
  },
  {
    k: "pb",
    l: "PB %",
    t: "n",
    g: (r) => pctOfBase(r.allocatedPBAmount, r.currentAnnualBasePay),
    cell: (r) => (
      <td className="n" data-tip={`PB ${money(r.allocatedPBAmount)}`}>
        {pctOfBase(r.allocatedPBAmount, r.currentAnnualBasePay).toFixed(1)}
      </td>
    ),
  },
  {
    k: "rb",
    l: "RB %",
    t: "n",
    g: (r) => pctOfBase(r.newRB, r.currentAnnualBasePay),
    cell: (r) => (
      <td className="n" data-tip={`RB ${money(r.newRB)}`}>
        {pctOfBase(r.newRB, r.currentAnnualBasePay).toFixed(1)}
      </td>
    ),
  },
];

/* Overview "People" table: Hike and the sheet's Total Rewards Hike, each as amount with % under it. */
const amountPctCol = (k, l, amount, pct) => ({
  k,
  l,
  t: "n",
  g: (r) => amount(r),
  cell: (r) => (
    <td className="n">
      <span style={{ fontWeight: 800, color: "var(--navy)" }}>{inr(Math.round(amount(r)))}</span>
      <div className="sub2">{pct(r).toFixed(2)}%</div>
    </td>
  ),
});
const OVERVIEW_PEOPLE_COLS = [
  ...PEOPLE_COLS.filter((c) => ["name", "cm"].includes(c.k)),
  amountPctCol("hk", "Hike", hikeAmount, calcHikePct),
  amountPctCol("trh", "Total Rewards Hike Amount", totalRewardsHikeAmount, totalRewardsHikePct),
];

export function PeopleList({ list, onClose, canOpenSheet }) {
  // A list may bring its own columns (e.g. the guidance lists on the Dashboard).
  const COLS = list.cols || PEOPLE_COLS;
  const tfCols = useMemo(
    () => COLS.map((c) => ({ key: c.k, label: c.l, kind: c.t === "n" ? "number" : "text", num: c.t === "n", get: c.g })),
    [COLS],
  );
  const tf = useTableFilters(list.rows, tfCols);
  const shown = tf.rows;

  const total = list.rows.length;
  return (
    <div className="tile pl bud-ft" id="ov-people">
      <style>{BUD_POPUP_CSS + filterTableCss(".bud-ft", "table")}</style>
      <div className="hd">
        <span className="cap" style={{ display: "inline" }}>
          People
        </span>
        <span style={{ fontWeight: 700, color: "var(--navy)", fontSize: 14 }}>
          {list.title}
        </span>
        <span className="mut" style={{ fontSize: 11.5 }}>
          {shown.length === total
            ? `${inr(total)} people`
            : `${inr(shown.length)} of ${inr(total)} people`}
          {shown.length > MAX_PEOPLE_SHOWN
            ? ` · showing first ${MAX_PEOPLE_SHOWN}`
            : ""}
        </span>
        <span className="acts">
          {canOpenSheet ? (
            <button
              className="btn pri"
              type="button"
              disabled={shown.length === 0}
              onClick={() => {
                savePeopleFilter(shown, list.title);
                go("/sheet");
              }}
            >
              Open Appraisal Sheet ›
            </button>
          ) : null}
          <button className="btn" type="button" onClick={onClose}>
            Close
          </button>
        </span>
      </div>
      <FilterStatus tf={tf} noun="people" />
      <div className="tw">
        <table>
          <thead>
            <tr>
              {tfCols.map((c) => (
                <BudTh key={c.key} tf={tf} col={c} className={c.num ? "n" : ""} />
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={COLS.length} className="mut" style={{ padding: 14 }}>
                  No one matches the filters.
                </td>
              </tr>
            ) : (
              shown.slice(0, MAX_PEOPLE_SHOWN).map((r) => (
                <tr key={r.id} className="data">
                  {COLS.map((c) => (
                    <Cell key={c.k} col={c} row={r} />
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const Cell = ({ col, row }) => col.cell(row);

/* One header cell of the budget table: label + the Appraisal Sheet's column filter.
   The menu opens UPWARD from the filter icon (see BUD_POPUP_CSS / the effect in the component)
   and is drawn a little smaller, so the value list AND the OK / Cancel buttons are all visible. */
function BudTh({ tf, col, rz, noFilter = false, className = "" }) {
  const sortIndex = tf.sorts.findIndex((x) => x.key === col.key);
  return (
    <th className={(className + " ft-th").trim()}>
      <div className="ft-head">
        <span className="ft-label" title={col.label}>
          {col.label}
        </span>
        {!noFilter && (
          <ColumnFilter
            boxed
            allowGroup={false}
            columnKey={col.key}
            label={col.label}
            kind={col.kind}
            filter={tf.filters[col.key]}
            options={tf.optionsFor(col)}
            allValues={col.kind === "number" ? tf.valuesFor(col) : []}
            onChange={(f) => tf.setFilter(col.key, f)}
            sortDirection={sortIndex >= 0 ? tf.sorts[sortIndex].dir : null}
            sortLevel={sortIndex + 1}
            onSortAsc={() => tf.addSort(col.key, "asc")}
            onSortDesc={() => tf.addSort(col.key, "desc")}
          />
        )}
      </div>
      {rz && !noFilter && (
        <div
          role="separator"
          aria-label={`Resize ${col.label} column`}
          title="Drag to resize column"
          className="ft-rz"
          onPointerDown={rz.startResize(col.key)}
        />
      )}
    </th>
  );
}

/* The filter menu opens in a portal (outside the table), so it is made smaller through a
   class on <body> that is set only while a filter of THIS table is open. */
const BUD_POPUP_CSS = `
body.bud-cf-open [data-radix-popper-content-wrapper] > [role="dialog"]{width:240px}
body.bud-cf-open [data-radix-popper-content-wrapper] [role="menuitem"]{padding-top:2px;padding-bottom:2px;font-size:11.5px}
body.bud-cf-open [data-radix-popper-content-wrapper] [role="menuitem"] > span.absolute:first-child{top:1px}
body.bud-cf-open [data-radix-popper-content-wrapper] hr{margin:2px 0}
body.bud-cf-open [data-radix-popper-content-wrapper] [class*="my-[5px]"]{margin-top:3px;margin-bottom:3px;padding-top:1px;padding-bottom:1px}
body.bud-cf-open [data-radix-popper-content-wrapper] div.overflow-auto{height:clamp(44px, calc(var(--radix-popover-content-available-height, 400px) - 215px), 120px) !important}
body.bud-cf-open [data-radix-popper-content-wrapper] div.overflow-auto label{padding-top:0;padding-bottom:0;font-size:11.5px;line-height:19px}
body.bud-cf-open [data-radix-popper-content-wrapper] [class*="justify-end"]{padding-top:5px;padding-bottom:3px}
body.bud-cf-open [data-radix-popper-content-wrapper] [class*="justify-end"] button{padding-top:2px;padding-bottom:2px}

body.bud-cf-up [data-radix-popper-content-wrapper]{transform:none !important;top:auto !important;bottom:var(--bud-cf-bottom, 0px) !important;left:var(--bud-cf-left, 8px) !important}
body.bud-cf-up [data-radix-popper-content-wrapper] div.overflow-auto{height:clamp(44px, calc(var(--bud-cf-avail, 300px) - 190px), 120px) !important}
`;

/* Budget table: starting widths (px) of the resizable columns, in column order.
   The last column (People) has no fixed width: it takes the room that is left. */
const BUD_W = {
  bud_name: 260,
  bud_n: 110,
  bud_al: 150,
  bud_hike: 130,
  bud_pb: 130,
  bud_rb: 130,
  bud_total: 150,
  bud_rem: 170,
  bud_people: 100,
};
const BUD_KEYS = Object.keys(BUD_W);

/* ---------------- main ---------------- */

export function DashboardOverview({ cmp: cmpProp, onCmpChange } = {}) {
  const { rows, allRows, audit, effectiveId } = useScopedRows();
  const budgetCtx = useBudget();
  const catalystUser = useCatalystUser();
  const { name: cycleName, info: cycleInfo } = useCurrentCycleInfo();
  const access = useAccess();

  const [unit, setUnit] = useState("n"); // n = numbers, p = percent
  const [tab, setTab] = useState("s"); // s = summary, a = recent activity
  const [ratingView, setRatingView] = useState("s");
  const [panel, setPanel] = useState("b"); // b = budget, r = ratings + promotion metrics (two columns)
  const [budgetView, setBudgetView] = useState("t"); // t table, b bars, c columns
  const [open, setOpen] = useState({}); // expanded budget rows
  const [list, setList] = useState(null); // { title, rows }
  const [hlOver, setHlOver] = useState(false); // highlight over-utilised budget rows
  // Compared cycle keys. The Dashboard tab shares this choice when it is passed in.
  const [cmpLocal, setCmpLocal] = useState([]);
  const cmp = cmpProp ?? cmpLocal;
  const setCmp = onCmpChange ?? setCmpLocal;

  const tipRef = useRef(null);
  const onMove = (e) => {
    const t = tipRef.current;
    if (!t) return;
    const el = e.target.closest ? e.target.closest("[data-tip]") : null;
    if (!el) {
      t.style.display = "none";
      return;
    }
    t.textContent = el.getAttribute("data-tip");
    t.style.display = "block";
    let x = e.clientX + 12;
    if (x + 270 > window.innerWidth) x = window.innerWidth - 275;
    t.style.left = `${x}px`;
    t.style.top = `${e.clientY + 14}px`;
  };

  // Same source as the Appraisal Sheet, Bulk Edit and Detailed Screen headers: the
  // Budget Distribution figure when it applies to this login, else the shared totals.
  const distBudget = useDistributionBudget();
  const { allocated } =
    distBudget && distBudget.applies
      ? { allocated: distBudget.updatedBudget }
      : resolveBudgetAllocated({
          totals: budgetCtx.totals,
          loading: budgetCtx.loading,
          error: budgetCtx.error,
        });

  const edited = useMemo(() => manualEditedRowIds(rows, audit), [rows, audit]);
  const n = rows.length;
  const editedCount = rows.filter((r) => edited.has(String(r.id))).length;
  const remaining = n - editedCount;
  const parts = useMemo(() => partsOf(rows), [rows]);
  const used = parts.total;
  const usedPct = allocated ? (used / allocated) * 100 : 0;
  const avgHike = avgHikePct(rows);
  // Total Rewards Hike needs last cycle's Total CTC with Rewards; people without it are left out.
  const trRows = rows.filter((r) => num(r.previousAppraisalTotalCtcWithRewards) > 0);
  const avgTotalReward = avgBy(trRows, totalRewardsHikePct) || 0;
  const totalRewardAmount = trRows.reduce((s, r) => s + totalRewardsHikeAmount(r), 0);
  const promos = rows.filter(isPromoted).length;

  // The levels this login may look at: HR sees Tech-ED then Comp Manager,
  // Tech-ED sees its Comp Managers, a Comp Manager sees none.
  const levels = useMemo(() => {
    const all = [
      { k: "te", n: "Tech-ED", of: (r) => r.appraiserTechED },
      { k: "cm", n: "Comp Manager", of: (r) => r.compManager },
    ];
    if (effectiveId === "compmanager") return [];
    return effectiveId === "teched" ? all.slice(1) : all;
  }, [effectiveId]);
  // "EMP002 - Ashok Kumar" for this login. The login gives the ID and name when it can; otherwise the
  // label seen on a location where this Comp Manager has a team is remembered for the browser session.
  const selfKey = `ovw-cm-self:${String(catalystUser?.email || catalystUser?.id || "").toLowerCase()}`;
  const seenLabel = rows.find((r) => r.compManager)?.compManager || "";
  useEffect(() => {
    if (!seenLabel || effectiveId !== "compmanager") return;
    try {
      window.sessionStorage.setItem(selfKey, seenLabel);
    } catch {
      /* optional */
    }
  }, [seenLabel, selfKey, effectiveId]);
  const selfLabel = useMemo(() => {
    const u = catalystUser || {};
    const uid = String(
      u.empId || u.emp_id || u.employeeId || u.employee_id || "",
    ).trim();
    const uname = String(
      u.name ||
        u.display_name ||
        u.displayName ||
        [u.first_name, u.last_name].filter(Boolean).join(" ") ||
        "",
    ).trim();
    if (uid && uname)
      return uname.toLowerCase().startsWith(uid.toLowerCase())
        ? uname
        : `${uid} - ${uname}`;
    // The complete employee roster (every location) knows this login's employee ID.
    const norm = (v) =>
      String(v || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    const roster = Array.isArray(budgetCtx.employeeRows)
      ? budgetCtx.employeeRows
      : [];
    const mail = norm(u.email);
    const emp =
      (mail &&
        roster.find((e) =>
          [e.email, e.email_id, e.emailId].some((x) => norm(x) === mail),
        )) ||
      (uname &&
        roster.find((e) =>
          [e.emp_name, e.employee_name, e.name].some(
            (x) => norm(x) === norm(uname),
          ),
        ));
    if (emp) {
      const eid = String(
        emp.emp_id || emp.employee_id || emp.employeeId || "",
      ).trim();
      const ename = String(
        emp.emp_name || emp.employee_name || emp.name || uname,
      ).trim();
      if (eid) return `${eid} - ${ename}`;
    }
    let cached = "";
    try {
      cached = window.sessionStorage.getItem(selfKey) || "";
    } catch {
      /* optional */
    }
    return cached || uid || uname;
  }, [catalystUser, selfKey, budgetCtx.employeeRows]);

  const L0 = levels[0];
  const L1 = levels[1];

  /* ---- budget rows (level 1, optionally opened into level 2) ---- */
  const mkBudgetRow = (lvl, g, d, kids, key, alOverride) => {
    const pt = partsOf(g.rows);
    const al =
      alOverride === undefined
        ? allocationFor(lvl.k, g.key, budgetCtx)
        : alOverride;
    return {
      key,
      k: g.key,
      rows: g.rows,
      n: g.rows.length,
      pt,
      al,
      hasAl: al > 0,
      u: al > 0 ? (pt.total / al) * 100 : null,
      rem: al > 0 ? al - pt.total : null,
      d,
      kids,
      lvl,
    };
  };
  // Every employee loaded, so a Comp Manager id can be shown as "ID - Name".
  const directory = useMemo(
    () => allRows.map((r) => ({ id: r.empId, name: r.name })),
    [allRows],
  );
  const budRows = useMemo(() => {
    if (!L0) {
      // A Comp Manager sees one row: their own team.
      // With no team at this location, still show who this is: "EMP002 - Ashok Kumar".
      const name =
        rows.find((r) => r.compManager)?.compManager || selfLabel || "My Team";
      return [
        {
          key: "cm:me",
          k: name,
          rows,
          n: rows.length,
          pt: parts,
          al: allocated,
          hasAl: allocated > 0,
          u: allocated > 0 ? (parts.total / allocated) * 100 : null,
          rem: allocated > 0 ? allocated - parts.total : null,
          d: 0,
          kids: false,
          lvl: { k: "cm", n: "Comp Manager" },
        },
      ];
    }
    const out = [];
    groupRows(rows, L0.of).forEach((g) => {
      const key = `${L0.k}:${g.key}`;
      out.push(mkBudgetRow(L0, g, 0, Boolean(L1), key));
      if (L1 && open[key]) {
        if (L0.k === "te" && L1.k === "cm") {
          // Comp Managers allocated under THIS Tech-ED (Budget Distribution), with their
          // budget under it and the people of this Tech-ED's team they are Comp Manager for.
          const sheetLabels = Array.from(
            new Set(g.rows.map((r) => r.compManager).filter(Boolean)),
          );
          const found = compManagersUnder(
            g.key,
            budgetCtx,
            sheetLabels,
            directory,
          ).map((c) => ({
            ...c,
            mine: g.rows.filter((r) => sameOwnerAs(c.label, r.compManager)),
          }));
          // "Allocated" means the Tech-ED gave this Comp Manager a budget. A row with 0 budget is an
          // empty placeholder (even if the sheet lists him as Comp Manager of these people), so it is not shown.
          const kids = found.filter((c) => c.allocated > 0);
          if (kids.length === 0) {
            out.push({
              key: `none:${key}`,
              none: true,
              d: 1,
              k: "No comp manager allocated",
              rows: [],
              n: 0,
            });
          } else {
            kids.forEach((c) => {
              out.push(
                mkBudgetRow(
                  L1,
                  { key: c.label, rows: c.mine },
                  1,
                  false,
                  `${L1.k}:${key}:${c.label}`,
                  c.allocated,
                ),
              );
            });
          }
        } else {
          groupRows(g.rows, L1.of).forEach((c) =>
            out.push(mkBudgetRow(L1, c, 1, false, `${L1.k}:${key}:${c.key}`)),
          );
        }
      }
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, L0, L1, open, budgetCtx, parts, allocated, selfLabel, directory]);
  const CMM = !L0; // Comp Manager login: one row, no total line
  const overCount = budRows.filter(
    (r) => !r.none && r.d === 0 && r.hasAl && r.pt.total > r.al,
  ).length;

  /* Budget table filters + resizable columns (same kit as the Appraisal Sheet).
     Filters work on the top-level rows (Tech ED / team); an opened row keeps
     its Comp Managers underneath it. */
  const budTop = useMemo(() => budRows.filter((r) => !r.none && r.d === 0), [budRows]);
  const budKids = useMemo(() => {
    const m = new Map();
    let cur = null;
    budRows.forEach((r) => {
      if (!r.none && r.d === 0) {
        cur = r.key;
        m.set(cur, []);
      } else if (cur) m.get(cur).push(r);
    });
    return m;
  }, [budRows]);
  const budCols = useMemo(
    () => [
      { key: "bud_name", label: CMM ? "Comp Manager" : `${L0.n} / Team`, kind: "text", get: (r) => r.k },
      { key: "bud_n", label: "Team Size", kind: "number", num: true, get: (r) => r.n },
      { key: "bud_al", label: "Budget Allocated", kind: "number", num: true, get: (r) => (r.hasAl ? r.al : "") },
      { key: "bud_hike", label: "Hike", kind: "number", num: true, get: (r) => r.pt.hike },
      { key: "bud_pb", label: "PB", kind: "number", num: true, get: (r) => r.pt.pb },
      { key: "bud_rb", label: "RB", kind: "number", num: true, get: (r) => r.pt.rb },
      { key: "bud_total", label: "Total Utilised", kind: "number", num: true, get: (r) => r.pt.total },
      { key: "bud_rem", label: "Remaining Budget", kind: "number", num: true, get: (r) => (r.hasAl ? r.rem : 0) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [CMM, L0?.n],
  );
  const budTf = useTableFilters(budTop, budCols);
  const budRz = useColumnResize(BUD_W);
  useEffect(() => {
    const body = document.body;
    const MENU_H = 310; // height of the (smaller) filter menu
    let raf = 0;
    const clear = () => {
      cancelAnimationFrame(raf);
      body.classList.remove("bud-cf-open", "bud-cf-up");
    };
    // Keep the menu glued to the filter icon (it sits just above it) while the page scrolls.
    const follow = (btn) => {
      const t0 = performance.now();
      const tick = () => {
        if (!body.classList.contains("bud-cf-up") || !btn.isConnected) return;
        if (
          performance.now() - t0 > 500 &&
          !document.querySelector("[data-radix-popper-content-wrapper]")
        )
          return;
        const r = btn.getBoundingClientRect();
        const left = Math.max(8, Math.min(r.left, window.innerWidth - 240 - 8));
        body.style.setProperty("--bud-cf-bottom", `${window.innerHeight - r.top + 4}px`);
        body.style.setProperty("--bud-cf-left", `${left}px`);
        body.style.setProperty("--bud-cf-avail", `${r.top - 8}px`);
        raf = requestAnimationFrame(tick);
      };
      tick();
    };
    const down = (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const btn = t.closest(".bud-ft [data-colfilter]");
      if (btn) {
        cancelAnimationFrame(raf);
        body.classList.add("bud-cf-open");
        // Open upward when there is room above the icon; otherwise use the normal placement.
        if (btn.getBoundingClientRect().top >= MENU_H) {
          body.classList.add("bud-cf-up");
          follow(btn);
        } else body.classList.remove("bud-cf-up");
      } else if (!t.closest("[data-radix-popper-content-wrapper]")) clear();
    };
    document.addEventListener("pointerdown", down, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      clear();
    };
  }, []);

  /* ---- ratings ---- */
  const ratingCounts = [1, 2, 3, 4, 5].map(
    (r) => rows.filter((x) => ratingOf(x) === r).length,
  );
  const ratingParts = ratingCounts.map((c, i) => ({
    label: `${i + 1} · ${MANAGER_RATING_LABELS[i + 1]}`,
    value: c,
    color: RATING_COLORS[i],
  }));

  // Average hike and average Total Reward hike for any group, as on the Summary cards.
  const groupStats = (list) => ({
    count: list.length,
    hike: list.length ? `${avgHikePct(list).toFixed(2)}%` : "—",
    reward: (() => {
      const withPrev = list.filter((r) => num(r.previousAppraisalTotalCtcWithRewards) > 0);
      return withPrev.length ? `${avgBy(withPrev, totalRewardsHikePct).toFixed(2)}%` : "—";
    })(),
  });

  /* ---- compare with previous Annual cycles (same people only) ---- */
  const compareCycles = useCompareCycles();
  // History is always read here: last year's Target PB lives in each person's own history.
  const prev = usePreviousCycleData(rows, true);
  const tgt = targetPair(rows, prev.historyOf);
  const gapPct = tgt.target ? ((tgt.paid - tgt.target) / tgt.target) * 100 : 0;
  const hikeLines = cmp
    .map((key) => {
      const c = compareCycles.find((x) => x.key === key);
      if (!c) return null;
      const pairs = [];
      rows.forEach((r) => {
        const rec = (prev.historyOf(r.empId) || []).find(
          (h) => cycleKeyOf(h.cycleName) === key,
        );
        const p = rec ? recordHikePct(rec) : null;
        if (p !== null) pairs.push([calcHikePct(r), p]);
      });
      if (pairs.length < MIN_GROUP) return { key, c, few: true };
      const cur = avgBy(pairs, (x) => x[0]);
      const old = avgBy(pairs, (x) => x[1]);
      return { key, c, cur, old };
    })
    .filter(Boolean);

  const openList = (title, list_) => {
    setList({ title, rows: list_, cols: OVERVIEW_PEOPLE_COLS });
    setTimeout(() => {
      const el = document.getElementById("ov-people");
      if (el && el.scrollIntoView)
        el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 0);
  };

  // Card click: show the budget table and mark the rows that are over their budget.
  const toggleOver = () => {
    if (!overCount) return;
    const next = !hlOver;
    setHlOver(next);
    if (!next) return;
    setPanel("b");
    setBudgetView("t");
    setTimeout(() => {
      const el = document.querySelector("tr.ov-hl") || document.getElementById("ov-budget");
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 0);
  };

  /* ---- title row ---- */
  const isHR = access.role === "hr" || access.role === "locationHr" || effectiveId === "hr";
  const canOpenCycle =
    isHR && access.canScreen(HR_TAB_SCREENS["appraisal-cycle"]);
  const canOpenSheet = access.canScreen("appraisalSheet");

  /* ---- KPI tiles ---- */
  const tiles = [];
  tiles.push(
    <div className="tile" key="edited">
      <small>Edited vs remaining to edit</small>
      <b className="big">
        {n ? ((editedCount / n) * 100).toFixed(1) : "0.0"}
        <span className="un">%</span>
      </b>
      <div className="sub gap">
        {inr(editedCount)} edited by hand · {inr(remaining)} remaining
      </div>
      <Seg
        unit={unit}
        total={n}
        parts={[
          { label: "Edited", value: editedCount, color: C.pb },
          { label: "Remaining", value: remaining, color: C.left },
        ]}
      />
      <Legend
        items={[
          ["Edited", C.pb],
          ["Remaining", C.left],
        ]}
      />
    </div>,
  );
  tiles.push(
    <div className="tile" key="budget">
      <small>Budget used</small>
      <b
        className="big"
        style={usedPct > 100 ? { color: "var(--err)" } : undefined}
      >
        {usedPct.toFixed(1)}
        <span className="un">%</span>
      </b>
      <div className="sub gap">
        {allocated
          ? `${fmMoney(used)} of ${fmMoney(allocated)} · ${used > allocated ? `over by ${fmMoney(used - allocated)}` : `${fmMoney(allocated - used)} left`}`
          : `${fmMoney(used)} used · no allocation found`}
      </div>
      <Seg
        unit={unit}
        total={Math.max(allocated, used)}
        parts={[
          { label: "Hike", value: parts.hike, color: C.hike },
          { label: "PB", value: parts.pb, color: C.pb },
          { label: "RB", value: parts.rb, color: C.rb },
          {
            label: "Left",
            value: Math.max(allocated - used, 0),
            color: C.left,
          },
        ]}
      />
      <Legend
        items={[
          ["Hike", C.hike],
          ["PB", C.pb],
          ["RB", C.rb],
          ["Left", C.left],
        ]}
      />
    </div>,
  );
  tiles.push(
    <div className="tile" key="hike">
      <small>Average hike % (per person)</small>
      <b className="big">
        {avgHike.toFixed(2)}
        <span className="un">%</span>
      </b>
      <div
        className="sub gap"
        style={{
          marginBottom: hikeLines.length || (prev.loading && cmp.length) ? 10 : 0,
        }}
      >
        Across {inr(n)} people · hike amount {fmMoney(parts.hike)}
      </div>
      {prev.loading && cmp.length > 0 ? (
        <div className="dl mut">
          Loading previous cycles… {inr(prev.progress.done)} /{" "}
          {inr(prev.progress.total)}
        </div>
      ) : null}
      {hikeLines.map((l) =>
        l.few ? (
          <div className="dl mut" key={l.key}>
            vs {l.c.name}: not enough people
          </div>
        ) : (
          <div className="dl" key={l.key}>
            vs {l.c.name} <b>{l.old.toFixed(2)}%</b>{" "}
            <Arrow
              d={l.cur - l.old}
              txt={`${Math.abs(l.cur - l.old).toFixed(2)} pts`}
            />
          </div>
        ),
      )}
    </div>,
  );
  tiles.push(
    <div className="tile" key="trh">
      <small>Total Reward average hike % (per person)</small>
      <b className="big">
        {avgTotalReward.toFixed(2)}
        <span className="un">%</span>
      </b>
      <div className="sub gap">
        Across {inr(trRows.length)} people · total rewards hike amount{" "}
        {fmMoney(totalRewardAmount)}
      </div>
    </div>,
  );
  tiles.push(
    <div className="tile" key="pbt">
      <small>PB vs Target PB</small>
      <b
        className="big"
        style={gapPct > 0 ? { color: "var(--amber)" } : undefined}
      >
        {gapPct > 0 ? "+" : gapPct < 0 ? "−" : ""}
        {Math.abs(gapPct).toFixed(1)}
        <span className="un">%</span>
      </b>
      <div className="sub gap">
        {gapPct > 0 ? "Over" : "Under"} target · {inr(tgt.n)} people with a
        last-year target
      </div>
      <div className="dl">
        PB paid (this year){" "}
        <b data-tip={money(tgt.paid)}>{fmMoney(tgt.paid)}</b>
      </div>
      <div className="dl">
        Target PB (last year){" "}
        <b data-tip={money(tgt.target)}>{fmMoney(tgt.target)}</b>
      </div>
      {prev.loading ? (
        <div className="dl mut">
          Reading last year&apos;s targets… {inr(prev.progress.done)} /{" "}
          {inr(prev.progress.total)}
        </div>
      ) : null}
    </div>,
  );
  if (L0) {
    tiles.push(
      <div
        className="tile"
        key="over"
        role="button"
        tabIndex={0}
        aria-pressed={hlOver}
        onClick={toggleOver}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleOver();
          }
        }}
        style={{
          cursor: overCount ? "pointer" : "default",
          outline: hlOver && overCount ? "2px solid var(--amber)" : undefined,
        }}
      >
        <small>{L0.n}s over utilization</small>
        <b
          className="big"
          style={overCount ? { color: "var(--amber)" } : undefined}
        >
          {overCount}
        </b>
        <div className="sub">Warning only, nothing is blocked</div>
      </div>,
    );
  }
  const tileRows = balanceRows(tiles, 6);

  /* ---- ratings tile ---- */
  const ratingsBody =
    ratingView === "d" ? (
      <Donut3D parts={ratingParts} total={n} />
    ) : ratingView === "c" ? (
      <div className="vcol">
        {ratingParts.map((p, i) => {
          const mx = Math.max(...ratingCounts, 1);
          return (
            <div
              key={p.label}
              data-tip={`${p.label}: ${p.value} (${n ? ((p.value / n) * 100).toFixed(1) : 0}%)`}
            >
              <b>
                {unit === "p"
                  ? `${n ? ((p.value / n) * 100).toFixed(0) : 0}%`
                  : p.value}
              </b>
              <i
                style={{
                  height: Math.max(2, (p.value / mx) * 100),
                  background: RATING_COLORS[i],
                }}
              />
              <span>{p.label}</span>
            </div>
          );
        })}
      </div>
    ) : (
      <>
        <Seg
          unit={unit}
          total={n}
          parts={ratingParts.map((p) => ({
            ...p,
            label: p.label,
            tip: `${p.label.split(" · ").slice(0, 2).join(" · ")}: ${p.value} (${n ? ((p.value / n) * 100).toFixed(1) : 0}%)`,
          }))}
        />
        <div className="rat-cards">
          {ratingParts.map((p, i) => {
            const st = groupStats(rows.filter((x) => ratingOf(x) === i + 1));
            return (
              <div key={p.label} className="rat-card">
                <div className="rat-name">
                  <i style={{ background: p.color }} />
                  <span>
                    <b>Rating {i + 1}</b>
                    <small>{MANAGER_RATING_LABELS[i + 1]}</small>
                  </span>
                </div>
                <b>{inr(st.count)} people</b>
                <span className="mut">{st.hike} Avg Hike</span>
                <span className="mut">{st.reward} Avg Total Reward Hike</span>
              </div>
            );
          })}
        </div>
      </>
    );

  /* ---- budget by level ---- */
  const mx =
    Math.max(
      1,
      ...budRows.filter((r) => !r.none).map((r) => Math.max(r.al, r.pt.total)),
    ) * 1.08;
  const remText = (r) =>
    !r.hasAl ? (
      "0"
    ) : r.rem < 0 ? (
      <span style={{ color: "var(--err)", fontWeight: 700 }}>
        Over by {fmAmt(-r.rem)}
      </span>
    ) : (
      fmAmt(r.rem)
    );
  const utilText = (u) => (
    <span
      style={{ fontWeight: 700, color: u > 100 ? "var(--err)" : "var(--navy)" }}
    >
      {(u ?? 0).toFixed(1)}%
    </span>
  );
  const rowName = (r) => (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        paddingLeft: r.d * 22,
        minWidth: 0,
      }}
    >
      {r.kids ? (
        <button
          type="button"
          className="ex"
          style={{ flexShrink: 0 }}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((p) => ({ ...p, [r.key]: !p[r.key] }));
          }}
        >
          {open[r.key] ? "▾" : "▸"}
        </button>
      ) : (
        <span style={{ width: 14, flexShrink: 0 }} />
      )}
      <span style={{ fontWeight: r.d ? 500 : 700, minWidth: 0, overflowWrap: "anywhere" }}>{r.k}</span>
    </span>
  );
  const noCmName = (r) => (
    <span
      className="mut"
      style={{
        display: "inline-block",
        paddingLeft: r.d * 22 + 20,
        fontStyle: "italic",
        fontWeight: 600,
      }}
    >
      {r.k}
    </span>
  );
  const peopleLink = (r) => (
    <button
      className="lnk"
      type="button"
      style={{ padding: 0 }}
      onClick={(e) => {
        e.stopPropagation();
        openList(`${r.k} · people`, r.rows);
      }}
    >
      People ›
    </button>
  );
  const allRow = {
    n,
    pt: parts,
    al: allocated,
    hasAl: allocated > 0,
    u: allocated > 0 ? (used / allocated) * 100 : null,
    rem: allocated > 0 ? allocated - used : null,
  };
  const BudgetLegend = ({ line }) => (
    <div className="sleg" style={{ marginTop: 8 }}>
      <span>
        <i style={{ background: C.hike }} />
        Hike
      </span>
      <span>
        <i style={{ background: C.pb }} />
        PB
      </span>
      <span>
        <i style={{ background: C.rb }} />
        RB
      </span>
      <span>
        <i
          style={
            line === "v"
              ? { width: 2, height: 12, background: "#111827", borderRadius: 0 }
              : { width: 12, height: 2, background: "#111827", borderRadius: 0 }
          }
        />
        Allocated
      </span>
    </div>
  );
  const cell = (v, al) => (
    <td className="n">
      <span style={{ fontWeight: 800, color: "var(--navy)" }}>{fmAmt(v)}</span>
      <div className="sub2">
        {al > 0 ? `${((v / al) * 100).toFixed(1)}%` : "–"}
      </div>
    </td>
  );
  const totCell = (pt, al) => {
    const u = al > 0 ? (pt.total / al) * 100 : null;
    return (
      <td className="n">
        <span
          style={{
            fontWeight: 800,
            color: u > 100 ? "var(--err)" : "var(--navy)",
          }}
        >
          {fmAmt(pt.total)}
        </span>
        <div
          className="sub2"
          style={u > 100 ? { color: "var(--err)" } : undefined}
        >
          {u === null ? "–" : `${u.toFixed(1)}%`}
        </div>
      </td>
    );
  };
  let budgetBody = null;
  if (budRows.length) {
    if (budgetView === "t") {
      const renderRow = (r) =>
        r.none ? (
          <tr key={r.key} className="data">
            <td className="rl" colSpan={BUD_KEYS.length}>
              {noCmName(r)}
            </td>
          </tr>
        ) : (
          <tr
            key={r.key}
            className={`data${r.kids ? " click" : ""}${
              hlOver && r.d === 0 && r.hasAl && r.pt.total > r.al ? " ov-hl" : ""
            }`}
            onClick={
              r.kids
                ? () => setOpen((p) => ({ ...p, [r.key]: !p[r.key] }))
                : undefined
            }
          >
            <td className="rl">{rowName(r)}</td>
            <td className="n">{inr(r.n)}</td>
            <td
              className="n"
              data-tip={
                r.hasAl
                  ? money(r.al)
                  : "No allocation found in Budget Master"
              }
            >
              {fmAmt(r.al)}
            </td>
            {cell(r.pt.hike, r.al)}
            {cell(r.pt.pb, r.al)}
            {cell(r.pt.rb, r.al)}
            {totCell(r.pt, r.al)}
            <td className="n">{remText(r)}</td>
            <td className="n">{peopleLink(r)}</td>
          </tr>
        );
      // Total line: the whole scope, or only the rows left after filtering.
      const filtered = budTf.activeCount > 0;
      let totN = allRow.n,
        totAl = allRow.al,
        totPt = parts,
        totRem = allRow.rem,
        totHasAl = allRow.hasAl;
      if (filtered) {
        totN = 0;
        totAl = 0;
        totPt = { hike: 0, pb: 0, rb: 0, total: 0 };
        budTf.rows.forEach((r) => {
          totN += r.n;
          totAl += r.hasAl ? r.al : 0;
          ["hike", "pb", "rb", "total"].forEach((k) => {
            totPt[k] += r.pt[k] || 0;
          });
        });
        totHasAl = totAl > 0;
        totRem = totHasAl ? totAl - totPt.total : null;
      }
      budgetBody = (
        <div className="bud-ft">
          <style>{BUD_POPUP_CSS + filterTableCss(".bud-ft", "table") +
            ".bud-ft .tw table th.ft-th{position:sticky;top:0;z-index:2}" +
            ".bud-ft .tw{overflow-x:auto}" +
            ".bud-ft .tw table tr.ov-hl td{background:#FDE9B8 !important}" +
            ".bud-ft .tw table tr.ov-hl td:first-child{box-shadow:inset 4px 0 0 #B45309}" +
            ".bud-ft .tw table td{overflow:hidden}" +
            ".bud-ft .tw table td.rl{min-width:0}" +
            ".bud-ft .tw table td:first-child{position:sticky;left:0;z-index:3;box-shadow:2px 0 4px -2px rgba(16,42,67,.28)}" +
            ".bud-ft .tw table th.ft-th:first-child{left:0;z-index:5;box-shadow:2px 0 4px -2px rgba(16,42,67,.28)}"}</style>
          <FilterStatus tf={budTf} noun={CMM ? "teams" : `${L0.n}s`} />
          <div className="tw">
            <table style={resizableTableStyle(budRz, BUD_KEYS)}>
              <ResizableCols rz={budRz} keys={BUD_KEYS} />
              <thead>
                <tr>
                  {budCols.map((c) => (
                    <BudTh
                      key={c.key}
                      tf={budTf}
                      rz={budRz}
                      col={c}
                      className={c.num ? "n" : ""}
                    />
                  ))}
                  <BudTh tf={budTf} noFilter col={{ key: "bud_people", label: "People" }} className="n" />
                </tr>
              </thead>
              <tbody>
                {budTf.rows.length === 0 ? (
                  <tr className="ft-empty">
                    <td colSpan={BUD_KEYS.length}>No rows match the filters.</td>
                  </tr>
                ) : (
                  budTf.rows.flatMap((r) => [
                    renderRow(r),
                    ...(budKids.get(r.key) || []).map(renderRow),
                  ])
                )}
                {CMM ? null : (
                  <tr className="tot">
                    <td className="rl">{filtered ? "Total (filtered)" : "Total"}</td>
                    <td className="n">{inr(totN)}</td>
                    <td className="n">{fmAmt(totAl)}</td>
                    {cell(totPt.hike, totAl)}
                    {cell(totPt.pb, totAl)}
                    {cell(totPt.rb, totAl)}
                    {totCell(totPt, totAl)}
                    <td className="n">
                      {remText({ hasAl: totHasAl, rem: totRem })}
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    } else if (budgetView === "b") {
      const pw = (v) => `${(v / mx) * 100}%`;
      budgetBody = (
        <>
          {budRows.map((r) =>
            r.none ? (
              <div
                className="brow"
                key={r.key}
                style={{ paddingLeft: r.d * 22 }}
              >
                <div className="h">{noCmName(r)}</div>
              </div>
            ) : (
              <div
                className="brow"
                key={r.key}
                style={{ paddingLeft: r.d * 22 }}
              >
                <div className="h">
                  {rowName({ ...r, d: 0 })}
                  <span className="mut" style={{ fontSize: 11 }}>
                    {inr(r.n)} people
                  </span>
                  {peopleLink(r)}
                </div>
                <div className="t">
                  <div className="track">
                    <div className="trk">
                      <div
                        data-tip={`Hike ${fmMoney(r.pt.hike)}`}
                        style={{ width: pw(r.pt.hike), background: C.hike }}
                      />
                      <div
                        data-tip={`PB ${fmMoney(r.pt.pb)}`}
                        style={{ width: pw(r.pt.pb), background: C.pb }}
                      />
                      <div
                        data-tip={`RB ${fmMoney(r.pt.rb)}`}
                        style={{ width: pw(r.pt.rb), background: C.rb }}
                      />
                    </div>
                    {r.hasAl ? (
                      <div
                        className="mk"
                        data-tip={`Allocated ${fmMoney(r.al)}`}
                        style={{ left: `calc(${pw(r.al)} - 1px)` }}
                      />
                    ) : null}
                  </div>
                  <div className="nums">
                    <span>
                      {utilText(r.u)}{" "}
                      <span className="mut">{`of ${fmAmt(r.al)}`}</span>
                    </span>
                    <span>{remText(r)}</span>
                  </div>
                </div>
              </div>
            ),
          )}
          <BudgetLegend line="v" />
        </>
      );
    } else {
      const H = 170;
      const ph = (v) => (v / mx) * H;
      budgetBody = (
        <>
          <div className="bcols">
            <div>
              {budRows
                .filter((r) => !r.none)
                .map((r) => (
                  <div className="bcol" key={r.key}>
                    <div style={{ fontSize: 12, marginBottom: 4 }}>
                      {utilText(r.u)}
                    </div>
                    <div
                      className="stk"
                      style={{ height: H, opacity: r.d ? 0.8 : 1 }}
                    >
                      <div
                        data-tip={`Hike ${fmMoney(r.pt.hike)}`}
                        style={{ height: ph(r.pt.hike), background: C.hike }}
                      />
                      <div
                        data-tip={`PB ${fmMoney(r.pt.pb)}`}
                        style={{ height: ph(r.pt.pb), background: C.pb }}
                      />
                      <div
                        data-tip={`RB ${fmMoney(r.pt.rb)}`}
                        style={{
                          height: ph(r.pt.rb),
                          background: C.rb,
                          borderRadius: "4px 4px 0 0",
                        }}
                      />
                      {r.hasAl ? (
                        <div
                          className="ln"
                          data-tip={`Allocated ${fmMoney(r.al)}`}
                          style={{ bottom: ph(r.al) }}
                        />
                      ) : null}
                    </div>
                    <div className="nm">
                      {r.kids ? (
                        <button
                          type="button"
                          className="lnk"
                          style={{ padding: 0 }}
                          onClick={() =>
                            setOpen((p) => ({ ...p, [r.key]: !p[r.key] }))
                          }
                        >
                          {open[r.key] ? "▾ " : "▸ "}
                          {r.k}
                        </button>
                      ) : (
                        r.k
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
          <BudgetLegend line="h" />
        </>
      );
    }
  }

  /* ---- recent activity ---- */
  const recent = (Array.isArray(audit) ? audit : [])
    .slice()
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 10);
  // The audit "field" column keeps only 20 characters, so a longer stored label
  // arrives cut off ("Appraisal Sheet upda", "Apply Criteria compl"). Give the
  // full label back when the stored text is the start of exactly one known label.
  const FULL_LABELS = [
    "Appraisal Sheet updated",
    "Appraisal Sheet generated",
    "Appraisal Sheet feedback refreshed",
    "Apply Criteria completed",
    "Cycle deleted before its start date.",
    "Employee import completed",
    "Eligibility import partially completed",
    "Bulk status partially completed",
    "Change partially completed",
  ];
  const fieldLabel = (v) => {
    const t = String(v ?? "");
    if (t.length < 18 || FULL_LABELS.includes(t)) return t;
    const hits = FULL_LABELS.filter(
      (label) => label.length > t.length && label.startsWith(t),
    );
    return hits.length === 1 ? hits[0] : t;
  };
  const fmtWhen = (v) => {
    const d = new Date(v);
    return Number.isNaN(d.getTime())
      ? String(v)
      : d.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        });
  };

  return (
    <div
      className="ovw"
      onMouseMove={onMove}
      onMouseLeave={() => {
        if (tipRef.current) tipRef.current.style.display = "none";
      }}
    >
      <div className="ovw-tip" ref={tipRef} />

      <div className="ovw-top">
      <div className="ttl">
        <h2>Appraisal Cycle: {cycleName || "—"}</h2>
        {cycleName ? (
          <span className="badge">{cycleInfo?.status || "Active"}</span>
        ) : null}
        <span className="meta">
          {inr(n)} employees in scope
          {canOpenCycle ? (
            <>
              {" · "}
              <button
                className="lnk"
                type="button"
                style={{ padding: 0 }}
                onClick={() => go("/employee-master?tab=appraisal-cycle")}
              >
                Open ›
              </button>
            </>
          ) : null}
        </span>
      </div>

      <div className="cmp">
        <span className="mut">Compare With</span>
        <YearMenu
          cycles={compareCycles}
          selected={cmp}
          onChange={(v) => setCmp(v)}
        />
        <span className="mut" style={{ fontSize: 11 }}>
          All appraisal cycles, same people only
        </span>
      </div>
      </div>

      <div className="ovw-sub">
      <div className="stabs">
        <button
          type="button"
          className={`stab${tab === "s" ? " on" : ""}`}
          onClick={() => setTab("s")}
        >
          Summary
        </button>
        <button
          type="button"
          className={`stab${tab === "a" ? " on" : ""}`}
          onClick={() => setTab("a")}
        >
          Recent Activity
        </button>
      </div>
        <span className="sp">
          <Toggle
            value={unit}
            onChange={setUnit}
            options={[
              ["n", "Numbers"],
              ["p", "%"],
            ]}
          />
        </span>
      </div>

      {tab === "s" ? (
        <>
          {tileRows.map((r, i) => (
            <div
              className="balrow"
              key={i}
              style={{
                gridTemplateColumns: `repeat(${r.length}, minmax(0, 1fr))`,
              }}
            >
              {r}
            </div>
          ))}

          <div className="tile" id="ov-budget" style={{ marginTop: 12 }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                marginBottom: 10,
              }}
            >
              <div className="stabs" style={{ margin: 0 }}>
                {[
                  ["b", CMM ? "Budget" : `Budget by ${L0.n}`],
                  ["r", "Ratings Summary"],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={`stab${panel === k ? " on" : ""}`}
                    aria-pressed={panel === k}
                    onClick={() => {
                      setPanel(k);
                      if (k !== "b") setList(null); // the People table belongs to the budget tab
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {panel === "b" ? (
                <Toggle
                  value={budgetView}
                  onChange={setBudgetView}
                  options={[
                    ["b", "Bars"],
                    ["c", "Columns"],
                    ["t", "Table"],
                  ]}
                />
              ) : (
                <Toggle
                  value={ratingView}
                  onChange={setRatingView}
                  options={[
                    ["s", "Bar"],
                    ["c", "Columns"],
                    ["d", "Donut"],
                  ]}
                />
              )}
            </div>
            {panel === "b" ? (
              <>
                {L1 ? (
                  <div className="mut" style={{ fontSize: 11.5, marginBottom: 8 }}>
                    Click a row to open its {L1.n}s
                  </div>
                ) : null}
                {budgetBody}
              </>
            ) : (
              <div className="rs-two">
                <div className="rs-col">
                  <div className="rat-head">
                    <h4 className="ovw-h">
                      Rating Distribution by Count &amp; % ({inr(n)} People)
                    </h4>
                    <span className="mut">
                      <b>{promos}</b> promotions ({n ? ((promos / n) * 100).toFixed(1) : 0}%)
                    </span>
                  </div>
                  <div className="rat-body">{ratingsBody}</div>
                </div>
                <div className="rs-col">
                  <div className="prm">
                    <h4 className="ovw-h">Promotion Metrics</h4>
                    <div className="prm-rows">
                      {[
                        ["Promoted", rows.filter(isPromoted)],
                        ["Not Promoted", rows.filter((r) => !isPromoted(r))],
                      ].map(([title, group]) => {
                        const st = groupStats(group);
                        return (
                          <div key={title} className="prm-row">
                            <div>
                              <b>{title}</b>
                              <span>
                                {inr(st.count)} people ·{" "}
                                {n ? ((st.count / n) * 100).toFixed(1) : 0}% of scope
                              </span>
                            </div>
                            <div>
                              <span>Avg Hike</span>
                              <b>{st.hike}</b>
                            </div>
                            <div>
                              <span>Avg Total Reward Hike</span>
                              <b>{st.reward}</b>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {list ? (
            <PeopleList
              key={list.title}
              list={list}
              onClose={() => setList(null)}
              canOpenSheet={canOpenSheet}
            />
          ) : null}
        </>
      ) : (
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>Screen</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={4} className="mut" style={{ padding: 14 }}>
                    No activity yet.
                  </td>
                </tr>
              ) : (
                recent.map((a, i) => {
                  const scr = screenOfSource(a.source);
                  return (
                    <tr className="data" key={a.id || i}>
                      <td className="rl">{fmtWhen(a.at)}</td>
                      <td>{a.user}</td>
                      <td>
                        {fieldLabel(a.field)} edited for{" "}
                        {a.employeeName || a.empId}
                        {a.to !== "" && a.to != null
                          ? ` (${a.from || "–"} → ${a.to})`
                          : ""}
                      </td>
                      <td>
                        <button
                          className="lnk"
                          type="button"
                          style={{ padding: 0 }}
                          onClick={() => go(scr.to)}
                        >
                          {scr.label} ›
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}