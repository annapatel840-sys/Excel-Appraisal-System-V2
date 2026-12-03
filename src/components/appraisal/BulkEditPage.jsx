/**
 * BulkEditPage.jsx — host for the "Bulk Operations" screen.
 *
 * Layout:
 *   - the blue bar (Budget Allocated / Utilisation / Utilisation % / Total Target PB on the left,
 *     "Mock screen" on the right) is rendered here, from the numbers the app already holds;
 *   - everything below it is the dummy HTML (v52), generated into
 *     bulk-ops/bulkOpsMarkup.js + bulkOpsEngine.js + styles/bulk-ops.css by
 *     scripts/generate-bulk-ops.cjs. To change that screen, change the dummy and re-run the script.
 *
 * Wiring (existing behaviour, handed to the engine through `cfg`):
 *   - rows of this login   = the Appraisal Sheet rows (Active + Eligible), topped up with GET /rows
 *   - budget figures       = shared Budget context / Budget Distribution + the Appraisal Sheet rows
 *   - Apply                = still switched off (preview only); view-only logins can never apply
 *   - Excel export         = the bundled "xlsx" package, loaded on first use
 *
 * PROPS
 *   apiUrl     "/server/appraisalapi"  (empty = demo data)
 *   offlineApi true = no server function exists: the engine's own server calls are skipped (data comes from the store)
 *   cycle      {id,name,location}      the active cycle; the parent re-mounts on change
 *   height     CSS height (default "100%")
 *   onApplied  optional, called after a successful Apply
 *   readOnly   view-only: nothing can be applied
 *   ref        exposes { reload(), dirty(), refresh() }
 */
import { money as formatMoney } from "@/lib/currency-format";
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAppraisal, keyOfLabel } from "@/lib/appraisal-store";
import { useAccess } from "@/lib/access-store";
import { MANAGER_RATING_LABELS } from "@/lib/appraisal-data";
import { useBudget } from "@/lib/budget-store";
import { useDistributionBudget } from "@/lib/distribution-budget";
import { allocationFor } from "@/lib/dashboard-overview";
import {
  resolveBudgetAllocated,
  sumBudgetConsumed,
  sumTargetPB,
} from "@/components/appraisal/BudgetStatsBar";
import {
  fetchBulkBatches,
  saveBulkBatch,
  fetchBulkScenarios,
  saveBulkScenario,
  deleteBulkScenario,
} from "@/lib/bulk-state-api";
import { managerIdentityMatches } from "@/lib/view-as-store";
import { createBulkOps } from "@/components/appraisal/bulk-ops/bulkOpsEngine";
import BULK_OPS_MARKUP from "@/components/appraisal/bulk-ops/bulkOpsMarkup";
import logoUrl from "@/assets/wissen-logo.png";
import "@/styles/bulk-ops.css";

/* Apply is on: changes are saved through the Appraisal Sheet store (same audit trail and save path as inline and bulk edits). */
const APPLY_ENABLED = true;

/* ---------- header formatting ---------- */
const rupees = (n) => formatMoney(Math.round(Number(n) || 0));
const pctOf = (x) =>
  x && Number(x.budget) ? ((Number(x.used) || 0) / Number(x.budget)) * 100 : 0;
const lvl = (p) => (p > 100 ? "danger" : p > 90 ? "warn" : "");

const isLive = (r) =>
  String(r.status || "")
    .trim()
    .toLowerCase() === "active" &&
  String(r.eligibility || "")
    .trim()
    .toLowerCase() === "eligible";
const num = (v) => Number(v) || 0;

/* Bulk screen field -> Appraisal Sheet column key */
const STORE_KEY = {
  hikeAmt: "hikeAmount",
  hikePct: "hikePct",
  newPB: "allocatedPBAmount",
  newRB: "newRB",
  tpbNext: "targetPBNextYear",
  newPBInst: "pbInstallment",
  remarks: "compManagerRemarks",
  promo: "eligibleForPromotion",
  newTitle: "newTitle",
};

/* ---------- Bulk history + Scenarios ----------
   Both are saved to the appraisal cycle on the server (resource "bulkstate"), so they are the same
   after a refresh, in another browser and for every login of that cycle.
   This browser keeps a backup copy of the history (and of a batch that could not reach the server yet);
   whatever is only in the backup is sent to the server the next time the screen opens, so history written
   before this change is not lost. The audit trail is still written on every Apply.
   HISTORY_FROM_AUDIT = true would rebuild the history from the audit trail instead. */
