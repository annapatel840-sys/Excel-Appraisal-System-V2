import { memo, useEffect, useMemo, useRef, useState } from "react";

import { money as formatMoney, moneyCompact } from "@/lib/currency-format";
import { isExceptionRecord } from "@/lib/history-exceptions";
import { levelFor, loadRules, saveRules } from "@/lib/detail-highlight-rules";
import { PANEL_CSS } from "@/components/appraisal/detailPanelCss";
import {
  ConfigTab as HighlightRulesConfig,
  FeedbackTab,
  PANEL_MIN_W,
  buildInfo,
} from "@/components/appraisal/DetailSidePanel";
import { useEmployeeFeedback } from "@/lib/employee-feedback";
import { useEmployeeMasterInfo } from "./useEmployeeMasterInfo";
import { ExceptionalApprovalTrail } from "./ExceptionalApprovalTrail";
import { EXC_PANEL_CSS } from "./exceptionalPanelCss";
import {
  SECTION_ORDER,
  averageAnnualHikePct,
  bonusHistorySummary,
  bonusTotals,
  buildFacts,
  buildFyRows,
  buildHikeYear,
  buildWarnings,
  currentMonthIdx,
  cycleAbbr,
  cycleShort,
  hikePctOfRecord,
  isNewJoiner,
  isPromotionRecord,
  monthLabel,
  num,
  splitHistory,
} from "./exceptional-panel-data";

/* ============================================================
   DETAILED SCREEN > PANEL, EXCEPTIONAL CYCLE

   The same "Employee Information" panel as the regular Detailed
   Screen, made for an Exceptional request:

     header   : name · ID with an ⓘ card (Tech-ED)
     Info     : approval, key facts and warnings, employee details,
                bonus this FY, budget, flags
     Insights : Bonus (this FY by month), Hike, Total Rewards and a
                year-by-year list, for the last 3 / 5 / 7 cycles,
                ordered by the field you are on
     Feedback : ratings and written feedback
     Config   : which Insights sections to show, highlight rules

   View only. Everything shown is worked out from data the
   Detailed Screen already has; nothing is fetched or saved here.
   Only the panel's own view choices and highlight rules are kept,
   in this browser.
============================================================ */

const MIN_W = PANEL_MIN_W;
const MAX_W = 720;
const STEP_W = 40;
const WIDE_AT = 500;
const TABS = [
  ["info", "Info"],
  ["insights", "Insights"],
  ["feedback", "Feedback"],
  ["config", "Config"],
];
const SECTION_NAME = { bonus: "Bonus", hike: "Hike", rewards: "Total Rewards" };
const STATUS_TAG = {
  paid: ["xp-s-paid", "✓ Paid"],
  part: ["xp-s-part", "◐ Partly paid"],
  due: ["xp-s-due", "Pending"],
  over: ["xp-s-over", "! Overdue"],
  new: ["xp-s-new", "New · this request"],
};

/* ---------- small helpers ---------- */

const inr = (n) => formatMoney(Math.round(num(n)));
const short = (n) => moneyCompact(num(n), { withSymbol: false });
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const signed = (n) => `${n >= 0 ? "+" : "−"}${short(Math.abs(n))}`;
const blank = (v) => v === null || v === undefined || String(v).trim() === "" || v === "—";
const show = (v) => (blank(v) ? "–" : String(v));
const tone = (p) => (p > 100 ? "rp-bad" : p > 90 ? "rp-warn" : "rp-ok");

/* ---------- "My view" (kept in this browser) ---------- */

const VIEW_KEY = "exc.panel.view";
const DEFAULT_VIEW = { sections: { bonus: 1, hike: 1, rewards: 1, yby: 1 }, ncy: 3 };
const loadView = () => {
  try {
    const v = JSON.parse(window.localStorage.getItem(VIEW_KEY));
    if (v && typeof v === "object") {
      return {
        sections: { ...DEFAULT_VIEW.sections, ...(v.sections || {}) },
        ncy: [3, 5, 7].includes(v.ncy) ? v.ncy : DEFAULT_VIEW.ncy,
      };
    }
  } catch {
    // storage unavailable or damaged: use the default
  }
  return { sections: { ...DEFAULT_VIEW.sections }, ncy: DEFAULT_VIEW.ncy };
};
const saveView = (view) => {
  try {
    window.localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    // storage unavailable: the choice still works for this visit
  }
};
const resetView = () => {
  try {
    window.localStorage.removeItem(VIEW_KEY);
  } catch {
    // nothing to reset
  }
};

const Empty = ({ children }) => <div className="rp-info">{children}</div>;

/* ============================================================
   THE PANEL
============================================================ */

