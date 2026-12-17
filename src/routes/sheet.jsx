// import { cloneElement, startTransition, useEffect, useMemo, useRef, useState } from "react";
// import {
//   ChevronDown,
//   Download,
//   History,
//   Search,
//   Upload,
//   X,
//   Undo2,
// } from "lucide-react";

// import { AppShell } from "@/components/appraisal/AppShell";
// import { AppraisalGrid } from "@/components/appraisal/AppraisalGrid";
// import { AuditPanel } from "@/components/appraisal/AuditTrail";
// import {
//   BudgetStatsBar,
//   resolveBudgetAllocated,
//   sumBudgetConsumed,
//   sumTargetPB,
// } from "@/components/appraisal/BudgetStatsBar";
// import { useAppraisalImport } from "@/components/appraisal/ImportAppraisalButton"; // <-- update path if your file is named differently

// import { Input } from "@/components/ui/input";

// import {
//   Dialog,
//   DialogContent,
//   DialogHeader,
//   DialogTitle,
// } from "@/components/ui/dialog";

// import { cn } from "@/lib/utils";
// import { showNotice } from "@/lib/show-notice";
// import { useAppraisal } from "@/lib/appraisal-store";
// import { newestLastEdit, readLastEdit, resolveLastEdit } from "@/lib/last-edit-sync";
// import { useBudget } from "@/lib/budget-store";
// import { useDistributionBudget } from "@/lib/distribution-budget";
// import { useNotices } from "@/lib/notices";
// import { useCatalystUser } from "@/lib/catalyst-auth";
// import { useViewAs, managerIdentityMatches } from "@/lib/view-as-store";

// import {
//   applyFilters,
//   describeFilter,
//   isEmptyFilter,
//   optionsFor as optionsForField,
//   fieldByKey,
// } from "@/lib/appraisal-filters";

// import { exportToExcel } from "@/lib/export-excel";
// import { manualEditedEmpIds } from "@/lib/dashboard-overview";
// import { useAccess } from "@/lib/access-store";
// import { useSettings } from "@/lib/settings-store";
// import { NotificationBell, useNoticeItems } from "@/components/appraisal/NotificationBell";
// import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";


// // ============================================================
// // PAGE
// // ============================================================

// const FILTERS_STORE_KEY = "appraisal.sheetFilters.v1";

// function readSavedFilters() {
//   try {
//     const parsed = JSON.parse(window.sessionStorage.getItem(FILTERS_STORE_KEY) || "{}");
//     return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
//   } catch (_) {
//     return {};
//   }
// }

// function writeSavedFilters(filters) {
//   try {
//     window.sessionStorage.setItem(FILTERS_STORE_KEY, JSON.stringify(filters || {}));
//   } catch (_) {
//     // storage unavailable: filters still work for this visit
//   }
// }

// // The search box keeps its own text so each keystroke only redraws the box.
// // Redrawing the whole sheet (grid, totals, toolbar) took ~0.25-1 s per key, so
// // the grid is filtered once typing pauses, as an interruptible transition
// // (a newer keystroke cancels a filter pass that has not finished).
// const SEARCH_COMMIT_DELAY_MS = 150;
// function SheetSearchInput({ value, onCommit }) {
//   const [text, setText] = useState(value);
//   const committedRef = useRef(value);
//   const timerRef = useRef(null);

//   // Follow outside changes (e.g. "Clear all" or "Edited only" resetting the search).
//   useEffect(() => {
//     if (value !== committedRef.current) {
//       committedRef.current = value;
//       window.clearTimeout(timerRef.current);
//       setText(value);
//     }
//   }, [value]);

//   useEffect(() => () => window.clearTimeout(timerRef.current), []);

//   const commit = (next) => {
//     window.clearTimeout(timerRef.current);
//     committedRef.current = next;
//     startTransition(() => onCommit(next));
//   };

//   return (
//     <Input
//       value={text}
//       onChange={(e) => {
//         const next = e.target.value;
//         setText(next);
//         window.clearTimeout(timerRef.current);
//         // Clearing the box shows every row again straight away.
//         if (!next) {
//           commit(next);
//           return;
//         }
//         timerRef.current = window.setTimeout(() => commit(next), SEARCH_COMMIT_DELAY_MS);
//       }}
//       onKeyDown={(e) => {
//         if (e.key === "Enter") commit(text);
//       }}
//       placeholder="Search employee name / ID / designation"
//       className="h-9 border-[#cbd3df] bg-background pl-8 text-[13px]"
//     />
//   );
// }


// // Shared Appraisal Sheet. Cycle-specific screens (see
// // components/exceptional/ExceptionalSheetPage) reuse it through these props:
// //   toolbarActions - extra buttons shown before History in the toolbar
// //   renderBody(grid, { rows }) - replaces the grid area (gets the grid and the filtered rows)
// //   gridProps - extra props for AppraisalGrid
// //   overlays - dialogs rendered after the page
// //   disableImport - hides Import
// export function SheetPage({
//   toolbarActions = null,
//   renderBody,
//   gridProps,
//   overlays = null,
//   disableImport = false,
//   hideHistoryToggle = false,
//   hideLastEditedToggle = false,
//   historyToggleAction,
//   historyToggleActive,
// } = {}) {
//   const {
//     rows,
//     audit,
//     error: loadError,
//     saveError,
//     clearSaveError,
//     showingSaved,
//     readOnlyCycle,
//     selectedLocation,
//   } = useAppraisal();
//   const {
//     totals: budgetMasterTotals,
//     loading: budgetLoading,
//     error: budgetError,
//   } = useBudget();
//   const { openImportPicker, importUi, canUndoImport, lastImport, openUndoImport } =
//     useAppraisalImport({
//       onDone: (count, info) => {
//         if (info && info.undo) {
//           showNotice(
//             info.cells
//               ? `Import undone: ${info.cells} cell(s) restored.${
//                   info.kept ? ` ${info.kept} cell(s) changed after the import were left as they are.` : ""
//                 }`
//               : "Nothing was restored: the cells were changed after the import.",
//           );
//         } else if (count) {
//           showNotice(`Import applied: ${count} cell(s) updated.`);
//         }
//       },
//     });
//   const catalystUser = useCatalystUser();
//   const { effectiveId, actualId } = useViewAs();
//   // Access rules (permissive when accessapi is unavailable).
//   const access = useAccess();