const HISTORY_FROM_AUDIT = false;
const MAX_STORED_BATCHES = 30;
const batchesKey = (cycle) => `bulkBatches.v1:${cycle?.id ?? ""}`;
function readStoredBatches(cycle) {
  try {
    const list = JSON.parse(
      window.localStorage.getItem(batchesKey(cycle)) || "[]",
    );
    return Array.isArray(list) ? list : [];
  } catch (x) {
    return [];
  }
}
function writeStoredBatches(cycle, batches) {
  try {
    const keep = (batches || []).slice(-MAX_STORED_BATCHES);
    window.localStorage.setItem(batchesKey(cycle), JSON.stringify(keep));
  } catch (x) {
    /* storage full or blocked: the server copy is the one that matters */
  }
}
function rememberStoredBatch(cycle, batch) {
  const list = readStoredBatches(cycle).filter(
    (b) => String(b.id) !== String(batch.id),
  );
  list.push(batch);
  writeStoredBatches(cycle, list);
}
/* Same batch on the server and in this browser: keep one, and "restored" wins. */
function mergeBatchLists(server, local) {
  const by = new Map();
  (server || []).forEach((b) => by.set(String(b.id), b));
  (local || []).forEach((b) => {
    const id = String(b.id);
    const hit = by.get(id);
    if (!hit) by.set(id, b);
    else if (b.restored && !hit.restored)
      by.set(id, { ...hit, restored: true });
  });
  return [...by.values()].sort((a, b) => (a.at || 0) - (b.at || 0));
}

