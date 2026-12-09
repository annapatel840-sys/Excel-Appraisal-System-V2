import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useBudget } from "@/lib/budget-store";
import { useTeamChanges } from "@/lib/team-changes-api";
import { buildChangeLog, subtreeOf, TYPE_LABEL } from "@/lib/budget-engine";
import {
  FilterStatus,
  FilterTh,
  ResizableCols,
  filterTableCss,
  resizableTableStyle,
  useColumnResize,
  useTableFilters,
} from "./FilterableTable";

const formatTeamChangeDate = (value) => {
  if (!value) return "—";

  const date = new Date(
    String(value).includes("T") ? value : String(value).replace(" ", "T"),
  );

  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
};

// Column order: Employee (frozen left) ... Date & Time (frozen right).
const TC_W = {
  name: 200,
  empId: 120,
  change: 150,
  from: 190,
  to: 190,
  source: 280,
  date: 210,
};
const TC_COLS = [
  { key: "name", label: "Employee", kind: "text", get: (c) => c.name },
  { key: "empId", label: "Emp ID", kind: "text", get: (c) => c.empId },
  {
    key: "change",
    label: "Change",
    kind: "text",
    get: (c) => TYPE_LABEL[c.type] || c.type,
  },
  { key: "from", label: "From", kind: "text", get: (c) => c.from },
  { key: "to", label: "To", kind: "text", get: (c) => c.to },
  { key: "source", label: "Source", kind: "text", get: (c) => c.source },
  {
    key: "date",
    label: "Date & Time",
    kind: "text",
    get: (c) => formatTeamChangeDate(c.at || c.date),
    sort: (c) => c.at || c.date,
  },
];
const TC_KEYS = TC_COLS.map((c) => c.key);

// Frozen columns: Employee sticks to the left edge, Date & Time to the right edge;
// the columns between them scroll sideways. Inline styles are used because the shared
// filter-table CSS sets position:relative on header cells.
const FREEZE_L = TC_KEYS[0];
const FREEZE_R = TC_KEYS[TC_KEYS.length - 1];
const SHADOW_L = "6px 0 8px -6px rgba(16,42,67,.25)";
const SHADOW_R = "-6px 0 8px -6px rgba(16,42,67,.25)";
const thFreeze = (key) =>
  key === FREEZE_L
    ? { position: "sticky", top: 0, left: 0, zIndex: 30, boxShadow: SHADOW_L }
    : key === FREEZE_R
      ? { position: "sticky", top: 0, right: 0, zIndex: 30, boxShadow: SHADOW_R }
      : { position: "sticky", top: 0, zIndex: 10 };
const tdFreeze = (key) =>
  key === FREEZE_L
    ? { position: "sticky", left: 0, zIndex: 5, background: "#fff", boxShadow: SHADOW_L }
    : key === FREEZE_R
      ? { position: "sticky", right: 0, zIndex: 5, background: "#fff", boxShadow: SHADOW_R }
      : undefined;

const PILL_CLASS = {
  left: "bg-[#fff1f0] text-[#a8071a]",
  added: "bg-[#f6ffed] text-[#237804]",
  in: "bg-[#e6f0fb] text-[#1d4f8c]",
  out: "bg-[#f9f0ff] text-[#531dab]",
};