function ExceptionalSidePanelView({
  employee: employeeProp,
  rows,
  priorCycles,
  feedbackItems,
  currentCycleName,
  live,
  liveHike,
  liveTpn,
  ctc,
  pbSummary,
  rbSummary,
  approvalEmployee,
  stageText,
  focusKind,
  width,
  maxWidth,
  onWidthChange,
  onClose,
}) {
  const [tab, setTab] = useState("info");
  // Date of Joining and experience come from Employee Master; ratings come from Feedback & Rating.
  const master = useEmployeeMasterInfo(employeeProp?.empId);
  const ownFeedback = useEmployeeFeedback(employeeProp?.empId);
  const feedback = feedbackItems?.length ? feedbackItems : ownFeedback.items;
  const employee = useMemo(() => {
    if (!employeeProp) return employeeProp;
    const out = { ...employeeProp };
    const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";
    // Employee Master: Date of Joining, Org. and Total experience (as on 1st Jan).
    if (master) {
      if (has(master.doj)) out.doj = master.doj;
      if (has(master.orgExp)) out.wissenExperience = master.orgExp;
      if (has(master.totalExp)) out.totalExperience = master.totalExp;
      // Last Appraisal Month and Year, and the Tech-ED/BU Head Name (ⓘ card), from Employee Master.
      if (has(master.lastAppraisal)) out.lastAppraisalDate = master.lastAppraisal;
      const techEd =
        master.rawEmployee?.tech_ed_bu_head_name || master.rawEmployee?.tech_ed_name || master.rawEmployee?.appraiser_tech_ed || master.appraiser || master.superManager;
      if (has(techEd)) out.appraiserTechED = techEd;
    }
    // Feedback & Rating: the newest row that has each value (rows come newest first).
    const latest = (field) => (feedback || []).map((it) => it[field]).find((v) => has(v) && Number(v) !== 0 && v !== "0");
    const mr = latest("mr");
    const rr = latest("rr");
    const gm = latest("gm");
    const cr = latest("cr");
    if (has(mr)) out.managerRating = mr;
    if (has(rr)) out.rrPercent = rr;
    if (has(gm)) out.grossMargin = gm;
    if (has(cr)) out.clientRating = cr;
    return out;
  }, [employeeProp, master, feedback]);
  const [rules, setRules] = useState(loadRules);
  const [view, setView] = useState(loadView);
  const [dragging, setDragging] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const panelRef = useRef(null);

  const maxW = Math.max(MIN_W, Math.round(maxWidth || MAX_W));
  const wide = width >= WIDE_AT;
  const empKey = employee?.empId || "";
  useEffect(() => setCardOpen(false), [empKey]);

  const updateRules = (next) => {
    setRules(next);
    saveRules(next);
  };
  const updateView = (fn) =>
    setView((prev) => {
      const next = fn({ sections: { ...prev.sections }, ncy: prev.ncy });
      saveView(next);
      return next;
    });

  const history = priorCycles || [];
  const annual = useMemo(() => history.filter((r) => !isExceptionRecord(r)), [history]);

  /* ----- this FY's PB and RB, by month ----- */
  const nowIdx = currentMonthIdx();
  const bonus = useMemo(() => {
    const make = (summary, liveNew, fallbackMonth) => ({
      summary: summary || {},
      rows: buildFyRows(summary, { liveNew, fallbackMonth, nowIdx }),
      totals: bonusTotals(summary, liveNew),
    });
    return {
      PB: make(pbSummary, live?.pb, employee?.monthPB),
      RB: make(rbSummary, live?.rb, employee?.monthRB),
    };
  }, [pbSummary, rbSummary, live?.pb, live?.rb, employee?.monthPB, employee?.monthRB, nowIdx]);

  const targetSet = num(annual[0]?.targetPB) || num(employee?.targetPBAllocatedForMay);
  const pbPaid = num(pbSummary?.paid);
  const newJoiner = isNewJoiner({ summaryPB: pbSummary, summaryRB: rbSummary, employee, priorCycles: history });
  const warnings = useMemo(
    () => buildWarnings({ bonus, newJoiner, targetSet, tpnNow: liveTpn, pbPaid, money: inr }),
    [bonus, newJoiner, targetSet, liveTpn, pbPaid],
  );
  const criteria = employee?.targetPBCriteria || annual[0]?.criteria || "";
  const facts = useMemo(
    () => buildFacts({ bonus, newJoiner, joinedOn: employee?.doj, targetSet, pbPaid, criteria, money: inr }),
    [bonus, newJoiner, employee?.doj, targetSet, pbPaid, criteria],
  );

  /* ----- flags (same rules as the regular panel, worked out on this FY's totals) ----- */
  const info = useMemo(
    () =>
      employee
        ? buildInfo(employee, annual, { pb: bonus.PB.totals.total, rb: bonus.RB.totals.total }, rules)
        : { items: [], flags: [] },
    [employee, annual, bonus, rules],
  );
  // A bonus-only request has no hike on purpose, so "No hike this cycle" is not a flag here.
  const flags = useMemo(() => {
    const order = { red: 0, amber: 1, green: 2 };
    return info.flags
      .filter((f) => f.title !== "No hike this cycle")
      .sort((a, b) => order[a.level] - order[b.level]);
  }, [info]);
  const nRed = flags.filter((f) => f.level === "red").length;
  const nAmber = flags.filter((f) => f.level === "amber").length;

  /* ----- resize (drag the left edge) ----- */
  const startDrag = (event) => {
    event.preventDefault();
    const x0 = event.clientX;
    const w0 = panelRef.current ? panelRef.current.getBoundingClientRect().width : width;
    setDragging(true);
    const move = (ev) => onWidthChange(Math.max(MIN_W, Math.min(maxW, Math.round(w0 + (x0 - ev.clientX)))));
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      setDragging(false);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  };

  const sharedProps = {
    employee,
    rules,
    bonus,
    warnings,
    facts,
    annual,
    history,
    view,
    live,
    liveHike,
    liveTpn,
    ctc,
    targetSet,
    pbPaid,
    focusKind,
  };

  return (
    <div
      ref={panelRef}
      className={`rp${wide ? " rp-wide" : ""}${dragging ? " rp-dragging" : ""}`}
      style={{ width: "100%", minWidth: 0, maxWidth: "none", borderRadius: 10 }}
      aria-label="Employee Information"
    >
      <style>{PANEL_CSS + EXC_PANEL_CSS}</style>
      <div className="rp-grip" title="Drag to resize" onPointerDown={startDrag} />

      <div className="rp-head xp-head">
        <div className="rp-who xp-who">
          {employee ? (
            <>
              <b className="xp-nm">
                <span className="xp-name">{show(employee.name) === "–" ? employee.empId : employee.name}</span>
                <span className="xp-id">{employee.empId}</span>
                <button
                  type="button"
                  className="xp-ii"
                  aria-expanded={cardOpen}
                  aria-label="Tech-ED"
                  title="Tech-ED"
                  onClick={() => setCardOpen((v) => !v)}
                >
                  ⓘ
                </button>
              </b>
              <small>{show(employee.designation) === "–" ? "" : employee.designation}</small>
            </>
          ) : (
            <b>Employee Information</b>
          )}
        </div>
        <button
          type="button"
          className="rp-ic rp-zoom"
          title="Decrease panel width"
          aria-label="Decrease panel width"
          disabled={width <= MIN_W}
          onClick={() => onWidthChange(Math.max(MIN_W, width - STEP_W))}
        >
          −
        </button>
        <button
          type="button"
          className="rp-ic rp-zoom"
          title="Increase panel width"
          aria-label="Increase panel width"
          disabled={width >= maxW}
          onClick={() => onWidthChange(Math.min(maxW, width + STEP_W))}
        >
          +
        </button>
        <button type="button" className="rp-ic" title="Close" aria-label="Close panel" onClick={onClose}>
          ✕
        </button>
      </div>
      {cardOpen && employee ? (
        <div className="xp-ip">
          <div>
            <em>Tech-ED</em>
            {show(employee.appraiserTechED)}
          </div>
        </div>
      ) : null}

      <div className="rp-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
            {label}
            {k === "info" && nRed + nAmber > 0 ? (
              <>
                {" "}
                <span className={`rp-bd rp-bd-${nRed ? "red" : "amber"}`}>{nRed + nAmber}</span>
              </>
            ) : null}
          </button>
        ))}
      </div>

      <div className="rp-body">
        {!employee ? (
          <Empty>Select an employee to see their info.</Empty>
        ) : tab === "info" ? (
          <InfoTab
            {...sharedProps}
            flags={flags}
            rows={rows}
            approvalEmployee={approvalEmployee}
            stageText={stageText}
          />
        ) : tab === "insights" ? (
          <InsightsTab
            {...sharedProps}
            onCustomize={() => setTab("config")}
            onCycles={(n) => updateView((v) => ({ ...v, ncy: n }))}
          />
        ) : tab === "feedback" ? (
          <FeedbackTab
            employee={employee}
            history={annual}
            items={feedback}
            currentCycleName={currentCycleName}
          />
        ) : (
          <ConfigTab
            view={view}
            onView={updateView}
            onReset={() => {
              resetView();
              setView(loadView());
            }}
            rules={rules}
            onRules={updateRules}
            rows={rows}
            HighlightRulesConfig={HighlightRulesConfig}
          />
        )}
      </div>
    </div>
  );
}