//   const isCompManagerPreview = effectiveId === "compmanager" && actualId === "teched";
//   const distributionBudget = useDistributionBudget();
//   const selectedCompManager = distributionBudget.selectedManagerNode?.name || "";
//   const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//   const isTechEd = role.includes("teched");
//   const isHR = role.includes("hr");
//   const { settings } = useSettings();
//   const sheetEditable = access.canScreen("appraisalSheet", "edit") && !readOnlyCycle;
//   // Import (and Undo Import) in the Menu dropdown is for the HR role only.
//   // access.role is the role key ("hr" covers HR Admin / Global HR / App
//   // Administrator); the Catalyst role names are the fallback when the access
//   // service is unavailable. Every other role (Location HR, Tech-ED,
//   // Comp Manager, custom roles) does not see the option.
//   const isHrOnlyRole = ["hr", "hradmin", "globalhr", "appadministrator"].includes(role);
//   const canImport =
//     !disableImport && isHrOnlyRole && sheetEditable && access.canAction("importAppraisal");
//   const canExport = access.canAction("exportGrid");
//   const canViewAudit = access.canAction("viewAudit");
//   const [search, setSearch] = useState("");
//   // Column filters are kept for the browser session, so they are still applied
//   // when the user comes back from another screen.
//   const [filters, setFilters] = useState(readSavedFilters);
//   useEffect(() => {
//     writeSavedFilters(filters);
//   }, [filters]);
//   const [selected, setSelected] = useState({});

//   // History starts hidden; the user turns it on with the toggle when needed.
//   const [showHistory, setShowHistory] = useState(false);
//   const [showEditedOnly, setShowEditedOnly] = useState(false);

//   const [menuOpen, setMenuOpen] = useState(false);
//   const menuRef = useRef(null);

//   const [auditOpen, setAuditOpen] = useState(false);
//   // Employee IDs the grid should highlight after "Last Edited" (one, or a whole bulk edit).
//   const [lastEditedTargets, setLastEditedTargets] = useState([]);
//   const { notices: dynamicNotices, dismiss: dismissNotice } = useNotices();

//   useEffect(() => {
//     const handleOutsideClick = (event) => {
//       if (menuRef.current && !menuRef.current.contains(event.target)) {
//         setMenuOpen(false);
//       }
//     };

//     document.addEventListener("mousedown", handleOutsideClick);

//     return () => {
//       document.removeEventListener("mousedown", handleOutsideClick);
//     };
//   }, []);

//   // Sequential by Employee ID (EMP001, EMP002, ... EMP010).
//   const appraisalRows = useMemo(
//     () =>
//       rows
//         .filter(
//           (row) =>
//             String(row.status || "").trim().toLowerCase() === "active" &&
//             String(row.eligibility || "").trim().toLowerCase() === "eligible" &&
//             (!isCompManagerPreview ||
//               (selectedCompManager &&
//                 managerIdentityMatches(
//                   row.compManagerDisplay || row.compManager,
//                   selectedCompManager,
//                 ))),
//         )
//         .sort((a, b) =>
//           String(a.empId || "").localeCompare(String(b.empId || ""), undefined, {
//             numeric: true,
//             sensitivity: "base",
//           }),
//         ),
//     [rows, isCompManagerPreview, selectedCompManager],
//   );

//   const editedEmployeeIds = useMemo(
//     () =>
//       // Same rule as the Dashboard: employees edited by hand on the Appraisal
//       // Sheet or the Detailed Screen (the store already limits the audit list
//       // to the active cycle; bulk edits / imports are not counted).
//       manualEditedEmpIds(audit),
//     [audit],
//   );

//   const filtered = useMemo(() => {
//     const baseRows = showEditedOnly
//       ? appraisalRows.filter((row) =>
//           editedEmployeeIds.has(String(row.empId || "").trim()),
//         )
//       : appraisalRows;

//     return applyFilters(baseRows, filters, search);
//   }, [appraisalRows, editedEmployeeIds, filters, search, showEditedOnly]);

//   const setFilter = (key, f) =>
//     setFilters((prev) => {
//       const next = { ...prev };

//       if (!f) {
//         delete next[key];
//       } else {
//         next[key] = f;
//       }

//       return next;
//     });


//   const activeFilters = Object.entries(filters).filter(
//     ([, filter]) => !isEmptyFilter(filter),
//   );

//   const editedCount = useMemo(
//     () =>
//       appraisalRows.filter((row) =>
//         editedEmployeeIds.has(String(row.empId || "").trim()),
//       ).length,
//     [appraisalRows, editedEmployeeIds],
//   );

//   // The latest edit - one employee for an inline edit, every employee of the
//   // batch for a Bulk Edit - is remembered per location + cycle by the store the
//   // moment it is made (and, for a Tech-Ed login, in the LastEdit_MyNotes table).
//   // Whichever happened last is the one used.
//   const auditLastRecord = useMemo(() => {
//     // The audit list is already limited to the active cycle by the store.
//     const first = audit.find((entry) => String(entry.empId || "").trim());
//     if (!first) return null;
//     const batchId = String(first.batchId || "");
//     const bulk = /^bulk/i.test(String(first.source || "")) && Boolean(batchId);
//     const empIds = bulk
//       ? [
//           ...new Set(
//             audit
//               .filter((entry) => String(entry.batchId || "") === batchId)
//               .map((entry) => String(entry.empId || "").trim())
//               .filter(Boolean),
//           ),
//         ]
//       : [String(first.empId).trim()];
//     return { source: bulk ? "BULK" : "SHEET", batchId: bulk ? batchId : "", empIds, at: first.at || "" };
//   }, [audit]);

//   const rosterLoaded = rows.length > 0;
//   const [lastEdit, setLastEdit] = useState(() => readLastEdit());

//   // This browser's copy follows every edit (and a location / cycle change).
//   useEffect(() => {
//     setLastEdit(newestLastEdit(readLastEdit(), auditLastRecord));
//   }, [auditLastRecord, selectedLocation, rosterLoaded]);

//   // A Tech-Ed login also reads the copy saved in the account.
//   useEffect(() => {
//     let alive = true;
//     resolveLastEdit()
//       .then((best) => {
//         if (alive && best) setLastEdit((previous) => newestLastEdit(best, previous));
//       })
//       .catch(() => {});
//     return () => {
//       alive = false;
//     };
//   }, [selectedLocation, rosterLoaded]);

//   // ============================================================
//   // BUDGET NUMBERS
//   // Consumed = the three totals in the grid's last (Total) row added
//   // together: Performance Bonus (PB) + Retention Bonus (RB) + Hike Amount.
//   // It sums the same rows the grid shows, so it always matches that row.
//   // Utilisation = Consumed as a percentage of Budget Allocated.
//   // ============================================================

//   // The four budget figures are fixed: they always describe ALL employees in
//   // scope and never change with the grid's column filters, search or
//   // "edited only" toggle.
//   const budgetRowsForStats = appraisalRows;
//   const budgetConsumed = useMemo(() => sumBudgetConsumed(budgetRowsForStats), [budgetRowsForStats]);
//   const budgetTargetPB = useMemo(() => sumTargetPB(budgetRowsForStats), [budgetRowsForStats]);