export function TeamChangesPage() {
  const {
    currentUser,
    isHR,
    hierarchy,
    eligibilityEvents,
    activeBudgetCycleId,
    allocationSnapshot = { date: "", teams: {} },
  } = useBudget();
  // Transfers come from Delegation: every saved Comp. Manager / Appraiser
  // Tech-ED change is logged on the server and listed here. The server already
  // limits non-HR users to their own scope.
  const {
    changes: gridSupervisorChanges,
    loading: changesLoading,
    error: changesError,
  } = useTeamChanges(activeBudgetCycleId);

  const [type, setType] = useState("all");
  const [manager, setManager] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  // Gap kept between the pagination footer and the bottom of the window
  // (12px gap + ~12px of app-shell padding).
  const BOTTOM_GAP = 24;
  const tableWrapRef = useRef(null);
  const footerRef = useRef(null);
  const [tableAreaH, setTableAreaH] = useState(null);

  const safeEligibilityEvents = Array.isArray(eligibilityEvents)
    ? eligibilityEvents
    : [];
  const safeGridSupervisorChanges = Array.isArray(gridSupervisorChanges)
    ? gridSupervisorChanges
    : [];
  const safeHierarchy = hierarchy || {};

  const allChanges = useMemo(
    () => buildChangeLog(safeEligibilityEvents, safeGridSupervisorChanges),
    [safeEligibilityEvents, safeGridSupervisorChanges],
  );

  // Delegation changes are already scoped server-side. Eligibility events
  // (when configured) still follow the manager tree for non-HR users.
  const scoped = useMemo(() => {
    if (isHR) return allChanges;
    const tree = subtreeOf(safeHierarchy, currentUser.name);
    return allChanges.filter(
      (c) =>
        String(c.source || "").startsWith("Delegation") ||
        tree.indexOf(c.manager) > -1,
    );
  }, [allChanges, isHR, safeHierarchy, currentUser]);

  const managers = [];
  scoped.forEach((c) => {
    if (!managers.includes(c.manager)) managers.push(c.manager);
  });

  const q = search.trim().toLowerCase();
  const list = useMemo(
    () =>
      scoped.filter(
        (c) =>
          (type === "all" || c.type === type) &&
          (manager === "all" || c.manager === manager) &&
          (!q ||
            String(c.name || "")
              .toLowerCase()
              .includes(q) ||
            String(c.empId || "")
              .toLowerCase()
              .includes(q)),
      ),
    [scoped, type, manager, q],
  );

  const counts = { all: scoped.length };
  ["left", "added", "in", "out"].forEach((t) => {
    counts[t] = scoped.filter((c) => c.type === t).length;
  });

  const tf = useTableFilters(list, TC_COLS);
  const rz = useColumnResize(TC_W);

  // Always return to page 1 when the selected filters/search change the result
  // set. Keep the page slice tied to the filtered rows and the clamped page.
  useEffect(() => {
    setPage(1);
  }, [type, manager, q, pageSize, tf.rows.length]);

  const totalPages = Math.max(1, Math.ceil(tf.rows.length / pageSize));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const startIndex = (currentPage - 1) * pageSize;
  const pageRows = tf.rows.slice(startIndex, startIndex + pageSize);
  const firstRow = tf.rows.length ? startIndex + 1 : 0;
  const lastRow = Math.min(startIndex + pageRows.length, tf.rows.length);

  useLayoutEffect(() => {
    const measure = () => {
      const wrap = tableWrapRef.current;
      if (!wrap) return;
      const top = wrap.getBoundingClientRect().top + window.scrollY;
      const footerH = footerRef.current ? footerRef.current.offsetHeight : 0;
      const h = Math.max(
        200,
        Math.floor(window.innerHeight - top - footerH - BOTTOM_GAP),
      );
      setTableAreaH((prev) => (prev === h ? prev : h));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });

  return (
    <div className="em-tab-content tc-root w-full flex flex-col overflow-visible">
      <style>{filterTableCss(".tc-root", "table")}</style>
      <div className="w-full min-w-0 overflow-hidden rounded-lg border border-[#d4dbe5] bg-white">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#e1e5eb] px-4 py-3">
          <div className="flex flex-wrap gap-2">
          {[
            ["all", "All"],
            ["left", "Resigned"],
            ["added", "Added"],
            ["in", "Transferred In"],
            ["out", "Transferred Out"],
          ].map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setType(t);
                setPage(1);
              }}
              aria-pressed={type === t}
              className={`rounded-full border px-3 py-1 text-xs ${
                type === t
                  ? "border-[#17365d] bg-[#17365d] text-white"
                  : "border-[#d7dce3] bg-white text-slate-700"
              }`}
            >
              {label} ({counts[t]})
            </button>
          ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            Search
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Name or employee ID"
              className="h-8 rounded border border-[#cbd3df] px-2 text-sm outline-none focus:border-[#2563eb]"
            />
          </label>

          {isHR && (
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              Manager
              <select
                value={manager}
                onChange={(e) => {
                  setManager(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded border border-[#cbd3df] px-2 text-sm"
              >
                <option value="all">All managers</option>
                {managers.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          )}

          </div>
        </div>

        <FilterStatus tf={tf} noun="changes" />
        <div
          ref={tableWrapRef}
          className="w-full min-w-0 min-h-[200px] overflow-auto overscroll-contain rounded-b border border-[#cbd5e1]"
          style={
            tableAreaH
              ? pageRows.length >= 10
                ? { height: tableAreaH }
                : { maxHeight: tableAreaH }
              : undefined
          }
        >
          <table
            className="text-[12.5px]"
            style={{
              ...resizableTableStyle(rz, TC_KEYS),
              borderCollapse: "separate",
              borderSpacing: 0,
              width: "max-content",
              minWidth: "100%",
              height: pageRows.length >= 10 ? "100%" : undefined,
            }}
          >
            <ResizableCols rz={rz} keys={TC_KEYS} flexKey="source" />
            <thead>
              <tr>
                {TC_COLS.map((col) => (
                  <FilterTh
                    key={col.key}
                    tf={tf}
                    rz={rz}
                    col={col}
                    closeOnScroll
                    style={thFreeze(col.key)}
                    className={`border-b border-r border-[#cbd5e1] ${col.key === FREEZE_R ? "border-l" : ""} bg-[#eef2f7] px-2.5 py-2 text-left text-[12px] font-bold text-[#1e3a5f]`}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {tf.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-4 text-slate-500">
                    {changesLoading
                      ? "Loading team changes…"
                      : changesError
                        ? changesError
                        : safeEligibilityEvents.length === 0 &&
                            safeGridSupervisorChanges.length === 0
                          ? "No team changes yet. Changes saved on the Delegation screen will appear here."
                          : "No changes match these filters."}
                  </td>
                </tr>
              )}
              {pageRows.map((c, i) => (
                <tr key={i}>
                  <td
                    style={tdFreeze("name")}
                    className="whitespace-nowrap border-b border-r border-[#d7dce3] px-2.5 py-1.5 font-bold"
                  >
                    {c.name}
                  </td>
                  <td className="whitespace-nowrap border-b border-r border-[#d7dce3] px-2.5 py-1.5 text-[#1859a8]">
                    {c.empId}
                  </td>
                  <td className="whitespace-nowrap border-b border-r border-[#d7dce3] px-2.5 py-1.5">
                    <span
                      className={`rounded-full px-2 py-[1px] text-[11px] font-bold ${PILL_CLASS[c.type]}`}
                    >
                      {TYPE_LABEL[c.type]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap border-b border-r border-[#d7dce3] px-2.5 py-1.5">
                    {c.from}
                  </td>
                  <td className="whitespace-nowrap border-b border-r border-[#d7dce3] px-2.5 py-1.5">
                    {c.to}
                  </td>
                  <td className="whitespace-nowrap border-b border-r border-[#d7dce3] px-2.5 py-1.5 text-slate-600">
                    {c.source}
                  </td>
                  <td
                    style={tdFreeze("date")}
                    className="whitespace-nowrap border-b border-l border-r border-[#d7dce3] px-2.5 py-1.5"
                  >
                    {formatTeamChangeDate(c.at || c.date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div ref={footerRef} className="relative z-20 grid w-full min-w-0 shrink-0 grid-cols-1 gap-3 border-x border-b border-t border-[#cbd5e1] bg-white px-3 py-2.5 text-xs text-slate-600 sm:px-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2 whitespace-nowrap">
              <span>Rows per page</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 rounded border border-[#cbd5e1] bg-white px-2"
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <span className="whitespace-nowrap">
              {firstRow}–{lastRow} of {tf.rows.length}
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 md:justify-end">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(1)}
              className="whitespace-nowrap rounded border border-[#cbd5e1] bg-white px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              First
            </button>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(Math.max(1, currentPage - 1))}
              className="whitespace-nowrap rounded border border-[#cbd5e1] bg-white px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <span className="whitespace-nowrap px-1">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
              className="whitespace-nowrap rounded border border-[#cbd5e1] bg-white px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(totalPages)}
              className="whitespace-nowrap rounded border border-[#cbd5e1] bg-white px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Last
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}