export const ExceptionalSidePanel = memo(ExceptionalSidePanelView);

/* ============================================================
   INFO
============================================================ */

function InfoTab({
  employee,
  rules,
  bonus,
  warnings,
  facts,
  flags,
  live,
  liveHike,
  rows,
  approvalEmployee,
  stageText,
  history,
  pbPaid,
}) {
  const orgYrs = parseFloat(employee.wissenExperience) || 0;
  const proRata = orgYrs > 0 && orgYrs < 1 ? orgYrs : 1;
  const base = num(employee.currentAnnualBasePay);
  const ctx = {
    raw: employee,
    doj: employee.doj || "",
    hikePctNow: base ? (num(liveHike) / base) * 100 : 0,
    proRata,
  };
  const details = [
    ["Org. Exp As On 1st Jan", employee.wissenExperience, "orgExp"],
    ["Total Experience As On 1st Jan", employee.totalExperience, "totalExp"],
    ["Date Of Joining", employee.doj, "doj"],
    ["Manager Rating (Last Cycle)", employee.managerRating, "rating"],
    ["RR% (Last Cycle)", employee.rrPercent, "rr"],
    ["Gross Margin (Last Cycle)", employee.grossMargin, "grossMargin"],
    ["Client Rating", employee.clientRating, "clientRating"],
    ["Last Appraisal", employee.lastAppraisalDate, "lastAppraisal"],
  ];
  // Title Case for every label / heading in this tab ("PB" / "FY" stay as typed).
  const titleCase = (text) =>
    String(text ?? "").replace(/(^|[\s(/\-–])([a-z])/g, (_, lead, ch) => lead + ch.toUpperCase());
  // Every closed cycle this employee was part of, newest first.
  const cycleList = (history || []).map((rec) => ({
    name: rec.cycleName,
    type: isExceptionRecord(rec) ? "Exceptional" : "Annual",
    newBasePay: Number(rec.newBasePay) || Number(rec.payrollNewBasePay) || 0,
    hike: Number(rec.hikeAmount) || 0,
    hikePct: Number(rec.hikePct) || 0,
  }));

  // Bonus this FY before this request: what is paid, what is pending and when.
  const bonusLines = ["PB", "RB"].map((code) => {
    const b = bonus[code];
    const months = [
      ...new Set(b.rows.filter((r) => r.st !== "new" && r.amt - r.paid > 0).map((r) => r.m).filter(Boolean)),
    ];
    return { code, paid: b.totals.paid, pending: b.totals.pending, months: months.join(", ") };
  });
  const annualRec = splitHistory(history).lastAnnual;
  const targetSet = num(annualRec?.targetPB) || num(employee.targetPBAllocatedForMay);
  const criteria = employee.targetPBCriteria || annualRec?.criteria || "";

  return (
    <>
      {/* The stage card is 23% narrower than a normal half-width card so the
          approval status and "Approved by …" lines sit beside it, not under it. */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
        <div
          className="xp-card"
          style={
            approvalEmployee
              ? { flex: "0 0 auto", width: "calc((100% - 6px) / 2 * 0.77)" }
              : { flex: "0 0 auto", width: "calc((100% - 6px) / 2)" }
          }
        >
          <em>Approval Stage</em>
          <b>{stageText || "Draft · Not Sent"}</b>
        </div>
        {approvalEmployee ? (
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <ExceptionalApprovalTrail employee={approvalEmployee} />
          </div>
        ) : null}
      </div>

      <div className="xp-sh">Employee Details</div>
      <div className="xp-cards">
        {details.map(([label, value, key]) => {
          const lv = levelFor(rules, ctx, key);
          return (
            <div key={label} className={`xp-card${lv ? ` xp-${lv}` : ""}`}>
              <em>{label}</em>
              <b>{show(value)}</b>
            </div>
          );
        })}
      </div>

      <div className="xp-sh">Previous Appraisal Cycles</div>
      {cycleList.length ? (
        <div className="xp-kf">
          {cycleList.map((c, i) => (
            <div key={`${c.name}-${i}`} className="xp-k">
              <em>{`${c.name} · ${c.type}`}</em>
              <b>
                {`New Base Pay ${inr(c.newBasePay)} · Hike ${inr(c.hike)}${c.hikePct ? ` (${c.hikePct}%)` : ""}`}
              </b>
            </div>
          ))}
        </div>
      ) : (
        <div className="xp-none">No Previous Appraisal Cycles.</div>
      )}

      <div className="xp-sh">Key Facts</div>
      {warnings.length || facts.length ? (
        <div className="xp-kf">
          {warnings.map((w, i) => (
            <div key={`w${i}`} className="xp-k xp-k-w">
              <em>⚠ Warning</em>
              <b>{w.t}</b>
            </div>
          ))}
          {facts.map((f, i) => (
            <div key={`f${i}`} className={`xp-k xp-k-${f[0]}`}>
              <em>{titleCase(f[1])}</em>
              <b>{f[2]}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="xp-none">Nothing Unusual For This Employee.</div>
      )}

      <div className="xp-cards" style={{ marginTop: 10 }}>
        <div className="xp-card xp-wide">
          <em>Bonus This FY (Before This Request)</em>
          <table className="xp-bg">
            <thead>
              <tr>
                <th />
                <th>Paid</th>
                <th>Pending</th>
                <th>Months / Criteria</th>
              </tr>
            </thead>
            <tbody>
              {bonusLines.map((l) => (
                <tr key={l.code}>
                  <th scope="row">{l.code}</th>
                  <td>{inr(l.paid)}</td>
                  <td>{inr(l.pending)}</td>
                  <td>{l.months || "–"}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Target PB</th>
                <td colSpan={2}>{targetSet ? `${inr(targetSet)} set · ${inr(pbPaid)} paid` : "–"}</td>
                <td>{show(criteria)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="rp-fbh">Flags · {flags.filter((f) => f.level !== "green").length} To Check</div>
      {flags.length ? (
        <ul className="rp-flags">
          {flags.map((f, i) => (
            <li key={`${f.title}-${i}`} className={`rp-fl rp-fl-${f.level}`}>
              <b>{titleCase(f.title)}</b>
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rp-muted">Nothing To Flag.</div>
      )}
    </>
  );
}

/* ============================================================
   INSIGHTS
============================================================ */

function InsightsTab({
  employee,
  bonus,
  warnings,
  history,
  view,
  live,
  liveHike,
  liveTpn,
  ctc,
  targetSet,
  pbPaid,
  focusKind,
  onCycles,
  onCustomize,
}) {
  const kind = SECTION_ORDER[focusKind] ? focusKind : "none";
  const order = SECTION_ORDER[kind];
  const visible = order.filter((s) => view.sections[s]);
  const first = visible.find((s) => s !== "yby");

  // Only the section you are on is open; the others show one summary line.
  const [open, setOpen] = useState({});
  useEffect(() => setOpen({}), [kind, employee?.empId]);
  const isOpen = (s) => (open[s] != null ? open[s] : s === first);

  const shown = history.slice(0, view.ncy);
  const hy = useMemo(
    () => buildHikeYear({ employee, priorCycles: history, hikeNow: liveHike }),
    [employee, history, liveHike],
  );
  const ctcLast = num(ctc?.last);
  const ctcNow = num(ctc?.now);
  const ctcDiff = ctcNow - ctcLast;
  const ctcPct = ctcLast ? (ctcDiff / ctcLast) * 100 : 0;

  const chartData = useMemo(() => {
    const past = [...shown].reverse().map((r) => ({
      l: cycleAbbr(r),
      ex: isExceptionRecord(r),
      hk: num(r.hikeAmount),
      pb: num(r.performanceBonus),
      rb: num(r.retentionBonus),
      tp: num(r.targetPB),
      ct: num(r.newCTC),
    }));
    return [
      ...past,
      {
        l: "Now",
        live: true,
        hk: num(liveHike),
        pb: bonus.PB.totals.total,
        rb: bonus.RB.totals.total,
        tp: num(liveTpn),
        ct: ctcNow,
      },
    ];
  }, [shown, liveHike, liveTpn, bonus, ctcNow]);

  const summaryOf = (s) => {
    if (s === "bonus") {
      const t = ["PB", "RB"].reduce(
        (a, c) => ({
          total: a.total + bonus[c].totals.total,
          paid: a.paid + bonus[c].totals.paid,
          pending: a.pending + bonus[c].totals.pending,
          nw: a.nw + bonus[c].totals.nw,
        }),
        { total: 0, paid: 0, pending: 0, nw: 0 },
      );
      return `PB+RB this FY ${short(t.total)} · paid ${short(t.paid)} · pending ${short(t.pending)}${t.nw ? ` · new ${short(t.nw)}` : ""}`;
    }
    if (s === "hike") return `This year ${f1(hy.totalPct)}% · new base ${short(hy.newBase)}`;
    if (s === "rewards") {
      return ctcLast
        ? `Total CTC ${short(ctcLast)} → ${short(ctcNow)} (${ctcPct >= 0 ? "+" : ""}${f1(ctcPct)}%)`
        : `Total CTC ${short(ctcNow)}`;
    }
    return "";
  };

  const bonusHist = bonusHistorySummary(shown);
  const bonusWarn = warnings.filter((w) => w.c === "PB" || w.c === "RB" || w.c === "tpn");
  const bodyOf = (s) => {
    if (s === "bonus") {
      return (
        <>
          {kind === "now:PB" || kind === "now:RB" || kind === "tpn" ? (
            <WarningBox
              items={bonusWarn.filter((w) => (kind === "tpn" ? w.c === "tpn" : w.c === kind.slice(4)))}
            />
          ) : null}
          {["PB", "RB"].map((code) => (
            <BonusCard key={code} code={code} data={bonus[code]} />
          ))}
          <TargetCard targetSet={targetSet} pbPaid={pbPaid} />
          <div className="xp-line">
            Last {shown.length} cycles: PB given in <b>{bonusHist.pbGiven} of {bonusHist.count}</b> · RB{" "}
            <b>
              {bonusHist.rbTimes} time{bonusHist.rbTimes === 1 ? "" : "s"}
            </b>{" "}
            · total bonus <b>{short(bonusHist.total)}</b>
          </div>
          <ChartBox
            title="Bonus"
            legend={[["#1d2b4f", "PB"], ["#14b8a6", "RB"]]}
            data={chartData}
            segs={[["pb", "#1d2b4f", "PB"], ["rb", "#14b8a6", "RB"]]}
          />
          <ChartBox
            title="Target PB"
            legend={[["#e8a33d", "Target"]]}
            data={chartData}
            segs={[["tp", "#e8a33d", "Target PB"]]}
          />
        </>
      );
    }
    if (s === "hike") {
      return (
        <>
          <div className="xp-line">
            {history.length ? (
              <>
                This year: Annual {f1(hy.annualPct)}% ({short(hy.annualHike)})
                {hy.earlier ? ` + earlier Exceptional ${short(hy.earlier)}` : ""} + this request {f1(hy.nowPct)}% (
                {short(hy.now)}) = <b>{f1(hy.totalPct)}%</b> · New base {short(hy.newBase)}
              </>
            ) : (
              <>
                This request {f1(hy.nowPct)}% ({short(hy.now)}) · New base {short(hy.newBase)}
              </>
            )}
          </div>
          <ChartBox title="Hike" legend={[]} data={chartData} segs={[["hk", "#2f6fdf", "Hike"]]} />
        </>
      );
    }
    return (
      <>
        <div className="xp-line">
          Total CTC with Rewards {ctcLast ? `${inr(ctcLast)} → ` : ""}
          <b>{inr(ctcNow)}</b>
          {ctcLast ? ` (${ctcDiff >= 0 ? "+" : "−"}${short(Math.abs(ctcDiff))}, ${f1(ctcPct)}%)` : ""}
        </div>
        <LineBox title="Total Rewards" data={chartData} k="ct" />
      </>
    );
  };

  return (
    <>
      <div className="xp-cy">
        <span>History</span>
        {[3, 5, 7].map((n) => (
          <button key={n} type="button" className={view.ncy === n ? "on" : ""} onClick={() => onCycles(n)}>
            {n} cycles
          </button>
        ))}
        <button type="button" className="xp-gear" title="Choose sections" aria-label="Choose sections" onClick={onCustomize}>
          ⚙
        </button>
      </div>

      {visible.length ? (
        visible.map((s) => {
          if (s === "yby") {
            return (
              <YearByYear
                key="yby"
                kind={kind}
                shown={shown}
                history={history}
                employee={employee}
                live={live}
                liveHike={liveHike}
                liveTpn={liveTpn}
                hy={hy}
                bonus={bonus}
                ctcNow={ctcNow}
                avgHike={averageAnnualHikePct(history)}
              />
            );
          }
          const on = isOpen(s);
          return (
            <div key={s}>
              <button
                type="button"
                className={`xp-sec${on ? " on" : ""}`}
                aria-expanded={on}
                onClick={() => setOpen((o) => ({ ...o, [s]: !on }))}
              >
                <b>
                  {on ? "▾" : "▸"} {SECTION_NAME[s]}
                </b>
                <span>{summaryOf(s)}</span>
              </button>
              {on ? bodyOf(s) : null}
            </div>
          );
        })
      ) : (
        <div className="xp-none" style={{ marginTop: 8 }}>
          Nothing selected. Choose sections in Config → My view.
        </div>
      )}
    </>
  );
}

const WarningBox = ({ items }) =>
  items.length ? (
    <div className="xp-w">
      {items.map((w, i) => (
        <div key={i}>⚠ {w.t}</div>
      ))}
    </div>
  ) : null;

function BonusCard({ code, data }) {
  const { rows, totals } = data;
  const name = code === "PB" ? "Performance Bonus" : "Retention Bonus";
  return (
    <div className="xp-b">
      <div className="xp-bh">
        <b>{code}</b>
        <span>{name}</span>
      </div>
      <div className="xp-kp">
        <div>
          <em>Paid to date</em>
          <b>{inr(totals.paid)}</b>
        </div>
        <div>
          <em>Pending</em>
          <b>{inr(totals.pending)}</b>
        </div>
        <div>
          <em>New (this request)</em>
          <b className="nw">{inr(totals.nw)}</b>
        </div>
        <div>
          <em>Total this FY</em>
          <b>{inr(totals.total)}</b>
        </div>
      </div>
      {rows.length ? (
        <table className="xp-t">
          <thead>
            <tr>
              <th>Month</th>
              <th>Source</th>
              <th>Amount</th>
              <th>Paid</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const [cls, text] = STATUS_TAG[r.st];
              return (
                <tr key={`${r.src}-${r.m}-${i}`} className={`xp-r-${r.st}`}>
                  <td>{r.m || "–"}</td>
                  <td>{r.src}</td>
                  <td>{inr(r.amt)}</td>
                  <td>{r.paid ? inr(r.paid) : "–"}</td>
                  <td>
                    <span className={`xp-s ${cls}`}>{text}</span>
                    {r.n ? <small>{r.n}</small> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="xp-none">No {code} this FY.</div>
      )}
    </div>
  );
}

function TargetCard({ targetSet, pbPaid }) {
  if (!targetSet) return null;
  const met = pbPaid >= targetSet;
  return (
    <div className="xp-b">
      <div className="xp-bh">
        <b>Target PB set vs paid</b>
        <span>this FY</span>
      </div>
      <div className="xp-kp">
        <div>
          <em>Target PB set</em>
          <b>{inr(targetSet)}</b>
        </div>
        <div>
          <em>PB paid so far</em>
          <b>{inr(pbPaid)}</b>
        </div>
        <div>
          <em>Met</em>
          <b className={met ? "ok" : "no"}>{met ? "✓ Met" : `${Math.round((pbPaid / targetSet) * 100)}% of target`}</b>
        </div>
      </div>
    </div>
  );
}

/* ---------- year by year ---------- */

function YearByYear({ kind, shown, employee, liveHike, liveTpn, hy, bonus, ctcNow, avgHike }) {
  const k = kind === "none" || kind === "ctc" ? "hk" : kind;
  const tags = (r) => (
    <>
      {isExceptionRecord(r) ? <em className="xp-tag">Exceptional</em> : null}
      {isPromotionRecord(r) ? <em className="xp-tag p">Promoted</em> : null}
    </>
  );
  let title = "Year by year";
  let live = null;
  let summary = "";
  let items = [];

  if (k === "hk") {
    title = "Hike, year by year";
    live = {
      main: num(liveHike) ? `+${short(liveHike)} (${f1(hy.nowPct)}%)` : "No hike yet",
      sub: `New base ${short(hy.newBase)} · Total CTC ${short(ctcNow)}`,
    };
    summary = `Average annual hike ${f1(avgHike)}% · This year ${f1(hy.totalPct)}%`;
    items = shown.map((r) => ({
      r,
      main: num(r.hikeAmount) ? `+${short(r.hikeAmount)} (${f1(hikePctOfRecord(r))}%)` : "No hike",
      sub: `New base ${short(r.newBasePay)} · Total CTC ${short(r.newCTC)}`,
      mut: !num(r.hikeAmount),
    }));
  } else if (k === "now:PB") {
    title = "PB, year by year";
    const t = bonus.PB.totals;
    live = { main: t.nw ? `PB ${short(t.nw)} (new)` : "No new PB in this request", sub: `Total PB this FY ${short(t.total)}` };
    const given = shown.filter((r) => num(r.performanceBonus) > 0);
    summary = `PB given in ${given.length} of ${shown.length} cycles`;
    items = shown
      .filter((r) => !(isExceptionRecord(r) && !num(r.performanceBonus)))
      .map((r) => ({
        r,
        main: num(r.performanceBonus) ? `PB ${short(r.performanceBonus)}` : "No PB",
        sub: num(r.targetPB) ? `Target set ${short(r.targetPB)}` : "",
        mut: !num(r.performanceBonus),
      }));
  } else if (k === "now:RB") {
    title = "RB, year by year";
    const t = bonus.RB.totals;
    live = { main: t.nw ? `RB ${short(t.nw)} (new)` : "No new RB in this request", sub: `Total RB this FY ${short(t.total)}` };
    const given = shown.filter((r) => num(r.retentionBonus) > 0);
    summary = `RB given ${given.length} time${given.length === 1 ? "" : "s"} in ${shown.length} cycles`;
    items = shown.map((r) => ({
      r,
      main: num(r.retentionBonus) ? `RB ${short(r.retentionBonus)}` : "No RB",
      sub: "",
      mut: !num(r.retentionBonus),
    }));
  } else if (k === "tpn") {
    title = "Target PB, year by year";
    live = { main: `Target for next year ${short(liveTpn)}`, sub: `${f1(hy.newBase ? (num(liveTpn) / hy.newBase) * 100 : 0)}% of new base` };
    items = shown
      .filter((r) => !isExceptionRecord(r))
      .map((r) => ({
        r,
        main: num(r.targetPB) ? `Target ${short(r.targetPB)}` : "No target",
        sub: "",
        mut: !num(r.targetPB),
      }));
  } else {
    title = "Designation, year by year";
    const nt = employee.newTitle && employee.newTitle !== employee.designation;
    live = {
      main: nt ? `Promotion to ${employee.newTitle}` : "No promotion in this request",
      sub: nt ? `From ${employee.designation}` : "",
    };
    items = shown.map((r) => ({
      r,
      main: show(r.designation),
      sub: isPromotionRecord(r) ? `Promotion · ${r.promotion}` : "",
      mut: false,
    }));
  }

  return (
    <>
      <div className="xp-sh">{title}</div>
      {summary ? <div className="xp-line">{summary}</div> : null}
      <ul className="xp-tl">
        <li className="live">
          <i />
          <span className="xp-c">
            This request <em className="xp-tag l">live</em>
          </span>
          <b>{live.main}</b>
          {live.sub ? <small>{live.sub}</small> : null}
        </li>
        {items.map(({ r, main, sub, mut }, i) => (
          <li key={`${r.cycleName}-${i}`} className={mut ? "mut" : ""}>
            <i />
            <span className="xp-c">
              {cycleShort(r)}
              {tags(r)}
            </span>
            <b>{main}</b>
            {sub ? <small>{sub}</small> : null}
          </li>
        ))}
        {!items.length ? <li className="mut"><i /><b>No earlier cycles.</b></li> : null}
      </ul>
    </>
  );
}

/* ---------- charts ---------- */

const W = 400;

function ChartBox({ title, legend, data, segs }) {
  const n = data.length;
  const H = n <= 4 ? 210 : n <= 6 ? 185 : 160;
  const slot = (W - 20) / n;
  const bw = Math.min(n <= 4 ? 70 : n <= 6 ? 44 : 30, slot - 8);
  const x = (i) => 10 + i * slot + (slot - bw) / 2;
  const totals = data.map((d) => segs.reduce((s, g) => s + (d[g[0]] || 0), 0));
  const sc = (v) => (v / Math.max(1, ...totals)) * (H - 26);
  return (
    <div className="xp-ch">
      <div className="xp-chh">
        <b>{title}</b>
        {legend.map(([c, t]) => (
          <span key={t} className="xp-lg">
            <i style={{ background: c }} />
            {t}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} by cycle`}>
        {data.map((d, i) => {
          let y = H - 14;
          return (
            <g key={`${d.l}-${i}`}>
              {segs.map(([key, color, label]) => {
                const h = sc(d[key] || 0);
                if (h <= 0) return null;
                y -= h;
                return (
                  <rect
                    key={key}
                    x={x(i)}
                    y={y}
                    width={bw}
                    height={h}
                    rx="2"
                    fill={color}
                    stroke={d.live ? "#2563eb" : "none"}
                    strokeWidth={d.live ? 1.5 : 0}
                  >
                    <title>{`${d.l} · ${label} ${short(d[key])}`}</title>
                  </rect>
                );
              })}
              <text
                x={x(i) + bw / 2}
                y={Math.max(9, y - 3)}
                textAnchor="middle"
                fontSize={d.live ? 12 : 11}
                fontWeight={d.live ? 700 : 400}
                fill={d.live ? "#2563eb" : "#334155"}
              >
                {totals[i] ? short(totals[i]) : d.live ? "0" : ""}
              </text>
              <text
                x={x(i) + bw / 2}
                y={H - 2}
                textAnchor="middle"
                fontSize="11"
                fill={d.live ? "#2563eb" : d.ex ? "#b45309" : "#64748b"}
                fontWeight={d.live ? 700 : 400}
              >
                {d.l}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="xp-cn">A = Annual, E = Exceptional, J = joined · “Now” is this request, updating as you type</div>
    </div>
  );
}

function LineBox({ title, data, k }) {
  const n = data.length;
  const H = n <= 4 ? 210 : n <= 6 ? 185 : 160;
  const slot = (W - 20) / n;
  const px = (i) => 10 + i * slot + slot / 2;
  const vals = data.map((d) => d[k] || 0);
  const mx = Math.max(1, ...vals);
  const mn = Math.min(...vals);
  const py = (v) => H - 18 - ((v - mn) / (mx - mn || 1)) * (H - 36);
  const past = data.slice(0, -1);
  return (
    <div className="xp-ch">
      <div className="xp-chh">
        <b>{title}</b>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} by cycle`}>
        {past.length > 1 ? (
          <polyline
            points={past.map((d, i) => `${px(i).toFixed(1)},${py(d[k]).toFixed(1)}`).join(" ")}
            fill="none"
            stroke="#1d2b4f"
            strokeWidth="2"
          />
        ) : null}
        {past.length ? (
          <line
            x1={px(past.length - 1)}
            y1={py(past[past.length - 1][k])}
            x2={px(n - 1)}
            y2={py(data[n - 1][k])}
            stroke="#2563eb"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        ) : null}
        {data.map((d, i) => (
          <g key={`${d.l}-${i}`}>
            <circle
              cx={px(i)}
              cy={py(d[k])}
              r={d.live ? 6 : 3.5}
              fill={d.live ? "#2563eb" : d.ex ? "#d97706" : "#1d2b4f"}
              stroke={d.live ? "#fff" : "none"}
              strokeWidth={d.live ? 2 : 0}
            >
              <title>{`${d.l} · ${short(d[k])}`}</title>
            </circle>
            <text
              x={px(i)}
              y={py(d[k]) - (d.live ? 8 : 6)}
              textAnchor="middle"
              fontSize={d.live ? 12 : 11}
              fontWeight={d.live ? 700 : 400}
              fill={d.live ? "#2563eb" : "#334155"}
            >
              {short(d[k])}
            </text>
            <text
              x={px(i)}
              y={H - 2}
              textAnchor="middle"
              fontSize="11"
              fill={d.live ? "#2563eb" : d.ex ? "#b45309" : "#64748b"}
              fontWeight={d.live ? 700 : 400}
            >
              {d.l}
            </text>
          </g>
        ))}
      </svg>
      <div className="xp-cn">A = Annual, E = Exceptional, J = joined · “Now” is this request, updating as you type</div>
    </div>
  );
}

/* ============================================================
   CONFIG
============================================================ */

function ConfigTab({ view, onView, onReset, rules, onRules, rows, HighlightRulesConfig: Rules }) {
  const check = (key, label) => (
    <label key={key}>
      <input
        type="checkbox"
        checked={Boolean(view.sections[key])}
        onChange={(e) => onView((v) => ({ ...v, sections: { ...v.sections, [key]: e.target.checked ? 1 : 0 } }))}
      />
      {label}
    </label>
  );
  return (
    <>
      <div className="rp-fbh" style={{ marginTop: 2 }}>
        My view <span className="xp-own">Saved in this browser</span>
      </div>
      <div className="rp-muted">Choose what the Insights tab shows. Nothing here changes the request.</div>
      <div className="xp-vw">
        {check("bonus", "Bonus (this FY by month, target vs paid, PB and RB history)")}
        {check("hike", "Hike (history and this year)")}
        {check("rewards", "Total Rewards")}
        {check("yby", "Year by year list")}
        <label>
          History shows the last
          <select
            aria-label="History cycles"
            value={view.ncy}
            onChange={(e) => onView((v) => ({ ...v, ncy: Number(e.target.value) }))}
          >
            {[3, 5, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          cycles
        </label>
        <div>
          <button type="button" className="rp-link" onClick={onReset}>
            Reset to default
          </button>
        </div>
      </div>
      <div className="xp-rs">
        <Rules rules={rules} onChange={onRules} rows={rows} />
      </div>
    </>
  );
}