//   // Tech-Ed / Comp Manager: Budget Allocated = Budget Distribution's
//   // "Updated Budget". HR keeps the organisation Budget Master figure.
//   const { allocated: budgetAllocated, isEstimate: budgetIsEstimate } =
//     distributionBudget.applies
//       ? { allocated: distributionBudget.updatedBudget, isEstimate: false }
//       : resolveBudgetAllocated({
//           totals: budgetMasterTotals,
//           loading: budgetLoading,
//           error: budgetError,
//         });

//   // The three budget values now sit beside the budget notice (see below),
//   // no longer in the top nav.
//   const budgetVertical = settings.menuPosition === "left";

//   // Notification bell (top bar): live notices (budget change, bulk edit,
//   // data upload, employee status change) + the edited count.
//   const notificationItems = useNoticeItems();
//   if (appraisalRows.length > 0) {
//     const allEdited = editedCount >= appraisalRows.length;
//     notificationItems.push({
//       key: "edited",
//       tag: "Edited",
//       text: allEdited
//         ? `All ${appraisalRows.length} employees edited ✓`
//         : `${editedCount} of ${appraisalRows.length} employees edited`,
//       sub: allEdited
//         ? ""
//         : `${appraisalRows.length - editedCount} still to do`,
//       actions: [
//         {
//           label: showEditedOnly ? "Show all ›" : "Show edited ›",
//           onClick: () => {
//             // Turning "edited only" on also clears the search and column
//             // filters, so the rows shown always match the count in this
//             // notification (otherwise a leftover filter hides some of them).
//             if (!showEditedOnly) setFilters({});
//             setShowEditedOnly((previous) => !previous);
//             setSearch("");
//           },
//         },
//       ],
//     });
//   }

//   const historyIsActive = historyToggleActive ?? showHistory;

//   return (
//     <>
//       <AppShell notifications={<NotificationBell items={notificationItems} />}>
//         <div className={cn("flex min-h-0 flex-1 flex-col gap-2 bg-[#f3f4f6]", budgetVertical && "pl-1 pr-0 pt-0", renderBody && "h-[calc(100dvh-96px)] max-h-[calc(100dvh-96px)] overflow-hidden")}>
//           {readOnlyCycle && (
//             <div role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
//               This appraisal cycle is Closed. Tech-ED and Comp Manager can view the saved data but cannot make changes.
//             </div>
//           )}
//           {(saveError || loadError) && (
//             <div
//               role="alert"
//               className="flex items-start justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800"
//             >
//               <span>{saveError || loadError}</span>
//               {saveError && (
//                 <button
//                   type="button"
//                   onClick={clearSaveError}
//                   className="shrink-0 text-xs font-medium underline"
//                 >
//                   Dismiss
//                 </button>
//               )}
//             </div>
//           )}

//           {showingSaved && !loadError && (
//             <div
//               role="status"
//               className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[13px] text-blue-800"
//             >
//               Showing the sheet as you last saw it while the latest data loads. Editing is available once it has loaded.
//             </div>
//           )}

//           {/* TOOLBAR: search on the left, budget figures in the middle; History, Last Edited and Menu on the right */}

//           <div className="flex items-center gap-2 rounded-md border border-[#d9dee7] bg-white px-3 py-2">
//             <div className="relative w-[240px] shrink-0">
//               <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />

//               <SheetSearchInput value={search} onCommit={setSearch} />
//             </div>

//             <BudgetStatsBar
//               className="mx-2 flex-1 border-0 bg-transparent py-0"
//               allocated={budgetAllocated}
//               consumed={budgetConsumed}
//               targetPB={budgetTargetPB}
//               isEstimate={budgetIsEstimate}
//             />

//             <div className="flex shrink-0 items-center gap-2">
//               {toolbarActions}
//               {!hideHistoryToggle && (
//                 <button
//                   type="button"
//                   onClick={() => (historyToggleAction ? historyToggleAction() : setShowHistory((previous) => !previous))}
//                   aria-pressed={historyIsActive}
//                   aria-label="History"
//                   data-history-toggle
//                   className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#17365d] bg-white px-3 text-[12px] font-medium text-[#17365d] hover:bg-[#f1f5f9]"
//                 >
//                   <History className="size-3.5" />
//                   <span>History</span>
//                   <span
//                     className={cn(
//                       "relative block h-[16px] w-[30px] rounded-full transition-colors duration-200",
//                       historyIsActive ? "bg-[#3fae6a]" : "bg-[#5c7396]",
//                     )}
//                   >
//                     <span
//                       className="absolute top-[2px] left-[2px] h-[12px] w-[12px] rounded-full bg-white shadow-sm transition-transform duration-200"
//                       style={{
//                         transform: historyIsActive
//                           ? "translateX(14px)"
//                           : "translateX(0)",
//                       }}
//                     />
//                   </span>
//                 </button>
//               )}

//               {!hideLastEditedToggle && (
//                 <button
//                   type="button"
//                   onClick={async () => {
//                     // Read the latest first (a Tech-Ed's copy in the account too).
//                     const fresh = await resolveLastEdit().catch(() => null);
//                     const target = newestLastEdit(fresh, lastEdit);
//                     if (!target || !target.empIds.length) {
//                       return;
//                     }
//                     setLastEdit(target);
//                     setFilters({});
//                     setSearch("");
//                     setLastEditedTargets(target.empIds);
//                   }}
//                   className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#17365d] bg-white px-3 text-[12px] font-medium text-[#17365d] hover:bg-[#f1f5f9]"
//                   title={
//                     !lastEdit
//                       ? "No edits recorded"
//                       : lastEdit.empIds.length > 1
//                         ? `Highlight the ${lastEdit.empIds.length} employees from the last edit`
//                         : "Go to the last edited employee"
//                   }
//                 >
//                   <span>↪ Last Edited</span>
//                 </button>
//               )}

//               <div ref={menuRef} className="relative">
//                 <button
//                   type="button"
//                   onClick={() => setMenuOpen((previous) => !previous)}
//                   aria-expanded={menuOpen}
//                   aria-haspopup="menu"
//                   className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#17365d] bg-[#17365d] px-4 text-[13px] font-semibold text-white hover:bg-[#123056]"
//                 >
//                   Menu
//                   <ChevronDown
//                     className={cn(
//                       "size-3.5 transition-transform",
//                       menuOpen && "rotate-180",
//                     )}
//                   />
//                 </button>