/* Scenarios saved in this browser before they were kept in the cycle (one list for all cycles). */
const LEGACY_SCENARIOS_KEY = "bulkScenarios_v3";
const LEGACY_SCENARIOS_DONE_KEY = "bulkScenarios_v3.moved";
function takeLegacyScenarios() {
  try {
    const list = JSON.parse(
      window.localStorage.getItem(LEGACY_SCENARIOS_KEY) || "[]",
    );
    return Array.isArray(list)
      ? list.filter((x) => x && typeof x === "object")
      : [];
  } catch (x) {
    return [];
  }
}
function legacyScenariosMoved() {
  try {
    window.localStorage.setItem(
      LEGACY_SCENARIOS_DONE_KEY,
      window.localStorage.getItem(LEGACY_SCENARIOS_KEY) || "[]",
    );
    window.localStorage.removeItem(LEGACY_SCENARIOS_KEY);
  } catch (x) {
    /* ignore */
  }
}
const newScenarioId = () =>
  `SC-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* ---------- Bulk history, rebuilt from the audit trail (used only when HISTORY_FROM_AUDIT is on) ---------- */
const APPLY_SOURCE = "Bulk edit";
const RESTORE_SOURCE = "Bulk restore";
const RESTORE_PREFIX = "R-";
const BATCH_PREFIX = "BO-";
const AUDIT_TO_ENGINE_KEY = {
  hikeAmount: "hikeAmt",
  allocatedPBAmount: "newPB",
  newRB: "newRB",
  targetPBNextYear: "tpbNext",
};
const textKey = (cycle) => `bulkBatchText.v1:${cycle?.id ?? ""}`;
function loadBatchTexts(cycle) {
  try {
    return (
      JSON.parse(window.localStorage.getItem(textKey(cycle)) || "{}") || {}
    );
  } catch (x) {
    return {};
  }
}
function rememberBatchText(cycle, id, text) {
  try {
    const all = loadBatchTexts(cycle);
    all[id] = String(text).slice(0, 300);
    window.localStorage.setItem(textKey(cycle), JSON.stringify(all));
  } catch (x) {
    /* the history still shows, with a generated description */
  }
}
const fmtTime = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())} ${d.toLocaleString("en-US", { month: "short" })} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const asNum = (v) => (v !== "" && Number.isFinite(Number(v)) ? Number(v) : v);

function buildBatches(records, texts) {
  const seen = new Set();
  const groups = new Map();
  records.forEach((r) => {
    const src = String(r.source || "");
    const bid = String(r.batchId || "");
    if (src !== APPLY_SOURCE && src !== RESTORE_SOURCE) return;
    if (
      !bid.startsWith(
        src === RESTORE_SOURCE ? RESTORE_PREFIX + BATCH_PREFIX : BATCH_PREFIX,
      )
    )
      return;
    const k = `${r.empId}|${r.field}|${bid}|${r.to}`;
    if (seen.has(k)) return;
    seen.add(k);
    if (!groups.has(bid)) groups.set(bid, []);
    groups.get(bid).push(r);
  });
  const restoredIds = new Set();
  groups.forEach((_, bid) => {
    if (bid.startsWith(RESTORE_PREFIX))
      restoredIds.add(bid.slice(RESTORE_PREFIX.length));
  });
  const out = [];
  groups.forEach((entries, bid) => {
    if (bid.startsWith(RESTORE_PREFIX)) return;
    const rows = new Map();
    const labels = new Set();
    let first = null;
    entries.forEach((e) => {
      const ek = AUDIT_TO_ENGINE_KEY[keyOfLabel(e.field)];
      if (!ek) return;
      labels.add(e.field);
      if (!rows.has(e.empId))
        rows.set(e.empId, {
          id: String(e.empId),
          old: {},
          nw: {},
          bulk: false,
        });
      const row = rows.get(e.empId);
      row.old[ek] = asNum(e.from);
      row.nw[ek] = asNum(e.to);
      if (!first || new Date(e.at) < new Date(first.at)) first = e;
    });
    if (!rows.size || !first) return;
    out.push({
      id: bid,
      at: new Date(first.at).getTime() || 0,
      time: fmtTime(first.at),
      by: first.user || "",
      text: (texts && texts[bid]) || `Changed ${[...labels].join(", ")}`,
      rows: [...rows.values()],
      restored: restoredIds.has(bid),
    });
  });
  return out.sort((a, b) => a.at - b.at);
}

const BulkOperations = forwardRef(function BulkOperations(
  {
    apiUrl = "",
    offlineApi = false,
    cycle,
    height = "100%",
    onApplied,
    readOnly = false,
  },
  ref,
) {
  const hostRef = useRef(null);
  const rootRef = useRef(null);
  const apiRef = useRef(null);

  /* ---------- data the app already holds ---------- */
  let sheetRows = [];
  let sheetAudit = [];
  let cycleReadOnly = false;
  let storeBulkUpdate = null;
  let storeFetchBulkHistory = null;
  try {
    const ctx = useAppraisal();
    sheetRows = ctx.rows || [];
    sheetAudit = ctx.audit || [];
    cycleReadOnly = Boolean(ctx.readOnlyCycle);
    storeBulkUpdate = ctx.bulkUpdate || null;
    storeFetchBulkHistory = ctx.fetchBulkHistory || null;
  } catch (x) {
    sheetRows = [];
    sheetAudit = [];
  }
  let budgetCtx = null;
  try {
    budgetCtx = useBudget();
  } catch (x) {
    budgetCtx = null;
  }
  let distBudget = null;
  try {
    distBudget = useDistributionBudget();
  } catch (x) {
    distBudget = null;
  }

  /* Header figures: same numbers as the Appraisal Sheet's own top bar. They always cover ALL
     employees and never move with this screen's filters or a rule preview. */
  const sheetHdr = useMemo(() => {
    if (!budgetCtx || !sheetRows.length) return null;
    const live = sheetRows
      .filter(isLive)
      .filter(
        (row) =>
          !distBudget?.isCompManagerPreview ||
          (distBudget.selectedManagerNode?.name &&
            managerIdentityMatches(
              row.comp_manager_display || row.comp_manager || row.compManager,
              distBudget.selectedManagerNode.name,
            )),
      );
    const useDist = !!distBudget && distBudget.applies;
    const { allocated } = useDist
      ? { allocated: distBudget.updatedBudget }
      : resolveBudgetAllocated({
          totals: budgetCtx.totals,
          loading: budgetCtx.loading,
          error: budgetCtx.error,
        });
    return {
      allocated,
      pending:
        (useDist ? !!distBudget.pending : !!budgetCtx.loading) && !allocated,
      used: sumBudgetConsumed(live),
      tpb: sumTargetPB(live),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    budgetCtx,
    distBudget?.applies,
    distBudget?.updatedBudget,
    distBudget?.pending,
    distBudget?.isCompManagerPreview,
    distBudget?.selectedManagerNode?.name,
    sheetRows,
  ]);

  /* The Appraisal Sheet's own rows, in the screen's row shape (Active + Eligible, by Employee ID). */
  // Access -> Fields tab ("Bulk Edit"): the engine asks this for every field it draws or changes.
  const access = useAccess();
  const effectiveReadOnly = readOnly || cycleReadOnly;

  const sheetEmp = useMemo(() => {
    const edited = new Set(
      (sheetAudit || [])
        .map((x) => String(x.empId || "").trim())
        .filter(Boolean),
    );
    return sheetRows
      .filter(isLive)
      .map((r) => {
        const rating = Number(r.managerRating);
        return Object.assign({}, r, {
          empId: String(r.empId),
          name: r.name || "",
          designation: r.designation || "",
          band: r.band || "",
          compManager: r.compManager || "",
          superManager: r.appraiserTechED || "",
          rating:
            Number.isFinite(rating) && rating > 0
              ? rating
              : r.rating === "" || r.rating == null
                ? null
                : Number(r.rating),
          basePay: num(r.currentAnnualBasePay),
          pbPaid: num(r.pbToBePaid),
          rbPaid: num(r.rbToBePaid),
          hikeAmt: num(r.hikeAmount),
          newPB: num(r.allocatedPBAmount),
          newRB: num(r.newRB),
          tpbNext: num(r.targetPBNextYear),
          newPBInst: String(r.pbInstallment || "1"),
          remarks: r.compManagerRemarks || "",
          promo: r.eligibleForPromotion || "No",
          hand: edited.has(String(r.empId).trim()),
          bulk: false,
        });
      })
      .sort((a, b) =>
        String(a.empId).localeCompare(String(b.empId), undefined, {
          numeric: true,
          sensitivity: "base",
        }),
      );
  }, [sheetRows, sheetAudit]);

  /* Latest values for the engine's callbacks (the engine is created once). */
  const live = useRef({});
  live.current = {
    sheetEmp,
    sheetHdr,
    readOnly: effectiveReadOnly,
    onApplied,
    cycle,
    apiUrl,
    offlineApi,
    sheetRows,
    storeBulkUpdate,
    access,
    sheetAudit,
    storeFetchBulkHistory,
    budgetCtx,
  };
  /* Bulk history read from the server (kept so a screen refresh does not re-download it). */
  const historyCache = useRef(null);

  /* Fallback header figures (only used until the Appraisal Sheet numbers are in memory). */
  const [fallback, setFallback] = useState(null);

  /* ---------- mount the dummy screen ---------- */
  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!root || !host) return undefined;
    host.innerHTML = BULK_OPS_MARKUP;
    const cfg = {
      apiUrl: live.current.apiUrl,
      offlineApi: live.current.offlineApi,
      logoUrl,
      cycle: live.current.cycle,
      // History, Scenarios and Restore previous values are for HR only (not Tech-ED / Comp Manager).
      get canUseHistory() {
        const l = live.current;
        const role = String(
          (l.access && (l.access.role || l.access.roleLabel)) || "",
        )
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        return (
          (l.budgetCtx && l.budgetCtx.isHR === true) ||
          role === "hr" ||
          role === "hradmin" ||
          role === "humanresources" ||
          role === "hroperation"
        );
      },
      get canApply() {
        return APPLY_ENABLED && !live.current.readOnly;
      },
      applyNote: effectiveReadOnly
        ? "View only — you can preview but not apply."
        : "Apply is not enabled yet — preview only.",
      /* Apply / Restore: write the changes through the Appraisal Sheet store. */
      saveChanges: (changes, source, meta) => {
        const { sheetRows: rows, storeBulkUpdate: bulkUpdate } = live.current;
        // Every Apply is one batch in the audit trail (source "Bulk edit"); every Restore is
        // one "Bulk restore" batch pointing back at it. This is what the History tab reads.
        const isRestore = source === "bulk_restore";
        const opts = {
          source: isRestore ? RESTORE_SOURCE : APPLY_SOURCE,
          batchId:
            meta && meta.id
              ? (isRestore ? RESTORE_PREFIX : "") + meta.id
              : undefined,
        };
        if (!isRestore && meta && meta.id && meta.text)
          rememberBatchText(live.current.cycle, meta.id, meta.text);
        if (!bulkUpdate) throw new Error("Saving is not available right now.");
        // Second safeguard: never send a field this login may only read or cannot see.
        const accessNow = live.current.access;
        if (accessNow) {
          const blocked = [
            ...new Set(changes.map((c) => STORE_KEY[c.field] || c.field)),
          ].filter((key) => !accessNow.canEditField(key));
          if (blocked.length) {
            throw new Error(
              `Not saved: your access to ${blocked.join(", ")} is read-only or hidden.`,
            );
          }
        }
        const idOf = {};
        (rows || []).forEach((r) => {
          idOf[String(r.empId)] = r.id;
        });
        const groups = new Map();
        changes.forEach((c) => {
          const key = STORE_KEY[c.field] || c.field;
          const id = idOf[String(c.empId)];
          if (id == null) return;
          const gk = key + "\u0001" + String(c.value);
          if (!groups.has(gk)) groups.set(gk, { key, value: c.value, ids: [] });
          groups.get(gk).ids.push(id);
        });
        let saved = 0;
        groups.forEach((g) => {
          saved += Number(bulkUpdate(g.ids, g.key, "set", g.value, opts)) || 0;
        });
        if (changes.length && !saved) {
          throw new Error(
            "Nothing could be saved (the sheet may be locked or the values did not change).",
          );
        }
        return { saved, notes: [] };
      },
      /* History of the current cycle, saved on the server (see "Bulk history + Scenarios" above). */
      saveBatch: async (batch) => {
        const cyc = live.current.cycle;
        rememberStoredBatch(cyc, batch);
        await saveBulkBatch(cyc?.id, batch);
      },
      loadBatches: async (force) => {
        const {
          storeFetchBulkHistory: fetchHistory,
          sheetAudit: localAudit,
          cycle: cyc,
        } = live.current;
        if (HISTORY_FROM_AUDIT) {
          if ((force || !historyCache.current) && fetchHistory) {
            try {
              historyCache.current = await fetchHistory();
            } catch (x) {
              /* keep the last copy; the session's own audit entries still show */
            }
          }
          return buildBatches(
            [...(historyCache.current || []), ...(localAudit || [])],
            loadBatchTexts(cyc),
          );
        }
        const local = readStoredBatches(cyc);
        let server;
        try {
          server = await fetchBulkBatches(cyc?.id);
        } catch (x) {
          return local; // server not reachable right now: show the backup copy
        }
        const onServer = new Set(server.map((b) => String(b.id)));
        // Batches only this browser has (older history, or a save that failed): send them to the cycle.
        (async () => {
          for (const b of local.filter((x) => !onServer.has(String(x.id)))) {
            try {
              await saveBulkBatch(cyc?.id, b);
            } catch (x) {
              break;
            }
          }
        })();
        return mergeBatchLists(server, local);
      },
      /* Scenarios of the current cycle, saved on the server. */
      loadScenarios: async () => {
        const cyc = live.current.cycle;
        let list = await fetchBulkScenarios(cyc?.id);
        if (!list.length) {
          // First time on the server: bring over scenarios that were only in this browser.
          const legacy = takeLegacyScenarios();
          if (legacy.length) {
            const moved = legacy.map((sc) => ({
              ...sc,
              id: sc.id || newScenarioId(),
            }));
            for (const sc of moved) await saveBulkScenario(cyc?.id, sc);
            legacyScenariosMoved();
            list = moved;
          }
        }
        return list;
      },
      saveScenario: (scenario) =>
        saveBulkScenario(live.current.cycle?.id, scenario),
      deleteScenario: (id) => deleteBulkScenario(live.current.cycle?.id, id),
      getSheetEmp: () => live.current.sheetEmp,
      // "edit" | "read" | "hidden" for an Appraisal Sheet field key (Access -> Fields tab).
      fieldLimit: (key) =>
        live.current.access ? live.current.access.fieldLimit(key) : "edit",
      // Restore: true when this employee was edited by someone/something else after the batch started.
      // Entries of the batch itself (and of its own restore) do not count. null = audit not available.
      rowEditedSince: (empId, batch) => {
        const audit = live.current.sheetAudit;
        if (!Array.isArray(audit) || !batch) return null;
        const since =
          Number(batch.startedAt) ||
          (Number(batch.at) ? Number(batch.at) - 30000 : 0);
        if (!since) return null;
        const own = String(batch.id);
        return audit.some((a) => {
          if (String(a.empId) !== String(empId)) return false;
          const bid = String(a.batchId || "");
          if (bid === own || bid === RESTORE_PREFIX + own) return false;
          const at = new Date(a.at).getTime();
          return Number.isFinite(at) && at > since;
        });
      },
      // Manager Rating names, same list as the Manager Rating column in the Appraisal Sheet.
      ratingLabels: MANAGER_RATING_LABELS,
      /* Real Budget Master allocation of one Tech ED ("te") or Comp Manager ("cm"): the same figure the Dashboards use.
         null = the budget tables are not loaded yet, so the screen falls back to sharing the total by Base pay. */
      getGroupAlloc: (level, key) => {
        const b = live.current.budgetCtx;
        if (
          !b ||
          !(
            Array.isArray(b.budgetDistributionRows) &&
            b.budgetDistributionRows.length
          )
        )
          return null;
        return allocationFor(level, key, b);
      },
      getHdr: () => {
        const h = live.current.sheetHdr;
        return h ? { allocated: h.allocated, used: h.used, tpb: h.tpb } : null;
      },
      onBudget: (b) => {
        if (live.current.sheetHdr) return;
        setFallback((prev) =>
          prev &&
          prev.budget === b.budget &&
          prev.used === b.used &&
          prev.tpb === b.tpb
            ? prev
            : { budget: b.budget, used: b.used, tpb: b.tpb },
        );
      },
      onApplied: (batch) => {
        const f = live.current.onApplied;
        if (f) f(batch);
      },
      loadXLSX: () =>
        import("xlsx").then((m) =>
          m.default && m.default.utils ? m.default : m,
        ),
    };
    const api = createBulkOps(root, cfg);
    apiRef.current = api;
    return () => {
      try {
        api.destroy();
      } catch (x) {
        /* ignore */
      }
      apiRef.current = null;
      host.innerHTML = "";
    };
    // The parent keys this component by cycle, so the engine is created once per cycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The Appraisal Sheet changed (rows, audit, budget): let the screen re-read it. */
  useEffect(() => {
    if (apiRef.current) apiRef.current.refresh();
  }, [sheetEmp, sheetHdr]);

  useImperativeHandle(ref, () => ({
    reload: () => apiRef.current && apiRef.current.reload(),
    dirty: () => !!(apiRef.current && apiRef.current.dirty()),
    refresh: () => apiRef.current && apiRef.current.refresh(),
  }));

  /* ---------- blue bar ---------- */
  const b0 = sheetHdr
    ? {
        budget: sheetHdr.allocated,
        used: sheetHdr.used,
        tpb: sheetHdr.tpb,
      }
    : fallback || { budget: 0, used: 0, tpb: 0 };
  const util = pctOf(b0);

  return (
    <div className="bo" ref={rootRef} style={{ "--bo-h": height }}>
      <div className="topbar">
        <div className="tb-r">
          <div className="tk">
            <span>Budget Allocated</span>
            <strong>
              {sheetHdr
                ? sheetHdr.pending
                  ? "…"
                  : formatMoney(Math.round(b0.budget))
                : rupees(b0.budget)}
            </strong>
          </div>
          <div className="tk">
            <span>Utilisation</span>
            <strong className={lvl(util)}>{rupees(b0.used)}</strong>
          </div>
          <div className="tk">
            <span>Utilisation %</span>
            <strong className={lvl(util)}>{util.toFixed(1)}%</strong>
          </div>
          <div className="tk">
            <span title="Target PB for next year, summed over all people">
              Target PB (Next Year)
            </span>
            <strong>{rupees(b0.tpb)}</strong>
          </div>
        </div>
        {/* Reset sits where the old Menu button was. Scenarios and History are tabs now; Save as Scenario is inside the
            Scenarios tab. The hidden stubs below only keep the ids the engine still looks up (nothing is shown). */}
        <div className="more tb-more">
          <button
            className="btn"
            id="bRestoreLast"
            type="button"
            title="Put back the values changed by the last Apply"
            disabled
          >
            Restore Last Apply
          </button>
          <button
            className="btn"
            id="bReset"
            type="button"
            title="Reset the rule, the filters and the preview"
          >
            <span>Reset</span>
          </button>
          <div hidden aria-hidden="true">
            <button id="bMore" type="button" tabIndex={-1} />
            <div id="moreM" />
            <button id="bScnOpen" type="button" tabIndex={-1} />
            <button id="bExport" type="button" tabIndex={-1} />
          </div>
        </div>
      </div>
      <div className="bo-host" ref={hostRef} />
    </div>
  );
});

export default BulkOperations;