//                 {menuOpen && (
//                   <div
//                     className="absolute top-full right-0 z-50 mt-1.5 w-[200px] overflow-hidden rounded-md border border-[#cbd5e1] bg-white shadow-lg"
//                     role="menu"
//                   >
//                     {canViewAudit && (
//                       <button
//                         type="button"
//                         role="menuitem"
//                         className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] text-[#334155] hover:bg-[#f1f5f9]"
//                         onClick={() => {
//                           setMenuOpen(false);
//                           setAuditOpen(true);
//                         }}
//                       >
//                         <History className="size-4" />
//                         <span>Audit ({audit.length})</span>
//                       </button>
//                     )}
//                     {canImport && (
//                       <button
//                         type="button"
//                         role="menuitem"
//                         className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] text-[#334155] hover:bg-[#f1f5f9]"
//                         onClick={() => {
//                           setMenuOpen(false);
//                           openImportPicker();
//                         }}
//                       >
//                         <Upload className="size-4" />
//                         <span>Import</span>
//                       </button>
//                     )}
//                     {canImport && (
//                       <button
//                         type="button"
//                         role="menuitem"
//                         disabled={!canUndoImport}
//                         title={
//                           canUndoImport
//                             ? `Undo the last import (${lastImport?.cells || 0} cells) for this cycle`
//                             : "No import to undo for this cycle"
//                         }
//                         className={cn(
//                           "flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px]",
//                           canUndoImport
//                             ? "text-[#334155] hover:bg-[#f1f5f9]"
//                             : "cursor-not-allowed text-slate-300",
//                         )}
//                         onClick={() => {
//                           if (!canUndoImport) return;
//                           setMenuOpen(false);
//                           openUndoImport();
//                         }}
//                       >
//                         <Undo2 className="size-4" />
//                         <span>Undo last import</span>
//                       </button>
//                     )}

//                     {canExport && (
//                       <button
//                         type="button"
//                         role="menuitem"
//                         className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] text-[#334155] hover:bg-[#f1f5f9]"
//                         onClick={() => {
//                           // Export only the ticked rows; if none are ticked
//                           // (or all are), export everything currently shown.
//                           const ticked = filtered.filter((r) => selected[r.id]);
//                           exportToExcel(ticked.length ? ticked : filtered, undefined, {
//                             isHidden: access.isHidden,
//                           }).catch((error) => {
//                             console.error("Excel export failed:", error);
//                             showNotice(
//                               "Excel export failed: " +
//                                 (error?.message || "unknown error"),
//                             );
//                           });
//                           setMenuOpen(false);
//                         }}
//                       >
//                         <Download className="size-4" />
//                         <span>Export</span>
//                       </button>
//                     )}
//                     {!canViewAudit && !canImport && !canExport && (
//                       <div className="px-3 py-2.5 text-[12px] text-slate-400">
//                         No actions available
//                       </div>
//                     )}
//                   </div>
//                 )}
//               </div>
//             </div>
//           </div>

//           {activeFilters.length > 0 && (
//             <div className="flex flex-wrap items-center gap-1.5 px-0.5">
//               {activeFilters.map(([key, f]) => (
//                 <button
//                   key={key}
//                   onClick={() => setFilter(key, undefined)}
//                   className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
//                 >
//                   {describeFilter(key, f)}
//                   <X className="size-3" />
//                 </button>
//               ))}
//             </div>
//           )}

//           {showEditedOnly && (
//             <div className="flex flex-wrap items-center gap-1.5 px-0.5">
//               <button
//                 type="button"
//                 onClick={() => setShowEditedOnly(false)}
//                 className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
//               >
//                 Edited employees: {editedCount}
//                 <X className="size-3" />
//               </button>
//             </div>
//           )}

//           {(() => {
//           const grid = (
//           <AppraisalGrid
//             verticalLayout={budgetVertical}
//             rows={filtered}
//             filters={filters}
//             setFilter={setFilter}
//             optionsFor={(key) => optionsForField(key, rows)}
//             valuesFor={(key) => {
//               const field = fieldByKey(key);
//               return field ? appraisalRows.map((row) => field.get(row)) : [];
//             }}
//             onClearAll={() => {
//               setFilters({});
//               setSearch("");
//               setShowEditedOnly(false);
//             }}
//             selected={selected}
//             toggleSelected={(id, on) =>
//               setSelected((prev) => {
//                 const next = { ...prev };

//                 if (on) {
//                   next[id] = true;
//                 } else {
//                   delete next[id];
//                 }

//                 return next;
//               })
//             }
//             toggleAll={(on, ids) =>
//               // Only the rows the grid is showing (current page); other
//               // pages keep their selections.
//               setSelected((prev) => {
//                 const next = { ...prev };

//                 ids.forEach((id) => {
//                   if (on) {
//                     next[id] = true;
//                   } else {
//                     delete next[id];
//                   }
//                 });

//                 return next;
//               })
//             }
//             showHistory={showHistory}
//             setShowHistory={setShowHistory}
//             focusEmployeeIds={lastEditedTargets}
//             onFocusEmployeeHandled={() => setLastEditedTargets([])}
//             isTechEd={isTechEd}
//             isHR={isHR}
//             {...gridProps}
//             onRequest={async (request) => {
//               const isScreenRequest = request.type === "screen";
//               try {
//                 const response = await catalystFetch(catalystFunctionUrl("accessapi") + "delegation/requests", {
//                   method: "POST",
//                   headers: { "Content-Type": "application/json", Accept: "application/json" },
//                   body: JSON.stringify({
//                     action: "submit",
//                     requestType: isScreenRequest ? "screen" : "delegation",
//                     empId: request.employee?.empId || request.employee?.id || "",
//                     empName: request.employee?.name || "",
//                     field: isScreenRequest ? "screen" :
//                       request.field === "compManager" ? "comp" :
//                       request.field === "appraiserTechED" ? "app" : request.field,
//                     oldId: request.oldId || "",
//                     newId: request.newId || "",
//                     reason: request.reason || (isScreenRequest ? "Screen access requested from Appraisal Sheet" : "Requested from Appraisal Sheet"),
//                     byName: catalystUser?.name || catalystUser?.email || "Application user",
//                   }),
//                 });
//                 const payload = await response.json().catch(() => ({}));
//                 if (!response.ok || !payload.ok) throw new Error(payload.error || "Unable to send request.");
//                 showNotice(isScreenRequest ? "Screen request sent to HR for approval." : "Delegation request sent to HR for approval.");
//               } catch (error) {
//                 showNotice(error?.message || "Unable to send request to HR.");
//               }
//             }}
//           />
//           );
//           const historyGrid = renderBody
//           const historyGrid = renderBody
//             ? cloneElement(grid, { historyOnly: true })
//             : null;
//           return renderBody
//             ? renderBody(grid, { rows: filtered, showHistory, setShowHistory, historyGrid })
//             : grid;
//           })()}
//         </div>
//       </AppShell>

//       <Dialog open={auditOpen && canViewAudit} onOpenChange={setAuditOpen}>
//         <DialogContent
//           className="flex max-h-[80vh] w-[90vw] max-w-3xl flex-col gap-0 overflow-hidden p-0"
//           onPointerDownOutside={(event) => event.preventDefault()}
//         >
//           <DialogHeader className="shrink-0 border-b border-[#e2e8f0] px-5 py-4">
//             <DialogTitle className="text-sm font-semibold text-[#1e293b]">
//               Compensation Audit Trail
//             </DialogTitle>

//             <p className="text-[11px] text-[#64748b]">
//               {audit.length} changes recorded in this session
//             </p>
//           </DialogHeader>

//           <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
//             <AuditPanel entries={audit} />
//           </div>
//         </DialogContent>
//       </Dialog>

//       {overlays}

//       {importUi}
//     </>
//   );
// }

import { cloneElement, startTransition, useEffect, useMemo, useRef, useState } from "react";
import { clearPeopleFilter, readPeopleFilter } from "@/lib/sheet-people-filter";
import {
  ChevronDown,
  Download,
  History,
  Search,
  Upload,
  X,
  Undo2,
} from "lucide-react";

import { AppShell } from "@/components/appraisal/AppShell";
import { AppraisalGrid } from "@/components/appraisal/AppraisalGrid";
import { AuditPanel } from "@/components/appraisal/AuditTrail";
import {
  BudgetStatsBar,
  resolveBudgetAllocated,
  sumBudgetConsumed,
  sumTargetPB,
} from "@/components/appraisal/BudgetStatsBar";
import { useAppraisalImport } from "@/components/appraisal/ImportAppraisalButton"; // <-- update path if your file is named differently

import { Input } from "@/components/ui/input";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { cn } from "@/lib/utils";
import { showNotice } from "@/lib/show-notice";
import { useAppraisal } from "@/lib/appraisal-store";
import { newestLastEdit, readLastEdit, resolveLastEdit } from "@/lib/last-edit-sync";
import { useBudget } from "@/lib/budget-store";
import { useDistributionBudget } from "@/lib/distribution-budget";
import { useNotices } from "@/lib/notices";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useViewAs, managerIdentityMatches } from "@/lib/view-as-store";

import {
  applyFilters,
  describeFilter,
  isEmptyFilter,
  optionsFor as optionsForField,
  fieldByKey,
} from "@/lib/appraisal-filters";

import { exportToExcel } from "@/lib/export-excel";
import { isManualEditEntry, manualEditedEmpIds } from "@/lib/dashboard-overview";
import { useAccess } from "@/lib/access-store";
import { useSettings } from "@/lib/settings-store";
import { NotificationBell, useNoticeItems } from "@/components/appraisal/NotificationBell";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";


// ============================================================
// PAGE
// ============================================================

const FILTERS_STORE_KEY = "appraisal.sheetFilters.v1";

function readSavedFilters() {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(FILTERS_STORE_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeSavedFilters(filters) {
  try {
    window.sessionStorage.setItem(FILTERS_STORE_KEY, JSON.stringify(filters || {}));
  } catch (_) {
    // storage unavailable: filters still work for this visit
  }
}

// The search box keeps its own text so each keystroke only redraws the box.
// Redrawing the whole sheet (grid, totals, toolbar) took ~0.25-1 s per key, so
// the grid is filtered once typing pauses, as an interruptible transition
// (a newer keystroke cancels a filter pass that has not finished).
const SEARCH_COMMIT_DELAY_MS = 150;
function SheetSearchInput({ value, onCommit }) {
  const [text, setText] = useState(value);
  const committedRef = useRef(value);
  const timerRef = useRef(null);

  // Follow outside changes (e.g. "Clear all" or "Edited only" resetting the search).
  useEffect(() => {
    if (value !== committedRef.current) {
      committedRef.current = value;
      window.clearTimeout(timerRef.current);
      setText(value);
    }
  }, [value]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const commit = (next) => {
    window.clearTimeout(timerRef.current);
    committedRef.current = next;
    startTransition(() => onCommit(next));
  };

  return (
    <Input
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        window.clearTimeout(timerRef.current);
        // Clearing the box shows every row again straight away.
        if (!next) {
          commit(next);
          return;
        }
        timerRef.current = window.setTimeout(() => commit(next), SEARCH_COMMIT_DELAY_MS);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(text);
      }}
      placeholder="Search employee name / ID / designation"
      className="h-9 border-[#cbd3df] bg-background pl-8 text-[13px]"
    />
  );
}


// Shared Appraisal Sheet. Cycle-specific screens (see
// components/exceptional/ExceptionalSheetPage) reuse it through these props:
//   toolbarActions - extra buttons shown before History in the toolbar
//   renderBody(grid, { rows }) - replaces the grid area (gets the grid and the filtered rows)
//   gridProps - extra props for AppraisalGrid
//   overlays - dialogs rendered after the page
//   disableImport - hides Import
//   budgetBar - replaces the budget summary strip in the toolbar
export function SheetPage({
  toolbarActions = null,
  renderBody,
  gridProps,
  overlays = null,
  disableImport = false,
  hideHistoryToggle = false,
  hideLastEditedToggle = false,
  historyToggleAction,
  historyToggleActive,
  budgetBar = null, // replaces the Annual budget strip (Exceptional shows its own)
} = {}) {
  const {
    rows,
    audit,
    error: loadError,
    saveError,
    clearSaveError,
    showingSaved,
    readOnlyCycle,
    selectedLocation,
  } = useAppraisal();
  const {
    totals: budgetMasterTotals,
    loading: budgetLoading,
    error: budgetError,
  } = useBudget();
  const { openImportPicker, importUi, canUndoImport, lastImport, openUndoImport } =
    useAppraisalImport({
      onDone: (count, info) => {
        if (info && info.undo) {
          showNotice(
            info.cells
              ? `Import undone: ${info.cells} cell(s) restored.${
                  info.kept ? ` ${info.kept} cell(s) changed after the import were left as they are.` : ""
                }`
              : "Nothing was restored: the cells were changed after the import.",
          );
        } else if (count) {
          showNotice(`Import applied: ${count} cell(s) updated.`);
        }
      },
    });
  const catalystUser = useCatalystUser();
  const { effectiveId, actualId } = useViewAs();
  // Access rules (permissive when accessapi is unavailable).
  const access = useAccess();

  const isCompManagerPreview = effectiveId === "compmanager" && actualId === "teched";
  const distributionBudget = useDistributionBudget();
  const selectedCompManager = distributionBudget.selectedManagerNode?.name || "";
  const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  const isHR = role.includes("hr");
  const { settings } = useSettings();
  const sheetEditable = access.canScreen("appraisalSheet", "edit") && !readOnlyCycle;
  // Import (and Undo Import) in the Menu dropdown is for the HR role only.
  // access.role is the role key ("hr" covers HR Admin / Global HR / App
  // Administrator); the Catalyst role names are the fallback when the access
  // service is unavailable. Every other role (Location HR, Tech-ED,
  // Comp Manager, custom roles) does not see the option.
  const isHrOnlyRole = ["hr", "hradmin", "globalhr", "appadministrator"].includes(role);
  const canImport =
    !disableImport && isHrOnlyRole && sheetEditable && access.canAction("importAppraisal");
  const canExport = access.canAction("exportGrid");
  const canViewAudit = access.canAction("viewAudit");
  const [search, setSearch] = useState("");
  // Column filters are kept for the browser session, so they are still applied
  // when the user comes back from another screen.
  const [filters, setFilters] = useState(readSavedFilters);
  useEffect(() => {
    writeSavedFilters(filters);
  }, [filters]);
  const [selected, setSelected] = useState({});

  // History starts hidden; the user turns it on with the toggle when needed.
  const [showHistory, setShowHistory] = useState(false);
  const [showEditedOnly, setShowEditedOnly] = useState(false);
  // People handed over by the Dashboard's "Open Appraisal Sheet" button.
  const [peopleFilter, setPeopleFilter] = useState(readPeopleFilter);
  const dropPeopleFilter = () => {
    clearPeopleFilter();
    setPeopleFilter(null);
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const [auditOpen, setAuditOpen] = useState(false);
  // Employee IDs the grid should highlight after "Last Edited" (one, or a whole bulk edit).
  const [lastEditedTargets, setLastEditedTargets] = useState([]);
  const { notices: dynamicNotices, dismiss: dismissNotice } = useNotices();

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Sequential by Employee ID (EMP001, EMP002, ... EMP010).
  const appraisalRows = useMemo(
    () =>
      rows
        .filter(
          (row) =>
            String(row.status || "").trim().toLowerCase() === "active" &&
            String(row.eligibility || "").trim().toLowerCase() === "eligible" &&
            (!isCompManagerPreview ||
              (selectedCompManager &&
                managerIdentityMatches(
                  row.compManagerDisplay || row.compManager,
                  selectedCompManager,
                ))),
        )
        .sort((a, b) =>
          String(a.empId || "").localeCompare(String(b.empId || ""), undefined, {
            numeric: true,
            sensitivity: "base",
          }),
        ),
    [rows, isCompManagerPreview, selectedCompManager],
  );

  const editedEmployeeIds = useMemo(
    () =>
      // Same rule as the Dashboard: employees edited by hand on the Appraisal
      // Sheet or the Detailed Screen (the store already limits the audit list
      // to the active cycle; bulk edits / imports are not counted).
      manualEditedEmpIds(audit),
    [audit],
  );

  const filtered = useMemo(() => {
    const ids = peopleFilter && new Set(peopleFilter.ids);
    const peopleRows = ids
      ? appraisalRows.filter((row) => ids.has(String(row.empId || "").trim()))
      : appraisalRows;
    const baseRows = showEditedOnly
      ? peopleRows.filter((row) =>
          editedEmployeeIds.has(String(row.empId || "").trim()),
        )
      : peopleRows;

    return applyFilters(baseRows, filters, search);
  }, [appraisalRows, editedEmployeeIds, filters, search, showEditedOnly, peopleFilter]);

  const setFilter = (key, f) =>
    setFilters((prev) => {
      const next = { ...prev };

      if (!f) {
        delete next[key];
      } else {
        next[key] = f;
      }

      return next;
    });


  const activeFilters = Object.entries(filters).filter(
    ([, filter]) => !isEmptyFilter(filter),
  );

  const editedCount = useMemo(
    () =>
      appraisalRows.filter((row) =>
        editedEmployeeIds.has(String(row.empId || "").trim()),
      ).length,
    [appraisalRows, editedEmployeeIds],
  );

  // The latest edit - one employee for an inline edit, every employee of the
  // batch for a Bulk Edit - is remembered per location + cycle by the store the
  // moment it is made (and, for a Tech-Ed login, in the LastEdit_MyNotes table).
  // Whichever happened last is the one used.
  const auditLastRecord = useMemo(() => {
    // The audit list is already limited to the active cycle by the store.
    const first = audit.find((entry) => String(entry.empId || "").trim());
    if (!first) return null;
    const batchId = String(first.batchId || "");
    const bulk = /^bulk/i.test(String(first.source || "")) && Boolean(batchId);
    const empIds = bulk
      ? [
          ...new Set(
            audit
              .filter((entry) => String(entry.batchId || "") === batchId)
              .map((entry) => String(entry.empId || "").trim())
              .filter(Boolean),
          ),
        ]
      : [String(first.empId).trim()];
    return { source: bulk ? "BULK" : "SHEET", batchId: bulk ? batchId : "", empIds, at: first.at || "" };
  }, [audit]);

  const rosterLoaded = rows.length > 0;
  const [lastEdit, setLastEdit] = useState(() => readLastEdit());

  // This browser's copy follows every edit (and a location / cycle change).
  useEffect(() => {
    setLastEdit(newestLastEdit(readLastEdit(), auditLastRecord));
  }, [auditLastRecord, selectedLocation, rosterLoaded]);

  // A Tech-Ed login also reads the copy saved in the account.
  useEffect(() => {
    let alive = true;
    resolveLastEdit()
      .then((best) => {
        if (alive && best) setLastEdit((previous) => newestLastEdit(best, previous));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [selectedLocation, rosterLoaded]);

  // ============================================================
  // BUDGET NUMBERS
  // Consumed = the three totals in the grid's last (Total) row added
  // together: Performance Bonus (PB) + Retention Bonus (RB) + Hike Amount.
  // It sums the same rows the grid shows, so it always matches that row.
  // Utilisation = Consumed as a percentage of Budget Allocated.
  // ============================================================

  // The four budget figures are fixed: they always describe ALL employees in
  // scope and never change with the grid's column filters, search or
  // "edited only" toggle.
  const budgetRowsForStats = appraisalRows;
  const budgetConsumed = useMemo(() => sumBudgetConsumed(budgetRowsForStats), [budgetRowsForStats]);
  const budgetTargetPB = useMemo(() => sumTargetPB(budgetRowsForStats), [budgetRowsForStats]);

  // Tech-Ed / Comp Manager: Budget Allocated = Budget Distribution's
  // "Updated Budget". HR keeps the organisation Budget Master figure.
  const { allocated: budgetAllocated, isEstimate: budgetIsEstimate } =
    distributionBudget.applies
      ? { allocated: distributionBudget.updatedBudget, isEstimate: false }
      : resolveBudgetAllocated({
          totals: budgetMasterTotals,
          loading: budgetLoading,
          error: budgetError,
        });

  // The three budget values now sit beside the budget notice (see below),
  // no longer in the top nav.
  const budgetVertical = settings.menuPosition === "left";

  // Notification bell (top bar): live notices (budget change, bulk edit,
  // data upload, employee status change) + the edited count.
  const notificationItems = useNoticeItems();
  if (appraisalRows.length > 0) {
    const allEdited = editedCount >= appraisalRows.length;
    notificationItems.push({
      key: "edited",
      tag: "Edited",
      text: allEdited
        ? `All ${appraisalRows.length} employees edited ✓`
        : `${editedCount} of ${appraisalRows.length} employees edited`,
      sub: allEdited
        ? ""
        : `${appraisalRows.length - editedCount} still to do`,
      actions: [
        {
          label: showEditedOnly ? "Show all ›" : "Show edited ›",
          onClick: () => {
            // Turning "edited only" on also clears the search and column
            // filters, so the rows shown always match the count in this
            // notification (otherwise a leftover filter hides some of them).
            if (!showEditedOnly) {
              setFilters({});
              dropPeopleFilter();
            }
            setShowEditedOnly((previous) => !previous);
            setSearch("");
          },
        },
      ],
    });
  }

  const historyIsActive = historyToggleActive ?? showHistory;

  return (
    <>
      <AppShell notifications={<NotificationBell items={notificationItems} />}>
        <div className={cn("flex min-h-0 flex-1 flex-col gap-2 bg-[#f3f4f6]", budgetVertical && "pl-1 pr-0 pt-0")}>
          {readOnlyCycle && (
            <div role="status" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
              This appraisal cycle is Closed. Tech-ED and Comp Manager can view the saved data but cannot make changes.
            </div>
          )}
          {(saveError || loadError) && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800"
            >
              <span>{saveError || loadError}</span>
              {saveError && (
                <button
                  type="button"
                  onClick={clearSaveError}
                  className="shrink-0 text-xs font-medium underline"
                >
                  Dismiss
                </button>
              )}
            </div>
          )}

          {showingSaved && !loadError && (
            <div
              role="status"
              className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[13px] text-blue-800"
            >
              Showing the sheet as you last saw it while the latest data loads. Editing is available once it has loaded.
            </div>
          )}

          {/* TOOLBAR: search on the left, budget figures in the middle; History, Last Edited and Menu on the right */}

          <div className="flex items-center gap-2 rounded-md border border-[#d9dee7] bg-white px-3 py-2">
            <div className="relative w-[240px] shrink-0">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />

              <SheetSearchInput value={search} onCommit={setSearch} />
            </div>

            {budgetBar ?? (
              <BudgetStatsBar
                className="mx-2 flex-1 border-0 bg-transparent py-0"
                allocated={budgetAllocated}
                consumed={budgetConsumed}
                targetPB={budgetTargetPB}
                isEstimate={budgetIsEstimate}
              />
            )}

            <div className="flex shrink-0 items-center gap-2">
              {toolbarActions}
              {!hideHistoryToggle && (
                <button
                  type="button"
                  onClick={() => (historyToggleAction ? historyToggleAction() : setShowHistory((previous) => !previous))}
                  aria-pressed={historyIsActive}
                  aria-label="History"
                  data-history-toggle
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#17365d] bg-white px-3 text-[12px] font-medium text-[#17365d] hover:bg-[#f1f5f9]"
                >
                  <History className="size-3.5" />
                  <span>History</span>
                  <span
                    className={cn(
                      "relative block h-[16px] w-[30px] rounded-full transition-colors duration-200",
                      historyIsActive ? "bg-[#3fae6a]" : "bg-[#5c7396]",
                    )}
                  >
                    <span
                      className="absolute top-[2px] left-[2px] h-[12px] w-[12px] rounded-full bg-white shadow-sm transition-transform duration-200"
                      style={{
                        transform: historyIsActive
                          ? "translateX(14px)"
                          : "translateX(0)",
                      }}
                    />
                  </span>
                </button>
              )}

              {!hideLastEditedToggle && (
                <button
                  type="button"
                  onClick={async () => {
                    // Read the latest first (a Tech-Ed's copy in the account too).
                    const fresh = await resolveLastEdit().catch(() => null);
                    const newest = newestLastEdit(fresh, lastEdit);
                    if (!newest || !newest.empIds.length) {
                      return;
                    }
                    // The saved last edit can point at an employee who is no longer in the Annual
                    // list (moved to the Exceptional cycle, another cycle / location / login, or a
                    // removed row). Keep only the ones still here. If none are, walk the edit
                    // history newest-first and jump to the latest edit made to an employee who IS
                    // still in the Annual list.
                    const normId = (value) => String(value || "").trim().toLowerCase();
                    const baseId = (value) => {
                      const id = normId(value);
                      return id.includes(":") ? id.slice(0, id.lastIndexOf(":")) : id;
                    };
                    const inList = new Set(appraisalRows.map((row) => normId(row.empId)));
                    const isHere = (id) => inList.has(normId(id)) || inList.has(baseId(id));
                    const here = (ids) => ids.filter(isHere);
                    let target = { ...newest, empIds: here(newest.empIds) };
                    if (!target.empIds.length) {
                      const atMs = (item) => {
                        const ms = Date.parse(item?.at || "");
                        return Number.isFinite(ms) ? ms : 0;
                      };
                      const newestFirst = [...audit]
                        .filter((item) => String(item?.empId || "").trim() && isHere(item.empId))
                        .sort((a, b) => atMs(b) - atMs(a));
                      // Prefer a real edit (inline / detail screen / bulk) over import, status etc.
                      const entry =
                        newestFirst.find((item) => isManualEditEntry(item) || /^bulk/i.test(String(item.source || ""))) ||
                        newestFirst[0];
                      if (!entry) {
                        showNotice("No edited employee from the Annual list was found.");
                        return;
                      }
                      const batch = String(entry.batchId || "");
                      const bulk = /^bulk/i.test(String(entry.source || "")) && Boolean(batch);
                      target = {
                        source: bulk ? "BULK" : "SHEET",
                        batchId: bulk ? batch : "",
                        at: entry.at || "",
                        empIds: bulk
                          ? [...new Set(here(audit.filter((item) => String(item.batchId || "") === batch).map((item) => String(item.empId || "").trim())))]
                          : [String(entry.empId).trim()],
                      };
                    }
                    setLastEdit(target);
                    setFilters({});
                    setSearch("");
                    setLastEditedTargets(target.empIds);
                  }}
                  className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#17365d] bg-white px-3 text-[12px] font-medium text-[#17365d] hover:bg-[#f1f5f9]"
                  title={
                    !lastEdit
                      ? "No edits recorded"
                      : lastEdit.empIds.length > 1
                        ? `Highlight the ${lastEdit.empIds.length} employees from the last edit`
                        : "Go to the last edited employee"
                  }
                >
                  <span>↪ Last Edited</span>
                </button>
              )}

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((previous) => !previous)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#17365d] bg-[#17365d] px-4 text-[13px] font-semibold text-white hover:bg-[#123056]"
                >
                  Menu
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform",
                      menuOpen && "rotate-180",
                    )}
                  />
                </button>

                {menuOpen && (
                  <div
                    className="absolute top-full right-0 z-50 mt-1.5 w-[200px] overflow-hidden rounded-md border border-[#cbd5e1] bg-white shadow-lg"
                    role="menu"
                  >
                    {canViewAudit && (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] text-[#334155] hover:bg-[#f1f5f9]"
                        onClick={() => {
                          setMenuOpen(false);
                          setAuditOpen(true);
                        }}
                      >
                        <History className="size-4" />
                        <span>Audit ({audit.length})</span>
                      </button>
                    )}
                    {canImport && (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] text-[#334155] hover:bg-[#f1f5f9]"
                        onClick={() => {
                          setMenuOpen(false);
                          openImportPicker();
                        }}
                      >
                        <Upload className="size-4" />
                        <span>Import</span>
                      </button>
                    )}
                    {canImport && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!canUndoImport}
                        title={
                          canUndoImport
                            ? `Undo the last import (${lastImport?.cells || 0} cells) for this cycle`
                            : "No import to undo for this cycle"
                        }
                        className={cn(
                          "flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px]",
                          canUndoImport
                            ? "text-[#334155] hover:bg-[#f1f5f9]"
                            : "cursor-not-allowed text-slate-300",
                        )}
                        onClick={() => {
                          if (!canUndoImport) return;
                          setMenuOpen(false);
                          openUndoImport();
                        }}
                      >
                        <Undo2 className="size-4" />
                        <span>Undo last import</span>
                      </button>
                    )}

                    {canExport && (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12px] text-[#334155] hover:bg-[#f1f5f9]"
                        onClick={() => {
                          // Export only the ticked rows; if none are ticked
                          // (or all are), export everything currently shown.
                          const ticked = filtered.filter((r) => selected[r.id]);
                          exportToExcel(ticked.length ? ticked : filtered, undefined, {
                            isHidden: access.isHidden,
                          }).catch((error) => {
                            console.error("Excel export failed:", error);
                            showNotice(
                              "Excel export failed: " +
                                (error?.message || "unknown error"),
                            );
                          });
                          setMenuOpen(false);
                        }}
                      >
                        <Download className="size-4" />
                        <span>Export</span>
                      </button>
                    )}
                    {!canViewAudit && !canImport && !canExport && (
                      <div className="px-3 py-2.5 text-[12px] text-slate-400">
                        No actions available
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-0.5">
              {activeFilters.map(([key, f]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key, undefined)}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
                >
                  {describeFilter(key, f)}
                  <X className="size-3" />
                </button>
              ))}
            </div>
          )}

          {peopleFilter && (
            <div className="flex flex-wrap items-center gap-1.5 px-0.5">
              <button
                type="button"
                onClick={dropPeopleFilter}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
              >
                {peopleFilter.label} ({filtered.length})
                <X className="size-3" />
              </button>
            </div>
          )}

          {showEditedOnly && (
            <div className="flex flex-wrap items-center gap-1.5 px-0.5">
              <button
                type="button"
                onClick={() => setShowEditedOnly(false)}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
              >
                Edited employees: {editedCount}
                <X className="size-3" />
              </button>
            </div>
          )}

          {(() => {
          const grid = (
          <AppraisalGrid
            verticalLayout={budgetVertical}
            rows={filtered}
            filters={filters}
            setFilter={setFilter}
            optionsFor={(key) => optionsForField(key, rows)}
            valuesFor={(key) => {
              const field = fieldByKey(key);
              return field ? appraisalRows.map((row) => field.get(row)) : [];
            }}
            onClearAll={() => {
              setFilters({});
              setSearch("");
              setShowEditedOnly(false);
              dropPeopleFilter();
            }}
            selected={selected}
            toggleSelected={(id, on) =>
              setSelected((prev) => {
                const next = { ...prev };

                if (on) {
                  next[id] = true;
                } else {
                  delete next[id];
                }

                return next;
              })
            }
            toggleAll={(on, ids) =>
              // Only the rows the grid is showing (current page); other
              // pages keep their selections.
              setSelected((prev) => {
                const next = { ...prev };

                ids.forEach((id) => {
                  if (on) {
                    next[id] = true;
                  } else {
                    delete next[id];
                  }
                });

                return next;
              })
            }
            showHistory={showHistory}
            setShowHistory={setShowHistory}
            focusEmployeeIds={lastEditedTargets}
            onFocusEmployeeHandled={() => setLastEditedTargets([])}
            isTechEd={isTechEd}
            isHR={isHR}
            {...gridProps}
            onRequest={async (request) => {
              const isScreenRequest = request.type === "screen";
              try {
                const response = await catalystFetch(catalystFunctionUrl("accessapi") + "delegation/requests", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Accept: "application/json" },
                  body: JSON.stringify({
                    action: "submit",
                    requestType: isScreenRequest ? "screen" : "delegation",
                    empId: request.employee?.empId || request.employee?.id || "",
                    empName: request.employee?.name || "",
                    field: isScreenRequest ? "screen" :
                      request.field === "compManager" ? "comp" :
                      request.field === "appraiserTechED" ? "app" : request.field,
                    oldId: request.oldId || "",
                    newId: request.newId || "",
                    reason: request.reason || (isScreenRequest ? "Screen access requested from Appraisal Sheet" : "Requested from Appraisal Sheet"),
                    byName: catalystUser?.name || catalystUser?.email || "Application user",
                  }),
                });
                const payload = await response.json().catch(() => ({}));
                if (!response.ok || !payload.ok) throw new Error(payload.error || "Unable to send request.");
                showNotice(isScreenRequest ? "Screen request sent to HR for approval." : "Delegation request sent to HR for approval.");
              } catch (error) {
                showNotice(error?.message || "Unable to send request to HR.");
              }
            }}
          />
          );
          const historyGrid = renderBody
            ? cloneElement(grid, { historyOnly: true })
            : null;
          return renderBody
            ? renderBody(grid, { rows: filtered, showHistory, setShowHistory, historyGrid })
            : grid;
          })()}
        </div>
      </AppShell>

      <Dialog open={auditOpen && canViewAudit} onOpenChange={setAuditOpen}>
        <DialogContent
          className="flex max-h-[80vh] w-[90vw] max-w-3xl flex-col gap-0 overflow-hidden p-0"
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <DialogHeader className="shrink-0 border-b border-[#e2e8f0] px-5 py-4">
            <DialogTitle className="text-sm font-semibold text-[#1e293b]">
              Compensation Audit Trail
            </DialogTitle>

            <p className="text-[11px] text-[#64748b]">
              {audit.length} changes recorded in this session
            </p>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
            <AuditPanel entries={audit} />
          </div>
        </DialogContent>
      </Dialog>

      {overlays}

      {importUi}
    </>
  );
}